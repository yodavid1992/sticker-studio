import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'
import { Uint8ArrayReader, Uint8ArrayWriter, ZipWriter } from '@zip.js/zip.js'
import { inspectArchive, inspectWebp } from '../src/pack-inspect.ts'
import { attachRiffAudio, encodePack, parseVariant } from '../src/pack.ts'
import { riffChunk, stickerWebp, webpChunks } from '../src/webp.ts'

// Structural fixtures. The pack command separately decodes the real video outputs with FFmpeg.
const cover = Buffer.from('89504e470d0a1a0a0000000d494844520000006000000060', 'hex')
function ogg() {
  const head = Buffer.alloc(47)
  head.write('OggS')
  head[26] = 1
  head[27] = 19
  head.write('OpusHead', 28)
  head[36] = 1
  head[37] = 1
  head.writeUInt32LE(48_000, 40)
  return head
}

function visual(index: number) {
  const data = Buffer.concat([Buffer.from('RIFF\0\0\0\0WEBP'), riffChunk('VP8 ', Buffer.from([index]))])
  data.writeUInt32LE(data.length - 8, 4)
  return stickerWebp(data, 2000)
}

const clips = [0, 1, 2].map(index => ({ start: index * 2, webp: visual(index), ogg: ogg(), audioSeconds: 2 }))

test('genera cuatro ZIP con tres WebP y las asociaciones de audio previstas', async () => {
  for (const variant of ['standard', 'sidecar', 'manifest', 'riff'] as const) {
    const report = await inspectArchive(await encodePack(variant, cover, clips))
    assert.equal(report.signature, '504b0304')
    assert.equal(report.entries.filter(entry => entry.mime === 'image/webp').length, 3)
    assert.equal(report.entries.find(entry => entry.name === 'title.txt')?.text, 'Sticker Studio Sound Pack')
    const independent = variant === 'sidecar' || variant === 'manifest'
    assert.equal(report.entries.filter(entry => entry.audio?.codec === 'opus').length, independent ? 3 : 0)
    assert.equal(report.associations.filter(pair => pair.evidence === 'bloque RIFF con Ogg').length, variant === 'riff' ? 3 : 0)
    if (variant === 'manifest') {
      const manifest = report.entries.find(entry => entry.name === 'manifest.json')?.json as {
        experimental: boolean; stickers: { visual: { file: string; sha256: string }; audio: { sha256: string } }[]
      }
      assert.equal(manifest.experimental, true)
      assert.equal(manifest.stickers[0].visual.file, '001.webp')
      assert.equal(manifest.stickers[0].visual.sha256, createHash('sha256').update(clips[0].webp).digest('hex'))
      assert.equal(manifest.stickers[0].audio.sha256, report.entries.find(entry => entry.name === '001.ogg')?.sha256)
      assert.equal(report.associations.filter(pair => pair.evidence.includes('manifest.json')).length, 3)
    }
  }
  assert.throws(() => parseVariant('protobuf'))
  await assert.rejects(encodePack('standard', cover, clips.slice(0, 2)), /3 y 30/)
})

test('conserva los bloques visuales y alinea el bloque experimental RIFF', () => {
  const original = clips[0].webp
  const audio = clips[0].ogg
  const extended = attachRiffAudio(original, audio)
  assert.equal(extended.length % 2, 0)
  assert.equal(extended.readUInt32LE(4), extended.length - 8)
  const parts = webpChunks(extended)
  assert.deepEqual(parts.slice(0, -1), webpChunks(original))
  assert.equal(parts.at(-1)?.id, 'STAU')
  assert.deepEqual(parts.at(-1)?.payload, audio)
  assert.equal(inspectWebp(extended).chunks.at(-1)?.audio?.channels, 1)
  assert.throws(() => attachRiffAudio(extended, audio), /sin STAU/)
  extended[extended.length - 1] = 1
  assert.throws(() => webpChunks(extended), /Relleno/)
})

test('rechaza ZIP inválidos y detecta una estructura Protobuf sin exponer su payload', async () => {
  await assert.rejects(inspectArchive(Buffer.from('no es ZIP')), /firma PK/)
  const zip = new ZipWriter(new Uint8ArrayWriter(), { useWebWorkers: false })
  // Synthetic wire shape 134 → 1 → 26 → 26, with a single varint under the audio field.
  const wire = Buffer.from('b2080a0a08d20105d201020801', 'hex')
  const payload = Buffer.from('unique CRC test payload')
  await zip.add('candidate.pb', new Uint8ArrayReader(wire), { level: 0 })
  await zip.add('stored.txt', new Uint8ArrayReader(payload), { level: 0 })
  const archive = Buffer.from(await zip.close())
  const report = await inspectArchive(archive)
  assert.equal(report.entries[0].possibleProtobuf?.soundEnvelope, true)
  const start = archive.indexOf(payload)
  assert(start > 0)
  archive[start] ^= 1
  await assert.rejects(inspectArchive(archive), /signature|crc/i)
})
