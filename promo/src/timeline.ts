// Início e fim de cada cena, em segundos. A trilha (music.mjs) usa os mesmos tempos.
export const SCENES = {
  logo: [0, 5.4],
  type: [5.4, 9.4],
  glass: [9.4, 15],
  options: [15, 19.6],
  settings: [19.6, 24],
  queue: [24, 27.6],
  palette: [27.6, 30],
  pattern: [30, 32.4],
  final: [32.4, 36],
} as const

export const DURATION = 36
