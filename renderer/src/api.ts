// Ponte com o processo principal (exposta pelo preload em window.fenec).

export type Mode = 'video' | 'audio'
export type JobStatus = 'queued' | 'downloading' | 'processing' | 'paused' | 'error' | 'done'

export type Settings = {
  folder: string
  theme: 'system' | 'light' | 'dark'
  concurrency: number
  defaultMode: Mode
  videoQuality: string
  videoFormat: string
  audioFormat: string
  embedThumbnail: boolean
  subtitles: boolean
  subtitleLangs: string
  sponsorblock: boolean
  clipboardWatch: boolean
  notifications: boolean
  rateLimit: string
  fragments: number
  cookiesFrom: string
  autoUpdate: boolean
  quickKey: string
  runInBackground: boolean
}

export type MediaInfo = {
  url: string
  id: string
  title: string
  uploader: string
  site: string
  duration: number | null
  thumbnail: string | null
  isPlaylist: boolean
  count: number
  entries: { index: number; title: string; duration: number | null }[]
  heights: number[]
}

export type SearchResult = { id: string; title: string; url: string; uploader: string; duration: number | null; views: number | null; thumbnail: string }

export type Progress = {
  downloaded: number
  total: number
  percent: number | null
  speed: number
  eta: number
  index: number
  count: number
}

export type Job = {
  id: string
  url: string
  title: string
  thumbnail: string | null
  uploader?: string
  site?: string
  isPlaylist: boolean
  mode: Mode
  quality: string | null
  format: string
  status: JobStatus
  progress: Progress | null
  error?: string | null
  files?: string[]
  fast?: boolean
}

export type HistoryItem = {
  id: string
  url: string
  title: string
  thumbnail: string | null
  uploader?: string
  site?: string
  mode: Mode
  format: string
  quality: string | null
  isPlaylist: boolean
  count: number
  file: string | null
  folder: string
  size: number
  date: number
}

export type UpdateStatus = { state: 'available' | 'latest' | 'downloading' | 'ready' | 'error' | 'dev'; version?: string; percent?: number; message?: string }

type Off = () => void

export type FenecApi = {
  init(): Promise<{ settings: Settings; history: HistoryItem[]; queue: Job[]; version: string; platform: string; ytdlp: { installed: boolean }; dark: boolean }>
  ensureYtdlp(): Promise<{ installed: boolean; version: string | null }>
  updateYtdlp(): Promise<{ message: string; version: string | null }>
  info(url: string): Promise<MediaInfo>
  search(query: string): Promise<SearchResult[]>
  add(job: Record<string, unknown>): Promise<string>
  quick(url: string, mode?: Mode): Promise<string>
  quickHide(): Promise<void>
  quickResize(height: number): Promise<void>
  quickOpenApp(): Promise<void>
  shortcutLabel(): Promise<string>
  setShortcut(accel: string): Promise<{ ok: boolean; label: string }>
  pauseShortcut(paused: boolean): Promise<void>
  pause(id: string): Promise<void>
  resume(id: string): Promise<void>
  remove(id: string): Promise<void>
  clearFinished(): Promise<void>
  removeHistory(id: string): Promise<HistoryItem[]>
  clearHistory(): Promise<HistoryItem[]>
  setSettings(patch: Partial<Settings>): Promise<Settings>
  pickFolder(): Promise<string | null>
  open(p: string): Promise<string>
  reveal(p?: string | null): Promise<void>
  external(url: string): Promise<void>
  exists(p: string | null): Promise<boolean>
  readClipboard(): Promise<string>
  checkUpdate(): Promise<void>
  installUpdate(): Promise<void>
  onQueue(cb: (q: Job[]) => void): Off
  onProgress(cb: (p: { id: string; progress: Progress; status: JobStatus }) => void): Off
  onHistory(cb: (h: HistoryItem[]) => void): Off
  onClipboard(cb: (url: string) => void): Off
  onInstallProgress(cb: (p: number) => void): Off
  onUpdateStatus(cb: (u: UpdateStatus) => void): Off
  onTheme(cb: (dark: boolean) => void): Off
  onQuickShow(cb: (clipboardUrl: string) => void): Off
  onShortcutError(cb: (label: string) => void): Off
}

declare global {
  interface Window {
    fenec: FenecApi
  }
}

export const fenec = window.fenec

export function friendlyError(err: unknown): string {
  const msg = String((err as Error)?.message ?? err).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
  if (/Unsupported URL/i.test(msg)) return 'Esse link não é suportado. Confira se ele aponta para um vídeo, música ou playlist.'
  if (/private|sign in|login|confirm you/i.test(msg))
    return 'Esse conteúdo exige login. Em Ajustes → Avançado, escolha um navegador para usar os cookies da sua conta.'
  if (/HTTP Error 403/i.test(msg)) return 'O site recusou o download (403). Atualize o motor em Ajustes ou tente usar os cookies do navegador.'
  if (/unavailable|not available|removed/i.test(msg)) return 'Esse conteúdo não está disponível.'
  if (/getaddrinfo|network|timed out|resolve/i.test(msg)) return 'Sem conexão com o site. Verifique sua internet.'
  return msg
}
