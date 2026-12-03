// Barra de download rápido, aberta pelo atalho do sistema (como o Spotlight do Mac):
// cola o link, Enter, e o Fenec já baixa na pasta padrão, sem analisar antes nem embutir capa.
import { useEffect, useRef, useState } from 'react'

import { GlassButton } from '@/components/liquid-glass/glass-button'
import { GlassStyles } from '@/components/liquid-glass/glass-layer'
import { FoxLogo, type FoxLogoHandle } from '../components/FoxLogo'
import { fenec, friendlyError, type Job, type Mode, type Settings } from '../api'
import { fmtBytes } from '../format'
import { Icon } from '../icons'
import { ProgressBar, Segmented } from '../ui'

// Espaço transparente em volta do painel, para a sombra.
const MARGIN = 22

export function Quick() {
  const [settings, setSettings] = useState<Settings | null>(null)
  const [systemDark, setSystemDark] = useState(true)
  const [queue, setQueue] = useState<Job[]>([])
  const [mine, setMine] = useState<string[]>([])
  const [url, setUrl] = useState('')
  const [mode, setMode] = useState<Mode>('video')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const used = useRef(new Set<string>())
  const fox = useRef<FoxLogoHandle>(null)
  const seen = useRef(new Map<string, string>())

  const dark = settings ? settings.theme === 'dark' || (settings.theme === 'system' && systemDark) : true

  useEffect(() => {
    document.documentElement.classList.add('quick')
    fenec.init().then((d) => {
      setSettings(d.settings)
      setSystemDark(d.dark)
      setQueue(d.queue)
      setMode(d.settings.defaultMode)
    })
    const offs = [
      fenec.onQueue(setQueue),
      fenec.onProgress(({ id, progress, status }) => setQueue((q) => q.map((j) => (j.id === id ? { ...j, progress, status } : j)))),
      fenec.onTheme(setSystemDark),
      fenec.onQuickShow((clip) => {
        setError('')
        // As configurações podem ter mudado na janela principal.
        fenec.init().then((d) => setSettings(d.settings))
        if (clip && !used.current.has(clip)) setUrl(clip)
        // Ao abrir, a raposa levanta as orelhas, atenta.
        setTimeout(() => fox.current?.play('perk'), 120)
        panel.current?.animate([{ opacity: 0, transform: 'scale(0.96) translateY(-6px)' }, { opacity: 1, transform: 'none' }], {
          duration: 220,
          easing: 'cubic-bezier(0.2, 0.9, 0.3, 1.1)',
        })
        requestAnimationFrame(() => {
          input.current?.focus()
          input.current?.select()
        })
      }),
    ]
    return () => offs.forEach((off) => off())
  }, [])

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  }, [dark])

  // A janela acompanha a altura do painel.
  useEffect(() => {
    const el = panel.current
    if (!el) return
    const ro = new ResizeObserver(() => fenec.quickResize(el.offsetHeight + MARGIN * 2))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const submit = async () => {
    let link = url.trim()
    if (!link) return
    if (!/^https?:\/\//i.test(link)) link = `https://${link}`
    setBusy(true)
    setError('')
    try {
      const id = await fenec.quick(link, mode)
      used.current.add(url.trim())
      setMine((m) => [id, ...m].slice(0, 3))
      setUrl('')
    } catch (err) {
      setError(friendlyError(err))
    }
    setBusy(false)
  }

  const jobs = mine.map((id) => queue.find((j) => j.id === id)).filter(Boolean) as Job[]
  // Orelhas balançando enquanto baixa; um tremelique contente quando termina.
  const working = jobs.some((j) => ['queued', 'downloading', 'processing'].includes(j.status))
  useEffect(() => {
    for (const j of jobs) {
      if (j.status === 'done' && seen.current.get(j.id) && seen.current.get(j.id) !== 'done') fox.current?.play('happy')
      seen.current.set(j.id, j.status)
    }
  })
  const folder = settings?.folder.split(/[\\/]/).filter(Boolean).pop() ?? ''

  return (
    <div style={{ padding: MARGIN }}>
      <GlassStyles />
      <div
        ref={panel}
        onKeyDown={(e) => {
          if (e.key === 'Escape') fenec.quickHide()
          if (e.key === 'Tab') {
            e.preventDefault()
            setMode((m) => (m === 'video' ? 'audio' : 'video'))
          }
        }}
        className="quick-in overflow-hidden rounded-[26px] border border-black/10 bg-[var(--surface)] shadow-[0_24px_60px_rgba(0,0,0,0.35),0_2px_8px_rgba(0,0,0,0.15)] dark:border-white/12"
      >
        <form
          className="flex h-[68px] items-center gap-3 pr-3 pl-5"
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          <FoxLogo ref={fox} size={30} listening={working} className="shrink-0" />
          <input
            ref={input}
            autoFocus
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            spellCheck={false}
            placeholder="Cole um link para baixar agora"
            aria-label="Link para baixar"
            className="h-full min-w-0 flex-1 bg-transparent text-[19px] text-[var(--fg)] outline-none placeholder:text-[var(--fg-3)]"
          />
          <Segmented<Mode>
            label="Tipo"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'video', label: 'Vídeo', icon: 'film' },
              { value: 'audio', label: 'Áudio', icon: 'music' },
            ]}
          />
          <GlassButton type="submit" material="tinted" aria-label="Baixar" disabled={!url.trim() || busy} className="w-11 !px-0 bg-fenec text-white dark:text-fenec-ink">
            <Icon name="download" size={19} strokeWidth={2.1} className="shrink-0" />
          </GlassButton>
        </form>

        {error && (
          <div className="flex items-start gap-2.5 border-t border-[var(--line)] px-5 py-3 text-[13px] text-red-500">
            <Icon name="alert" size={16} className="mt-px shrink-0" />
            <span className="min-w-0 break-words">{error}</span>
          </div>
        )}

        {jobs.length > 0 && (
          <div className="border-t border-[var(--line)] px-2 py-1.5">
            {jobs.map((j) => (
              <QuickRow key={j.id} job={j} />
            ))}
          </div>
        )}

        <div className="flex items-center justify-between gap-4 border-t border-[var(--line)] px-5 py-2.5 text-[12px] text-[var(--fg-3)]">
          <button type="button" onClick={() => fenec.reveal(settings?.folder)} className="flex min-w-0 items-center gap-1.5 hover:text-[var(--fg)]">
            <Icon name="folder" size={13} className="shrink-0" />
            <span className="truncate">Salva em {folder}</span>
          </button>
          <div className="flex shrink-0 items-center gap-3">
            <span>
              <Kbd>↵</Kbd> baixar
            </span>
            <span>
              <Kbd>⇥</Kbd> vídeo/áudio
            </span>
            <span>
              <Kbd>esc</Kbd> fechar
            </span>
            <button type="button" onClick={() => fenec.quickOpenApp()} className="font-medium text-[var(--accent-text)] hover:underline">
              Abrir o Fenec
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function Kbd({ children }: { children: string }) {
  return <kbd className="mr-1 rounded-[5px] bg-[var(--fill)] px-1.5 py-px font-sans text-[11px] text-[var(--fg-2)]">{children}</kbd>
}

function QuickRow({ job }: { job: Job }) {
  const p = job.progress
  const done = job.status === 'done'
  const failed = job.status === 'error'
  const line = done
    ? 'Concluído'
    : failed
      ? job.error || 'Falhou'
      : job.status === 'processing'
        ? 'Finalizando…'
        : job.status === 'queued'
          ? 'Na fila'
          : p?.percent != null
            ? `${Math.floor(p.percent)}%${p.speed ? ` · ${fmtBytes(p.speed)}/s` : ''}`
            : 'Começando…'
  return (
    <div className="flex items-center gap-3 rounded-[14px] px-3 py-2">
      <div className="aspect-video w-[64px] shrink-0 overflow-hidden rounded-md bg-[var(--fill)]">
        {job.thumbnail && <img src={job.thumbnail} alt="" referrerPolicy="no-referrer" className="size-full object-cover" />}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13.5px] font-medium text-[var(--fg)]">{job.title}</div>
        <div className={`truncate text-[12px] tabular-nums ${done ? 'text-emerald-500' : failed ? 'text-red-500' : 'text-[var(--fg-3)]'}`}>{line}</div>
        {!done && !failed && (
          <div className="mt-1">
            <ProgressBar value={p?.percent} indeterminate={job.status === 'processing' || p?.percent == null} />
          </div>
        )}
      </div>
      {done && (
        <button type="button" title="Mostrar na pasta" onClick={() => fenec.reveal(job.files?.[job.files.length - 1])} className="grid size-8 place-items-center rounded-full text-[var(--fg-2)] hover:bg-[var(--fill)]">
          <Icon name="folder" size={16} />
        </button>
      )}
    </div>
  )
}
