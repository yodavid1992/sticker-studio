import type { Format } from '../../../packages/shared/index.ts'
let booting: Promise<string> | undefined
export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  booting ??= fetch('/api/session').then(async response => {
    if (!response.ok) throw new Error('CONNECTION_FAILED')
    return (await response.json()).csrf as string
  }).catch(error => { booting = undefined; throw error })
  const token = await booting
  const headers: Record<string, string> = {}
  if (method !== 'GET') headers['X-CSRF-Token'] = token
  if (body && !(body instanceof FormData)) headers['Content-Type'] = 'application/json'
  const response = await fetch('/api' + path, { method, body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined, headers })
  if (response.status === 204) return undefined as T
  const output = await response.json().catch(() => ({ error: 'CONNECTION_FAILED' }))
  if (!response.ok) {
    if (output.error === 'CSRF') booting = undefined
    throw new Error(output.error || 'REQUEST_FAILED')
  }
  return output as T
}
export const assetUrl = (id: string, format: Format, inline = false) =>
  '/api/stickers/' + id + '/download?format=' + format + (inline ? '&inline=1' : '')
