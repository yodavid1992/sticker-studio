import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { stickerWebp } from './webp.ts'
import type { StickerMetadata } from './webp.ts'

const run = promisify(execFile)
const ffmpeg = process.env.FFMPEG_PATH || 'ffmpeg'
const ffprobe = process.env.FFPROBE_PATH || 'ffprobe'
const MAX_WEBP_BYTES = 500_000
const MAX_AUDIO_BYTES = 1_000_000

type Stream = { index: number; codec_type: string; codec_name: string; channels?: number;
  duration?: string; disposition?: { attached_pic?: number } }
type Probe = { format: { format_name: string; duration?: string }; streams: Stream[] }
export type StickerAssets = { webp: Buffer; ogg: Buffer; audioSeconds: number }

async function call(binary: string, args: string[]) {
  try {
    return (await run(binary, args, { timeout: 120_000, windowsHide: true })).stdout
  } catch (error) {
    const failure = error as NodeJS.ErrnoException & { stderr?: string }
    if (failure.code === 'ENOENT') throw new Error(`No se encontró ${binary}. Configura FFMPEG_PATH y FFPROBE_PATH.`)
    throw new Error(`${binary} falló${failure.stderr?.trim() ? `: ${failure.stderr.trim()}` : ' o agotó el tiempo de espera.'}`)
  }
}

async function localFile(path: string) {
  const absolute = resolve(path)
  if (!(await stat(absolute)).isFile()) throw new Error(`Se requiere un archivo local: ${path}`)
  return absolute
}

async function probe(path: string): Promise<Probe> {
  return JSON.parse(await call(ffprobe, ['-v', 'error', '-protocol_whitelist', 'file',
    '-show_streams', '-show_format', '-of', 'json', path]))
}

function duration(stream: Stream, input: Probe) {
  const seconds = Number(stream.duration ?? input.format.duration)
  return Number.isFinite(seconds) && seconds > 0 ? seconds : undefined
}

export async function packClips(inputPath: string, maxSeconds: number) {
  const path = await localFile(inputPath)
  const input = await probe(path)
  const video = input.streams.find(stream => stream.codec_type === 'video' && !stream.disposition?.attached_pic)
  const audio = input.streams.find(stream => stream.codec_type === 'audio')
  const length = video && audio && Math.min(duration(video, input) ?? 0, duration(audio, input) ?? 0)
  if (!length || length < 3) throw new Error('Se requiere un video de al menos tres segundos con audio.')
  const seconds = Math.min(maxSeconds, length / 3)
  const step = (length - seconds) / 2
  return [0, step, step * 2].map(start => ({ start, seconds }))
}

export async function packCover(inputPath: string) {
  const path = await localFile(inputPath)
  const directory = await mkdtemp(join(tmpdir(), 'sticker-studio-cover-'))
  const output = join(directory, 'cover.png')
  try {
    await call(ffmpeg, ['-nostdin', '-loglevel', 'error', '-protocol_whitelist', 'file', '-i', path,
      '-map', '0:V:0', '-vf', 'scale=96:96:force_original_aspect_ratio=decrease,format=rgba,pad=96:96:(ow-iw)/2:(oh-ih)/2:color=black@0',
      '-an', '-frames:v', '1', '-update', '1', output])
    const cover = await readFile(output)
    if (cover.length > 50_000) throw new Error('La portada supera 50 000 bytes.')
    return cover
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}

export async function webpFrameHashes(webp: Buffer) {
  const directory = await mkdtemp(join(tmpdir(), 'sticker-studio-frames-'))
  const path = join(directory, 'sticker.webp')
  try {
    await writeFile(path, webp)
    const output = await call(ffmpeg, ['-nostdin', '-loglevel', 'error', '-xerror', '-f', 'webp_anim', '-i', path,
      '-map', '0:v:0', '-f', 'framemd5', '-'])
    const frames = output.split(/\r?\n/).filter(line => line && !line.startsWith('#'))
      .map(line => line.split(',').at(-1)?.trim())
    if (frames.length < 2 || frames.some(frame => !frame || !/^[a-f0-9]{32}$/.test(frame))) {
      throw new Error('FFmpeg no pudo verificar varios fotogramas del WebP animado.')
    }
    return frames
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}

export async function convertMedia(inputPath: string, audioPath: string | undefined, maxSeconds: number,
  { start = 0, pack, marker }: { start?: number; pack?: StickerMetadata; marker?: { color: string; width: number } } = {}): Promise<StickerAssets> {
  const visualPath = await localFile(inputPath)
  const soundPath = audioPath ? await localFile(audioPath) : visualPath
  const visual = await probe(visualPath)
  const sound = soundPath === visualPath ? visual : await probe(soundPath)
  const video = visual.streams.find(stream => stream.codec_type === 'video' && !stream.disposition?.attached_pic)
  const audio = sound.streams.find(stream => stream.codec_type === 'audio')
  if (!video) throw new Error('La entrada visual necesita una pista de video, una imagen o un GIF.')
  if (!audio) throw new Error('Falta una pista de audio. Usa --audio con un archivo independiente.')

  const audioDuration = duration(audio, sound)
  const videoDuration = duration(video, visual)
  const seconds = Math.min(maxSeconds, audioDuration ? audioDuration - start : maxSeconds,
    audioPath || !videoDuration ? maxSeconds : videoDuration - start)
  if (seconds <= 0) throw new Error('El recorte empieza después de la última muestra disponible.')
  const directory = await mkdtemp(join(tmpdir(), 'sticker-studio-'))
  const oggPath = join(directory, 'sound.ogg')
  const webpPath = join(directory, 'visual.webp')
  const prefix = ['-nostdin', '-hide_banner', '-loglevel', 'error', '-y', '-protocol_whitelist', 'file']
  const seek = start ? ['-ss', String(start)] : []
  try {
    await call(ffmpeg, [...prefix, ...seek, '-i', soundPath, '-map', `0:${audio.index}`, '-t', String(seconds),
      '-vn', '-sn', '-dn', '-map_metadata', '-1', '-c:a', 'libopus', '-ac', '1', '-ar', '48000',
      '-b:a', '32k', '-vbr', 'off', '-f', 'ogg', oggPath])
    const ogg = await readFile(oggPath)
    const encodedAudio = await probe(oggPath)
    const stream = encodedAudio.streams[0]
    const audioSeconds = stream && duration(stream, encodedAudio)
    if (!audioSeconds || encodedAudio.format.format_name !== 'ogg' || encodedAudio.streams.length !== 1 ||
        stream.codec_name !== 'opus' || stream.channels !== 1 || ogg.length > MAX_AUDIO_BYTES) {
      throw new Error('El audio convertido debe ser un Ogg Opus mono válido.')
    }

    const visualSeconds = Math.min(audioSeconds, seconds)
    const mark = marker
      ? `,drawbox=x=16:y=16:w=${marker.width}:h=22:color=white:t=fill:replace=1` +
        `,drawbox=x=19:y=19:w=${marker.width - 6}:h=16:color=${marker.color}:t=fill:replace=1`
      : ''
    for (const [fps, quality] of [[15, 72], [12, 56], [10, 42], [8, 30], [6, 18]]) {
      const filter = `scale=512:512:force_original_aspect_ratio=decrease,format=yuva420p,` +
        `pad=512:512:(ow-iw)/2:(oh-ih)/2:color=black@0,setsar=1,` +
        `tpad=stop_mode=clone:stop_duration=${visualSeconds},fps=${fps}${mark}`
      await call(ffmpeg, [...prefix, ...(visual.format.format_name === 'gif' ? ['-ignore_loop', '1'] : []),
        ...seek, '-i', visualPath, '-map', `0:${video.index}`, '-an', '-sn', '-dn', '-map_metadata', '-1',
        '-vf', filter, '-t', String(Math.max(1 / fps, visualSeconds)), '-c:v', 'libwebp_anim',
        '-lossless', '0', '-compression_level', '6', '-quality', String(quality), '-loop', '0', '-f', 'webp', webpPath])
      const webp = stickerWebp(await readFile(webpPath), Math.max(1, Math.round(visualSeconds * 1000)), pack)
      if (webp.length <= MAX_WEBP_BYTES) return { webp, ogg, audioSeconds: visualSeconds }
    }
    throw new Error('El WebP supera 500 000 bytes. Reduce la duración con --seconds.')
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}
