const { app, BrowserWindow, ipcMain, dialog, shell, clipboard, nativeTheme, Notification, globalShortcut, screen, Tray, Menu, nativeImage } = require('electron');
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
  quickKey: 'CommandOrControl+Shift+Space',
  runInBackground: true,
});
const history = new JsonStore(path.join(DATA, 'history.json'), []);
const ytdlp = new YtDlp(path.join(DATA, 'bin'));

let win;
let quickWin = null;
let tray = null;
let quitting = false;
const queue = []; // jobs: { id, url, title, thumbnail, status, progress, ... }
const running = new Map(); // id -> controller

// ---------------------------------------------------------------- janela
function themeColors() {
  const dark = settings.data.theme === 'dark' || (settings.data.theme === 'system' && nativeTheme.shouldUseDarkColors);
  // As mesmas cores do fundo da página (--bg): os botões da janela somem no fundo, sem faixa escura.
  return dark ? { color: '#111113', symbolColor: '#A1A1AA' } : { color: '#F5F5F7', symbolColor: '#52525B' };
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
  win.on('closed', onMainClosed);
  // Fechar a janela deixa o Fenec na bandeja: os downloads continuam e o atalho global segue ativo.
  win.on('close', (e) => {
    if (quitting || !settings.data.runInBackground) return;
    e.preventDefault();
    win.hide();
    if (!settings.data.trayHintShown && Notification.isSupported()) {
      settings.data.trayHintShown = true;
      settings.save();
      new Notification({ title: 'O Fenec continua aberto', body: `Ele fica na bandeja. ${keyLabel(settings.data.quickKey) || 'O atalho'} abre o download rápido.`, icon: ICON }).show();
    }
  });
}

function onMainClosed() {
  // Sem "continuar na bandeja", fechar a janela encerra o app (a barra rápida escondida não segura).
  if (!settings.data.runInBackground) {
    quitting = true;
    app.quit();
  }
}

function showMain() {
  if (!win || win.isDestroyed()) createWindow();
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

// --------------------------------------------------- download rápido (atalho)
// Uma barra no meio da tela, como o Spotlight: cola o link, Enter, e ele já baixa na pasta padrão.
const QUICK_W = 720;
function createQuick() {
  quickWin = new BrowserWindow({
    width: QUICK_W,
    height: 180,
    show: false,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    hasShadow: false,
    backgroundColor: '#00000000',
    title: 'Fenec · Download rápido',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  quickWin.setAlwaysOnTop(true, 'floating');
  quickWin.setVisibleOnAllWorkspaces?.(true, { visibleOnFullScreen: true });
  if (isDev && process.env.VITE_DEV_SERVER_URL) quickWin.loadURL(`${process.env.VITE_DEV_SERVER_URL}#quick`);
  else quickWin.loadFile(path.join(RENDERER, 'index.html'), { hash: 'quick' });
  quickWin.on('blur', () => {
    if (!isDev) quickWin.hide();
  });
  quickWin.on('closed', () => (quickWin = null));
}

async function toggleQuick() {
  if (!quickWin) createQuick();
  if (quickWin.isVisible() && quickWin.isFocused()) return quickWin.hide();
  const area = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  const [, h] = quickWin.getSize();
  quickWin.setBounds({ x: Math.round(area.x + (area.width - QUICK_W) / 2), y: Math.round(area.y + area.height * 0.2), width: QUICK_W, height: h });
  const clip = await readClipboard();
  const show = () => {
    quickWin.show();
    quickWin.focus();
    quickWin.webContents.send('quick:show', /^https?:\/\/\S+$/i.test(clip) ? clip : '');
  };
  if (quickWin.webContents.isLoading()) quickWin.webContents.once('did-finish-load', show);
  else show();
}

function keyLabel(accel) {
  if (!accel) return '';
  const mac = process.platform === 'darwin';
  const names = mac
    ? { CommandOrControl: '⌘', Command: '⌘', Control: '⌃', Alt: '⌥', Shift: '⇧', Super: '⌘' }
    : { CommandOrControl: 'Ctrl', Command: 'Ctrl', Control: 'Ctrl', Alt: 'Alt', Shift: 'Shift', Super: 'Win' };
  return accel
    .split('+')
    .map((k) => names[k] || (k === 'Space' ? 'Espaço' : k))
    .join(mac ? '' : ' + ');
}

function registerShortcut() {
  globalShortcut.unregisterAll();
  const key = settings.data.quickKey;
  if (!key) return true;
  try {
    return globalShortcut.register(key, toggleQuick);
  } catch {
    return false;
  }
}

function createTray() {
  if (tray) return;
  const img = nativeImage.createFromPath(ICON).resize({ width: process.platform === 'darwin' ? 18 : 16, height: process.platform === 'darwin' ? 18 : 16 });
  tray = new Tray(img);
  tray.setToolTip('Fenec Download');
  const menu = () =>
    Menu.buildFromTemplate([
      { label: 'Abrir o Fenec', click: showMain },
      { label: 'Download rápido', accelerator: settings.data.quickKey || undefined, click: toggleQuick },
      { type: 'separator' },
      { label: 'Abrir pasta de downloads', click: () => shell.openPath(settings.data.folder) },
      { type: 'separator' },
      {
        label: 'Sair',
        click: () => {
          quitting = true;
          app.quit();
        },
      },
    ]);
  tray.setContextMenu(menu());
  tray.on('click', showMain);
  tray.refresh = () => tray.setContextMenu(menu());
}

function send(channel, payload) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
  // A barra de download rápido também acompanha a fila.
  if (quickWin && !quickWin.isDestroyed() && /^queue:/.test(channel)) quickWin.webContents.send(channel, payload);
}

// ---------------------------------------------------------- análise de link
// Guarda as análises por 10 minutos e reaproveita a que já estiver em andamento: ao copiar um
// link e voltar para o app, a análise começa antes mesmo de você colar.
const infoCache = new Map();
function getInfo(url, { background = false } = {}) {
  const hit = infoCache.get(url);
  if (hit && Date.now() - hit.at < 10 * 60 * 1000) return hit.promise;
  const promise = ytdlp.info(url, { cookiesFrom: settings.data.cookiesFrom, background });
  infoCache.set(url, { at: Date.now(), promise });
  promise.catch(() => infoCache.delete(url));
  if (infoCache.size > 30) infoCache.delete(infoCache.keys().next().value);
  return promise;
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
    // A leitura antecipada espera a janela terminar de aparecer e roda em prioridade baixa
    // (antes ela disputava a CPU bem no momento do foco e a janela dava uma travadinha).
    if (ytdlp.isInstalled()) setTimeout(() => getInfo(text, { background: true }).catch(() => {}), 900);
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
    meta(m) {
      if (m.title && (job.fast || !job.title || job.title === job.url)) job.title = m.title;
      if (m.thumb && !job.thumbnail) job.thumbnail = m.thumb;
      if (m.site && !job.site) job.site = m.site;
      if (m.uploader && !job.uploader) job.uploader = m.uploader;
      emitQueue();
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
  if ((win && win.isFocused()) || (quickWin && quickWin.isVisible())) return;
  const n = new Notification({
    title: 'Download concluído',
    body: job.title,
    icon: ICON,
    silent: false,
  });
  n.on('click', showMain);
  n.show();
}

function setBadge() {
  const active = queue.filter((j) => ['queued', 'downloading', 'processing'].includes(j.status)).length;
  if (process.platform === 'darwin' || process.platform === 'linux') app.setBadgeCount(active);
}

function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

function addJob(opts) {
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

  ipcMain.handle('media:info', async (_e, url) => getInfo(url));
  ipcMain.handle('media:search', async (_e, query) => ytdlp.search(String(query).slice(0, 200)));

  ipcMain.handle('queue:add', (_e, opts) => addJob(opts));

  // Download rápido: sem analisar antes, sem capa/metadados, direto na pasta padrão.
  ipcMain.handle('queue:quick', async (_e, { url, mode }) => {
    if (!ytdlp.isInstalled()) await ytdlp.install();
    const audio = (mode || settings.data.defaultMode) === 'audio';
    return addJob({
      url,
      title: url,
      thumbnail: null,
      site: hostOf(url),
      isPlaylist: false,
      mode: audio ? 'audio' : 'video',
      quality: audio ? null : settings.data.videoQuality,
      format: audio ? settings.data.audioFormat : settings.data.videoFormat,
      fast: true,
    });
  });

  ipcMain.handle('quick:hide', () => quickWin && quickWin.hide());
  ipcMain.handle('quick:resize', (_e, height) => {
    if (!quickWin) return;
    const [w] = quickWin.getSize();
    quickWin.setSize(w, Math.max(80, Math.min(600, Math.round(height))));
  });
  ipcMain.handle('quick:open-app', () => {
    if (quickWin) quickWin.hide();
    showMain();
  });
  ipcMain.handle('shortcut:label', () => keyLabel(settings.data.quickKey));
  // Atalho escolhido pela pessoa: só fica salvo se o sistema aceitar (outro programa pode já usar).
  ipcMain.handle('shortcut:set', (_e, accel) => {
    const prev = settings.data.quickKey;
    settings.data.quickKey = accel || '';
    if (registerShortcut()) {
      settings.save();
      tray?.refresh?.();
      return { ok: true, label: keyLabel(settings.data.quickKey) };
    }
    settings.data.quickKey = prev;
    registerShortcut();
    return { ok: false, label: keyLabel(accel) };
  });
  // Enquanto a pessoa grava um atalho novo, o atual não pode disparar a barra.
  ipcMain.handle('shortcut:pause', (_e, paused) => (paused ? globalShortcut.unregisterAll() : registerShortcut()));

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
    if ('quickKey' in patch) {
      if (!registerShortcut()) {
        send('shortcut:error', keyLabel(settings.data.quickKey));
      }
      tray?.refresh?.();
    }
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
app.on('second-instance', showMain);

app.whenReady().then(() => {
  registerIpc();
  createWindow();
  createTray();
  registerShortcut();
  // A barra rápida fica carregada (escondida) para abrir na hora.
  if (settings.data.quickKey) setTimeout(() => !quickWin && createQuick(), 1500);
  setupUpdater();
  if (settings.data.autoUpdate) setTimeout(() => checkForUpdates(false), 4000);
});

app.on('before-quit', () => {
  quitting = true;
  for (const c of running.values()) c.cancel();
});

app.on('will-quit', () => globalShortcut.unregisterAll());

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' && !settings.data.runInBackground) app.quit();
});

app.on('activate', showMain);
