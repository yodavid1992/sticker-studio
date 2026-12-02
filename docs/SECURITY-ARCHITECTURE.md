# Security architecture

- Anonymous ownership uses signed cookies and an independent CSRF token. Mutations check the origin. Resource access is scoped to the owner. HTTPS settings are required for non-loopback access through the documented proxy.
- Pairing and sending default to off. Session limits, recipient validation, idempotency and isolated volatile authentication reduce exposure. The web API does not expose chat reading or arbitrary message sending.
- Media processing uses random paths, signature and codec checks, timeouts, bounded work and restricted FFmpeg protocols. The Docker profile adds process and resource limits. Keep the host FFmpeg build patched.
- ZIP readers limit the entry allowlist, expanded size and archive size and check CRC. Project imports verify media hashes before opening them.
- Remote metadata calls accept explicit provider URLs, reject private DNS answers and pin the selected public address. Provider downloads are unavailable in this build.

The controls were tested in the local build. A public multi-user WhatsApp deployment needs a separate security and privacy review.
