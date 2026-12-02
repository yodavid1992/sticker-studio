# REST API

Call `GET /api/session` to establish the anonymous HttpOnly cookie and obtain a CSRF token. Pass `X-CSRF-Token` for mutations. UUIDs are opaque and ownership is checked independently of the UUID. Errors use `{"error":"CODE"}`. Session and media endpoints use `Cache-Control: no-store`. See the [OpenAPI contract](openapi.yaml).

| Method and path | Purpose |
| --- | --- |
| GET `/api/health`, `/api/capabilities` | Health and enabled capabilities |
| POST `/api/media/upload` | Multipart upload with one field named `file` |
| POST `/api/media/metadata` | Get metadata for a resource by `id` |
| POST `/api/media/import` | Validate a supported URL and request permitted metadata |
| POST `/api/media/extract-audio` | Transcode an owned audio-bearing resource by `id`, `start` and `duration` |
| GET, DELETE `/api/media/{id}` | Read or remove an owned source |
| POST `/api/stickers/preview`, `/api/stickers/create` | Queue a render of `visualId`, optional `audioId`, and `editor` |
| GET `/api/jobs/{id}` | Job state, error, elapsed time and completed result |
| POST `/api/jobs/{id}/cancel` | Cancel an owned queued or running render |
| GET `/api/stickers/{id}/status`, `/api/stickers/{id}/download` | Result metadata and output. Download takes `format` and optional `inline=1` |
| DELETE `/api/stickers/{id}` | Remove generated media |
| POST `/api/packs/create` | Ordered sticker `ids`, `title`, `author`, optional `coverId` |
| GET `/api/packs/{id}/download` | Conventional visual pack |
| POST `/api/whatsapp/sessions` | Acknowledged linking request with `phoneNumber` and `acknowledged: true` |
| POST `/api/whatsapp/sessions/{sessionId}/pairing-code` | Request the actual pairing code |
| GET, DELETE `/api/whatsapp/sessions/{sessionId}` | Status and disconnect |
| GET `/api/whatsapp/sessions/{sessionId}/events` | SSE status with delivery changes |
| POST `/api/whatsapp/sessions/{sessionId}/send` | Owned `stickerId`, recipient, UUID `idempotencyKey` and `confirmed: true` |
| GET `/api/whatsapp/sessions/{sessionId}/messages/{messageId}` | Redacted delivery state |
