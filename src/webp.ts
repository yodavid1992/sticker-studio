const SIZE = 512

export function riffChunk(id: string, payload: Buffer) {
  const output = Buffer.alloc(8 + payload.length + (payload.length % 2))
  output.write(id, 0, 'ascii')
  output.writeUInt32LE(payload.length, 4)
  payload.copy(output, 8)
  return output
}

export function webpChunks(input: Buffer) {
  if (input.length < 12 || input.toString('ascii', 0, 4) !== 'RIFF' ||
      input.toString('ascii', 8, 12) !== 'WEBP' || input.readUInt32LE(4) !== input.length - 8) {
    throw new Error('FFmpeg no generó un contenedor RIFF/WebP válido.')
  }
  const parts: { id: string; payload: Buffer; raw: Buffer }[] = []
  for (let offset = 12; offset < input.length;) {
    if (offset + 8 > input.length) throw new Error('Cabecera RIFF truncada.')
    const size = input.readUInt32LE(offset + 4)
    const end = offset + 8 + size + (size % 2)
    if (end > input.length) throw new Error('Bloque RIFF truncado.')
    if (size % 2 && input[end - 1] !== 0) throw new Error('Relleno RIFF inválido.')
    parts.push({ id: input.toString('ascii', offset, offset + 4),
      payload: input.subarray(offset + 8, offset + 8 + size), raw: input.subarray(offset, end) })
    offset = end
  }
  return parts
}

export type StickerMetadata = { id: string; title: string; author: string }

export function stickerWebp(input: Buffer, durationMs: number, pack?: StickerMetadata, animated = true) {
  const parts = webpChunks(input)

  const frames = parts.filter(({ id }) => id === 'ANMF')
  const originalHeader = parts.find(({ id }) => id === 'VP8X')?.payload
  if (originalHeader && (originalHeader.length !== 10 || originalHeader.readUIntLE(4, 3) + 1 !== SIZE ||
      originalHeader.readUIntLE(7, 3) + 1 !== SIZE)) throw new Error('Lienzo WebP distinto de 512 × 512.')
  const extendedHeader = originalHeader ? Buffer.from(originalHeader) : Buffer.alloc(10)
  extendedHeader[0] |= animated ? 0x02 | 0x08 : 0x08
  extendedHeader.writeUIntLE(SIZE - 1, 4, 3)
  extendedHeader.writeUIntLE(SIZE - 1, 7, 3)
  const outputChunks: Buffer[] = [riffChunk('VP8X', extendedHeader)]
  if (frames.length) {
    if (!parts.some(({ id }) => id === 'ANIM')) throw new Error('WebP animado sin bloque ANIM.')
    outputChunks.push(...parts.filter(({ id }) => id !== 'EXIF' && id !== 'VP8X' && id !== 'XMP ').map(({ raw }) => raw))
  } else {
    // libwebp can collapse identical frames to a still. Wrap the encoded frame in ANMF.
    const image = parts.find(({ id }) => id === 'VP8 ' || id === 'VP8L')
    if (!image) throw new Error('WebP sin datos de imagen.')
    const alpha = parts.find(({ id }) => id === 'ALPH')
    if (alpha || (image.id === 'VP8L' && (image.payload[4] & 0x10))) extendedHeader[0] |= 0x10
    outputChunks[0] = riffChunk('VP8X', extendedHeader)
    const frame = Buffer.alloc(16)
    frame.writeUIntLE(SIZE - 1, 6, 3)
    frame.writeUIntLE(SIZE - 1, 9, 3)
    frame.writeUIntLE(durationMs, 12, 3)
    frame[15] = 0x02
    const still = alpha ? [alpha.raw, image.raw] : [image.raw]
    if (animated) outputChunks.push(riffChunk('ANIM', Buffer.alloc(6)), riffChunk('ANMF', Buffer.concat([frame, ...still])))
    else outputChunks.push(...still)
  }

  const metadata = Buffer.from(JSON.stringify({
    'sticker-pack-id': pack?.id ?? 'sticker-studio',
    'sticker-pack-name': pack?.title ?? 'Sticker Studio',
    'sticker-pack-publisher': pack?.author ?? 'Sticker Studio',
    emojis: ['🎵'],
  }))
  const tiff = Buffer.alloc(26)
  tiff.write('II')
  tiff.writeUInt16LE(42, 2)
  tiff.writeUInt32LE(8, 4)
  tiff.writeUInt16LE(1, 8)
  tiff.writeUInt16LE(0x5741, 10)
  tiff.writeUInt16LE(7, 12)
  tiff.writeUInt32LE(metadata.length, 14)
  tiff.writeUInt32LE(tiff.length, 18)
  outputChunks.push(riffChunk('EXIF', Buffer.concat([tiff, metadata])))
  outputChunks.push(...parts.filter(({ id }) => id === 'XMP ').map(({ raw }) => raw))
  const riff = Buffer.from('RIFF\0\0\0\0WEBP', 'ascii')
  const output = Buffer.concat([riff, ...outputChunks])
  output.writeUInt32LE(output.length - 8, 4)
  return output
}
