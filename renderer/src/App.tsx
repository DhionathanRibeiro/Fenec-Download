import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

import { GlassStyles } from '@/components/liquid-glass/glass-layer'
import { GlassButton } from '@/components/liquid-glass/glass-button'
import { createToaster, GlassToaster } from '@/components/liquid-glass/glass-toast'
import { fenec, friendlyError, type HistoryItem, type Job, type MediaInfo, type Mode, type Settings, type UpdateStatus } from './api'
import { Icon, type IconName } from './icons'
import { FoxLogo, type FoxLogoHandle } from './components/FoxLogo'
import { ProgressBar } from './ui'
export { ProgressBar }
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
  quick: (url: string, mode?: Mode) => Promise<boolean>
  ensureEngine: () => Promise<void>
}

const AppCtx = createContext<Ctx>(null!)
export const useApp = () => useContext(AppCtx)

const NAV: { view: View; icon: IconName; label: string }[] = [
  { view: 'home', icon: 'download', label: 'Baixar' },
  { view: 'queue', icon: 'layers', label: 'Downloads' },
  { view: 'history', icon: 'clock', label: 'Histórico' },
  { view: 'settings', icon: 'settings', label: 'Ajustes' },
]

const normalizeUrl = (raw: string) => {
  const url = raw.trim()
  return !url || /^https?:\/\//i.test(url) ? url : `https://${url}`
}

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
  // Abertura: o logo aparece primeiro e some numa transição leve para dentro do app.
  const [splash, setSplash] = useState<'in' | 'out' | 'gone'>('in')
  const bootAt = useRef(performance.now())
  const headerFox = useRef<FoxLogoHandle>(null)
  const lastStatus = useRef(new Map<string, string>())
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
      const url = normalizeUrl(raw)
      if (!url) return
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

  // Download rápido: sem análise, sem capa nem metadados, direto na pasta padrão.
  const quick = useCallback(
    async (raw: string, mode?: Mode) => {
      const url = normalizeUrl(raw)
      if (!url) return false
      try {
        await ensureEngine()
        await fenec.quick(url, mode)
        homeUrl.current = ''
        setHome({ url: '', loading: false, info: null, error: null })
        notify.success('Download rápido iniciado', { description: url, action: { label: 'Ver', onAction: () => setView('queue') } })
        return true
      } catch (err) {
        notify.error('Não foi possível baixar', { description: friendlyError(err) })
        return false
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
      fenec.onShortcutError((label) =>
        notify.error('Atalho indisponível', { description: `${label} já está em uso por outro programa. Escolha outro em Ajustes.`, duration: 10000 }),
      ),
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

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [view])

  useEffect(() => {
    if (!ready) return
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    const wait = Math.max(0, (reduce ? 300 : 1150) - (performance.now() - bootAt.current))
    const a = setTimeout(() => setSplash('out'), wait)
    const b = setTimeout(() => setSplash('gone'), wait + (reduce ? 200 : 650))
    return () => {
      clearTimeout(a)
      clearTimeout(b)
    }
  }, [ready])

  const active = queue.filter((j) => ['queued', 'downloading', 'processing'].includes(j.status)).length
  const downloading = queue.some((j) => ['downloading', 'processing'].includes(j.status))

  // A raposa do canto comemora cada download concluído.
  useEffect(() => {
    for (const j of queue) {
      const prev = lastStatus.current.get(j.id)
      if (j.status === 'done' && prev && prev !== 'done') headerFox.current?.play('happy')
      lastStatus.current.set(j.id, j.status)
    }
  }, [queue])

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
      quick,
      ensureEngine,
    }),
    [settings, save, queue, history, version, ytdlpVersion, update, dark, view, home, analyze, quick, ensureEngine],
  )

  if (!ready) return <Splash leaving={false} />

  return (
    <AppCtx.Provider value={ctx}>
      <GlassStyles />
      <Backdrop />

      {/* A janela inteira rola (não uma caixa interna): assim o vidro não precisa
          refotografar a página a cada frame de rolagem. */}
      <div className="relative">
        <header
          className={`drag fixed inset-x-0 top-0 z-40 flex h-11 items-center gap-2.5 bg-[var(--bg)]/80 backdrop-blur-md ${platform === 'darwin' ? 'pl-[92px]' : 'pl-6'}`}
        >
          {/* Orelhas balançando enquanto há downloads em andamento. */}
          <FoxLogo ref={headerFox} size={22} listening={downloading} />
          <span className="text-[13px] font-semibold tracking-tight text-[var(--fg-2)]">Fenec</span>
        </header>

        <main className={`min-h-screen pt-11 ${splash !== 'in' ? 'app-enter' : ''}`}>
          <div key={view} className="fade px-10 pt-4 pb-28">
            {/* Na tela inicial os botões ficam logo abaixo do link; nas outras, no topo. */}
            {view !== 'home' && <NavRow className="mb-8" />}
            {view === 'home' && <Home />}
            {view === 'queue' && <Queue />}
            {view === 'history' && <History />}
            {view === 'settings' && <SettingsView />}
          </div>
        </main>
      </div>

      <GlassToaster toaster={notify} gather={false} side="bottom" align="end" title="Avisos" labels={{ less: 'Mostrar menos', clear: 'Limpar' }} />

      {splash !== 'gone' && <Splash leaving={splash === 'out'} />}

      {setup.show && !installed && <Setup progress={setup.progress} error={setup.error} retry={() => ensureEngine().catch(() => {})} />}

      <div
        className={`pointer-events-none fixed inset-3 z-50 grid place-items-center rounded-[28px] border-2 border-dashed border-fenec bg-[var(--bg)]/80 text-lg font-semibold text-[var(--accent-text)] backdrop-blur-md transition-opacity ${dragging ? 'opacity-100' : 'opacity-0'}`}
      >
        Solte o link para baixar
      </div>
    </AppCtx.Provider>
  )
}

// Navegação: botões de vidro soltos, com nome, que ficam abaixo do campo de link.
export function NavRow({ className = '' }: { className?: string }) {
  const { view, go, queue, dark, save } = useApp()
  const active = queue.filter((j) => ['queued', 'downloading', 'processing'].includes(j.status)).length
  return (
    <nav aria-label="Navegação" className={`flex flex-wrap items-center justify-center gap-2 ${className}`}>
      {NAV.filter((n) => n.view !== 'home' || view !== 'home').map((n) => (
        <NavButton key={n.view} icon={n.icon} label={n.label} active={view === n.view} onClick={() => go(n.view)} badge={n.view === 'queue' ? active : 0} />
      ))}
      <GlassButton size="md" aria-label={dark ? 'Tema claro' : 'Tema escuro'} title={dark ? 'Tema claro' : 'Tema escuro'} onClick={() => save({ theme: dark ? 'light' : 'dark' })} className="w-10 !px-0">
        <Icon name={dark ? 'sun' : 'moon'} size={17} className="shrink-0" />
      </GlassButton>
    </nav>
  )
}

function NavButton({ icon, label, active, onClick, badge = 0 }: { icon: IconName; label: string; active?: boolean; onClick: () => void; badge?: number }) {
  // Ativo: vidro tingido de laranja. Os demais: vidro claro.
  return (
    <GlassButton
      key={active ? 'on' : 'off'}
      material={active ? 'tinted' : 'clear'}
      size="md"
      aria-current={active ? 'page' : undefined}
      onClick={onClick}
      icon={<Icon name={icon} size={16} strokeWidth={active ? 2.1 : 1.75} className="shrink-0" />}
      iconPosition="start"
      className={`!px-4 !text-[13px] !font-medium ${active ? 'bg-fenec text-white dark:text-fenec-ink' : ''}`}
    >
      {label}
      {badge > 0 && (
        <span className={`ml-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full px-1 text-[10.5px] font-semibold tabular-nums ${active ? 'bg-white/90 text-[#c25412]' : 'bg-fenec text-white'}`}>{badge}</span>
      )}
    </GlassButton>
  )
}

function Splash({ leaving }: { leaving: boolean }) {
  // Assim que o logo aparece, a raposa mexe as orelhas.
  const fox = useRef<FoxLogoHandle>(null)
  useEffect(() => {
    const t = setTimeout(() => fox.current?.play('twitch'), 620)
    return () => clearTimeout(t)
  }, [])
  return (
    <div aria-hidden className={`splash ${leaving ? 'splash-out' : ''}`}>
      <div className="splash-glow" />
      <div className="splash-inner">
        <FoxLogo ref={fox} size={92} className="splash-logo" />
        <div className="splash-name">Fenec Download</div>
      </div>
    </div>
  )
}

// Fundo: um brilho estático e suave, para o vidro dos botões ter cor por trás.
// Sem animação: tudo o que se move atrás do vidro obriga a redesenhá-lo.
function Backdrop() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[var(--bg)]">
      <div
        className="absolute -top-[30%] -left-[20%] size-[60vmax] rounded-full opacity-60 dark:opacity-40"
        style={{ background: 'radial-gradient(closest-side, rgba(255,138,61,0.35), rgba(255,138,61,0) 72%)' }}
      />
    </div>
  )
}

function Setup({ progress, error, retry }: { progress: number; error: string | null; retry: () => void }) {
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-[var(--bg)]/70 backdrop-blur-xl">
      <div className="w-[340px] text-center">
        <FoxLogo size={72} listening className="mx-auto" />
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
