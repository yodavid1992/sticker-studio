import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import makeWASocket, { Browsers, DisconnectReason, generateMessageIDV2, initAuthCreds, jidDecode, prepareWAMessageMedia, proto } from 'baileys'
import type { AuthenticationState, BinaryNode, WAMessageUpdate, WASocket } from 'baileys'
import { parsePhoneNumberFromString } from 'libphonenumber-js/max'
import pino from 'pino'
import { installSoundStickerEncoder, uploadSoundSticker } from '../../src/protocol.ts'
import { matchesPhoneJid, phoneAlternatives } from '../../src/whatsapp.ts'
import type { Delivery, Result, WhatsAppStatus, WhatsAppView } from '../shared/index.ts'
import { canonicalPhoneInput } from '../shared/phone.ts'

export type WhatsAppOptions = { enabled: boolean; sendEnabled: boolean; max: number; pairMs: number; idleMs: number; ttlMs: number; sendsPerMinute: number; maxPairAttempts: number }
export const whatsappPhone = (input: string) => {
  const phone = parsePhoneNumberFromString(canonicalPhoneInput(input), { extract: false })
  if (!input.startsWith('+') || !phone?.isValid()) throw new Error('PHONE_INVALID')
  return phone.number.slice(1)
}
const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))
const terminal = new Set(['DISCONNECTED', 'DISCONNECTING', 'EXPIRED', 'PAIRING_EXPIRED', 'FAILED'])

function memoryAuth() {
  const creds = initAuthCreds()
  const values = new Map<string, unknown>()
  const auth: AuthenticationState = { creds, keys: {
    async get(type, ids) {
      const result = Object.create(null)
      for (const id of ids) {
        const value = values.get(type + ':' + id)
        if (value != null) result[id] = value
      }
      return result
    },
    async set(changes) {
      for (const [type, items] of Object.entries(changes)) {
        for (const [id, value] of Object.entries(items)) {
          if (value == null) values.delete(type + ':' + id)
          else values.set(type + ':' + id, value)
        }
      }
    },
    async clear() { values.clear() },
  } }
  return auth
}

type Session = {
  id: string; owner: string; phone: string; masked: string; status: WhatsAppStatus; created: number; touched: number;
  auth?: AuthenticationState; socket?: WASocket; pairing?: string; pairingDeadline?: number; generation: number;
  error?: string; manualRevoke?: boolean; busy: boolean; sends: number[]; allowed: Set<string>;
  messages: Map<string, { match: string; delivery: Delivery }>;
}

export class WhatsAppSessions {
  readonly sessions = new Map<string, Session>()
  readonly attempts = new Map<string, number[]>()
  readonly options: WhatsAppOptions

  constructor(options: WhatsAppOptions) { this.options = options }

  create(owner: string, input: string) {
    if (!this.options.enabled) throw new Error('WHATSAPP_DISABLED')
    const phone = whatsappPhone(input)
    const active = [...this.sessions.values()].filter(session => !terminal.has(session.status))
    if (active.length >= this.options.max || active.some(session => session.owner === owner || session.phone === phone)) throw new Error('SESSION_LIMIT')
    if (this.sessions.size >= 1000) throw new Error('SESSION_LIMIT')
    const now = Date.now()
    const session: Session = { id: randomUUID(), owner, phone, masked: '+' + phone.slice(0, 2) + ' •••• ' + phone.slice(-4),
      status: 'CREATED', created: now, touched: now, generation: 0, busy: false, sends: [], allowed: new Set(), messages: new Map() }
    this.sessions.set(session.id, session)
    return this.view(session)
  }

  owned(owner: string, id: string) {
    const session = this.sessions.get(id)
    if (!session || session.owner !== owner) throw new Error('NOT_FOUND')
    return session
  }

  view(session: Session): WhatsAppView {
    return { sessionId: session.id, status: session.status, connected: session.status === 'CONNECTED',
      maskedPhoneNumber: session.masked, manualRevoke: session.manualRevoke, error: session.error }
  }

  async pair(session: Session) {
    if (terminal.has(session.status) || (session.status !== 'CREATED' && session.status !== 'WAITING_FOR_PAIRING')) throw new Error('SESSION_STATE')
    if (session.pairing && Date.now() < (session.pairingDeadline ?? 0)) return { ...this.view(session), pairingCode: session.pairing }
    const attemptKey = session.owner + ':' + session.phone
    const recent = (this.attempts.get(attemptKey) ?? []).filter(time => Date.now() - time < 900_000)
    if (recent.length >= this.options.maxPairAttempts || this.attempts.size >= 5000) throw new Error('PAIRING_LIMIT')
    this.attempts.set(attemptKey, [...recent, Date.now()])
    session.auth = memoryAuth()
    session.touched = Date.now()
    session.pairingDeadline = Date.now() + this.options.pairMs
    session.status = 'GENERATING_PAIRING_CODE'
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        void this.close(session, 'FAILED', false)
        reject(new Error('PAIRING_TIMEOUT'))
      }, 30_000)
      try {
        this.connect(session, false, error => {
          clearTimeout(timer)
          if (error) reject(error)
          else resolve()
        })
      } catch {
        clearTimeout(timer)
        void this.close(session, 'FAILED', false)
        reject(new Error('PAIRING_FAILED'))
      }
    })
    return { ...this.view(session), pairingCode: session.pairing }
  }

  private connect(session: Session, reconnect: boolean, pairing?: (error?: Error) => void) {
    const auth = session.auth!
    const generation = ++session.generation
    const socket = makeWASocket({ auth, logger: pino({ level: 'silent' }), browser: Browsers.macOS('Chrome'),
      markOnlineOnConnect: false, syncFullHistory: false, shouldSyncHistoryMessage: () => false,
      fireInitQueries: false, enableRecentMessageCache: false, defaultQueryTimeoutMs: 20_000,
      shouldIgnoreJid: jid => !session.allowed.has(jidDecode(jid)?.user ?? '') })
    session.socket = socket
    let requested = false
    socket.ev.on('creds.update', update => { if (generation === session.generation) Object.assign(auth.creds, update) })
    socket.ev.on('connection.update', update => {
      if (generation !== session.generation || terminal.has(session.status)) return
      if (update.connection === 'open') {
        if (!matchesPhoneJid(socket.user?.id, session.phone)) {
          session.error = 'ACCOUNT_MISMATCH'
          void this.close(session, 'FAILED', true)
          pairing?.(new Error('ACCOUNT_MISMATCH'))
          return
        }
        session.status = 'CONNECTED'
        session.touched = Date.now()
        session.pairing = undefined
        session.pairingDeadline = undefined
        pairing?.()
        return
      }
      if (update.connection === 'close') {
        const code = (update.lastDisconnect?.error as { output?: { statusCode?: number } } | undefined)?.output?.statusCode
        if (!reconnect && auth.creds.account && code !== DisconnectReason.loggedOut) {
          session.status = code === DisconnectReason.restartRequired ? 'CONNECTING' : 'RECONNECTING'
          session.pairing = undefined
          try { this.connect(session, true, pairing) }
          catch { void this.close(session, 'FAILED', true); pairing?.(new Error('PAIRING_FAILED')) }
          return
        }
        const expired = code === DisconnectReason.timedOut && !auth.creds.account
        session.error = expired ? 'PAIRING_TIMEOUT' : 'CONNECTION_LOST'
        void this.close(session, expired ? 'PAIRING_EXPIRED' : 'FAILED', code !== DisconnectReason.loggedOut)
        pairing?.(new Error(session.error))
        return
      }
      if (update.qr && !auth.creds.account && !requested && !reconnect) {
        requested = true
        void socket.requestPairingCode(session.phone).then(code => {
          if (generation !== session.generation || terminal.has(session.status)) return
          session.pairing = code
          session.status = 'WAITING_FOR_PAIRING'
          pairing?.()
        }).catch(() => {
          if (generation !== session.generation) return
          session.error = 'PAIRING_FAILED'
          void this.close(session, 'FAILED', false)
          pairing?.(new Error('PAIRING_FAILED'))
        })
      }
    })
  }

  async close(session: Session, final: WhatsAppStatus = 'DISCONNECTED', revoke = true) {
    if (terminal.has(session.status)) return this.view(session)
    session.status = 'DISCONNECTING'
    session.pairing = undefined
    session.generation++
    const socket = session.socket
    const auth = session.auth
    const linked = Boolean(auth?.creds.account)
    if (linked && revoke) {
      let requested = false
      if (socket?.ws.isOpen) requested = await Promise.race([
        socket.logout().then(() => true, () => false), wait(4000).then(() => false),
      ])
      // logout() transmits the request but does not wait for a server confirmation.
      session.manualRevoke = true
      if (!requested) session.error ??= 'REVOCATION_UNCONFIRMED'
    }
    socket?.end(undefined)
    await auth?.keys.clear?.()
    if (auth) for (const key of Object.keys(auth.creds)) Reflect.deleteProperty(auth.creds, key)
    session.socket = undefined
    session.auth = undefined
    session.phone = ''
    session.allowed.clear()
    session.touched = Date.now()
    session.status = final
    return this.view(session)
  }

  async sweep(now = Date.now()) {
    for (const [key, times] of this.attempts) if (!times.some(time => now - time < 900_000)) this.attempts.delete(key)
    for (const session of this.sessions.values()) {
      if (terminal.has(session.status)) {
        if (session.status !== 'DISCONNECTING' && now - session.touched > 600_000) this.sessions.delete(session.id)
      } else if (session.pairingDeadline && now >= session.pairingDeadline) await this.close(session, 'PAIRING_EXPIRED')
      else if (now - session.created >= this.options.ttlMs || now - session.touched >= this.options.idleMs) await this.close(session, 'EXPIRED')
    }
  }

  send(session: Session, sticker: Result & { dir: string }, recipient: string, key: string) {
    if (!this.options.sendEnabled) throw new Error('SEND_DISABLED')
    const phone = whatsappPhone(recipient)
    const match = sticker.id + ':' + phone
    const existing = session.messages.get(key)
    if (existing) {
      if (existing.match !== match) throw new Error('IDEMPOTENCY_CONFLICT')
      return existing.delivery
    }
    if (session.status !== 'CONNECTED' || !session.socket || session.busy) throw new Error('SESSION_STATE')
    const stamp = Date.now()
    session.sends = session.sends.filter(time => stamp - time < 60_000)
    if (session.sends.length >= this.options.sendsPerMinute || session.messages.size >= 400) throw new Error('SEND_LIMIT')
    session.sends.push(stamp)
    session.busy = true
    session.touched = stamp
    const delivery: Delivery = { messageId: randomUUID(), status: 'UPLOADING_MEDIA', serverAcknowledged: false }
    session.messages.set(key, { match, delivery })
    void this.deliver(session, session.socket, sticker, phone, delivery).finally(() => {
      session.allowed.clear()
      session.busy = false
    })
    return delivery
  }

  private async deliver(session: Session, socket: WASocket, sticker: Result & { dir: string }, phone: string, delivery: Delivery) {
    let relaying = false
    try {
      const found = await socket.onWhatsApp(...phoneAlternatives(phone))
      const destination = found?.find(contact => contact.exists && matchesPhoneJid(contact.jid, phone))?.jid
      if (!destination) throw new Error('DESTINATION_UNAVAILABLE')
      session.allowed.add(jidDecode(destination)!.user)
      const lid = await socket.signalRepository.lidMapping.getLIDForPN(destination).catch(() => null)
      const actualLid = jidDecode(lid ?? undefined)
      if (actualLid) session.allowed.add(actualLid.user)
      const webp = await readFile(join(sticker.dir, 'visual.webp'))
      let message: proto.IMessage
      if (sticker.kind === 'sound') {
        installSoundStickerEncoder()
        message = await uploadSoundSticker({ webp, ogg: await readFile(join(sticker.dir, 'audio.ogg')),
          audioSeconds: sticker.seconds }, socket.waUploadToServer)
      } else {
        const { stickerMessage } = await prepareWAMessageMedia({ sticker: webp }, { upload: socket.waUploadToServer, mediaUploadTimeoutMs: 30_000 })
        if (!stickerMessage) throw new Error('UPLOAD_FAILED')
        message = { stickerMessage: { ...stickerMessage, width: 512, height: 512, isAnimated: sticker.kind === 'animated' } }
      }
      if (session.status !== 'CONNECTED' || session.socket !== socket) throw new Error('SESSION_STATE')
      const id = generateMessageIDV2(socket.user!.id)
      delivery.status = 'SENDING'
      const ack = ({ attrs }: BinaryNode) => {
        if (attrs.id !== id) return
        if (attrs.error) delivery.status = 'FAILED'
        else {
          delivery.serverAcknowledged = true
          if (delivery.status === 'SENDING') delivery.status = 'SERVER_ACKNOWLEDGED'
        }
      }
      const updates = (items: WAMessageUpdate[]) => {
        for (const { key, update } of items) {
          if (key.id !== id || !key.fromMe || update.status == null) continue
          if (update.status === proto.WebMessageInfo.Status.ERROR) delivery.status = 'FAILED'
          else if (update.status >= proto.WebMessageInfo.Status.DELIVERY_ACK) {
            delivery.serverAcknowledged = true
            delivery.status = 'DELIVERED'
          }
        }
      }
      socket.ws.on('CB:ack,class:message', ack)
      socket.ev.on('messages.update', updates)
      try {
        relaying = true
        await socket.relayMessage(destination, message, { messageId: id })
        const until = Date.now() + 15000
        while (['SENDING', 'SERVER_ACKNOWLEDGED'].includes(delivery.status) && Date.now() < until && socket.ws.isOpen) await wait(200)
        if (['SENDING', 'SERVER_ACKNOWLEDGED'].includes(delivery.status)) delivery.status = 'DELIVERY_UNKNOWN'
      } finally {
        socket.ws.off('CB:ack,class:message', ack)
        socket.ev.off('messages.update', updates)
      }
    } catch {
      if (!['DELIVERED', 'FAILED'].includes(delivery.status)) delivery.status = relaying ? 'DELIVERY_UNKNOWN' : 'FAILED'
    }
  }
}
