// Integração com o yt-dlp: instalação/atualização do binário, leitura de
// informações da mídia e execução de downloads com progresso.
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const RELEASE_BASE = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/';

function binaryName() {
  if (process.platform === 'win32') return 'yt-dlp.exe';
  if (process.platform === 'darwin') return 'yt-dlp_macos';
  return process.arch === 'arm64' ? 'yt-dlp_linux_aarch64' : 'yt-dlp_linux';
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
    this.bin = path.join(binDir, process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp');
    this.ffmpeg = ffmpegPath();
  }

  isInstalled() {
    return fs.existsSync(this.bin);
  }

  async install(onProgress = () => {}) {
    const { net } = require('electron');
    fs.mkdirSync(this.binDir, { recursive: true });
    const res = await net.fetch(RELEASE_BASE + binaryName());
    if (!res.ok) throw new Error(`Falha ao baixar o yt-dlp (HTTP ${res.status})`);
    const total = Number(res.headers.get('content-length')) || 0;
    const tmp = `${this.bin}.download`;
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
    fs.renameSync(tmp, this.bin);
    if (process.platform !== 'win32') fs.chmodSync(this.bin, 0o755);
  }

  run(args, { timeout = 0 } = {}) {
    return new Promise((resolve, reject) => {
      const proc = spawnYtdlp(this.bin, args);
      let stdout = '';
      let stderr = '';
      let timer;
      if (timeout) timer = setTimeout(() => proc.kill(), timeout);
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
    const out = await this.run(['-U'], { timeout: 120000 });
    return out.trim().split('\n').pop();
  }

  async info(url, { cookiesFrom } = {}) {
    const args = ['-J', '--flat-playlist', '--no-warnings', '--no-check-certificates'];
    if (cookiesFrom) args.push('--cookies-from-browser', cookiesFrom);
    args.push('--', url);
    const json = JSON.parse(await this.run(args, { timeout: 60000 }));
    return summarize(json, url);
  }

  download(job, settings, handlers) {
    const args = buildArgs(job, settings, this.ffmpeg);
    const proc = spawnYtdlp(this.bin, args);
    let buffer = '';
    let stderr = '';
    const files = [];

    const handleLine = (line) => {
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
    proc.on('error', (err) => handlers.done(err));
    proc.on('close', (code, signal) => {
      if (buffer) handleLine(buffer);
      if (errBuffer) stderr += errBuffer;
      if (signal || proc.killedByUser) return handlers.done(null, { cancelled: true, files });
      if (code === 0) return handlers.done(null, { files });
      handlers.done(new Error(cleanError(stderr) || `Falha no download (código ${code})`));
    });

    return {
      cancel() {
        proc.killedByUser = true;
        proc.kill();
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
    if (job.subtitles) {
      args.push('--write-subs', '--sub-langs', settings.subtitleLangs || 'pt.*,en.*', '--embed-subs');
    }
  }

  if (job.embedMeta !== false) args.push('--embed-metadata');
  if (job.embedThumbnail) args.push('--embed-thumbnail');
  if (job.sponsorblock) args.push('--sponsorblock-remove', 'sponsor,selfpromo,interaction');

  if (job.trimStart || job.trimEnd) {
    const start = job.trimStart || '0';
    const end = job.trimEnd || 'inf';
    args.push('--download-sections', `*${start}-${end}`, '--force-keyframes-at-cuts');
  }

  if (settings.rateLimit) args.push('-r', settings.rateLimit);
  if (settings.cookiesFrom) args.push('--cookies-from-browser', settings.cookiesFrom);
  if (settings.fragments > 1) args.push('-N', String(settings.fragments));

  args.push('--', job.url);
  return args;
}

module.exports = { YtDlp, buildArgs, summarize };
