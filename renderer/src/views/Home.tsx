import { useEffect, useRef, useState } from 'react'

import { GlassButton } from '@/components/liquid-glass/glass-button'
import { GlassCard } from '@/components/liquid-glass/glass-card'
import { GlassTabs } from '@/components/liquid-glass/glass-tabs'
import { fenec, type MediaInfo, type Mode } from '../api'
import { notify, useApp } from '../App'
import { fmtDuration, qualityBadge } from '../format'
import { Icon, type IconName } from '../icons'
import { JobRow } from './Queue'

const SITES = ['YouTube', 'Instagram', 'TikTok', 'X', 'Vimeo', 'SoundCloud', 'Twitch', 'Reddit', '+1.800']
const VIDEO_FORMATS = ['mp4', 'mkv', 'webm']
const AUDIO_FORMATS = ['mp3', 'm4a', 'opus', 'flac', 'wav']
export const ALL_HEIGHTS = [2160, 1440, 1080, 720, 480, 360]
const LENS = 'bg-fenec dark:bg-fenec'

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
  const { home, analyze, queue } = useApp()
  const [text, setText] = useState(home.url)
  const input = useRef<HTMLInputElement>(null)
  const busy = home.loading || !!home.info || !!home.error

  useEffect(() => setText(home.url), [home.url])
  useEffect(() => input.current?.focus(), [])

  const active = queue.filter((j) => j.status !== 'done').slice(0, 3)

  return (
    <div className="mx-auto max-w-[760px]">
      <div className={`text-center transition-[padding] duration-500 ease-out ${busy ? 'pt-1 pb-5' : 'pt-[8vh] pb-8'}`}>
        {!busy && (
          <div className="rise">
            <img src="assets/logo.svg" alt="" className="mx-auto mb-5 size-16 drop-shadow-[0_10px_30px_rgba(255,138,61,0.25)]" />
            <h1 className="mb-2 text-[34px] leading-tight font-bold tracking-[-0.035em]">
              Cole o link. <span className="bg-gradient-to-b from-fenec-2 to-fenec bg-clip-text text-transparent">O Fenec busca.</span>
            </h1>
            <p className="mb-8 text-[15px] text-[var(--fg-3)]">Vídeos e músicas de mais de mil sites, na qualidade que você escolher.</p>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault()
            analyze(text)
          }}
        >
          <GlassCard className="flex h-16 items-center gap-2 rounded-[22px] pr-2 pl-5 text-left">
            <Icon name="link" size={20} className="shrink-0 text-[var(--fg-3)]" />
            <input
              ref={input}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onPaste={(e) => {
                const pasted = e.clipboardData.getData('text').trim()
                if (pasted) setTimeout(() => analyze(pasted), 0)
              }}
              spellCheck={false}
              placeholder="https://…"
              aria-label="Link do vídeo ou música"
              className="h-full min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-[var(--fg-3)]"
            />
            <GlassButton
              size="sm"
              icon={<Icon name="clipboard" />}
              iconPosition="start"
              onClick={async () => {
                const t = await fenec.readClipboard()
                if (t) analyze(t)
              }}
            >
              Colar
            </GlassButton>
            <GlassButton type="submit" material="tinted" size="lg" aria-label="Analisar" disabled={!text.trim()} className="w-12 !px-0 bg-fenec text-fenec-ink">
              <Icon name="arrowRight" size={20} />
            </GlassButton>
          </GlassCard>
        </form>

        {!busy && (
          <div className="rise mt-5 flex flex-wrap justify-center gap-1.5">
            {SITES.map((s) => (
              <span key={s} className="rounded-full border border-[var(--line)] px-2.5 py-1 text-xs text-[var(--fg-3)]">
                {s}
              </span>
            ))}
          </div>
        )}
      </div>

      {home.loading && <Skeleton />}
      {home.error && <ErrorCard message={home.error} retry={() => analyze(home.url)} />}
      {home.info && <MediaCard key={home.info.url} info={home.info} />}

      {active.length > 0 && (
        <section className="mt-8">
          <SectionLabel label="Em andamento" />
          <GlassCard className="rounded-[22px] p-1.5">
            {active.map((j) => (
              <JobRow key={j.id} job={j} />
            ))}
          </GlassCard>
        </section>
      )}
    </div>
  )
}

function SectionLabel({ label }: { label: string }) {
  const { go } = useApp()
  return (
    <div className="mb-2.5 flex items-center justify-between px-1 text-xs font-semibold tracking-[0.06em] text-[var(--fg-3)] uppercase">
      {label}
      <button onClick={() => go('queue')} className="text-[12.5px] font-medium tracking-normal normal-case hover:text-[var(--accent-text)]">
        Ver tudo
      </button>
    </div>
  )
}

function Skeleton() {
  return (
    <GlassCard className="flex gap-5 rounded-[24px] p-5">
      <div className="sk aspect-video w-[200px] shrink-0 rounded-[14px]" />
      <div className="grid flex-1 content-center gap-2.5">
        <div className="sk h-[18px] w-[85%]" />
        <div className="sk h-[18px] w-[55%]" />
        <div className="sk mt-1.5 h-3 w-[30%]" />
      </div>
    </GlassCard>
  )
}

function ErrorCard({ message, retry }: { message: string; retry: () => void }) {
  return (
    <GlassCard className="rise flex items-start gap-3 rounded-[22px] p-5">
      <Icon name="alert" size={20} className="mt-0.5 shrink-0 text-red-500" />
      <div className="flex-1">
        <b className="font-semibold">Não foi possível ler esse link</b>
        <p className="mt-0.5 text-[13px] break-words text-[var(--fg-2)] select-text">{message}</p>
      </div>
      <GlassButton size="sm" icon={<Icon name="retry" />} iconPosition="start" onClick={retry}>
        Tentar de novo
      </GlassButton>
    </GlassCard>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-2 text-[11px] font-semibold tracking-[0.08em] text-[var(--fg-3)] uppercase">{label}</div>
      {children}
    </div>
  )
}

function Toggle({ on, icon, label, onClick }: { on: boolean; icon: IconName; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`inline-flex h-9 items-center gap-2 rounded-full pr-3.5 pl-3 text-[13px] font-medium transition-all duration-200 outline-none focus-visible:ring-2 focus-visible:ring-fenec ${
        on ? 'bg-[var(--fg)] text-[var(--bg)]' : 'bg-black/[0.05] text-[var(--fg-2)] hover:text-[var(--fg)] dark:bg-white/[0.08]'
      }`}
    >
      <Icon name={on ? 'check' : icon} size={15} />
      {label}
    </button>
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
    <GlassCard className="rise overflow-hidden rounded-[26px]">
      <div className="flex gap-5 p-5">
        <div className="relative aspect-video w-[220px] shrink-0 overflow-hidden rounded-[16px] bg-black/10 dark:bg-white/5">
          {info.thumbnail && <img src={info.thumbnail} alt="" referrerPolicy="no-referrer" className="size-full object-cover" />}
          {tag && <span className="absolute right-1.5 bottom-1.5 rounded-md bg-black/70 px-1.5 py-0.5 text-[11px] font-semibold text-white tabular-nums">{tag}</span>}
        </div>
        <div className="flex min-w-0 flex-col justify-center gap-1.5">
          <h2 className="line-clamp-2 text-[17px] font-semibold tracking-[-0.01em] select-text">{info.title}</h2>
          <div className="flex flex-wrap items-center gap-1.5 text-[13px] text-[var(--fg-3)]">
            {[info.uploader, info.site, info.isPlaylist ? 'Playlist' : ''].filter(Boolean).join(' · ')}
          </div>
        </div>
      </div>

      <div className="grid gap-5 px-5 pb-5">
        <div className="flex flex-wrap gap-x-8 gap-y-5">
          <Field label="Tipo">
            <GlassTabs<Mode>
              aria-label="Tipo"
              size="lg"
              value={o.mode}
              onValueChange={(mode) => set({ mode })}
              highlightClassName={LENS}
              options={[
                { value: 'video', label: 'Vídeo', icon: <Icon name="film" /> },
                { value: 'audio', label: 'Áudio', icon: <Icon name="music" /> },
              ]}
            />
          </Field>
          <Field label="Formato">
            <GlassTabs<string>
              key={o.mode}
              aria-label="Formato"
              size="lg"
              value={isAudio ? o.audioFormat : o.videoFormat}
              onValueChange={(f) => set(isAudio ? { audioFormat: f } : { videoFormat: f })}
              highlightClassName={LENS}
              options={(isAudio ? AUDIO_FORMATS : VIDEO_FORMATS).map((f) => ({ value: f, label: f.toUpperCase() }))}
            />
          </Field>
        </div>

        {!isAudio && (
          <Field label="Qualidade">
            <GlassTabs<string>
              aria-label="Qualidade"
              size="lg"
              value={o.quality}
              onValueChange={(quality) => set({ quality })}
              highlightClassName={LENS}
              options={[
                { value: 'best', label: 'Máxima' },
                ...heights.map((h) => {
                  const b = qualityBadge(h)
                  return { value: String(h), label: b ? `${h}p · ${b}` : `${h}p` }
                }),
              ]}
            />
          </Field>
        )}

        <Field label="Extras">
          <div className="flex flex-wrap gap-2">
            <Toggle on={o.embedThumbnail} icon="image" label="Capa e metadados" onClick={() => set({ embedThumbnail: !o.embedThumbnail })} />
            {!isAudio && <Toggle on={o.subtitles} icon="captions" label="Legendas" onClick={() => set({ subtitles: !o.subtitles })} />}
            <Toggle on={o.sponsorblock} icon="zap" label="Pular patrocínios" onClick={() => set({ sponsorblock: !o.sponsorblock })} />
            {!info.isPlaylist && <Toggle on={o.trim} icon="scissors" label="Cortar trecho" onClick={() => set({ trim: !o.trim })} />}
          </div>
        </Field>

        {o.trim && !info.isPlaylist && (
          <div className="rise flex items-center gap-2.5 text-[13px] text-[var(--fg-3)]">
            De
            <TimeInput value={o.trimStart} placeholder="0:00" onChange={(trimStart) => set({ trimStart })} />
            até
            <TimeInput value={o.trimEnd} placeholder={fmtDuration(info.duration) || 'fim'} onChange={(trimEnd) => set({ trimEnd })} />
          </div>
        )}

        {info.isPlaylist && (
          <Field label="Itens da playlist">
            <input
              value={o.items}
              onChange={(e) => set({ items: e.target.value.trim() })}
              placeholder="Todos (ex.: 1-5,8)"
              className="mb-2.5 h-10 w-60 rounded-full border border-[var(--line)] bg-transparent px-4 outline-none focus:border-fenec"
            />
            <div className="max-h-44 overflow-y-auto rounded-2xl border border-[var(--line)]">
              {info.entries.map((e) => (
                <div key={e.index} className="flex gap-3 border-b border-[var(--line)] px-3.5 py-2 text-[13px] text-[var(--fg-2)] last:border-0">
                  <b className="w-6 font-medium text-[var(--fg-3)] tabular-nums">{e.index}</b>
                  <span className="min-w-0 flex-1 truncate">{e.title}</span>
                  <span className="text-[var(--fg-3)] tabular-nums">{fmtDuration(e.duration)}</span>
                </div>
              ))}
            </div>
          </Field>
        )}
      </div>

      <footer className="flex items-center justify-between gap-3 border-t border-[var(--line)] px-5 py-3.5">
        <button
          onClick={async () => {
            const f = await fenec.pickFolder()
            if (f) await save({ folder: f })
          }}
          title="Alterar pasta de destino"
          className="-ml-2.5 flex min-w-0 items-center gap-2 rounded-full px-2.5 py-1.5 text-[13px] text-[var(--fg-2)] hover:bg-black/5 hover:text-[var(--fg)] dark:hover:bg-white/10"
        >
          <Icon name="folder" size={16} className="shrink-0" />
          <span className="truncate [direction:rtl]">{settings.folder}</span>
        </button>
        <GlassButton material="tinted" size="lg" icon={<Icon name="download" />} iconPosition="start" onClick={download} className="bg-fenec text-fenec-ink">
          {info.isPlaylist ? 'Baixar playlist' : 'Baixar'}
        </GlassButton>
      </footer>
    </GlassCard>
  )
}

function TimeInput({ value, placeholder, onChange }: { value: string; placeholder: string; onChange: (v: string) => void }) {
  return (
    <input
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value.trim())}
      className={`h-9 w-24 rounded-full border bg-transparent text-center font-mono text-[13px] outline-none focus:border-fenec ${validTime(value) ? 'border-[var(--line)]' : 'border-red-500'}`}
    />
  )
}
