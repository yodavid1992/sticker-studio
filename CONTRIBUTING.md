# Contributing

Use Node.js 24 and FFmpeg 9.1. Start the local editor with `npm run dev`. Run `npm run lint`, `npm run check`, `npm test`, and `npm run test:api` before opening a review. Playwright instructions are in [Installation](docs/INSTALLATION.md).

Keep the CLI and existing PoCs working when changing shared code. Use synthetic media in tests. A live WhatsApp test needs separate approval for account linking and sending. Describe behavior and test evidence without publishing private input, logs, linked-device state, or screen captures from real chats.
