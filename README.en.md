# Sticker Studio

[![GPL-3.0-only license](https://img.shields.io/badge/license-GPL--3.0--only-blue)](LICENSE)

Sticker Studio is a self-hosted editor for static, animated and experimental native WhatsApp sound stickers. Import a file, trim its video or audio, add text and symbols, and export the result. The library keeps projects in the current browser.

Sticker Studio is an experimental project open to community contributions. The original maintainer is stepping back from active development with this alpha. Maintenance, support and future releases are not guaranteed. [Community issues](https://github.com/yodavid1992/sticker-studio/issues)

```sh
npm ci
npm run dev
```

Open [Sticker Studio locally](http://127.0.0.1:5173). Use Node.js 22.12 or later and FFmpeg/FFprobe with WebP, Opus, H.264 and text support. FFmpeg 9.1 was used for local validation. On Windows PowerShell, use `npm.cmd`. Run `docker compose up --build` for the container setup.

WhatsApp linking and sending must be enabled explicitly. Each user links their own account. The earlier CLI trial verified the native sticker, audio and forwarding. A separately authorized phone trial is required for the web integration. Conventional `.wastickers` exports carry the visuals. Sticker Studio project archives can retain the source audio and editing settings.

[Español](README.md) · [Installation](docs/INSTALLATION.md) · [Architecture](docs/ARCHITECTURE.md) · [Release validation](docs/ALPHA-REPORT.md)

## License

Sticker Studio's original code is licensed under the GNU General Public License, version 3 only (`GPL-3.0-only`). Third-party components retain their original licenses and notices. Distribution of Docker images, binaries and other compiled artifacts is pending compliance with the obligations documented for each artifact.

[Full GPLv3 text](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md) · [License and distribution audit](docs/LICENSE-AUDIT.md)
