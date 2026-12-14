const { app, BrowserWindow, dialog, ipcMain, shell } = require('electron');
const path = require('node:path');
const { autoUpdater } = require('electron-updater');
const {
  testLocalCertificate,
  emitLocalNfse,
  cancelLocalNfse,
} = require('./nfseLocal.cjs');

const gotTheLock = app.requestSingleInstanceLock();
let mainWindow = null;
let manualUpdateCheck = false;

function sendUpdateStatus(payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('updater:status', payload);
  }
}

function setupAutoUpdater() {
  if (app.isPackaged) {
    autoUpdater.setFeedURL({
      provider: 'github',
      owner: 'guepitna56-rgb',
      repo: 'pontobase-pdv',
    });
  }
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('checking-for-update', () => {
    if (manualUpdateCheck) {
      sendUpdateStatus({ status: 'checking' });
    }
  });

  autoUpdater.on('update-available', (info) => {
    manualUpdateCheck = false;
    sendUpdateStatus({ status: 'available', version: info.version });
  });

  autoUpdater.on('update-not-available', (info) => {
    if (manualUpdateCheck) {
      sendUpdateStatus({ status: 'not-available', version: info?.version });
      manualUpdateCheck = false;
    }
  });

  autoUpdater.on('download-progress', (progress) => {
    sendUpdateStatus({
      status: 'downloading',
      percent: Math.round(progress.percent || 0),
    });
  });

  autoUpdater.on('update-downloaded', (info) => {
    manualUpdateCheck = false;
    sendUpdateStatus({ status: 'downloaded', version: info.version });
  });

  autoUpdater.on('error', (err) => {
    if (manualUpdateCheck) {
      sendUpdateStatus({
        status: 'error',
        message: err?.message || 'Erro ao verificar atualizações.',
      });
      manualUpdateCheck = false;
    }
  });

  ipcMain.handle('app:version', () => app.getVersion());

  ipcMain.handle('app:diagnostics', () => {
    const userDataPath = app.getPath('userData');
    return {
      isDesktop: true,
      isPackaged: app.isPackaged,
      platform: process.platform,
      appVersion: app.getVersion(),
      userDataPath,
      dbStoragePath: path.join(userDataPath, 'IndexedDB'),
      updateProvider: 'github',
      updateOwner: 'guepitna56-rgb',
      updateRepo: 'pontobase-pdv',
      updateUrl: 'https://github.com/guepitna56-rgb/pontobase-pdv/releases',
    };
  });

  ipcMain.handle('app:open-data-folder', async () => {
    const userDataPath = app.getPath('userData');
    const errorMsg = await shell.openPath(userDataPath);
    return { ok: !errorMsg, path: userDataPath, error: errorMsg || undefined };
  });

  ipcMain.handle('nfse:select-pfx', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Selecionar Certificado Digital A1 (.pfx)',
      filters: [{ name: 'Certificado A1', extensions: ['pfx', 'p12'] }],
      properties: ['openFile'],
    });
    if (result.canceled || !result.filePaths.length) {
      return { canceled: true, path: '' };
    }
    return { canceled: false, path: result.filePaths[0] };
  });

  ipcMain.handle('nfse:test-local', async (_event, params) => {
    try {
      return await testLocalCertificate(params);
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Erro ao ler certificado .pfx.',
      };
    }
  });

  ipcMain.handle('nfse:emit-local', async (_event, params) => {
    return emitLocalNfse(params);
  });

  ipcMain.handle('nfse:cancel-local', async (_event, params) => {
    return cancelLocalNfse(params);
  });

  ipcMain.handle('nfse:request', async (_event, params) => {
    try {
      const baseUrl = String(params?.apiUrl || '').trim().replace(/\/+$/, '');
      if (!baseUrl.startsWith('http://') && !baseUrl.startsWith('https://')) {
        return { ok: false, status: 0, data: null, error: 'URL do emissor NFS-e inválida.' };
      }
      const reqPath = String(params?.path || '/v1/notas');
      const headers = { 'Content-Type': 'application/json' };
      if (params?.authToken) {
        headers.Authorization = `Bearer ${String(params.authToken).trim()}`;
      }
      const response = await fetch(`${baseUrl}${reqPath}`, {
        method: params?.method === 'POST' ? 'POST' : 'GET',
        headers,
        body: params?.method === 'POST' && params?.body !== undefined
          ? JSON.stringify(params.body)
          : undefined,
      });
      const text = await response.text();
      let data = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        data = text;
      }
      return { ok: response.ok, status: response.status, data };
    } catch (err) {
      return {
        ok: false,
        status: 0,
        data: null,
        error: err instanceof Error ? err.message : 'Falha de rede ao conectar no emissor NFS-e.',
      };
    }
  });

  ipcMain.handle('updater:check', async () => {
    if (!app.isPackaged) {
      sendUpdateStatus({
        status: 'not-available',
        version: app.getVersion(),
        message: 'Verificação automática disponível na versão instalada.',
      });
      return;
    }
    manualUpdateCheck = true;
    try {
      await autoUpdater.checkForUpdates();
    } catch (err) {
      manualUpdateCheck = false;
      sendUpdateStatus({
        status: 'error',
        message: err?.message || 'Não foi possível verificar atualizações.',
      });
    }
  });

  ipcMain.handle('updater:download', async () => {
    if (!app.isPackaged) return;
    try {
      await autoUpdater.downloadUpdate();
    } catch (err) {
      sendUpdateStatus({
        status: 'error',
        message: err?.message || 'Falha ao baixar atualização.',
      });
    }
  });

  ipcMain.handle('updater:install', () => {
    if (!app.isPackaged) return;
    autoUpdater.quitAndInstall(false, true);
  });
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 1024,
    minHeight: 680,
    title: 'PontoBase PDV',
    icon: path.join(__dirname, '..', 'public', 'pwa-512x512.png'),
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    setupAutoUpdater();
    createMainWindow();

    if (app.isPackaged) {
      setTimeout(() => {
        autoUpdater.checkForUpdates().catch(() => {});
      }, 4000);
    }

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
