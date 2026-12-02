import { Fragment, useMemo, useState } from 'react'

import { GlassCard } from '@/components/liquid-glass/glass-card'
import { fenec, type HistoryItem } from '../api'
import { Empty, notify, PageHead, useApp } from '../App'
import { dayGroup, fmtBytes, fmtDate } from '../format'
import { Icon } from '../icons'
import { Button, IconButton, Segmented, Surface } from '../ui'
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
          <Button
            onClick={async () => {
              if (confirm('Limpar todo o histórico? Os arquivos baixados não serão apagados.')) setHistory(await fenec.clearHistory())
            }}
          >
            Limpar histórico
          </Button>
        )}
      </PageHead>

      {n === 0 ? (
        <Empty title="Sem histórico" text="Os downloads concluídos aparecem aqui." />
      ) : (
        <>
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
