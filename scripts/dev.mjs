// Modo desenvolvimento: sobe o Vite com recarga instantânea e abre o Electron apontando para ele.
import { createServer } from 'vite'
import { spawn } from 'node:child_process'
import electron from 'electron'

const server = await createServer({ configFile: 'renderer/vite.config.mts' })
await server.listen()
const url = server.resolvedUrls.local[0]
const app = spawn(electron, ['.', '--dev'], { stdio: 'inherit', env: { ...process.env, VITE_DEV_SERVER_URL: url } })
app.on('close', () => server.close().then(() => process.exit(0)))
