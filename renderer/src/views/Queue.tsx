import { GlassButton } from '@/components/liquid-glass/glass-button'
import { GlassCard } from '@/components/liquid-glass/glass-card'
import { fenec, type Job } from '../api'
import { Empty, PageHead, ProgressBar, useApp } from '../App'
import { fmtBytes, fmtDuration } from '../format'
import { Icon, type IconName } from '../icons'

const STATUS: Record<Job['status'], string> = {
  queued: 'Na fila',
  downloading: 'Baixando',
  processing: 'Finalizando',
  paused: 'Pausado',
  error: 'Erro',
  done: 'Concluído',
}

const STATUS_COLOR: Partial<Record<Job['status'], string>> = {
  downloading: 'text-[var(--accent-text)]',
  processing: 'text-[var(--accent-text)]',
  done: 'text-emerald-600 dark:text-emerald-400',
  error: 'text-red-600 dark:text-red-400',
}

function details(job: Job): string[] {
  const p = job.progress
  if (job.status === 'downloading' && p) {
    return [
      p.percent != null ? `${Math.floor(p.percent)}%` : '',
      p.count > 1 ? `Item ${p.index || 1} de ${p.count}` : '',
      p.speed ? `${fmtBytes(p.speed)}/s` : '',
      p.eta ? `${fmtDuration(p.eta)} restantes` : p.total ? fmtBytes(p.total) : '',
    ].filter(Boolean)
  }
  if (job.status === 'done') return [job.isPlaylist ? `${job.files?.length ?? 0} arquivos` : job.format.toUpperCase()]
  if (job.status === 'error') return [job.error ?? '']
  return [job.mode === 'audio' ? `Áudio ${job.format.toUpperCase()}` : `Vídeo ${job.quality === 'best' ? 'máx.' : `${job.quality}p`}`]
}

export function RowAction({ icon, label, onClick, danger }: { icon: IconName; label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button
      onClick={onClick}
      title={label}
      aria-label={label}
      className={`grid size-9 place-items-center rounded-full text-[var(--fg-2)] transition-colors hover:bg-black/5 dark:hover:bg-white/10 ${danger ? 'hover:text-red-500' : 'hover:text-[var(--fg)]'}`}
    >
      <Icon name={icon} size={17} />
    </button>
  )
}

export function Thumb({ src, className = 'w-[112px]' }: { src: string | null; className?: string }) {
  return (
    <div className={`aspect-video shrink-0 overflow-hidden rounded-xl bg-black/10 dark:bg-white/5 ${className}`}>
      {src && <img src={src} alt="" referrerPolicy="no-referrer" loading="lazy" className="size-full object-cover" />}
    </div>
  )
}

export function JobRow({ job }: { job: Job }) {
  const p = job.progress
  const indeterminate = job.status === 'processing' || (job.status === 'downloading' && p?.percent == null)
  const showBar = ['downloading', 'processing', 'paused', 'queued'].includes(job.status)

  return (
    <div className="group flex items-center gap-3.5 rounded-[18px] p-2.5 pr-3 transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.04]">
      <Thumb src={job.thumbnail} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="truncate font-medium" title={job.title}>
          {job.title}
        </div>
        <div className="flex min-w-0 items-center gap-1.5 text-[12.5px] text-[var(--fg-3)] tabular-nums">
          <span className={`shrink-0 font-semibold ${STATUS_COLOR[job.status] ?? ''}`}>{STATUS[job.status]}</span>
          {details(job).map((d, i) => (
            <span key={i} className="flex min-w-0 items-center gap-1.5">
              <span className="size-[3px] shrink-0 rounded-full bg-current opacity-60" />
              <span className="truncate">{d}</span>
            </span>
          ))}
        </div>
        {showBar && (
          <div className="mt-1">
            <ProgressBar value={job.status === 'queued' ? 0 : p?.percent} indeterminate={indeterminate} />
          </div>
        )}
      </div>
      <div className="flex gap-0.5 opacity-60 transition-opacity group-hover:opacity-100">
        {['downloading', 'queued'].includes(job.status) && <RowAction icon="pause" label="Pausar" onClick={() => fenec.pause(job.id)} />}
        {job.status === 'paused' && <RowAction icon="play" label="Continuar" onClick={() => fenec.resume(job.id)} />}
        {job.status === 'error' && <RowAction icon="retry" label="Tentar de novo" onClick={() => fenec.resume(job.id)} />}
        {job.status === 'done' && <RowAction icon="folder" label="Mostrar na pasta" onClick={() => fenec.reveal(job.files?.[job.files.length - 1])} />}
        <RowAction icon="x" label="Remover" danger onClick={() => fenec.remove(job.id)} />
      </div>
    </div>
  )
}

export function Queue() {
  const { queue, go } = useApp()
  const active = queue.filter((j) => ['downloading', 'processing'].includes(j.status)).length
  const finished = queue.some((j) => ['done', 'error'].includes(j.status))

  return (
    <div className="mx-auto max-w-[760px]">
      <PageHead title="Downloads" sub={queue.length ? `${active} ativo${active === 1 ? '' : 's'} · ${queue.length} no total` : 'Nada por aqui ainda'}>
        {finished && (
          <GlassButton size="sm" onClick={() => fenec.clearFinished()}>
            Limpar concluídos
          </GlassButton>
        )}
      </PageHead>
      {queue.length ? (
        <GlassCard className="rounded-[24px] p-1.5">
          {queue.map((j) => (
            <JobRow key={j.id} job={j} />
          ))}
        </GlassCard>
      ) : (
        <Empty title="Fila vazia" text="Cole um link na tela inicial para começar.">
          <GlassButton material="tinted" size="lg" icon={<Icon name="download" />} iconPosition="start" className="bg-fenec text-fenec-ink" onClick={() => go('home')}>
            Novo download
          </GlassButton>
        </Empty>
      )}
    </div>
  )
}
