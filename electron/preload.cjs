const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronApp', {
  platform: process.platform,
  isDesktop: true,
  getDiagnostics: () => ipcRenderer.invoke('app:diagnostics'),
  openDataFolder: () => ipcRenderer.invoke('app:open-data-folder'),
});

contextBridge.exposeInMainWorld('electronUpdater', {
  checkForUpdates: () => ipcRenderer.invoke('updater:check'),
  downloadUpdate: () => ipcRenderer.invoke('updater:download'),
  quitAndInstall: () => ipcRenderer.invoke('updater:install'),
  getAppVersion: () => ipcRenderer.invoke('app:version'),
  onStatus: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('updater:status', listener);
    return () => ipcRenderer.removeListener('updater:status', listener);
  },
});

contextBridge.exposeInMainWorld('electronNfse', {
  request: (params) => ipcRenderer.invoke('nfse:request', params),
  selectPfx: () => ipcRenderer.invoke('nfse:select-pfx'),
  testLocal: (params) => ipcRenderer.invoke('nfse:test-local', params),
  emitLocal: (params) => ipcRenderer.invoke('nfse:emit-local', params),
  cancelLocal: (params) => ipcRenderer.invoke('nfse:cancel-local', params),
});
