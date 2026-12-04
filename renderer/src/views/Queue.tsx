import { memo, useState } from 'react'

import { fenec, type Job } from '../api'
import { Empty, PageHead, useApp } from '../App'
import { fmtBytes, fmtDuration } from '../format'
import { Icon } from '../icons'
import { Button, DitherThumb, IconButton, ProgressBar, Surface } from '../ui'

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
  if (job.status === 'done') {
    // O tipo real do arquivo salvo (um site só de áudio pode entregar .m4a mesmo pedindo vídeo).
    const ext = job.files?.length ? /\.([a-z0-9]+)$/i.exec(job.files[job.files.length - 1])?.[1] : null
    return [job.isPlaylist ? `${job.files?.length ?? 0} arquivos` : (ext || job.format).toUpperCase()]
  }
  if (job.status === 'error') return [job.error ?? '']
  return [job.mode === 'audio' ? `Áudio ${job.format.toUpperCase()}` : `Vídeo ${job.quality === 'best' ? 'máx.' : `${job.quality}p`}`]
}

export const Thumb = memo(function Thumb({ src }: { src: string | null }) {
  return (
    <div className="aspect-video w-[96px] shrink-0 overflow-hidden rounded-lg bg-[var(--fill)]">
      {src && <img src={src} alt="" referrerPolicy="no-referrer" loading="lazy" decoding="async" className="size-full object-cover" />}
    </div>
  )
})

// memo: durante um download só a linha que mudou é redesenhada.
export const JobRow = memo(function JobRow({ job }: { job: Job }) {
  const [hover, setHover] = useState(false)
  const p = job.progress
  const indeterminate = job.status === 'processing' || (job.status === 'downloading' && p?.percent == null)
  const showBar = ['downloading', 'processing', 'paused', 'queued'].includes(job.status)

  return (
    <div
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      className="group flex items-center gap-3 rounded-[14px] p-2 pr-2.5 transition-colors hover:bg-[var(--fill)]/60"
    >
      {/* A miniatura revela conforme baixa: pontilhado → imagem nítida. */}
      <DitherThumb src={job.thumbnail} progress={job.status === 'done' || job.status === 'error' ? 100 : (job.progress?.percent ?? 0)} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="truncate text-[13.5px] font-medium" title={job.title}>
          {job.title}
        </div>
        <div className="flex min-w-0 items-center gap-1.5 text-[12px] text-[var(--fg-3)] tabular-nums">
          {job.fast && <Icon name="zap" size={12} className="shrink-0 text-fenec" aria-label="Download rápido" />}
          <span className={`shrink-0 font-medium ${STATUS_COLOR[job.status] ?? ''}`}>{STATUS[job.status]}</span>
          {details(job).map((d, i) => (
            <span key={i} className="flex min-w-0 items-center gap-1.5">
              <span className="size-[3px] shrink-0 rounded-full bg-current opacity-60" />
              <span className="truncate">{d}</span>
            </span>
          ))}
        </div>
        {showBar && (
          <div className="mt-1.5">
            <ProgressBar value={job.status === 'queued' ? 0 : p?.percent} indeterminate={indeterminate} />
          </div>
        )}
      </div>
      <div className="flex gap-0.5 opacity-50 transition-opacity group-hover:opacity-100">
        {['downloading', 'queued'].includes(job.status) && <IconButton glass={hover} icon="pause" label="Pausar" onClick={() => fenec.pause(job.id)} />}
        {job.status === 'paused' && <IconButton glass={hover} icon="play" label="Continuar" onClick={() => fenec.resume(job.id)} />}
        {job.status === 'error' && <IconButton glass={hover} icon="retry" label="Tentar de novo" onClick={() => fenec.resume(job.id)} />}
        {job.status === 'done' && <IconButton glass={hover} icon="folder" label="Mostrar na pasta" onClick={() => fenec.reveal(job.files?.[job.files.length - 1])} />}
        <IconButton glass={hover} icon="x" label="Remover" danger onClick={() => fenec.remove(job.id)} />
      </div>
    </div>
  )
})

export function Queue() {
  const { queue, go } = useApp()
  const active = queue.filter((j) => ['downloading', 'processing'].includes(j.status)).length
  const finished = queue.some((j) => ['done', 'error'].includes(j.status))

  return (
    <div className="mx-auto max-w-[720px]">
      <PageHead title="Downloads" sub={queue.length ? `${active} ativo${active === 1 ? '' : 's'} · ${queue.length} no total` : undefined}>
        {finished && <Button onClick={() => fenec.clearFinished()}>Limpar concluídos</Button>}
      </PageHead>
      {queue.length ? (
        <Surface className="p-1">
          {queue.map((j) => (
            <JobRow key={j.id} job={j} />
          ))}
        </Surface>
      ) : (
        <Empty title="Nenhum download" text="Cole um link na tela inicial para começar.">
          <Button kind="prominent" size="lg" icon="download" onClick={() => go('home')}>
            Novo download
          </Button>
        </Empty>
      )}
    </div>
  )
}
