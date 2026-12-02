import { createHash } from 'node:crypto'
import { proto, unpadRandomMax16 } from 'baileys'
import protobuf from 'protobufjs/minimal.js'

const { Reader } = protobuf
const MAX_MESSAGE = 1024 * 1024
type Field = { number: number; wire: number; bytes?: Uint8Array; value?: number }

function fields(bytes: Uint8Array): Field[] {
  const reader = Reader.create(bytes)
  const result: Field[] = []
  while (reader.pos < reader.len) {
    if (result.length === 4096) throw new Error('Demasiados campos.')
    const tag = reader.uint32()
    const number = tag >>> 3
    const wire = tag & 7
    if (!number || ![0, 1, 2, 5].includes(wire)) throw new Error('Wire type inválido.')
    const field: Field = { number, wire }
    if (wire === 2) field.bytes = reader.bytes()
    else if (wire === 0) {
      const value = Number(reader.uint64())
      if (Number.isSafeInteger(value)) field.value = value
    } else reader.skipType(wire)
    result.push(field)
  }
  return result
}

const messageNames: Record<number, string> = {
  1: 'conversation', 2: 'senderKeyDistributionMessage', 26: 'stickerMessage', 31: 'deviceSentMessage',
  35: 'messageContextInfo', 37: 'viewOnceMessage', 40: 'ephemeralMessage', 47: 'stickerSyncRmrMessage',
  55: 'viewOnceMessageV2', 59: 'viewOnceMessageV2Extension', 74: 'lottieStickerMessage',
  86: 'stickerPackMessage', 134: 'audioStickerMessage (observado)',
}
const stickerNames = ['_', 'url', 'fileSha256', 'fileEncSha256', 'mediaKey', 'mimetype', 'height', 'width',
  'directPath', 'fileLength', 'mediaKeyTimestamp', 'firstFrameLength', 'firstFrameSidecar', 'isAnimated', '', '',
  'pngThumbnail', 'contextInfo', 'stickerSentTs', 'isAvatar', 'isAiSticker', 'isLottie', 'accessibilityLabel',
  'mediaKeyDomain', '', '', 'audioMessage (observado)']
const audioNames = ['_', 'url', 'mimetype', 'fileSha256', 'fileLength', 'seconds', 'ptt', 'mediaKey',
  'fileEncSha256', 'directPath', 'mediaKeyTimestamp', '', '', '', '', '', '', 'contextInfo', 'streamingSidecar',
  'waveform', 'backgroundArgb', 'viewOnce', 'accessibilityLabel', 'mediaKeyDomain']
const packNames = ['_', 'stickerPackId', 'name', 'publisher', 'stickers', 'fileLength', 'fileSha256',
  'fileEncSha256', 'mediaKey', 'directPath', 'caption', 'contextInfo', 'packDescription', 'mediaKeyTimestamp',
  'trayIconFileName', 'thumbnailDirectPath', 'thumbnailSha256', 'thumbnailEncSha256', 'thumbnailHeight',
  'thumbnailWidth', 'imageDataHash', 'stickerPackSize', 'stickerPackOrigin']
const packItemNames = ['_', 'fileName', 'isAnimated', 'emojis', 'accessibilityLabel', 'isLottie', 'mimetype']

function describe(list: Field[], names: Partial<Record<number, string>> = {}) {
  const grouped = new Map<string, { number: number; wire: number; count: number; name?: string }>()
  for (const { number, wire } of list) {
    const key = `${number}:${wire}`
    const entry = grouped.get(key)
    if (entry) entry.count++
    else grouped.set(key, { number, wire, count: 1, name: names[number] || undefined })
  }
  return [...grouped.values()]
}

const has = (list: Field[], number: number) => list.some(field => field.number === number)
const data = (list: Field[], number: number) => list.find(field => field.number === number && field.wire === 2)?.bytes
const value = (list: Field[], number: number) => list.find(field => field.number === number && field.wire === 0)?.value
const textIs = (bytes: Uint8Array | undefined, choices: string[]) => bytes && bytes.length < 64
  ? choices.find(choice => Buffer.from(choice).equals(bytes)) : undefined
const imageMime = ['image/webp', 'image/png', 'application/was']
const audioMime = ['audio/ogg; codecs=opus', 'audio/ogg', 'audio/mp4', 'audio/mpeg']

function media(list: Field[], spec: { url?: number; path: number; hash: number; encrypted: number; key: number; length: number }) {
  return { url: spec.url === undefined ? undefined : has(list, spec.url), directPath: has(list, spec.path),
    fileSha256: has(list, spec.hash), fileEncSha256: has(list, spec.encrypted), mediaKey: has(list, spec.key),
    fileBytes: value(list, spec.length) }
}

function likelyAudioTag(field: Field): boolean {
  if (!field.bytes?.length || field.bytes.length > 8192) return false
  try {
    const child = fields(field.bytes)
    return Boolean(textIs(data(child, 2), audioMime) && data(child, 3)?.length === 32 &&
      data(child, 7)?.length === 32 && data(child, 9)?.length)
  } catch { return false }
}

function packReport(list: Field[]) {
  const entries = list.filter(field => field.number === 4 && field.bytes)
  const origin = value(list, 22)
  return {
    fields: describe(list, packNames), stickerCount: entries.length,
    metadata: { idPresent: has(list, 1), namePresent: has(list, 2), publisherPresent: has(list, 3),
      name: textIs(data(list, 2), ['Sticker Studio', 'Sticker Studio Sound Pack']),
      publisher: textIs(data(list, 3), ['Sticker Studio']), descriptionPresent: has(list, 12), coverNamePresent: has(list, 14),
      origin: origin === undefined ? undefined : ['FIRST_PARTY', 'THIRD_PARTY', 'USER_CREATED'][origin] ?? 'desconocido',
      declaredPackBytes: value(list, 21) },
    archiveReference: media(list, { path: 9, hash: 6, encrypted: 7, key: 8, length: 5 }),
    thumbnailReference: { directPath: has(list, 15), fileSha256: has(list, 16), fileEncSha256: has(list, 17),
      height: value(list, 18), width: value(list, 19) },
    possibleAudioFields: list.filter(field => field.number > 22 && likelyAudioTag(field)).map(field => field.number),
    stickers: entries.slice(0, 65).map(entry => {
      const item = fields(entry.bytes!)
      return { fields: describe(item, packItemNames), mimetype: textIs(data(item, 6), imageMime),
        animated: value(item, 2) === undefined ? undefined : value(item, 2) !== 0,
        visualFilenamePresent: has(item, 1), possibleAudioFields: item.filter(field => field.number > 6 && likelyAudioTag(field))
          .map(field => field.number) }
    }),
  }
}

type Inspection = {
  type: string
  fields: ReturnType<typeof describe>
  nested?: {
    number: number; name?: string; fields?: ReturnType<typeof describe>; message?: Inspection
  }[]
  sticker?: {
    fields: ReturnType<typeof describe>; mimetype?: string; animated?: boolean; width?: number; height?: number
    reference: ReturnType<typeof media>; audio?: { fields: ReturnType<typeof describe>; mimetype?: string;
      seconds?: number; reference: ReturnType<typeof media> }
  }
  pack?: ReturnType<typeof packReport>
}

function reportMessage(bytes: Uint8Array, depth = 0): Inspection {
  const list = fields(bytes)
  const root: Inspection = { type: 'otro', fields: describe(list, messageNames) }
  if (depth >= 5) return root
  const sticker = data(list, 26)
  const pack = data(list, 86)
  if (sticker) {
    const item = fields(sticker)
    const audioData = data(item, 26)
    const audio = audioData ? fields(audioData) : undefined
    root.type = audio ? 'sticker con referencia de audio' : 'sticker convencional'
    root.sticker = { fields: describe(item, stickerNames), mimetype: textIs(data(item, 5), imageMime),
      animated: value(item, 13) === undefined ? undefined : value(item, 13) !== 0,
      width: value(item, 7), height: value(item, 6),
      reference: media(item, { url: 1, path: 8, hash: 2, encrypted: 3, key: 4, length: 9 }),
      audio: audio && { fields: describe(audio, audioNames), mimetype: textIs(data(audio, 2), audioMime),
        seconds: value(audio, 5), reference: media(audio, { url: 1, path: 9, hash: 3, encrypted: 8, key: 7, length: 4 }) },
    }
  } else if (pack) {
    root.type = 'paquete de stickers'
    root.pack = packReport(fields(pack))
  }
  for (const number of [31, 37, 40, 55, 59, 74, 134]) {
    const wrapper = data(list, number)
    if (!wrapper) continue
    const structure = fields(wrapper)
    const innerField = number === 31 ? 2 : 1
    const inner = data(structure, innerField)
    const message = inner && reportMessage(inner, depth + 1)
    if (number !== 134 && (!message || message.type === 'otro')) continue
    root.nested ??= []
    root.nested.push({ number, name: messageNames[number], fields: describe(structure, { [innerField]: 'message' }), message })
    if (root.type === 'otro') root.type = number === 134 ? 'contenedor audioStickerMessage' : message?.type ?? 'otro'
  }
  return root
}

export function inspectMessageWire(bytes: Uint8Array) {
  if (!bytes.length || bytes.length > MAX_MESSAGE) return
  try {
    const report = reportMessage(bytes)
    if (report.type !== 'otro') return report
  } catch { /* El inspector nunca altera el procesamiento del mensaje. */ }
}

const digest = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex')

export function createWireCapture() {
  const pending = new Map<string, { expires: number; report: Inspection }>()
  const lengths = new Map<number, number>()
  const decoded = new WeakMap<proto.IMessage, Inspection>()
  const original = proto.Message.decode
  const patched: typeof original = (bytes, length) => {
    const message = original(bytes, length)
    if (!(bytes instanceof Uint8Array) || length !== undefined || (lengths.get(bytes.length) ?? 0) < Date.now()) return message
    const entry = pending.get(digest(bytes))
    if (entry && entry.expires >= Date.now()) {
      decoded.set(message, entry.report)
      if (message.deviceSentMessage?.message) decoded.set(message.deviceSentMessage.message, entry.report)
    }
    return message
  }
  proto.Message.decode = patched
  return {
    remember(padded: Uint8Array) {
      if (padded.length > MAX_MESSAGE + 16) return
      try {
        const bytes = unpadRandomMax16(padded)
        const report = inspectMessageWire(bytes)
        if (!report) return
        const now = Date.now()
        for (const [key, entry] of pending) if (entry.expires < now) pending.delete(key)
        for (const [key, expiry] of lengths) if (expiry < now) lengths.delete(key)
        if (pending.size >= 64 || lengths.size >= 64) { pending.clear(); lengths.clear() }
        const expires = now + 10_000
        pending.set(digest(bytes), { expires, report })
        lengths.set(bytes.length, expires)
      } catch { /* Un padding inválido se procesa mediante el flujo habitual de Baileys. */ }
    },
    report(message: proto.IMessage) { return decoded.get(message) },
    close() {
      if (proto.Message.decode === patched) proto.Message.decode = original
      pending.clear()
      lengths.clear()
    },
  }
}
