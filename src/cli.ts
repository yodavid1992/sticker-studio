import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { convertMedia } from './media.ts'

const usage = `Sticker Studio
  npm run studio -- prepare <video|imagen|gif> [--audio <archivo>] [--seconds <1–10>] [--out <directorio nuevo>]
  npm run studio -- link [--hold]
  npm run studio -- inspect-incoming [--seconds <5–1800>]
  npm run studio -- send <video|imagen|gif> [--audio <archivo>] [--seconds <1–10>]
  npm run studio -- pack <video> [--seconds <1–10>] [--variant standard|sidecar|manifest|riff|all] [--out <directorio>]
  npm run studio -- inspect-pack <paquete>
  npm run studio -- compare-packs <referencia> <paquete>`

async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    audio: { type: 'string' }, seconds: { type: 'string' }, out: { type: 'string' },
    hold: { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
    variant: { type: 'string' },
  } })
  const [command, input, ...extra] = positionals
  if (values.help || !command) {
    console.log(usage)
    return
  }
  if (command === 'inspect-incoming' && positionals.length === 1 && Object.keys(values).every(key => key === 'seconds')) {
    const seconds = Number(values.seconds ?? '600')
    if (!Number.isInteger(seconds) || seconds < 5 || seconds > 1800) throw new Error('La captura admite 5 a 1800 segundos.')
    const { dedicatedSender, authorizedRecipient } = await import('./whatsapp.ts')
    const { inspectIncoming } = await import('./inspect-incoming.ts')
    const sender = dedicatedSender()
    await inspectIncoming(sender, authorizedRecipient(sender), seconds)
    return
  }
  if ((command === 'inspect-pack' || command === 'compare-packs') && input &&
      extra.length === (command === 'inspect-pack' ? 0 : 1) && !Object.keys(values).length) {
    const { inspectPack, comparePacks } = await import('./pack-inspect.ts')
    const result = command === 'inspect-pack' ? await inspectPack(input) : await comparePacks(input, extra[0])
    console.log(JSON.stringify(result, null, 2))
    return
  }
  if (command === 'pack' && input && !extra.length && !('audio' in values) && !('hold' in values)) {
    const { generatePacks, parseVariant } = await import('./pack.ts')
    const seconds = Number(values.seconds ?? '5')
    if (!Number.isFinite(seconds) || seconds < 1 || seconds > 10) throw new Error('--seconds admite valores de 1 a 10.')
    if (values.out === '') throw new Error('La ruta de directorio está vacía.')
    await generatePacks(input, seconds, parseVariant(values.variant), resolve(values.out ?? join('out', 'poc02')))
    return
  }
  if (command === 'link' && positionals.length === 1 && Object.keys(values).every(key => key === 'hold')) {
    const { dedicatedSender, linkWhatsApp } = await import('./whatsapp.ts')
    await linkWhatsApp(dedicatedSender(), values.hold)
    return
  }
  if ((command !== 'prepare' && command !== 'send') || !input || extra.length || values.hold || 'variant' in values || (command === 'send' && values.out)) {
    throw new Error(`Argumentos inválidos.\n${usage}`)
  }
  if (values.audio === '' || values.out === '') throw new Error('La ruta de archivo o directorio está vacía.')
  const seconds = Number(values.seconds ?? '5')
  if (!Number.isFinite(seconds) || seconds < 1 || seconds > 10) throw new Error('--seconds admite valores de 1 a 10.')
  const prepare = async () => {
    const started = performance.now()
    const assets = await convertMedia(input, values.audio, seconds)
    console.log(`Procesamiento ${Math.round(performance.now() - started)} ms | WebP ${assets.webp.length} bytes | Ogg Opus ${assets.ogg.length} bytes | ${assets.audioSeconds.toFixed(2)} s`)
    return assets
  }
  if (command === 'send') {
    const { authorizedRecipient, dedicatedSender, sendWhatsApp } = await import('./whatsapp.ts')
    const sender = dedicatedSender()
    const recipient = authorizedRecipient(sender)
    await sendWhatsApp(sender, recipient, await prepare())
    return
  }
  const directory = resolve(values.out ?? join('out', `sticker-${Date.now()}`))
  const assets = await prepare()
  await mkdir(join(directory, '..'), { recursive: true })
  await mkdir(directory)
  await writeFile(join(directory, 'sticker.webp'), assets.webp, { flag: 'wx' })
  await writeFile(join(directory, 'audio.ogg'), assets.ogg, { flag: 'wx' })
  console.log(directory)
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : 'Error desconocido.')
  process.exitCode = 1
})
