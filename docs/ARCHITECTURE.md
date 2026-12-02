# Architecture

The npm workspace keeps the browser in `apps/web`, Express in `apps/api`, and shared contracts, rendering, remote metadata and transport in `packages`. The existing CLI and PoCs continue under `src` and `test`. The web renderer reuses RIFF/EXIF handling and the validated WhatsApp adapter. Conventional pack export reuses the PoC 02 ZIP writer.

1. The browser uploads a source to an owner-scoped temporary directory.
2. The bounded in-memory queue snapshots validated editor settings and pins its inputs.
3. FFmpeg renders video and audio to separate files. The browser previews the generated WebP and can download visual or audiovisual formats.
4. IndexedDB stores explicitly saved projects. The server never stores those projects permanently.
5. The optional WhatsApp module maintains a separate linked-device socket and volatile credentials for each browser owner. Sending reads only a generated sticker owned by the same browser.

The production API serves the Vite SPA and API from one origin. Vite proxies API requests in development. Pending jobs and WhatsApp sessions disappear when the process restarts.
