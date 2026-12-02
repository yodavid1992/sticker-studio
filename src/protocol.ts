import { deepStrictEqual, ok } from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { prepareWAMessageMedia, proto } from 'baileys'
import protobuf from 'protobufjs/minimal.js'
import type { StickerAssets } from './media.ts'

const { Reader, Writer } = protobuf
export const AUDIO_MIME = 'audio/ogg; codecs=opus'
const SOUND_WRAPPER = 134
const WRAPPED_MESSAGE = 1
const STICKER = 26
const STICKER_AUDIO = 26
const STICKER_FIELD_24 = 24
type Sticker = proto.Message.IStickerMessage
type Audio = proto.Message.IAudioMessage
type Upload = Parameters<typeof prepareWAMessageMedia>[1]['upload']
const attachments = new WeakMap<Sticker, Audio>()
const encode = proto.Message.encode

// Keep a regular sticker visible to relayMessage's stanza classification.
// Replace it at the serialization boundary, including inside deviceSentMessage.
export function installSoundStickerEncoder() {
  proto.Message.encode = (message, writer) => {
    const sticker = message.stickerMessage
    const audio = sticker && attachments.get(sticker)
    if (!sticker || !audio) return encode(message, writer)

    const { stickerMessage: _, ...rest } = message
    const output = encode(rest, writer)
    const stickerWriter = output.uint32((SOUND_WRAPPER << 3) | 2).fork()
      .uint32((WRAPPED_MESSAGE << 3) | 2).fork()
      .uint32((STICKER << 3) | 2).fork()
    proto.Message.StickerMessage.encode(sticker, stickerWriter)
    stickerWriter.uint32(STICKER_FIELD_24 << 3).uint32(0)
    proto.Message.AudioMessage.encode(audio, stickerWriter.uint32((STICKER_AUDIO << 3) | 2).fork())
    return stickerWriter.ldelim().ldelim().ldelim().ldelim()
  }
}

function bytesField(bytes: Uint8Array, field: number) {
  const reader = Reader.create(bytes)
  let result: Uint8Array | undefined
  while (reader.pos < reader.len) {
    const tag = reader.uint32()
    if ((tag >>> 3) === field && (tag & 7) === 2) {
      if (result) throw new Error(`Campo Protobuf repetido: ${field}`)
      result = reader.bytes()
    } else {
      reader.skipType(tag & 7)
    }
  }
  if (!result) throw new Error(`Falta el campo Protobuf ${field}`)
  return result
}

export function decodeSoundSticker(bytes: Uint8Array) {
  const futureProof = bytesField(bytes, SOUND_WRAPPER)
  const innerMessage = bytesField(futureProof, WRAPPED_MESSAGE)
  const sticker = bytesField(innerMessage, STICKER)
  const audio = bytesField(sticker, STICKER_AUDIO)
  return {
    stickerMessage: proto.Message.StickerMessage.decode(sticker),
    audioMessage: proto.Message.AudioMessage.decode(audio),
  }
}

export function soundSticker(stickerMessage: Sticker, audioMessage: Audio): proto.IMessage {
  if (proto.Message.encode === encode) throw new Error('El adaptador de Sound Sticker no está instalado.')
  attachments.set(stickerMessage, audioMessage)
  const message = { stickerMessage }
  const wire = proto.Message.encode(message, Writer.create()).finish()
  const decoded = decodeSoundSticker(wire)
  ok(!proto.Message.decode(wire).stickerMessage, 'Se filtró un sticker convencional al mensaje externo')
  deepStrictEqual(proto.Message.StickerMessage.encode(decoded.stickerMessage).finish(),
    proto.Message.StickerMessage.encode(stickerMessage).finish())
  deepStrictEqual(proto.Message.AudioMessage.encode(decoded.audioMessage).finish(),
    proto.Message.AudioMessage.encode(audioMessage).finish())
  return message
}

function checkMedia(media: Sticker | Audio, content: Buffer) {
  if (!media.url || !media.directPath || media.mediaKey?.length !== 32 || media.fileEncSha256?.length !== 32 ||
      Number(media.fileLength) !== content.length || !media.fileSha256 ||
      !Buffer.from(media.fileSha256).equals(createHash('sha256').update(content).digest())) {
    throw new Error('Baileys devolvió una referencia multimedia incompleta o incoherente.')
  }
}

export async function uploadSoundSticker(assets: StickerAssets, upload: Upload) {
  const options = { upload, mediaUploadTimeoutMs: 30_000 }
  const { stickerMessage } = await prepareWAMessageMedia({ sticker: assets.webp }, options)
  const { audioMessage } = await prepareWAMessageMedia({
    audio: assets.ogg, mimetype: AUDIO_MIME, seconds: Math.ceil(assets.audioSeconds),
  }, options)
  if (!stickerMessage || !audioMessage) throw new Error('Falta una referencia multimedia.')
  checkMedia(stickerMessage, assets.webp)
  checkMedia(audioMessage, assets.ogg)
  if (Buffer.from(stickerMessage.mediaKey!).equals(Buffer.from(audioMessage.mediaKey!))) {
    throw new Error('Las dos cargas deben tener claves multimedia independientes.')
  }
  return soundSticker({ ...stickerMessage, width: 512, height: 512, isAnimated: true }, audioMessage)
}
