import { spawn } from 'node:child_process'
const children = [
  spawn(process.execPath, ['--experimental-strip-types', '--watch', 'apps/api/src/server.ts'], { stdio: 'inherit' }),
  spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'apps/web', '--host', '127.0.0.1', '--port', '5173', '--strictPort'], { stdio: 'inherit' }),
]
let closing = false
function close(code) {
  if (closing) return
  closing = true
  process.exitCode = code
  for (const child of children) if (child.exitCode === null) child.kill()
}
process.on('SIGINT', () => close(0))
process.on('SIGTERM', () => close(0))
for (const child of children) child.on('exit', code => close(code ?? 1)).on('error', () => close(1))
