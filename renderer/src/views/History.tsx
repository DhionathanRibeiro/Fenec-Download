import { Fragment, useMemo, useState } from 'react'

import { GlassCard } from '@/components/liquid-glass/glass-card'
import { fenec, type HistoryItem } from '../api'
import { Empty, notify, PageHead, useApp } from '../App'
import { dayGroup, fmtBytes, fmtDate } from '../format'
import { Icon } from '../icons'
import { HoldButton, IconButton, Segmented, Surface } from '../ui'
import { Thumb } from './Queue'

type Filter = 'all' | 'video' | 'audio'

export function History() {
  const { history, setHistory, analyze } = useApp()
  const [query, setQuery] = useState('')
  const [mode, setMode] = useState<Filter>('all')
  // O vidro das ações aparece só na linha sob o mouse: bonito e leve.
  const [hover, setHover] = useState<string | null>(null)
  const items = useMemo(() => {
    const q = query.toLowerCase()
    return history.filter((h) => (mode === 'all' || h.mode === mode) && (!q || `${h.title} ${h.uploader} ${h.site}`.toLowerCase().includes(q)))
  }, [history, query, mode])
  const n = history.length

  const open = async (h: HistoryItem) => {
    if (await fenec.exists(h.file)) fenec.open(h.file!)
    else notify.error('Arquivo não encontrado', { description: 'Ele pode ter sido movido ou apagado.' })
  }

  let last = ''
  return (
    <div className="mx-auto max-w-[720px]">
      <PageHead title="Histórico" sub={n ? `${n} download${n === 1 ? '' : 's'} concluído${n === 1 ? '' : 's'}` : undefined}>
        {n > 0 && (
          // Segurar para limpar: sem a caixa "Tem certeza?" do sistema. Os arquivos não são apagados.
          <HoldButton done="Histórico limpo" onConfirm={async () => setHistory(await fenec.clearHistory())}>
            Segure para limpar
          </HoldButton>
        )}
      </PageHead>

      {n === 0 ? (
        <Empty title="Sem histórico" text="Os downloads concluídos aparecem aqui." />
      ) : (
        <>
          <Activity history={history} />
          <div className="mb-4 flex items-center gap-3">
            <GlassCard className="flex h-10 flex-1 items-center gap-2 rounded-full px-3.5 text-[var(--fg-3)]">
              <Icon name="search" size={15} />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar"
                className="h-full min-w-0 flex-1 bg-transparent text-[13px] text-[var(--fg)] outline-none placeholder:text-[var(--fg-3)]"
              />
            </GlassCard>
            <Segmented<Filter>
              label="Filtrar"
              value={mode}
              onChange={setMode}
              size="lg"
              options={[
                { value: 'all', label: 'Tudo' },
                { value: 'video', label: 'Vídeo' },
                { value: 'audio', label: 'Áudio' },
              ]}
            />
          </div>

          {items.length === 0 ? (
            <Empty title="Nada encontrado" text="Tente outro termo." />
          ) : (
            <Surface className="p-1">
              {items.map((h) => {
                const g = dayGroup(h.date)
                const header = g !== last
                last = g
                return (
                  <Fragment key={h.id}>
                    {header && <div className="px-2.5 pt-2.5 pb-1 text-[12px] font-semibold text-[var(--fg-3)]">{g}</div>}
                    <div
                      onMouseEnter={() => setHover(h.id)}
                      onMouseLeave={() => setHover((x) => (x === h.id ? null : x))}
                      className="group flex items-center gap-3 rounded-[14px] p-2 pr-2.5 transition-colors hover:bg-[var(--fill)]/60"
                    >
                      <Thumb src={h.thumbnail} />
                      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <div className="truncate text-[13.5px] font-medium" title={h.title}>
                          {h.title}
                        </div>
                        <div className="truncate text-[12px] text-[var(--fg-3)] tabular-nums">
                          {[
                            h.site,
                            h.isPlaylist ? `${h.count} arquivos` : (h.format || '').toUpperCase(),
                            h.mode === 'video' && h.quality && h.quality !== 'best' ? `${h.quality}p` : '',
                            fmtBytes(h.size),
                            fmtDate(h.date),
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      </div>
                      <div className="flex gap-0.5 opacity-50 transition-opacity group-hover:opacity-100">
                        {h.file && !h.isPlaylist && <IconButton glass={hover === h.id} icon="play" label="Abrir" onClick={() => open(h)} />}
                        <IconButton glass={hover === h.id} icon="folder" label="Mostrar na pasta" onClick={() => fenec.reveal(h.file || h.folder)} />
                        <IconButton glass={hover === h.id} icon="retry" label="Baixar de novo" onClick={() => analyze(h.url)} />
                        <IconButton glass={hover === h.id} icon="external" label="Abrir página original" onClick={() => fenec.external(h.url)} />
                        <IconButton glass={hover === h.id} icon="trash" label="Remover do histórico" danger onClick={async () => setHistory(await fenec.removeHistory(h.id))} />
                      </div>
                    </div>
                  </Fragment>
                )
              })}
            </Surface>
          )}
        </>
      )}
    </div>
  )
}

// Painel de atividade em "micrográfico": pontos empilhados por dia (últimos 7) e três números.
function Activity({ history }: { history: HistoryItem[] }) {
  const days = useMemo(() => {
    const out: { label: string; count: number; today: boolean }[] = []
    const start = new Date()
    start.setHours(0, 0, 0, 0)
    for (let i = 6; i >= 0; i--) {
      const d = new Date(start)
      d.setDate(d.getDate() - i)
      const next = new Date(d)
      next.setDate(d.getDate() + 1)
      out.push({
        label: d.toLocaleDateString('pt-BR', { weekday: 'narrow' }).toUpperCase(),
        count: history.filter((h) => h.date >= d.getTime() && h.date < next.getTime()).length,
        today: i === 0,
      })
    }
    return out
  }, [history])
  const week = days.reduce((a, d) => a + d.count, 0)
  const weekAgo = Date.now() - 7 * 864e5
  const size = history.filter((h) => h.date >= weekAgo).reduce((a, h) => a + (h.size || 0), 0)
  const site = useMemo(() => {
    const c = new Map<string, number>()
    for (const h of history) if (h.site) c.set(h.site, (c.get(h.site) ?? 0) + 1)
    return [...c.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '—'
  }, [history])
  const max = Math.max(4, ...days.map((d) => d.count))
  const ROWS = 8
  return (
    <Surface className="mb-5 flex items-end gap-6 p-4">
      <div className="grid flex-1 grid-cols-3 gap-4">
        {[
          ['Esta semana', `${week}`, week === 1 ? 'download' : 'downloads'],
          ['Baixado', fmtBytes(size) || '0 B', 'nos últimos 7 dias'],
          ['Mais usado', site, 'site favorito'],
        ].map(([k, v, sub]) => (
          <div key={k} className="min-w-0">
            <div className="text-[11px] font-medium tracking-wide text-[var(--fg-3)] uppercase">{k}</div>
            <div className="mt-1 truncate font-['Inter_Display'] text-[24px] leading-none font-semibold tracking-[-0.02em] tabular-nums">{v}</div>
            <div className="mt-1 truncate text-[11.5px] text-[var(--fg-3)]">{sub}</div>
          </div>
        ))}
      </div>
      <div className="flex shrink-0 gap-[7px]" aria-label="Downloads por dia">
        {days.map((d, i) => {
          const on = Math.round((d.count / max) * ROWS)
          return (
            <div key={i} className="flex flex-col items-center gap-[3px]" title={`${d.count} downloads`}>
              {Array.from({ length: ROWS }, (_, r) => {
                const lit = ROWS - r <= on
                return <span key={r} className={`size-[5px] rounded-full ${lit ? (d.today ? 'bg-fenec' : 'bg-[var(--fg-2)]') : 'bg-[var(--fill-2)]'}`} />
              })}
              <span className={`mt-1 text-[10px] font-semibold ${d.today ? 'text-[var(--accent-text)]' : 'text-[var(--fg-3)]'}`}>{d.label}</span>
            </div>
          )
        })}
      </div>
    </Surface>
  )
}
