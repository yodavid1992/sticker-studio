import { DEFAULT_CONNECTION_CONFIG, jidDecode, proto } from 'baileys'
import type { BaileysEventMap, WAMessage } from 'baileys'
import { createWireCapture, inspectMessageWire } from './incoming-wire.ts'
import { matchesPhoneJid, phoneAlternatives, withWhatsApp } from './whatsapp.ts'

export function eligibleIncoming(message: WAMessage, peer: string, lids: Set<string>, since: number) {
  const { key, messageTimestamp } = message
  if (key.fromMe !== false || !key.id || !key.remoteJid || !message.message ||
      !Number.isFinite(Number(messageTimestamp)) || Number(messageTimestamp) < since) return false
  const jid = jidDecode(key.remoteJid)
  if (jid?.server === 'lid') return lids.has(jid.user) || matchesPhoneJid(key.remoteJidAlt, peer)
  return matchesPhoneJid(key.remoteJid, peer)
}

export async function inspectIncoming(sender: string, peer: string, seconds: number) {
  const capture = createWireCapture()
  const lids = new Set<string>()
  let armed = false
  let count = 0
  try {
    await withWhatsApp(sender, false, async socket => {
      const peerPhones = phoneAlternatives(peer).map(phone => `${phone}@s.whatsapp.net`)
      const mappings = await socket.signalRepository.lidMapping.getLIDsForPNs(peerPhones).catch(() => null)
      for (const mapping of mappings ?? []) {
        const lid = jidDecode(mapping.lid)
        if (lid?.server === 'lid' && matchesPhoneJid(mapping.pn, peer)) lids.add(lid.user)
      }
      if (!socket.ws.isOpen) throw new Error('WhatsApp cerró la conexión antes de iniciar la captura.')
      const since = Math.floor(Date.now() / 1000)
      const seen = new Set<string>()
      const onMessages = ({ type, messages }: BaileysEventMap['messages.upsert']) => {
        if (type !== 'notify') return
        for (const message of messages) {
          if (!eligibleIncoming(message, peer, lids, since) || seen.has(message.key.id!)) continue
          const body = message.message!
          const raw = capture.report(body)
          const report = raw ?? inspectMessageWire(proto.Message.encode(body).finish())
          if (!report) continue
          if (seen.size >= 200) seen.clear()
          seen.add(message.key.id!)
          console.log(JSON.stringify({ sample: ++count, source: raw ? 'wire previo a WAProto' : 'WAProto reconstruido', ...report }))
        }
      }
      await new Promise<void>((resolve, reject) => {
        const finish = (error?: Error) => {
          armed = false
          clearTimeout(timer)
          process.off('SIGINT', stop)
          socket.ev.off('connection.update', onConnection)
          socket.ev.off('messages.upsert', onMessages)
          if (error) reject(error)
          else resolve()
        }
        const stop = () => finish()
        const onConnection = ({ connection }: BaileysEventMap['connection.update']) => {
          if (connection === 'close') finish(new Error('WhatsApp cerró la conexión durante la captura.'))
        }
        const timer = setTimeout(stop, seconds * 1000)
        process.on('SIGINT', stop)
        socket.ev.on('connection.update', onConnection)
        socket.ev.on('messages.upsert', onMessages)
        armed = true
        console.log(`Inspector listo durante ${seconds} s. Envía las muestras desde el chat de pruebas.`)
        if (!lids.size) console.log('WhatsApp no resolvió el LID del contacto. Los mensajes sin identidad verificable se omitirán.')
      })
    }, {
      fireInitQueries: false,
      makeSignalRepository: (...args) => {
        const repository = DEFAULT_CONNECTION_CONFIG.makeSignalRepository(...args)
        const decrypt = repository.decryptMessage.bind(repository)
        repository.decryptMessage = async input => {
          const bytes = await decrypt(input)
          if (armed && (matchesPhoneJid(input.jid, peer) ||
              (jidDecode(input.jid)?.server === 'lid' && lids.has(jidDecode(input.jid)!.user)))) capture.remember(bytes)
          return bytes
        }
        return repository
      },
    })
  } finally {
    capture.close()
    console.log(`Muestras registradas: ${count}.`)
  }
}
