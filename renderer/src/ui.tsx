// Kit de controles do Fenec, no espírito das diretrizes da Apple:
// - o vidro fica só na camada de navegação (barra lateral, avisos), que flutua sobre o conteúdo;
// - o conteúdo usa superfícies sólidas agrupadas, como os Ajustes do macOS;
// - um único estilo por tipo de controle, sempre em cápsula, com um só destaque (laranja)
//   reservado à ação principal da tela e aos estados ligados.
import { memo, type ButtonHTMLAttributes, type ReactNode } from 'react'

import { Icon, type IconName } from './icons'

type Size = 'sm' | 'md' | 'lg'

const BTN_SIZE: Record<Size, string> = {
  sm: 'h-7 px-3 text-[12.5px] gap-1.5',
  md: 'h-8 px-3.5 text-[13px] gap-1.5',
  lg: 'h-10 px-5 text-[14px] gap-2',
}

const BTN_KIND = {
  // Ação principal: no máximo uma por tela.
  prominent: 'bg-fenec text-white hover:brightness-110 active:brightness-95 dark:text-fenec-ink',
  // Ações secundárias: preenchimento cinza do sistema.
  secondary: 'bg-[var(--fill)] text-[var(--fg)] hover:bg-[var(--fill-2)]',
  // Ações discretas em listas e barras.
  plain: 'text-[var(--fg-2)] hover:bg-[var(--fill)] hover:text-[var(--fg)]',
}

type ButtonProps = {
  kind?: keyof typeof BTN_KIND
  size?: Size
  icon?: IconName
  children?: ReactNode
} & ButtonHTMLAttributes<HTMLButtonElement>

export function Button({ kind = 'secondary', size = 'md', icon, children, className = '', type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-medium whitespace-nowrap transition-[background-color,filter,color,transform] duration-150 outline-none select-none focus-visible:ring-2 focus-visible:ring-fenec/60 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40 ${BTN_SIZE[size]} ${BTN_KIND[kind]} ${className}`}
      {...rest}
    >
      {icon && <Icon name={icon} size={size === 'lg' ? 17 : 15} />}
      {children}
    </button>
  )
}

export function IconButton({ icon, label, danger, ...rest }: { icon: IconName; label: string; danger?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      className={`grid size-8 place-items-center rounded-full text-[var(--fg-2)] transition-colors outline-none hover:bg-[var(--fill)] focus-visible:ring-2 focus-visible:ring-fenec/60 ${danger ? 'hover:text-red-500' : 'hover:text-[var(--fg)]'}`}
      {...rest}
    >
      <Icon name={icon} size={16} />
    </button>
  )
}

// Controle segmentado: trilho cinza, segmento escolhido em branco (claro) ou cinza elevado (escuro).
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  size = 'md',
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: string; icon?: IconName }[]
  label: string
  size?: Size
}) {
  const h = size === 'lg' ? 'h-9 px-4 text-[13.5px]' : size === 'sm' ? 'h-6 px-2.5 text-xs' : 'h-7 px-3 text-[13px]'
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-full bg-[var(--fill)] p-0.5">
      {options.map((o) => {
        const on = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={`inline-flex items-center gap-1.5 rounded-full font-medium whitespace-nowrap transition-[background-color,color,box-shadow] duration-200 outline-none focus-visible:ring-2 focus-visible:ring-fenec/60 ${h} ${
              on ? 'bg-[var(--seg)] text-[var(--fg)] shadow-[0_1px_3px_rgba(0,0,0,0.12),0_0_0_0.5px_rgba(0,0,0,0.04)]' : 'text-[var(--fg-2)] hover:text-[var(--fg)]'
            }`}
          >
            {o.icon && <Icon name={o.icon} size={15} />}
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative h-[24px] w-[42px] shrink-0 rounded-full transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-fenec/60 ${checked ? 'bg-fenec' : 'bg-[var(--fill-2)]'}`}
    >
      <span
        className={`absolute top-[2px] left-[2px] size-5 rounded-full bg-white shadow-[0_2px_4px_rgba(0,0,0,0.2)] transition-transform duration-200 ease-out ${checked ? 'translate-x-[18px]' : ''}`}
      />
    </button>
  )
}

// Botão de menu (popup button): usa o menu nativo do sistema, leve e acessível.
export function Select({ value, onChange, options, label }: { value: string; onChange: (v: string) => void; options: [string, string][]; label: string }) {
  return (
    <label className="relative inline-flex">
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-8 min-w-[148px] cursor-pointer appearance-none rounded-full bg-[var(--fill)] pr-8 pl-3.5 text-[13px] font-medium text-[var(--fg)] outline-none hover:bg-[var(--fill-2)] focus-visible:ring-2 focus-visible:ring-fenec/60"
      >
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
      <Icon name="chevronDown" size={14} className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[var(--fg-3)]" />
    </label>
  )
}

// Opção liga/desliga em cápsula (extras de um download).
export function Toggle({ on, icon, label, onClick }: { on: boolean; icon: IconName; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`inline-flex h-8 items-center gap-1.5 rounded-full pr-3.5 pl-3 text-[13px] font-medium transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-fenec/60 ${
        on ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]' : 'bg-[var(--fill)] text-[var(--fg-2)] hover:text-[var(--fg)]'
      }`}
    >
      <Icon name={on ? 'check' : icon} size={15} />
      {label}
    </button>
  )
}

// Superfície sólida de conteúdo.
export function Surface({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-[18px] bg-[var(--surface)] shadow-[0_0_0_0.5px_var(--line),0_1px_2px_rgba(0,0,0,0.04)] ${className}`}>{children}</div>
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-2 flex items-center justify-between px-1">
      <h2 className="text-[13px] font-semibold text-[var(--fg-2)]">{children}</h2>
      {action}
    </div>
  )
}

export const ProgressBar = memo(function ProgressBar({ value, indeterminate }: { value?: number | null; indeterminate?: boolean }) {
  return (
    <div className="h-1 overflow-hidden rounded-full bg-[var(--fill)]">
      <div
        className="h-full rounded-full bg-fenec transition-[width] duration-300 ease-linear"
        style={indeterminate ? { width: '35%', animation: 'indeterminate 1.1s cubic-bezier(.2,.8,.2,1) infinite' } : { width: `${Math.max(0, Math.min(100, value ?? 0))}%` }}
      />
    </div>
  )
})
