const { contextBridge, ipcRenderer } = require('electron');

const on = (channel) => (cb) => {
  const listener = (_e, payload) => cb(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
};

contextBridge.exposeInMainWorld('fenec', {
  init: () => ipcRenderer.invoke('app:init'),
  ensureYtdlp: () => ipcRenderer.invoke('ytdlp:ensure'),
  updateYtdlp: () => ipcRenderer.invoke('ytdlp:update'),
  info: (url) => ipcRenderer.invoke('media:info', url),
  search: (query) => ipcRenderer.invoke('media:search', query),
  add: (job) => ipcRenderer.invoke('queue:add', job),
  quick: (url, mode) => ipcRenderer.invoke('queue:quick', { url, mode }),
  quickHide: () => ipcRenderer.invoke('quick:hide'),
  quickResize: (h) => ipcRenderer.invoke('quick:resize', h),
  quickOpenApp: () => ipcRenderer.invoke('quick:open-app'),
  shortcutLabel: () => ipcRenderer.invoke('shortcut:label'),
  setShortcut: (accel) => ipcRenderer.invoke('shortcut:set', accel),
  pauseShortcut: (paused) => ipcRenderer.invoke('shortcut:pause', paused),
  pause: (id) => ipcRenderer.invoke('queue:pause', id),
  resume: (id) => ipcRenderer.invoke('queue:resume', id),
  remove: (id) => ipcRenderer.invoke('queue:remove', id),
  clearFinished: () => ipcRenderer.invoke('queue:clear-finished'),
  removeHistory: (id) => ipcRenderer.invoke('history:remove', id),
  clearHistory: () => ipcRenderer.invoke('history:clear'),
  setSettings: (patch) => ipcRenderer.invoke('settings:set', patch),
  pickFolder: () => ipcRenderer.invoke('dialog:folder'),
  open: (p) => ipcRenderer.invoke('shell:open', p),
  reveal: (p) => ipcRenderer.invoke('shell:reveal', p),
  external: (url) => ipcRenderer.invoke('shell:external', url),
  exists: (p) => ipcRenderer.invoke('file:exists', p),
  readClipboard: () => ipcRenderer.invoke('clipboard:read'),
  checkUpdate: () => ipcRenderer.invoke('update:check'),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  onQueue: on('queue:update'),
  onProgress: on('queue:progress'),
  onHistory: on('history:update'),
  onClipboard: on('clipboard:url'),
  onInstallProgress: on('ytdlp:install-progress'),
  onUpdateStatus: on('update:status'),
  onTheme: on('theme:changed'),
  onQuickShow: on('quick:show'),
  onShortcutError: on('shortcut:error'),
});
