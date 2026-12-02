import { createApp } from './app.ts'
import { readConfig } from './config.ts'

const config = readConfig()
const runtime = await createApp(config)
const server = runtime.app.listen(config.PORT, config.HOST, () => {
  console.log(`Sticker Studio · http://${config.HOST}:${config.PORT}`)
})
server.requestTimeout = 130_000
server.headersTimeout = 15_000
let closing = false
function shutdown() {
  if (closing) return
  closing = true
  server.closeAllConnections()
  server.close()
  void runtime.close().catch(() => { process.exitCode = 1 })
}
process.once('SIGINT', shutdown)
process.once('SIGTERM', shutdown)
