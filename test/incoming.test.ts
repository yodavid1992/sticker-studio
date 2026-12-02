import assert from 'node:assert/strict'
import test from 'node:test'
import { proto, unpadRandomMax16, writeRandomPadMax16 } from 'baileys'
import protobuf from 'protobufjs/minimal.js'
import { eligibleIncoming } from '../src/inspect-incoming.ts'
import { createWireCapture, inspectMessageWire } from '../src/incoming-wire.ts'

const { Writer } = protobuf

test('reporta un sticker y un paquete convencional sin imprimir los valores privados', () => {
  const privateValue = 'private.example/529999999999'
  const visual = proto.Message.encode({ stickerMessage: {
    url: privateValue, directPath: privateValue, mediaKey: Buffer.alloc(32, 171), width: 512, isAnimated: true,
  } }).finish()
  const sticker = inspectMessageWire(visual)
  assert.equal(sticker?.type, 'sticker convencional')
  assert.equal(sticker.sticker?.reference.mediaKey, true)
  assert.equal(sticker.sticker?.width, 512)
  assert(!JSON.stringify(sticker).includes(privateValue))

  const pack = inspectMessageWire(proto.Message.encode({ stickerPackMessage: {
    stickerPackId: privateValue, name: 'Sticker Studio', publisher: privateValue, directPath: privateValue,
    mediaKey: Buffer.alloc(32, 171), stickerPackOrigin: proto.Message.StickerPackMessage.StickerPackOrigin.USER_CREATED,
    stickers: [{ fileName: privateValue, mimetype: 'image/webp', isAnimated: true }, { fileName: 'another.webp' }],
  } }).finish())
  assert.equal(pack?.type, 'paquete de stickers')
  assert.equal(pack.pack?.stickerCount, 2)
  assert.equal(pack.pack?.metadata.name, 'Sticker Studio')
  assert.equal(pack.pack?.metadata.publisherPresent, true)
  assert.equal(pack.pack?.metadata.origin, 'USER_CREATED')
  assert.equal(pack.pack?.stickers[0].mimetype, 'image/webp')
  assert.deepEqual(pack.pack?.possibleAudioFields, [])
  assert(!JSON.stringify(pack).includes(privateValue))
})

test('conserva la estructura de los campos desconocidos antes de WAProto y restaura el decodificador', () => {
  const audio = Writer.create().uint32(18).string('audio/ogg; codecs=opus').uint32(40).uint32(5).finish()
  const sticker = Writer.create().uint32(192).uint32(0).uint32(210).bytes(audio).finish()
  const inner = Writer.create().uint32(210).bytes(sticker).finish()
  const envelope = Writer.create().uint32(10).bytes(inner).finish()
  const wire = Buffer.from(Writer.create().uint32(1074).bytes(envelope).finish())
  assert.equal(proto.Message.decode(wire).stickerMessage, null)
  const original = proto.Message.decode
  const capture = createWireCapture()
  try {
    assert.equal(capture.report(proto.Message.decode(wire)), undefined)
    const padded = writeRandomPadMax16(wire)
    capture.remember(padded)
    const decoded = proto.Message.decode(unpadRandomMax16(padded))
    const report = capture.report(decoded)
    assert.equal(report?.nested?.[0].number, 134)
    assert.equal(report.nested?.[0].message?.sticker?.audio?.seconds, 5)
    assert(report.nested?.[0].message?.sticker?.fields.some(field => field.number === 24 && field.wire === 0))
    const different = Buffer.from(wire)
    different[different.length - 1] = 6
    assert.equal(capture.report(proto.Message.decode(different)), undefined)
  } finally { capture.close() }
  assert.equal(proto.Message.decode, original)
})

test('limita la inspección al contacto autorizado, mensajes recientes y entrantes', () => {
  const peer = '525500000000'
  const lids = new Set(['987654321'])
  const make = (remoteJid: string, fromMe = false, messageTimestamp = 100, remoteJidAlt?: string) => ({
    key: { id: 'fixture', remoteJid, fromMe, remoteJidAlt }, messageTimestamp, message: { stickerMessage: {} },
  })
  assert(eligibleIncoming(make('5215500000000@s.whatsapp.net'), peer, lids, 100))
  assert(eligibleIncoming(make('987654321:1@lid'), peer, lids, 100))
  assert(eligibleIncoming(make('111111111@lid', false, 100, '525500000000@s.whatsapp.net'), peer, lids, 100))
  assert(!eligibleIncoming(make('111111111@lid'), peer, lids, 100))
  assert(!eligibleIncoming(make('123@g.us', false, 100, '525500000000@s.whatsapp.net'), peer, lids, 100))
  assert(!eligibleIncoming(make('525500000000@s.whatsapp.net', true), peer, lids, 100))
  assert(!eligibleIncoming(make('525500000000@s.whatsapp.net', false, 99), peer, lids, 100))
})
