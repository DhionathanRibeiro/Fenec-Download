// Gera assets/logo-animated.svg: o logo com as orelhas mexendo em loop, em SVG puro (SMIL),
// que toca sozinho em qualquer navegador, no README ou num site, sem JavaScript.
//   node scripts/fox-animated.mts
import fs from 'node:fs'

import { foxPath, MOVES, type FoxMove } from '../renderer/src/fox-rig.ts'

const LOOP = 7 // segundos
const FPS = 24
// Quando cada movimento acontece dentro do loop.
const TIMELINE: [number, FoxMove][] = [
  [1.0, 'twitchLeft'],
  [2.6, 'twitchRight'],
  [4.4, 'happy'],
]

const poseAt = (t: number) => {
  let left = 0
  let right = 0
  for (const [at, move] of TIMELINE) {
    const dt = t - at
    if (dt >= 0 && dt <= MOVES[move].duration) {
      const p = MOVES[move].pose(dt)
      left += p.left
      right += p.right
    }
  }
  return { left, right }
}

// Quadros só onde há movimento; nos intervalos parados basta um quadro de repouso nas pontas.
const times = new Set<number>([0, LOOP])
for (const [at, move] of TIMELINE) {
  const end = at + MOVES[move].duration
  for (let t = at; t <= end + 1e-9; t += 1 / FPS) times.add(Math.round(t * 1000) / 1000)
  times.add(Math.round(end * 1000) / 1000)
}
const ts = [...times].sort((a, b) => a - b)
const round = (d: string) => d.replace(/(\d+)\.(\d)/g, (_, i, f) => String(Math.round(Number(`${i}.${f}`))))
const values = ts.map((t) => round(foxPath(poseAt(t)))).join(';')
const keyTimes = ts.map((t) => (t / LOOP).toFixed(4)).join(';')

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-20 -20 745 774" width="705" height="734">
<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="734" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#FFB36B"/><stop offset="1" stop-color="#FF7A2F"/></linearGradient></defs>
<path fill="url(#g)" fill-rule="evenodd" d="${round(foxPath({ left: 0, right: 0 }))}"><animate attributeName="d" dur="${LOOP}s" repeatCount="indefinite" calcMode="linear" keyTimes="${keyTimes}" values="${values}"/></path>
</svg>
`
const out = new URL('../renderer/public/assets/logo-animated.svg', import.meta.url)
fs.writeFileSync(out, svg)
console.log(`logo-animated.svg: ${ts.length} quadros, ${(svg.length / 1024).toFixed(0)} KB`)
