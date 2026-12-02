import { z } from 'zod'

export const assetId = z.uuid()
const color = z.string().regex(/^#[0-9a-f]{6}$/i)
const seconds = z.number().min(0).max(300)
export const editor = z.object({
  kind: z.enum(['static', 'animated', 'sound']).default('sound'),
  start: seconds.default(0),
  duration: z.number().min(1).max(10).default(5),
  audioStart: seconds.default(0),
  speed: z.number().min(.5).max(2).default(1),
  audioSpeed: z.number().min(.5).max(2).default(1),
  fps: z.number().int().min(6).max(24).default(15),
  fit: z.enum(['contain', 'cover']).default('contain'),
  zoom: z.number().min(1).max(2).default(1),
  rotation: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]).default(0),
  x: z.number().int().min(-220).max(220).default(0),
  y: z.number().int().min(-220).max(220).default(0),
  background: z.union([z.literal('transparent'), color]).default('transparent'),
  text: z.string().max(140).default(''),
  textColor: color.default('#ffffff'),
  textSize: z.number().int().min(16).max(82).default(42),
  textPosition: z.enum(['top', 'center', 'bottom']).default('bottom'),
  textAlign: z.enum(['left', 'center', 'right']).default('center'),
  outline: z.boolean().default(true),
  emoji: z.enum(['', '♥', '★', '☀', '☺', '♫', '⚡']).default(''),
  effect: z.enum(['none', 'mono', 'vivid']).default('none'),
  volume: z.number().min(0).max(2).default(1),
  fadeIn: z.number().min(0).max(5).default(0),
  fadeOut: z.number().min(0).max(5).default(0),
  mute: z.boolean().default(false),
  normalize: z.boolean().default(false),
})
export type Editor = z.infer<typeof editor>
export const defaultEditor = editor.parse({})
export const creation = z.object({ visualId: assetId, audioId: assetId.optional(), editor })
export type Creation = z.infer<typeof creation>
export const formats = ['webp', 'png', 'gif', 'mp4', 'mp3', 'ogg', 'stickerstudio'] as const
export type Format = typeof formats[number]
export type Media = {
  id: string
  kind: 'image' | 'animation' | 'video' | 'audio'
  mime: string
  duration: number | null
  width: number | null
  height: number | null
  hasAudio: boolean
  bytes: number
}
export type Result = { id: string; formats: Format[]; kind: Editor['kind']; seconds: number; bytes: number }
export type JobStatus = 'QUEUED' | 'PROCESSING' | 'OPTIMIZING' | 'READY' | 'CANCELLED' | 'FAILED'
export type JobView = { id: string; status: JobStatus; result?: Result; error?: string; elapsedMs?: number }
export type WhatsAppStatus = 'CREATED' | 'GENERATING_PAIRING_CODE' | 'WAITING_FOR_PAIRING' | 'CONNECTING' | 'CONNECTED' |
  'RECONNECTING' | 'PAIRING_EXPIRED' | 'DISCONNECTING' | 'DISCONNECTED' | 'EXPIRED' | 'FAILED'
export type WhatsAppView = { sessionId: string; status: WhatsAppStatus; connected: boolean; maskedPhoneNumber: string; manualRevoke?: boolean; error?: string }
export type Delivery = { messageId: string; status: 'UPLOADING_MEDIA' | 'SENDING' | 'SERVER_ACKNOWLEDGED' | 'DELIVERED' | 'DELIVERY_UNKNOWN' | 'FAILED'; serverAcknowledged: boolean }
