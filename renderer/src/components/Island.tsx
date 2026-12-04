// Ilha do Fenec: uma cápsula escura na barra de título, inspirada na Dynamic Island.
// A cápsula mostra um anel de progresso e quantos downloads correm. Ao passar o mouse (ou quando
// um download termina) um cartão escuro "pinga" da ilha logo abaixo da barra, com mola: título,
// porcentagem, velocidade, tempo restante e a barra segmentada. Nunca cobre a navegação.
import { useEffect, useRef, useState } from 'react'

import type { Job } from '../api'
import { fmtBytes, fmtDuration } from '../format'
import { Icon } from '../icons'
import { ProgressBar } from '../ui'

export function Island({ queue, onOpen }: { queue: Job[]; onOpen: () => void }) {
  const [hover, setHover] = useState(false)
  const [flash, setFlash] = useState<Job | null>(null)
  const seen = useRef(new Map<string, string>())

  const active = queue.filter((j) => ['queued', 'downloading', 'processing'].includes(j.status))
  const current = active.find((j) => j.status !== 'queued') ?? active[0]

  // Um download terminou: a ilha se abre sozinha por alguns segundos.
  useEffect(() => {
    for (const j of queue) {
      const prev = seen.current.get(j.id)
      if (j.status === 'done' && prev && prev !== 'done') setFlash(j)
      seen.current.set(j.id, j.status)
    }
  }, [queue])
  useEffect(() => {
    if (!flash) return
    const t = setTimeout(() => setFlash(null), 3200)
    return () => clearTimeout(t)
  }, [flash])

  const visible = !!current || !!flash
  const open = (hover && !!current) || !!flash
  const p = current?.progress
  const pct = current?.status === 'processing' ? 100 : (p?.percent ?? 0)
  const spin = current?.status === 'queued' || (current?.status === 'downloading' && p?.percent == null)

  return (
    <div className="no-drag relative ml-1" onPointerEnter={() => setHover(true)} onPointerLeave={() => setHover(false)}>
      <button
        type="button"
        onClick={onOpen}
        aria-label="Downloads em andamento"
        className="island flex h-[28px] items-center gap-2 overflow-hidden rounded-full bg-[#0b0b0d] pr-3 pl-1.5 text-white shadow-[0_0_0_0.5px_rgba(255,255,255,0.12),0_4px_14px_rgba(0,0,0,0.25)]"
        style={{ width: !visible ? 28 : active.length > 1 ? 88 : 64, opacity: visible ? 1 : 0, transform: `scale(${visible ? 1 : 0.6})`, pointerEvents: visible ? 'auto' : 'none' }}
      >
        {flash && !current ? (
          <span className="grid size-5 shrink-0 place-items-center rounded-full bg-fenec">
            <Icon name="check" size={12} strokeWidth={3} />
          </span>
        ) : (
          <Ring pct={pct} spin={spin} />
        )}
        {current && (
          <span className="shrink-0 text-[11.5px] font-semibold whitespace-nowrap tabular-nums">
            {Math.floor(pct)}%{active.length > 1 && <span className="ml-1 text-white/50">+{active.length - 1}</span>}
          </span>
        )}
      </button>

      {/* o cartão que pinga da ilha, logo abaixo da barra de título */}
      <button
        type="button"
        onClick={onOpen}
        tabIndex={open ? 0 : -1}
        className="island-card absolute top-[34px] left-0 z-[60] flex w-[300px] flex-col gap-1.5 overflow-hidden rounded-[18px] bg-[#0b0b0d] px-3.5 py-3 text-left text-white shadow-[0_0_0_0.5px_rgba(255,255,255,0.12),0_14px_34px_rgba(0,0,0,0.4)]"
        style={{ opacity: open ? 1 : 0, transform: open ? 'none' : 'translateY(-14px) scale(0.6, 0.4)', pointerEvents: open ? 'auto' : 'none' }}
      >
        {flash ? (
          <>
            <span className="flex items-center gap-2 text-[12.5px] font-semibold">
              <span className="grid size-[18px] place-items-center rounded-full bg-fenec">
                <Icon name="check" size={11} strokeWidth={3} />
              </span>
              Download concluído
            </span>
            <span className="truncate text-[11.5px] text-white/60">{flash.title}</span>
          </>
        ) : (
          current && (
            <>
              <span className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium">{current.title}</span>
                {active.length > 1 && <span className="shrink-0 text-[11px] text-white/50">+{active.length - 1} na fila</span>}
              </span>
              <span className="text-[11px] text-white/60 tabular-nums">
                {current.status === 'processing'
                  ? 'Finalizando…'
                  : current.status === 'queued'
                    ? 'Na fila'
                    : [`${Math.floor(pct)}%`, p?.speed ? `${fmtBytes(p.speed)}/s` : '', p?.eta ? `${fmtDuration(p.eta)} restantes` : ''].filter(Boolean).join(' · ')}
              </span>
              <ProgressBar value={pct} indeterminate={spin || current.status === 'processing'} segments={28} />
            </>
          )
        )}
      </button>
    </div>
  )
}

function Ring({ pct, spin }: { pct: number; spin?: boolean }) {
  return (
    <svg viewBox="0 0 20 20" className={`size-5 shrink-0 -rotate-90 ${spin ? 'animate-spin' : ''}`}>
      <circle cx="10" cy="10" r="7.5" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="2.5" />
      <circle cx="10" cy="10" r="7.5" fill="none" stroke="#FF8A3D" strokeWidth="2.5" strokeLinecap="round" strokeDasharray={spin ? '12 47' : `${(pct / 100) * 47.1} 47.1`} style={{ transition: 'stroke-dasharray .3s linear' }} />
    </svg>
  )
}
