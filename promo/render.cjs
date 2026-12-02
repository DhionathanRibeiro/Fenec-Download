// Grava o vídeo de apresentação quadro a quadro.
//   npm run promo            → promo/out/fenec-promo.mp4 (1080×1920, 60 fps, com trilha)
// Variáveis: FPS (padrão 60), FROM/TO (trecho em segundos), SHOTS="1.5,12" (só tira fotos desses instantes).
// Roda o Electron com SwiftShader, então o vidro (WebGL2) é desenhado mesmo sem placa de vídeo.
const { app, BrowserWindow } = require('electron')
const { spawn } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

app.commandLine.appendSwitch('use-gl', 'angle')
app.commandLine.appendSwitch('use-angle', 'swiftshader')
app.commandLine.appendSwitch('enable-unsafe-swiftshader')
app.commandLine.appendSwitch('ignore-gpu-blocklist')
app.commandLine.appendSwitch('force-device-scale-factor', '2')
app.commandLine.appendSwitch('disable-renderer-backgrounding')

const FPS = Number(process.env.FPS || 60)
const OUT = path.join(__dirname, 'out')
const FFMPEG = process.env.FFMPEG || require('ffmpeg-static')
const log = (...a) => console.log('[promo]', ...a)

app.whenReady().then(async () => {
  fs.mkdirSync(OUT, { recursive: true })
  const win = new BrowserWindow({
    width: 540,
    height: 960,
    useContentSize: true,
    show: true,
    frame: false,
    resizable: false,
    backgroundColor: '#0b0b0d',
    webPreferences: { backgroundThrottling: false },
  })
  const wc = win.webContents
  wc.on('console-message', (e) => e.level === 'error' && log('console:', String(e.message).slice(0, 300)))
  await win.loadFile(path.join(__dirname, 'dist/index.html'), { search: 'render' })
  const js = (code) => wc.executeJavaScript(code)
  while (!(await js('!!window.__ready && document.fonts.status === "loaded"'))) await new Promise((r) => setTimeout(r, 100))

  const duration = await js('window.__duration')
  const from = Number(process.env.FROM || 0)
  const to = Number(process.env.TO || duration)
  const shots = process.env.SHOTS ? process.env.SHOTS.split(',').map(Number) : null
  const total = Math.round(to * FPS)
  const first = Math.round(from * FPS)

  let ff = null
  if (!shots) {
    const file = path.join(OUT, process.env.NAME || 'video.mp4')
    ff = spawn(FFMPEG, ['-y', '-f', 'rawvideo', '-pix_fmt', 'bgra', '-s', '1080x1920', '-r', String(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', file], {
      stdio: ['pipe', 'ignore', 'inherit'],
    })
    log('gravando', file, `${from}s → ${to}s a ${FPS} fps`)
  }

  const t0 = Date.now()
  let shotIdx = 0
  for (let f = 0; f < total; f++) {
    await js(`window.__advance(${1000 / FPS})`)
    // Toques pedidos pela cena neste quadro: viram eventos de mouse reais.
    for (const i of await js('window.__takeInputs()')) {
      const type = { down: 'mouseDown', up: 'mouseUp', move: 'mouseMove' }[i.type]
      wc.sendInputEvent({ type: 'mouseMove', x: i.x, y: i.y })
      if (type !== 'mouseMove') wc.sendInputEvent({ type, x: i.x, y: i.y, button: 'left', clickCount: 1 })
    }
    // Espera a pintura de todo quadro: o vidro fotografa a página de forma assíncrona.
    await js('window.__frame()')
    if (f < first) continue
    const time = (f + 1) / FPS
    if (shots) {
      if (shotIdx < shots.length && time >= shots[shotIdx]) {
        const img = await wc.capturePage()
        fs.writeFileSync(path.join(OUT, `shot-${shots[shotIdx].toFixed(2)}.png`), img.toPNG())
        log('foto', shots[shotIdx])
        shotIdx++
        if (shotIdx >= shots.length) break
      }
      continue
    }
    let img = await wc.capturePage()
    const s = img.getSize()
    if (s.width !== 1080 || s.height !== 1920) img = img.resize({ width: 1080, height: 1920 })
    if (!ff.stdin.write(img.toBitmap())) await new Promise((r) => ff.stdin.once('drain', r))
    if (f % FPS === 0) log(`${time.toFixed(1)}s`, `${((Date.now() - t0) / 1000).toFixed(0)}s gastos`)
  }
  if (ff) {
    ff.stdin.end()
    await new Promise((r) => ff.on('close', r))
    // Junta a trilha (music.mjs) ao vídeo.
    const wav = path.join(OUT, 'music.wav')
    if (fs.existsSync(wav) && !process.env.NAME) {
      const final = path.join(OUT, 'fenec-promo.mp4')
      const mux = spawn(FFMPEG, ['-y', '-i', path.join(OUT, 'video.mp4'), '-ss', String(from), '-i', wav, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-shortest', '-movflags', '+faststart', final], { stdio: 'inherit' })
      await new Promise((r) => mux.on('close', r))
      log('vídeo final:', final)
    }
  }
  log('pronto em', ((Date.now() - t0) / 1000).toFixed(0), 's')
  app.exit(0)
})
