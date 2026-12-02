import { create } from 'zustand'
import { defaultEditor } from '../../../packages/shared/index.ts'
import type { Editor, Media, Result } from '../../../packages/shared/index.ts'
import { api } from './api.ts'

type Input = { file: File; media: Media }
type Studio = {
  visual?: Input
  audio?: Input
  editor: Editor
  past: Editor[]
  future: Editor[]
  library: Result[]
  restore(visual: File, audio: File | undefined, options: Editor): Promise<void>
  put(file: File, kind?: 'visual' | 'audio'): Promise<void>
  edit(value: Partial<Editor>): void
  undo(): void
  redo(): void
  reset(): void
  removeAudio(): void
  remember(result: Result): void
}

async function upload(file: File) {
  const data = new FormData()
  data.set('file', file)
  return { file, media: await api<Media>('/media/upload', 'POST', data) }
}

export const useStudio = create<Studio>((set) => ({
  editor: defaultEditor, past: [], future: [], library: [],
  async put(file, kind) {
    const input = await upload(file)
    if (kind === 'audio' && !input.media.hasAudio) throw new Error('AUDIO_REQUIRED')
    if (kind === 'visual' && input.media.kind === 'audio') throw new Error('VISUAL_REQUIRED')
    set(state => {
      if (kind === 'audio' || input.media.kind === 'audio') return {
        audio: input, editor: { ...state.editor, audioStart: 0, mute: false, kind: 'sound' }, past: [], future: [],
      }
      const clipKind: Editor['kind'] = input.media.hasAudio || state.audio ? 'sound' : input.media.kind === 'image' ? 'static' : 'animated'
      return { visual: input, editor: { ...defaultEditor, kind: clipKind,
        duration: Math.min(5, Math.max(1, input.media.duration ?? 5)) }, past: [], future: [] }
    })
  },
  async restore(visualFile, audioFile, editor) {
    const [visual, audio] = await Promise.all([upload(visualFile), audioFile ? upload(audioFile) : undefined])
    if (visual.media.kind === 'audio' || (audio && !audio.media.hasAudio)) throw new Error('INVALID_MEDIA')
    set({ visual, audio, editor, past: [], future: [] })
  },
  edit(value) { set(state => ({ editor: { ...state.editor, ...value }, past: [...state.past.slice(-49), state.editor], future: [] })) },
  undo() { set(state => state.past.length ? { editor: state.past.at(-1)!, past: state.past.slice(0, -1), future: [state.editor, ...state.future] } : state) },
  redo() { set(state => state.future.length ? { editor: state.future[0], future: state.future.slice(1), past: [...state.past, state.editor] } : state) },
  reset() { set(state => ({ editor: { ...defaultEditor, kind: state.editor.kind }, past: [...state.past.slice(-49), state.editor], future: [] })) },
  removeAudio() { set(state => ({ audio: undefined, editor: { ...state.editor, audioStart: 0, kind: state.visual?.media.hasAudio ? state.editor.kind : 'animated' } })) },
  remember(result) { set(state => ({ library: [result, ...state.library].slice(0, 30) })) },
}))
