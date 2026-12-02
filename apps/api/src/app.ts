import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { readFile, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import express from 'express'
import type { ErrorRequestHandler, Request, Response } from 'express'
import multer from 'multer'
import pino from 'pino'
import { Uint8ArrayReader, Uint8ArrayWriter, ZipWriter } from '@zip.js/zip.js'
import { z } from 'zod'
import { assetId, creation, defaultEditor, formats } from '../../../packages/shared/index.ts'
import type { Format } from '../../../packages/shared/index.ts'
import { command, exportMedia, inspectMedia } from '../../../packages/media-engine/index.ts'
import { remoteMetadata } from '../../../packages/media-providers/index.ts'
import { WhatsAppSessions } from '../../../packages/whatsapp-engine/index.ts'
import { encodePack } from '../../../src/pack.ts'
import { packCover } from '../../../src/media.ts'
import { redactSignalConsole } from '../../../src/whatsapp.ts'
import { readConfig } from './config.ts'
import { Runtime } from './runtime.ts'

const mimes: Record<Format, string> = { webp: 'image/webp', png: 'image/png', gif: 'image/gif', mp4: 'video/mp4',
  mp3: 'audio/mpeg', ogg: 'audio/ogg', stickerstudio: 'application/zip' }
const statuses: Record<string, number> = { NOT_FOUND: 404, CSRF: 403, ORIGIN: 403, HOST: 403, HTTPS_REQUIRED: 403,
  QUEUE_FULL: 429, RATE_LIMIT: 429, SEND_LIMIT: 429, PAIRING_LIMIT: 429, SESSION_LIMIT: 409, SESSION_STATE: 409,
  IDEMPOTENCY_CONFLICT: 409, UNSUPPORTED_MEDIA: 415, WHATSAPP_DISABLED: 503, SEND_DISABLED: 503,
  PAIRING_TIMEOUT: 504, PAIRING_FAILED: 502, CONNECTION_LOST: 502, LIMIT_FILE_SIZE: 413 }
const parseId = (request: Request, key = 'id') => assetId.parse(request.params[key])
const owner = (response: Response) => response.locals.owner as string
const phoneInput = z.string().startsWith('+').max(25)

export async function createApp(config = readConfig()) {
  const runtime = await Runtime.start(config)
  const app = express()
  const logger = pino({ level: config.LOG_LEVEL })
  const restoreConsole = config.WHATSAPP_ENABLED ? redactSignalConsole() : undefined
  const secret = randomBytes(32)
  const sign = (value: string) => createHmac('sha256', secret).update(value).digest('hex')
  const secureMatch = (left: string, right: string) => left.length === right.length && timingSafeEqual(Buffer.from(left), Buffer.from(right))
  const whatsapp = new WhatsAppSessions({ enabled: config.WHATSAPP_ENABLED, sendEnabled: config.WHATSAPP_SEND_ENABLED,
    max: config.WHATSAPP_MAX_ACTIVE_SESSIONS, pairMs: config.WHATSAPP_PAIRING_TIMEOUT_SECONDS * 1000,
    idleMs: config.WHATSAPP_IDLE_TIMEOUT_SECONDS * 1000, ttlMs: config.WHATSAPP_SESSION_TTL_SECONDS * 1000,
    sendsPerMinute: config.WHATSAPP_MAX_SENDS_PER_MINUTE, maxPairAttempts: config.WHATSAPP_MAX_PAIRING_ATTEMPTS })
  const rates = new Map<string, number[]>()
  let uploads = 0
  let exports = 0
  app.disable('x-powered-by')
  if (config.TRUST_PROXY) app.set('trust proxy', 1)
  app.get('/api/health', (_req, res) => res.set('Cache-Control', 'no-store').json({ status: 'ok' }))
  app.use((req, res, next) => {
    const host = req.get('host') ?? ''
    if (config.origin ? host !== config.origin.host : !/^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/.test(host))
      return next(new Error('HOST'))
    if (config.origin && !req.secure) return next(new Error('HTTPS_REQUIRED'))
    res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'",
      'X-Frame-Options': 'DENY', 'Permissions-Policy': 'camera=(self), microphone=(self), geolocation=()' })
    if (config.origin) res.set('Strict-Transport-Security', 'max-age=31536000')
    next()
  })
  app.use('/api', express.json({ limit: '32kb' }), (req, res, next) => {
    res.set('Cache-Control', 'no-store')
    res.locals.requestId = randomUUID()
    res.set('X-Request-Id', res.locals.requestId)
    const token = /(?:^|;\s*)sticker_owner=([a-f0-9]{32})\.([a-f0-9]{64})(?=;|$)/.exec(req.headers.cookie ?? '')
    let user = token && secureMatch(sign('owner:' + token[1]), token[2]) ? token[1] : undefined
    const mutating = !['GET', 'HEAD'].includes(req.method)
    if (mutating) {
      const origin = req.get('origin')
      const host = req.get('host')
      if (origin && origin !== (config.origin?.origin ?? 'http://' + host) &&
          (config.origin || !/^http:\/\/(?:127\.0\.0\.1|localhost|\[::1\]):5173$/.test(origin))) return next(new Error('ORIGIN'))
      const csrf = req.get('x-csrf-token') ?? ''
      if (!user || !/^[a-f0-9]{64}$/.test(csrf) || !secureMatch(sign('csrf:' + user), csrf)) return next(new Error('CSRF'))
    }
    if (!user) {
      user = randomBytes(16).toString('hex')
      res.cookie('sticker_owner', user + '.' + sign('owner:' + user), { httpOnly: true, secure: Boolean(config.origin), sameSite: 'strict', path: '/', maxAge: 86400000 })
    }
    res.locals.owner = user
    next()
  })

  function rate(key: string, max: number, interval = config.RATE_LIMIT_WINDOW_SECONDS * 1000) {
    const now = Date.now()
    const recent = (rates.get(key) ?? []).filter(value => value > now - interval)
    if (recent.length >= max || rates.size >= 6000) throw new Error('RATE_LIMIT')
    rates.set(key, [...recent, now])
  }

  app.get('/api/session', (_req, res) => res.json({ csrf: sign('csrf:' + owner(res)) }))
  const ytdlpVersion = config.YTDLP_ENABLED
    ? new Promise<string | undefined>(resolve => execFile(config.YTDLP_PATH, ['--ignore-config', '--version'], {
      timeout: Math.min(config.YTDLP_TIMEOUT_SECONDS * 1000, 8000), maxBuffer: 4096, windowsHide: true,
    }, (error, stdout) => resolve(!error && /^\d{4}\.\d{2}\.\d{2}(?:\.\d+)?$/.test(stdout.trim()) ? stdout.trim() : undefined)))
    : Promise.resolve(undefined)
  app.get('/api/capabilities', async (_req, res) => res.json({ whatsapp: config.WHATSAPP_ENABLED, send: config.WHATSAPP_SEND_ENABLED,
    maxUploadBytes: config.MEDIA_MAX_UPLOAD_BYTES, maxDuration: 10, youtube: config.YOUTUBE_PROVIDER_ENABLED, tiktok: config.TIKTOK_PROVIDER_ENABLED,
    ytdlp: false, ytdlpVersion: await ytdlpVersion }))

  const upload = multer({ dest: runtime.directory, limits: { fileSize: config.MEDIA_MAX_UPLOAD_BYTES, files: 1, fields: 0, parts: 1 } }).single('file')
  app.post('/api/media/upload', (req, res, next) => {
    rate('upload:' + req.ip, 30)
    const count = [...runtime.assets.values()].filter(item => item.owner === owner(res)).length
    if (count >= 12 || runtime.assets.size >= 80 || uploads >= 4) throw new Error('QUEUE_FULL')
    uploads++
    upload(req, res, error => {
      if (error) { uploads--; next(error); return }
      void (async () => {
        if (!req.file) throw new Error('FILE_REQUIRED')
        const id = randomUUID()
        const info = { id, ...await inspectMedia(req.file.path, config.MEDIA_MAX_SOURCE_DURATION_SECONDS) }
        runtime.assets.set(id, { owner: owner(res), path: req.file.path, info, touched: Date.now(), pins: 0 })
        logger.info({ mediaBytes: info.bytes, kind: info.kind }, 'media accepted')
        res.status(201).json(info)
      })().catch(async error => {
        if (req.file) await rm(req.file.path, { force: true }).catch(() => {})
        next(error)
      }).finally(() => { uploads-- })
    })
  })
  app.post('/api/media/metadata', (req, res) => {
    const { id } = z.object({ id: assetId }).parse(req.body)
    res.json(runtime.owned(runtime.assets, id, owner(res)).info)
  })
  app.post('/api/media/import', async (req, res) => {
    rate('import:' + req.ip, 12)
    const { url } = z.object({ url: z.string().max(2048) }).parse(req.body)
    res.json(await remoteMetadata(url, { youtube: config.YOUTUBE_PROVIDER_ENABLED, tiktok: config.TIKTOK_PROVIDER_ENABLED }))
  })
  app.post('/api/media/extract-audio', async (req, res) => {
    const { id, start, duration } = z.object({ id: assetId, start: z.number().min(0).max(300).default(0),
      duration: z.number().min(1).max(60).default(10) }).parse(req.body)
    rate('export:' + req.ip, 20)
    if (exports >= 3) throw new Error('QUEUE_FULL')
    const input = runtime.owned(runtime.assets, id, owner(res))
    if (!input.info.hasAudio) throw new Error('AUDIO_REQUIRED')
    const path = join(runtime.directory, randomUUID() + '.ogg')
    exports++
    input.pins++
    try {
      await command('ffmpeg', ['-v', 'error', '-nostdin', '-protocol_whitelist', 'file', '-ss', String(start), '-i', input.path,
        '-map', '0:a:0', '-vn', '-map_metadata', '-1', '-t', String(duration), '-ac', '1', '-ar', '48000', '-c:a', 'libopus', '-b:a', '32k', '-vbr', 'off', path])
      const nextId = randomUUID()
      const info = { id: nextId, ...await inspectMedia(path, config.MEDIA_MAX_SOURCE_DURATION_SECONDS) }
      runtime.assets.set(nextId, { owner: owner(res), path, info, touched: Date.now(), pins: 0 })
      res.status(201).json(info)
    } catch {
      await rm(path, { force: true })
      throw new Error('INVALID_AUDIO')
    } finally { exports--; input.pins-- }
  })
  app.get('/api/media/:id', (req, res) => {
    const item = runtime.owned(runtime.assets, parseId(req), owner(res))
    res.type(item.info.mime).sendFile(item.path)
  })
  app.delete('/api/media/:id', async (req, res) => {
    const id = parseId(req)
    const item = runtime.owned(runtime.assets, id, owner(res))
    if (item.pins) throw new Error('SESSION_STATE')
    runtime.assets.delete(id)
    await rm(item.path, { force: true })
    res.sendStatus(204)
  })

  const generate = (req: Request, res: Response) => {
    rate('create:' + req.ip, config.RATE_LIMIT_MAX_CREATIONS)
    const result = runtime.generate(owner(res), creation.parse(req.body))
    logger.info({ job: result.id }, 'generation queued')
    res.status(202).json(result)
  }
  app.post('/api/stickers/create', generate)
  app.post('/api/stickers/preview', generate)
  app.get('/api/jobs/:id', (req, res) => res.json(runtime.publicJob(runtime.owned(runtime.jobs, parseId(req), owner(res)))))
  app.post('/api/jobs/:id/cancel', (req, res) => res.json(runtime.cancel(runtime.owned(runtime.jobs, parseId(req), owner(res)))))
  app.get('/api/stickers/:id/status', (req, res) => {
    const { id, kind, formats, seconds, bytes } = runtime.owned(runtime.stickers, parseId(req), owner(res))
    res.json({ id, kind, formats, seconds, bytes })
  })
  app.get('/api/stickers/:id/download', async (req, res) => {
    const item = runtime.owned(runtime.stickers, parseId(req), owner(res))
    const format = z.enum(formats).parse(req.query.format ?? 'webp')
    if (!item.formats.includes(format)) throw new Error('UNSUPPORTED_MEDIA')
    let pending = item.exports.get(format)
    if (!pending) {
      if (exports >= 3) throw new Error('QUEUE_FULL')
      exports++
      item.pins++
      pending = (format === 'stickerstudio' ? snapshot(item.dir, item.kind) : exportMedia(item.dir, item.editor, format))
        .catch(() => { item.exports.delete(format); throw new Error('EXPORT_FAILED') })
        .finally(() => { exports--; item.pins-- })
      item.exports.set(format, pending)
    }
    const name = await pending
    res.type(mimes[format])
    if (req.query.inline !== '1') res.attachment('sticker.' + format)
    res.sendFile(join(item.dir, name))
  })
  app.delete('/api/stickers/:id', async (req, res) => {
    const id = parseId(req)
    const item = runtime.owned(runtime.stickers, id, owner(res))
    if (item.pins) throw new Error('SESSION_STATE')
    runtime.stickers.delete(id)
    await rm(item.dir, { recursive: true, force: true })
    res.sendStatus(204)
  })

  app.post('/api/packs/create', async (req, res) => {
    const query = z.object({ ids: z.array(assetId).min(3).max(30), title: z.string().trim().min(1).max(64),
      author: z.string().trim().min(1).max(64), coverId: assetId.optional() }).parse(req.body)
    rate('pack:' + req.ip, 10)
    if (exports >= 3 || runtime.packs.size >= 100) throw new Error('QUEUE_FULL')
    if (new Set(query.ids).size !== query.ids.length) throw new Error('PACK_DUPLICATE')
    const items = query.ids.map(id => runtime.owned(runtime.stickers, id, owner(res)))
    if (items.some(item => (item.kind === 'static') !== (items[0].kind === 'static'))) throw new Error('PACK_MIXED')
    const coverSource = query.coverId ? runtime.owned(runtime.assets, query.coverId, owner(res)) : undefined
    const id = randomUUID()
    if (coverSource) coverSource.pins++
    for (const item of items) item.pins++
    exports++
    try {
      const cover = await packCover(coverSource?.path ?? join(items[0].dir, 'preview.png'))
      const clips = await Promise.all(items.map(async item => ({ webp: await readFile(join(item.dir, 'visual.webp')), ogg: Buffer.alloc(0), audioSeconds: 0, start: 0 })))
      const bytes = await encodePack('standard', cover, clips, { id, title: query.title, author: query.author })
      const path = join(runtime.directory, id + '.wastickers')
      await writeFile(path, bytes)
      runtime.packs.set(id, { owner: owner(res), path, touched: Date.now(), pins: 0 })
      res.status(201).json({ id, bytes: bytes.length })
    } finally {
      if (coverSource) coverSource.pins--
      for (const item of items) item.pins--
      exports--
    }
  })
  app.get('/api/packs/:id/download', (req, res) => res.download(runtime.owned(runtime.packs, parseId(req), owner(res)).path, 'stickers.wastickers'))

  app.post('/api/whatsapp/sessions', (req, res) => {
    rate('wa:' + req.ip, 10)
    const body = z.object({ phoneNumber: phoneInput, acknowledged: z.literal(true) }).parse(req.body)
    res.status(201).json(whatsapp.create(owner(res), body.phoneNumber))
  })
  const session = (req: Request, res: Response) => whatsapp.owned(owner(res), parseId(req, 'sessionId'))
  app.post('/api/whatsapp/sessions/:sessionId/pairing-code', async (req, res) => res.json(await whatsapp.pair(session(req, res))))
  app.get('/api/whatsapp/sessions/:sessionId', (req, res) => res.json(whatsapp.view(session(req, res))))
  app.delete('/api/whatsapp/sessions/:sessionId', async (req, res) => res.json(await whatsapp.close(session(req, res))))
  app.post('/api/whatsapp/sessions/:sessionId/send', (req, res) => {
    const current = session(req, res)
    const body = z.object({ stickerId: assetId, recipientPhoneNumber: phoneInput, idempotencyKey: z.uuid(), confirmed: z.literal(true) }).parse(req.body)
    const item = runtime.owned(runtime.stickers, body.stickerId, owner(res))
    res.status(202).json(whatsapp.send(current, item, body.recipientPhoneNumber, body.idempotencyKey))
  })
  app.get('/api/whatsapp/sessions/:sessionId/messages/:messageId', (req, res) => {
    const message = [...session(req, res).messages.values()].find(item => item.delivery.messageId === parseId(req, 'messageId'))
    if (!message) throw new Error('NOT_FOUND')
    res.json(message.delivery)
  })
  app.get('/api/whatsapp/sessions/:sessionId/events', (req, res) => {
    const current = session(req, res)
    res.type('text/event-stream').set('X-Accel-Buffering', 'no').flushHeaders()
    let last = ''
    const emit = () => {
      const json = JSON.stringify({ session: whatsapp.view(current), messages: [...current.messages.values()].map(item => item.delivery) })
      if (json !== last) { last = json; res.write('data: ' + json + '\n\n') }
      else res.write(': heartbeat\n\n')
    }
    emit()
    const interval = setInterval(emit, 1500)
    const timeout = setTimeout(() => res.end(), 60000)
    res.once('close', () => { clearInterval(interval); clearTimeout(timeout) })
  })
  app.use('/api', (_req, _res, next) => next(new Error('NOT_FOUND')))
  const web = resolve('apps/web/dist')
  if (existsSync(join(web, 'index.html'))) {
    app.use(express.static(web))
    app.get(/.*/, (_req, res) => res.sendFile(join(web, 'index.html')))
  }
  const handle: ErrorRequestHandler = (error, _req, res, next) => {
    if (res.headersSent) return next(error)
    const name = typeof error?.code === 'string' ? error.code : error instanceof z.ZodError ? 'INVALID_INPUT' : error?.message
    const code = typeof name === 'string' && /^[A-Z_]{3,48}$/.test(name) ? name : 'REQUEST_FAILED'
    const status = error?.status === 413 ? 413 : statuses[code] ?? 400
    if (status >= 500) logger.warn({ requestId: res.locals.requestId, code }, 'request failed')
    res.status(status).json({ error: code })
  }
  app.use(handle)
  const timer = setInterval(() => {
    const cutoff = Date.now() - Math.max(config.RATE_LIMIT_WINDOW_SECONDS * 1000, 15 * 60_000)
    for (const [key, values] of rates) if (values.every(time => time < cutoff)) rates.delete(key)
    void runtime.sweep()
    void whatsapp.sweep()
  }, 5000)
  timer.unref()
  return { app, runtime, whatsapp, async close() {
    clearInterval(timer)
    await Promise.all([...whatsapp.sessions.values()].map(current => whatsapp.close(current)))
    restoreConsole?.()
    await runtime.close()
  } }
}

async function snapshot(dir: string, kind: 'static' | 'animated' | 'sound') {
  const zip = new ZipWriter(new Uint8ArrayWriter(), { useWebWorkers: false })
  const files: Record<string, { bytes: number; sha256: string }> = {}
  const { createHash } = await import('node:crypto')
  for (const [name, path] of [['assets/visual.webp', 'visual.webp'], ['preview.png', 'preview.png'],
    ...(kind === 'sound' ? [['assets/audio.ogg', 'audio.ogg']] : [])]) {
    const bytes = await readFile(join(dir, path))
    files[name] = { bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') }
    await zip.add(name, new Uint8ArrayReader(bytes), { level: 0 })
  }
  await zip.add('editor.json', new Uint8ArrayReader(Buffer.from(JSON.stringify({ ...defaultEditor, kind }))))
  await zip.add('manifest.json', new Uint8ArrayReader(Buffer.from(JSON.stringify({ version: 1, id: randomUUID(), name: 'Sticker Studio', files }))))
  const file = 'project.stickerstudio'
  await writeFile(join(dir, file), await zip.close())
  return file
}
