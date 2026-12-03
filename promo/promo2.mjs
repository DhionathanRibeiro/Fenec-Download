// npm run promo2 → monta a trilha (-14 LUFS) e grava o vídeo 2 com borrão de movimento.
import { execFileSync, spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const here = path.dirname(fileURLToPath(import.meta.url))
const out = path.join(here, 'out')
const ffmpeg = require('ffmpeg-static')
const electron = require('electron')

execFileSync(process.execPath, [path.join(here, 'music2.mts'), path.join(out, 'music2-raw.wav')], { stdio: 'inherit' })
execFileSync(ffmpeg, ['-y', '-v', 'error', '-i', path.join(out, 'music2-raw.wav'), '-af', 'loudnorm=I=-14:TP=-1.5', '-ar', '44100', path.join(out, 'music2.wav')], { stdio: 'inherit' })
const env = { ...process.env, PAGE: 'v2.html', FPS: '30', SUB: process.env.SUB || '4', NAME: 'video2.mp4', AUDIO: path.join(out, 'music2.wav'), FINAL: 'fenec-promo-2.mp4' }
spawnSync(electron, [...(process.platform === 'linux' ? ['--no-sandbox'] : []), path.join(here, 'render.cjs')], { stdio: 'inherit', env })
