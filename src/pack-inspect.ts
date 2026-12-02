import { createHash } from 'node:crypto'
import { readFile, stat } from 'node:fs/promises'
import { extname } from 'node:path'
import { Uint8ArrayReader, Uint8ArrayWriter, ZipReader } from '@zip.js/zip.js'
import protobuf from 'protobufjs/minimal.js'
import { webpChunks } from './webp.ts'

const { Reader } = protobuf
const ZIP_LIMIT = 32 * 1024 * 1024
const MEMBER_LIMIT = 8 * 1024 * 1024
const MAX_MEMBERS = 300
const utf8 = new TextDecoder('utf-8', { fatal: true })
const sha256 = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex')
const ascii = (bytes: Buffer, start: number, length: number) => bytes.toString('latin1', start, start + length)

function oggInfo(bytes: Buffer) {
  let codec: string | undefined
  let channels: number | undefined
  let sourceSampleRate: number | undefined
  let seconds: number | undefined
  let opusSerial: number | undefined
  let preskip = 0
  let pages = 0
  let offset = 0
  while (offset + 27 <= bytes.length && ascii(bytes, offset, 4) === 'OggS') {
    const table = offset + 27
    const count = bytes[offset + 26]
    const start = table + count
    if (start > bytes.length) break
    const size = bytes.subarray(table, start).reduce((total, byte) => total + byte, 0)
    if (start + size > bytes.length) break
    const serial = bytes.readUInt32LE(offset + 14)
    if (size >= 19 && ascii(bytes, start, 8) === 'OpusHead') {
      codec = 'opus'
      opusSerial = serial
      channels = bytes[start + 9]
      preskip = bytes.readUInt16LE(start + 10)
      sourceSampleRate = bytes.readUInt32LE(start + 12)
    } else if (size >= 7 && ascii(bytes, start, 7) === '\x01vorbis') codec ??= 'vorbis'
    if (serial === opusSerial) {
      const granule = bytes.readBigInt64LE(offset + 6)
      if (granule > preskip) seconds = (Number(granule) - preskip) / 48_000
    }
    offset = start + size
    pages++
  }
  return { codec, channels, sourceSampleRate, seconds, pages, complete: pages > 0 && offset === bytes.length }
}

function stickerExif(payload: Buffer) {
  const tiff = ascii(payload, 0, 6) === 'Exif\0\0' ? payload.subarray(6) : payload
  const order = ascii(tiff, 0, 2)
  if (tiff.length < 10 || (order !== 'II' && order !== 'MM')) return
  const u16 = (offset: number) => order === 'II' ? tiff.readUInt16LE(offset) : tiff.readUInt16BE(offset)
  const u32 = (offset: number) => order === 'II' ? tiff.readUInt32LE(offset) : tiff.readUInt32BE(offset)
  if (u16(2) !== 42) return
  const ifd = u32(4)
  if (ifd + 2 > tiff.length) return
  const count = u16(ifd)
  for (let i = 0; i < count; i++) {
    const offset = ifd + 2 + i * 12
    if (offset + 12 > tiff.length) return
    if (u16(offset) !== 0x5741 || u16(offset + 2) !== 7) continue
    const size = u32(offset + 4)
    const start = size <= 4 ? offset + 8 : u32(offset + 8)
    if (size > 64_000 || start + size > tiff.length) return
    try { return JSON.parse(utf8.decode(tiff.subarray(start, start + size))) as unknown } catch { return }
  }
}

export function inspectWebp(bytes: Buffer) {
  const chunks = webpChunks(bytes)
  const extended = chunks.find(chunk => chunk.id === 'VP8X')?.payload
  const vp8 = chunks.find(chunk => chunk.id === 'VP8 ')?.payload
  const vp8l = chunks.find(chunk => chunk.id === 'VP8L')?.payload
  const frames = chunks.filter(chunk => chunk.id === 'ANMF')
  const animation = chunks.find(chunk => chunk.id === 'ANIM')?.payload
  let width: number | undefined
  let height: number | undefined
  if (extended?.length === 10) {
    width = extended.readUIntLE(4, 3) + 1
    height = extended.readUIntLE(7, 3) + 1
  } else if (vp8 && vp8.length >= 10 && vp8.readUIntLE(3, 3) === 0x2a019d) {
    width = vp8.readUInt16LE(6) & 0x3fff
    height = vp8.readUInt16LE(8) & 0x3fff
  } else if (vp8l && vp8l.length >= 5 && vp8l[0] === 0x2f) {
    const dimensions = vp8l.readUInt32LE(1)
    width = (dimensions & 0x3fff) + 1
    height = ((dimensions >>> 14) & 0x3fff) + 1
  }
  return {
    width, height, frames: frames.length, animated: Boolean(extended && (extended[0] & 2) && animation && frames.length),
    durationMs: frames.reduce((total, frame) => total + (frame.payload.length >= 16 ? frame.payload.readUIntLE(12, 3) : 0), 0),
    loop: animation?.length === 6 ? animation.readUInt16LE(4) : undefined,
    exif: chunks.filter(chunk => chunk.id === 'EXIF').map(chunk => stickerExif(chunk.payload)),
    chunks: chunks.map(({ id, payload }) => ({ id, bytes: payload.length,
      audio: ascii(payload, 0, 4) === 'OggS' ? oggInfo(payload) : undefined })),
  }
}

function protobufFields(bytes: Uint8Array, wanted?: number) {
  const reader = Reader.create(bytes)
  const fields = new Set<number>()
  let nested: Uint8Array | undefined
  let count = 0
  while (reader.pos < reader.len) {
    if (++count > 10_000) throw new Error('Demasiados campos.')
    const tag = reader.uint32()
    const field = tag >>> 3
    const wire = tag & 7
    if (!field || (wire !== 0 && wire !== 1 && wire !== 2 && wire !== 5)) throw new Error('Wire type inválido.')
    fields.add(field)
    if (field === wanted && wire === 2) nested = reader.bytes()
    else reader.skipType(wire)
  }
  return { fields: [...fields], nested }
}

function possibleProtobuf(bytes: Buffer, named: boolean) {
  if (!bytes.length || bytes.length > 2_000_000) return
  try {
    const top = protobufFields(bytes, 134)
    const message = top.nested && protobufFields(top.nested, 1).nested
    const sticker = message && protobufFields(message, 26).nested
    const audio = sticker && protobufFields(sticker, 26).nested
    const soundEnvelope = Boolean(audio?.length && protobufFields(audio).fields.length)
    if (named || soundEnvelope) return { kind: 'estructura candidata, sin identificación de esquema', soundEnvelope, fields: top.fields }
  } catch { /* No concluyente para Protobuf. */ }
}

function classify(name: string, bytes: Buffer) {
  if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WEBP') {
    try { return { mime: 'image/webp', webp: inspectWebp(bytes) } }
    catch (error) { return { mime: 'image/webp', invalidWebp: (error as Error).message } }
  }
  if (ascii(bytes, 0, 4) === 'OggS') return { mime: 'audio/ogg', audio: oggInfo(bytes) }
  if (bytes.length >= 24 && bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') {
    return { mime: 'image/png', image: { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) } }
  }
  if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WAVE') return { mime: 'audio/wav' }
  if (ascii(bytes, 0, 3) === 'ID3') return { mime: 'audio/mpeg' }
  if (ascii(bytes, 0, 4) === 'fLaC') return { mime: 'audio/flac' }
  if (ascii(bytes, 4, 4) === 'ftyp') return { mime: extname(name).toLowerCase() === '.m4a' ? 'audio/mp4' : 'application/mp4' }
  if (/^GIF8[79]a/.test(ascii(bytes, 0, 6))) return { mime: 'image/gif' }
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { mime: 'image/jpeg' }
  if (bytes.length <= 1_000_000 && (/\.json$/i.test(name) || ['{', '['].includes(ascii(bytes, 0, 1)))) {
    try { return { mime: 'application/json', json: JSON.parse(utf8.decode(bytes)) as unknown } }
    catch { if (/\.json$/i.test(name)) return { mime: 'application/json', invalidJson: true } }
  }
  if (bytes.length <= 64_000 && /\.txt$/i.test(name)) {
    try { return { mime: 'text/plain', text: utf8.decode(bytes) } } catch { /* Binario. */ }
  }
  return { mime: 'application/octet-stream', possibleProtobuf: possibleProtobuf(bytes, /\.(pb|protobuf|bin)$/i.test(name)) }
}

type Analysis = ReturnType<typeof classify>
type Member = Analysis & { name: string; compression: string; compressedBytes: number; bytes: number;
  magic: string; sha256: string }

export async function inspectArchive(archive: Buffer) {
  if (archive.length > ZIP_LIMIT || !['504b0304', '504b0506'].includes(archive.subarray(0, 4).toString('hex'))) {
    throw new Error('Se esperaba un ZIP de hasta 32 MiB con firma PK.')
  }
  const zip = new ZipReader(new Uint8ArrayReader(archive), { useWebWorkers: false })
  const entries: Member[] = []
  const names = new Set<string>()
  let expanded = 0
  try {
    for await (const entry of zip.getEntriesGenerator()) {
      const name = entry.filename
      if (names.size >= MAX_MEMBERS || names.has(name) || /^[\\/]|[\x00-\x1f]|^[A-Za-z]:/.test(name) ||
          name.split(/[\\/]/).includes('..')) throw new Error('Ruta, duplicado o recuento de entradas ZIP inválido.')
      names.add(name)
      if (entry.directory) continue
      expanded += entry.uncompressedSize
      if (entry.encrypted || entry.uncompressedSize > MEMBER_LIMIT || expanded > ZIP_LIMIT) {
        throw new Error('El ZIP está cifrado o excede los límites de inspección.')
      }
      const data = Buffer.from(await entry.getData(new Uint8ArrayWriter(), { checkSignature: true }))
      if (data.length !== entry.uncompressedSize) throw new Error(`Tamaño incorrecto en ${name}.`)
      entries.push({ name, compression: ({ 0: 'store', 8: 'deflate', 9: 'deflate64' } as Record<number, string>)[entry.compressionMethod] ?? `ZIP ${entry.compressionMethod}`,
        bytes: data.length, compressedBytes: entry.compressedSize, magic: data.subarray(0, 12).toString('hex'),
        sha256: sha256(data), ...classify(name, data) })
    }
  } finally { await zip.close() }

  const audioNames = entries.filter(entry => entry.mime.startsWith('audio/')).map(entry => entry.name)
  const images = entries.filter(entry => /^image\//.test(entry.mime))
  const associations = new Map<string, { visual: string; audio: string; evidence: string }>()
  const add = (visual: string, audio: string, evidence: string) => {
    associations.set(JSON.stringify([visual, audio, evidence]), { visual, audio, evidence })
  }
  const base = (name: string) => name.slice(0, name.length - extname(name).length)
  for (const image of images) {
    for (const audio of audioNames.filter(name => base(name) === base(image.name))) add(image.name, audio, 'nombre base común')
    for (const chunk of image.webp?.chunks ?? []) if (chunk.audio) add(image.name, chunk.id, 'bloque RIFF con Ogg')
  }
  for (const entry of entries.filter(entry => 'json' in entry)) {
    const objects = [entry.json]
    for (let i = 0; i < objects.length; i++) {
      const value = objects[i]
      if (!value || typeof value !== 'object') continue
      const children = Object.values(value) as unknown[]
      const mentions = children.flatMap(child => child && typeof child === 'object' && !Array.isArray(child)
        ? Object.values(child) as unknown[] : [child])
      for (const image of images.filter(image => mentions.includes(image.name))) {
        for (const audio of audioNames.filter(name => mentions.includes(name))) add(image.name, audio, `mismo objeto en ${entry.name}`)
      }
      objects.push(...children)
    }
  }
  return { signature: archive.subarray(0, 4).toString('hex'), format: 'ZIP', bytes: archive.length,
    entries, associations: [...associations.values()] }
}

export async function inspectPack(path: string) {
  const info = await stat(path)
  if (!info.isFile() || info.size > ZIP_LIMIT) throw new Error('Se requiere un paquete local de hasta 32 MiB.')
  return inspectArchive(await readFile(path))
}

export async function comparePacks(leftPath: string, rightPath: string) {
  const [left, right] = await Promise.all([inspectPack(leftPath), inspectPack(rightPath)])
  return {
    left, right,
    onlyLeft: left.entries.filter(entry => !right.entries.some(other => entry.name === other.name)).map(entry => entry.name),
    onlyRight: right.entries.filter(entry => !left.entries.some(other => entry.name === other.name)).map(entry => entry.name),
    changed: left.entries.filter(entry => right.entries.some(other => entry.name === other.name && entry.sha256 !== other.sha256)).map(entry => entry.name),
    identical: left.entries.flatMap(entry => right.entries.filter(other => entry.sha256 === other.sha256)
      .map(other => ({ left: entry.name, right: other.name }))),
  }
}
