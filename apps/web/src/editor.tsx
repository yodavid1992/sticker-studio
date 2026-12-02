import { useEffect, useRef, useState } from 'react'
import { AudioLines, Camera, Crop, Download, ImagePlus, Mic, Play, Pause, Redo2, RotateCcw, Save, Smile, Sparkles, Type, Undo2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { Editor, JobView, Result } from '../../../packages/shared/index.ts'
import { api, assetUrl } from './api.ts'
import { Slider, TimelineFrames, useObjectUrl, useRecorder, Waveform } from './components.tsx'
import { errorKey } from './i18n.ts'
import { download, exportProject, saveProject } from './projects.ts'
import type { Project } from './projects.ts'
import { useStudio } from './state.ts'
import { WhatsAppPanel } from './whatsapp.tsx'

const tools = [['media', ImagePlus], ['crop', Crop], ['text', Type], ['emoji', Smile], ['audio', AudioLines], ['effects', Sparkles]] as const
type Tool = typeof tools[number][0]
const icons = ['♥', '★', '☀', '☺', '♫', '⚡'] as const
const end = ['READY', 'FAILED', 'CANCELLED']

export function EditorPage() {
  const { t } = useTranslation()
  const studio = useStudio()
  const e = studio.editor
  const [tool, setTool] = useState<Tool>('media')
  const [error, setError] = useState('')
  const [uploading, setUploading] = useState(false)
  const [job, setJob] = useState<JobView>()
  const [jobKey, setJobKey] = useState('')
  const [saved, setSaved] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [audition, setAudition] = useState(false)
  const [projectName, setProjectName] = useState('')
  const visualRef = useRef<HTMLInputElement>(null)
  const audioRef = useRef<HTMLInputElement>(null)
  const cameraRef = useRef<HTMLInputElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const previewAudio = useRef<HTMLAudioElement>(null)
  const micAudio = useRef<HTMLAudioElement>(null)
  const poster = useRef<HTMLImageElement>(null)
  const audioStop = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const remembered = useRef<string | undefined>(undefined)
  const stage = useRef<HTMLDivElement>(null)
  const visual = useObjectUrl(studio.visual?.file)
  const audio = useObjectUrl(studio.audio?.file)
  const waveform = studio.audio?.file ?? (studio.visual?.media.hasAudio ? studio.visual.file : undefined)
  const duration = studio.visual?.media.duration
  const running = job && !end.includes(job.status)
  const revision = JSON.stringify([studio.visual?.media.id, studio.audio?.media.id, e])
  const result = jobKey === revision ? job?.result : undefined
  const maxStart = Math.max(0, (duration ?? 0) - .12)

  async function load(file?: File, kind?: 'visual' | 'audio') {
    if (!file) return
    setError(''); setUploading(true)
    try { await studio.put(file, kind) }
    catch (failure) { setError(errorKey(failure)) }
    finally { setUploading(false) }
  }
  const recorder = useRecorder(file => void load(file, 'audio'), () => setError('micError'))

  useEffect(() => {
    function paste(event: ClipboardEvent) {
      if ((event.target as HTMLElement)?.matches('input, textarea, [contenteditable]')) return
      const file = event.clipboardData?.files[0]
      if (file) { event.preventDefault(); void load(file) }
    }
    document.addEventListener('paste', paste)
    return () => document.removeEventListener('paste', paste)
  // The store action is stable and the loader does not depend on input values.
  }, [])

  useEffect(() => {
    if (!job || end.includes(job.status)) return
    const id = job.id
    const timer = setInterval(() => {
      void api<JobView>('/jobs/' + id).then(progress => {
        setJob(current => current?.id === id ? progress : current)
        if (progress.result && remembered.current !== progress.result.id) {
          remembered.current = progress.result.id
          studio.remember(progress.result)
        }
      }).catch(failure => { setError(errorKey(failure)); setJob(undefined) })
    }, 500)
    return () => clearInterval(timer)
  }, [job?.id, job?.status, studio.remember])
  useEffect(() => {
    setAudition(false)
    setPlaying(false)
    clearTimeout(audioStop.current)
    video.current?.pause()
    micAudio.current?.pause()
    previewAudio.current?.pause()
  }, [revision])
  useEffect(() => () => clearTimeout(audioStop.current), [])

  function play() {
    if (result?.kind === 'sound' && previewAudio.current) {
      if (audition) { previewAudio.current.pause(); setAudition(false); return }
      previewAudio.current.currentTime = 0
      if (poster.current) poster.current.src = assetUrl(result.id, 'webp', true) + '&play=' + Date.now()
      void previewAudio.current.play().then(() => setAudition(true), () => setError('audioRequired'))
      return
    }
    if (playing) { video.current?.pause(); micAudio.current?.pause(); clearTimeout(audioStop.current); setPlaying(false); return }
    if (!video.current && !micAudio.current) return
    const clip = video.current
    const sound = micAudio.current
    if (clip) {
      clip.currentTime = e.start
      clip.playbackRate = e.speed
      clip.muted = !!sound || e.mute || e.kind !== 'sound'
      clip.volume = Math.min(1, e.volume)
      void clip.play().catch(() => setError('mediaError'))
    }
    if (sound && !e.mute && e.kind === 'sound') {
      sound.currentTime = e.audioStart
      sound.playbackRate = e.audioSpeed
      sound.volume = Math.min(1, e.volume)
      void sound.play().catch(() => setError('mediaError'))
    }
    setPlaying(true)
    audioStop.current = setTimeout(() => { clip?.pause(); sound?.pause(); setPlaying(false) }, e.duration * 1000)
  }

  async function render() {
    setError(''); setSaved(false)
    if (!studio.visual) { setError('visualRequired'); return }
    const visualId = studio.visual.media.id
    const audioId = studio.audio?.media.id
    setJobKey(revision)
    try { setJob(await api<JobView>('/stickers/create', 'POST', { visualId, audioId, editor: e })) }
    catch (failure) { setError(errorKey(failure)) }
  }
  async function save(archive: boolean) {
    if (!studio.visual) return setError('visualRequired')
    const project: Project = { id: crypto.randomUUID(), name: projectName.trim() || e.text.trim().slice(0, 50) || t('newProject'), date: Date.now(),
      editor: e, visual: studio.visual.file, audio: studio.audio?.file }
    try {
      if (result) {
        const response = await fetch(assetUrl(result.id, 'png', true))
        if (response.ok) project.preview = await response.blob()
      }
      if (archive) download(await exportProject(project), 'project.stickerstudio')
      else { await saveProject(project); setSaved(true) }
    } catch (failure) { setError(errorKey(failure)) }
  }

  const range = (label: string, key: keyof Editor, min: number, max: number, step = 1, unit = '') =>
    <Slider label={t(label)} value={e[key] as number} min={min} max={max} step={step} change={value => studio.edit({ [key]: value })} unit={unit}/>
  const checkbox = (label: string, key: keyof Editor) => <label className="check"><input type="checkbox" checked={Boolean(e[key])}
    onChange={event => studio.edit({ [key]: event.target.checked })}/>{t(label)}</label>
  const kindChoice = <label className="field">{t('shape')}<select value={e.kind} onChange={event => studio.edit({ kind: event.target.value as Editor['kind'] })}>
    {(['static','animated','sound'] as const).map(kind => <option key={kind} value={kind}>{t(kind)}</option>)}</select></label>
  const transform = `translate(${e.x / 5.12}%, ${e.y / 5.12}%) rotate(${e.rotation}deg) scale(${e.zoom})`
  const filter = e.effect === 'mono' ? 'grayscale(1)' : e.effect === 'vivid' ? 'contrast(1.13) saturate(1.32)' : undefined
  const showText = !result && Boolean(e.text.trim() || e.emoji)
  useEffect(() => {
    if (video.current && !playing && duration && Number.isFinite(duration)) video.current.currentTime = Math.min(e.start, maxStart)
  }, [e.start, visual, playing, duration, maxStart])

  return <main className="editor-shell">
    <header className="editor-toolbar">
      <div><h1>{t('editor')}</h1><p>{studio.visual ? studio.visual.file.name : t('fileEmpty')}</p></div>
      <div className="actions">
        <button className="icon" aria-label={t('undo')} disabled={!studio.past.length} onClick={studio.undo}><Undo2 size={18}/></button>
        <button className="icon" aria-label={t('redo')} disabled={!studio.future.length} onClick={studio.redo}><Redo2 size={18}/></button>
        <button className="icon" aria-label={t('reset')} onClick={studio.reset}><RotateCcw size={17}/></button>
        <button className="button secondary save-top" onClick={() => void save(false)} disabled={!studio.visual}><Save size={17}/>{t('save')}</button>
      </div>
    </header>
    <div className="editor-grid">
      <aside className="left-panel">
        <div className="tool-rail" aria-label={t('tools')}>{tools.map(([name, Icon]) =>
          <button key={name} className={tool === name ? 'selected' : ''} onClick={() => setTool(name)} aria-pressed={tool === name}><Icon size={19}/><span>{t(name)}</span></button>)}</div>
        <div className="tool-content panel-stack">
          <h2>{t(tool)}</h2>
          <input hidden type="file" ref={visualRef} accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/quicktime,video/webm"
            onChange={event => { void load(event.target.files?.[0], 'visual'); event.target.value = '' }}/>
          <input hidden type="file" ref={audioRef} accept="audio/*,video/mp4,video/webm" onChange={event => { void load(event.target.files?.[0], 'audio'); event.target.value = '' }}/>
          <input hidden type="file" ref={cameraRef} accept="image/*" capture="environment" onChange={event => { void load(event.target.files?.[0], 'visual'); event.target.value = '' }}/>
          {tool === 'media' && <>
            <button className="button secondary" onClick={() => visualRef.current?.click()}><ImagePlus size={18}/>{t(studio.visual ? 'replace' : 'selectMedia')}</button>
            <button className="button secondary" onClick={() => cameraRef.current?.click()}><Camera size={18}/>{t('camera')}</button>
            <button className="button secondary" onClick={() => audioRef.current?.click()}><AudioLines size={18}/>{t('audioFile')}</button>
            <button className="button secondary" onClick={() => void recorder.toggle()}><Mic size={18}/>{t(recorder.recording ? 'stopRecord' : 'microphone')}</button>
            {studio.audio && <button className="mini" onClick={studio.removeAudio}>{t('detach')}</button>}
            {kindChoice}
          </>}
          {tool === 'crop' && <>
            <label className="field">{t('crop')}<select value={e.fit} onChange={event => studio.edit({ fit: event.target.value as Editor['fit'] })}><option value="contain">{t('contain')}</option><option value="cover">{t('cover')}</option></select></label>
            {range('zoom','zoom',1,2,.05,'×')}{range('horizontal','x',-220,220)}{range('vertical','y',-220,220)}
            <label className="field">{t('rotation')}<select value={e.rotation} onChange={event => studio.edit({ rotation: Number(event.target.value) as Editor['rotation'] })}>{[0,90,180,270].map(value => <option key={value}>{value}</option>)}</select></label>
            <label className="field">{t('background')}<div className="inline"><input type="color" value={e.background === 'transparent' ? '#15151f' : e.background} onChange={event => studio.edit({ background: event.target.value })}/>
              <button className="mini" onClick={() => studio.edit({ background: 'transparent' })}>{t('transparent')}</button></div></label>
          </>}
          {tool === 'text' && <>
            <label className="field">{t('caption')}<textarea rows={3} maxLength={140} value={e.text} onChange={event => studio.edit({ text: event.target.value })} placeholder={t('captionHint')}/></label>
            {range('size','textSize',16,82)}
            <label className="field">{t('color')}<input type="color" value={e.textColor} onChange={event => studio.edit({ textColor: event.target.value })}/></label>
            <label className="field">{t('position')}<select value={e.textPosition} onChange={event => studio.edit({ textPosition: event.target.value as Editor['textPosition'] })}>
              {['top','center','bottom'].map(pos => <option key={pos} value={pos}>{t(pos)}</option>)}</select></label>
            <label className="field">{t('align')}<select value={e.textAlign} onChange={event => studio.edit({ textAlign: event.target.value as Editor['textAlign'] })}>
              {['left','center','right'].map(align => <option key={align} value={align}>{t(align)}</option>)}</select></label>
            {checkbox('outline','outline')}
          </>}
          {tool === 'emoji' && <><div className="emoji-grid">{icons.map(mark => <button className={'icon ' + (e.emoji === mark ? 'selected' : '')} key={mark} onClick={() => studio.edit({ emoji: mark })}>{mark}</button>)}</div>
            <button className="mini" onClick={() => studio.edit({ emoji: '' })}>{t('clear')}</button></>}
          {tool === 'audio' && <>
            <button className="button secondary" onClick={() => audioRef.current?.click()}><AudioLines size={18}/>{t('audioFile')}</button>
            <button className="button secondary" onClick={() => void recorder.toggle()}><Mic size={18}/>{t(recorder.recording ? 'stopRecord' : 'microphone')}</button>
            {studio.audio && <button className="mini" onClick={studio.removeAudio}>{t(studio.visual?.media.hasAudio ? 'original' : 'detach')}</button>}
            {range('audioStart','audioStart',0,Math.max(0,(studio.audio?.media.duration ?? duration ?? 0)-1),.1,'s')}
            {range('volume','volume',0,2,.05,'×')}{range('speed','audioSpeed',.5,2,.1,'×')}
            {range('fadein','fadeIn',0,5,.1,'s')}{range('fadeout','fadeOut',0,5,.1,'s')}{checkbox('mute','mute')}{checkbox('normalize','normalize')}
          </>}
          {tool === 'effects' && <>
            <label className="field">{t('effects')}<select value={e.effect} onChange={event => studio.edit({ effect: event.target.value as Editor['effect'] })}>
              {['none','mono','vivid'].map(effect => <option key={effect} value={effect}>{t(effect)}</option>)}</select></label>
            {range('speed','speed',.5,2,.1,'×')}{range('fps','fps',6,24)}
          </>}
        </div>
      </aside>
      <section className="workbench">
        <div className="stage-label"><span>{t(result ? 'outputPreview' : 'sourcePreview')}</span><span>512 × 512</span></div>
        <div className="stage-frame" onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); void load(event.dataTransfer.files[0]) }}>
          <div ref={stage} className="stage checker" style={e.background === 'transparent' || result ? undefined : { background: e.background }}>
            {result ? <img ref={poster} src={assetUrl(result.id, 'webp', true)} alt={t('outputPreview')}/> : visual ?
              studio.visual?.media.kind === 'video' ? <video ref={video} src={visual} playsInline preload="metadata" onEnded={() => setPlaying(false)} style={{ objectFit: e.fit, transform, filter }}/> :
                <img src={visual} alt={t('sourcePreview')} style={{ objectFit: e.fit, transform, filter }}/> :
              <button className="stage-empty" onClick={() => visualRef.current?.click()}><ImagePlus size={38}/><span>{t('fileEmpty')}</span></button>}
            {showText && <div className={'preview-text ' + e.textPosition} style={{ color: e.textColor, fontSize: e.textSize / 5.12 + 'cqw',
              textAlign: e.textAlign, WebkitTextStroke: e.outline ? '.055em black' : '0' }}>{e.text}</div>}
            {!result && e.emoji && <span className="preview-emoji">{e.emoji}</span>}
          </div>
        </div>
        <div className="transport">
          <button className="icon round" aria-label={t(playing || audition ? 'pause' : 'playing')} onClick={play} disabled={(!visual && !audio) || Boolean(result && result.kind !== 'sound')}>
            {playing || audition ? <Pause size={20}/> : <Play size={20}/>}</button>
          <span>{e.start.toFixed(1)}s — {(e.start + e.duration * e.speed).toFixed(1)}s</span>
          <span className="badge">{t(e.kind)}</span>
        </div>
        <section className="timeline"><h2>{t('timeline')}</h2>
          <div className="strip"><TimelineFrames url={visual} duration={duration ?? 0} video={studio.visual?.media.kind === 'video'}/>
            <span style={{ left: duration ? (e.start / duration * 100) + '%' : 0,
            width: duration ? Math.max(0, Math.min(100 - e.start / duration * 100, e.duration * e.speed / duration * 100)) + '%' : '100%' }} /></div>
          <div className="timing">
            {range('timelineStart','start',0,maxStart,.1,'s')}{range('duration','duration',1,10,.1,'s')}
          </div>
          {waveform ? <Waveform file={waveform}
            onSeek={time => { if (audio) studio.edit({ audioStart: Math.floor(time * 10) / 10 }); else studio.edit({ start: Math.min(maxStart, Math.floor(time * 10) / 10) }) }}
            onPlay={play} start={audio ? e.audioStart : e.start} duration={e.duration}/> : <small>{t('noAudio')}</small>}
          {audio && <audio ref={micAudio} src={audio} preload="metadata"/>}
          {result?.kind === 'sound' && <audio key={result.id} ref={previewAudio} onEnded={() => setAudition(false)}>
            <source src={assetUrl(result.id, 'ogg', true)} type="audio/ogg; codecs=opus"/>
            <source src={assetUrl(result.id, 'mp3', true)} type="audio/mpeg"/>
          </audio>}
        </section>
      </section>
      <aside className="export-panel">
        <section className="side-card export-card"><h2><Download size={19}/>{t('export')}</h2><div className="panel-stack">
          {kindChoice}
          <button className="button primary" disabled={uploading || !studio.visual || Boolean(running)} onClick={() => void render()}>
            <Sparkles size={18}/>{t(uploading ? 'uploading' : running ? 'states.' + job.status : 'generate')}</button>
          {running && <button className="mini" onClick={() => void api<JobView>('/jobs/' + job.id + '/cancel', 'POST').then(setJob).catch(failure => setError(errorKey(failure)))}>{t('cancel')}</button>}
          {error && <p role="alert" className="error">{t(error)}</p>}
          {job?.status === 'FAILED' && <p role="alert" className="error">{t(errorKey(new Error(job.error)))}</p>}
          {result && <>
            <div className="file-types">{result.formats.filter(format => format !== 'stickerstudio').map(format =>
              <a className="mini" key={format} href={assetUrl(result.id, format)} download={'sticker.' + format}>{format.toUpperCase()} <Download size={13}/></a>)}</div>
            <small>{(result.bytes / 1024).toFixed(1)} KB · {job?.elapsedMs} ms</small>
          </>}
          <small>{t('exportHint')}</small>
          <label className="field">{t('title')}<input value={projectName} onChange={event => setProjectName(event.target.value)} maxLength={80} placeholder={t('newProject')}/></label>
          <button className="button secondary" disabled={!studio.visual} onClick={() => void save(false)}>{t('save')}</button>
          <button className="mini" disabled={!studio.visual} onClick={() => void save(true)}>{t('projectArchive')} · .stickerstudio</button>
          {saved && <small role="status">{t('saved')}</small>}
        </div></section>
        <WhatsAppPanel result={result}/>
      </aside>
    </div>
  </main>
}
