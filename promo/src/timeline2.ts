// Roteiro com tempo do vídeo 2 (segundos). As cenas (v2.tsx) e a trilha (music2.mts) leem daqui,
// para cada som cair no quadro da sua ação.
// Ritmo: calma → acúmulo → caos → silêncio → impacto → respiro.

export const FPS2 = 30
export const DURATION2 = 28

export const T = {
  // 1. Sono: a câmera começa colada no rosto e recua.
  sleepEnd: 3.0,
  // 2. Atenção: o link chega, os olhos abrem primeiro, o corpo vem 4 quadros depois.
  chip: 3.0,
  eyesOpen: 3.15,
  bodyWind: 3.28, // preparação (amassa)
  leap: 3.45, // estica e as orelhas levantam
  words: [4.3, 4.42, 4.55, 4.98, 4.7, 5.12], // "Cole" "o" [link] / "e o" [raposa: 4,7 → 5,1] "busca."
  // 3. Acúmulo: um quadro do mosaico por vez, com chicote entre eles, e depois o mosaico inteiro.
  bento: 5.6,
  tiles: [5.6, 6.65, 7.7, 8.75, 9.8, 10.85],
  reveal: 11.9,
  // 4. Caos: avalanche de links, a câmera aperta.
  chaos: 13.0,
  // 5. Silêncio: tudo para, uma piscada lenta.
  silence: 16.6,
  blink: 16.85,
  // 6. Impacto: preparação, salto e tudo baixa de uma vez.
  wind: 17.35,
  impact: 17.65,
  flash: 18.5,
  // 7. Logo de vidro, no escuro.
  logo: 19.0,
  logoEars: 21.0,
  name: 21.2,
  tagline: 21.9,
  chips: 22.6,
  logoBlink: 23.4,
  // 8. Respiro: orelhas contentes e a trilha termina na batida.
  happy: 25.8,
  site: 26.3,
  end: 27.6,
} as const

// Ações pontuais que pedem um som curto.
export const SFX = {
  pops: [T.chip, ...T.words],
  whips: [T.bento - 0.3, ...T.tiles.slice(1).map((t) => t - 0.15), T.reveal],
  ticks: [T.eyesOpen, T.blink, T.logoBlink],
  springs: [T.leap, T.logoEars, T.happy],
  keys: [T.tiles[3] + 0.35, T.tiles[3] + 0.55, T.tiles[3] + 0.75],
  checks: [T.tiles[2] + 0.75, T.tiles[4] + 0.7],
}
