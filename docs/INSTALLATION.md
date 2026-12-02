# Installation

Install Node.js 22.12 or later and FFmpeg/FFprobe 9.x. Node 24 is recommended for development. Use an FFmpeg build with `libwebp`, `libwebp_anim`, `libopus`, `libx264`, `libmp3lame`, `drawtext` and the `webp_anim` demuxer. On Windows add the two executables to PATH or configure both paths in `.env`. On macOS or Linux use your package manager if it ships that build, or use the supplied Docker build. Set `STICKER_FONT_PATH` to a suitable TTF if the installed fonts are unavailable.

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm.cmd ci
npm.cmd run dev
```

Open [the editor](http://127.0.0.1:5173). Bash users can use `cp .env.example .env` and `npm`. Build a production bundle with `npm run build` and serve it using `npm start`. Production defaults to [port 3000](http://127.0.0.1:3000).

```sh
npm run lint
npm run check
npm test
npm run test:api
npx playwright install chromium firefox webkit
npm run test:e2e
docker compose up --build
```

The Playwright tests use only synthetic sources. For a running instance, set `STICKER_E2E_URL` to its loopback URL. On Linux use `playwright install --with-deps` if the system browser libraries are missing. FFmpeg and FFprobe are used by the API integration tests and the Playwright media flows.
