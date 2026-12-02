import { createHash } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Uint8ArrayReader, Uint8ArrayWriter, ZipWriter } from '@zip.js/zip.js'
import { convertMedia, packClips, packCover, webpFrameHashes } from './media.ts'
import type { StickerAssets } from './media.ts'
import { inspectArchive, inspectWebp } from './pack-inspect.ts'
import { riffChunk, webpChunks } from './webp.ts'

const pack = { id: 'sticker-studio-sound-pack', title: 'Sticker Studio Sound Pack', author: 'Sticker Studio' }
const experimentalChunk = 'STAU'
const markers = [{ color: '0xf15854', width: 28 }, { color: '0x27b680', width: 48 }, { color: '0x4989f5', width: 68 }]
const outputNames = {
  standard: '01-standard.wastickers', sidecar: '02-audio-sidecar.wastickers',
  manifest: '03-audio-manifest.wastickers', riff: '04-audio-riff.wastickers',
}
type Variant = keyof typeof outputNames
type Clip = StickerAssets & { start: number }

export function parseVariant(value = 'standard'): Variant | 'all' {
  if (value === 'all' || Object.hasOwn(outputNames, value)) return value as Variant | 'all'
  throw new Error('--variant admite standard, sidecar, manifest, riff o all.')
}

export function attachRiffAudio(webp: Buffer, ogg: Buffer) {
  const chunks = webpChunks(webp)
  if (ogg.toString('ascii', 0, 4) !== 'OggS' || chunks.some(chunk => chunk.id === experimentalChunk)) {
    throw new Error('Se requiere un WebP sin STAU y un Ogg para el experimento RIFF.')
  }
  const encoded = Buffer.concat([webp, riffChunk(experimentalChunk, ogg)])
  encoded.writeUInt32LE(encoded.length - 8, 4)
  const stored = webpChunks(encoded).at(-1)
  if (!stored?.payload.equals(ogg)) throw new Error('El audio no se conservó al construir RIFF.')
  return encoded
}

function resource(file: string, mime: string, bytes: Buffer, durationSeconds: number) {
  return { file, mime, durationSeconds, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') }
}

export async function encodePack(variant: Variant, cover: Buffer, clips: Clip[], metadata = pack) {
  if (clips.length < 3 || clips.length > 30) throw new Error('Se requieren entre 3 y 30 stickers.')
  const zip = new ZipWriter(new Uint8ArrayWriter(), { useWebWorkers: false, dataDescriptor: false })
  const add = (name: string, bytes: Buffer, level = 0) => zip.add(name, new Uint8ArrayReader(bytes), { level })
  await add('author.txt', Buffer.from(metadata.author, 'utf8'), 6)
  await add('title.txt', Buffer.from(metadata.title, 'utf8'), 6)
  await add('cover.png', cover)
  const stickers = []
  for (const [index, clip] of clips.entries()) {
    const id = String(index + 1).padStart(3, '0')
    const stem = variant === 'standard' || variant === 'riff' ? String(1_700_000_001 + index) : id
    const visual = `${stem}.webp`
    const sound = `${stem}.ogg`
    const webp = variant === 'riff' ? attachRiffAudio(clip.webp, clip.ogg) : clip.webp
    const image = inspectWebp(webp)
    if (webp.length > (image.animated ? 500_000 : 100_000) || image.width !== 512 || image.height !== 512 ||
        (variant !== 'standard' && !image.animated)) {
      throw new Error(`El sticker ${id} incumple las condiciones del paquete.`)
    }
    await add(visual, webp)
    if (variant === 'sidecar' || variant === 'manifest') await add(sound, clip.ogg)
    if (variant === 'manifest') stickers.push({ id, startSeconds: clip.start,
      visual: resource(visual, 'image/webp', clip.webp, image.durationMs / 1000),
      audio: resource(sound, 'audio/ogg; codecs=opus', clip.ogg, clip.audioSeconds) })
  }
  if (variant === 'manifest') await add('manifest.json', Buffer.from(JSON.stringify({
    format: 'sticker-studio-experimental-audio-pack', experimental: true, version: 1, pack: metadata, stickers,
  }, null, 2) + '\n', 'utf8'), 6)
  const archive = Buffer.from(await zip.close())
  const inspection = await inspectArchive(archive)
  const image = inspection.entries.find(entry => entry.name === 'cover.png')?.image
  if (image?.width !== 96 || image.height !== 96 || cover.length > 50_000) throw new Error('Portada PNG inválida.')
  const pairs = inspection.associations.filter(pair => pair.evidence !== 'nombre base común' || variant === 'sidecar')
  if (pairs.length !== (variant === 'standard' ? 0 : clips.length)) throw new Error('Asociaciones de audio ausentes o inesperadas.')
  return archive
}

export async function generatePacks(input: string, seconds: number, variant: Variant | 'all', directory: string) {
  const variants = variant === 'all' ? Object.keys(outputNames) as Variant[] : [variant]
  const segments = await packClips(input, seconds)
  const cover = await packCover(input)
  const clips: Clip[] = []
  const visualSignatures = new Set<string>()
  for (const [index, segment] of segments.entries()) {
    const converted = await convertMedia(input, undefined, segment.seconds, { start: segment.start, pack, marker: markers[index] })
    const frames = await webpFrameHashes(converted.webp)
    visualSignatures.add(frames.join(','))
    if (variants.includes('riff')) {
      const withAudio = attachRiffAudio(converted.webp, converted.ogg)
      const riffFrames = await webpFrameHashes(withAudio)
      if (frames.join(',') !== riffFrames.join(',')) throw new Error('STAU modificó los fotogramas decodificados.')
    }
    clips.push({ ...converted, start: segment.start })
  }
  if (visualSignatures.size !== clips.length) throw new Error('El video no produjo tres recortes visualmente distinguibles.')
  await mkdir(directory, { recursive: true })
  for (const item of variants) {
    const path = join(directory, outputNames[item])
    const bytes = await encodePack(item, cover, clips)
    await writeFile(path, bytes, { flag: 'wx' })
    console.log(`${path} | ${bytes.length} bytes`)
  }
}
