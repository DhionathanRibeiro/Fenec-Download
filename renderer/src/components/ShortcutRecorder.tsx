// Gravador de atalho: clique em "Alterar", aperte as teclas que quiser, e pronto.
// Converte a combinação para o formato de atalho do Electron (ex.: "Alt+Shift+F").
import { useEffect, useState } from 'react'

import { Button } from '../ui'

const MAC = navigator.userAgent.includes('Mac')

// Teclas pela posição física (e.code), para o atalho não mudar com o layout do teclado.
const NAMED: Record<string, string> = {
  Space: 'Space',
  Enter: 'Enter',
  Tab: 'Tab',
  Backspace: 'Backspace',
  Delete: 'Delete',
  Insert: 'Insert',
  Home: 'Home',
  End: 'End',
  PageUp: 'PageUp',
  PageDown: 'PageDown',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  Backquote: '`',
}

function keyOf(code: string): string | null {
  if (/^Key[A-Z]$/.test(code)) return code.slice(3)
  if (/^Digit\d$/.test(code)) return code.slice(5)
  if (/^F([1-9]|1\d|2[0-4])$/.test(code)) return code
  if (/^Numpad\d$/.test(code)) return `num${code.slice(6)}`
  return NAMED[code] ?? null
}

function modsOf(e: KeyboardEvent | { ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean }) {
  const m: string[] = []
  if (MAC) {
    if (e.ctrlKey) m.push('Control')
    if (e.altKey) m.push('Alt')
    if (e.shiftKey) m.push('Shift')
    if (e.metaKey) m.push('Command')
  } else {
    if (e.ctrlKey) m.push('Control')
    if (e.metaKey) m.push('Super')
    if (e.altKey) m.push('Alt')
    if (e.shiftKey) m.push('Shift')
  }
  return m
}

const LABEL: Record<string, string> = MAC
  ? { CommandOrControl: '⌘', Command: '⌘', Control: '⌃', Alt: '⌥', Shift: '⇧', Super: '⌘', Space: 'Espaço', Up: '↑', Down: '↓', Left: '←', Right: '→', Enter: '↩' }
  : { CommandOrControl: 'Ctrl', Command: 'Ctrl', Control: 'Ctrl', Alt: 'Alt', Shift: 'Shift', Super: 'Win', Space: 'Espaço', Up: '↑', Down: '↓', Left: '←', Right: '→' }

export const keyParts = (accel: string) => (accel ? accel.split('+').map((k) => LABEL[k] ?? k) : [])

export function Keys({ accel, dim }: { accel: string; dim?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1 ${dim ? 'opacity-50' : ''}`}>
      {keyParts(accel).map((k, i) => (
        <kbd key={i} className="min-w-[26px] rounded-[7px] bg-[var(--fill)] px-2 py-[3px] text-center font-sans text-[12px] font-semibold text-[var(--fg)] shadow-[inset_0_-1px_0_var(--line)]">
          {k}
        </kbd>
      ))}
    </span>
  )
}

export function ShortcutRecorder({ value, onSaved }: { value: string; onSaved: () => void }) {
  const [recording, setRecording] = useState(false)
  const [held, setHeld] = useState('')
  const [error, setError] = useState('')

  const apply = async (accel: string) => {
    setRecording(false)
    const r = await fenecSet(accel)
    if (!r.ok) setError(`${r.label} já é usado por outro programa. Tente outra combinação.`)
    else setError('')
    onSaved()
  }

  useEffect(() => {
    if (!recording) return
    window.fenec.pauseShortcut(true)
    const down = (e: KeyboardEvent) => {
      e.preventDefault()
      e.stopPropagation()
      const mods = modsOf(e)
      if (e.key === 'Escape' && !mods.length) return setRecording(false)
      const key = keyOf(e.code)
      setHeld([...mods, key ?? ''].filter(Boolean).join('+'))
      if (!key) return // só modificadoras por enquanto
      // Precisa de ao menos uma tecla como Ctrl, Alt ou ⌘ (Shift sozinho atrapalharia a digitação),
      // exceto teclas de função (F1–F24).
      const strong = mods.some((m) => m !== 'Shift')
      if (!strong && !/^F\d/.test(key)) {
        setError('Use junto Ctrl, Alt ou ⌘ (ou uma tecla F1–F24).')
        return
      }
      apply([...mods, key].join('+'))
    }
    const up = (e: KeyboardEvent) => setHeld(modsOf(e).join('+'))
    window.addEventListener('keydown', down, true)
    window.addEventListener('keyup', up, true)
    return () => {
      window.removeEventListener('keydown', down, true)
      window.removeEventListener('keyup', up, true)
      window.fenec.pauseShortcut(false)
    }
  }, [recording])

  return (
    <div className="flex flex-col items-end gap-1.5">
      <div className="flex items-center gap-2">
        {recording ? (
          <span className="flex h-8 min-w-[190px] items-center justify-center rounded-full px-3 text-[12.5px] text-[var(--accent-text)] ring-2 ring-fenec/70 [animation:pulse-ring_1.4s_ease-in-out_infinite]">
            {held ? <Keys accel={held} /> : 'Aperte as teclas…'}
          </span>
        ) : value ? (
          <Keys accel={value} />
        ) : (
          <span className="text-[13px] text-[var(--fg-3)]">Desativado</span>
        )}
        {recording ? (
          <Button onClick={() => setRecording(false)}>Cancelar</Button>
        ) : (
          <>
            <Button
              onClick={() => {
                setError('')
                setHeld('')
                setRecording(true)
              }}
            >
              {value ? 'Alterar' : 'Definir'}
            </Button>
            {value && (
              <Button kind="plain" size="sm" onClick={() => apply('')}>
                Desativar
              </Button>
            )}
          </>
        )}
      </div>
      {error && <span className="max-w-[320px] text-right text-[12px] text-red-500">{error}</span>}
    </div>
  )
}

const fenecSet = (accel: string) => window.fenec.setShortcut(accel)
