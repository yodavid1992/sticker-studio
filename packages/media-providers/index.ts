type Platform = 'youtube' | 'tiktok'
type RemoteLink = { provider: Platform; url: URL; short: boolean }
export function validateRemoteLink(input: string): RemoteLink {
  let url: URL
  try { url = new URL(input) } catch { throw new Error('URL_INVALID') }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) throw new Error('URL_INVALID')
  const host = url.hostname
  if (['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'].includes(host)) {
    const id = host === 'youtu.be' ? url.pathname.match(/^\/([\w-]{11})\/?$/)?.[1] :
      url.pathname === '/watch' ? url.searchParams.get('v') : url.pathname.match(/^\/shorts\/([\w-]{11})\/?$/)?.[1]
    if (!id || !/^[\w-]{11}$/.test(id)) throw new Error('URL_INVALID')
    return { provider: 'youtube', url: new URL('https://www.youtube.com/watch?v=' + id), short: false }
  }
  if (['tiktok.com', 'www.tiktok.com', 'm.tiktok.com'].includes(host) && /^\/@[\w.-]+\/video\/\d{8,25}\/?$/.test(url.pathname))
    return { provider: 'tiktok', url: new URL('https://www.tiktok.com' + url.pathname), short: false }
  if (['vm.tiktok.com', 'vt.tiktok.com'].includes(host) && /^\/[\w-]{3,30}\/?$/.test(url.pathname))
    return { provider: 'tiktok', url: new URL('https://' + host + url.pathname), short: true }
  throw new Error('URL_INVALID')
}

export async function remoteMetadata(input: string, switches: Record<Platform, boolean>) {
  let candidate = validateRemoteLink(input)
  const { provider } = candidate
  if (!switches[provider]) return { provider, url: candidate.url.href, status: 'PROVIDER_DISABLED', downloadable: false }
  try {
    for (let hops = 0; candidate.short && hops < 3; hops++) {
      const redirect = await platformRequest(candidate.url, true)
      if (redirect.status < 300 || redirect.status > 399 || !redirect.location) throw new Error('REDIRECT_INVALID')
      const next = validateRemoteLink(new URL(redirect.location, candidate.url).href)
      if (next.provider !== 'tiktok') throw new Error('REDIRECT_INVALID')
      candidate = next
    }
    if (candidate.short) throw new Error('REDIRECT_INVALID')
    const endpoint = new URL(provider === 'youtube' ? 'https://www.youtube.com/oembed' : 'https://www.tiktok.com/oembed')
    endpoint.searchParams.set('url', candidate.url.href)
    endpoint.searchParams.set('format', 'json')
    const response = await platformRequest(endpoint, false)
    if (response.status !== 200) throw new Error('METADATA_UNAVAILABLE')
    const metadata = JSON.parse(response.body.toString()) as Record<string, unknown>
    const title = typeof metadata.title === 'string' ? metadata.title.slice(0, 200) : undefined
    const author = typeof metadata.author_name === 'string' ? metadata.author_name.slice(0, 120) : undefined
    return { provider, url: candidate.url.href, status: 'MANUAL_UPLOAD_REQUIRED', downloadable: false, title, author }
  } catch { return { provider, url: candidate.url.href, status: 'METADATA_UNAVAILABLE', downloadable: false } }
}
import { lookup } from 'node:dns/promises'
import { request } from 'node:https'
import ipaddr from 'ipaddr.js'


export function isPublicNetworkAddress(address: string) {
  try { return ipaddr.process(address).range() === 'unicast' } catch { return false }
}

async function platformRequest(url: URL, headersOnly: boolean) {
  const addresses = await lookup(url.hostname, { all: true, verbatim: true })
  if (!addresses.length || addresses.some(({ address }) => !isPublicNetworkAddress(address))) throw new Error('ADDRESS_BLOCKED')
  const selected = addresses.find(address => address.family === 4) ?? addresses[0]
  return new Promise<{ status: number; location?: string; body: Buffer }>((resolve, reject) => {
    const req = request(url, { agent: false, signal: AbortSignal.timeout(5000), family: selected.family,
      lookup: (_host, _options, done) => done(null, selected.address, selected.family),
      headers: { Accept: headersOnly ? '*/*' : 'application/json' } }, res => {
      const status = res.statusCode ?? 0
      const location = res.headers.location
      if (headersOnly || status !== 200) {
        res.destroy()
        resolve({ status, location, body: Buffer.alloc(0) })
        return
      }
      const chunks: Buffer[] = []
      let bytes = 0
      res.on('data', (chunk: Buffer) => {
        bytes += chunk.length
        if (bytes > 128 * 1024) req.destroy(new Error('METADATA_TOO_LARGE'))
        else chunks.push(chunk)
      })
      res.on('end', () => resolve({ status, location, body: Buffer.concat(chunks) }))
      res.on('error', reject)
    })
    req.on('error', reject)
    req.end()
  })
}
