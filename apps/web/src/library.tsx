import { useEffect, useRef, useState } from 'react'
import { ChevronDown, ChevronUp, Copy, Download, FolderOpen, Layers3, Trash2, Upload } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { Media } from '../../../packages/shared/index.ts'
import { api, assetUrl } from './api.ts'
import { useObjectUrl } from './components.tsx'
import { errorKey } from './i18n.ts'
import { deleteProject, download, exportProject, importProject, listProjects, saveProject } from './projects.ts'
import type { Project } from './projects.ts'
import { useStudio } from './state.ts'

export function LibraryPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { restore, library } = useStudio()
  const [projects, setProjects] = useState<Project[]>([])
  const [selected, setSelected] = useState<string[]>([])
  const [title, setTitle] = useState('Sticker Studio')
  const [author, setAuthor] = useState('Sticker Studio')
  const [cover, setCover] = useState<File>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const archive = useRef<HTMLInputElement>(null)
  const refresh = () => listProjects().then(items => setProjects(items.sort((a, b) => b.date - a.date)))
  useEffect(() => { void refresh().catch(e => setError(errorKey(e))) }, [])
  async function perform(task: () => Promise<void>) {
    setBusy(true); setError('')
    try { await task() } catch (e) { setError(errorKey(e)) } finally { setBusy(false) }
  }
  function move(id: string, delta: number) {
    setSelected(items => {
      const index = items.indexOf(id), next = index + delta
      if (next < 0 || next >= items.length) return items
      const ordered = [...items]
      ;[ordered[index], ordered[next]] = [ordered[next], ordered[index]]
      return ordered
    })
  }
  async function createPack() {
    let coverId: string | undefined
    if (cover) {
      const form = new FormData(); form.set('file', cover)
      coverId = (await api<Media>('/media/upload', 'POST', form)).id
    }
    const pack = await api<{ id: string }>('/packs/create', 'POST', { ids: selected, title, author, coverId })
    const anchor = document.createElement('a'); anchor.href = '/api/packs/' + pack.id + '/download'; anchor.click()
  }
  return <main className="layout library-shell">
    <header className="section-heading"><h1>{t('library')}</h1>
      <button className="button secondary" onClick={() => archive.current?.click()} disabled={busy}><Upload size={17}/>{t('importProject')}</button></header>
    <input type="file" accept=".stickerstudio" ref={archive} hidden onChange={event => {
      const file = event.target.files?.[0]
      if (file) void perform(async () => { await saveProject(await importProject(file)); await refresh() })
      event.target.value = ''
    }}/>
    {error && <p className="error" role="alert">{t(error)}</p>}
    {projects.length ? <div className="project-grid">{projects.map(project => <ProjectCard key={project.id} project={project}
      reopen={() => void perform(async () => { await restore(project.visual, project.audio, project.editor); navigate('/create') })}
      duplicate={() => void perform(async () => { await saveProject({ ...project, date: Date.now(), id: crypto.randomUUID() }); await refresh() })}
      remove={() => void perform(async () => { await deleteProject(project.id); await refresh() })}
      save={() => void perform(async () => download(await exportProject(project), 'project.stickerstudio'))}/>)}</div> :
      <p className="notice">{t('emptyLibrary')}</p>}
    <section className="library-pack">
      <h2><Layers3/>{t('packHeading')}</h2><p>{t('packInfo')}</p>
      <div className="pack-fields"><label className="field">{t('title')}<input value={title} onChange={event => setTitle(event.target.value)} maxLength={64}/></label>
        <label className="field">{t('author')}<input value={author} onChange={event => setAuthor(event.target.value)} maxLength={64}/></label>
        <label className="field">{t('tray')}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={event => setCover(event.target.files?.[0])}/></label></div>
      <div className="pack-grid">{[...library].sort((a, b) => {
        const ra = selected.indexOf(a.id), rb = selected.indexOf(b.id)
        return (ra < 0 ? Infinity : ra) - (rb < 0 ? Infinity : rb)
      }).map(sticker => <article key={sticker.id}>
        <img className="checker" src={assetUrl(sticker.id, 'png', true)} alt={t(sticker.kind)}/>
        <label className="check"><input type="checkbox" checked={selected.includes(sticker.id)} onChange={event =>
          setSelected(items => event.target.checked ? [...items, sticker.id] : items.filter(id => id !== sticker.id))}/>{t('addPack')}</label>
        {selected.includes(sticker.id) && <div className="inline"><button className="icon" aria-label={t('moveUp')} onClick={() => move(sticker.id,-1)}><ChevronUp size={17}/></button>
          <button className="icon" aria-label={t('moveDown')} onClick={() => move(sticker.id,1)}><ChevronDown size={17}/></button></div>}
      </article>)}</div>
      <button className="button primary" disabled={busy || selected.length < 3 || !title.trim() || !author.trim()} onClick={() => void perform(createPack)}><Download size={18}/>{t('downloadPack')}</button>
    </section>
  </main>
}

function ProjectCard({ project, reopen, duplicate, remove, save }: { project: Project; reopen(): void; duplicate(): void; remove(): void; save(): void }) {
  const { t, i18n } = useTranslation()
  const url = useObjectUrl(project.preview ?? (project.visual.type.startsWith('image/') ? project.visual : undefined))
  return <article className="project-card">
    <div className="project-image checker">{url ? <img src={url} alt=""/> : <FolderOpen size={34}/>}</div>
    <h3>{project.name}</h3><small>{new Date(project.date).toLocaleDateString(i18n.resolvedLanguage)}</small>
    <div className="inline">
      <button className="button secondary" onClick={reopen}>{t('reopen')}</button>
      <button className="icon" aria-label={t('duplicate')} onClick={duplicate}><Copy size={17}/></button>
      <button className="icon" aria-label={t('export')} onClick={save}><Download size={17}/></button>
      <button className="icon" aria-label={t('delete')} onClick={remove}><Trash2 size={17}/></button>
    </div>
  </article>
}
