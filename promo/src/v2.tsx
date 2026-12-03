// Vídeo 2 do Fenec Download (vertical, 1080×1920, 30 fps, com borrão de movimento).
// Princípios: o olho vem antes do corpo, preparação antes do salto, amassa e estica, todo
// movimento passa do ponto e volta (mola), uma ideia por quadro, câmera com motivo.
// Cada cena é uma função do tempo `t`; o gravador (render.cjs) anda o relógio quadro a quadro.
import { StrictMode, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'

import '@/styles.css'
import { GlassButton } from '@/components/liquid-glass/glass-button'
import { GlassCard } from '@/components/liquid-glass/glass-card'
import { GlassStyles } from '@/components/liquid-glass/glass-layer'
import { Icon } from '@/icons'
import { EYE_CENTERS, foxParts, MOVES, type FoxPose } from '@/fox-rig'

import { DURATION2, T } from './timeline2'

const W = 540
const H = 960
const INK = '#1a0d04'
const PAPER = '#F8F5F1'
const RENDERING = location.search.includes('render')

// ---------- tempo ----------
const clamp01 = (x: number) => Math.max(0, Math.min(1, x))
const p = (t: number, a: number, b: number) => clamp01((t - a) / (b - a))
const lerp = (a: number, b: number, k: number) => a + (b - a) * k
const eo = (x: number) => 1 - Math.pow(1 - x, 3)
const eio = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2)
const ei = (x: number) => x * x * x
const back = (x: number) => 1 + 2.4 * Math.pow(x - 1, 3) + 1.4 * Math.pow(x - 1, 2)
// Mola: chega, passa do ponto, volta e acomoda (s = segundos desde o início).
const spring = (s: number, freq = 2.2, damp = 5.5) => (s <= 0 ? 0 : 1 - Math.exp(-damp * s) * Math.cos(2 * Math.PI * freq * s))
const wobble = (s: number, amp: number, freq = 4.4, damp = 8) => (s <= 0 ? 0 : amp * Math.sin(2 * Math.PI * freq * s) * Math.exp(-damp * s))

const bezier = (a: { x: number; y: number }, c: { x: number; y: number }, b: { x: number; y: number }, k: number, s: number) => ({
  x: (1 - k) * (1 - k) * a.x + 2 * k * (1 - k) * c.x + k * k * b.x,
  y: (1 - k) * (1 - k) * a.y + 2 * k * (1 - k) * c.y + k * k * b.y,
  s,
})

// ---------- a raposa ----------
const bodyCache = new Map<string, ReturnType<typeof foxParts>>()
function parts(pose: FoxPose) {
  const key = `${pose.left.toFixed(1)}|${pose.right.toFixed(1)}`
  let v = bodyCache.get(key)
  if (!v) {
    v = foxParts(pose)
    if (bodyCache.size > 400) bodyCache.clear()
    bodyCache.set(key, v)
  }
  return v
}

type FoxProps = {
  size: number
  pose?: FoxPose
  blink?: number // 1 aberto, 0 fechado
  look?: [number, number]
  eyeScale?: number
  sx?: number
  sy?: number
  rot?: number
  fill?: string
  eye?: string
  /** Preenche o vão das orelhas com esta cor: o que passa por trás não aparece "dentro" da raposa. */
  backing?: string
  style?: CSSProperties
  children?: ReactNode
}
function Fox({ size, pose = { left: 0, right: 0 }, blink = 1, look = [0, 0], eyeScale = 1, sx = 1, sy = 1, rot = 0, fill, eye = INK, backing, style, children }: FoxProps) {
  const id = `g${useId().replace(/:/g, '')}`
  const pt = parts(pose)
  const b = Math.max(0.07, blink)
  return (
    <div style={{ width: size, height: (size * 734) / 705, transformOrigin: '50% 92%', transform: `rotate(${rot}deg) scale(${sx}, ${sy})`, ...style }}>
      <svg viewBox="0 0 705 734" width="100%" height="100%" overflow="visible">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="734" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#FFB36B" />
            <stop offset="1" stopColor="#FF7A2F" />
          </linearGradient>
        </defs>
        {backing && <path d={pt.outline} fill={backing} />}
        <path d={pt.body} fill={fill ?? `url(#${id})`} fillRule="evenodd" />
        {pt.eyes.map((d, i) => {
          const [cx, cy] = EYE_CENTERS[i]
          return (
            <path key={i} d={d} fill={eye} transform={`translate(${cx + look[0]} ${cy + look[1]}) scale(${eyeScale} ${eyeScale * b}) translate(${-cx} ${-cy})`} />
          )
        })}
        <path d={pt.nose} fill={eye} />
        {children}
      </svg>
    </div>
  )
}

// Fones que caem na cabeça da raposa (coordenadas do desenho).
function Headphones() {
  return (
    <g>
      <path d="M150 400 C120 160 585 160 555 400" fill="none" stroke={INK} strokeWidth="34" strokeLinecap="round" />
      <rect x="95" y="360" width="90" height="150" rx="40" fill={INK} />
      <rect x="520" y="360" width="90" height="150" rx="40" fill={INK} />
      <rect x="118" y="385" width="44" height="100" rx="22" fill="#FF8A3D" />
      <rect x="543" y="385" width="44" height="100" rx="22" fill="#FF8A3D" />
    </g>
  )
}

// Palavra que entra com mola e desfoque.
function Pop({ t, at, children, style }: { t: number; at: number; children: ReactNode; style?: CSSProperties }) {
  const k = p(t, at, at + 0.45)
  const s = back(k)
  return (
    <span className="inline-block" style={{ opacity: eo(p(t, at, at + 0.16)), transform: `translateY(${(1 - eo(k)) * 16}px) scale(${0.6 + 0.4 * s})`, filter: k < 1 ? `blur(${(1 - eo(k)) * 6}px)` : undefined, ...style }}>
      {children}
    </span>
  )
}

function Art({ kind, className = '' }: { kind: 'dunes' | 'ocean' | 'city' | 'forest' | 'vinyl'; className?: string }) {
  // Só cores da marca: laranjas, areias e marrons (nada de azul, roxo ou verde).
  const sky = { dunes: ['#ffb36b', '#e0561c'], ocean: ['#ffe3c4', '#ffb36b'], city: ['#5a2410', '#1a0d04'], forest: ['#ffd2a8', '#ff8a3d'], vinyl: ['#ff8a3d', '#3a1606'] }[kind]
  const id = `a${useId().replace(/:/g, '')}`
  return (
    <svg viewBox="0 0 160 90" preserveAspectRatio="xMidYMid slice" className={className}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={sky[0]} />
          <stop offset="1" stopColor={sky[1]} />
        </linearGradient>
      </defs>
      <rect width="160" height="90" fill={`url(#${id})`} />
      {kind === 'dunes' && (
        <>
          <circle cx="104" cy="44" r="16" fill="#fff2d6" opacity=".9" />
          <path d="M0 62 C30 48 60 50 90 60 S140 58 160 50 V90 H0Z" fill="#9a3412" />
          <path d="M0 74 C40 60 80 66 110 74 S150 72 160 68 V90 H0Z" fill="#4a1a08" />
        </>
      )}
      {kind === 'ocean' && (
        <>
          <circle cx="44" cy="40" r="12" fill="#fff6ec" />
          <path d="M0 58 Q20 52 40 58 T80 58 T120 58 T160 58 V90 H0Z" fill="#e0561c" />
          <path d="M0 72 Q20 66 40 72 T80 72 T120 72 T160 72 V90 H0Z" fill="#9a3412" />
        </>
      )}
      {kind === 'city' && [8, 30, 46, 70, 92, 110, 132].map((x, i) => <rect key={x} x={x} y={40 + ((i * 17) % 26)} width={16 + (i % 3) * 4} height="60" fill={i % 2 ? '#7a2e12' : '#9a3412'} />)}
      {kind === 'forest' && [0, 22, 44, 66, 88, 110, 132, 154].map((x, i) => <path key={x} d={`M${x} 90 L${x + 12} ${34 + (i % 3) * 8} L${x + 24} 90Z`} fill={i % 2 ? '#9a3412' : '#c2410c'} />)}
      {kind === 'vinyl' && (
        <>
          <circle cx="80" cy="45" r="32" fill="#140804" />
          <circle cx="80" cy="45" r="10" fill="#ff8a3d" />
        </>
      )}
    </svg>
  )
}
const ARTS = ['dunes', 'ocean', 'city', 'forest', 'vinyl'] as const

function LinkChip({ text, style, scale = 1 }: { text: string; style?: CSSProperties; scale?: number }) {
  return (
    <div
      className="absolute flex items-center gap-2 rounded-full bg-[#FFFDF9] pr-4 pl-3 whitespace-nowrap shadow-[0_8px_24px_rgba(26,13,4,0.14),0_1px_2px_rgba(26,13,4,0.1)]"
      style={{ height: 44 * scale, fontSize: 15 * scale, color: INK, ...style }}
    >
      <Icon name="link" size={16 * scale} className="shrink-0 text-[#FF7A2F]" />
      <span className="font-medium">{text}</span>
    </div>
  )
}

// ---------- 1 e 2: sono e atenção ----------
function SceneIntro({ t }: { t: number }) {
  const foxSlot = useRef<HTMLSpanElement>(null)
  const chipSlot = useRef<HTMLSpanElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const [slots, setSlots] = useState<{ fox: Rect; chip: Rect } | null>(null)
  useLayoutEffect(() => {
    // Mede dentro do palco, desfazendo o zoom da câmera (que no início está em 2,9×).
    const st = stage.current
    if (!st || !foxSlot.current || !chipSlot.current) return
    const base = st.getBoundingClientRect()
    const z = base.width / W
    const rel = (el: HTMLElement): Rect => {
      const r = el.getBoundingClientRect()
      return { x: (r.left - base.left) / z, y: (r.top - base.top) / z, w: r.width / z, h: r.height / z }
    }
    setSlots({ fox: rel(foxSlot.current), chip: rel(chipSlot.current) })
  }, [])

  const awake = t >= T.eyesOpen
  // Dormindo: olhos fechados, orelhas caídas, respirando.
  const breath = Math.sin((2 * Math.PI * t) / 2.3)
  const droop = 15 * (1 - spring(t - T.leap, 1.6, 4.2))
  const perk = -9 * spring(t - T.leap, 2.4, 4.5) + wobble(t - T.leap - 0.15, 3)
  const ears = awake ? droop + perk : 15 + breath * 1.2
  // Olhos primeiro: abrem com um leve exagero e olham para o link.
  const open = awake ? Math.min(1.08, spring(t - T.eyesOpen, 3, 7)) : 0.05
  const lookK = eo(p(t, T.eyesOpen, T.eyesOpen + 0.25)) * (1 - eio(p(t, 4.2, 4.6)))
  // Corpo 4 quadros depois: amassa, estica no salto, acomoda.
  const wind = p(t, T.bodyWind, T.leap)
  const stretch = spring(t - T.leap, 2.6, 5.5)
  let sx = 1 + breath * 0.006
  let sy = 1 - breath * 0.012
  let jump = 0
  if (t >= T.bodyWind && t < T.leap) {
    sx = 1 + 0.07 * eo(wind)
    sy = 1 - 0.1 * eo(wind)
  } else if (t >= T.leap) {
    const up = Math.sin(Math.PI * p(t, T.leap, T.leap + 0.36))
    sy = 1 + 0.1 * up - wobble(t - T.leap - 0.36, 0.06, 3)
    sx = 1 - 0.05 * up + wobble(t - T.leap - 0.36, 0.04, 3)
    jump = -26 * up
    void stretch
  }
  const tilt = 6 * eo(p(t, T.leap, T.leap + 0.3)) * (1 - eio(p(t, 4.0, 4.5)))

  // A câmera começa colada nos olhos e recua (curiosidade).
  const zoom = lerp(2.9, 1, eio(p(t, 0, 2.7)))

  // O link chega pela direita, com mola.
  const chipIn = spring(t - T.chip, 1.8, 5)
  const morphChip = eio(p(t, T.words[1], T.words[2] + 0.25))
  const morphFox = eio(p(t, T.words[4], T.words[4] + 0.4))

  const bigFox = { cx: 270, cy: 545, w: 250 }
  const foxBox = slots
    ? { cx: lerp(bigFox.cx, slots.fox.x + slots.fox.w / 2, morphFox), cy: lerp(bigFox.cy, slots.fox.y + slots.fox.h / 2, morphFox), w: lerp(bigFox.w, slots.fox.w, morphFox) }
    : bigFox
  const chipStart = { x: lerp(620, 270, chipIn), y: 780, s: 1 }
  const chipBox = slots
    ? // Contorna a raposa por fora, numa curva (nada atravessa o rosto).
      bezier(chipStart, { x: 590, y: 560 }, { x: slots.chip.x + slots.chip.w / 2, y: slots.chip.y + slots.chip.h / 2 }, morphChip, lerp(1, 0.86, morphChip))
    : chipStart
  const foxH = (foxBox.w * 734) / 705

  return (
    <div className="absolute inset-0 overflow-hidden" style={{ background: PAPER }}>
      <div ref={stage} className="absolute inset-0" style={{ transformOrigin: '270px 569px', transform: `scale(${zoom})` }}>
        {/* frase no estilo do mosaico: o mascote entra no meio das palavras */}
        <div className="absolute inset-x-0 top-[330px] text-center font-['Inter_Display'] text-[44px] leading-[1.25] font-semibold tracking-[-0.03em]" style={{ color: INK }}>
          <div>
            <Pop t={t} at={T.words[0]}>Cole</Pop> <Pop t={t} at={T.words[1]}>o</Pop> <span ref={chipSlot} className="inline-block h-[38px] w-[150px] align-middle" />
          </div>
          <div>
            <Pop t={t} at={T.words[3]}>e o</Pop> <span ref={foxSlot} className="inline-block h-[52px] w-[50px] align-[-6px]" /> <Pop t={t} at={T.words[5]}>busca.</Pop>
          </div>
        </div>

        {t >= T.chip && (
          <LinkChip
            text={morphChip > 0.5 ? 'link' : 'youtube.com/watch?v=…'}
            scale={chipBox.s}
            style={{ left: chipBox.x, top: chipBox.y, zIndex: 20, transform: `translate(-50%, -50%) rotate(${lerp(8, 0, chipIn) * (1 - morphChip)}deg)` }}
          />
        )}

        {/* zzz enquanto dorme */}
        {t < T.eyesOpen + 0.2 &&
          [0, 1, 2].map((i) => {
            const c = ((t + i * 0.8) % 2.4) / 2.4
            return (
              <span key={i} className="absolute font-['Inter_Display'] font-bold" style={{ left: 360 + c * 40, top: 430 - c * 90, fontSize: 18 + c * 14, color: INK, opacity: Math.sin(Math.PI * c) * (1 - p(t, T.eyesOpen, T.eyesOpen + 0.2)) * 0.7 }}>
                z
              </span>
            )
          })}

        <div className="absolute" style={{ left: foxBox.cx - foxBox.w / 2, top: foxBox.cy - foxH / 2 + jump * (1 - morphFox) }}>
          <Fox size={foxBox.w} pose={{ left: ears, right: ears }} blink={open} look={[14 * lookK, 16 * lookK]} sx={sx} sy={sy} rot={tilt} />
        </div>
      </div>
    </div>
  )
}

// ---------- 3: mosaico (bento) ----------
type Rect = { x: number; y: number; w: number; h: number }
const GRID_TOP = 92
const TW = 244
const TH = 252
const GAP = 16
const TILES: Rect[] = [0, 1, 2].flatMap((r) => [0, 1].map((c) => ({ x: 18 + c * (TW + GAP), y: GRID_TOP + r * (TH + GAP), w: TW, h: TH })))

function focusOf(r: Rect) {
  const s = Math.min(W / (r.w + 36), H / (r.h + 36))
  return { s, tx: W / 2 - s * (r.x + r.w / 2), ty: H / 2 - s * (r.y + r.h / 2) }
}

function Tile({ r, dark, label, children, style }: { r: Rect; dark?: boolean; label: string; children: ReactNode; style?: CSSProperties }) {
  return (
    <div className="absolute overflow-hidden rounded-[22px]" style={{ left: r.x, top: r.y, width: r.w, height: r.h, background: dark ? 'radial-gradient(120% 90% at 20% 100%, #3a1606 0%, #120804 55%, #0b0b0d 100%)' : '#F1ECE6', ...style }}>
      {children}
      <div className={`absolute inset-x-0 bottom-3.5 text-center text-[12.5px] font-semibold tracking-[-0.01em] ${dark ? 'text-white/70' : 'text-[#1a0d04]/55'}`}>{label}</div>
    </div>
  )
}

function TileMode({ lt }: { lt: number }) {
  const cycle = lt < 0 ? 0 : (lt + 0.2) % 2.2
  const audio = cycle > 1.1
  const since = audio ? cycle - 1.1 : cycle
  const k = audio ? spring(since, 2.2, 6) : 1 - spring(since, 2.2, 6)
  const drop = audio ? Math.min(1, since / 0.28) : 0
  const land = audio ? wobble(since - 0.28, 0.08, 3.5, 7) : 0
  return (
    <>
      <div className="absolute left-1/2 top-[34px] -translate-x-1/2" style={{ transform: `translateX(-50%) scale(${1 + land}, ${1 - land})`, transformOrigin: '50% 100%' }}>
        <Fox size={92} pose={{ left: audio ? -4 : 0, right: audio ? -4 : 0 }} blink={1} look={[audio ? 0 : 0, 4]}>
          {audio && (
            <g transform={`translate(0 ${-(1 - ei(drop)) * 420})`} opacity={drop > 0 ? 1 : 0}>
              <Headphones />
            </g>
          )}
          {!audio && lt > 1.1 && since < 0.3 && (
            <g transform={`translate(0 ${-ei(since / 0.3) * 420})`} opacity={1 - p(since, 0.18, 0.3)}>
              <Headphones />
            </g>
          )}
        </Fox>
      </div>
      <div className="absolute left-1/2 top-[150px] flex h-10 w-[176px] -translate-x-1/2 items-center rounded-full bg-[#1a0d04]/8 p-1 text-[13px] font-semibold">
        <div className="absolute top-1 bottom-1 w-[84px] rounded-full bg-white shadow-[0_2px_6px_rgba(26,13,4,0.15)]" style={{ left: 4 + 84 * k }} />
        <span className="relative z-10 flex w-[84px] items-center justify-center gap-1" style={{ color: INK }}>
          <Icon name="film" size={14} /> Vídeo
        </span>
        <span className="relative z-10 flex w-[84px] items-center justify-center gap-1" style={{ color: INK }}>
          <Icon name="music" size={14} /> Áudio
        </span>
      </div>
    </>
  )
}

function TileQuality({ lt }: { lt: number }) {
  const opts = ['720p', '1080p', '4K']
  const pos = spring(lt - 0.25, 2.4, 7) + spring(lt - 0.55, 2.4, 7)
  const pop = back(p(lt, 0.55, 0.95))
  const loop = lt > 2.4 ? Math.sin((lt - 2.4) * 2.2) * 0.03 : 0
  return (
    <>
      <div
        className="absolute inset-x-0 top-[44px] text-center font-['Inter_Display'] text-[86px] leading-none font-black tracking-[-0.05em]"
        style={{ backgroundImage: 'linear-gradient(180deg,#FFB36B,#FF7A2F)', WebkitBackgroundClip: 'text', color: 'transparent', transform: `scale(${(0.5 + 0.5 * pop) * (1 + loop)})`, opacity: p(lt, 0.5, 0.7) }}
      >
        4K
      </div>
      {/* Duas camadas de texto: escura por baixo, branca recortada no formato do destaque que desliza. */}
      <div className="absolute left-1/2 top-[150px] -translate-x-1/2">
        <div className="flex gap-1.5">
          {opts.map((o) => (
            <span key={o} className="w-[60px] rounded-full py-1.5 text-center text-[12.5px] font-semibold" style={{ background: 'rgba(26,13,4,0.08)', color: INK }}>
              {o}
            </span>
          ))}
        </div>
        <div className="absolute inset-0 flex gap-1.5 rounded-full" style={{ background: INK, clipPath: `inset(0 ${192 - (pos * 66 + 60)}px 0 ${pos * 66}px round 999px)` }}>
          {opts.map((o) => (
            <span key={o} className="w-[60px] py-1.5 text-center text-[12.5px] font-semibold" style={{ color: '#fff' }}>
              {o}
            </span>
          ))}
        </div>
      </div>
    </>
  )
}

function TilePlaylist({ lt }: { lt: number }) {
  return (
    <div className="absolute inset-x-4 top-[22px] flex flex-col gap-2">
      {[0, 1, 2, 3].map((i) => {
        // As linhas já começam a entrar durante o chicote: a câmera não chega num quadro vazio.
        const k = back(p(lt, -0.28 + i * 0.09, 0.12 + i * 0.09))
        const fill = p(lt, 0.45 + i * 0.22, 0.85 + i * 0.22)
        const done = fill >= 1
        return (
          <div key={i} className="flex items-center gap-2 rounded-[12px] bg-[#FFFDF9] p-1.5 shadow-[0_2px_8px_rgba(26,13,4,0.08)]" style={{ opacity: p(lt, -0.28 + i * 0.09, -0.13 + i * 0.09), transform: `translateY(${(1 - k) * -26}px)` }}>
            <span className="w-5 text-center text-[11px] font-bold text-[#1a0d04]/40 tabular-nums">{String(i + 1).padStart(2, '0')}</span>
            <div className="aspect-video w-[46px] overflow-hidden rounded-[6px]">
              <Art kind={ARTS[i]} className="size-full" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="h-[6px] w-[80%] rounded-full bg-[#1a0d04]/15" />
              <div className="mt-1.5 h-[4px] overflow-hidden rounded-full bg-[#1a0d04]/8">
                <div className="h-full rounded-full bg-[#FF8A3D]" style={{ width: `${fill * 100}%` }} />
              </div>
            </div>
            <span className="grid size-5 place-items-center rounded-full text-white" style={{ background: done ? '#FF8A3D' : 'transparent', transform: `scale(${done ? 1 + wobble(lt - 0.85 - i * 0.22, 0.4, 3) : 0})` }}>
              <Icon name="check" size={12} strokeWidth={3} />
            </span>
          </div>
        )
      })}
    </div>
  )
}

function Keycap({ label, down }: { label: string; down: number }) {
  return (
    <div className="relative h-[52px] min-w-[52px] rounded-[12px] bg-[#2a1a10]" style={{ padding: '0 12px' }}>
      <div
        className="absolute inset-x-0 top-0 grid h-[46px] place-items-center rounded-[12px] border border-white/10 bg-gradient-to-b from-[#3a2618] to-[#24160d] px-3 text-[15px] font-semibold text-white"
        style={{ transform: `translateY(${down * 5}px)`, boxShadow: down > 0.5 ? '0 0 0 2px rgba(255,138,61,.7), 0 0 18px rgba(255,138,61,.45)' : undefined }}
      >
        {label}
      </div>
      <span className="invisible px-0 text-[15px]">{label}</span>
    </div>
  )
}

function TileShortcut({ lt }: { lt: number }) {
  const press = (at: number) => (lt < at ? 0 : lt < at + 0.08 ? (lt - at) / 0.08 : lt < 1.15 ? 1 : Math.max(0, 1 - (lt - 1.15) / 0.1))
  const bar = spring(lt - 0.95, 1.8, 5.5)
  return (
    <>
      <div className="absolute inset-x-0 top-[40px] flex items-center justify-center gap-2 text-white/40">
        <Keycap label="Alt" down={press(0.35)} />
        <span>+</span>
        <Keycap label="Shift" down={press(0.55)} />
        <span>+</span>
        <Keycap label="F" down={press(0.75)} />
      </div>
      <div className="absolute inset-x-3 flex h-[52px] items-center gap-2 rounded-[18px] border border-white/12 bg-[#1c1c1e] px-3 shadow-[0_12px_30px_rgba(0,0,0,0.5)]" style={{ top: lerp(270, 128, bar), opacity: p(lt, 0.95, 1.05) }}>
        <Fox size={26} pose={{ left: -6 * Math.min(1, bar), right: -6 * Math.min(1, bar) }} eye="#1c1c1e" />
        <span className="flex-1 text-[13px] text-white/45">Cole um link…</span>
        <span className="grid size-8 place-items-center rounded-full bg-[#FF8A3D] text-white">
          <Icon name="download" size={15} />
        </span>
      </div>
    </>
  )
}

function TileFast({ lt }: { lt: number }) {
  const c = lt < 0 ? 0 : lt % 2.3
  const fill = ei(p(c, 0.2, 0.8))
  const done = c >= 0.85
  const happy = done ? MOVES.happy.pose(c - 0.9) : { left: 0, right: 0 }
  return (
    <>
      <div className="absolute left-1/2 top-[26px] -translate-x-1/2">
        <Fox size={70} pose={happy} look={[0, done ? 0 : 6]} />
      </div>
      <div className="absolute inset-x-4 top-[112px] rounded-[14px] bg-[#FFFDF9] p-2.5 shadow-[0_2px_10px_rgba(26,13,4,0.1)]" style={{ opacity: Math.min(lt >= 2.3 ? p(c, 0, 0.15) : 1, 1 - p(c, 2.05, 2.28)) }}>
        <div className="flex items-center gap-2">
          <div className="aspect-video w-[54px] overflow-hidden rounded-[6px]">
            <Art kind="dunes" className="size-full" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[12px] font-semibold" style={{ color: INK }}>
              Dunas ao pôr do sol
            </div>
            <div className="flex items-center gap-1 text-[11px] font-medium tabular-nums" style={{ color: done ? INK : '#c25412' }}>
              <Icon name="zap" size={11} /> {done ? 'Concluído' : `${(fill * 38.2).toFixed(1)} MB/s`}
            </div>
          </div>
        </div>
        <div className="mt-2 h-[5px] overflow-hidden rounded-full bg-[#1a0d04]/8">
          <div className="h-full rounded-full" style={{ width: `${fill * 100}%`, background: '#FF8A3D' }} />
        </div>
      </div>
    </>
  )
}

function TileGlass({ lt }: { lt: number }) {
  const text = 'Vidro líquido'
  const n = Math.floor(clamp01((lt - 0.1) / 0.6) * text.length)
  const a = lt * 0.9
  return (
    <>
      <div className="absolute inset-0 opacity-40" style={{ backgroundImage: 'radial-gradient(rgba(255,179,107,.55) 1px, transparent 1.2px)', backgroundSize: '14px 14px' }} />
      <div className="absolute inset-x-0 top-[86px] text-center font-['Inter_Display'] text-[28px] font-semibold tracking-[-0.02em] text-white">
        {text.slice(0, n)}
        <span className="ml-0.5 inline-block h-[26px] w-[2px] translate-y-[4px] bg-[#FF8A3D]" style={{ opacity: n < text.length || Math.floor(lt * 2.5) % 2 ? 1 : 0 }} />
      </div>
      <div
        className="absolute size-[92px] rounded-full border border-white/35 shadow-[inset_0_2px_10px_rgba(255,255,255,.35),inset_0_-8px_16px_rgba(255,138,61,.25),0_10px_30px_rgba(0,0,0,.4)]"
        // O desfoque de fundo falha quando o quadro gira ao cair: desliga antes da queda.
        style={{ left: 122 - 46 + Math.sin(a) * 60, top: 104 - 46 + Math.sin(a * 2) * 26, backdropFilter: lt < T.chaos - T.tiles[5] - 0.3 ? 'blur(1.5px) saturate(1.8) brightness(1.25)' : undefined }}
      />
    </>
  )
}

function SceneBento({ t }: { t: number }) {
  const lt = (i: number) => t - T.tiles[i]
  // Câmera: começa no primeiro quadro; chicote de um quadro ao outro; depois abre o mosaico.
  let cam = focusOf(TILES[0])
  for (let i = 1; i < TILES.length; i++) {
    const k = eio(p(t, T.tiles[i] - 0.3, T.tiles[i]))
    if (k > 0) {
      const a = focusOf(TILES[i - 1])
      const b = focusOf(TILES[i])
      cam = { s: lerp(a.s, b.s, k), tx: lerp(a.tx, b.tx, k), ty: lerp(a.ty, b.ty, k) }
    }
  }
  // Velocidade da câmera nos chicotes: soma um desfoque leve ao borrão dos subquadros.
  let speed = 0
  for (let i = 1; i < TILES.length; i++) speed = Math.max(speed, Math.sin(Math.PI * p(t, T.tiles[i] - 0.3, T.tiles[i])))
  const open = eio(p(t, T.reveal, T.reveal + 0.8))
  cam = { s: lerp(cam.s, 1, open), tx: lerp(cam.tx, 0, open), ty: lerp(cam.ty, 0, open) }
  // A câmera nunca fica totalmente parada.
  const drift = { x: Math.sin(t * 0.8) * 2.5, y: Math.cos(t * 0.6) * 2.5 }
  // Saída: os quadros caem, com gravidade.
  const fall = (i: number) => {
    const s = t - (T.chaos - 0.15 + (i % 2) * 0.06 + Math.floor(i / 2) * 0.05)
    return s > 0 ? { y: 900 * s * s + 40 * s, r: (i % 2 ? 1 : -1) * 70 * s } : { y: 0, r: 0 }
  }
  const tiles = [
    <TileMode lt={lt(0)} />,
    <TileQuality lt={lt(1)} />,
    <TilePlaylist lt={lt(2)} />,
    <TileShortcut lt={lt(3)} />,
    <TileFast lt={lt(4)} />,
    <TileGlass lt={lt(5)} />,
  ]
  const labels = ['Vídeo ou áudio', 'Até 4K', 'Playlists inteiras', 'Atalho em qualquer lugar', 'Download rápido', 'Feito de vidro']
  return (
    <div className="absolute inset-0 overflow-hidden" style={{ background: t > T.chaos - 0.15 ? 'transparent' : PAPER }}>
      <div className="absolute inset-0" style={{ transformOrigin: '0 0', transform: `translate(${cam.tx + drift.x}px, ${cam.ty + drift.y}px) scale(${cam.s})`, filter: speed > 0.02 ? `blur(${(speed * 2.2).toFixed(2)}px)` : undefined }}>
        <div className="absolute top-[38px] left-[22px] flex items-center gap-2" style={{ opacity: open }}>
          <Fox size={24} />
          <span className="text-[15px] font-semibold tracking-[-0.01em]" style={{ color: INK }}>
            Fenec
          </span>
        </div>
        {TILES.map((r, i) => {
          const f = fall(i)
          // Profundidade de campo: o quadro em foco fica nítido; os vizinhos, desfocados e mais
          // apagados (o olho vai para um lugar só e não lê textos cortados na borda).
          const cx = (W / 2 - cam.tx) / cam.s
          const cy = (H / 2 - cam.ty) / cam.s
          const dist = Math.hypot(r.x + r.w / 2 - cx, r.y + r.h / 2 - cy) / 260
          const away = clamp01(dist - 0.25) * (1 - open)
          return (
            <Tile
              key={i}
              r={r}
              dark={i === 3 || i === 5}
              label={labels[i]}
              // Pintado como camada própria antes da queda: girar não força redesenhar (o que falhava).
              style={{ transform: `translateY(${f.y}px) rotate(${f.r}deg)`, willChange: t > T.chaos - 0.6 ? 'transform' : undefined, opacity: t < T.tiles[i] - 0.32 && open === 0 ? 0 : 1 - 0.5 * away, filter: away > 0.02 ? `blur(${(away * 4).toFixed(2)}px)` : undefined }}
            >
              {tiles[i]}
            </Tile>
          )
        })}
        <div className="absolute inset-x-[22px] top-[902px] flex justify-between text-[12px]" style={{ color: INK, opacity: open * (1 - p(t, T.chaos - 0.2, T.chaos)) }}>
          <span>
            Feito para baixar <b>rápido</b>.
          </span>
          <span className="opacity-60">github.com/DhionathanRibeiro/Fenec-Download</span>
        </div>
      </div>
    </div>
  )
}

// ---------- 4, 5 e 6: caos, silêncio e impacto ----------
const SITES = ['youtube.com/watch?v=', 'instagram.com/reel/', 'tiktok.com/@', 'soundcloud.com/', 'x.com/i/status/', 'vimeo.com/', 'twitch.tv/videos/', 'reddit.com/r/']
let seed = 11
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
const ITEMS = Array.from({ length: 64 }, (_, i) => {
  const col = Math.floor(rnd() * 7)
  return {
    kind: rnd() < 0.62 ? 'chip' : 'thumb',
    text: SITES[i % SITES.length] + Math.floor(rnd() * 9e5).toString(36),
    art: ARTS[i % ARTS.length],
    x: 30 + col * 72 + rnd() * 30,
    col,
    at: T.chaos + 0.35 + i * 0.048 + rnd() * 0.05,
    rot: (rnd() - 0.5) * 50,
    z: rnd() < 0.12 ? 1.7 : 0.85 + rnd() * 0.35, // alguns passam na frente, grandes e desfocados
    angle: rnd() * Math.PI * 2,
    speed: 700 + rnd() * 700,
  }
})
const stackOf = (() => {
  const h = new Array(7).fill(0)
  return ITEMS.map((it) => (it.z > 1.5 ? -1 : h[it.col]++))
})()

function SceneChaos({ t }: { t: number }) {
  // O relógio do caos congela no silêncio.
  const tc = Math.min(t, T.silence)
  const enter = spring(t - (T.chaos + 0.05), 1.8, 5)
  const panic = p(tc, T.chaos + 0.6, T.silence - 0.6)
  const shown = ITEMS.filter((it) => tc >= it.at).length
  const exploded = t >= T.impact
  const se = t - T.impact

  // Raposa: olhos arregalados, orelhas para trás tremendo; depois pisca, prepara e salta.
  let pose = { left: 14 * panic + Math.sin(tc * 38) * 1.6 * panic, right: 14 * panic - Math.sin(tc * 41) * 1.6 * panic }
  let eyeScale = 1 + 0.18 * panic
  let look: [number, number] = [Math.sin(tc * 3.1) * 8 * panic, -10 * panic]
  let blink = 1
  let sx = 1
  let sy = 1
  let y = 0
  if (t >= T.silence) {
    const b = p(t, T.blink, T.blink + 0.36)
    blink = b < 0.4 ? 1 - b / 0.4 : b < 0.55 ? 0 : (b - 0.55) / 0.45
    look = [0, -4]
  }
  if (t >= T.wind) {
    const w = eo(p(t, T.wind, T.impact - 0.08))
    const leap = Math.sin(Math.PI * p(t, T.impact - 0.08, T.impact + 0.45))
    sx = 1 + 0.12 * w * (1 - leap) - 0.06 * leap
    sy = 1 - 0.16 * w * (1 - leap) + 0.14 * leap
    y = -60 * leap
    pose = { left: lerp(16, -10, spring(t - T.impact + 0.08, 2.5, 4)), right: lerp(16, -10, spring(t - T.impact + 0.08, 2.5, 4)) }
    eyeScale = lerp(1.18, 1, p(t, T.wind, T.impact))
    look = [0, -6]
    blink = t > T.impact + 0.6 ? 1 - 0.2 * Math.sin(Math.PI * p(t, T.impact + 0.6, T.impact + 0.9)) : 1
  }
  // Câmera: aperta devagar (pressão); no impacto, avança rápido com tremor.
  const push = lerp(1, 1.16, ei(p(tc, T.chaos, T.silence)))
  const hit = exploded ? lerp(0, 0.35, eo(p(t, T.impact, T.impact + 0.7))) : 0
  const shake = exploded ? Math.exp(-se * 6) * 7 : 0
  const cam = `translate(${Math.sin(se * 60) * shake}px, ${Math.cos(se * 53) * shake}px) scale(${push + hit})`
  // Mergulho: a câmera avança até o focinho (escuro) cobrir a tela, e o escuro vira o fundo do logo.
  const dive = Math.exp(Math.log(140) * ei(p(t, T.flash - 0.2, T.logo)))

  return (
    <div className="absolute inset-0 overflow-hidden" style={{ background: PAPER }}>
      {/* Origem no focinho como ele está na tela, já com o avanço da câmera (medido nos quadros). */}
      <div className="absolute inset-0" style={{ transformOrigin: '270.5px 638.8px', transform: `scale(${dive})` }}>
      <div className="absolute inset-0" style={{ transformOrigin: '270px 520px', transform: cam }}>
        {ITEMS.map((it, i) => {
          if (tc < it.at) return null
          const s = tc - it.at
          const front = it.z > 1.5
          const land = front ? 1400 : 930 - 26 - stackOf[i] * 24
          let yy = -80 + 0.5 * 2600 * s * s
          let rot = it.rot * Math.min(1, s * 2)
          if (!front && yy >= land) {
            yy = land - Math.abs(wobble(s - Math.sqrt((land + 80) / 1300), 18, 2.5, 9))
          }
          let x = it.x
          let opacity = 1
          let scale = it.z
          if (exploded) {
            // Tudo é sugado para longe e vira um "concluído".
            x += Math.cos(it.angle) * it.speed * se
            yy += Math.sin(it.angle) * it.speed * se - 300 * se
            rot += 400 * se * (i % 2 ? 1 : -1)
            opacity = 1 - p(se, 0.35, 0.8)
            scale *= 1 - 0.4 * p(se, 0, 0.6)
          }
          const blur = front ? 3.5 : 0
          const style: CSSProperties = { left: x, top: yy, transform: `translate(-50%, -50%) rotate(${rot}deg) scale(${scale})`, opacity, filter: blur ? `blur(${blur}px)` : undefined, zIndex: front ? 30 : 5 }
          if (exploded && se < 0.5)
            return (
              <span key={i} className="absolute grid size-9 place-items-center rounded-full bg-[#FF8A3D] text-white shadow-[0_6px_16px_rgba(255,138,61,.4)]" style={style}>
                <Icon name="check" size={18} strokeWidth={3} />
              </span>
            )
          return it.kind === 'chip' ? (
            <LinkChip key={i} text={it.text} scale={0.78} style={style} />
          ) : (
            <div key={i} className="absolute aspect-video w-[96px] overflow-hidden rounded-[10px] shadow-[0_8px_20px_rgba(26,13,4,0.18)]" style={style}>
              <Art kind={it.art} className="size-full" />
            </div>
          )
        })}
        {/* onda do impacto */}
        {exploded && se < 1 && (
          <div className="absolute rounded-full border-[#FF8A3D]" style={{ left: 270, top: 540, width: 40 + eo(p(se, 0, 0.7)) * 1100, height: 40 + eo(p(se, 0, 0.7)) * 1100, borderWidth: lerp(14, 3, p(se, 0, 0.7)), transform: 'translate(-50%, -50%)', opacity: 1 - p(se, 0.15, 0.7), zIndex: 20 }} />
        )}
        <div className="absolute z-10" style={{ left: 270 - 115, top: lerp(1000, 420, enter) + y }}>
          <Fox size={230} pose={pose} eyeScale={eyeScale} look={look} blink={blink} sx={sx} sy={sy} backing={PAPER} />
        </div>
      </div>
      </div>
      {/* contador: fica fora da câmera, para não sair cortado quando ela avança */}
      <div className="absolute inset-x-0 top-[112px] z-40 flex justify-center font-['Inter_Display'] text-[28px] font-bold tracking-[-0.02em] tabular-nums" style={{ color: INK, opacity: p(t, T.chaos + 0.5, T.chaos + 0.8) * (1 - p(t, T.impact + 0.55, T.impact + 0.8)) }}>
        <span className="flex items-center gap-2 rounded-full bg-[#FFFDF9]/95 px-5 py-1.5 shadow-[0_6px_20px_rgba(26,13,4,0.12)]">
          {exploded ? (
            <span className="flex items-center gap-2" style={{ transform: `scale(${back(p(t, T.impact, T.impact + 0.4))})` }}>
              <span className="grid size-7 place-items-center rounded-full bg-[#FF8A3D] text-white">
                <Icon name="check" size={16} strokeWidth={3} />
              </span>
              {shown * 3} baixados
            </span>
          ) : (
            `+${shown * 3} links`
          )}
        </span>
      </div>
    </div>
  )
}

// ---------- 7 e 8: logo de vidro e respiro ----------
function SceneLogo({ t }: { t: number }) {
  const lt = t - T.logo
  const enter = spring(lt, 1.3, 4.5)
  const rot = lerp(-12, 0, spring(lt, 1.2, 4))
  const sweep = p(t, T.logo + 1.1, T.logo + 1.8)
  let pose = { left: 0, right: 0 }
  for (const [at, move] of [
    [T.logoEars, 'twitch'],
    [T.happy, 'happy'],
  ] as const) {
    const s = t - at
    if (s >= 0 && s <= MOVES[move].duration) {
      const q = MOVES[move].pose(s)
      pose = { left: pose.left + q.left, right: pose.right + q.right }
    }
  }
  const b = p(t, T.logoBlink, T.logoBlink + 0.26)
  const blink = b <= 0 || b >= 1 ? 1 : b < 0.45 ? 1 - b / 0.45 : b < 0.55 ? 0 : (b - 0.55) / 0.45
  const beat = Math.exp(-Math.max(0, t - T.end) * 7) * (t >= T.end ? 1 : 0)
  // Entra a partir do escuro do focinho (o mergulho da cena anterior).
  const inkIn = 1 - eo(p(t, T.logo - 0.04, T.logo + 0.28))
  return (
    <div className="absolute inset-0 overflow-hidden bg-[#070708]">
      {/* o que o vidro reflete: brilho da marca, faixas de luz e pontos que passam por trás */}
      <div className="absolute inset-0" style={{ background: `radial-gradient(48% 30% at 50% 41%, rgba(255,138,61,${0.32 + 0.1 * beat}), transparent 72%)` }} />
      {[0, 1, 2, 3].map((i) => (
        <div
          key={i}
          className="absolute h-[2px] w-[360px] rounded-full"
          style={{ left: -380 + (((lt * (90 + i * 30) + i * 220) % 1300) | 0), top: 220 + i * 70, transform: 'rotate(-24deg)', background: 'linear-gradient(90deg, transparent, rgba(255,214,170,.9), transparent)', filter: 'blur(1px)' }}
        />
      ))}
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <div key={i} className="absolute rounded-full" style={{ width: 70 + i * 14, height: 70 + i * 14, left: 60 + ((i * 97 + lt * 22 * (i % 2 ? 1 : -1)) % 420), top: 230 + ((i * 61) % 300), background: `radial-gradient(circle, rgba(255,${150 + i * 10},90,.35), transparent 70%)` }} />
      ))}

      {/* ícone: casca grossa de vidro líquido, miolo aceso, raposa em relevo */}
      <div className="absolute" style={{ left: W / 2 - 130, top: 262, width: 260, height: 260, transform: `scale(${(0.55 + 0.45 * enter) * (1 + 0.035 * beat)}) rotate(${rot}deg)`, opacity: p(lt, 0, 0.15) }}>
        <GlassCard
          live
          tint={0.05}
          blur={0}
          optics={{ bendMode: 'bezel', bendDepth: 0.55, refraction: 2.6, dispersion: 0.25, borderAlpha: 0.45, borderColor: '#ffffff', borderWidth: 1.2 } as never}
          className="absolute inset-0 rounded-[68px]"
        >
          <div className="absolute inset-[30px] overflow-hidden rounded-[44px] shadow-[inset_0_2px_14px_rgba(255,255,255,.45),inset_0_-14px_30px_rgba(120,30,0,.45),0_0_40px_rgba(255,138,61,.55)]" style={{ background: 'radial-gradient(90% 80% at 50% 20%, #FFC489 0%, #FF8A3D 45%, #E0561C 100%)' }}>
            <div className="absolute inset-0 grid place-items-center" style={{ filter: 'drop-shadow(0 6px 8px rgba(110,30,0,.55)) drop-shadow(0 -1px 0 rgba(255,255,255,.6))' }}>
              <Fox size={142} pose={pose} blink={blink} fill="#FFF3E6" eye="#C2410C" style={{ marginTop: 4 }} />
            </div>
            <div className="absolute inset-0" style={{ background: `linear-gradient(115deg, transparent ${lerp(-20, 100, sweep) - 18}%, rgba(255,255,255,.55) ${lerp(-20, 100, sweep)}%, transparent ${lerp(-20, 100, sweep) + 18}%)`, mixBlendMode: 'screen', opacity: sweep > 0 && sweep < 1 ? 1 : 0 }} />
          </div>
        </GlassCard>
      </div>

      <div className="absolute inset-x-0 top-[580px] flex flex-col items-center text-center">
        <div className="font-['Inter_Display'] text-[48px] font-bold tracking-[-0.03em] text-white">
          {[...'Fenec Download'].map((c, i) => {
            const k = eo(p(t, T.name + i * 0.04, T.name + 0.5 + i * 0.04))
            return (
              <span key={i} className="inline-block whitespace-pre" style={{ opacity: k, transform: `translateY(${(1 - k) * 18}px)`, filter: k < 1 ? `blur(${(1 - k) * 6}px)` : undefined }}>
                {c}
              </span>
            )
          })}
        </div>
        <div className="mt-2 text-[18px] text-white/60" style={{ opacity: eo(p(t, T.tagline, T.tagline + 0.5)), transform: `translateY(${(1 - eo(p(t, T.tagline, T.tagline + 0.5))) * 12}px)` }}>
          Cole o link. O Fenec busca.
        </div>
        <div className="mt-9 flex gap-2">
          {['Grátis', 'Windows', 'macOS', 'Linux'].map((c, i) => {
            const k = back(p(t, T.chips + i * 0.1, T.chips + 0.5 + i * 0.1))
            return (
              <div key={c} style={{ opacity: p(t, T.chips + i * 0.1, T.chips + 0.2 + i * 0.1), transform: `scale(${0.6 + 0.4 * k})` }}>
                <GlassButton size="md" className={`!px-4 !text-[14px] !font-medium ${i === 0 ? 'bg-fenec text-white' : ''}`} material={i === 0 ? 'tinted' : 'clear'}>
                  {c}
                </GlassButton>
              </div>
            )
          })}
        </div>
        <div className="mt-8 flex items-center gap-2 text-[13.5px] text-white/40" style={{ opacity: eo(p(t, T.site, T.site + 0.5)) }}>
          <Icon name="github" size={15} /> github.com/DhionathanRibeiro/Fenec-Download
        </div>
      </div>
      <div className="absolute inset-0" style={{ background: INK, opacity: inkIn }} />
    </div>
  )
}

// ---------- montagem ----------
const SCENES: { key: string; from: number; to: number; render: (t: number) => ReactNode }[] = [
  { key: 'intro', from: 0, to: T.bento, render: (t) => <SceneIntro t={t} /> },
  { key: 'bento', from: T.bento - 0.32, to: T.chaos + 1.4, render: (t) => <SceneBento t={t} /> },
  { key: 'chaos', from: T.chaos - 0.1, to: T.logo, render: (t) => <SceneChaos t={t} /> },
  { key: 'logo', from: T.logo, to: DURATION2 + 1, render: (t) => <SceneLogo t={t} /> },
]

function Promo2() {
  const start = Number(new URLSearchParams(location.search).get('t') ?? 0)
  const [t, setT] = useState(start)
  useEffect(() => {
    let id = 0
    const t0 = performance.now()
    const loop = () => {
      setT(RENDERING ? performance.now() / 1000 : start + (performance.now() - t0) / 1000)
      id = requestAnimationFrame(loop)
    }
    id = requestAnimationFrame(loop)
    ;(window as unknown as { __ready: boolean }).__ready = true
    return () => cancelAnimationFrame(id)
  }, [start])

  // Chicote do intro para o mosaico: um sai pela esquerda, o outro entra pela direita.
  const whip = eio(p(t, T.bento - 0.3, T.bento))
  return (
    <div className="relative overflow-hidden" style={{ width: W, height: H, background: PAPER }}>
      {SCENES.map((s) => {
        if (t < s.from - 0.5 || t >= s.to) return null
        const visible = t >= s.from
        let x = 0
        if (s.key === 'intro') x = -W * whip
        if (s.key === 'bento' && t < T.bento) x = W * (1 - whip)
        return (
          <div key={s.key} className="absolute inset-0" style={{ visibility: visible ? 'visible' : 'hidden', transform: x ? `translateX(${x}px)` : undefined, filter: x ? `blur(${(Math.sin(Math.PI * whip) * 4).toFixed(2)}px)` : undefined, zIndex: s.key === 'chaos' && t < T.chaos + 1.4 ? 0 : 1 }}>
            {s.render(t)}
          </div>
        )
      })}
      {!RENDERING && <div className="fixed top-1 right-1 z-[200] rounded bg-black/70 px-1.5 font-mono text-[11px] text-white">{t.toFixed(2)}s</div>}
    </div>
  )
}

;(window as unknown as { __duration: number; __takeInputs: () => unknown[] }).__duration = DURATION2
;(window as unknown as { __takeInputs: () => unknown[] }).__takeInputs = () => []
// Borrão de movimento: nos movimentos rápidos (chicotes, queda, impacto, entrada do logo) o
// gravador usa mais subquadros, para o rastro ficar contínuo e não virar cópias.
const FAST: [number, number][] = [
  [T.leap - 0.05, T.leap + 0.4],
  [T.bento - 0.35, T.bento + 0.05],
  ...T.tiles.slice(1).map((x): [number, number] => [x - 0.35, x + 0.05]),
  [T.reveal - 0.05, T.reveal + 0.85],
  [T.chaos - 0.2, T.chaos + 0.9],
  [T.wind, T.impact + 0.9],
  [T.logo - 0.1, T.logo + 0.9],
]
;(window as unknown as { __subframes: (t: number) => number }).__subframes = (t) => (FAST.some(([a, b]) => t >= a && t <= b) ? 12 : 4)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <GlassStyles />
    <Promo2 />
  </StrictMode>,
)
