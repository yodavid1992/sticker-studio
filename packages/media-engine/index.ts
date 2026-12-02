import { execFile } from 'node:child_process'
import { copyFile, open, readFile, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import type { Editor, Format, Media } from '../shared/index.ts'
import { stickerWebp, webpChunks } from '../../src/webp.ts'

const run = promisify(execFile)
type Stream = { codec_type: string; codec_name: string; width?: number; height?: number; duration?: string; disposition?: { attached_pic?: number } }
export type MediaInfo = Omit<Media, 'id'>

export function command(binary: 'ffmpeg' | 'ffprobe', args: string[], cwd?: string, signal?: AbortSignal) {
  return run(process.env[binary === 'ffmpeg' ? 'FFMPEG_PATH' : 'FFPROBE_PATH'] || binary, args, {
    cwd, signal, timeout: 120_000, maxBuffer: 2 * 1024 * 1024, windowsHide: true,
  })
}

export async function inspectMedia(path: string, maxDuration: number, signal?: AbortSignal): Promise<MediaInfo> {
  const header = Buffer.alloc(32)
  const file = await open(path, 'r')
  try { await file.read(header) } finally { await file.close() }
  const ascii = header.toString('latin1')
  const webp = ascii.startsWith('RIFF') && ascii.slice(8, 12) === 'WEBP'
  const png = header.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))
  const gif = /^GIF8[79]a/.test(ascii)
  const jpeg = header[0] === 255 && header[1] === 216 && header[2] === 255
  const wave = ascii.startsWith('RIFF') && ascii.slice(8, 12) === 'WAVE'
  const iso = ascii.slice(4, 8) === 'ftyp'
  const matroska = header.readUInt32BE(0) === 0x1a45dfa3
  const ogg = ascii.startsWith('OggS')
  const framedAudio = ascii.startsWith('ID3') || (header[0] === 255 && (header[1] & 224) === 224)
  if (!(webp || png || gif || jpeg || wave || iso || matroska || ogg || framedAudio)) throw new Error('UNSUPPORTED_MEDIA')
  const result = await command('ffprobe', ['-v', 'error', '-protocol_whitelist', 'file',
    '-show_streams', '-show_format', '-of', 'json', path], undefined, signal).catch(() => { throw new Error('INVALID_MEDIA') })
  const info = JSON.parse(result.stdout) as { streams: Stream[]; format: { format_name: string; duration?: string } }
  const visual = info.streams.find(stream => stream.codec_type === 'video' && !stream.disposition?.attached_pic)
  const audio = info.streams.find(stream => stream.codec_type === 'audio')
  if ((!visual && !audio) || (visual && !['h264', 'hevc', 'av1', 'vp8', 'vp9', 'webp', 'webp_anim', 'png', 'mjpeg', 'gif', 'mpeg4', 'prores'].includes(visual.codec_name)) ||
      (audio && !/^(aac|opus|mp3|vorbis|alac|flac|pcm_[a-z0-9]+)$/.test(audio.codec_name))) throw new Error('UNSUPPORTED_MEDIA')
  if (visual && ((visual.width ?? 0) * (visual.height ?? 0) > 3840 * 2160 || !visual.width || !visual.height)) throw new Error('MEDIA_RESOLUTION')
  let duration = Number(info.format.duration ?? visual?.duration ?? audio?.duration)
  let animatedWebp = false
  if (webp) {
    const chunks = webpChunks(await readFile(path))
    const frames = chunks.filter(chunk => chunk.id === 'ANMF')
    animatedWebp = frames.length > 0
    if (animatedWebp) duration = frames.reduce((ms, frame) => ms + frame.payload.readUIntLE(12, 3), 0) / 1000
  }
  const still = (webp && !animatedWebp) || png || jpeg
  if (!still && (!Number.isFinite(duration) || duration <= 0 || duration > maxDuration)) throw new Error('MEDIA_DURATION')
  const mime = webp ? 'image/webp' : png ? 'image/png' : jpeg ? 'image/jpeg' : gif ? 'image/gif' : wave ? 'audio/wav' :
    iso ? (visual ? 'video/mp4' : 'audio/mp4') : matroska ? (visual ? 'video/webm' : 'audio/webm') :
    ogg ? 'audio/ogg' : audio?.codec_name === 'aac' ? 'audio/aac' : 'audio/mpeg'
  return { kind: still ? 'image' : (gif || animatedWebp) ? 'animation' : visual ? 'video' : 'audio',
    mime, duration: still ? null : duration, width: visual?.width ?? null, height: visual?.height ?? null,
    hasAudio: !!audio, bytes: (await stat(path)).size }
}

const fixed = (number: number) => Number(number.toFixed(4)).toString()
const flags = ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y', '-protocol_whitelist', 'file',
  '-filter_threads', '1', '-threads', '2']

async function textFilters(cwd: string, e: Editor) {
  if (!e.text.trim() && !e.emoji) return []
  const fonts = [process.env.STICKER_FONT_PATH, join(process.env.WINDIR || 'C:/Windows', 'Fonts', 'segoeui.ttf'),
    '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', '/System/Library/Fonts/Supplemental/Arial Unicode.ttf']
  let selected = false
  for (const name of fonts) {
    if (!name) continue
    try { await copyFile(name, join(cwd, 'overlay.ttf')); selected = true; break } catch { /* Try the next installed font. */ }
  }
  if (!selected) throw new Error('FONT_UNAVAILABLE')
  const filters = []
  if (e.text.trim()) {
    await writeFile(join(cwd, 'title.txt'), e.text.replace(/[\u0000-\u0008\u000b-\u001f]/g, ''), 'utf8')
    const x = { left: '20', center: '(w-tw)/2', right: 'w-tw-20' }[e.textAlign]
    const y = { top: '24', center: '(h-th)/2', bottom: 'h-th-34' }[e.textPosition]
    filters.push(`drawtext=fontfile=overlay.ttf:textfile=title.txt:expansion=none:fontsize=${e.textSize}:fontcolor=0x${e.textColor.slice(1)}:borderw=${e.outline ? 3 : 0}:bordercolor=black:x=${x}:y=${y}`)
  }
  if (e.emoji) {
    await writeFile(join(cwd, 'symbol.txt'), e.emoji, 'utf8')
    filters.push('drawtext=fontfile=overlay.ttf:textfile=symbol.txt:expansion=none:fontsize=64:fontcolor=0xffda6a:borderw=2:bordercolor=black:x=w-tw-24:y=24')
  }
  return filters
}

function seek(start: number) { return start > 0 ? ['-ss', fixed(start)] : [] }
function visualArgs(media: MediaInfo) {
  if (media.mime === 'image/gif') return ['-ignore_loop', '1']
  if (media.mime === 'image/webp' && media.kind === 'animation') return ['-f', 'webp_anim']
  return []
}

export async function renderSticker(cwd: string, visual: { path: string; info: MediaInfo },
  audio: { path: string; info: MediaInfo } | undefined, e: Editor, signal: AbortSignal, optimizing: () => void) {
  if (visual.info.kind === 'audio') throw new Error('VISUAL_REQUIRED')
  const staticMode = e.kind === 'static'
  const start = visual.info.kind === 'image' ? 0 : e.start
  if (visual.info.duration !== null && start >= visual.info.duration) throw new Error('TRIM_INVALID')
  const audioSource = audio ?? visual
  const audioStart = audio ? e.audioStart : start + e.audioStart
  if (e.kind === 'sound' && (!audioSource.info.hasAudio || e.mute || e.volume === 0)) throw new Error('AUDIO_REQUIRED')
  const audioRate = e.audioSpeed * (audio ? 1 : e.speed)
  const requested = e.duration
  if (e.kind === 'sound' && audioSource.info.duration !== null && audioStart >= audioSource.info.duration) throw new Error('TRIM_INVALID')
  const duration = e.kind === 'sound' && audioSource.info.duration !== null
    ? Math.min(requested, (audioSource.info.duration - audioStart) / audioRate) : requested
  if (e.kind === 'sound' && duration < 1) throw new Error('TRIM_INVALID')
  const target = Math.round(512 * e.zoom)
  const bg = e.background === 'transparent' ? 'black@0' : '0x' + e.background.slice(1)
  const rotation = e.rotation === 90 ? ['transpose=clock'] : e.rotation === 270 ? ['transpose=cclock'] : e.rotation === 180 ? ['hflip', 'vflip'] : []
  const effect = e.effect === 'mono' ? ['hue=s=0'] : e.effect === 'vivid' ? ['eq=contrast=1.13:saturation=1.32'] : []
  const overlays = await textFilters(cwd, e)
  const base = [...rotation, `scale=${target}:${target}:force_original_aspect_ratio=${e.fit === 'cover' ? 'increase' : 'decrease'}`,
    'setsar=1', 'format=yuva420p', ...effect,
    `pad=w='max(iw,512)':h='max(ih,512)':x='clip((ow-iw)/2+${e.x},0,ow-iw)':y='clip((oh-ih)/2+${e.y},0,oh-ih)':color=${bg}`,
    `crop=512:512:x='clip((iw-512)/2-${e.x},0,iw-512)':y='clip((ih-512)/2-${e.y},0,ih-512)'`, ...overlays]
  const input = [...flags, ...visualArgs(visual.info), ...seek(start), '-i', visual.path, '-map', '0:V:0', '-an', '-sn', '-dn', '-map_metadata', '-1']
  const passes = [[e.fps, 78], [Math.min(e.fps, 12), 60], [Math.min(e.fps, 9), 38], [6, 20]]
  let bytes = 0
  for (const [index, [fps, quality]] of passes.entries()) {
    if (index) optimizing()
    const timed = staticMode ? [] : [`setpts=PTS/${e.speed}`, `tpad=stop_mode=clone:stop_duration=${fixed(duration)}`, `fps=${fps}`]
    await command('ffmpeg', [...input, '-vf', [...base, ...timed].join(','),
      ...(staticMode ? ['-frames:v', '1'] : ['-t', fixed(duration)]), '-c:v', staticMode ? 'libwebp' : 'libwebp_anim',
      '-quality', String(quality), '-compression_level', '5', ...(staticMode ? [] : ['-loop', '0']), '-f', 'webp', 'visual.webp'], cwd, signal)
    const output = stickerWebp(await readFile(join(cwd, 'visual.webp')), Math.round(duration * 1000), undefined, !staticMode)
    if (output.length <= (staticMode ? 100_000 : 500_000)) {
      await writeFile(join(cwd, 'visual.webp'), output)
      bytes = output.length
      break
    }
  }
  if (!bytes) throw new Error('STICKER_TOO_LARGE')
  await command('ffmpeg', [...input, '-vf', base.join(',') + ',format=rgba', '-frames:v', '1', '-update', '1', 'preview.png'], cwd, signal)
  if (e.kind === 'sound') {
    const fadeOut = Math.min(duration, e.fadeOut)
    const filters = [`atempo=${fixed(audioRate)}`, ...(e.normalize ? ['dynaudnorm'] : []), `volume=${e.volume}`,
      ...(e.fadeIn ? [`afade=t=in:d=${fixed(Math.min(duration, e.fadeIn))}`] : []),
      ...(fadeOut ? [`afade=t=out:st=${fixed(duration - fadeOut)}:d=${fixed(fadeOut)}`] : [])]
    await command('ffmpeg', [...flags, ...seek(audioStart), '-i', audioSource.path, '-map', '0:a:0',
      '-vn', '-sn', '-dn', '-af', filters.join(','), '-t', fixed(duration), '-map_metadata', '-1',
      '-ac', '1', '-ar', '48000', '-c:a', 'libopus', '-b:a', '32k', '-vbr', 'off', 'audio.ogg'], cwd, signal)
    const ogg = await readFile(join(cwd, 'audio.ogg'))
    if (ogg.length > 1_000_000 || !ogg.includes('OpusHead')) throw new Error('INVALID_AUDIO')
    bytes += ogg.length
  }
  return { seconds: staticMode ? 0 : duration, bytes }
}

export async function exportMedia(cwd: string, e: Editor, format: Format, signal?: AbortSignal) {
  if (format === 'webp') return 'visual.webp'
  if (format === 'png') return 'preview.png'
  if (format === 'ogg') return 'audio.ogg'
  const output = 'export.' + format
  if (format === 'mp3') await command('ffmpeg', [...flags, '-i', 'audio.ogg', '-c:a', 'libmp3lame', '-q:a', '4', output], cwd, signal)
  if (format === 'gif') await command('ffmpeg', [...flags, '-f', 'webp_anim', '-i', 'visual.webp',
    '-vf', 'fps=12', '-loop', '0', output], cwd, signal)
  if (format === 'mp4') await command('ffmpeg', [...flags, '-f', 'webp_anim', '-i', 'visual.webp',
    ...(e.kind === 'sound' ? ['-i', 'audio.ogg', '-map', '0:v:0', '-map', '1:a:0', '-c:a', 'aac'] : ['-an']),
    '-vf', 'fps=24,format=yuv420p', '-c:v', 'libx264', '-preset', 'fast', '-movflags', '+faststart', output], cwd, signal)
  return output
}
