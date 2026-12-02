import { useState, type ReactNode } from 'react'

import { GlassButton } from '@/components/liquid-glass/glass-button'
import { GlassCard } from '@/components/liquid-glass/glass-card'
import { GlassSelect } from '@/components/liquid-glass/glass-select'
import { GlassTabs } from '@/components/liquid-glass/glass-tabs'
import { Switch } from '@/components/liquid-glass/controls/Switch'
import { fenec, friendlyError, type Settings } from '../api'
import { notify, PageHead, useApp } from '../App'
import { Icon } from '../icons'
import { ALL_HEIGHTS } from './Home'

type BoolKey = { [K in keyof Settings]: Settings[K] extends boolean ? K : never }[keyof Settings]

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-7">
      <h2 className="mb-2.5 ml-1 text-[11px] font-semibold tracking-[0.08em] text-[var(--fg-3)] uppercase">{title}</h2>
      <GlassCard className="rounded-[24px] [&>div+div]:border-t [&>div+div]:border-[var(--line)]">{children}</GlassCard>
    </section>
  )
}

function Row({ title, desc, children }: { title: string; desc?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-[64px] items-center justify-between gap-6 px-5 py-3.5">
      <div className="min-w-0">
        <b className="block font-medium">{title}</b>
        {desc && <span className="mt-px block truncate text-[12.5px] text-[var(--fg-3)]">{desc}</span>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}

export function SettingsView() {
  const { settings: s, save, dark, version, ytdlpVersion, setYtdlpVersion, ensureEngine, update, setUpdate } = useApp()
  const [engineBusy, setEngineBusy] = useState(false)

  const sw = (key: BoolKey) => (
    <Switch key={`${key}-${dark}`} label="" checked={s[key]} onChange={(v) => save({ [key]: v })} color="#ff8a3d" theme={dark ? 'dark' : 'light'} />
  )

  const select = (key: keyof Settings, label: string, options: [string, string][]) => (
    <GlassSelect
      label={<span className="sr-only">{label}</span>}
      className="w-48 gap-0"
      value={String(s[key])}
      onValueChange={(v) => v !== null && save({ [key]: v } as Partial<Settings>)}
      options={options.map(([value, l]) => ({ value, label: l }))}
    />
  )

  const stepper = (key: 'concurrency' | 'fragments', min: number, max: number) => (
    <div className="flex items-center rounded-full bg-black/[0.05] p-1 dark:bg-white/[0.08]">
      {[-1, 1].map((d, i) => (
        <button
          key={d}
          onClick={() => save({ [key]: Math.min(max, Math.max(min, s[key] + d)) })}
          aria-label={d < 0 ? 'Menos' : 'Mais'}
          className={`grid size-8 place-items-center rounded-full text-lg text-[var(--fg-2)] hover:bg-white hover:text-[var(--fg)] dark:hover:bg-white/15 ${i ? 'order-3' : ''}`}
        >
          {d < 0 ? '−' : '+'}
        </button>
      ))}
      <span className="order-2 w-9 text-center font-semibold tabular-nums">{s[key]}</span>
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
    <div className="mx-auto max-w-[760px]">
      <PageHead title="Ajustes" sub="Tudo é salvo automaticamente." />

      <Group title="Geral">
        <Row title="Pasta de downloads" desc={s.folder}>
          <GlassButton
            size="sm"
            icon={<Icon name="folder" />}
            iconPosition="start"
            onClick={async () => {
              const f = await fenec.pickFolder()
              if (f) save({ folder: f })
            }}
          >
            Alterar
          </GlassButton>
        </Row>
        <Row title="Tema">
          <GlassTabs<Settings['theme']>
            aria-label="Tema"
            value={s.theme}
            onValueChange={(theme) => save({ theme })}
            highlightClassName="bg-fenec dark:bg-fenec"
            options={[
              { value: 'system', label: 'Sistema', icon: <Icon name="monitor" /> },
              { value: 'light', label: 'Claro', icon: <Icon name="sun" /> },
              { value: 'dark', label: 'Escuro', icon: <Icon name="moon" /> },
            ]}
          />
        </Row>
        <Row title="Detectar links copiados" desc="Sugere baixar quando você copia um link e volta ao app.">
          {sw('clipboardWatch')}
        </Row>
        <Row title="Notificações" desc="Avisa quando um download termina com o app em segundo plano.">
          {sw('notifications')}
        </Row>
      </Group>

      <Group title="Padrões de download">
        <Row title="Tipo padrão">{select('defaultMode', 'Tipo padrão', [['video', 'Vídeo'], ['audio', 'Áudio']])}</Row>
        <Row title="Qualidade de vídeo" desc="Usada quando disponível.">
          {select('videoQuality', 'Qualidade', [['best', 'Máxima'], ...ALL_HEIGHTS.map((h): [string, string] => [String(h), `${h}p`])])}
        </Row>
        <Row title="Formato de vídeo">{select('videoFormat', 'Formato de vídeo', ['mp4', 'mkv', 'webm'].map((f): [string, string] => [f, f.toUpperCase()]))}</Row>
        <Row title="Formato de áudio">{select('audioFormat', 'Formato de áudio', ['mp3', 'm4a', 'opus', 'flac', 'wav'].map((f): [string, string] => [f, f.toUpperCase()]))}</Row>
        <Row title="Capa e metadados" desc="Incorpora miniatura, título e artista no arquivo.">
          {sw('embedThumbnail')}
        </Row>
        <Row title="Legendas" desc="Incorpora legendas em português e inglês quando houver.">
          {sw('subtitles')}
        </Row>
        <Row title="Pular patrocínios" desc="Remove trechos patrocinados (SponsorBlock).">
          {sw('sponsorblock')}
        </Row>
      </Group>

      <Group title="Desempenho">
        <Row title="Downloads simultâneos" desc="Quantos itens da fila baixam ao mesmo tempo.">
          {stepper('concurrency', 1, 6)}
        </Row>
        <Row title="Conexões por arquivo" desc="Acelera downloads em partes (HLS/DASH).">
          {stepper('fragments', 1, 16)}
        </Row>
        <Row title="Limite de velocidade" desc="Por download.">
          {select('rateLimit', 'Limite', [['', 'Sem limite'], ['500K', '500 KB/s'], ['1M', '1 MB/s'], ['2M', '2 MB/s'], ['5M', '5 MB/s'], ['10M', '10 MB/s']])}
        </Row>
      </Group>

      <Group title="Avançado">
        <Row title="Cookies do navegador" desc="Para conteúdo que exige login (privado, restrito por idade).">
          {select('cookiesFrom', 'Navegador', [['', 'Não usar'], ['chrome', 'Chrome'], ['edge', 'Edge'], ['firefox', 'Firefox'], ['brave', 'Brave'], ['opera', 'Opera'], ['safari', 'Safari']])}
        </Row>
        <Row title="Motor yt-dlp" desc={ytdlpVersion ? `Versão ${ytdlpVersion}` : 'Ainda não instalado'}>
          <GlassButton
            size="sm"
            icon={<Icon name="refresh" />}
            iconPosition="start"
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
            {engineBusy ? 'Atualizando…' : 'Atualizar motor'}
          </GlassButton>
        </Row>
        <Row title="Atualizações automáticas" desc="Baixa novas versões do Fenec pelo GitHub.">
          {sw('autoUpdate')}
        </Row>
      </Group>

      <section className="mb-7">
        <h2 className="mb-2.5 ml-1 text-[11px] font-semibold tracking-[0.08em] text-[var(--fg-3)] uppercase">Sobre</h2>
        <GlassCard className="flex items-center gap-4 rounded-[24px] p-5">
          <img src="assets/icon.png" alt="" className="size-[52px] rounded-[14px]" />
          <div>
            <b className="text-base font-semibold">Fenec Download</b>
            <span className="block text-[13px] text-[var(--fg-3)]">Versão {version}</span>
          </div>
          <div className="ml-auto flex gap-2">
            <GlassButton size="sm" icon={<Icon name="github" />} iconPosition="start" onClick={() => fenec.external('https://github.com/DhionathanRibeiro/Fenec-Download')}>
              GitHub
            </GlassButton>
            {update?.state === 'ready' ? (
              <GlassButton size="sm" material="tinted" className="bg-fenec text-fenec-ink" onClick={() => fenec.installUpdate()}>
                {updateLabel}
              </GlassButton>
            ) : (
              <GlassButton
                size="sm"
                onClick={() => {
                  setUpdate(null)
                  fenec.checkUpdate()
                }}
              >
                {updateLabel}
              </GlassButton>
            )}
          </div>
        </GlassCard>
      </section>
    </div>
  )
}
