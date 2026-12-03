import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

import { GlassCard } from '@/components/liquid-glass/glass-card'
import { GlassButton } from '@/components/liquid-glass/glass-button'
import { fenec, type MediaInfo, type Mode } from '../api'
import { NavRow, notify, useApp } from '../App'
import { fmtDuration, qualityBadge } from '../format'
import { Icon } from '../icons'
import { FoxLogo } from '../components/FoxLogo'
import { Button, IconButton, Segmented, SectionTitle, Surface, Toggle } from '../ui'
import { JobRow } from './Queue'

const SITES = ['YouTube', 'Instagram', 'TikTok', 'X', 'Vimeo', 'SoundCloud', 'Twitch', 'Reddit', '+1.800']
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

export function Home() {
  const { home, analyze, quick, queue, go } = useApp()
  const [text, setText] = useState(home.url)
  const input = useRef<HTMLInputElement>(null)
  const busy = home.loading || !!home.info || !!home.error

  useEffect(() => {
    setText(home.url)
  }, [home.url])
  useEffect(() => {
    input.current?.focus()
  }, [])

  const active = queue.filter((j) => j.status !== 'done').slice(0, 3)

  return (
    <div className="mx-auto max-w-[720px]">
      <div className={`text-center ${busy ? 'pt-2 pb-4' : 'pt-[9vh] pb-7'}`}>
        {!busy && (
          <div className="rise">
            {/* Na tela inicial ela mexe uma orelha de vez em quando, sozinha. */}
            <FoxLogo size={56} idle className="mx-auto mb-5" />
            <h1 className="mb-2 text-[30px] leading-tight font-semibold tracking-[-0.03em]">
              Cole o link. <span className="text-fenec">O Fenec busca.</span>
            </h1>
            <p className="mb-7 text-[15px] text-[var(--fg-3)]">Vídeos e músicas de mais de mil sites, na qualidade que você escolher.</p>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault()
            analyze(text)
          }}
          onKeyDown={(e) => {
            // Shift+Enter: download rápido, sem abrir as opções.
            if (e.key === 'Enter' && e.shiftKey && text.trim()) {
              e.preventDefault()
              quick(text).then((ok) => ok && setText(''))
            }
          }}
        >
          <GlassCard className="flex h-[52px] items-center gap-2 rounded-full pr-1.5 pl-4 text-left">
          <Icon name="link" size={18} className="shrink-0 text-[var(--fg-3)]" />
          <input
            ref={input}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onPaste={(e) => {
              const pasted = e.clipboardData.getData('text').trim()
              if (pasted) setTimeout(() => analyze(pasted), 0)
            }}
            spellCheck={false}
            placeholder="Cole aqui o link do vídeo ou música"
            aria-label="Link do vídeo ou música"
            className="h-full min-w-0 flex-1 bg-transparent text-[14.5px] outline-none placeholder:text-[var(--fg-3)]"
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
                if (t) analyze(t)
              }}
            >
              Colar
            </Button>
          )}
          {text.trim() && (
            <GlassButton
              size="sm"
              title="Download rápido: direto na pasta, sem capa nem metadados (Shift+Enter)"
              onClick={() => quick(text).then((ok) => ok && setText(''))}
              icon={<Icon name="zap" size={15} className="shrink-0" />}
              iconPosition="start"
              className="!h-9 !px-3.5 !text-[13px] !font-medium"
            >
              Rápido
            </GlassButton>
          )}
          <GlassButton type="submit" material="tinted" aria-label="Analisar" disabled={!text.trim()} className="w-10 !px-0 bg-fenec text-white dark:text-fenec-ink">
            <Icon name="arrowRight" size={18} strokeWidth={2.2} />
          </GlassButton>
          </GlassCard>
        </form>

        <NavRow className="rise mt-5" />

        {!busy && (
          <div className="rise mt-7 flex flex-wrap justify-center gap-1.5 opacity-80">
            {SITES.map((s) => (
              <span key={s} className="rounded-full bg-[var(--fill)] px-2.5 py-1 text-xs text-[var(--fg-2)]">
                {s}
              </span>
            ))}
          </div>
        )}
      </div>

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
            {active.map((j) => (
              <JobRow key={j.id} job={j} />
            ))}
          </Surface>
        </section>
      )}
    </div>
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
          <FoxLogo size={44} listening />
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
        <div className="flex flex-wrap gap-2 px-4 py-3">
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
