import { Switch } from '@/components/liquid-glass/controls/Switch'

// O Switch do Liquid Glass desenha só num canvas WebGL. Sem WebGL2 (GPU bloqueada,
// drivers antigos) ele ficaria invisível, então caímos para uma chave em CSS.
const hasWebGL2 = (() => {
  try {
    return !!document.createElement('canvas').getContext('webgl2')
  } catch {
    return false
  }
})()

type Props = { checked: boolean; onChange: (v: boolean) => void; dark: boolean; label: string }

export function GlassSwitch({ checked, onChange, dark, label }: Props) {
  if (hasWebGL2) return <Switch key={String(dark)} label="" checked={checked} onChange={onChange} color="#ff8a3d" theme={dark ? 'dark' : 'light'} />
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative h-7 w-12 rounded-full transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-fenec ${checked ? 'bg-fenec' : 'bg-black/15 dark:bg-white/15'}`}
    >
      <span
        className={`absolute top-0.5 left-0.5 size-6 rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,0.25)] transition-transform duration-300 ease-out ${checked ? 'translate-x-5' : ''}`}
      />
    </button>
  )
}
