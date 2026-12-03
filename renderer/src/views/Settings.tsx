import { useState, type ReactNode } from 'react'

import { fenec, friendlyError, type Settings } from '../api'
import { notify, PageHead, useApp } from '../App'
import { Button, Segmented, Select, Surface, Switch } from '../ui'
import { ALL_HEIGHTS } from './Home'

const MAC = navigator.userAgent.includes('Mac')
const QUICK_KEYS: [string, string][] = [
  ['CommandOrControl+Shift+Space', MAC ? '⌘ ⇧ Espaço' : 'Ctrl + Shift + Espaço'],
  ['Alt+Shift+F', MAC ? '⌥ ⇧ F' : 'Alt + Shift + F'],
  ['CommandOrControl+Alt+D', MAC ? '⌘ ⌥ D' : 'Ctrl + Alt + D'],
  ['', 'Desativado'],
]

type BoolKey = { [K in keyof Settings]: Settings[K] extends boolean ? K : never }[keyof Settings]

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-6">
      <h2 className="mb-1.5 ml-4 text-[12px] font-medium text-[var(--fg-3)]">{title}</h2>
      <Surface className="divide-y divide-[var(--line)]">{children}</Surface>
    </section>
  )
}

function Row({ title, desc, children }: { title: string; desc?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-[52px] items-center justify-between gap-6 px-4 py-2.5">
      <div className="min-w-0">
        <div className="text-[13.5px]">{title}</div>
        {desc && <div className="truncate text-[12px] text-[var(--fg-3)]">{desc}</div>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}

export function SettingsView() {
  const { settings: s, save, dark, version, ytdlpVersion, setYtdlpVersion, ensureEngine, update, setUpdate } = useApp()
  const [engineBusy, setEngineBusy] = useState(false)

  const sw = (key: BoolKey, label: string, description: string) => (
    <div className="px-4 py-3">
      <Switch label={label} description={description} checked={s[key]} onChange={(v) => save({ [key]: v })} dark={dark} />
    </div>
  )
  const select = (key: keyof Settings, label: string, options: [string, string][]) => (
    <Select label={label} value={String(s[key])} onChange={(v) => save({ [key]: v } as Partial<Settings>)} options={options} />
  )
  const stepper = (key: 'concurrency' | 'fragments', min: number, max: number) => (
    <div className="flex h-8 items-center rounded-full bg-[var(--fill)]">
      <button aria-label="Menos" onClick={() => save({ [key]: Math.max(min, s[key] - 1) })} className="grid h-8 w-9 place-items-center rounded-l-full text-[var(--fg-2)] hover:text-[var(--fg)]">
        −
      </button>
      <span className="w-7 text-center text-[13px] font-semibold tabular-nums">{s[key]}</span>
      <button aria-label="Mais" onClick={() => save({ [key]: Math.min(max, s[key] + 1) })} className="grid h-8 w-9 place-items-center rounded-r-full text-[var(--fg-2)] hover:text-[var(--fg)]">
        +
      </button>
    </div>
  )

  const updateLabel = (() => {
    if (!update) return 'Verificar atualizações'
    return (
      {
        available: `Baixando v${update.version}…`,
        downloading: `Baixando ${Math.round(update.percent ?? 0)}%`,
        ready: 'Reiniciar e atualizar',
        latest: 'Você está na última versão',
        error: 'Tentar novamente',
        dev: 'Indisponível no modo dev',
      } as const
    )[update.state]
  })()

  return (
    <div className="mx-auto max-w-[640px]">
      <PageHead title="Ajustes" />

      <Group title="Geral">
        <Row title="Pasta de downloads" desc={s.folder}>
          <Button
            onClick={async () => {
              const f = await fenec.pickFolder()
              if (f) save({ folder: f })
            }}
          >
            Alterar…
          </Button>
        </Row>
        <Row title="Aparência">
          <Segmented<Settings['theme']>
            label="Aparência"
            value={s.theme}
            onChange={(theme) => save({ theme })}
            options={[
              { value: 'system', label: 'Automático' },
              { value: 'light', label: 'Claro' },
              { value: 'dark', label: 'Escuro' },
            ]}
          />
        </Row>
        {sw('clipboardWatch', 'Detectar links copiados', 'Sugere baixar ao copiar um link e voltar ao app.')}
        {sw('notifications', 'Notificações', 'Avisa quando um download termina em segundo plano.')}
      </Group>

      <Group title="Download rápido">
        <Row title="Atalho no sistema" desc="Abre uma barra no meio da tela: cole o link, Enter e pronto.">
          {select('quickKey', 'Atalho', QUICK_KEYS)}
        </Row>
        {sw('runInBackground', 'Continuar na bandeja ao fechar', 'Os downloads e o atalho seguem funcionando com a janela fechada.')}
      </Group>

      <Group title="Padrões de download">
        <Row title="Tipo">{select('defaultMode', 'Tipo padrão', [['video', 'Vídeo'], ['audio', 'Áudio']])}</Row>
        <Row title="Qualidade de vídeo">{select('videoQuality', 'Qualidade', [['best', 'Máxima'], ...ALL_HEIGHTS.map((h): [string, string] => [String(h), `${h}p`])])}</Row>
        <Row title="Formato de vídeo">{select('videoFormat', 'Formato de vídeo', ['mp4', 'mkv', 'webm'].map((f): [string, string] => [f, f.toUpperCase()]))}</Row>
        <Row title="Formato de áudio">{select('audioFormat', 'Formato de áudio', ['mp3', 'm4a', 'opus', 'flac', 'wav'].map((f): [string, string] => [f, f.toUpperCase()]))}</Row>
        {sw('embedThumbnail', 'Capa e metadados', 'Miniatura, título e artista no arquivo.')}
        {sw('subtitles', 'Legendas', 'Português e inglês, quando houver.')}
        {sw('sponsorblock', 'Pular patrocínios', 'Remove trechos patrocinados (SponsorBlock).')}
      </Group>

      <Group title="Desempenho">
        <Row title="Downloads simultâneos">{stepper('concurrency', 1, 6)}</Row>
        <Row title="Conexões por arquivo" desc="Acelera vídeos divididos em partes.">
          {stepper('fragments', 1, 16)}
        </Row>
        <Row title="Limite de velocidade">
          {select('rateLimit', 'Limite', [['', 'Sem limite'], ['500K', '500 KB/s'], ['1M', '1 MB/s'], ['2M', '2 MB/s'], ['5M', '5 MB/s'], ['10M', '10 MB/s']])}
        </Row>
      </Group>

      <Group title="Avançado">
        <Row title="Cookies do navegador" desc="Para conteúdo que exige login.">
          {select('cookiesFrom', 'Navegador', [['', 'Não usar'], ['chrome', 'Chrome'], ['edge', 'Edge'], ['firefox', 'Firefox'], ['brave', 'Brave'], ['opera', 'Opera'], ['safari', 'Safari']])}
        </Row>
        <Row title="Motor de downloads" desc={ytdlpVersion ? `yt-dlp ${ytdlpVersion}` : 'Ainda não instalado'}>
          <Button
            disabled={engineBusy}
            onClick={async () => {
              setEngineBusy(true)
              try {
                await ensureEngine()
                const r = await fenec.updateYtdlp()
                setYtdlpVersion(r.version)
                notify.success('Motor atualizado', { description: r.message })
              } catch (err) {
                notify.error('Falha ao atualizar o motor', { description: friendlyError(err) })
              }
              setEngineBusy(false)
            }}
          >
            {engineBusy ? 'Atualizando…' : 'Atualizar'}
          </Button>
        </Row>
        {sw('autoUpdate', 'Atualizações automáticas', 'Instala novas versões do Fenec pelo GitHub.')}
      </Group>

      <Group title="Sobre">
        <div className="flex items-center gap-3.5 px-4 py-3.5">
          <img src="assets/icon.png" alt="" className="size-11 rounded-[11px]" />
          <div className="min-w-0 flex-1">
            <div className="text-[14px] font-semibold">Fenec Download</div>
            <div className="text-[12px] text-[var(--fg-3)]">Versão {version}</div>
          </div>
          <Button kind="plain" icon="github" onClick={() => fenec.external('https://github.com/DhionathanRibeiro/Fenec-Download')}>
            GitHub
          </Button>
          {update?.state === 'ready' ? (
            <Button kind="prominent" onClick={() => fenec.installUpdate()}>
              {updateLabel}
            </Button>
          ) : (
            <Button
              onClick={() => {
                setUpdate(null)
                fenec.checkUpdate()
              }}
            >
              {updateLabel}
            </Button>
          )}
        </div>
      </Group>
    </div>
  )
}
