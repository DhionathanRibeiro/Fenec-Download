const { app, BrowserWindow, ipcMain, dialog, shell, clipboard, nativeTheme, Notification } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { JsonStore } = require('./store');
const { YtDlp } = require('./ytdlp');

const isDev = process.argv.includes('--dev');
const RENDERER = path.join(__dirname, '../../dist-renderer');
const ICON = path.join(RENDERER, 'assets/icon.png');
if (process.platform === 'win32') app.setAppUserModelId('com.dhionathanribeiro.fenecdownload');

if (!app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}

const DATA = app.getPath('userData');
const settings = new JsonStore(path.join(DATA, 'settings.json'), {
  folder: path.join(app.getPath('downloads'), 'Fenec'),
  theme: 'system',
  concurrency: 2,
  defaultMode: 'video',
  videoQuality: 'best',
  videoFormat: 'mp4',
  audioFormat: 'mp3',
  embedThumbnail: true,
  subtitles: false,
  subtitleLangs: 'pt.*,en.*',
  sponsorblock: false,
  clipboardWatch: true,
  notifications: true,
  rateLimit: '',
  fragments: 4,
  cookiesFrom: '',
  autoUpdate: true,
});
const history = new JsonStore(path.join(DATA, 'history.json'), []);
const ytdlp = new YtDlp(path.join(DATA, 'bin'));

let win;
const queue = []; // jobs: { id, url, title, thumbnail, status, progress, ... }
const running = new Map(); // id -> controller

// ---------------------------------------------------------------- janela
function themeColors() {
  const dark = settings.data.theme === 'dark' || (settings.data.theme === 'system' && nativeTheme.shouldUseDarkColors);
  return dark ? { color: '#0B0B0D', symbolColor: '#A1A1AA' } : { color: '#F7F7F5', symbolColor: '#52525B' };
}

function createWindow() {
  nativeTheme.themeSource = settings.data.theme;
  const overlay = themeColors();
  win = new BrowserWindow({
    width: 1120,
    height: 740,
    minWidth: 880,
    minHeight: 600,
    show: false,
    backgroundColor: overlay.color,
    title: 'Fenec Download',
    icon: ICON,
    titleBarStyle: 'hidden',
    titleBarOverlay: process.platform === 'darwin' ? true : { ...overlay, height: 44 },
    trafficLightPosition: { x: 18, y: 15 },
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  if (isDev && process.env.VITE_DEV_SERVER_URL) win.loadURL(process.env.VITE_DEV_SERVER_URL);
  else win.loadFile(path.join(RENDERER, 'index.html'));
  win.once('ready-to-show', () => win.show());
  if (isDev) win.webContents.openDevTools({ mode: 'detach' });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.on('focus', checkClipboard);
}

function send(channel, payload) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
}

// ---------------------------------------------------------- área de transf.
let lastClip = '';
// No Electron 44 clipboard.readText() pode devolver uma Promise; aceitamos os dois.
async function readClipboard() {
  try {
    return String((await clipboard.readText()) ?? '').trim();
  } catch {
    return '';
  }
}

async function checkClipboard() {
  if (!settings.data.clipboardWatch) return;
  const text = await readClipboard();
  if (text && text !== lastClip && /^https?:\/\/\S+$/i.test(text)) {
    lastClip = text;
    send('clipboard:url', text);
  }
}

// ------------------------------------------------------------------- fila
function publicJob(job) {
  const { controller, ...rest } = job;
  return rest;
}

function emitQueue() {
  send('queue:update', queue.map(publicJob));
}

function pump() {
  const limit = Math.max(1, Number(settings.data.concurrency) || 1);
  for (const job of queue) {
    if (running.size >= limit) break;
    if (job.status === 'queued') startJob(job);
  }
  emitQueue();
}

function startJob(job) {
  job.status = 'downloading';
  job.error = null;
  job.startedAt = Date.now();
  let lastEmit = 0;
  const controller = ytdlp.download(job, settings.data, {
    progress(p) {
      job.progress = p;
      if (job.status !== 'downloading') job.status = 'downloading';
      const now = Date.now();
      if (now - lastEmit > 250) {
        lastEmit = now;
        send('queue:progress', { id: job.id, progress: p, status: job.status });
      }
    },
    stage(stage) {
      if (job.status !== stage) {
        job.status = stage;
        send('queue:progress', { id: job.id, progress: job.progress, status: stage });
      }
    },
    done(err, result = {}) {
      running.delete(job.id);
      if (result.cancelled) {
        job.status = job.removeAfterCancel ? 'removed' : 'paused';
      } else if (err) {
        job.status = 'error';
        job.error = err.message;
      } else {
        job.status = 'done';
        job.files = result.files || [];
        job.finishedAt = Date.now();
        job.progress = { ...(job.progress || {}), percent: 100 };
        addToHistory(job);
        notify(job);
      }
      if (job.status === 'removed') queue.splice(queue.indexOf(job), 1);
      pump();
      if (job.status === 'done' || job.status === 'error') setBadge();
    },
  });
  running.set(job.id, controller);
}

function addToHistory(job) {
  const file = job.files[job.files.length - 1] || null;
  let size = 0;
  for (const f of job.files) {
    try {
      size += fs.statSync(f).size;
    } catch {}
  }
  history.data.unshift({
    id: job.id,
    url: job.url,
    title: job.title,
    thumbnail: job.thumbnail,
    uploader: job.uploader,
    site: job.site,
    mode: job.mode,
    format: job.format,
    quality: job.quality,
    isPlaylist: job.isPlaylist,
    count: job.files.length,
    file,
    folder: file ? path.dirname(file) : job.folder,
    size,
    date: Date.now(),
  });
  history.data = history.data.slice(0, 500);
  history.save();
  send('history:update', history.data);
}

function notify(job) {
  if (!settings.data.notifications || !Notification.isSupported()) return;
  if (win && win.isFocused()) return;
  const n = new Notification({
    title: 'Download concluído',
    body: job.title,
    icon: ICON,
    silent: false,
  });
  n.on('click', () => {
    win.show();
    win.focus();
  });
  n.show();
}

function setBadge() {
  const active = queue.filter((j) => ['queued', 'downloading', 'processing'].includes(j.status)).length;
  if (process.platform === 'darwin' || process.platform === 'linux') app.setBadgeCount(active);
}

// -------------------------------------------------------------------- IPC
function registerIpc() {
  ipcMain.handle('app:init', async () => ({
    settings: settings.data,
    history: history.data,
    queue: queue.map(publicJob),
    version: app.getVersion(),
    platform: process.platform,
    ytdlp: { installed: ytdlp.isInstalled() },
    dark: nativeTheme.shouldUseDarkColors,
  }));

  ipcMain.handle('ytdlp:ensure', async () => {
    if (!ytdlp.isInstalled()) {
      await ytdlp.install((p) => send('ytdlp:install-progress', p));
    }
    return { installed: true, version: await ytdlp.version() };
  });

  ipcMain.handle('ytdlp:update', async () => {
    const msg = await ytdlp.update();
    return { message: msg, version: await ytdlp.version() };
  });

  ipcMain.handle('media:info', async (_e, url) => ytdlp.info(url, { cookiesFrom: settings.data.cookiesFrom }));

  ipcMain.handle('queue:add', (_e, opts) => {
    const job = {
      id: crypto.randomUUID(),
      status: 'queued',
      progress: null,
      createdAt: Date.now(),
      folder: settings.data.folder,
      ...opts,
    };
    queue.push(job);
    pump();
    setBadge();
    return job.id;
  });

  ipcMain.handle('queue:pause', (_e, id) => {
    const c = running.get(id);
    if (c) c.cancel();
    else {
      const job = queue.find((j) => j.id === id);
      if (job && job.status === 'queued') job.status = 'paused';
      emitQueue();
    }
  });

  ipcMain.handle('queue:resume', (_e, id) => {
    const job = queue.find((j) => j.id === id);
    if (job && ['paused', 'error'].includes(job.status)) job.status = 'queued';
    pump();
  });

  ipcMain.handle('queue:remove', (_e, id) => {
    const job = queue.find((j) => j.id === id);
    if (!job) return;
    const c = running.get(id);
    if (c) {
      job.removeAfterCancel = true;
      c.cancel();
    } else {
      queue.splice(queue.indexOf(job), 1);
      emitQueue();
    }
    setBadge();
  });

  ipcMain.handle('queue:clear-finished', () => {
    for (let i = queue.length - 1; i >= 0; i--) {
      if (['done', 'error'].includes(queue[i].status)) queue.splice(i, 1);
    }
    emitQueue();
  });

  ipcMain.handle('history:remove', (_e, id) => {
    history.data = history.data.filter((h) => h.id !== id);
    history.save();
    return history.data;
  });

  ipcMain.handle('history:clear', () => {
    history.data = [];
    history.save();
    return history.data;
  });

  ipcMain.handle('settings:set', (_e, patch) => {
    Object.assign(settings.data, patch);
    settings.save();
    if ('theme' in patch) {
      nativeTheme.themeSource = settings.data.theme;
      if (process.platform !== 'darwin' && win.setTitleBarOverlay) win.setTitleBarOverlay(themeColors());
    }
    if ('concurrency' in patch) pump();
    return settings.data;
  });

  ipcMain.handle('dialog:folder', async () => {
    const r = await dialog.showOpenDialog(win, {
      defaultPath: settings.data.folder,
      properties: ['openDirectory', 'createDirectory'],
    });
    return r.canceled ? null : r.filePaths[0];
  });

  ipcMain.handle('shell:open', (_e, target) => shell.openPath(target));
  ipcMain.handle('shell:reveal', (_e, target) => {
    if (target && fs.existsSync(target)) shell.showItemInFolder(target);
    else shell.openPath(settings.data.folder);
  });
  ipcMain.handle('shell:external', (_e, url) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
  });
  ipcMain.handle('file:exists', (_e, target) => !!target && fs.existsSync(target));
  ipcMain.handle('clipboard:read', () => readClipboard());

  ipcMain.handle('update:check', () => checkForUpdates(true));
  ipcMain.handle('update:install', () => {
    try {
      require('electron-updater').autoUpdater.quitAndInstall();
    } catch {}
  });

  nativeTheme.on('updated', () => {
    send('theme:changed', nativeTheme.shouldUseDarkColors);
    if (process.platform !== 'darwin' && win && win.setTitleBarOverlay) win.setTitleBarOverlay(themeColors());
  });
}

// -------------------------------------------------------------- updates
let updaterReady = false;
function setupUpdater() {
  if (!app.isPackaged) return;
  try {
    const { autoUpdater } = require('electron-updater');
    autoUpdater.autoDownload = true;
    autoUpdater.on('update-available', (i) => send('update:status', { state: 'available', version: i.version }));
    autoUpdater.on('update-not-available', () => send('update:status', { state: 'latest' }));
    autoUpdater.on('download-progress', (p) => send('update:status', { state: 'downloading', percent: p.percent }));
    autoUpdater.on('update-downloaded', (i) => send('update:status', { state: 'ready', version: i.version }));
    autoUpdater.on('error', (e) => send('update:status', { state: 'error', message: String(e.message || e) }));
    updaterReady = true;
  } catch (e) {
    console.error('Updater indisponível', e);
  }
}

async function checkForUpdates(manual = false) {
  if (!updaterReady) {
    if (manual) send('update:status', { state: 'dev' });
    return;
  }
  try {
    await require('electron-updater').autoUpdater.checkForUpdates();
  } catch (e) {
    send('update:status', { state: 'error', message: String(e.message || e) });
  }
}

// ------------------------------------------------------------------ boot
app.on('second-instance', () => {
  if (win) {
    if (win.isMinimized()) win.restore();
    win.focus();
  }
});

app.whenReady().then(() => {
  registerIpc();
  createWindow();
  setupUpdater();
  if (settings.data.autoUpdate) setTimeout(() => checkForUpdates(false), 4000);
});

app.on('before-quit', () => {
  for (const c of running.values()) c.cancel();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
