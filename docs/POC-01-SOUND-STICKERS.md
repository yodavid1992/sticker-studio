# PoC 01 · Native sound stickers

The original dedicated-account test verified a single native WhatsApp sticker with animation and audio, favorites and forwarding that preserved the sound. The CLI remains available through `npm run studio`. The proven profile was a 512 × 512 animated WebP and an independently encrypted 48 kHz mono Ogg Opus resource. The envelope uses the fields 134 → 1 → 26 → 26. Historical timing and diagnostics are preserved in the [project README](../README.md).

This prior result applies to the CLI and accounts tested at that time. It does not constitute a live test of the browser-based temporary session or an import contract for packs.
