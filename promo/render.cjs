// Grava os vídeos de apresentação quadro a quadro.
//   npm run promo            → vídeo 1 (promo/out/fenec-promo.mp4)
//   npm run promo2           → vídeo 2 (promo/out/fenec-promo-2.mp4), com borrão de movimento
// Variáveis:
//   PAGE      página em promo/dist (padrão index.html)
//   FPS       quadros por segundo (padrão 60)
//   SUB       subquadros por quadro para o borrão de movimento (padrão 1 = sem borrão)
//   SHUTTER   fração do quadro em que o "obturador" fica aberto (padrão 0,55)
//   FROM/TO   trecho em segundos;  SHOTS="1.5,12" só tira fotos desses instantes
//   AUDIO     trilha para juntar ao vídeo;  FINAL nome do arquivo final
// Roda o Electron com SwiftShader, então o vidro (WebGL2) é desenhado mesmo sem placa de vídeo.
const { app, BrowserWindow, nativeImage } = require('electron')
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
const SUB = Math.max(1, Number(process.env.SUB || 1))
const SHUTTER = Number(process.env.SHUTTER || 0.55)
const PAGE = process.env.PAGE || 'index.html'
const OUT = path.join(__dirname, 'out')
const FFMPEG = process.env.FFMPEG || require('ffmpeg-static')
const WIDTH = 1080
const HEIGHT = 1920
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
  await win.loadFile(path.join(__dirname, 'dist', PAGE), { search: 'render' })
  const js = (code) => wc.executeJavaScript(code)
  while (!(await js('!!window.__ready && document.fonts.status === "loaded"'))) await new Promise((r) => setTimeout(r, 100))

  const duration = await js('window.__duration')
  const from = Number(process.env.FROM || 0)
  const to = Number(process.env.TO || duration)
  const shots = process.env.SHOTS ? process.env.SHOTS.split(',').map(Number) : null
  const total = Math.round(to * FPS)
  const first = Math.round(from * FPS)
  const videoFile = path.join(OUT, process.env.NAME || 'video.mp4')

  let ff = null
  if (!shots) {
    ff = spawn(FFMPEG, ['-y', '-f', 'rawvideo', '-pix_fmt', 'bgra', '-s', `${WIDTH}x${HEIGHT}`, '-r', String(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', videoFile], {
      stdio: ['pipe', 'ignore', 'inherit'],
    })
    log('gravando', videoFile, `${from}s → ${to}s a ${FPS} fps`, SUB > 1 ? `com borrão (${SUB} subquadros, obturador ${SHUTTER})` : '')
  }

  let vt = 0 // relógio da página, em ms
  const advanceTo = async (ms) => {
    const dt = ms - vt
    if (dt > 0) await js(`window.__advance(${dt})`)
    vt = Math.max(vt, ms)
    // Toques pedidos pela cena: viram eventos de mouse reais.
    for (const i of await js('window.__takeInputs()')) {
      const type = { down: 'mouseDown', up: 'mouseUp', move: 'mouseMove' }[i.type]
      wc.sendInputEvent({ type: 'mouseMove', x: i.x, y: i.y })
      if (type !== 'mouseMove') wc.sendInputEvent({ type, x: i.x, y: i.y, button: 'left', clickCount: 1 })
    }
    // Espera a pintura: o vidro fotografa a página de forma assíncrona, e camadas que giram
    // ou se movem muito levam mais quadros para serem desenhadas (senão saem em branco ou preto).
    await js(`window.__frame(${process.env.PAINT_FRAMES || 4})`)
  }
  const capture = async () => {
    let img = await wc.capturePage()
    const s = img.getSize()
    if (s.width !== WIDTH || s.height !== HEIGHT) img = img.resize({ width: WIDTH, height: HEIGHT })
    return img.toBitmap()
  }

  const t0 = Date.now()
  const frameMs = 1000 / FPS
  const sum = SUB > 1 ? new Uint16Array(WIDTH * HEIGHT * 4) : null
  // A página pode pedir mais subquadros nos momentos rápidos (window.__subframes).
  const adaptive = SUB > 1 && (await js('typeof window.__subframes === "function"'))
  let shotIdx = 0
  for (let f = 0; f < total; f++) {
    const at = (f + 1) * frameMs
    const time = at / 1000
    const wanted = f >= first && (!shots || (shotIdx < shots.length && time >= shots[shotIdx]))
    if (!wanted) {
      await advanceTo(at)
      continue
    }
    let frame
    const subs = adaptive ? Math.max(2, Math.min(16, await js(`window.__subframes(${time})`))) : SUB
    if (SUB === 1) {
      await advanceTo(at)
      frame = await capture()
    } else {
      // Borrão de movimento: média de subquadros espalhados pelo tempo do obturador.
      sum.fill(0)
      for (let i = 0; i < subs; i++) {
        await advanceTo(at - SHUTTER * frameMs * ((subs - 1 - i) / (subs - 1)))
        const b = await capture()
        for (let k = 0; k < b.length; k++) sum[k] += b[k]
      }
      frame = Buffer.alloc(sum.length)
      for (let k = 0; k < sum.length; k++) frame[k] = (sum[k] + (subs >> 1)) / subs
    }
    if (shots) {
      if (process.env.EVAL) log('eval', await js(process.env.EVAL))
      fs.writeFileSync(path.join(OUT, `shot-${shots[shotIdx].toFixed(2)}.png`), nativeImage.createFromBitmap(frame, { width: WIDTH, height: HEIGHT }).toPNG())
      log('foto', shots[shotIdx])
      if (++shotIdx >= shots.length) break
      continue
    }
    if (!ff.stdin.write(frame)) await new Promise((r) => ff.stdin.once('drain', r))
    if (f % FPS === 0) log(`${time.toFixed(1)}s`, `${((Date.now() - t0) / 1000).toFixed(0)}s gastos`)
  }
  if (ff) {
    ff.stdin.end()
    await new Promise((r) => ff.on('close', r))
    // Junta a trilha ao vídeo.
    const wav = process.env.AUDIO || path.join(OUT, 'music.wav')
    if (fs.existsSync(wav) && (process.env.AUDIO || !process.env.NAME)) {
      const final = path.join(OUT, process.env.FINAL || 'fenec-promo.mp4')
      const mux = spawn(FFMPEG, ['-y', '-i', videoFile, '-ss', String(from), '-i', wav, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-shortest', '-movflags', '+faststart', final], { stdio: 'inherit' })
      await new Promise((r) => mux.on('close', r))
      log('vídeo final:', final)
    }
  }
  log('pronto em', ((Date.now() - t0) / 1000).toFixed(0), 's')
  app.exit(0)
})
