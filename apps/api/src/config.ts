import { z } from 'zod'

const int = (fallback: number, min: number, max: number) => z.coerce.number().int().min(min).max(max).default(fallback)
const bool = z.enum(['true', 'false']).default('false').transform(value => value === 'true')
const environment = z.object({
  PORT: int(3000, 1, 65535), HOST: z.string().default('127.0.0.1'),
  PUBLIC_ORIGIN: z.preprocess(value => value === '' ? undefined : value, z.url().optional()),
  TRUST_PROXY: bool, MEDIA_MAX_UPLOAD_BYTES: int(104857600, 1024, 104857600),
  MEDIA_MAX_SOURCE_DURATION_SECONDS: int(300, 10, 300), FFMPEG_CONCURRENCY: int(2, 1, 4),
  TEMP_FILE_TTL_SECONDS: int(1800, 60, 86400), JOB_QUEUE_MAX_SIZE: int(20, 1, 50),
  RATE_LIMIT_WINDOW_SECONDS: int(600, 10, 3600), RATE_LIMIT_MAX_CREATIONS: int(5, 1, 100),
  YOUTUBE_PROVIDER_ENABLED: bool, TIKTOK_PROVIDER_ENABLED: bool, YTDLP_ENABLED: bool,
  YTDLP_PATH: z.string().min(1).default('yt-dlp'), YTDLP_TIMEOUT_SECONDS: int(120, 5, 180),
  WHATSAPP_ENABLED: bool, WHATSAPP_SEND_ENABLED: bool, WHATSAPP_SESSION_MODE: z.literal('ephemeral').default('ephemeral'),
  WHATSAPP_TRUSTED_INSTANCE: bool, WHATSAPP_MAX_ACTIVE_SESSIONS: int(10, 1, 10),
  WHATSAPP_PAIRING_TIMEOUT_SECONDS: int(300, 15, 300), WHATSAPP_IDLE_TIMEOUT_SECONDS: int(1800, 30, 1800),
  WHATSAPP_SESSION_TTL_SECONDS: int(7200, 60, 7200), WHATSAPP_MAX_SENDS_PER_MINUTE: int(3, 1, 3),
  WHATSAPP_MAX_PAIRING_ATTEMPTS: int(3, 1, 3),
  LOG_LEVEL: z.enum(['silent', 'error', 'warn', 'info', 'debug']).default('info'),
})

export function readConfig(input: NodeJS.ProcessEnv = process.env) {
  const env = environment.parse(input)
  const origin = env.PUBLIC_ORIGIN ? new URL(env.PUBLIC_ORIGIN) : undefined
  if (origin && (origin.protocol !== 'https:' || origin.href !== origin.origin + '/')) throw new Error('PUBLIC_ORIGIN must be an HTTPS origin')
  if (env.WHATSAPP_ENABLED && ((!origin && !env.WHATSAPP_TRUSTED_INSTANCE && !['127.0.0.1', '::1', 'localhost'].includes(env.HOST)) ||
    (origin && (!env.WHATSAPP_TRUSTED_INSTANCE || !env.TRUST_PROXY)))) throw new Error('WhatsApp requires loopback or an explicitly trusted HTTPS instance')
  if (env.WHATSAPP_SEND_ENABLED && !env.WHATSAPP_ENABLED) throw new Error('Enable WhatsApp before enabling sending')
  return { ...env, origin }
}
export type Config = ReturnType<typeof readConfig>
