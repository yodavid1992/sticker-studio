import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import WaveSurfer from 'wavesurfer.js'

export function useObjectUrl(value?: Blob) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    if (!value) { setUrl(''); return }
    const address = URL.createObjectURL(value)
    setUrl(address)
    return () => URL.revokeObjectURL(address)
  }, [value])
  return url
}

export function useRecorder(onFile: (file: File) => void, onError: () => void) {
  const [recording, setRecording] = useState(false)
  const active = useRef<MediaRecorder | undefined>(undefined)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const dispose = useRef(false)
  useEffect(() => () => {
    dispose.current = true
    clearTimeout(timer.current)
    if (active.current?.state === 'recording') active.current.stop()
    active.current?.stream.getTracks().forEach(track => track.stop())
  }, [])
  return { recording, async toggle() {
    if (active.current?.state === 'recording') { active.current.stop(); return }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (dispose.current) { stream.getTracks().forEach(track => track.stop()); return }
      let recorder: MediaRecorder
      try { recorder = new MediaRecorder(stream) }
      catch (error) { stream.getTracks().forEach(track => track.stop()); throw error }
      active.current = recorder
      const parts: Blob[] = []
      recorder.ondataavailable = event => { if (event.data.size) parts.push(event.data) }
      recorder.onstop = () => {
        clearTimeout(timer.current)
        stream.getTracks().forEach(track => track.stop())
        if (dispose.current) return
        setRecording(false)
        if (parts.length) onFile(new File(parts, 'recording.' + (recorder.mimeType.includes('mp4') ? 'm4a' : 'webm'), { type: recorder.mimeType }))
      }
      recorder.start()
      setRecording(true)
      timer.current = setTimeout(() => { if (recorder.state === 'recording') recorder.stop() }, 60_000)
    } catch { onError() }
  } }
}

export function Waveform({ file, onSeek, onPlay, start, duration }: { file: File; onSeek(time: number): void; onPlay(): void; start: number; duration: number }) {
  const element = useRef<HTMLDivElement>(null)
  const wave = useRef<WaveSurfer | undefined>(undefined)
  const callback = useRef(onSeek)
  const [failed, setFailed] = useState(false)
  const { t } = useTranslation()
  useEffect(() => { callback.current = onSeek }, [onSeek])
  useEffect(() => {
    if (!element.current) return
    setFailed(false)
    const instance = WaveSurfer.create({ container: element.current, height: 42, waveColor: '#9181ae',
      progressColor: '#c4a5ff', cursorColor: '#2dd4bf', barWidth: 2, barGap: 2, barRadius: 1 })
    wave.current = instance
    instance.on('interaction', time => callback.current(time))
    void instance.loadBlob(file).catch(() => { if (wave.current === instance) setFailed(true) })
    return () => { instance.destroy(); wave.current = undefined }
  }, [file])
  useEffect(() => { if ((wave.current?.getDuration() ?? 0) > start) wave.current?.setTime(start) }, [start])
  return <div className="wave-wrap"><div ref={element} aria-label={t('audio')} />
    {failed && <small>{t('mediaError')}</small>}
    <button className="mini" onClick={onPlay}>{t('playing')} · {duration.toFixed(1)}s</button></div>
}

export function TimelineFrames({ url, duration, video }: { url: string; duration: number; video: boolean }) {
  const [frames, setFrames] = useState<string[]>([])
  useEffect(() => {
    setFrames([])
    if (!url || !video || !duration) return
    const clip = document.createElement('video')
    const canvas = document.createElement('canvas')
    canvas.width = 96; canvas.height = 48
    const context = canvas.getContext('2d')
    if (!context) return
    const captured: string[] = []
    const count = 9
    let frame = 0
    let done = false
    const sample = () => {
      if (frame >= count) { setFrames(captured); done = true; return }
      const time = Math.min(Math.max(0, duration - .06), duration * (frame + .5) / count)
      clip.currentTime = time
    }
    clip.preload = 'auto'
    clip.muted = true
    clip.onloadeddata = sample
    clip.onseeked = () => {
      if (done || !clip.videoWidth) return
      const scale = Math.max(canvas.width / clip.videoWidth, canvas.height / clip.videoHeight)
      const w = clip.videoWidth * scale, h = clip.videoHeight * scale
      context.drawImage(clip, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h)
      captured.push(canvas.toDataURL('image/webp', .68))
      frame++
      sample()
    }
    clip.src = url
    return () => { done = true; clip.onseeked = null; clip.onloadeddata = null; clip.removeAttribute('src'); clip.load() }
  }, [url, duration, video])
  return frames.length ? <div className="frame-strip" aria-hidden="true">
    {frames.map((frame, index) => <img key={index} src={frame} alt=""/>)}
  </div> : null
}

export function Slider({ label, value, min, max, step = 1, change, unit = '' }: {
  label: string; value: number; min: number; max: number; step?: number; change(value: number): void; unit?: string
}) {
  return <label className="slider"><span>{label}<b>{Number(value.toFixed(2))}{unit}</b></span>
    <input aria-label={label} type="range" min={min} max={Math.max(min, max)} step={step} value={value}
      onChange={event => change(event.target.valueAsNumber)} /></label>
}

export function Dialog({ open, setOpen, title, children }: { open: boolean; setOpen(value: boolean): void; title: string; children: ReactNode }) {
  const { t } = useTranslation()
  return <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
    <DialogPrimitive.Portal><DialogPrimitive.Overlay className="dialog-backdrop"/>
      <DialogPrimitive.Content className="dialog">
        <DialogPrimitive.Title>{title}</DialogPrimitive.Title>
        <DialogPrimitive.Description className="sr-only">{title}</DialogPrimitive.Description>
        <DialogPrimitive.Close className="icon dialog-close" aria-label={t('close')}><X size={19}/></DialogPrimitive.Close>
        {children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  </DialogPrimitive.Root>
}
