// Gives the page a narrow updater API; no Node access leaks into the page (contextIsolation stays on).
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('adventureDesktop', {
  getVersion: () => ipcRenderer.invoke('upd:version'),
  check: () => ipcRenderer.invoke('upd:check'),
  download: () => ipcRenderer.invoke('upd:download'),
  install: () => ipcRenderer.invoke('upd:install'),
  onProgress: cb => { ipcRenderer.on('upd:progress', (_e, p) => cb(p)); },
});
