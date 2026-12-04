// Integração com o yt-dlp: instalação/atualização do binário, leitura de
// informações da mídia e execução de downloads com progresso.
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const RELEASE_BASE = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/';

// No Windows e no macOS usamos a versão "em pasta" (onedir) do yt-dlp. A versão de arquivo único
// se descompacta numa pasta temporária a cada execução, o que custa segundos em cada análise e
// em cada download (e o antivírus ainda verifica tudo de novo).
function asset() {
  if (process.platform === 'win32') {
    const name = process.arch === 'arm64' ? 'yt-dlp_win_arm64.zip' : process.arch === 'ia32' ? 'yt-dlp_win_x86.zip' : 'yt-dlp_win.zip';
    return { name, zip: true, exe: 'yt-dlp.exe' };
  }
  if (process.platform === 'darwin') return { name: 'yt-dlp_macos.zip', zip: true, exe: 'yt-dlp_macos' };
  return { name: process.arch === 'arm64' ? 'yt-dlp_linux_aarch64' : 'yt-dlp_linux', zip: false };
}

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { windowsHide: true, stdio: 'ignore' });
    p.on('error', reject);
    p.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`${path.basename(cmd)} saiu com código ${code}`))));
  });
}

async function unzip(zip, dir) {
  if (process.platform === 'darwin') return run('ditto', ['-x', '-k', zip, dir]);
  // Windows 10+ traz o tar (bsdtar), que abre .zip; o PowerShell fica de reserva.
  const tar = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
  try {
    await run(tar, ['-xf', zip, '-C', dir]);
  } catch {
    await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `Expand-Archive -LiteralPath '${zip}' -DestinationPath '${dir}' -Force`]);
  }
}

// Encerra o yt-dlp e tudo o que ele abriu (ffmpeg, o processo filho do próprio yt-dlp, o
// runtime JavaScript). Só matar o processo principal deixava o download correndo em segundo plano.
function killTree(proc) {
  if (!proc || !proc.pid || proc.exitCode !== null) return;
  if (process.platform === 'win32') {
    spawn('taskkill', ['/pid', String(proc.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' }).on('error', () => proc.kill());
  } else {
    try {
      process.kill(-proc.pid, 'SIGKILL');
    } catch {
      proc.kill('SIGKILL');
    }
  }
}

function ffmpegPath() {
  try {
    const p = require('ffmpeg-static');
    if (!p) return null;
    // Dentro do pacote o binário fica em app.asar.unpacked
    const unpacked = p.replace('app.asar', 'app.asar.unpacked');
    return fs.existsSync(unpacked) ? unpacked : p;
  } catch {
    return null;
  }
}

class YtDlp {
  constructor(binDir) {
    this.binDir = binDir;
    this.asset = asset();
    this.bin = this.asset.zip ? path.join(binDir, 'yt-dlp', this.asset.exe) : path.join(binDir, 'yt-dlp');
    this.ffmpeg = ffmpegPath();
  }

  isInstalled() {
    return fs.existsSync(this.bin);
  }

  async install(onProgress = () => {}) {
    const { net } = require('electron');
    fs.mkdirSync(this.binDir, { recursive: true });
    const res = await net.fetch(RELEASE_BASE + this.asset.name);
    if (!res.ok) throw new Error(`Falha ao baixar o yt-dlp (HTTP ${res.status})`);
    const total = Number(res.headers.get('content-length')) || 0;
    const tmp = path.join(this.binDir, this.asset.zip ? 'yt-dlp.zip.download' : 'yt-dlp.download');
    const out = fs.createWriteStream(tmp);
    const reader = res.body.getReader();
    let received = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.length;
      if (!out.write(Buffer.from(value))) await new Promise((r) => out.once('drain', r));
      if (total) onProgress(received / total);
    }
    await new Promise((resolve, reject) => out.end((err) => (err ? reject(err) : resolve())));
    if (!this.asset.zip) {
      fs.renameSync(tmp, this.bin);
      fs.chmodSync(this.bin, 0o755);
      return;
    }
    // Extrai numa pasta nova e só então troca pela atual.
    const fresh = path.join(this.binDir, 'yt-dlp.new');
    const dir = path.dirname(this.bin);
    fs.rmSync(fresh, { recursive: true, force: true });
    fs.mkdirSync(fresh, { recursive: true });
    try {
      await unzip(tmp, fresh);
    } finally {
      fs.rmSync(tmp, { force: true });
    }
    if (!fs.existsSync(path.join(fresh, this.asset.exe))) throw new Error('O pacote do yt-dlp veio incompleto.');
    if (process.platform !== 'win32') fs.chmodSync(path.join(fresh, this.asset.exe), 0o755);
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      fs.rmSync(fresh, { recursive: true, force: true });
      throw new Error('Termine os downloads em andamento e tente de novo.');
    }
    fs.renameSync(fresh, dir);
    // A versão antiga, de arquivo único, não é mais usada.
    fs.rmSync(path.join(this.binDir, 'yt-dlp.exe'), { force: true });
  }

  // Versão mais recente publicada, lida do redirecionamento de /releases/latest.
  async latestVersion() {
    const { net } = require('electron');
    try {
      const res = await net.fetch('https://github.com/yt-dlp/yt-dlp/releases/latest', { redirect: 'manual' });
      const loc = res.headers.get('location') || '';
      return (/\/tag\/([^/?#]+)/.exec(loc) || [])[1] || null;
    } catch {
      return null;
    }
  }

  run(args, { timeout = 0, background = false } = {}) {
    return new Promise((resolve, reject) => {
      const proc = spawnYtdlp(this.bin, args);
      // Leituras antecipadas rodam com prioridade baixa: não disputam a CPU com a janela.
      if (background) {
        try {
          require('os').setPriority(proc.pid, require('os').constants.priority.PRIORITY_BELOW_NORMAL);
        } catch {}
      }
      let stdout = '';
      let stderr = '';
      let timer;
      if (timeout) timer = setTimeout(() => killTree(proc), timeout);
      proc.stdout.on('data', (d) => (stdout += d));
      proc.stderr.on('data', (d) => (stderr += d));
      proc.on('error', reject);
      proc.on('close', (code) => {
        clearTimeout(timer);
        if (code === 0) resolve(stdout);
        else reject(new Error(cleanError(stderr) || `yt-dlp saiu com código ${code}`));
      });
    });
  }

  async version() {
    if (!this.isInstalled()) return null;
    try {
      return (await this.run(['--version'], { timeout: 15000 })).trim();
    } catch {
      return null;
    }
  }

  async update() {
    if (!this.asset.zip) {
      const out = await this.run(['-U'], { timeout: 120000 });
      return out.trim().split('\n').pop();
    }
    // A versão em pasta não se atualiza sozinha: baixamos a nova quando houver.
    const [current, latest] = await Promise.all([this.version(), this.latestVersion()]);
    if (current && latest && current === latest) return `Você já tem a versão mais recente (${current}).`;
    await this.install();
    return `Atualizado para a versão ${await this.version()}.`;
  }

  async info(url, { cookiesFrom, background } = {}) {
    const args = ['-J', '--flat-playlist', '--no-warnings', '--no-check-certificates'];
    if (cookiesFrom) args.push('--cookies-from-browser', cookiesFrom);
    args.push('--', url);
    const json = JSON.parse(await this.run(args, { timeout: 60000, background }));
    return summarize(json, url);
  }

  // Busca pelo nome no YouTube (sem link): devolve os primeiros resultados para escolher.
  async search(query, { limit = 12 } = {}) {
    const json = JSON.parse(await this.run(['-J', '--flat-playlist', '--no-warnings', '--', `ytsearch${limit}:${query}`], { timeout: 45000 }));
    return (json.entries || []).filter(Boolean).map((e) => ({
      id: e.id,
      title: e.title || e.id,
      url: e.url && /^https?:/.test(e.url) ? e.url : `https://www.youtube.com/watch?v=${e.id}`,
      uploader: e.channel || e.uploader || '',
      duration: e.duration || null,
      views: e.view_count || null,
      thumbnail: (Array.isArray(e.thumbnails) && e.thumbnails.length ? e.thumbnails[e.thumbnails.length - 1].url : null) || `https://i.ytimg.com/vi/${e.id}/mqdefault.jpg`,
    }));
  }

  download(job, settings, handlers) {
    const args = buildArgs(job, settings, this.ffmpeg);
    const proc = spawnYtdlp(this.bin, args);
    let buffer = '';
    let stderr = '';
    const files = [];

    const handleLine = (line) => {
      const meta = /^FENEC(TITLE|THUMB|SITE|UPLOADER)\|(.*)$/.exec(line);
      if (meta) {
        const value = meta[2].trim();
        if (value && value !== 'NA' && handlers.meta) handlers.meta({ [meta[1].toLowerCase()]: value });
        return;
      }
      if (line.startsWith('FENEC|')) {
        const [, downloaded, total, estimate, speed, eta, index, count] = line.split('|');
        const t = num(total) || num(estimate);
        handlers.progress({
          downloaded: num(downloaded),
          total: t,
          percent: t ? Math.min(100, (num(downloaded) / t) * 100) : null,
          speed: num(speed),
          eta: num(eta),
          index: num(index),
          count: num(count),
        });
      } else if (line.startsWith('FENECFILE|')) {
        files.push(line.slice('FENECFILE|'.length).trim());
      } else if (/\[(Merger|ExtractAudio|VideoConvertor|EmbedThumbnail|Metadata|FixupM3u8)\]/.test(line)) {
        handlers.stage('processing');
      }
    };

    // Com --print o yt-dlp entra em modo silencioso e envia o progresso para
    // o stderr, por isso as duas saídas são lidas linha a linha.
    let errBuffer = '';
    proc.stdout.on('data', (d) => {
      buffer += d.toString();
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop();
      lines.forEach(handleLine);
    });
    proc.stderr.on('data', (d) => {
      errBuffer += d.toString();
      const lines = errBuffer.split(/\r?\n/);
      errBuffer = lines.pop();
      lines.forEach((line) => {
        if (line.startsWith('FENEC')) handleLine(line);
        else stderr = (stderr + line + '\n').slice(-8000);
      });
    });
    // `done` só vale uma vez: ao cancelar respondemos na hora, sem esperar o processo fechar.
    let finished = false;
    const done = (...a) => {
      if (finished) return;
      finished = true;
      handlers.done(...a);
    };
    proc.on('error', (err) => done(err));
    proc.on('close', (code, signal) => {
      if (buffer) handleLine(buffer);
      if (errBuffer) stderr += errBuffer;
      if (signal || proc.killedByUser) return done(null, { cancelled: true, files });
      if (code === 0) return done(null, { files });
      done(new Error(cleanError(stderr) || `Falha no download (código ${code})`));
    });

    return {
      cancel() {
        proc.killedByUser = true;
        killTree(proc);
        done(null, { cancelled: true, files });
      },
    };
  }
}

// O YouTube exige um runtime JavaScript; reaproveitamos o Node embutido no
// próprio Electron (ELECTRON_RUN_AS_NODE) para não depender de instalações.
function runtimeArgs() {
  return ['--js-runtimes', `node:${process.execPath}`];
}

function spawnYtdlp(bin, args) {
  return spawn(bin, [...runtimeArgs(), ...args], {
    windowsHide: true,
    // Fora do Windows o yt-dlp ganha um grupo de processos próprio, para o cancelar encerrar todos.
    detached: process.platform !== 'win32',
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', PYTHONIOENCODING: 'utf-8' },
  });
}

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function cleanError(stderr) {
  const lines = stderr.split('\n').filter((l) => l.includes('ERROR'));
  const msg = (lines.pop() || stderr.trim().split('\n').pop() || '').replace(/^ERROR:\s*/, '');
  return msg.replace(/\[[^\]]+\]\s*[\w-]+:\s*/, '').trim();
}

function summarize(json, url) {
  const isPlaylist = json._type === 'playlist';
  const thumb = (j) =>
    j.thumbnail || (Array.isArray(j.thumbnails) && j.thumbnails.length ? j.thumbnails[j.thumbnails.length - 1].url : null);
  const heights = new Set();
  (json.formats || []).forEach((f) => {
    if (f.vcodec && f.vcodec !== 'none' && f.height) heights.add(f.height);
  });
  const entries = isPlaylist ? (json.entries || []).filter(Boolean) : [];
  return {
    url: json.webpage_url || url,
    id: json.id,
    title: json.title || url,
    uploader: json.uploader || json.channel || json.playlist_uploader || json.extractor_key || '',
    site: json.extractor_key || json.extractor || '',
    duration: json.duration || null,
    thumbnail: thumb(json) || (entries[0] && thumb(entries[0])) || null,
    isPlaylist,
    count: isPlaylist ? json.playlist_count || entries.length : 1,
    entries: entries.slice(0, 200).map((e, i) => ({
      index: i + 1,
      title: e.title || e.id,
      duration: e.duration || null,
    })),
    heights: [...heights].sort((a, b) => b - a),
    hasAudioOnly: !isPlaylist && (json.formats || []).some((f) => f.vcodec === 'none'),
  };
}

function buildArgs(job, settings, ffmpeg) {
  const args = [
    '--newline',
    '--progress',
    '--no-warnings',
    '--no-mtime',
    '--progress-template',
    'download:FENEC|%(progress.downloaded_bytes)s|%(progress.total_bytes)s|%(progress.total_bytes_estimate)s|%(progress.speed)s|%(progress.eta)s|%(info.playlist_index)s|%(info.n_entries)s',
    '--print',
    'after_move:FENECFILE|%(filepath)s',
    // Título, capa e site chegam durante o download: o download rápido nem analisa o link antes.
    '--print',
    'before_dl:FENECTITLE|%(title)s',
    '--print',
    'before_dl:FENECTHUMB|%(thumbnail)s',
    '--print',
    'before_dl:FENECSITE|%(extractor_key)s',
    '--print',
    'before_dl:FENECUPLOADER|%(uploader,channel)s',
    '-P',
    job.folder || settings.folder,
  ];

  if (ffmpeg) args.push('--ffmpeg-location', ffmpeg);

  const template = job.isPlaylist
    ? '%(playlist_title|Playlist)s/%(playlist_index)03d - %(title)s.%(ext)s'
    : settings.filenameTemplate || '%(title)s.%(ext)s';
  args.push('-o', template);
  args.push(job.isPlaylist ? '--yes-playlist' : '--no-playlist');
  if (job.isPlaylist && job.items) args.push('-I', job.items);

  if (job.mode === 'audio') {
    args.push('-f', 'ba/b', '-x', '--audio-format', job.format || 'mp3', '--audio-quality', job.audioQuality || '0');
  } else {
    const h = job.quality && job.quality !== 'best' ? Number(job.quality) : null;
    const limit = h ? `[height<=${h}]` : '';
    // Fallbacks: sem a altura pedida usa a melhor disponível; sites só de
    // áudio caem em b*.
    args.push('-f', `bv*${limit}+ba/b${limit}/bv*+ba/b/b*`);
    const container = job.format || 'mp4';
    if (container === 'mp4') args.push('-S', 'vcodec:h264,res,acodec:m4a');
    args.push('--merge-output-format', container);
    if (job.subtitles && !job.fast) {
      args.push('--write-subs', '--sub-langs', settings.subtitleLangs || 'pt.*,en.*', '--embed-subs');
    }
  }

  // Download rápido: nada de passadas extras do ffmpeg (capa, metadados, cortes) e mais conexões.
  if (!job.fast) {
    if (job.embedMeta !== false) args.push('--embed-metadata');
    if (job.embedThumbnail) args.push('--embed-thumbnail');
    if (job.sponsorblock) args.push('--sponsorblock-remove', 'sponsor,selfpromo,interaction');
  }

  if (!job.fast && (job.trimStart || job.trimEnd)) {
    const start = job.trimStart || '0';
    const end = job.trimEnd || 'inf';
    args.push('--download-sections', `*${start}-${end}`, '--force-keyframes-at-cuts');
  }

  if (settings.rateLimit) args.push('-r', settings.rateLimit);
  if (settings.cookiesFrom) args.push('--cookies-from-browser', settings.cookiesFrom);
  const fragments = job.fast ? Math.max(8, Number(settings.fragments) || 1) : Number(settings.fragments) || 1;
  if (fragments > 1) args.push('-N', String(fragments));

  args.push('--', job.url);
  return args;
}

module.exports = { YtDlp, buildArgs, summarize, killTree };
