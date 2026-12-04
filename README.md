<p align="center">
  <img src="build/icon.png" width="112" alt="Fenec Download" />
</p>

<h1 align="center">Fenec Download</h1>

<p align="center">Baixe vídeos e músicas de mais de mil sites, com uma interface minimalista em vidro líquido.</p>

<p align="center">
  <img src="docs/inicio.png" width="720" alt="Tela inicial" />
</p>

## Recursos

- **Cole e baixe** — cole, arraste ou copie um link; o Fenec lê título, capa, duração e qualidades disponíveis.
- **Busca pelo nome** — sem link? Digite o nome do vídeo ou da música e escolha entre os resultados do YouTube.
- **Vários links de uma vez** — cole uma lista e baixe todos com um clique.
- **Uma raposa de verdade** — a tela inicial é um pequeno deserto: a raposa olha para o mouse, fica atenta quando você cola um link, fareja enquanto lê, comemora quando termina e cochila se ficar sozinha.
- **Download rápido** — o botão ⚡ (ou `Shift + Enter`) baixa direto na pasta padrão, sem analisar o link antes e sem embutir capa e metadados.
- **Barra de download rápido no sistema** — um atalho (você escolhe as teclas em Ajustes) abre uma barra no meio da tela, como o Spotlight: cole o link e aperte `Enter`. A raposa mexe as orelhas enquanto baixa, e o Fenec continua na bandeja ao fechar a janela.
- **Vídeo ou áudio** — MP4, MKV, WEBM ou MP3, M4A, OPUS, FLAC, WAV, até 4K.
- **Cortar trecho** — baixe só o pedaço que você quer (ex.: de 1:20 até 2:05).
- **Playlists** — baixe tudo ou só alguns itens (`1-5,8`).
- **Extras** — capa e metadados no arquivo, legendas, pular patrocínios (SponsorBlock).
- **Fila** — downloads simultâneos, pausar, continuar e tentar de novo.
- **Histórico** — busca, filtros e atalhos para abrir o arquivo ou a pasta.
- **Detecção de links copiados**, notificações, tema claro/escuro e atalhos (`Ctrl/⌘ + 1–4`).
- **Atualizações automáticas** — o app e o motor de downloads se atualizam sozinhos.

<p align="center">
  <img src="docs/download.png" width="49%" alt="Opções de download" />
  <img src="docs/historico.png" width="49%" alt="Ajustes" />
</p>

## Instalação

Baixe o instalador mais recente em [Releases](https://github.com/DhionathanRibeiro/Fenec-Download/releases).
No primeiro uso o Fenec baixa o motor [yt-dlp](https://github.com/yt-dlp/yt-dlp) automaticamente.

## Desenvolvimento

Requer Node.js 22+.

```bash
npm install
npm run dev        # interface com recarga instantânea + Electron
npm run dist:win   # gera o instalador do Windows em dist/
```

### Estrutura

```
src/main/        processo principal (Electron): janela, fila, yt-dlp, atualizações
renderer/        interface (React 19 + Vite + Tailwind CSS v4)
  src/components/liquid-glass/   componentes Liquid Glass (MIT, bilalgursen/liquid-glass)
  src/views/     telas: Baixar, Downloads, Histórico, Ajustes
build/           ícones do app
```

### Publicar uma versão

1. Atualize `version` no `package.json` (ex.: `1.0.1`).
2. Crie e envie a tag:

   ```bash
   git tag v1.0.1
   git push origin v1.0.1
   ```

3. O GitHub Actions gera os instaladores (Windows, macOS, Linux) e cria a release.
   Quem já tem o app recebe a atualização automaticamente.

## Créditos

- [yt-dlp](https://github.com/yt-dlp/yt-dlp) e [FFmpeg](https://ffmpeg.org) fazem os downloads e conversões.
- [Liquid Glass](https://liquidglass.onemorethink.dev) por bilalgursen — componentes de vidro (MIT).

Use o Fenec apenas para conteúdo que você tem direito de baixar.

## Licença

MIT
