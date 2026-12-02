import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from '../../apps/api/src/app.ts'
import { readConfig } from '../../apps/api/src/config.ts'
import { command } from '../../packages/media-engine/index.ts'
import { isPublicNetworkAddress, validateRemoteLink } from '../../packages/media-providers/index.ts'
import { WhatsAppSessions } from '../../packages/whatsapp-engine/index.ts'
import { webpChunks } from '../../src/webp.ts'
import type { JobView } from '../../packages/shared/index.ts'

let context: Awaited<ReturnType<typeof createApp>>
let dir: string
const example = 'apps/web/public/sound-mascot.webp'
beforeAll(async () => {
  context = await createApp(readConfig({ LOG_LEVEL: 'silent', RATE_LIMIT_MAX_CREATIONS: '25' }))
  dir = await mkdtemp(join(tmpdir(), 'sticker-studio-test-'))
})
afterAll(async () => {
  await context?.close()
  if (dir) await rm(dir, { recursive: true, force: true })
})
async function user() {
  const agent = request.agent(context.app)
  const { body } = await agent.get('/api/session').expect(200)
  return { agent, csrf: body.csrf as string }
}
async function job(user: Awaited<ReturnType<typeof user>>, id: string) {
  const deadline = Date.now() + 24_000
  while (Date.now() < deadline) {
    const result = (await user.agent.get('/api/jobs/' + id).expect(200)).body as JobView
    if (['READY', 'FAILED', 'CANCELLED'].includes(result.status)) return result
    await new Promise(resolve => setTimeout(resolve, 100))
  }
  throw new Error('job timed out')
}

describe('API', () => {
  it('requires CSRF and enforces origin and owner boundaries', async () => {
    const first = await user()
    const second = await user()
    const wrong = await first.agent.post('/api/media/import').send({ url: 'https://youtu.be/abcdefghijk' }).expect(403)
    expect(wrong.body.error).toBe('CSRF')
    await first.agent.post('/api/media/import').set('X-CSRF-Token', first.csrf).set('Origin', 'https://malicious.example')
      .send({ url: 'https://youtu.be/abcdefghijk' }).expect(403)
    const image = await first.agent.post('/api/media/upload').set('X-CSRF-Token', first.csrf).attach('file', example).expect(201)
    await second.agent.get('/api/media/' + image.body.id).expect(404)
    await second.agent.delete('/api/media/' + image.body.id).set('X-CSRF-Token', second.csrf).expect(404)
    await first.agent.get('/api/media/' + image.body.id).expect('Content-Type', /image\/webp/).expect(200)
  })

  it('validates real local media and reports disabled platform imports and WhatsApp', async () => {
    const { agent, csrf } = await user()
    await agent.post('/api/media/upload').set('X-CSRF-Token', csrf).attach('file', Buffer.from('just text'), 'bad.webp').expect(415)
    const platform = await agent.post('/api/media/import').set('X-CSRF-Token', csrf).send({ url: 'https://youtu.be/abcdefghijk?x=one' }).expect(200)
    expect(platform.body.status).toBe('PROVIDER_DISABLED')
    expect(platform.body.url).toBe('https://www.youtube.com/watch?v=abcdefghijk')
    await agent.post('/api/media/import').set('X-CSRF-Token', csrf).send({ url: 'https://www.youtube.com.evil.test/watch?v=abcdefghijk' }).expect(400)
    await agent.post('/api/whatsapp/sessions').set('X-CSRF-Token', csrf)
      .send({ phoneNumber: '+12025550123', acknowledged: true }).expect(503)
  })

  it('renders a captioned 512px static sticker and exports an integrity-checked pack', async () => {
    const sender = await user()
    const image = await sender.agent.post('/api/media/upload').set('X-CSRF-Token', sender.csrf).attach('file', example).expect(201)
    const ids = []
    for (const text of ['Sample %', 'Another', 'Sticker Studio']) {
      const queued = await sender.agent.post('/api/stickers/create').set('X-CSRF-Token', sender.csrf).send({
        visualId: image.body.id, editor: { kind: 'static', text, emoji: '★', background: '#422c7a', rotation: 90 },
      }).expect(202)
      const result = await job(sender, queued.body.id)
      expect(result).toMatchObject({ status: 'READY', result: { kind: 'static', formats: ['webp', 'png', 'stickerstudio'] } })
      ids.push(result.result!.id)
    }
    await sender.agent.get('/api/stickers/' + ids[0] + '/download?format=webp').expect('Content-Type', /image\/webp/).expect(200)
    const pack = await sender.agent.post('/api/packs/create').set('X-CSRF-Token', sender.csrf)
      .send({ ids, title: 'Fixture pack', author: 'Studio' }).expect(201)
    await sender.agent.get('/api/packs/' + pack.body.id + '/download').expect('Content-Disposition', /wastickers/).expect(200)
  })

  it('renders and downloads a sound sticker from an authorized synthetic source', async () => {
    const sender = await user()
    const path = join(dir, 'audio.wav')
    await command('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=3', '-y', path])
    const audioData = await readFile(path)
    const image = await sender.agent.post('/api/media/upload').set('X-CSRF-Token', sender.csrf).attach('file', example).expect(201)
    const audio = await sender.agent.post('/api/media/upload').set('X-CSRF-Token', sender.csrf).attach('file', audioData, 'audio.wav').expect(201)
    const queued = await sender.agent.post('/api/stickers/create').set('X-CSRF-Token', sender.csrf).send({
      visualId: image.body.id, audioId: audio.body.id, editor: { kind: 'sound', duration: 2, audioStart: .5, fadeIn: .2, volume: .7 },
    }).expect(202)
    const result = await job(sender, queued.body.id)
    expect(result).toMatchObject({ status: 'READY', result: { kind: 'sound', seconds: 2 } })
    const generated = context.runtime.stickers.get(result.result!.id)!
    const audioOut = await command('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name,sample_rate,channels', '-of', 'json', 'audio.ogg'], generated.dir)
    expect(JSON.parse(audioOut.stdout).streams[0]).toEqual({ codec_name: 'opus', sample_rate: '48000', channels: 1 })
    expect((await readFile(join(generated.dir, 'visual.webp'))).includes('ANMF')).toBe(true)
    await sender.agent.get('/api/stickers/' + generated.id + '/download?format=ogg').expect(200)
    await sender.agent.get('/api/stickers/' + generated.id + '/download?format=mp3').expect(200)
    await sender.agent.get('/api/stickers/' + generated.id + '/download?format=gif').expect(200)
    await sender.agent.get('/api/stickers/' + generated.id + '/download?format=mp4').expect(200)
    await sender.agent.get('/api/stickers/' + generated.id + '/download?format=stickerstudio').expect(200)
  })

  it('trims local GIF and MP4 sources into animated WebP files', async () => {
    const sender = await user()
    for (const extension of ['gif', 'mp4']) {
      const source = join(dir, 'animation.' + extension)
      const encoder = extension === 'mp4' ? ['-c:v', 'libx264', '-pix_fmt', 'yuv420p'] : []
      await command('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=160x96:rate=10:duration=3', ...encoder, '-y', source])
      const uploaded = await sender.agent.post('/api/media/upload').set('X-CSRF-Token', sender.csrf).attach('file', source).expect(201)
      expect(uploaded.body.kind).toBe(extension === 'gif' ? 'animation' : 'video')
      const queued = await sender.agent.post('/api/stickers/create').set('X-CSRF-Token', sender.csrf).send({
        visualId: uploaded.body.id, editor: { kind: 'animated', start: .5, duration: 1.5, fps: 10 },
      }).expect(202)
      const result = await job(sender, queued.body.id)
      expect(result).toMatchObject({ status: 'READY', result: { kind: 'animated', seconds: 1.5 } })
      const generated = context.runtime.stickers.get(result.result!.id)!
      const chunks = webpChunks(await readFile(join(generated.dir, 'visual.webp')))
      expect(chunks.filter(item => item.id === 'ANMF').length).toBeGreaterThan(1)
      expect(chunks.some(item => item.id === 'EXIF')).toBe(true)
    }
  })
})

it('keeps WhatsApp sessions isolated and expires in-memory auth without connecting', async () => {
  const wa = new WhatsAppSessions({ enabled: true, sendEnabled: false, max: 2, pairMs: 10, idleMs: 30, ttlMs: 60,
    sendsPerMinute: 3, maxPairAttempts: 3 })
  const first = wa.create('owner-a', '+12025550123')
  wa.create('owner-b', '+442079460123')
  expect(() => wa.owned('owner-b', first.sessionId)).toThrow('NOT_FOUND')
  expect(() => wa.create('owner-a', '+12025550124')).toThrow('SESSION_LIMIT')
  const session = wa.owned('owner-a', first.sessionId)
  await wa.sweep(session.touched + 31)
  expect(wa.view(session).status).toBe('EXPIRED')
  expect(JSON.stringify(first)).not.toContain('2025550123')
})

it('canonicalizes public platforms and rejects address, port and credential variants', () => {
  expect(validateRemoteLink('https://m.youtube.com/shorts/abcdefghijk').url.href).toBe('https://www.youtube.com/watch?v=abcdefghijk')
  expect(validateRemoteLink('https://vm.tiktok.com/aTest00/').short).toBe(true)
  for (const url of ['http://127.0.0.1', 'https://user@www.tiktok.com/@test/video/1234567890', 'https://youtu.be:8443/abcdefghijk',
    'https://169.254.169.254/latest/meta-data', 'https://youtube.com/playlist?list=example', 'https://example.com']) expect(() => validateRemoteLink(url)).toThrow('URL_INVALID')
  for (const address of ['127.0.0.1', '10.0.0.1', '100.64.0.12', '169.254.169.254', '::1', '::ffff:127.0.0.1', 'fe80::1', 'fc00::1']) {
    expect(isPublicNetworkAddress(address)).toBe(false)
  }
  expect(isPublicNetworkAddress('8.8.8.8')).toBe(true)
  expect(isPublicNetworkAddress('2606:4700:4700::1111')).toBe(true)
})
