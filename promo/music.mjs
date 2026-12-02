// Trilha original do vídeo, sintetizada aqui mesmo (nada de música de terceiros).
// Pads quentes, um pulso leve, arpejo, "whoosh" nas trocas de cena e um clique em cada toque.
//   node promo/music.mjs promo/out/music.wav
import fs from 'node:fs'

const SR = 44100
const DUR = 36
const N = SR * DUR
const L = new Float32Array(N)
const R = new Float32Array(N)

// Tempos (iguais a src/timeline.ts e às deixas das cenas).
const CUTS = [5.4, 9.4, 15, 19.6, 24, 27.6, 30, 32.4]
const TAPS = [
  9.4 + 4.35,
  ...[1.25, 1.95, 2.65, 3.35, 3.75, 4.05].map((x) => 15 + x),
  ...[0.75, 1.3, 1.85, 2.55, 3.6].map((x) => 19.6 + x),
  32.4 + 2.0,
]
const CHIME = [24 + 2.15]

let seed = 7
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12)
const env = (t, a, d) => (t < 0 ? 0 : t < a ? t / a : Math.exp(-(t - a) / d))
const add = (i, l, r = l) => {
  if (i >= 0 && i < N) {
    L[i] += l
    R[i] += r
  }
}

// Harmonia: Lá menor – Fá – Dó – Sol, um acorde a cada 2,4 s.
const CHORDS = [
  [57, 60, 64, 69],
  [53, 57, 60, 65],
  [48, 55, 60, 64],
  [55, 59, 62, 67],
]
const BAR = 2.4
const BPM = 100
const BEAT = 60 / BPM

// Pads: ondas suaves com leve desafinação entre os canais.
for (let i = 0; i < N; i++) {
  const t = i / SR
  const c = CHORDS[Math.floor(t / BAR) % 4]
  const within = (t % BAR) / BAR
  const swell = Math.min(1, t / 2.5) * (0.75 + 0.25 * Math.sin(Math.PI * within)) * (t > DUR - 2.5 ? Math.max(0, (DUR - t) / 2.5) : 1)
  let l = 0
  let r = 0
  for (const m of c) {
    const f = hz(m)
    l += Math.sin(2 * Math.PI * f * 0.998 * t) + 0.3 * Math.sin(2 * Math.PI * f * 2 * t)
    r += Math.sin(2 * Math.PI * f * 1.002 * t) + 0.3 * Math.sin(2 * Math.PI * f * 2.003 * t)
  }
  L[i] += l * 0.03 * swell
  R[i] += r * 0.03 * swell
}

// Graves e pulso a partir da segunda cena.
for (let b = 0; b * BEAT < DUR - 1.5; b++) {
  const t0 = b * BEAT
  if (t0 < 5.4) continue
  const s0 = Math.floor(t0 * SR)
  // bumbo macio
  for (let k = 0; k < SR * 0.35; k++) {
    const t = k / SR
    const f = 48 + 90 * Math.exp(-t * 30)
    add(s0 + k, Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 9) * (b % 2 ? 0.16 : 0.26))
  }
  // chimbal nos contratempos
  const h0 = Math.floor((t0 + BEAT / 2) * SR)
  let prev = 0
  for (let k = 0; k < SR * 0.05; k++) {
    const n = rnd()
    const hp = n - prev
    prev = n
    add(h0 + k, hp * Math.exp(-(k / SR) * 70) * 0.035, hp * Math.exp(-(k / SR) * 70) * 0.045)
  }
  // baixo
  const root = CHORDS[Math.floor(t0 / BAR) % 4][0] - 12
  for (let k = 0; k < SR * BEAT * 0.9; k++) {
    const t = k / SR
    add(s0 + k, Math.sin(2 * Math.PI * hz(root) * t) * env(t, 0.01, 0.25) * 0.12)
  }
}

// Arpejo em colcheias, de 9,4 s até o fim das telas do app.
for (let s = 0; s * (BEAT / 2) < DUR; s++) {
  const t0 = s * (BEAT / 2)
  if (t0 < 9.4 || t0 > 30) continue
  const c = CHORDS[Math.floor(t0 / BAR) % 4]
  const m = c[[0, 2, 1, 3, 2, 1, 3, 2][s % 8]] + 12
  const s0 = Math.floor(t0 * SR)
  const pan = s % 2 ? 0.65 : 0.35
  for (let k = 0; k < SR * 0.4; k++) {
    const t = k / SR
    const v = (Math.sin(2 * Math.PI * hz(m) * t) + 0.25 * Math.sin(2 * Math.PI * hz(m) * 3 * t)) * env(t, 0.004, 0.12) * 0.07
    add(s0 + k, v * (1 - pan) * 2, v * pan * 2)
  }
}

// Abertura: um brilho que sobe enquanto o logo é desenhado, e um impacto quando ele se preenche.
for (let i = 0; i < SR * 3; i++) {
  const t = i / SR
  const f = 600 + 2400 * (t / 3) ** 2
  const v = Math.sin(2 * Math.PI * f * t + 3 * Math.sin(2 * Math.PI * 7 * t)) * 0.02 * (t / 3)
  add(i, v * (0.5 + 0.5 * Math.sin(t * 13)), v * (0.5 + 0.5 * Math.cos(t * 13)))
}
function impact(at, gain) {
  const s0 = Math.floor(at * SR)
  for (let k = 0; k < SR * 1.6; k++) {
    const t = k / SR
    const f = 42 + 70 * Math.exp(-t * 14)
    add(s0 + k, (Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 3.2) + rnd() * Math.exp(-t * 25) * 0.25) * gain)
  }
}
impact(2.6, 0.45)
impact(32.4, 0.35)

// Whoosh: ruído filtrado que cresce até cada corte.
for (const cut of CUTS) {
  const len = 0.55
  const s0 = Math.floor((cut - len) * SR)
  let lp = 0
  for (let k = 0; k < SR * (len + 0.25); k++) {
    const t = k / SR
    const a = Math.min(1, t / len)
    lp += (rnd() - lp) * (0.02 + 0.25 * a)
    const g = (t < len ? a * a : Math.exp(-(t - len) * 18)) * 0.16
    add(s0 + k, lp * g * (1 - a * 0.4), lp * g * (0.6 + a * 0.4))
  }
}

// Toques: um "tic" de vidro curto.
for (const at of TAPS) {
  const s0 = Math.floor(at * SR)
  for (let k = 0; k < SR * 0.12; k++) {
    const t = k / SR
    const v = (Math.sin(2 * Math.PI * 2100 * t) * 0.6 + Math.sin(2 * Math.PI * 3300 * t) * 0.3 + rnd() * 0.3) * Math.exp(-t * 60) * 0.12
    add(s0 + k, v)
  }
}

// Aviso de concluído: dois sininhos.
for (const at of CHIME) {
  for (const [dt, m] of [
    [0, 84],
    [0.12, 91],
  ]) {
    const s0 = Math.floor((at + dt) * SR)
    for (let k = 0; k < SR * 0.9; k++) {
      const t = k / SR
      add(s0 + k, (Math.sin(2 * Math.PI * hz(m) * t) + 0.3 * Math.sin(2 * Math.PI * hz(m) * 2.76 * t)) * env(t, 0.003, 0.3) * 0.09)
    }
  }
}

// Normaliza com folga e grava WAV 16 bits.
let peak = 0
for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]))
const gain = 0.89 / peak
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
for (let i = 0; i < N; i++) {
  const soft = (x) => Math.tanh(x * gain * 1.1) / Math.tanh(1.1)
  buf.writeInt16LE(Math.round(soft(L[i]) * 32767), 44 + i * 4)
  buf.writeInt16LE(Math.round(soft(R[i]) * 32767), 46 + i * 4)
}
fs.writeFileSync(process.argv[2] || 'music.wav', buf)
console.log('trilha gravada', process.argv[2])
