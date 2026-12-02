import { Fragment, useState } from 'react'

import { GlassButton } from '@/components/liquid-glass/glass-button'
import { GlassCard } from '@/components/liquid-glass/glass-card'
import { GlassTabs } from '@/components/liquid-glass/glass-tabs'
import { fenec, type HistoryItem } from '../api'
import { Empty, notify, PageHead, useApp } from '../App'
import { dayGroup, fmtBytes, fmtDate } from '../format'
import { Icon } from '../icons'
import { RowAction, Thumb } from './Queue'

type Filter = 'all' | 'video' | 'audio'

export function History() {
  const { history, setHistory, analyze } = useApp()
  const [query, setQuery] = useState('')
  const [mode, setMode] = useState<Filter>('all')
  const q = query.toLowerCase()
  const items = history.filter((h) => (mode === 'all' || h.mode === mode) && (!q || `${h.title} ${h.uploader} ${h.site}`.toLowerCase().includes(q)))
  const n = history.length

  const open = async (h: HistoryItem) => {
    if (await fenec.exists(h.file)) fenec.open(h.file!)
    else notify.error('Arquivo não encontrado', { description: 'Ele pode ter sido movido ou apagado.' })
  }

  let last = ''
  return (
    <div className="mx-auto max-w-[760px]">
      <PageHead title="Histórico" sub={`${n} download${n === 1 ? '' : 's'} concluído${n === 1 ? '' : 's'}`}>
        {n > 0 && (
          <GlassButton
            size="sm"
            onClick={async () => {
              if (confirm('Limpar todo o histórico? Os arquivos baixados não serão apagados.')) setHistory(await fenec.clearHistory())
            }}
          >
            Limpar histórico
          </GlassButton>
        )}
      </PageHead>

      {n === 0 ? (
        <Empty title="Sem histórico" text="Os downloads concluídos aparecem aqui." />
      ) : (
        <>
          <div className="mb-5 flex items-center gap-3">
            <GlassCard className="flex h-12 flex-1 items-center gap-2.5 rounded-full px-4 text-[var(--fg-3)]">
              <Icon name="search" size={17} />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar por título, canal ou site"
                className="h-full min-w-0 flex-1 bg-transparent text-[var(--fg)] outline-none placeholder:text-[var(--fg-3)]"
              />
            </GlassCard>
            <GlassTabs<Filter>
              aria-label="Filtrar"
              size="lg"
              value={mode}
              onValueChange={setMode}
              highlightClassName="bg-fenec dark:bg-fenec"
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
            <GlassCard className="rounded-[24px] p-1.5">
              {items.map((h) => {
                const g = dayGroup(h.date)
                const header = g !== last
                last = g
                return (
                  <Fragment key={h.id}>
                    {header && <div className="px-3 pt-3 pb-1 text-xs font-semibold text-[var(--fg-3)]">{g}</div>}
                    <div className="group flex items-center gap-3.5 rounded-[18px] p-2.5 pr-3 transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.04]">
                      <Thumb src={h.thumbnail} />
                      <div className="flex min-w-0 flex-1 flex-col gap-1">
                        <div className="truncate font-medium" title={h.title}>
                          {h.title}
                        </div>
                        <div className="truncate text-[12.5px] text-[var(--fg-3)] tabular-nums">
                          {[
                            h.site,
                            h.isPlaylist ? `${h.count} arquivos` : (h.format || '').toUpperCase(),
                            h.mode === 'video' && h.quality && h.quality !== 'best' ? `${h.quality}p` : '',
                            fmtBytes(h.size),
                            fmtDate(h.date),
                          ]
                            .filter(Boolean)
                            .join('  ·  ')}
                        </div>
                      </div>
                      <div className="flex gap-0.5 opacity-60 transition-opacity group-hover:opacity-100">
                        {h.file && !h.isPlaylist && <RowAction icon="play" label="Abrir" onClick={() => open(h)} />}
                        <RowAction icon="folder" label="Mostrar na pasta" onClick={() => fenec.reveal(h.file || h.folder)} />
                        <RowAction icon="retry" label="Baixar de novo" onClick={() => analyze(h.url)} />
                        <RowAction icon="external" label="Abrir página original" onClick={() => fenec.external(h.url)} />
                        <RowAction icon="trash" label="Remover do histórico" danger onClick={async () => setHistory(await fenec.removeHistory(h.id))} />
                      </div>
                    </div>
                  </Fragment>
                )
              })}
            </GlassCard>
          )}
        </>
      )}
    </div>
  )
}
