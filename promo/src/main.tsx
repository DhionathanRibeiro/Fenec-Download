// Vídeo de apresentação do Fenec Download (vertical, 1080×1920).
// Cada cena é uma função do tempo `t` (em segundos). Os componentes de vidro são os mesmos do app;
// os toques são cliques de verdade, enviados pelo gravador (render.cjs) na hora marcada.
import { StrictMode, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'

import '@/styles.css'
import { GlassButton } from '@/components/liquid-glass/glass-button'
import { GlassCard } from '@/components/liquid-glass/glass-card'
import { GlassStyles } from '@/components/liquid-glass/glass-layer'
import { createToaster, GlassToaster } from '@/components/liquid-glass/glass-toast'
import { Switch as LiquidSwitch } from '@/components/liquid-glass/controls/Switch'
import { Icon } from '@/icons'
import { ProgressBar, Segmented, Select, Surface, Toggle } from '@/ui'
import logoSvg from '../../renderer/public/assets/logo.svg?raw'

import { SCENES, DURATION } from './timeline'

const LOGO_D = /\sd="([^"]+)"/.exec(logoSvg)![1]
const W = 540
const H = 960

// ---------- tempo e movimento ----------
const clamp01 = (x: number) => Math.max(0, Math.min(1, x))
const p = (t: number, a: number, b: number) => clamp01((t - a) / (b - a))
const lerp = (a: number, b: number, k: number) => a + (b - a) * k
const eo = (x: number) => 1 - Math.pow(1 - x, 3)
const eio = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2)
const expo = (x: number) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x))
const back = (x: number) => {
  const c1 = 1.5
  const c3 = c1 + 1
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2)
}

// Entrada padrão de um elemento: sobe, aparece e perde o desfoque.
function rise(t: number, at: number, dur = 0.6, dist = 18): CSSProperties {
  const k = eo(p(t, at, at + dur))
  return { opacity: k, transform: `translateY(${(1 - k) * dist}px)`, filter: k < 1 ? `blur(${(1 - k) * 8}px)` : undefined }
}

// ---------- toques de verdade ----------
type Input = { type: 'down' | 'up' | 'move'; x: number; y: number }
const inputs: Input[] = []
const RENDERING = location.search.includes('render')
declare global {
  interface Window {
    __takeInputs: () => Input[]
    __duration: number
    __ready: boolean
  }
}
window.__takeInputs = () => inputs.splice(0)
window.__duration = DURATION

let touchListener: ((i: Input) => void) | null = null
function send(type: Input['type'], el: Element | null, dx = 0, dy = 0) {
  if (!el) return
  const r = el.getBoundingClientRect()
  const i = { type, x: Math.round(r.left + r.width / 2 + dx), y: Math.round(r.top + r.height / 2 + dy) }
  touchListener?.(i)
  if (RENDERING) inputs.push(i)
  else if (type === 'up') (el as HTMLElement).click?.()
}

// Dispara `fn` uma vez quando o tempo passa por `at`.
function useCue(t: number, at: number, fn: () => void) {
  const last = useRef(-1)
  const f = useRef(fn)
  f.current = fn
  useEffect(() => {
    if (last.current < at && t >= at) f.current()
    last.current = t
  }, [t, at])
}

const find = (root: HTMLElement | null, sel: string, text?: string) =>
  root ? ([...root.querySelectorAll(sel)].find((e) => text == null || e.textContent?.trim() === text) ?? null) : null

// O dedo: um círculo suave onde o vídeo "toca".
function Touch() {
  const [s, setS] = useState<{ x: number; y: number; down: boolean; n: number } | null>(null)
  useEffect(() => {
    touchListener = (i) => setS((o) => ({ x: i.x, y: i.y, down: i.type === 'down' ? true : i.type === 'up' ? false : (o?.down ?? false), n: (o?.n ?? 0) + 1 }))
    return () => {
      touchListener = null
    }
  }, [])
  if (!s) return null
  return (
    <div
      className="pointer-events-none absolute z-[100] rounded-full border border-white/70 bg-white/25 shadow-[0_4px_24px_rgba(0,0,0,0.35)] transition-[transform,opacity] duration-200"
      style={{ left: s.x - 17, top: s.y - 17, width: 34, height: 34, transform: `scale(${s.down ? 0.78 : 1})`, opacity: s.down ? 1 : 0 }}
    />
  )
}

// ---------- peças visuais ----------
function Glow({ x = 50, y = 42, size = 70, alpha = 0.16 }: { x?: number; y?: number; size?: number; alpha?: number }) {
  return <div className="absolute inset-0" style={{ background: `radial-gradient(${size}% 45% at ${x}% ${y}%, rgba(255,138,61,${alpha}), transparent 70%)` }} />
}

function Eyebrow({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return (
    <div className="text-[13px] font-semibold tracking-[0.18em] text-fenec uppercase" style={style}>
      {children}
    </div>
  )
}

function Title({ children, style, className = '' }: { children: ReactNode; style?: CSSProperties; className?: string }) {
  return (
    <h1 className={`font-['Inter_Display'] text-[34px] leading-[1.08] font-bold tracking-[-0.02em] whitespace-pre-line text-white ${className}`} style={style}>
      {children}
    </h1>
  )
}

// Miniaturas desenhadas (nada de imagem de terceiros).
function Art({ kind, className = '' }: { kind: 'dunes' | 'ocean' | 'city' | 'forest' | 'vinyl'; className?: string }) {
  const sky = { dunes: ['#ffb36b', '#c2456a'], ocean: ['#8fd3ff', '#2a5bd7'], city: ['#6a4cff', '#170f3a'], forest: ['#c6f08a', '#1f6b45'], vinyl: ['#ff8a3d', '#3a1606'] }[kind]
  const id = `a-${kind}`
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
          <path d="M0 62 C30 48 60 50 90 60 S140 58 160 50 V90 H0Z" fill="#7a2a3c" />
          <path d="M0 74 C40 60 80 66 110 74 S150 72 160 68 V90 H0Z" fill="#3d1220" />
        </>
      )}
      {kind === 'ocean' && (
        <>
          <circle cx="40" cy="30" r="10" fill="#fff" opacity=".85" />
          <path d="M0 58 Q20 52 40 58 T80 58 T120 58 T160 58 V90 H0Z" fill="#1c3f9e" />
          <path d="M0 70 Q20 64 40 70 T80 70 T120 70 T160 70 V90 H0Z" fill="#102a6b" />
        </>
      )}
      {kind === 'city' && (
        <>
          {[8, 30, 46, 70, 92, 110, 132].map((x, i) => (
            <rect key={x} x={x} y={40 + ((i * 17) % 26)} width={16 + (i % 3) * 4} height="60" fill={i % 2 ? '#2b1d66' : '#3a2a85'} />
          ))}
          {[14, 36, 52, 76, 98, 116, 138].map((x, i) => (
            <rect key={x} x={x} y={52 + ((i * 11) % 20)} width="3" height="3" fill="#ffd27a" />
          ))}
        </>
      )}
      {kind === 'forest' && (
        <>
          {[0, 22, 44, 66, 88, 110, 132, 154].map((x, i) => (
            <path key={x} d={`M${x} 90 L${x + 12} ${34 + (i % 3) * 8} L${x + 24} 90Z`} fill={i % 2 ? '#174d33' : '#21653f'} />
          ))}
        </>
      )}
      {kind === 'vinyl' && (
        <>
          <circle cx="80" cy="45" r="32" fill="#140804" />
          <circle cx="80" cy="45" r="22" fill="none" stroke="#2c140a" strokeWidth="1" />
          <circle cx="80" cy="45" r="10" fill="#ff8a3d" />
          <circle cx="80" cy="45" r="2" fill="#140804" />
        </>
      )}
    </svg>
  )
}

function Logo({ size, style }: { size: number; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 705 734" width={size} height={(size * 734) / 705} style={style}>
      <defs>
        <linearGradient id="lg-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFB36B" />
          <stop offset="1" stopColor="#FF7A2F" />
        </linearGradient>
      </defs>
      <path d={LOGO_D} fill="url(#lg-fill)" fillRule="evenodd" />
    </svg>
  )
}

// ---------- cena 1: o logo desenhado por linhas de luz ----------
function SceneLogo({ t }: { t: number }) {
  const path = useRef<SVGPathElement>(null)
  const [head, setHead] = useState<{ x: number; y: number } | null>(null)
  const draw = eio(p(t, 0.25, 2.7))
  const fill = eo(p(t, 2.3, 3.3))
  const turn = eo(p(t, 0, 3.6))
  const out = eio(p(t, 4.85, 5.4))
  useLayoutEffect(() => {
    const el = path.current
    if (!el) return
    const len = el.getTotalLength()
    const pt = el.getPointAtLength(len * Math.min(0.9999, draw))
    setHead({ x: pt.x, y: pt.y })
  }, [draw])
  const word = 'Fenec Download'
  const shine = p(t, 3.3, 4.3)

  return (
    <div className="absolute inset-0 bg-[#0b0b0d]">
      <Glow y={36} alpha={0.05 + 0.13 * fill} size={lerp(40, 80, fill)} />
      {/* linhas de construção */}
      <div className="absolute inset-0" style={{ opacity: 1 - fill * 0.85 }}>
        {[
          { top: 330, rot: -12 },
          { top: 250, rot: 78 },
          { top: 410, rot: -12 },
        ].map((l, i) => (
          <div
            key={i}
            className="absolute left-1/2 h-px w-[720px] bg-white/18"
            style={{ top: l.top, transform: `translateX(-50%) rotate(${l.rot * (1 - turn * 0.6)}deg) scaleX(${eo(p(t, i * 0.15, 0.9 + i * 0.15))})` }}
          />
        ))}
        <div className="absolute rounded-full border border-white/12" style={{ left: 270 - 150, top: 330 - 150, width: 300, height: 300, transform: `scale(${eo(p(t, 0.2, 1.4))})` }} />
      </div>
      {/* o logo, girando em perspectiva até assentar */}
      <div
        className="absolute left-1/2 top-[205px]"
        style={{
          width: 250,
          marginLeft: -125,
          transform: `perspective(900px) rotateY(${lerp(-48, 0, turn)}deg) rotateX(${lerp(18, 0, turn)}deg) rotateZ(${lerp(-14, 0, turn)}deg) scale(${lerp(0.82, 1, turn) * lerp(1, 7, out)})`,
          opacity: 1 - p(t, 5.1, 5.4),
        }}
      >
        <svg viewBox="0 0 705 734" width={250} height={260} overflow="visible">
          <defs>
            <linearGradient id="g1" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#FFB36B" />
              <stop offset="1" stopColor="#FF7A2F" />
            </linearGradient>
            <linearGradient id="shine" x1="0" y1="0" x2="1" y2="0" gradientTransform={`translate(${lerp(-1.2, 1.2, shine)} 0)`}>
              <stop offset="0.35" stopColor="#fff" stopOpacity="0" />
              <stop offset="0.5" stopColor="#fff" stopOpacity="0.55" />
              <stop offset="0.65" stopColor="#fff" stopOpacity="0" />
            </linearGradient>
            <mask id="reveal" maskUnits="userSpaceOnUse">
              <path d={LOGO_D} fill="none" stroke="#fff" strokeWidth="40" pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - draw} />
            </mask>
            <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="6" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <path ref={path} d={LOGO_D} fill="none" stroke="none" />
          <g mask="url(#reveal)" opacity={1 - p(t, 2.8, 3.6)} filter="url(#glow)">
            <path d={LOGO_D} fill="none" stroke="#ffd7b0" strokeWidth="5" strokeLinecap="round" pathLength={1000} strokeDasharray="0 7" />
          </g>
          <path d={LOGO_D} fill="url(#g1)" fillRule="evenodd" opacity={fill} />
          {shine > 0 && shine < 1 && <path d={LOGO_D} fill="url(#shine)" fillRule="evenodd" />}
          {head && draw > 0 && draw < 1 && (
            <g transform={`translate(${head.x} ${head.y})`}>
              <circle r="26" fill="#ff8a3d" opacity=".35" filter="url(#glow)" />
              <circle r="9" fill="#fff" />
            </g>
          )}
        </svg>
      </div>
      {/* nome, letra por letra */}
      <div className="absolute inset-x-0 top-[505px] text-center" style={{ opacity: 1 - out }}>
        <div className="font-['Inter_Display'] text-[46px] font-bold tracking-[-0.025em] text-white">
          {[...word].map((c, i) => {
            const k = eo(p(t, 3.0 + i * 0.045, 3.6 + i * 0.045))
            return (
              <span key={i} className="inline-block whitespace-pre" style={{ opacity: k, transform: `translateY(${(1 - k) * 16}px)`, filter: `blur(${(1 - k) * 6}px)` }}>
                {c}
              </span>
            )
          })}
        </div>
        <div className="mt-2 text-[17px] text-white/55" style={rise(t, 3.9)}>
          Vídeos e músicas, em um link.
        </div>
      </div>
      {/* passagem: um círculo creme cresce e vira a próxima cena */}
      <div className="absolute rounded-full bg-[#f7efe6]" style={{ left: W / 2 - 700, top: 330 - 700, width: 1400, height: 1400, transform: `scale(${expo(p(t, 5.0, 5.4))})` }} />
    </div>
  )
}

// ---------- cena 2: tipografia cinética com uma cápsula de vidro ----------
const ROW_WORDS = ['vídeo', 'áudio', 'playlist', 'legendas', '4K', 'MP3', 'MP4', 'FLAC', 'cortes']
function SceneType({ t, lt }: { t: number; lt: number }) {
  const words = ['Cole.', 'Escolha.', 'Baixe.']
  const idx = lt < 1.05 ? 0 : lt < 2.0 ? 1 : 2
  const since = lt - [0, 1.05, 2.0][idx]
  const zoom = eio(p(lt, 3.0, 3.95))
  const k = eo(p(since, 0, 0.45))
  return (
    <div className="absolute inset-0 overflow-hidden bg-[#f7efe6]" data-theme="light">
      {Array.from({ length: 19 }, (_, r) => {
        const dir = r % 2 ? 1 : -1
        const shift = ((lt * (34 + (r % 3) * 14) * dir) % 260) - 260
        return (
          <div
            key={r}
            className="absolute left-0 font-['Inter_Display'] text-[30px] font-light whitespace-nowrap text-[#1a0d04]/14"
            style={{ top: r * 52 - 10, transform: `translateX(${shift}px)` }}
          >
            {Array.from({ length: 6 }, () => ROW_WORDS.slice(r % 5).concat(ROW_WORDS.slice(0, r % 5)).join('  ')).join('  ')}
          </div>
        )
      })}
      {/* palavra central dentro do vidro: as linhas de texto se curvam atrás dela */}
      <div className="absolute inset-x-0 top-[438px] flex justify-center" style={{ opacity: 1 - p(lt, 2.95, 3.2) }}>
        <GlassCard live tint={0.35} blur={0} className="flex h-[84px] items-center rounded-full px-9" style={{ transform: `scale(${lerp(0.7, 1, back(p(lt, 0, 0.5)))})` }}>
          <span
            className="font-['Inter_Display'] text-[46px] font-bold tracking-[-0.03em] text-[#1a0d04]"
            style={{ opacity: k, transform: `translateY(${(1 - k) * 22}px)`, filter: `blur(${(1 - k) * 8}px)`, display: 'inline-block' }}
          >
            {words[idx].replace('.', '')}
            <span className="text-fenec">.</span>
          </span>
        </GlassCard>
      </div>
      {/* "Baixe." cresce até a letra escura cobrir a tela */}
      {lt > 2.95 && (
        <div
          className="absolute top-[438px] flex h-[84px] items-center font-['Inter_Display'] text-[46px] font-bold tracking-[-0.03em] text-[#1a0d04]"
          style={{ left: W / 2 - 74, transformOrigin: '13px 46px', transform: `scale(${lerp(1, 90, Math.pow(zoom, 2.2))})` }}
        >
          Baixe<span className="text-fenec">.</span>
        </div>
      )}
    </div>
  )
}

// ---------- cena 3: vidro líquido de verdade ----------
function SceneGlass({ t, lt }: { t: number; lt: number }) {
  const root = useRef<HTMLDivElement>(null)
  const link = 'youtube.com/watch?v=fenec'
  const typed = link.slice(0, Math.round(link.length * p(lt, 2.85, 4.0)))
  const lensIn = back(p(lt, 0.35, 0.95))
  const lensOut = eio(p(lt, 2.35, 2.8))
  const a = p(lt, 0.4, 2.6) * Math.PI * 2
  const lx = W / 2 + Math.sin(a) * 120
  const ly = 330 + Math.sin(a * 2) * 70
  const up = eio(p(lt, 2.3, 3.0))
  const exit = eio(p(lt, 5.15, 5.6))
  useCue(lt, 4.35, () => send('down', find(root.current, '[aria-label="Analisar"]')))
  useCue(lt, 4.65, () => send('up', find(root.current, '[aria-label="Analisar"]')))
  const sites = ['YouTube', 'Instagram', 'TikTok', 'SoundCloud', 'Vimeo', 'X']

  return (
    <div ref={root} className="absolute inset-0 overflow-hidden bg-[#0b0b0d]" style={{ opacity: 1 - p(lt, 5.4, 5.6) }}>
      {/* manchas de cor em movimento: é o que o vidro curva */}
      {[
        { c: '#ff8a3d', x: 90, y: 260, r: 190, s: 1 },
        { c: '#ff4f6d', x: 430, y: 560, r: 170, s: -1.3 },
        { c: '#ffb36b', x: 300, y: 820, r: 210, s: 0.8 },
      ].map((b, i) => (
        <div
          key={i}
          className="absolute rounded-full"
          style={{
            left: b.x - b.r + Math.sin(lt * 0.9 * b.s + i) * 40,
            top: b.y - b.r + Math.cos(lt * 0.7 * b.s + i) * 40,
            width: b.r * 2,
            height: b.r * 2,
            background: `radial-gradient(circle, ${b.c}, transparent 68%)`,
            opacity: 0.55,
          }}
        />
      ))}
      <div className="absolute inset-0 opacity-30" style={{ backgroundImage: 'radial-gradient(rgba(255,255,255,.35) 1px, transparent 1px)', backgroundSize: '22px 22px' }} />

      <div className="absolute inset-x-0 top-[96px] text-center" style={{ ...rise(lt, 0.1), transform: `translateY(${-up * 20 - exit * 40}px)` }}>
        <Eyebrow>O diferencial</Eyebrow>
      </div>
      <div
        className="absolute inset-x-0 text-center font-['Inter_Display'] text-[104px] leading-[0.92] font-black tracking-[-0.045em] text-white"
        style={{ top: 225, transform: `translateY(${lerp(0, -70, up) - exit * 60}px) scale(${lerp(1, 0.62, up)})`, opacity: eo(p(lt, 0, 0.5)) * (1 - exit) }}
      >
        Liquid
        <br />
        Glass
      </div>
      {/* a lente percorre o título e o deforma */}
      {lensOut < 1 && (
        <GlassCard
          live
          tint={0.04}
          blur={0}
          optics={{ bendMode: 'bezel', bendDepth: 1, refraction: 2.4, dispersion: 0.8, zoom: 0.35 } as never}
          className="absolute rounded-full"
          style={{ left: lx - 95, top: ly - 95, width: 190, height: 190, transform: `scale(${lensIn * (1 - lensOut)})` }}
        />
      )}

      {/* o campo de link do app */}
      <div className="absolute inset-x-[36px] top-[455px]" style={{ ...rise(lt, 2.55, 0.7, 40), transform: `translateY(${(1 - eo(p(lt, 2.55, 3.25))) * 40 - exit * 50}px)`, opacity: eo(p(lt, 2.55, 3.1)) * (1 - exit) }}>
        <GlassCard className="flex h-[62px] items-center gap-3 rounded-full pr-2 pl-5 text-left">
          <Icon name="link" size={19} className="shrink-0 text-white/60" />
          <span className="min-w-0 flex-1 truncate text-[17px] text-white">
            {typed || <span className="text-white/40">Cole um link de vídeo ou música</span>}
            {typed && typed.length < link.length + 1 && <span className="ml-px inline-block h-[20px] w-[2px] translate-y-[4px] bg-fenec" style={{ opacity: Math.floor(lt * 2.4) % 2 ? 1 : 0.15 }} />}
          </span>
          <GlassButton material="tinted" size="lg" aria-label="Analisar" className="w-12 !px-0 bg-fenec text-white">
            <Icon name="arrowRight" size={20} className="shrink-0" />
          </GlassButton>
        </GlassCard>
      </div>
      <div className="absolute inset-x-[30px] top-[545px] flex flex-wrap justify-center gap-2.5" style={{ opacity: 1 - exit }}>
        {sites.map((s, i) => (
          <div key={s} style={rise(lt, 3.1 + i * 0.08, 0.5, 14)}>
            <GlassButton size="md" className="!px-4 !text-[14px] !font-medium">
              {s}
            </GlassButton>
          </div>
        ))}
      </div>
      <div className="absolute inset-x-0 top-[700px] px-10 text-center" style={{ ...rise(lt, 3.4), opacity: eo(p(lt, 3.4, 4)) * (1 - exit) }}>
        <Title className="!text-[30px]">Cada botão é{'\n'}vidro que se move.</Title>
        <div className="mt-3 text-[16px] text-white/55">Ele curva, aumenta e reflete o que passa por trás.</div>
      </div>
    </div>
  )
}

// Os botões de navegação do app, de vidro, como uma doca no rodapé das cenas de interface.
function Dock({ active, lt }: { active: number; lt: number }) {
  const icons = ['download', 'layers', 'clock', 'settings'] as const
  return (
    <div className="absolute inset-x-0 top-[848px] flex justify-center gap-3.5" style={rise(lt, 0.35, 0.6, 30)}>
      {icons.map((ic, i) => (
        <GlassButton key={ic} material={i === active ? 'tinted' : 'clear'} size="lg" aria-label={ic} className={`!h-14 w-14 !px-0 ${i === active ? 'bg-fenec text-white' : ''}`}>
          <Icon name={ic} size={23} strokeWidth={i === active ? 2.1 : 1.75} className="shrink-0" />
        </GlassButton>
      ))}
    </div>
  )
}

// ---------- cena 4: as opções de um download ----------
function SceneOptions({ lt }: { lt: number }) {
  const root = useRef<HTMLDivElement>(null)
  const [mode, setMode] = useState<'video' | 'audio'>('video')
  const [quality, setQuality] = useState('1080')
  const [vfmt, setVfmt] = useState('mp4')
  const [afmt, setAfmt] = useState('mp3')
  const [subs, setSubs] = useState(false)
  const [sponsor, setSponsor] = useState(false)
  const [meta, setMeta] = useState(false)
  const click = (at: number, sel: string, text?: string) => {
    useCue(lt, at, () => send('down', find(root.current, sel, text)))
    useCue(lt, at + 0.22, () => send('up', find(root.current, sel, text)))
  }
  click(1.25, '[role=tab],[role=radio]', '4K')
  click(1.95, '[role=tab],[role=radio]', 'MKV')
  click(2.65, '[role=tab],[role=radio]', 'Áudio')
  click(3.35, '[role=tab],[role=radio]', 'FLAC')
  click(3.75, 'button', 'Legendas')
  click(4.05, 'button', 'Pular patrocínios')
  // (Capa e metadados liga junto, para fechar a cena com tudo aceso)
  useCue(lt, 4.3, () => setMeta(true))
  const exit = eio(p(lt, 4.25, 4.6))

  const field = (label: string, node: ReactNode, at: number) => (
    <div className="flex items-center justify-between gap-3 px-4 py-3" style={rise(lt, at, 0.5, 12)}>
      <span className="text-[14px] text-white/60">{label}</span>
      {node}
    </div>
  )
  return (
    <div ref={root} className="absolute inset-0 overflow-hidden bg-[#0b0b0d]" style={{ opacity: 1 - exit, transform: `translateY(${-exit * 40}px)` }}>
      <Glow y={20} alpha={0.14} />
      <div className="absolute inset-x-[34px] top-[128px]">
        <div style={rise(lt, 0.05)}>
          <Eyebrow>Do seu jeito</Eyebrow>
        </div>
        <Title className="mt-3" style={rise(lt, 0.15)}>
          {'Vídeo ou áudio,\nna qualidade\nque você quiser.'}
        </Title>
      </div>
      <div className="absolute inset-x-[26px] top-[362px] flex flex-col gap-3">
        <Surface className="flex items-center gap-3.5 p-3" >
          <div className="aspect-video w-[128px] shrink-0 overflow-hidden rounded-[12px]" style={rise(lt, 0.3)}>
            <Art kind="dunes" className="size-full" />
          </div>
          <div className="min-w-0" style={rise(lt, 0.38)}>
            <div className="text-[16px] leading-snug font-semibold text-white">Dunas ao pôr do sol</div>
            <div className="mt-1 text-[13px] text-white/50">Fenec Studio · 4:12 · até 4K</div>
          </div>
        </Surface>
        <Surface className="divide-y divide-white/[0.07] py-1">
          {field(
            'Tipo',
            <Segmented
              label="Tipo"
              value={mode}
              onChange={setMode}
              options={[
                { value: 'video', label: 'Vídeo', icon: 'film' },
                { value: 'audio', label: 'Áudio', icon: 'music' },
              ]}
            />,
            0.5,
          )}
          {mode === 'video'
            ? field('Qualidade', <Segmented label="Qualidade" value={quality} onChange={setQuality} options={['4K', '1080', '720'].map((v) => ({ value: v, label: v === '4K' ? '4K' : `${v}p` }))} />, 0.6)
            : field('Qualidade', <span className="text-[14px] font-medium text-white">Máxima · 320 kbps</span>, 0)}
          {mode === 'video'
            ? field('Formato', <Segmented label="Formato" value={vfmt} onChange={setVfmt} options={['mp4', 'mkv', 'webm'].map((v) => ({ value: v, label: v.toUpperCase() }))} />, 0.7)
            : field('Formato', <Segmented label="Formato" value={afmt} onChange={setAfmt} options={['mp3', 'm4a', 'flac'].map((v) => ({ value: v, label: v.toUpperCase() }))} />, 0)}
          <div className="flex flex-wrap gap-2 px-4 py-3.5" style={rise(lt, 0.8, 0.5, 12)}>
            <Toggle on={meta} icon="image" label="Capa e metadados" onClick={() => setMeta((v) => !v)} />
            <Toggle on={subs} icon="captions" label="Legendas" onClick={() => setSubs((v) => !v)} />
            <Toggle on={sponsor} icon="zap" label="Pular patrocínios" onClick={() => setSponsor((v) => !v)} />
          </div>
        </Surface>
      </div>
      <Dock active={0} lt={lt} />
    </div>
  )
}

// ---------- cena 5: ajustes com as chaves Liquid Glass e o menu de vidro ----------
function SceneSettings({ lt }: { lt: number }) {
  const root = useRef<HTMLDivElement>(null)
  const [on, setOn] = useState([false, false, false])
  const [rate, setRate] = useState('')
  const sw = (i: number, at: number) => {
    useCue(lt, at, () => send('down', root.current?.querySelectorAll('[role=switch]')[i] ?? null))
    useCue(lt, at + 0.32, () => send('up', root.current?.querySelectorAll('[role=switch]')[i] ?? null))
  }
  sw(0, 0.75)
  sw(1, 1.3)
  sw(2, 1.85)
  const trigger = () => find(root.current, '[data-slot=select-trigger]') ?? find(root.current, 'button', rate ? '2 MB/s' : 'Sem limite')
  useCue(lt, 2.55, () => send('down', trigger()))
  useCue(lt, 2.7, () => send('up', trigger()))
  const option = () => find(document.body, '[role=option]', '2 MB/s')
  useCue(lt, 3.35, () => send('move', option()))
  useCue(lt, 3.6, () => send('down', option()))
  useCue(lt, 3.72, () => send('up', option()))
  const exit = eio(p(lt, 4.0, 4.4))
  const rows: [string, string][] = [
    ['Detectar links copiados', 'Sugere baixar quando você copia um link.'],
    ['Notificações', 'Avisa quando o download termina.'],
    ['Atualizações automáticas', 'Novas versões direto do GitHub.'],
  ]
  return (
    <div ref={root} className="absolute inset-0 overflow-hidden bg-[#0b0b0d]" style={{ opacity: 1 - exit, transform: `translateY(${-exit * 40}px)` }}>
      <Glow y={80} alpha={0.12} />
      <div className="absolute inset-x-[34px] top-[128px]">
        <div style={rise(lt, 0.05)}>
          <Eyebrow>Ajustes</Eyebrow>
        </div>
        <Title className="mt-3" style={rise(lt, 0.15)}>
          {'Chaves de vidro\nque se deformam\nno toque.'}
        </Title>
      </div>
      <div className="absolute inset-x-[26px] top-[362px] flex flex-col gap-4">
        <Surface className="divide-y divide-white/[0.07]">
          {rows.map(([label, desc], i) => (
            <div key={label} className="px-4 py-4" style={rise(lt, 0.3 + i * 0.08, 0.5, 12)}>
              <LiquidSwitch
                size="lg"
                label={label}
                description={desc}
                checked={on[i]}
                onChange={(v) => setOn((o) => o.map((x, j) => (j === i ? v : x)))}
                color="#ff8a3d"
                theme="dark"
              />
            </div>
          ))}
        </Surface>
        <Surface>
          <div className="flex items-center justify-between gap-4 px-4 py-3.5" style={rise(lt, 0.6, 0.5, 12)}>
            <span className="text-[15px] text-white">Limite de velocidade</span>
            <Select label="Limite de velocidade" value={rate} onChange={setRate} options={[['', 'Sem limite'], ['500K', '500 KB/s'], ['1M', '1 MB/s'], ['2M', '2 MB/s'], ['5M', '5 MB/s'], ['10M', '10 MB/s']]} />
          </div>
        </Surface>
      </div>
      <Dock active={3} lt={lt} />
    </div>
  )
}

// ---------- cena 6: a fila de downloads ----------
const notify = createToaster()
function SceneQueue({ lt }: { lt: number }) {
  useCue(lt, 2.15, () => notify.success('Download concluído', { description: 'Dunas ao pôr do sol.mp4', duration: 5000 }))
  const items = [
    { kind: 'dunes' as const, title: 'Dunas ao pôr do sol', size: 412, speed: 11.8, start: 0.2, dur: 1.9, fmt: 'MP4 · 4K' },
    { kind: 'vinyl' as const, title: 'Lo-fi para estudar — álbum completo', size: 96, speed: 6.4, start: 0.45, dur: 2.6, fmt: 'Playlist · 12 faixas' },
    { kind: 'ocean' as const, title: 'Ondas do mar (som ambiente)', size: 58, speed: 4.2, start: 0.8, dur: 3.4, fmt: 'FLAC' },
    { kind: 'city' as const, title: 'Cidade à noite em timelapse', size: 230, speed: 9.1, start: 1.2, dur: 4.5, fmt: 'MKV · 1080p' },
  ]
  const exit = eio(p(lt, 3.3, 3.6))
  return (
    <div className="absolute inset-0 overflow-hidden bg-[#0b0b0d]" style={{ opacity: 1 - exit }}>
      <Glow y={18} alpha={0.13} />
      <div className="absolute inset-x-[34px] top-[128px]">
        <div style={rise(lt, 0.05)}>
          <Eyebrow>Downloads</Eyebrow>
        </div>
        <Title className="mt-3" style={rise(lt, 0.15)}>
          {'Playlists inteiras,\nvários ao mesmo\ntempo.'}
        </Title>
      </div>
      <Surface className="absolute inset-x-[22px] top-[362px] p-1.5">
        {items.map((it, i) => {
          const k = p(lt, it.start, it.start + it.dur)
          const done = k >= 1
          const pct = Math.floor(k * 100)
          const playlist = it.fmt.startsWith('Playlist')
          return (
            <div key={it.title} className="flex items-center gap-3 rounded-[14px] p-2.5" style={rise(lt, 0.2 + i * 0.08, 0.5, 14)}>
              <div className="aspect-video w-[92px] shrink-0 overflow-hidden rounded-[10px]">
                <Art kind={it.kind} className="size-full" />
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <div className="truncate text-[14.5px] font-medium text-white">{it.title}</div>
                <div className="flex items-center gap-1.5 truncate text-[12.5px] text-white/45 tabular-nums">
                  {done ? (
                    <span className="font-medium text-emerald-400">Concluído</span>
                  ) : k > 0 ? (
                    <span className="font-medium text-[#ffa463]">Baixando</span>
                  ) : (
                    <span className="font-medium">Na fila</span>
                  )}
                  <span>·</span>
                  <span className="truncate">
                    {done
                      ? it.fmt
                      : k > 0
                        ? `${pct}% · ${playlist ? `faixa ${Math.min(12, 1 + Math.floor(k * 12))} de 12 · ` : ''}${(it.speed * (0.92 + 0.08 * Math.sin(lt * 7 + i))).toFixed(1)} MB/s`
                        : it.fmt}
                  </span>
                </div>
                {!done && (
                  <div className="mt-1">
                    <ProgressBar value={k * 100} />
                  </div>
                )}
              </div>
              <div className={`grid size-8 shrink-0 place-items-center rounded-full ${done ? 'bg-emerald-500/15 text-emerald-400' : 'text-white/40'}`}>
                <Icon name={done ? 'check' : 'pause'} size={16} />
              </div>
            </div>
          )
        })}
      </Surface>
      <Dock active={1} lt={lt} />
      <GlassToaster toaster={notify} gather={false} offset={128} side="bottom" align="center" title="Avisos" labels={{ less: 'Mostrar menos', clear: 'Limpar' }} />
    </div>
  )
}

// ---------- cena 7: as cores ----------
function ScenePalette({ lt }: { lt: number }) {
  const colors = [
    { c: '#1A0D04', name: 'Tinta', fg: '#f7efe6' },
    { c: '#FF7A2F', name: 'Brasa', fg: '#1a0d04' },
    { c: '#FF8A3D', name: 'Fenec', fg: '#1a0d04' },
    { c: '#FFB36B', name: 'Areia', fg: '#1a0d04' },
    { c: '#F7EFE6', name: 'Duna', fg: '#1a0d04' },
  ]
  const out = eio(p(lt, 2.0, 2.4))
  return (
    <div className="absolute inset-0 overflow-hidden bg-[#0b0b0d]">
      {colors.map((c, i) => {
        const k = expo(p(lt, 0.05 + i * 0.14, 0.75 + i * 0.14))
        const h = H / colors.length
        return (
          <div
            key={c.c}
            className="absolute inset-x-0 flex items-end justify-between px-7 pb-4"
            style={{ top: i * h, height: h + 1, background: c.c, transform: `translateY(${(1 - k) * H + -out * (H + i * 60)}px)` }}
          >
            <span className="font-['Inter_Display'] text-[28px] font-semibold tracking-[-0.02em]" style={{ color: c.fg }}>
              {c.name}
            </span>
            <span className="font-mono text-[13px] opacity-70" style={{ color: c.fg }}>
              {c.c}
            </span>
          </div>
        )
      })}
    </div>
  )
}

// ---------- cena 8: padrão de raposas com um selo de vidro ----------
function ScenePattern({ lt }: { lt: number }) {
  const drift = lt * 18
  const seal = back(p(lt, 0.25, 0.85))
  const exit = eio(p(lt, 2.0, 2.4))
  const ring = 'FENEC DOWNLOAD • VÍDEO • ÁUDIO • PLAYLISTS • '
  return (
    <div className="absolute inset-0 overflow-hidden bg-[#f7efe6]" data-theme="light" style={{ opacity: 1 - p(lt, 2.2, 2.4) }}>
      <div className="absolute" style={{ left: -120, top: -120, transform: `translate(${drift % 90}px, ${drift % 90}px)` }}>
        {Array.from({ length: 14 }, (_, r) =>
          Array.from({ length: 9 }, (_, c) => {
            const k = eo(p(lt, (r + c) * 0.03, 0.4 + (r + c) * 0.03))
            return (
              <div key={`${r}-${c}`} className="absolute" style={{ left: c * 90 + (r % 2) * 45, top: r * 80, opacity: k * ((r + c) % 3 === 0 ? 0.95 : 0.35), transform: `scale(${k})` }}>
                <Logo size={34} />
              </div>
            )
          }),
        )}
      </div>
      <div className="absolute" style={{ left: W / 2 - 125, top: 370, width: 250, height: 250, transform: `scale(${seal * (1 + exit * 0.2)})`, opacity: 1 - exit }}>
        <GlassCard live tint={0.5} blur={2} className="absolute inset-0 rounded-full" />
        <svg viewBox="0 0 250 250" className="absolute inset-0" style={{ transform: `rotate(${lt * 40}deg)` }}>
          <defs>
            <path id="ring" d="M125 125 m-96 0 a96 96 0 1 1 192 0 a96 96 0 1 1 -192 0" />
          </defs>
          <text fontSize="15" fontWeight="700" letterSpacing="3.2" fill="#1a0d04" fontFamily="Inter">
            <textPath href="#ring">{ring}</textPath>
          </text>
        </svg>
        <div className="absolute inset-0 grid place-items-center">
          <Logo size={92} />
        </div>
      </div>
    </div>
  )
}

// ---------- cena 9: fechamento ----------
function SceneFinal({ lt }: { lt: number }) {
  const root = useRef<HTMLDivElement>(null)
  useCue(lt, 2.0, () => send('down', find(root.current, 'button')))
  useCue(lt, 2.35, () => send('up', find(root.current, 'button')))
  const k = back(p(lt, 0.1, 0.8))
  return (
    <div ref={root} className="absolute inset-0 overflow-hidden bg-[#0b0b0d]">
      <Glow y={38} alpha={0.2} size={85} />
      <div className="absolute inset-x-0 top-[230px] flex flex-col items-center text-center">
        <div style={{ transform: `scale(${k})`, opacity: p(lt, 0.1, 0.4) }}>
          <Logo size={150} />
        </div>
        <div className="mt-7 font-['Inter_Display'] text-[46px] font-bold tracking-[-0.025em] text-white" style={rise(lt, 0.45)}>
          Fenec Download
        </div>
        <div className="mt-2 text-[18px] text-white/60" style={rise(lt, 0.65)}>
          Cole o link. O Fenec busca.
        </div>
        <div className="mt-10" style={rise(lt, 1.0)}>
          <GlassButton material="tinted" size="lg" icon={<Icon name="download" size={20} className="shrink-0" />} iconPosition="start" className="!h-14 !px-8 !text-[18px] !font-semibold bg-fenec text-white">
            Baixe grátis
          </GlassButton>
        </div>
        <div className="mt-8 flex items-center gap-2.5 text-[14px] text-white/50" style={rise(lt, 1.25)}>
          <Icon name="monitor" size={16} /> Windows · macOS · Linux
        </div>
        <div className="mt-2 flex items-center gap-2 text-[13.5px] text-white/40" style={rise(lt, 1.4)}>
          <Icon name="github" size={15} /> github.com/DhionathanRibeiro/Fenec-Download
        </div>
      </div>
    </div>
  )
}

// ---------- montagem ----------
function Promo() {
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
    window.__ready = true
    return () => cancelAnimationFrame(id)
  }, [start])

  // Cada cena monta um pouco antes (invisível) para o vidro já estar pronto quando aparecer.
  const scene = (key: keyof typeof SCENES, render: (lt: number) => ReactNode) => {
    const [a, b] = SCENES[key]
    if (t < a - 0.6 || t >= b) return null
    return (
      <div key={key} className="absolute inset-0" style={{ visibility: t < a ? 'hidden' : 'visible', zIndex: t < a ? 0 : 1 }}>
        {render(Math.max(0, t - a))}
      </div>
    )
  }
  return (
    <div className="relative overflow-hidden bg-[#0b0b0d]" style={{ width: W, height: H }}>
      {scene('logo', () => <SceneLogo t={t} />)}
      {scene('type', (lt) => <SceneType t={t} lt={lt} />)}
      {scene('glass', (lt) => <SceneGlass t={t} lt={lt} />)}
      {scene('options', (lt) => <SceneOptions lt={lt} />)}
      {scene('settings', (lt) => <SceneSettings lt={lt} />)}
      {scene('queue', (lt) => <SceneQueue lt={lt} />)}
      {scene('palette', (lt) => <ScenePalette lt={lt} />)}
      {scene('pattern', (lt) => <ScenePattern lt={lt} />)}
      {scene('final', (lt) => <SceneFinal lt={lt} />)}
      <Touch />
      {!RENDERING && <div className="fixed top-1 right-1 z-[200] rounded bg-black/70 px-1.5 font-mono text-[11px] text-white">{t.toFixed(2)}s</div>}
    </div>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <GlassStyles />
    <Promo />
  </StrictMode>,
)

