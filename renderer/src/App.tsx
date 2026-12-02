import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

import { GlassStyles } from '@/components/liquid-glass/glass-layer'
import { GlassCard } from '@/components/liquid-glass/glass-card'
import { createToaster, GlassToaster } from '@/components/liquid-glass/glass-toast'
import { fenec, friendlyError, type HistoryItem, type Job, type MediaInfo, type Settings, type UpdateStatus } from './api'
import { Icon, type IconName } from './icons'
import { Home } from './views/Home'
import { Queue } from './views/Queue'
import { History } from './views/History'
import { SettingsView } from './views/Settings'

export const notify = createToaster()

export type View = 'home' | 'queue' | 'history' | 'settings'

export type HomeState = { url: string; loading: boolean; info: MediaInfo | null; error: string | null }

type Ctx = {
  settings: Settings
  save: (patch: Partial<Settings>) => Promise<void>
  queue: Job[]
  history: HistoryItem[]
  setHistory: (h: HistoryItem[]) => void
  version: string
  ytdlpVersion: string | null
  setYtdlpVersion: (v: string | null) => void
  update: UpdateStatus | null
  setUpdate: (u: UpdateStatus | null) => void
  dark: boolean
  view: View
  go: (v: View) => void
  home: HomeState
  setHome: (h: HomeState) => void
  analyze: (url: string) => Promise<void>
  ensureEngine: () => Promise<void>
}

const AppCtx = createContext<Ctx>(null!)
export const useApp = () => useContext(AppCtx)

const NAV: { view: View; icon: IconName; label: string }[] = [
  { view: 'home', icon: 'download', label: 'Baixar' },
  { view: 'queue', icon: 'layers', label: 'Downloads' },
  { view: 'history', icon: 'clock', label: 'Histórico' },
]

export function App() {
  const [ready, setReady] = useState(false)
  const [settings, setSettings] = useState<Settings>(null!)
  const [queue, setQueue] = useState<Job[]>([])
  const [history, setHistory] = useState<HistoryItem[]>([])
  const [version, setVersion] = useState('')
  const [platform, setPlatform] = useState('')
  const [systemDark, setSystemDark] = useState(true)
  const [ytdlpVersion, setYtdlpVersion] = useState<string | null>(null)
  const [installed, setInstalled] = useState(false)
  const [update, setUpdate] = useState<UpdateStatus | null>(null)
  const [view, setView] = useState<View>('home')
  const [home, setHome] = useState<HomeState>({ url: '', loading: false, info: null, error: null })
  const [setup, setSetup] = useState<{ show: boolean; progress: number; error: string | null }>({ show: false, progress: 0, error: null })
  const [dragging, setDragging] = useState(false)
  const homeUrl = useRef('')
  const engine = useRef<Promise<void> | null>(null)
  const installedRef = useRef(false)

  const dark = settings ? settings.theme === 'dark' || (settings.theme === 'system' && systemDark) : true

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  }, [dark])

  const ensureEngine = useCallback(() => {
    if (!engine.current) {
      const timer = installedRef.current ? null : setTimeout(() => setSetup((s) => ({ ...s, show: true, error: null })), 300)
      engine.current = fenec
        .ensureYtdlp()
        .then((r) => {
          installedRef.current = true
          setInstalled(true)
          setYtdlpVersion(r.version ?? 'instalado')
          setSetup((s) => ({ ...s, show: false }))
        })
        .catch((err) => {
          engine.current = null
          setSetup((s) => ({ ...s, show: true, error: friendlyError(err) }))
          throw err
        })
        .finally(() => timer && clearTimeout(timer))
    }
    return engine.current
  }, [])

  const analyze = useCallback(
    async (raw: string) => {
      let url = raw.trim()
      if (!url) return
      if (!/^https?:\/\//i.test(url)) url = `https://${url}`
      homeUrl.current = url
      setView('home')
      setHome({ url, loading: true, info: null, error: null })
      try {
        await ensureEngine()
        const info = await fenec.info(url)
        if (homeUrl.current === url) setHome({ url, loading: false, info, error: null })
      } catch (err) {
        if (homeUrl.current === url) setHome({ url, loading: false, info: null, error: friendlyError(err) })
      }
    },
    [ensureEngine],
  )

  const save = useCallback(async (patch: Partial<Settings>) => {
    setSettings(await fenec.setSettings(patch))
  }, [])

  useEffect(() => {
    let offs: (() => void)[] = []
    fenec.init().then((data) => {
      setSettings(data.settings)
      setHistory(data.history)
      setQueue(data.queue)
      setVersion(data.version)
      setPlatform(data.platform)
      setSystemDark(data.dark)
      installedRef.current = data.ytdlp.installed
      setInstalled(data.ytdlp.installed)
      setReady(true)
      ensureEngine().catch(() => {})
    })
    offs = [
      fenec.onQueue(setQueue),
      fenec.onProgress(({ id, progress, status }) =>
        setQueue((q) => q.map((j) => (j.id === id ? { ...j, progress, status } : j))),
      ),
      fenec.onHistory(setHistory),
      fenec.onTheme(setSystemDark),
      fenec.onInstallProgress((p) => setSetup((s) => ({ ...s, progress: p }))),
      fenec.onUpdateStatus((u) => {
        setUpdate(u)
        if (u.state === 'ready')
          notify.success(`Fenec v${u.version} está pronto`, {
            description: 'Reinicie para usar a nova versão.',
            action: { label: 'Reiniciar', onAction: () => fenec.installUpdate() },
            duration: 30000,
          })
      }),
      fenec.onClipboard((url) => {
        if (homeUrl.current === url) return
        notify('Link copiado', { description: url, action: { label: 'Baixar', onAction: () => analyze(url) }, duration: 8000 })
      }),
    ]
    return () => offs.forEach((off) => off())
  }, [analyze, ensureEngine])

  // Atalhos: Ctrl/⌘ + 1–4 trocam de tela.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key >= '1' && e.key <= '4') {
        e.preventDefault()
        setView((['home', 'queue', 'history', 'settings'] as View[])[Number(e.key) - 1])
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Arrastar e soltar um link em qualquer lugar da janela.
  useEffect(() => {
    let depth = 0
    const enter = (e: DragEvent) => {
      e.preventDefault()
      if (++depth === 1) setDragging(true)
    }
    const leave = () => {
      if (--depth <= 0) {
        depth = 0
        setDragging(false)
      }
    }
    const over = (e: DragEvent) => e.preventDefault()
    const drop = (e: DragEvent) => {
      e.preventDefault()
      depth = 0
      setDragging(false)
      const text = e.dataTransfer?.getData('text/uri-list') || e.dataTransfer?.getData('text/plain') || ''
      const url = text.split('\n').find((l) => /^https?:\/\//.test(l.trim()))
      if (url) analyze(url)
    }
    window.addEventListener('dragenter', enter)
    window.addEventListener('dragleave', leave)
    window.addEventListener('dragover', over)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragenter', enter)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('dragover', over)
      window.removeEventListener('drop', drop)
    }
  }, [analyze])

  const active = queue.filter((j) => ['queued', 'downloading', 'processing'].includes(j.status)).length

  const ctx = useMemo<Ctx>(
    () => ({
      settings,
      save,
      queue,
      history,
      setHistory,
      version,
      ytdlpVersion,
      setYtdlpVersion,
      update,
      setUpdate,
      dark,
      view,
      go: setView,
      home,
      setHome: (h) => {
        homeUrl.current = h.url
        setHome(h)
      },
      analyze,
      ensureEngine,
    }),
    [settings, save, queue, history, version, ytdlpVersion, update, dark, view, home, analyze, ensureEngine],
  )

  if (!ready) return <div className="h-full bg-[var(--bg)]" />

  return (
    <AppCtx.Provider value={ctx}>
      <GlassStyles />
      <Backdrop />

      <div className="relative grid h-full grid-cols-[88px_1fr] grid-rows-[44px_1fr]">
        <header className={`drag col-span-2 flex items-center gap-2.5 ${platform === 'darwin' ? 'pl-[92px]' : 'pl-6'}`}>
          <img src="assets/logo.svg" alt="" className="size-[22px]" />
          <span className="text-[13px] font-semibold tracking-tight text-[var(--fg-2)]">Fenec</span>
        </header>

        <nav aria-label="Navegação" className="flex flex-col items-center pt-2 pb-4">
          <GlassCard className="flex flex-col items-center gap-1 rounded-[26px] p-1.5">
            {NAV.map((n) => (
              <NavButton key={n.view} icon={n.icon} label={n.label} active={view === n.view} onClick={() => setView(n.view)} badge={n.view === 'queue' ? active : 0} />
            ))}
          </GlassCard>
          <div className="flex-1" />
          <GlassCard className="flex flex-col items-center gap-1 rounded-[26px] p-1.5">
            <NavButton icon={dark ? 'sun' : 'moon'} label={dark ? 'Tema claro' : 'Tema escuro'} onClick={() => save({ theme: dark ? 'light' : 'dark' })} />
            <NavButton icon="settings" label="Ajustes" active={view === 'settings'} onClick={() => setView('settings')} />
          </GlassCard>
        </nav>

        <main className="relative min-h-0 overflow-hidden">
          <div key={view} className="rise absolute inset-0 overflow-y-auto px-10 pt-6 pb-16">
            {view === 'home' && <Home />}
            {view === 'queue' && <Queue />}
            {view === 'history' && <History />}
            {view === 'settings' && <SettingsView />}
          </div>
        </main>
      </div>

      <GlassToaster toaster={notify} side="bottom" align="end" title="Avisos" labels={{ less: 'Mostrar menos', clear: 'Limpar' }} />

      {setup.show && !installed && <Setup progress={setup.progress} error={setup.error} retry={() => ensureEngine().catch(() => {})} />}

      <div
        className={`pointer-events-none fixed inset-3 z-50 grid place-items-center rounded-[28px] border-2 border-dashed border-fenec bg-[var(--bg)]/80 text-lg font-semibold text-[var(--accent-text)] backdrop-blur-md transition-opacity ${dragging ? 'opacity-100' : 'opacity-0'}`}
      >
        Solte o link para baixar
      </div>
    </AppCtx.Provider>
  )
}

function NavButton({ icon, label, active, onClick, badge = 0 }: { icon: IconName; label: string; active?: boolean; onClick: () => void; badge?: number }) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      className={`group relative grid size-11 place-items-center rounded-full transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-fenec ${
        active ? 'bg-fenec text-fenec-ink shadow-[0_6px_18px_-6px_var(--color-fenec)]' : 'text-[var(--fg-2)] hover:bg-black/5 hover:text-[var(--fg)] dark:hover:bg-white/10'
      }`}
    >
      <Icon name={icon} size={20} />
      {badge > 0 && (
        <span className="absolute -top-0.5 -right-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-fenec px-1 text-[10px] font-bold text-fenec-ink ring-2 ring-[var(--bg)]">
          {badge}
        </span>
      )}
      <span className="pointer-events-none absolute left-[58px] z-30 -translate-x-1 rounded-lg bg-[var(--fg)] px-2.5 py-1 text-xs font-medium whitespace-nowrap text-[var(--bg)] opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-100">
        {label}
      </span>
    </button>
  )
}

// Fundo ambiente: manchas de cor reais no DOM, para o vidro ter o que refratar.
function Backdrop() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[var(--bg)]">
      <div
        className="absolute -top-[20%] -left-[10%] size-[70vmax] rounded-full opacity-70 dark:opacity-45"
        style={{ background: 'radial-gradient(closest-side, rgba(255,138,61,0.55), rgba(255,138,61,0) 70%)', animation: 'drift 22s ease-in-out infinite' }}
      />
      <div
        className="absolute -right-[15%] -bottom-[25%] size-[65vmax] rounded-full opacity-60 dark:opacity-35"
        style={{ background: 'radial-gradient(closest-side, rgba(255,186,107,0.5), rgba(255,186,107,0) 70%)', animation: 'drift 28s ease-in-out infinite reverse' }}
      />
      <div
        className="absolute top-[30%] left-[45%] size-[40vmax] rounded-full opacity-40 dark:opacity-25"
        style={{ background: 'radial-gradient(closest-side, rgba(233,84,32,0.45), rgba(233,84,32,0) 70%)', animation: 'drift 34s ease-in-out infinite' }}
      />
    </div>
  )
}

function Setup({ progress, error, retry }: { progress: number; error: string | null; retry: () => void }) {
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-[var(--bg)]/70 backdrop-blur-xl">
      <div className="w-[340px] text-center">
        <img src="assets/logo.svg" alt="" className="mx-auto size-[72px]" style={{ animation: 'float 3s ease-in-out infinite' }} />
        <h2 className="mt-5 mb-1.5 text-xl font-semibold tracking-tight">Preparando o Fenec</h2>
        <p className="mb-5 text-[var(--fg-3)]">{error ? `Não foi possível baixar o motor: ${error}` : 'Baixando o motor de downloads. Isso acontece só uma vez.'}</p>
        {error ? (
          <button onClick={retry} className="rounded-full border border-[var(--line)] px-4 py-2 font-medium hover:bg-black/5 dark:hover:bg-white/10">
            Tentar novamente
          </button>
        ) : (
          <ProgressBar value={progress * 100} />
        )}
      </div>
    </div>
  )
}

export function ProgressBar({ value, indeterminate }: { value?: number | null; indeterminate?: boolean }) {
  return (
    <div className="h-1 overflow-hidden rounded-full bg-black/8 dark:bg-white/10">
      <div
        className="h-full rounded-full bg-gradient-to-r from-fenec to-fenec-2 transition-[width] duration-300 ease-linear"
        style={indeterminate ? { width: '35%', animation: 'indeterminate 1.1s cubic-bezier(.2,.8,.2,1) infinite' } : { width: `${Math.max(0, Math.min(100, value ?? 0))}%` }}
      />
    </div>
  )
}

export function Empty({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <div className="py-[12vh] text-center text-[var(--fg-3)]">
      <div
        className="mx-auto mb-5 size-[72px] bg-[var(--fg)] opacity-15"
        style={{ WebkitMask: 'url(assets/logo-mono.svg) center / contain no-repeat', mask: 'url(assets/logo-mono.svg) center / contain no-repeat' }}
      />
      <h3 className="mb-1 text-base font-semibold text-[var(--fg)]">{title}</h3>
      <p className="mb-5">{text}</p>
      {children}
    </div>
  )
}

export function PageHead({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-[-0.02em]">{title}</h1>
        {sub && <p className="mt-1 text-[var(--fg-3)]">{sub}</p>}
      </div>
      {children}
    </div>
  )
}
