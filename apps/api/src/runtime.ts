import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Creation, Editor, Format, JobView, Media, Result } from '../../../packages/shared/index.ts'
import { renderSticker } from '../../../packages/media-engine/index.ts'
import type { Config } from './config.ts'

type Owned = { owner: string; touched: number; pins: number }
export type Asset = Owned & { path: string; info: Media }
export type Generated = Owned & Result & { dir: string; editor: Editor; exports: Map<Format, Promise<string>> }
export type Job = Owned & JobView & { abort: AbortController; run(): Promise<void> }

export class Runtime {
  readonly assets = new Map<string, Asset>()
  readonly stickers = new Map<string, Generated>()
  readonly jobs = new Map<string, Job>()
  readonly packs = new Map<string, Owned & { path: string }>()
  readonly queue: Job[] = []
  readonly config: Config
  readonly directory: string
  running = 0
  closing = false
  private constructor(config: Config, directory: string) { this.config = config; this.directory = directory }
  static async start(config: Config) { return new Runtime(config, await mkdtemp(join(tmpdir(), 'sticker-studio-v1-'))) }

  owned<T extends Owned>(items: Map<string, T>, id: string, owner: string) {
    const item = items.get(id)
    if (!item || item.owner !== owner) throw new Error('NOT_FOUND')
    item.touched = Date.now()
    return item
  }

  generate(owner: string, request: Creation) {
    if (this.queue.length >= this.config.JOB_QUEUE_MAX_SIZE || this.jobs.size >= 1000 || this.closing) throw new Error('QUEUE_FULL')
    const visual = this.owned(this.assets, request.visualId, owner)
    const audio = request.audioId ? this.owned(this.assets, request.audioId, owner) : undefined
    if (visual.info.kind === 'audio') throw new Error('VISUAL_REQUIRED')
    visual.pins++
    if (audio) audio.pins++
    const id = randomUUID()
    const abort = new AbortController()
    const job: Job = { id, owner, touched: Date.now(), pins: 1, status: 'QUEUED', abort, run: async () => {
      let dir: string | undefined
      const start = performance.now()
      try {
        if (abort.signal.aborted) return
        job.status = 'PROCESSING'
        dir = await mkdtemp(join(this.directory, 'sticker-'))
        const output = await renderSticker(dir, visual, audio, request.editor, abort.signal,
          () => { if (!abort.signal.aborted) job.status = 'OPTIMIZING' })
        if (abort.signal.aborted) return
        const kind = request.editor.kind
        const formats: Format[] = ['webp', 'png', 'stickerstudio', ...(kind === 'static' ? [] : ['gif', 'mp4'] as const),
          ...(kind === 'sound' ? ['ogg', 'mp3'] as const : [])]
        const result = { id: randomUUID(), kind, ...output, formats }
        this.stickers.set(result.id, { ...result, owner, touched: Date.now(), pins: 0, dir, editor: request.editor, exports: new Map() })
        job.result = result
        job.status = 'READY'
        dir = undefined
      } catch (error) {
        if (!abort.signal.aborted) {
          job.status = 'FAILED'
          const code = error instanceof Error ? error.message : ''
          job.error = /^[A-Z_]+$/.test(code) ? code : 'RENDER_FAILED'
        }
      } finally {
        if (abort.signal.aborted) job.status = 'CANCELLED'
        if (dir) await rm(dir, { recursive: true, force: true }).catch(() => {})
        job.elapsedMs = Math.round(performance.now() - start)
        job.touched = Date.now()
        job.pins--
        visual.pins--
        if (audio) audio.pins--
      }
    } }
    this.jobs.set(id, job)
    this.queue.push(job)
    this.pump()
    return this.publicJob(job)
  }

  publicJob({ id, status, result, error, elapsedMs }: Job): JobView { return { id, status, result, error, elapsedMs } }
  cancel(job: Job) {
    if (['READY', 'FAILED', 'CANCELLED'].includes(job.status)) return this.publicJob(job)
    job.status = 'CANCELLED'
    job.abort.abort()
    return this.publicJob(job)
  }
  pump() {
    while (this.running < this.config.FFMPEG_CONCURRENCY && this.queue.length) {
      const job = this.queue.shift()!
      this.running++
      void job.run().finally(() => { this.running--; this.pump() })
    }
  }
  async sweep() {
    const cutoff = Date.now() - this.config.TEMP_FILE_TTL_SECONDS * 1000
    for (const [id, asset] of this.assets) if (asset.touched < cutoff && !asset.pins) {
      this.assets.delete(id)
      await rm(asset.path, { force: true }).catch(() => {})
    }
    for (const [id, sticker] of this.stickers) if (sticker.touched < cutoff && !sticker.pins) {
      this.stickers.delete(id)
      await rm(sticker.dir, { force: true, recursive: true }).catch(() => {})
    }
    for (const [id, pack] of this.packs) if (pack.touched < cutoff && !pack.pins) {
      this.packs.delete(id)
      await rm(pack.path, { force: true }).catch(() => {})
    }
    for (const [id, job] of this.jobs) if (job.touched < cutoff && !job.pins) this.jobs.delete(id)
  }
  async close() {
    this.closing = true
    for (const job of this.jobs.values()) this.cancel(job)
    while (this.running) await new Promise(resolve => setTimeout(resolve, 50))
    await rm(this.directory, { recursive: true, force: true })
  }
}
