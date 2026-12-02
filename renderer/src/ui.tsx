// Kit de controles do Fenec, no espírito das diretrizes da Apple:
// - os controles são de vidro (Liquid Glass): botões, segmentados, menus, barra lateral, avisos;
// - o conteúdo usa superfícies sólidas agrupadas, como os Ajustes do macOS (vidro sobre vidro, não);
// - um único estilo por tipo de controle, sempre em cápsula, com um só destaque (laranja)
//   reservado à ação principal da tela e aos estados ligados.
import { memo, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react'
import { Select as SdkSelect, SelectContent, SelectItem, SelectLabel, SelectList, SelectTrigger, SelectValue } from '@ui-sdk/react/select'

import { GlassButton } from '@/components/liquid-glass/glass-button'
import { GlassPopupAnchor, GlassPopupSurface, useGlassPopup } from '@/components/liquid-glass/glass-popup'
import { GlassTabs } from '@/components/liquid-glass/glass-tabs'
import { Switch as LiquidSwitch } from '@/components/liquid-glass/controls/Switch'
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

const GLASS_SIZE = { sm: 'sm', md: 'sm', lg: 'md' } as const
const GLASS_FIT: Record<Size, string> = { sm: '!h-7 !px-3 !text-[12.5px]', md: '!px-3.5 !text-[13px]', lg: '!px-5 !text-[14px]' }

export function Button({ kind = 'secondary', size = 'md', icon, children, className = '', type = 'button', ...rest }: ButtonProps) {
  const ic = icon && <Icon name={icon} size={size === 'lg' ? 17 : 15} className="shrink-0" />
  // Principal: vidro tingido de laranja. Secundário: vidro claro, que deixa ver o que está atrás.
  if (kind !== 'plain') {
    const { onClick, disabled, title, 'aria-label': ariaLabel } = rest
    return (
      <GlassButton
        material={kind === 'prominent' ? 'tinted' : 'clear'}
        size={GLASS_SIZE[size]}
        icon={ic || undefined}
        iconPosition="start"
        type={type as 'button'}
        onClick={onClick as never}
        disabled={disabled}
        title={title}
        aria-label={ariaLabel}
        className={`!font-medium ${GLASS_FIT[size]} ${kind === 'prominent' ? 'bg-fenec text-white dark:text-fenec-ink' : ''} ${className}`}
      >
        {children}
      </GlassButton>
    )
  }
  return (
    <button
      type={type}
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-medium whitespace-nowrap transition-[background-color,filter,color,transform] duration-150 outline-none select-none focus-visible:ring-2 focus-visible:ring-fenec/60 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40 ${BTN_SIZE[size]} ${BTN_KIND[kind]} ${className}`}
      {...rest}
    >
      {ic}
      {children}
    </button>
  )
}

export function IconButton({ icon, label, danger, glass, ...rest }: { icon: IconName; label: string; danger?: boolean; glass?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  if (glass)
    return (
      <GlassButton size="sm" title={label} aria-label={label} onClick={rest.onClick as never} className={`w-8 !px-0 ${danger ? 'hover:!text-red-500' : ''}`}>
        <Icon name={icon} size={16} className="shrink-0" />
      </GlassButton>
    )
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

// Controle segmentado: o item escolhido é uma lente de vidro que desliza entre as opções.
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
  return (
    <GlassTabs<T>
      aria-label={label}
      size={size}
      value={value}
      onValueChange={onChange}
      highlightClassName="bg-white dark:bg-[#5a5a5e]"
      className="!bg-[var(--fill)]"
      options={options.map((o) => ({ value: o.value, label: o.label, icon: o.icon ? <Icon name={o.icon} size={15} /> : undefined }))}
    />
  )
}

// A chave do Liquid Glass (a mesma do site), em laranja. Ela desenha num canvas WebGL;
// sem WebGL2 (GPU bloqueada, drivers antigos) cai para uma chave em CSS no mesmo formato.
const HAS_WEBGL2 = (() => {
  try {
    return !!document.createElement('canvas').getContext('webgl2')
  } catch {
    return false
  }
})()

export function Switch({ checked, onChange, label, description, dark }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: string; dark: boolean }) {
  if (HAS_WEBGL2)
    return <LiquidSwitch key={String(dark)} label={label} description={description} checked={checked} onChange={onChange} color="#ff8a3d" theme={dark ? 'dark' : 'light'} />
  return (
    <label className="inline-flex cursor-pointer items-center gap-3">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-7 w-[50px] shrink-0 rounded-full transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-fenec/60 ${checked ? 'bg-fenec' : 'bg-[var(--fill-2)]'}`}
      >
        <span className={`absolute top-[2px] left-[2px] h-6 w-[30px] rounded-full bg-white shadow-[0_2px_4px_rgba(0,0,0,0.2)] transition-transform duration-200 ease-out ${checked ? 'translate-x-[16px]' : ''}`} />
      </button>
      <span className="flex flex-col">
        <span className="text-[13px] font-medium text-neutral-900 dark:text-white">{label}</span>
        {description && <span className="text-[12px] text-neutral-500">{description}</span>}
      </span>
    </label>
  )
}

// Menu de opções: o mesmo Select do Liquid Glass (o do site). A lista nasce do próprio botão
// como uma gota de vidro, se estica por um "pescoço" que afina e se solta, e fecha com o
// movimento ao contrário. Teclado, busca por digitação e leitor de tela vêm do UI SDK.
export function Select({ value, onChange, options, label }: { value: string; onChange: (v: string) => void; options: [string, string][]; label: string }) {
  const popup = useGlassPopup({ matchWidth: true })
  return (
    <SdkSelect value={value} onValueChange={(next: unknown) => next != null && onChange(String(next))}>
      <SelectLabel className="sr-only">{label}</SelectLabel>
      <SelectTrigger
        data-glass-host=""
        className="flex h-9 min-w-[160px] cursor-pointer items-center justify-between gap-3 rounded-full border border-black/10 bg-white/60 pr-3 pl-4 text-[13.5px] font-medium text-neutral-900 outline-none select-none focus-visible:ring-2 focus-visible:ring-fenec/60 dark:border-white/15 dark:bg-white/10 dark:text-white data-[glass-tone=dark]:text-white data-[glass-tone=light]:text-neutral-900"
      >
        <GlassPopupAnchor popup={popup} />
        <SelectValue />
        <Icon name="chevronDown" size={14} className="shrink-0 opacity-60" />
      </SelectTrigger>
      <SelectContent
        data-glass-popup=""
        data-glass-skip=""
        sideOffset={10}
        className="z-50 min-w-(--anchor-width) rounded-3xl p-1.5 text-[13.5px] text-neutral-900 outline-none dark:text-white data-[glass-tone=dark]:text-white data-[glass-tone=light]:text-neutral-900"
      >
        <GlassPopupSurface popup={popup} />
        <SelectList className="max-h-72 overflow-y-auto rounded-[18px] outline-none">
          {options.map(([v, l], i) => (
            <SelectItem
              key={v}
              value={v}
              style={{ '--glass-i': i } as CSSProperties}
              className="relative flex h-9 cursor-pointer items-center rounded-2xl px-3 font-medium outline-none select-none data-[highlighted]:bg-black/8 data-[selected]:font-semibold dark:data-[highlighted]:bg-white/12"
            >
              {l}
            </SelectItem>
          ))}
        </SelectList>
      </SelectContent>
    </SdkSelect>
  )
}

// Opção liga/desliga (extras de um download): vidro claro desligada, vidro laranja ligada.
export function Toggle({ on, icon, label, onClick }: { on: boolean; icon: IconName; label: string; onClick: () => void }) {
  return (
    <GlassButton
      key={on ? 'on' : 'off'}
      material={on ? 'tinted' : 'clear'}
      size="sm"
      aria-pressed={on}
      onClick={onClick}
      icon={<Icon name={on ? 'check' : icon} size={15} className="shrink-0" />}
      iconPosition="start"
      className={`!px-3.5 !text-[13px] !font-medium ${on ? 'bg-fenec text-white dark:text-fenec-ink' : ''}`}
    >
      {label}
    </GlassButton>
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
