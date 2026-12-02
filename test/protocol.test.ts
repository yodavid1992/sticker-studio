import assert from 'node:assert/strict'
import { createDecipheriv, createHash, createHmac } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { encodeWAMessage, getMediaKeys, proto, unpadRandomMax16 } from 'baileys'
import { AUDIO_MIME, decodeSoundSticker, installSoundStickerEncoder, uploadSoundSticker } from '../src/protocol.ts'
import { matchesPhoneJid } from '../src/whatsapp.ts'

test('acepta el alias mexicano solo para el mismo número y dominio telefónico', () => {
  assert(matchesPhoneJid('5215500000000:2@s.whatsapp.net', '525500000000'))
  assert(matchesPhoneJid('525500000000@s.whatsapp.net', '5215500000000'))
  assert(!matchesPhoneJid('5215500000001@s.whatsapp.net', '525500000000'))
  assert(!matchesPhoneJid('5215500000000@lid', '525500000000'))
})

test('Baileys cifra dos recursos y el relay serializa un único Sound Sticker', async () => {
  const assets = { webp: Buffer.from('fixture sticker'), ogg: Buffer.from('fixture audio'), audioSeconds: 1.25 }
  const encrypted = new Map<string, Buffer>()
  installSoundStickerEncoder()
  const content = await uploadSoundSticker(assets, async (path, { mediaType, fileEncSha256B64 }) => {
    const ciphertext = await readFile(path)
    assert.equal(createHash('sha256').update(ciphertext).digest('base64'), fileEncSha256B64)
    assert(!encrypted.has(mediaType))
    encrypted.set(mediaType, ciphertext)
    return { mediaUrl: `https://example.invalid/${mediaType}`, directPath: `/testing/${mediaType}` }
  })
  assert.deepEqual([...encrypted.keys()], ['sticker', 'audio'])
  assert(content.stickerMessage)
  const wire = unpadRandomMax16(encodeWAMessage(content))
  assert.equal(Buffer.from(wire).readUInt16LE(0), 0x08b2) // field 134, length-delimited
  const base = proto.Message.decode(wire)
  assert(!base.stickerMessage && !base.audioMessage && !base.videoMessage)
  const { stickerMessage, audioMessage } = decodeSoundSticker(wire)
  assert.equal(stickerMessage.mimetype, 'image/webp')
  assert.equal(stickerMessage.isAnimated, true)
  assert.equal(stickerMessage.width, 512)
  assert.equal(stickerMessage.height, 512)
  assert.equal(audioMessage.mimetype, AUDIO_MIME)
  assert.equal(audioMessage.seconds, 2)
  assert.equal(audioMessage.ptt, null)
  assert.notDeepEqual(stickerMessage.mediaKey, audioMessage.mediaKey)

  for (const [kind, media, expected] of [['sticker', stickerMessage, assets.webp], ['audio', audioMessage, assets.ogg]] as const) {
    const body = encrypted.get(kind)!
    const ciphertext = body.subarray(0, -10)
    const { cipherKey, iv, macKey } = await getMediaKeys(media.mediaKey, kind)
    assert(macKey)
    assert.deepEqual(body.subarray(-10), createHmac('sha256', macKey).update(iv).update(ciphertext).digest().subarray(0, 10))
    const decipher = createDecipheriv('aes-256-cbc', cipherKey, iv)
    assert.deepEqual(Buffer.concat([decipher.update(ciphertext), decipher.final()]), expected)
  }

  const linkedDevice = unpadRandomMax16(encodeWAMessage({ deviceSentMessage: {
    destinationJid: '1234567@s.whatsapp.net', message: content,
  } }))
  assert(Buffer.from(linkedDevice).includes(Buffer.from(wire)))
  const plain = unpadRandomMax16(encodeWAMessage({ stickerMessage: { width: 512 } }))
  assert.equal(proto.Message.decode(plain).stickerMessage?.width, 512)
})
