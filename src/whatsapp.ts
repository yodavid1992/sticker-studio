import { mkdir, open, realpath, rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { isAbsolute, join, relative, sep } from 'node:path'
import makeWASocket, { Browsers, DisconnectReason, generateMessageIDV2, jidDecode, proto, useMultiFileAuthState } from 'baileys'
import type { BaileysEventMap, BinaryNode, SocketConfig, WASocket } from 'baileys'
import pino from 'pino'
import type { StickerAssets } from './media.ts'
import { installSoundStickerEncoder, uploadSoundSticker } from './protocol.ts'

function phone(value: string | undefined, name: string) {
  if (!value || !/^[1-9]\d{6,14}$/.test(value)) throw new Error(`Configura ${name} con el número internacional, solo dígitos.`)
  return value
}

function normalizePhone(number: string) {
  return number.replace(/^521(\d{10})$/, '52$1')
}

export function phoneAlternatives(number: string) {
  const canonical = normalizePhone(number)
  if (!/^52\d{10}$/.test(canonical)) return [number]
  return [number, number === canonical ? `521${canonical.slice(2)}` : canonical]
}

export function matchesPhoneJid(jid: string | undefined, number: string) {
  const decoded = jidDecode(jid)
  return decoded?.server === 's.whatsapp.net' && normalizePhone(decoded.user) === normalizePhone(number)
}

export function dedicatedSender() {
  return phone(process.env.STICKER_STUDIO_TEST_SENDER, 'STICKER_STUDIO_TEST_SENDER')
}

export function authorizedRecipient(sender: string) {
  const recipient = phone(process.env.STICKER_STUDIO_TEST_RECIPIENT, 'STICKER_STUDIO_TEST_RECIPIENT')
  if (normalizePhone(sender) === normalizePhone(recipient)) throw new Error('Usa un destinatario de pruebas distinto de la cuenta emisora.')
  return recipient
}

export function redactSignalConsole() {
  const info = console.info
  const warn = console.warn
  const errorLog = console.error
  console.info = (message, ...args) => {
    if (message === 'Opening session:' || message === 'Closing session:' || message === 'Removing old closed session:') return
    info(message, ...args)
  }
  console.warn = (message, ...args) => {
    if (message === 'Session already closed' || message === 'Unhandled bucket type (for naming):') return
    warn(message, ...args)
  }
  console.error = (message, ...args) => {
    if (typeof message === 'string' && (message.startsWith('Session error:') || message.startsWith('V1 session storage migration error:'))) return
    errorLog(message, ...args)
  }
  return () => { console.info = info; console.warn = warn; console.error = errorLog }
}

function assertOutsideWorkspace(workspace: string, candidate: string) {
  const path = relative(workspace, candidate)
  if (!path || (!isAbsolute(path) && path !== '..' && !path.startsWith(`..${sep}`))) {
    throw new Error('El directorio de sesión debe estar fuera del repositorio.')
  }
}

export async function withWhatsApp(sender: string, pair: boolean, action: (socket: WASocket) => Promise<void>,
  options: Partial<Pick<SocketConfig, 'makeSignalRepository' | 'fireInitQueries'>> = {}) {
  const workspace = await realpath(new URL('../', import.meta.url))
  const appData = process.platform === 'win32' ? process.env.LOCALAPPDATA : undefined
  const parent = await realpath(appData || homedir())
  const directory = join(parent, process.platform === 'win32' ? 'Sticker Studio' : '.sticker-studio', 'whatsapp-session')
  assertOutsideWorkspace(workspace, directory)
  await mkdir(directory, { recursive: true, mode: 0o700 })
  const session = await realpath(directory)
  assertOutsideWorkspace(workspace, session)
  const lockPath = join(session, 'active.lock')
  const lock = await open(lockPath, 'wx', 0o600).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'EEXIST') throw new Error('La sesión ya está en uso o quedó un archivo active.lock de una ejecución interrumpida.')
    throw error
  })

  // libsignal 6 logs session objects directly, bypassing Baileys's Pino logger.
  const restoreConsole = redactSignalConsole()
  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      const { state, saveCreds } = await useMultiFileAuthState(session)
      const linked = Boolean(state.creds.account && state.creds.me)
      if (!pair && !linked) throw new Error('Vincula primero la cuenta dedicada con el comando link.')
      if (linked && !matchesPhoneJid(state.creds.me?.id, sender)) {
        throw new Error('La sesión guardada pertenece a otro número, revisa la cuenta dedicada configurada.')
      }
      if (pair && !linked && state.creds.pairingCode) {
        // Baileys sets `me` before pairing completes. A stale placeholder makes it try login.
        state.creds.me = undefined
        state.creds.pairingCode = undefined
        state.creds.registered = false
        await saveCreds()
      }
      const socket = makeWASocket({ auth: state, browser: Browsers.macOS('Chrome'), logger: pino({ level: 'silent' }),
        syncFullHistory: false, shouldSyncHistoryMessage: () => false,
        markOnlineOnConnect: false, defaultQueryTimeoutMs: 30_000, enableRecentMessageCache: false, ...options })
      let saving: Promise<void> = Promise.resolve()
      let saveFailed = false
      const onCredentials = () => {
        saving = saving.then(saveCreds).catch(() => { saveFailed = true })
      }
      socket.ev.on('creds.update', onCredentials)
      try {
        const started = performance.now()
        console.log('Conectando con WhatsApp…')
        const outcome = await connect(socket, pair && !linked ? sender : undefined)
        if (outcome === 'restart' && pair && attempt === 0) {
          console.log('WhatsApp solicitó reconectar después de la vinculación.')
          continue
        }
        if (outcome !== 'open') throw new Error('WhatsApp solicitó reiniciar la conexión. Repite el comando.')
        if (!matchesPhoneJid(socket.user?.id, sender)) throw new Error('La cuenta vinculada no coincide con la dedicada.')
        console.log(`Conexión autenticada en ${Math.round(performance.now() - started)} ms.`)
        await saving
        if (saveFailed) throw new Error('No se pudo guardar la sesión de WhatsApp.')
        await action(socket)
        return
      } finally {
        socket.end(undefined)
        socket.ev.off('creds.update', onCredentials)
        await saving
        if (saveFailed) throw new Error('No se pudo guardar la sesión de WhatsApp.')
        if (pair && state.creds.pairingCode) {
          state.creds.pairingCode = undefined
          if (!state.creds.account) {
            state.creds.me = undefined
            state.creds.registered = false
          }
          await saveCreds()
        }
      }
    }
  } finally {
    restoreConsole()
    await lock.close()
    await rm(lockPath)
  }
}

function connect(socket: WASocket, pairingNumber?: string): Promise<'open' | 'restart'> {
  return new Promise((resolve, reject) => {
    let pairingRequested = false
    let finished = false
    const finish = (result: 'open' | 'restart' | Error) => {
      finished = true
      clearTimeout(timer)
      socket.ev.off('connection.update', onUpdate)
      if (result instanceof Error) reject(result)
      else resolve(result)
    }
    const timer = setTimeout(() => finish(new Error('Tiempo de conexión agotado.')), pairingNumber ? 180_000 : 45_000)
    const onUpdate = ({ connection, qr, lastDisconnect }: BaileysEventMap['connection.update']) => {
      if (connection === 'open') finish('open')
      else if (connection === 'close') {
        const error = lastDisconnect?.error as (Error & { output?: { statusCode?: number } }) | undefined
        const status = error?.output?.statusCode
        if (status === DisconnectReason.restartRequired) finish('restart')
        else if (error?.message === 'QR refs attempts ended') finish(new Error('Se agotó la ventana de vinculación de WhatsApp (408).'))
        else finish(new Error(`WhatsApp cerró la conexión (${status ?? 'sin código'}).`))
      } else if (qr && pairingNumber && !pairingRequested) {
        pairingRequested = true
        void socket.requestPairingCode(pairingNumber).then(code => {
          if (!finished) console.log(`Código temporal de vinculación: ${code}\nIntrodúcelo en Dispositivos vinculados → Vincular con el número de teléfono.`)
        }).catch(() => {
          if (!finished) finish(new Error('No se pudo solicitar un código de vinculación.'))
        })
      }
    }
    socket.ev.on('connection.update', onUpdate)
  })
}

export async function linkWhatsApp(sender: string, hold = false) {
  if (!process.stdout.isTTY) throw new Error('Ejecuta link en una terminal local privada, sin grabación ni redirección.')
  await withWhatsApp(sender, true, async socket => {
    console.log('Sesión autenticada por WhatsApp.')
    if (!hold) return
    console.log('Manteniendo la conexión durante 90 segundos para comprobar el teléfono.')
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        socket.ev.off('connection.update', onUpdate)
        resolve()
      }, 90_000)
      const onUpdate = ({ connection }: BaileysEventMap['connection.update']) => {
        if (connection !== 'close') return
        clearTimeout(timer)
        socket.ev.off('connection.update', onUpdate)
        reject(new Error('WhatsApp cerró la conexión durante la comprobación.'))
      }
      socket.ev.on('connection.update', onUpdate)
    })
  })
}

export async function sendWhatsApp(sender: string, recipient: string, assets: StickerAssets) {
  installSoundStickerEncoder()
  await withWhatsApp(sender, false, async socket => {
    const registered = await socket.onWhatsApp(...phoneAlternatives(recipient))
    const destination = registered?.find(contact => contact.exists && matchesPhoneJid(contact.jid, recipient))?.jid
    if (!destination) {
      throw new Error('WhatsApp no confirmó el destinatario autorizado.')
    }
    let message: proto.IMessage
    let stage = 'preparación del WebP'
    try {
      message = await uploadSoundSticker(assets, async (path, options) => {
        const resource = options.mediaType === 'sticker' ? 'WebP' : 'Ogg Opus'
        stage = `carga de ${resource}`
        const started = performance.now()
        console.log(`Cargando ${resource}…`)
        const result = await socket.waUploadToServer(path, options)
        console.log(`Carga de ${resource} completada en ${Math.round(performance.now() - started)} ms.`)
        stage = 'preparación o comprobación de las referencias multimedia'
        return result
      })
    } catch (error) {
      const code = (error as { output?: { statusCode?: number } } | undefined)?.output?.statusCode
      throw new Error(`Falló la ${stage}${code ? ` (${code})` : ''}.`)
    }
    const messageId = generateMessageIDV2(socket.user!.id)
    const status = proto.WebMessageInfo.Status
    let observed: number = status.PENDING
    let serverAck = false
    let rejection: string | undefined
    const onAck = ({ attrs }: BinaryNode) => {
      if (attrs.id !== messageId) return
      if (attrs.error) rejection = /^\d+$/.test(attrs.error) ? attrs.error : 'sin código numérico'
      else serverAck = true
    }
    const onUpdate = (updates: BaileysEventMap['messages.update']) => {
      for (const { key, update } of updates) {
        if (key.fromMe && key.id === messageId && update.status != null) {
          observed = update.status === status.ERROR ? status.ERROR : Math.max(observed, update.status)
        }
      }
    }
    socket.ws.on('CB:ack,class:message', onAck)
    socket.ev.on('messages.update', onUpdate)
    try {
      const started = performance.now()
      console.log(`Iniciando relay ${messageId}.`)
      await socket.relayMessage(destination, message, { messageId }).catch(() => {
        throw new Error(`Falló el relay (${messageId}). Revisa el chat antes de reintentar.`)
      })
      console.log(`Relay completado en ${Math.round(performance.now() - started)} ms.`)
      const deadline = Date.now() + 15_000
      while (observed < status.DELIVERY_ACK && observed !== status.ERROR && !rejection && Date.now() < deadline) {
        await new Promise(resolve => setTimeout(resolve, 200))
      }
      if (rejection) throw new Error(`WhatsApp rechazó el mensaje ${messageId} (${rejection}).`)
      if (observed === status.ERROR) throw new Error(`WhatsApp informó un error de envío (${messageId}).`)
      console.log(`Servidor ${serverAck || observed >= status.SERVER_ACK ? 'confirmado' : 'sin confirmación'}.`)
      console.log(`Entrega ${observed >= status.DELIVERY_ACK ? 'confirmada' : 'sin confirmación durante la espera'}.`)
    } finally {
      socket.ws.off('CB:ack,class:message', onAck)
      socket.ev.off('messages.update', onUpdate)
    }
  })
}
