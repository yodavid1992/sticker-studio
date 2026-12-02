import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, NavLink, Route, Routes, useNavigate } from 'react-router-dom'
import { AudioLines, CircleHelp, Clapperboard, Code2, FileImage, FolderOpen, GitFork, Globe2, ImagePlus, Link2, Mic, Moon, Sparkles, Sticker, Sun, UploadCloud, WandSparkles } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import '@fontsource-variable/manrope'
import './i18n.ts'
import { errorKey } from './i18n.ts'
import { useRecorder } from './components.tsx'
import { api } from './api.ts'
import { useStudio } from './state.ts'
import './styles.css'
const EditorPage = lazy(async () => ({ default: (await import('./editor.tsx')).EditorPage }))
const LibraryPage = lazy(async () => ({ default: (await import('./library.tsx')).LibraryPage }))

function Header() {
  const { t, i18n } = useTranslation()
  const [theme, setTheme] = useState(() => localStorage.getItem('sticker-theme') || 'dark')
  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem('sticker-theme', theme) }, [theme])
  useEffect(() => { document.documentElement.lang = i18n.resolvedLanguage || 'en' }, [i18n.resolvedLanguage])
  const next = theme === 'dark' ? 'light' : 'dark'
  const repository = import.meta.env.VITE_REPOSITORY_URL as string | undefined
  return <header className="nav-shell">
    <div className="nav-inner"><Link className="brand" to="/" aria-label="Sticker Studio"><img src="/mark.svg" alt=""/><span>Sticker<span>Studio</span></span></Link>
      <nav><NavLink to="/create">{t('create')}</NavLink><NavLink to="/library">{t('library')}</NavLink>
        {repository?.startsWith('https://github.com/') ?
          <a href={repository} target="_blank" rel="noreferrer"><GitFork size={16}/>GitHub</a> :
          <Link to="/#open-source"><GitFork size={16}/>GitHub</Link>}</nav>
      <div className="nav-actions">
        <button className="icon language" aria-label={i18n.resolvedLanguage === 'es' ? 'Switch to English' : 'Cambiar a español'} onClick={() => {
          const value = i18n.resolvedLanguage === 'es' ? 'en' : 'es'
          localStorage.setItem('sticker-lang', value); void i18n.changeLanguage(value)
        }}><Globe2 size={17}/><span>{i18n.resolvedLanguage === 'es' ? 'ES' : 'EN'}</span></button>
        <button className="icon" aria-label={t(next)} onClick={() => setTheme(next)}>{theme === 'dark' ? <Sun size={18}/> : <Moon size={18}/>}</button>
      </div>
    </div>
  </header>
}

function Landing() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const put = useStudio(state => state.put)
  const picker = useRef<HTMLInputElement>(null)
  const [accept, setAccept] = useState('image/*,video/*,audio/*')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [url, setUrl] = useState('')
  const [remote, setRemote] = useState<{ url: string; title?: string; provider: string }>()
  const [linkBusy, setLinkBusy] = useState(false)
  function open(types: string) {
    setAccept(types)
    if (picker.current) { picker.current.accept = types; picker.current.click() }
  }
  async function importFile(file?: File) {
    if (!file) return
    setLoading(true); setError('')
    try { await put(file); navigate('/create') } catch (failure) { setError(errorKey(failure)) } finally { setLoading(false) }
  }
  const record = useRecorder(file => void importFile(file), () => setError('micError'))
  async function sample() {
    setLoading(true); setError('')
    try {
      const image = await fetch('/sound-mascot.webp')
      if (!image.ok) throw new Error('INVALID_MEDIA')
      await put(new File([await image.blob()], 'sound-mascot.webp', { type: 'image/webp' }), 'visual')
      await put(new File([sampleAudio()], 'studio-chime.wav', { type: 'audio/wav' }), 'audio')
      navigate('/create')
    } catch (failure) { setError(errorKey(failure)) } finally { setLoading(false) }
  }
  useEffect(() => {
    if (window.location.hash === '#open-source') document.getElementById('open-source')?.scrollIntoView()
    const paste = (event: ClipboardEvent) => {
      if ((event.target as HTMLElement)?.matches('input, textarea')) return
      const file = event.clipboardData?.files[0]
      if (file) { event.preventDefault(); void importFile(file) }
    }
    window.addEventListener('paste', paste)
    return () => window.removeEventListener('paste', paste)
  }, [])
  return <main className="landing">
    <input data-testid="landing-file" type="file" ref={picker} hidden accept={accept}
      onChange={event => { void importFile(event.target.files?.[0]); event.target.value = '' }}/>
    <section className="hero-band">
      <div className="hero-glow"/>
      <div className="hero layout">
        <div className="hero-copy">
          <p className="eyebrow"><Sparkles size={15}/>{t('eyebrow')}</p>
          <h1>{t('heroFirst')} <em>{t('heroAccent')}</em></h1>
          <p className="hero-description">{t('sub')}</p>
          <div className={'drop-card ' + (dragging ? 'dragging' : '')}
            onDragOver={event => { event.preventDefault(); setDragging(true) }} onDragLeave={() => setDragging(false)}
            onDrop={event => { event.preventDefault(); setDragging(false); void importFile(event.dataTransfer.files[0]) }}>
            <div className="drop-icon"><UploadCloud size={24}/></div>
            <div><strong>{t('drop')}</strong><small>{t('accepted')}</small></div>
            <button className="button primary" disabled={loading} onClick={() => open('image/*,video/*,audio/*')}>{t(loading ? 'uploading' : 'browse')}</button>
          </div>
          <form className="url-form" onSubmit={event => {
            event.preventDefault(); setError(''); setLinkBusy(true); setRemote(undefined)
            void api<typeof remote>('/media/import', 'POST', { url }).then(setRemote).catch(failure => setError(errorKey(failure))).finally(() => setLinkBusy(false))
          }}>
            <Link2 size={18}/><input aria-label={t('linkPlaceholder')} placeholder={t('linkPlaceholder')} value={url} onChange={event => setUrl(event.target.value)}/>
            <button className="mini" type="submit" disabled={!url.trim() || linkBusy}>{t(linkBusy ? 'working' : 'checkLink')}</button>
          </form>
          {remote && <div className="notice">{remote.title && <strong>{remote.title}</strong>}{t('manual')} <a href={remote.url} target="_blank" rel="noreferrer">{t('openOriginal')}</a></div>}
          {error && <p className="error" role="alert">{t(error)}</p>}
        </div>
        <div className="hero-visual">
          <div className="halo"/><div className="ring ring-one"/><div className="ring ring-two"/>
          <span className="spark star-one">✦</span><span className="spark star-two">✦</span>
          <img src="/sound-mascot.webp" alt=""/>
          <button className="sound-demo" disabled={loading} onClick={() => void sample()} title={t('workspace')}>
            <span className="sound-symbol"><AudioLines size={21}/></span>
            <span>{t('sound')}<small>{t('workspace')}</small></span><WandSparkles size={17}/>
          </button>
        </div>
      </div>
    </section>
    <section className="layout quick-section">
      <div className="section-heading"><h2>{t('quick')}</h2><Link className="mini" to="/create">{t('workspace')}</Link></div>
      <div className="quick-grid">
        {([[FileImage, 'image', 'image/png,image/jpeg,image/webp'], [Sticker, 'gif', 'image/gif'], [Clapperboard, 'video', 'video/*']] as const).map(([Icon, label, types], index) =>
          <button key={label} className="quick-item" onClick={() => open(types)}><span className={'feature-icon color-' + index}><Icon size={22}/></span><strong>{t(label)}</strong></button>)}
        <button className="quick-item" onClick={() => void record.toggle()}><span className="feature-icon color-3"><Mic size={22}/></span><strong>{t(record.recording ? 'stopRecord' : 'microphone')}</strong></button>
      </div>
    </section>
    <section className="layout info-section"><h2>{t('how')}</h2>
      <div className="info-grid">{([UploadCloud, WandSparkles, AudioLines]).map((Icon, index) =>
        <article key={index}><span className={'feature-icon color-' + index}><Icon size={23}/></span><h3>{t('step' + (index + 1))}</h3><p>{t('step' + (index + 1) + 'Text')}</p></article>)}</div>
    </section>
    <section className="layout info-section sticker-types"><h2>{t('types')}</h2>
      <div className="info-grid">{(['static', 'animated', 'sound'] as const).map((type, index) =>
        <article key={type}><span className={'feature-icon color-' + index}>{index === 0 ? <ImagePlus/> : index === 1 ? <Clapperboard/> : <AudioLines/>}</span><h3>{t(type)}</h3><p>{t(type + 'Text')}</p></article>)}</div>
    </section>
    <section className="layout open-section" id="open-source"><Code2 size={30}/><div><h2>{t('opensource')}</h2><p>{t('selfhost')}</p></div><Link className="button secondary" to="/library"><FolderOpen size={18}/>{t('library')}</Link></section>
    <section className="layout faq-section"><h2><CircleHelp size={24}/>{t('faq')}</h2>
      {[1, 2, 3, 4].map(index => <details key={index}><summary>{t('q' + index)}</summary><p>{t('a' + index)}</p></details>)}
    </section>
    <footer className="layout footer"><Link className="brand" to="/"><img src="/mark.svg" alt=""/>Sticker Studio</Link><span>PNG · WebP · GIF · MP4 · Ogg Opus</span></footer>
  </main>
}

function sampleAudio() {
  const rate = 24_000, count = rate * 4
  const view = new DataView(new ArrayBuffer(44 + count * 2))
  const id = (offset: number, word: string) => [...word].forEach((char, index) => view.setUint8(offset + index, char.charCodeAt(0)))
  id(0, 'RIFF'); view.setUint32(4, 36 + count * 2, true); id(8, 'WAVE'); id(12, 'fmt ')
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true)
  view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true)
  id(36, 'data'); view.setUint32(40, count * 2, true)
  const melody = [440, 554.37, 659.25, 880, 659.25, 554.37, 493.88, 440]
  for (let i = 0; i < count; i++) {
    const time = i / rate, part = time % .5
    const amplitude = Math.min(part * 90, 1) * Math.exp(-part * 9)
    view.setInt16(44 + i * 2, Math.sin(2 * Math.PI * melody[Math.floor(time * 2)] * part) * amplitude * 8500, true)
  }
  return view.buffer
}

function App() {
  const { t } = useTranslation()
  return <BrowserRouter><Header/><Suspense fallback={<p className="layout" role="status">{t('working')}</p>}><Routes><Route path="/create" element={<EditorPage/>}/>
    <Route path="/library" element={<LibraryPage/>}/><Route path="*" element={<Landing/>}/></Routes></Suspense></BrowserRouter>
}
createRoot(document.getElementById('root')!).render(<App/>)
