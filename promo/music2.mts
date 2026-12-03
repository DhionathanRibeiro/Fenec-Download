// Trilha do vídeo 2, sintetizada (sem custo e sem direitos de terceiros), alinhada ao roteiro:
// calma → acúmulo → caos → silêncio → impacto → respiro, um som para cada ação e o fim na batida.
//   node promo/music2.mts promo/out/music2.wav
import fs from 'node:fs'

import { DURATION2, SFX, T } from './src/timeline2.ts'

const SR = 44100
const N = Math.round(SR * DURATION2)
const L = new Float32Array(N)
const R = new Float32Array(N)

let seed = 3
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1
const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12)
const add = (i: number, l: number, r = l) => {
  if (i >= 0 && i < N) {
    L[i] += l
    R[i] += r
  }
}
const at = (s: number) => Math.floor(s * SR)
const env = (t: number, a: number, d: number) => (t < 0 ? 0 : t < a ? t / a : Math.exp(-(t - a) / d))

// Volume de cada seção ao longo do tempo (0 no silêncio).
function section(t: number) {
  if (t >= T.silence && t < T.wind) return 0
  return 1
}

// ---------- harmonia ----------
const BPM = 120
const BEAT = 60 / BPM
// Ré menor, Si bemol, Fá, Dó — e no logo, Fá maior com sétima, quente.
const PROG = [
  [50, 57, 60, 62, 65, 69],
  [46, 53, 58, 62, 65, 69],
  [41, 53, 57, 60, 65, 72],
  [48, 55, 60, 64, 67, 72],
]
const LOGO_PROG = [
  [41, 53, 57, 60, 64, 69],
  [46, 53, 58, 62, 65, 69],
]
const chordAt = (t: number) => (t >= T.logo ? LOGO_PROG[Math.floor((t - T.logo) / 2) % 2] : PROG[Math.floor(t / 2) % 4])

// Pad: ondas suaves, abre devagar, some no silêncio e termina junto da última batida.
for (let i = 0; i < N; i++) {
  const t = i / SR
  if (t > T.end + 0.35) break
  const fadeIn = Math.min(1, t / 2.2)
  const tail = t > T.end ? Math.exp(-(t - T.end) * 9) : 1
  const sec = section(t)
  const lvl = t < T.chip ? 0.5 : t < T.bento ? 0.7 : t < T.chaos ? 0.55 : t < T.silence ? 0.45 : t < T.logo ? 0.5 : 0.85
  const c = chordAt(t)
  let l = 0
  let r = 0
  for (const m of c) {
    const f = hz(m)
    l += Math.sin(2 * Math.PI * f * 0.997 * t) + 0.2 * Math.sin(2 * Math.PI * f * 2 * t)
    r += Math.sin(2 * Math.PI * f * 1.003 * t) + 0.2 * Math.sin(2 * Math.PI * f * 2.001 * t)
  }
  const g = 0.022 * fadeIn * tail * sec * lvl * (0.85 + 0.15 * Math.sin(t * 1.3))
  L[i] += l * g
  R[i] += r * g
}

// Caixinha de música no começo (calma), notas esparsas.
;[0.6, 1.4, 2.1, 2.7].forEach((s, k) => {
  const m = [74, 77, 81, 79][k]
  for (let j = 0; j < SR * 1.2; j++) {
    const t = j / SR
    add(at(s) + j, (Math.sin(2 * Math.PI * hz(m) * t) + 0.3 * Math.sin(2 * Math.PI * hz(m) * 4 * t)) * env(t, 0.003, 0.35) * 0.05)
  }
})

// Batida: começa no mosaico, acelera no caos, para no silêncio, volta leve no logo.
function kick(s: number, g: number) {
  for (let j = 0; j < SR * 0.4; j++) {
    const t = j / SR
    const f = 46 + 110 * Math.exp(-t * 32)
    add(at(s) + j, Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 8) * g)
  }
}
function hat(s: number, g: number) {
  let prev = 0
  for (let j = 0; j < SR * 0.05; j++) {
    const n = rnd()
    const hp = n - prev
    prev = n
    const v = hp * Math.exp(-(j / SR) * 80) * g
    add(at(s) + j, v * 0.8, v)
  }
}
function bass(s: number, m: number, len: number, g: number) {
  for (let j = 0; j < SR * len; j++) {
    const t = j / SR
    add(at(s) + j, (Math.sin(2 * Math.PI * hz(m) * t) + 0.25 * Math.sin(2 * Math.PI * hz(m) * 2 * t)) * env(t, 0.01, len * 0.5) * g)
  }
}
for (let b = 0; b * BEAT < DURATION2; b++) {
  const s = b * BEAT
  if (s >= T.bento && s < T.silence) {
    const chaos = s >= T.chaos
    kick(s, chaos ? 0.32 : 0.26)
    hat(s + BEAT / 2, 0.05)
    if (chaos) {
      hat(s + BEAT / 4, 0.035)
      hat(s + (3 * BEAT) / 4, 0.035)
    }
    bass(s, chordAt(s)[0] - 12, BEAT * 0.9, 0.13)
  }
  if (s >= T.name && s < T.end - 0.01 && b % 2 === 0) {
    kick(s, 0.2)
    hat(s + BEAT, 0.03)
  }
}

// Arpejo do acúmulo (colcheias).
for (let k = 0; k * (BEAT / 2) < DURATION2; k++) {
  const s = k * (BEAT / 2)
  if (s < T.words[0] || s >= T.silence) continue
  const c = chordAt(s)
  const m = c[[1, 3, 2, 4, 3, 5, 4, 2][k % 8]] + 12
  const pan = k % 2 ? 0.7 : 0.3
  for (let j = 0; j < SR * 0.3; j++) {
    const t = j / SR
    const v = Math.sin(2 * Math.PI * hz(m) * t) * env(t, 0.003, 0.09) * 0.05
    add(at(s) + j, v * (1 - pan) * 2, v * pan * 2)
  }
}

// ---------- efeitos ----------
function pop(s: number, pitch = 1, g = 0.16) {
  // bolha curta: seno que sobe rápido
  for (let j = 0; j < SR * 0.09; j++) {
    const t = j / SR
    const f = (500 + 1400 * (1 - Math.exp(-t * 60))) * pitch
    add(at(s) + j, Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 45) * g)
  }
}
function tick(s: number, g = 0.1, f = 2600) {
  for (let j = 0; j < SR * 0.05; j++) {
    const t = j / SR
    add(at(s) + j, (Math.sin(2 * Math.PI * f * t) * 0.7 + rnd() * 0.3) * Math.exp(-t * 90) * g)
  }
}
function springSfx(s: number) {
  // "boing" curto: altura que oscila e assenta
  for (let j = 0; j < SR * 0.35; j++) {
    const t = j / SR
    const f = 420 + 220 * Math.sin(2 * Math.PI * 9 * t) * Math.exp(-t * 10) + 300 * t
    add(at(s) + j, Math.sin(2 * Math.PI * f * t) * env(t, 0.005, 0.12) * 0.11)
  }
}
function whoosh(s: number, len = 0.35, g = 0.18) {
  const s0 = at(s - len)
  let lp = 0
  for (let j = 0; j < SR * (len + 0.2); j++) {
    const t = j / SR
    const a = Math.min(1, t / len)
    lp += (rnd() - lp) * (0.03 + 0.3 * a)
    const v = lp * (t < len ? a * a : Math.exp(-(t - len) * 20)) * g
    add(s0 + j, v * (1 - 0.5 * a), v * (0.5 + 0.5 * a))
  }
}
function chime(s: number, m: number, g = 0.08) {
  for (let j = 0; j < SR * 0.7; j++) {
    const t = j / SR
    add(at(s) + j, (Math.sin(2 * Math.PI * hz(m) * t) + 0.35 * Math.sin(2 * Math.PI * hz(m) * 2.76 * t)) * env(t, 0.002, 0.22) * g)
  }
}
function keyClick(s: number) {
  for (let j = 0; j < SR * 0.06; j++) {
    const t = j / SR
    add(at(s) + j, (rnd() * 0.6 + Math.sin(2 * Math.PI * 180 * t) * 0.6) * Math.exp(-t * 70) * 0.16)
  }
}

SFX.pops.forEach((s, i) => pop(s, 0.9 + (i % 4) * 0.12))
SFX.whips.forEach((s) => whoosh(s))
SFX.ticks.forEach((s) => tick(s, 0.07, 3200))
SFX.springs.forEach((s) => springSfx(s))
SFX.keys.forEach((s) => keyClick(s))
SFX.checks.forEach((s, i) => [0, 0.09].forEach((d, k) => chime(s + d, [84, 91][k] + i * 2)))
// Os quadros do mosaico seguem tocando: estalinhos de cada ação em loop, baixinho.
for (let s = T.reveal + 0.3; s < T.chaos; s += 0.25) tick(s, 0.025, 2000 + ((s * 1000) % 1200))

// Caos: objetos caindo (estalos cada vez mais densos) e um "riser" que sobe até o silêncio.
for (let k = 0; k < 64; k++) {
  const s = T.chaos + 0.35 + k * 0.048 + Math.abs(rnd()) * 0.05 + 0.25
  if (s < T.silence) tick(s, 0.04 + 0.02 * Math.abs(rnd()), 900 + Math.abs(rnd()) * 1800)
}
{
  const s0 = at(T.chaos)
  const len = T.silence - T.chaos
  let lp = 0
  for (let j = 0; j < SR * len; j++) {
    const t = j / SR
    const a = t / len
    lp += (rnd() - lp) * (0.02 + 0.5 * a * a)
    const f = 110 * Math.pow(2, a * 3)
    const v = (lp * 0.7 + 0.4 * Math.sin(2 * Math.PI * f * t)) * a * a * 0.16
    add(s0 + j, v, v)
  }
}
// Preparação do impacto: um som invertido que cresce até o salto.
{
  const s0 = at(T.wind)
  const len = T.impact - T.wind
  for (let j = 0; j < SR * len; j++) {
    const t = j / SR
    const a = t / len
    const v = (rnd() * 0.5 + Math.sin(2 * Math.PI * (200 + 900 * a) * t) * 0.5) * a * a * a * 0.22
    add(s0 + j, v)
  }
}
// IMPACTO: grave, estouro, prato e acorde, tudo no mesmo quadro.
{
  const s0 = at(T.impact)
  for (let j = 0; j < SR * 2.2; j++) {
    const t = j / SR
    const f = 38 + 120 * Math.exp(-t * 18)
    let v = Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 2.6) * 0.75
    v += rnd() * Math.exp(-t * 14) * 0.35
    v += rnd() * Math.exp(-t * 2.2) * 0.08 // prato
    add(s0 + j, v, v * 0.96)
  }
  for (const m of [62, 65, 69, 74]) {
    for (let j = 0; j < SR * 1.6; j++) {
      const t = j / SR
      add(s0 + j, (Math.sin(2 * Math.PI * hz(m) * t) + 0.4 * Math.sin(2 * Math.PI * hz(m) * 3 * t)) * env(t, 0.004, 0.45) * 0.07)
    }
  }
  // chuva de "concluído"
  for (let k = 0; k < 14; k++) chime(T.impact + 0.08 + k * 0.045, 86 + ((k * 5) % 12), 0.035)
}
// Clarão branco e entrada do logo: brilho que sobe.
whoosh(T.flash + 0.25, 0.5, 0.15)
for (const [s, len] of [
  [T.logo, 1.4],
  [T.logo + 1.1, 0.8],
] as const) {
  for (let j = 0; j < SR * len; j++) {
    const t = j / SR
    const a = t / len
    const v = Math.sin(2 * Math.PI * (1800 + 2600 * a) * t) * Math.sin(Math.PI * a) * (0.5 + 0.5 * Math.sin(t * 60)) * 0.03
    add(at(s) + j, v, v * 0.8)
  }
}
for (let i = 0; i < 'Fenec Download'.length; i += 3) tick(T.name + i * 0.04, 0.03, 2400)
pop(T.tagline, 1.2, 0.08)
;[0, 1, 2, 3].forEach((i) => pop(T.chips + i * 0.1, 1 + i * 0.12, 0.1))
pop(T.site, 1.4, 0.06)
// Fim na batida: acorde e grave juntos com o último elemento, e corta.
kick(T.end, 0.4)
for (const m of [53, 57, 60, 64, 69]) {
  for (let j = 0; j < SR * 0.4; j++) {
    const t = j / SR
    add(at(T.end) + j, Math.sin(2 * Math.PI * hz(m) * t) * env(t, 0.003, 0.18) * 0.06)
  }
}

// Silêncio de verdade entre o silêncio e a preparação.
for (let i = at(T.silence); i < at(T.wind); i++) {
  L[i] *= 0
  R[i] *= 0
}
// Corte limpo no fim (nada de trilha sumindo depois que o vídeo acabou).
for (let i = at(T.end + 0.4); i < N; i++) {
  const k = Math.max(0, 1 - (i - at(T.end + 0.4)) / (SR * 0.05))
  L[i] *= k
  R[i] *= k
}

let peak = 0
for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]))
const gain = 0.92 / peak
const buf = Buffer.alloc(44 + N * 4)
buf.write('RIFF', 0)
buf.writeUInt32LE(36 + N * 4, 4)
buf.write('WAVEfmt ', 8)
buf.writeUInt32LE(16, 16)
buf.writeUInt16LE(1, 20)
buf.writeUInt16LE(2, 22)
buf.writeUInt32LE(SR, 24)
buf.writeUInt32LE(SR * 4, 28)
buf.writeUInt16LE(4, 32)
buf.writeUInt16LE(16, 34)
buf.write('data', 36)
buf.writeUInt32LE(N * 4, 40)
const soft = (x: number) => Math.tanh(x * gain * 1.15) / Math.tanh(1.15)
for (let i = 0; i < N; i++) {
  buf.writeInt16LE(Math.round(soft(L[i]) * 32767), 44 + i * 4)
  buf.writeInt16LE(Math.round(soft(R[i]) * 32767), 46 + i * 4)
}
const out = process.argv[2] || 'music2.wav'
fs.writeFileSync(out, buf)
console.log('trilha 2 gravada em', out)
