import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

import { GlassCard } from '@/components/liquid-glass/glass-card'
import { GlassButton } from '@/components/liquid-glass/glass-button'
import { fenec, friendlyError, type MediaInfo, type Mode, type SearchResult } from '../api'
import { notify, useApp } from '../App'
import { fmtBytes, fmtDuration, qualityBadge } from '../format'
import { Icon } from '../icons'
import { Mascot, type MascotHandle, type Mood } from '../components/Mascot'
import { keyParts } from '../components/ShortcutRecorder'
import { Button, IconButton, Segmented, SectionTitle, Surface, Toggle } from '../ui'
import { JobRow } from './Queue'

const VIDEO_FORMATS = ['mp4', 'mkv', 'webm']
const AUDIO_FORMATS = ['mp3', 'm4a', 'opus', 'flac', 'wav']
export const ALL_HEIGHTS = [2160, 1440, 1080, 720, 480, 360]

type Opts = {
  mode: Mode
  quality: string
  videoFormat: string
  audioFormat: string
  subtitles: boolean
  embedThumbnail: boolean
  sponsorblock: boolean
  trim: boolean
  trimStart: string
  trimEnd: string
  items: string
}

// Um link vai até o próximo espaço ou até o próximo "http": links colados grudados também se separam.
const URL_RE = /https?:\/\/[^\s<>"']+?(?=https?:\/\/|[\s<>"']|$)/gi
const findLinks = (text: string): string[] => (text.match(URL_RE) ?? []).map((u) => u.replace(/[),.;!?]+$/, ""))
// "youtube.com/..." sem https também é link; o resto vira busca por nome.
const looksLikeLink = (t: string) => /^(https?:\/\/)?([\w-]+\.)+[a-z]{2,}(\/\S*)?$/i.test(t.trim())
const hostOf = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, '')
  } catch {
    return u
  }
}

// ---------------------------------------------------------------- tela inicial
// Em vez do "logo + título + campo" de todo app, o Fenec é um pequeno deserto ao entardecer:
// a raposa senta na duna, olha para o mouse e fala com você. O campo de link é a fala dela.
export function Home() {
  const { home, setHome, analyze, quick, queue, history, go, clip, setClip, settings } = useApp()
  const [text, setText] = useState(home.url)
  const [focused, setFocused] = useState(false)
  const [search, setSearch] = useState<{ query: string; loading: boolean; results: SearchResult[]; error: string | null } | null>(null)
  const [batch, setBatch] = useState<string[] | null>(null)
  const [sleeping, setSleeping] = useState(false)
  const [cheer, setCheer] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const fox = useRef<MascotHandle>(null)
  const seen = useRef(new Map<string, string>())

  const busy = home.loading || !!home.info || !!home.error || !!search || !!batch

  useEffect(() => setText(home.url), [home.url])
  useEffect(() => input.current?.focus(), [])

  // Dorme depois de 45 s sem ninguém mexer; acorda levantando as orelhas.
  useEffect(() => {
    let timer = 0
    const wake = () => {
      setSleeping((was) => {
        if (was) fox.current?.play('perk')
        return false
      })
      clearTimeout(timer)
      timer = window.setTimeout(() => setSleeping(true), 45000)
    }
    wake()
    window.addEventListener('pointermove', wake, { passive: true })
    window.addEventListener('keydown', wake)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('pointermove', wake)
      window.removeEventListener('keydown', wake)
    }
  }, [])

  // Comemora cada download que termina.
  useEffect(() => {
    for (const j of queue) {
      const prev = seen.current.get(j.id)
      if (j.status === 'done' && prev && prev !== 'done') {
        fox.current?.play('happy')
        setCheer('Pronto! Já está na sua pasta.')
      }
      seen.current.set(j.id, j.status)
    }
  }, [queue])
  useEffect(() => {
    if (!cheer) return
    const t = setTimeout(() => setCheer(null), 4000)
    return () => clearTimeout(t)
  }, [cheer])

  // Um link copiado: a raposa fica atenta.
  useEffect(() => {
    if (clip) fox.current?.play('perk')
  }, [clip])

  const go2 = useCallback(
    (raw: string, fast = false) => {
      const value = raw.trim()
      if (!value) return
      setClip(null)
      const links = findLinks(value)
      if (links.length > 1) {
        setSearch(null)
        setBatch([...new Set(links)])
        return
      }
      if (links.length === 1 || looksLikeLink(value)) {
        setSearch(null)
        setBatch(null)
        fox.current?.play('perk')
        if (fast) quick(links[0] ?? value).then((ok) => ok && setText(''))
        else analyze(links[0] ?? value)
        return
      }
      // Sem link: busca pelo nome no YouTube.
      setBatch(null)
      setSearch({ query: value, loading: true, results: [], error: null })
      fenec
        .search(value)
        .then((results) => setSearch((s) => (s?.query === value ? { ...s, loading: false, results } : s)))
        .catch((err) => setSearch((s) => (s?.query === value ? { ...s, loading: false, error: friendlyError(err) } : s)))
    },
    [analyze, quick, setClip],
  )

  const reset = () => {
    setSearch(null)
    setBatch(null)
    setText('')
    input.current?.focus()
  }

  const mood: Mood = sleeping ? 'sleep' : home.loading || search?.loading ? 'listening' : cheer ? 'happy' : focused || clip || text ? 'alert' : 'idle'
  const active = queue.filter((j) => j.status !== 'done' && j.status !== 'error')

  const line = sleeping
    ? 'zZz… cole um link para me acordar.'
    : cheer
      ? cheer
      : clip
        ? 'Achei um link que você copiou.'
        : home.loading || search?.loading
          ? 'Farejando…'
          : 'Me dá um link.'

  const field = (
    <LinkField
      inputRef={input}
      text={text}
      setText={setText}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onSubmit={(fast) => go2(text, fast)}
      onPaste={(pasted) => setTimeout(() => go2(pasted), 0)}
      big={!busy}
    />
  )

  // Com algo na tela (opções, busca, lista), a cena recolhe: raposa pequena ao lado do campo.
  if (busy)
    return (
      <div className="mx-auto max-w-[760px] px-10 pt-4 pb-28">
        <div className="mb-5 flex items-center gap-3">
          <button
            type="button"
            title="Voltar ao início"
            onClick={() => {
              setHome({ url: '', loading: false, info: null, error: null })
              reset()
            }}
            className="shrink-0"
          >
            <span className="relative grid place-items-center">
              {mood === 'listening' && (
                <>
                  <span className="ripple" />
                  <span className="ripple ripple-2" />
                </>
              )}
              <Mascot ref={fox} size={46} mood={mood} />
            </span>
          </button>
          <div className="min-w-0 flex-1">{field}</div>
        </div>
        {search && (
          <SearchResults
            state={search}
            onPick={(r) => {
              setSearch(null)
              analyze(r.url)
            }}
            onQuick={(r) => quick(r.url)}
            onRetry={() => go2(search.query)}
          />
        )}
        {batch && <Batch links={batch} onCancel={reset} />}
        {home.loading && <Skeleton onQuick={() => quick(home.url)} />}
        {home.error && <ErrorCard message={home.error} retry={() => analyze(home.url)} />}
        {home.info && <MediaCard key={home.info.url} info={home.info} />}
        {active.length > 0 && (
          <section className="mt-8">
            <SectionTitle
              action={
                <Button kind="plain" size="sm" onClick={() => go('queue')}>
                  Ver tudo
                </Button>
              }
            >
              Em andamento
            </SectionTitle>
            <Surface className="p-1">
              {active.slice(0, 3).map((j) => (
                <JobRow key={j.id} job={j} />
              ))}
            </Surface>
          </section>
        )}
      </div>
    )

  return (
    <section className="relative overflow-hidden" style={{ height: 'calc(100vh - 48px)', minHeight: 560 }}>
      <Desert />

      <div className="relative z-10 mx-auto flex h-full max-w-[720px] flex-col items-center px-8 pt-[7vh] text-center">
        {/* A fala da raposa: muda com o que está acontecendo. */}
        <h1 key={line} className="speak mb-2 text-[clamp(26px,3.4vw,38px)] leading-tight font-semibold tracking-[-0.03em]">
          {line}
        </h1>
        <p className="mb-6 text-[14.5px] text-[var(--fg-3)]">
          {clip ? (
            <button type="button" onClick={() => go2(clip)} className="clip-chip inline-flex items-center gap-2 rounded-full bg-[var(--accent-soft)] px-3.5 py-1.5 font-medium text-[var(--accent-text)] hover:brightness-110">
              <Icon name="link" size={14} /> {hostOf(clip)} <span className="opacity-70">· Buscar este link</span>
            </button>
          ) : (
            <>Ou digite o nome de um vídeo ou música, que eu procuro.</>
          )}
        </p>

        <div className="w-full">{field}</div>

        <div className="relative mt-auto mb-[10vh]">
          <Mascot ref={fox} size={196} mood={mood} className="fox-sit text-[var(--fg-3)]" />
        </div>
      </div>

      <Trail jobs={active} onOpen={() => go('queue')} hints={!active.length} quickKey={settings.quickKey} recent={history[0]?.title} />
    </section>
  )
}

function LinkField({
  inputRef,
  text,
  setText,
  onFocus,
  onBlur,
  onSubmit,
  onPaste,
  big,
}: {
  inputRef: React.RefObject<HTMLInputElement | null>
  text: string
  setText: (v: string) => void
  onFocus: () => void
  onBlur: () => void
  onSubmit: (fast: boolean) => void
  onPaste: (text: string) => void
  big: boolean
}) {
  const multi = findLinks(text).length > 1
  const isLink = !!text.trim() && (multi || looksLikeLink(text) || /https?:\/\//i.test(text))
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit(false)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && e.shiftKey && text.trim()) {
          e.preventDefault()
          onSubmit(true)
        }
      }}
    >
      <GlassCard className={`flex items-center gap-2 text-left ${big ? 'h-[60px] rounded-[30px] pr-2 pl-5' : 'h-[50px] rounded-full pr-1.5 pl-4'}`}>
        <Icon name={text.trim() && !isLink ? 'search' : 'link'} size={big ? 19 : 17} className="shrink-0 text-[var(--fg-3)]" />
        <input
          ref={inputRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onFocus={onFocus}
          onBlur={onBlur}
          onPaste={(e) => {
            const pasted = e.clipboardData.getData('text').trim()
            if (pasted && findLinks(pasted).length) onPaste(pasted)
          }}
          spellCheck={false}
          placeholder="Cole um link ou digite o que procura"
          aria-label="Link ou busca"
          className={`h-full min-w-0 flex-1 bg-transparent outline-none placeholder:text-[var(--fg-3)] ${big ? 'text-[16px]' : 'text-[14.5px]'}`}
        />
        {text ? (
          <IconButton icon="x" label="Limpar" onClick={() => setText('')} />
        ) : (
          <Button
            kind="plain"
            size="sm"
            icon="clipboard"
            onClick={async () => {
              const t = await fenec.readClipboard()
              if (t) {
                setText(t)
                onPaste(t)
              }
            }}
          >
            Colar
          </Button>
        )}
        {isLink && !multi && (
          <GlassButton
            size="sm"
            title="Download rápido: direto na pasta, sem capa nem metadados (Shift+Enter)"
            onClick={() => onSubmit(true)}
            icon={<Icon name="zap" size={15} className="shrink-0" />}
            iconPosition="start"
            className="!h-9 !px-3.5 !text-[13px] !font-medium"
          >
            Rápido
          </GlassButton>
        )}
        <GlassButton type="submit" material="tinted" aria-label={isLink ? 'Analisar' : 'Buscar'} disabled={!text.trim()} className={`${big ? 'w-11' : 'w-10'} !px-0 bg-fenec text-white dark:text-fenec-ink`}>
          <Icon name={text.trim() && !isLink ? 'search' : 'arrowRight'} size={18} strokeWidth={2.2} />
        </GlassButton>
      </GlassCard>
    </form>
  )
}

// O deserto: três dunas que andam devagar, um sol que respira e poeira subindo.
// Só transform e opacity (baratos) e nada disso fica atrás do vidro.
function Desert() {
  return (
    <div aria-hidden className="desert pointer-events-none absolute inset-0">
      <div className="desert-sun" />
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
        <span key={i} className="dust" style={{ left: `${8 + i * 12}%`, animationDelay: `${-i * 2.3}s`, animationDuration: `${14 + (i % 3) * 5}s` }} />
      ))}
      {[0, 1, 2].map((i) => (
        <div key={i} className={`dune dune-${i}`}>
          <svg viewBox="0 0 2000 200" preserveAspectRatio="none" className="h-full w-full">
            <path d={DUNES[i]} />
          </svg>
        </div>
      ))}
    </div>
  )
}
const DUNES = [
  'M0 120 C180 60 320 50 500 100 S820 150 1000 120 C1180 60 1320 50 1500 100 S1820 150 2000 120 V200 H0Z',
  'M0 110 C220 150 380 40 560 70 S860 140 1000 110 C1220 150 1380 40 1560 70 S1860 140 2000 110 V200 H0Z',
  'M0 140 C160 100 340 90 520 120 S840 160 1000 140 C1160 100 1340 90 1520 120 S1840 160 2000 140 V200 H0Z',
]

// A trilha: downloads em andamento como pegadas na areia, no pé da cena.
function Trail({ jobs, onOpen, hints, quickKey, recent }: { jobs: ReturnType<typeof useApp>['queue']; onOpen: () => void; hints: boolean; quickKey: string; recent?: string }) {
  return (
    <div className="absolute inset-x-0 bottom-5 z-10 flex justify-center px-8">
      {hints ? (
        <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-[12px] text-[var(--fg-3)]">
          <span>
            <Kbd>Ctrl</Kbd> <Kbd>V</Kbd> cola
          </span>
          <span>
            <Kbd>Shift</Kbd> <Kbd>Enter</Kbd> baixa rápido
          </span>
          {quickKey && (
            <span>
              {keyParts(quickKey).map((k) => (
                <Kbd key={k}>{k}</Kbd>
              ))}{' '}
              abre a barra rápida
            </span>
          )}
          {recent && <span className="max-w-[260px] truncate">Último: {recent}</span>}
        </div>
      ) : (
        <div className="flex max-w-full gap-2 overflow-x-auto">
          {jobs.slice(0, 4).map((j) => {
            const pct = j.progress?.percent ?? 0
            return (
              <button key={j.id} type="button" onClick={onOpen} className="trail-item flex w-[230px] shrink-0 items-center gap-2.5 rounded-2xl bg-[var(--surface)]/85 p-2 pr-3 text-left shadow-[0_6px_20px_rgba(0,0,0,0.12)] backdrop-blur-md">
                <span className="relative grid size-9 shrink-0 place-items-center">
                  <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90">
                    <circle cx="18" cy="18" r="15" fill="none" stroke="var(--fill-2)" strokeWidth="3" />
                    <circle cx="18" cy="18" r="15" fill="none" stroke="#FF8A3D" strokeWidth="3" strokeLinecap="round" strokeDasharray={`${(pct / 100) * 94.2} 94.2`} />
                  </svg>
                  <Icon name={j.fast ? 'zap' : 'download'} size={13} className="text-[var(--accent-text)]" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12.5px] font-medium">{j.title}</span>
                  <span className="block text-[11.5px] text-[var(--fg-3)] tabular-nums">
                    {j.status === 'processing' ? 'Finalizando…' : j.status === 'queued' ? 'Na fila' : `${Math.floor(pct)}%${j.progress?.speed ? ` · ${fmtBytes(j.progress.speed)}/s` : ''}`}
                  </span>
                </span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded-[5px] bg-[var(--fill)] px-1.5 py-px font-sans text-[11px] text-[var(--fg-2)]">{children}</kbd>
}

// Resultados da busca por nome.
function SearchResults({
  state,
  onPick,
  onQuick,
  onRetry,
}: {
  state: { query: string; loading: boolean; results: SearchResult[]; error: string | null }
  onPick: (r: SearchResult) => void
  onQuick: (r: SearchResult) => void
  onRetry: () => void
}) {
  if (state.loading)
    return (
      <Surface className="grid gap-2 p-3">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex items-center gap-3">
            <div className="sk aspect-video w-[120px] rounded-lg" />
            <div className="grid flex-1 gap-2">
              <div className="sk h-3.5 w-[80%]" />
              <div className="sk h-3 w-[40%]" />
            </div>
          </div>
        ))}
      </Surface>
    )
  if (state.error) return <ErrorCard message={state.error} retry={onRetry} />
  if (!state.results.length) return <p className="py-10 text-center text-[var(--fg-3)]">Nada encontrado para “{state.query}”.</p>
  return (
    <div>
      <SectionTitle>Resultados para “{state.query}”</SectionTitle>
      <Surface className="p-1">
        {state.results.map((r, i) => (
          <div key={r.id} className="rise group flex items-center gap-3 rounded-[14px] p-2 hover:bg-[var(--fill)]/60" style={{ animationDelay: `${i * 30}ms` }}>
            <button type="button" onClick={() => onPick(r)} className="relative aspect-video w-[120px] shrink-0 overflow-hidden rounded-lg bg-[var(--fill)]">
              <img src={r.thumbnail} alt="" referrerPolicy="no-referrer" loading="lazy" className="size-full object-cover" />
              {r.duration && <span className="absolute right-1 bottom-1 rounded bg-black/70 px-1 text-[10.5px] font-semibold text-white tabular-nums">{fmtDuration(r.duration)}</span>}
            </button>
            <button type="button" onClick={() => onPick(r)} className="min-w-0 flex-1 text-left">
              <div className="line-clamp-2 text-[13.5px] font-medium">{r.title}</div>
              <div className="mt-0.5 truncate text-[12px] text-[var(--fg-3)]">{[r.uploader, r.views ? `${compact(r.views)} visualizações` : ''].filter(Boolean).join(' · ')}</div>
            </button>
            <div className="flex shrink-0 gap-1 opacity-60 group-hover:opacity-100">
              <IconButton icon="zap" label="Download rápido" onClick={() => onQuick(r)} />
              <IconButton icon="arrowRight" label="Ver opções" onClick={() => onPick(r)} />
            </div>
          </div>
        ))}
      </Surface>
    </div>
  )
}
const compact = (n: number) => new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 }).format(n)

// Vários links colados de uma vez.
function Batch({ links, onCancel }: { links: string[]; onCancel: () => void }) {
  const { quick, go, settings } = useApp()
  const [mode, setMode] = useState<Mode>(settings.defaultMode)
  const [sending, setSending] = useState(false)
  return (
    <Surface className="rise p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <div className="text-[15px] font-semibold">{links.length} links</div>
          <div className="text-[12.5px] text-[var(--fg-3)]">Baixa todos direto na pasta, no modo rápido.</div>
        </div>
        <Segmented<Mode>
          label="Tipo"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'video', label: 'Vídeo', icon: 'film' },
            { value: 'audio', label: 'Áudio', icon: 'music' },
          ]}
        />
      </div>
      <div className="mb-4 max-h-56 overflow-y-auto rounded-xl bg-[var(--fill)]/50 p-1.5">
        {links.map((l, i) => (
          <div key={l} className="flex items-center gap-2.5 px-2 py-1.5 text-[12.5px]">
            <span className="w-5 text-right text-[var(--fg-3)] tabular-nums">{i + 1}</span>
            <span className="min-w-0 flex-1 truncate">{l}</span>
            <span className="shrink-0 text-[var(--fg-3)]">{hostOf(l)}</span>
          </div>
        ))}
      </div>
      <div className="flex justify-end gap-2">
        <Button onClick={onCancel}>Cancelar</Button>
        <Button
          kind="prominent"
          icon="download"
          disabled={sending}
          onClick={async () => {
            setSending(true)
            for (const l of links) await fenec.quick(l, mode)
            notify.success(`${links.length} downloads na fila`, { action: { label: 'Ver', onAction: () => go('queue') } })
            onCancel()
          }}
        >
          Baixar todos
        </Button>
      </div>
    </Surface>
  )
}

function Skeleton({ onQuick }: { onQuick: () => void }) {
  // Se a análise demorar, dá para pular direto para o download rápido.
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 2500)
    return () => clearTimeout(t)
  }, [])
  return (
    <div className="grid gap-3">
      <Surface className="flex gap-4 p-4">
        {/* Enquanto lê o link, a raposa fica de orelhas em pé, escutando. */}
        <div className="sk grid aspect-video w-[200px] shrink-0 place-items-center rounded-xl">
          <Mascot size={44} mood="listening" />
        </div>
        <div className="grid flex-1 content-center gap-2.5">
          <div className="sk h-4 w-[85%]" />
          <div className="sk h-4 w-[55%]" />
          <div className="sk mt-1.5 h-3 w-[30%]" />
        </div>
      </Surface>
      {slow && (
        <div className="rise flex items-center justify-center gap-3 text-[13px] text-[var(--fg-3)]">
          Demorando? Baixe direto na pasta, sem escolher opções.
          <Button icon="zap" size="sm" onClick={onQuick}>
            Download rápido
          </Button>
        </div>
      )}
    </div>
  )
}

function ErrorCard({ message, retry }: { message: string; retry: () => void }) {
  return (
    <Surface className="rise flex items-start gap-3 p-4">
      <Icon name="alert" size={20} className="mt-0.5 shrink-0 text-red-500" />
      <div className="flex-1">
        <b className="font-semibold">Não foi possível ler esse link</b>
        <p className="mt-0.5 text-[13px] break-words text-[var(--fg-2)] select-text">{message}</p>
      </div>
      <Button icon="retry" onClick={retry}>
        Tentar de novo
      </Button>
    </Surface>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-6 px-4 py-3">
      <span className="text-[13.5px] text-[var(--fg-2)]">{label}</span>
      {children}
    </div>
  )
}

const validTime = (v: string) => !v || /^(\d{1,2}:)?\d{1,2}:\d{2}(\.\d+)?$|^\d+(\.\d+)?$/.test(v)

function MediaCard({ info }: { info: MediaInfo }) {
  const { settings, save, setHome, go } = useApp()
  const [o, setO] = useState<Opts>(() => {
    let quality = settings.videoQuality || 'best'
    if (quality !== 'best' && info.heights.length && !info.heights.some((h) => h <= Number(quality))) quality = 'best'
    return {
      mode: settings.defaultMode === 'audio' ? 'audio' : 'video',
      quality,
      videoFormat: settings.videoFormat || 'mp4',
      audioFormat: settings.audioFormat || 'mp3',
      subtitles: settings.subtitles,
      embedThumbnail: settings.embedThumbnail,
      sponsorblock: settings.sponsorblock,
      trim: false,
      trimStart: '',
      trimEnd: '',
      items: '',
    }
  })
  const set = (patch: Partial<Opts>) => setO((p) => ({ ...p, ...patch }))
  const [more, setMore] = useState(() => o.subtitles || o.sponsorblock)
  const extras = [o.embedThumbnail && 'Capa', o.subtitles && !(o.mode === 'audio') && 'Legendas', o.sponsorblock && 'Sem patrocínios', o.trim && 'Corte'].filter(Boolean) as string[]
  const isAudio = o.mode === 'audio'
  const heights = info.heights.length ? ALL_HEIGHTS.filter((h) => h <= info.heights[0] + 10) : ALL_HEIGHTS
  const tag = info.isPlaylist ? `${info.count} itens` : fmtDuration(info.duration)

  const download = async () => {
    if (o.trim && (!validTime(o.trimStart) || !validTime(o.trimEnd))) {
      notify.error('Tempo inválido', { description: 'Use o formato 1:30 ou 0:01:30 para o corte.' })
      return
    }
    await fenec.add({
      url: info.url,
      title: info.title,
      thumbnail: info.thumbnail,
      uploader: info.uploader,
      site: info.site,
      duration: info.duration,
      isPlaylist: info.isPlaylist,
      count: info.count,
      items: info.isPlaylist ? o.items : '',
      mode: o.mode,
      quality: isAudio ? null : o.quality,
      format: isAudio ? o.audioFormat : o.videoFormat,
      subtitles: !isAudio && o.subtitles,
      embedThumbnail: o.embedThumbnail,
      sponsorblock: o.sponsorblock,
      trimStart: o.trim ? o.trimStart : '',
      trimEnd: o.trim ? o.trimEnd : '',
    })
    notify('Adicionado à fila', { description: info.title, action: { label: 'Ver', onAction: () => go('queue') } })
    setHome({ url: '', loading: false, info: null, error: null })
  }

  return (
    <div className="rise grid gap-3">
      <Surface className="flex gap-4 p-4">
        <div className="relative aspect-video w-[200px] shrink-0 overflow-hidden rounded-xl bg-[var(--fill)]">
          {info.thumbnail && <img src={info.thumbnail} alt="" referrerPolicy="no-referrer" className="size-full object-cover" />}
          {tag && <span className="absolute right-1.5 bottom-1.5 rounded-md bg-black/70 px-1.5 py-0.5 text-[11px] font-semibold text-white tabular-nums">{tag}</span>}
        </div>
        <div className="flex min-w-0 flex-col justify-center gap-1">
          <h2 className="line-clamp-2 text-[16px] font-semibold tracking-[-0.01em] select-text">{info.title}</h2>
          <div className="text-[13px] text-[var(--fg-3)]">{[info.uploader, info.site, info.isPlaylist ? 'Playlist' : ''].filter(Boolean).join(' · ')}</div>
        </div>
      </Surface>

      <Surface className="divide-y divide-[var(--line)]">
        <Field label="Tipo">
          <Segmented<Mode>
            label="Tipo"
            value={o.mode}
            onChange={(mode) => set({ mode })}
            options={[
              { value: 'video', label: 'Vídeo', icon: 'film' },
              { value: 'audio', label: 'Áudio', icon: 'music' },
            ]}
          />
        </Field>
        <Field label="Formato">
          <Segmented<string>
            label="Formato"
            value={isAudio ? o.audioFormat : o.videoFormat}
            onChange={(f) => set(isAudio ? { audioFormat: f } : { videoFormat: f })}
            options={(isAudio ? AUDIO_FORMATS : VIDEO_FORMATS).map((f) => ({ value: f, label: f.toUpperCase() }))}
          />
        </Field>
        {!isAudio && (
          <Field label="Qualidade">
            <Segmented<string>
              label="Qualidade"
              value={o.quality}
              onChange={(quality) => set({ quality })}
              options={[
                { value: 'best', label: 'Máxima' },
                ...heights.map((h) => ({ value: String(h), label: qualityBadge(h) && h >= 1440 ? qualityBadge(h) : `${h}p` })),
              ]}
            />
          </Field>
        )}
        {/* Painel que cresce e revela as opções extras (desfoque some ao abrir). */}
        <div>
          <button type="button" onClick={() => setMore((m) => !m)} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left">
            <span className="text-[13.5px] text-[var(--fg-2)]">Mais opções</span>
            <span className="flex min-w-0 items-center gap-1.5">
              {!more &&
                extras.map((e) => (
                  <span key={e} className="truncate rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[11.5px] font-medium text-[var(--accent-text)]">
                    {e}
                  </span>
                ))}
              <Icon name="chevronDown" size={16} className={`shrink-0 text-[var(--fg-3)] transition-transform duration-300 ${more ? 'rotate-180' : ''}`} />
            </span>
          </button>
          <div className={`reveal ${more ? 'reveal-open' : ''}`}>
            <div className="min-h-0 overflow-hidden">
              <div className="flex flex-wrap gap-2 px-4 pb-3">
                <Toggle on={o.embedThumbnail} icon="image" label="Capa e metadados" onClick={() => set({ embedThumbnail: !o.embedThumbnail })} />
                {!isAudio && <Toggle on={o.subtitles} icon="captions" label="Legendas" onClick={() => set({ subtitles: !o.subtitles })} />}
                <Toggle on={o.sponsorblock} icon="zap" label="Pular patrocínios" onClick={() => set({ sponsorblock: !o.sponsorblock })} />
                {!info.isPlaylist && <Toggle on={o.trim} icon="scissors" label="Cortar trecho" onClick={() => set({ trim: !o.trim })} />}
              </div>
              {o.trim && !info.isPlaylist && (
                <div className="flex items-center gap-2.5 px-4 py-3 text-[13px] text-[var(--fg-2)]">
                  Baixar de
                  <TimeInput value={o.trimStart} placeholder="0:00" onChange={(trimStart) => set({ trimStart })} />
                  até
                  <TimeInput value={o.trimEnd} placeholder={fmtDuration(info.duration) || 'fim'} onChange={(trimEnd) => set({ trimEnd })} />
                </div>
              )}
            </div>
          </div>
        </div>
        {info.isPlaylist && (
          <div className="px-4 py-3">
            <input
              value={o.items}
              onChange={(e) => set({ items: e.target.value.trim() })}
              placeholder="Itens: todos (ex.: 1-5,8)"
              className="mb-2.5 h-8 w-60 rounded-full bg-[var(--fill)] px-3.5 text-[13px] outline-none focus:ring-2 focus:ring-fenec/50"
            />
            <div className="max-h-44 overflow-y-auto rounded-xl bg-[var(--fill)]/50">
              {info.entries.map((e) => (
                <div key={e.index} className="flex gap-3 px-3 py-1.5 text-[13px] text-[var(--fg-2)]">
                  <b className="w-6 font-medium text-[var(--fg-3)] tabular-nums">{e.index}</b>
                  <span className="min-w-0 flex-1 truncate">{e.title}</span>
                  <span className="text-[var(--fg-3)] tabular-nums">{fmtDuration(e.duration)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </Surface>

      {/* Barra de ação flutuante, de vidro, como as barras de ferramentas da Apple.
          Vai direto para o <body>: um ancestral animado prenderia o position: fixed. */}
      {createPortal(
      <div className="pointer-events-none fixed inset-x-0 bottom-5 z-30 flex justify-center">
        <GlassCard className="rise pointer-events-auto flex max-w-[640px] items-center gap-2 rounded-full p-1.5 pl-2">
          <Button
            kind="plain"
            icon="folder"
            title="Alterar pasta de destino"
            className="max-w-[340px] !justify-start"
            onClick={async () => {
              const f = await fenec.pickFolder()
              if (f) await save({ folder: f })
            }}
          >
            <span className="truncate [direction:rtl]">{settings.folder}</span>
          </Button>
          <Button kind="prominent" size="lg" icon="download" onClick={download}>
            {info.isPlaylist ? 'Baixar playlist' : 'Baixar'}
          </Button>
        </GlassCard>
      </div>,
        document.body,
      )}
    </div>
  )
}

function TimeInput({ value, placeholder, onChange }: { value: string; placeholder: string; onChange: (v: string) => void }) {
  return (
    <input
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value.trim())}
      className={`h-8 w-24 rounded-full bg-[var(--fill)] text-center font-mono text-[13px] outline-none focus:ring-2 ${validTime(value) ? 'focus:ring-fenec/50' : 'ring-2 ring-red-500'}`}
    />
  )
}
