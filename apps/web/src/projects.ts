import { Uint8ArrayReader, Uint8ArrayWriter, ZipReader, ZipWriter } from '@zip.js/zip.js'
import { z } from 'zod'
import { editor } from '../../../packages/shared/index.ts'
import type { Editor } from '../../../packages/shared/index.ts'

export type Project = { id: string; name: string; date: number; editor: Editor; visual: File; audio?: File; preview?: Blob }
type StoredFile = { data: ArrayBuffer; name: string; type: string; lastModified: number }
type StoredPreview = { data: ArrayBuffer; type: string }
type StoredProject = Omit<Project, 'visual' | 'audio' | 'preview'> & {
  visual: StoredFile | File
  audio?: StoredFile | File
  preview?: StoredPreview | Blob
}
const openDb = () => new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open('sticker-studio', 1)
  request.onupgradeneeded = () => request.result.createObjectStore('projects', { keyPath: 'id' })
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(request.error)
})
async function access<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await openDb()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction('projects', mode)
      const request = action(tx.objectStore('projects'))
      tx.oncomplete = () => resolve(request.result)
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error)
    })
  } finally { db.close() }
}
async function storeFile(file: File): Promise<StoredFile> {
  return { data: await file.arrayBuffer(), name: file.name, type: file.type, lastModified: file.lastModified }
}
function restoreFile(file: StoredFile | File): File {
  return 'data' in file ? new File([file.data], file.name, { type: file.type, lastModified: file.lastModified }) : file
}
export async function listProjects(): Promise<Project[]> {
  const projects = await access<StoredProject[]>('readonly', store => store.getAll())
  return projects.map(({ visual, audio, preview, ...project }) => ({
    ...project,
    visual: restoreFile(visual),
    audio: audio && restoreFile(audio),
    preview: preview && ('data' in preview ? new Blob([preview.data], { type: preview.type }) : preview),
  }))
}
export async function saveProject({ visual, audio, preview, ...project }: Project) {
  const [visualData, audioData, previewData] = await Promise.all([
    storeFile(visual),
    audio && storeFile(audio),
    preview && preview.arrayBuffer(),
  ])
  return access('readwrite', store => store.put({
    ...project,
    visual: visualData,
    audio: audioData,
    preview: preview && { data: previewData, type: preview.type },
  }))
}
export const deleteProject = (id: string) => access('readwrite', store => store.delete(id))
const hash = async (data: Uint8Array<ArrayBuffer>) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', data))].map(byte => byte.toString(16).padStart(2, '0')).join('')

export async function exportProject(project: Project) {
  const writer = new ZipWriter(new Uint8ArrayWriter(), { useWebWorkers: false })
  const files: Record<string, { bytes: number; sha256: string; mime: string }> = {}
  const add = async (name: string, file: Blob) => {
    const data = new Uint8Array(await file.arrayBuffer())
    files[name] = { bytes: data.length, sha256: await hash(data), mime: file.type }
    await writer.add(name, new Uint8ArrayReader(data), { level: 0 })
  }
  await add('assets/visual', project.visual)
  if (project.audio) await add('assets/audio', project.audio)
  if (project.preview) await add('preview.png', project.preview)
  await add('editor.json', new Blob([JSON.stringify(project.editor)], { type: 'application/json' }))
  await writer.add('manifest.json', new Uint8ArrayReader(new TextEncoder().encode(JSON.stringify({
    version: 1, id: project.id, name: project.name, files,
  }))))
  return new Blob([await writer.close()], { type: 'application/zip' })
}

export async function importProject(file: File): Promise<Project> {
  if (file.size > 105_000_000) throw new Error('PROJECT_TOO_LARGE')
  const zip = new ZipReader(new Uint8ArrayReader(new Uint8Array(await file.arrayBuffer())), { useWebWorkers: false })
  const allowed = new Set(['manifest.json', 'editor.json', 'preview.png', 'assets/visual', 'assets/audio', 'assets/visual.webp', 'assets/audio.ogg'])
  const entries = new Map<string, Uint8Array<ArrayBuffer>>()
  let length = 0
  try {
    for await (const entry of zip.getEntriesGenerator()) {
      length += entry.uncompressedSize
      const limit = entry.filename.endsWith('.json') ? 32 * 1024 : 105_000_000
      if (entry.directory || !allowed.has(entry.filename) || entries.has(entry.filename) || entry.encrypted ||
        entry.uncompressedSize > limit || length > 105_000_000) throw new Error('INVALID_PROJECT')
      entries.set(entry.filename, await entry.getData(new Uint8ArrayWriter(), { checkSignature: true }))
    }
  } finally { await zip.close() }
  const json = (name: string) => JSON.parse(new TextDecoder().decode(entries.get(name)))
  const manifest = z.object({ version: z.literal(1), name: z.string().max(120), files: z.record(z.string(),
    z.object({ bytes: z.number().int().nonnegative(), sha256: z.string().regex(/^[a-f0-9]{64}$/), mime: z.string().optional() })) }).parse(json('manifest.json'))
  for (const [name, data] of entries) {
    if (name === 'manifest.json') continue
    const info = manifest.files[name]
    if (name === 'editor.json' && !info) continue // rendered snapshots before source-project export
    if (!info || info.bytes !== data.length || info.sha256 !== await hash(data)) throw new Error('INVALID_PROJECT')
  }
  if (Object.keys(manifest.files).some(name => !entries.has(name))) throw new Error('INVALID_PROJECT')
  const visual = entries.get('assets/visual') ?? entries.get('assets/visual.webp')
  const audio = entries.get('assets/audio') ?? entries.get('assets/audio.ogg')
  const preview = entries.get('preview.png')
  if (!visual?.length) throw new Error('INVALID_PROJECT')
  return { id: crypto.randomUUID(), name: manifest.name, date: Date.now(), editor: editor.parse(json('editor.json')),
    visual: new File([visual], 'visual', { type: manifest.files['assets/visual']?.mime || 'image/webp' }),
    audio: audio ? new File([audio], 'audio', { type: manifest.files['assets/audio']?.mime || 'audio/ogg' }) : undefined,
    preview: preview ? new Blob([preview], { type: 'image/png' }) : undefined }
}
export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}
