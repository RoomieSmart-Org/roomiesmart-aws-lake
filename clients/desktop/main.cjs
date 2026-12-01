const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');

const DEFAULT_SERVER_URL = 'http://34.228.53.137';

let mainWindow = null;

function getConfigPath() {
  return path.join(app.getPath('userData'), 'server-config.json');
}

function normalizeUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    return DEFAULT_SERVER_URL;
  }
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
  return withProtocol.replace(/\/+$/, '');
}

function readServerUrl() {
  try {
    const configPath = getConfigPath();
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      if (parsed && typeof parsed.serverUrl === 'string' && parsed.serverUrl.trim()) {
        return normalizeUrl(parsed.serverUrl);
      }
    }
  } catch (err) {
    console.warn('No se pudo leer server-config.json, usando URL por defecto:', err.message);
  }
  return DEFAULT_SERVER_URL;
}

function saveServerUrl(rawUrl) {
  const normalized = normalizeUrl(rawUrl);
  const configPath = getConfigPath();
  fs.mkdirSync(path.dirname(configPath), { recursive: true });
  fs.writeFileSync(
    configPath,
    JSON.stringify({ serverUrl: normalized, updatedAt: new Date().toISOString() }, null, 2),
    'utf8'
  );
  return normalized;
}

function openConfigScreen(errorMessage = '') {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const query = errorMessage ? { error: errorMessage } : {};
  mainWindow.loadFile(path.join(__dirname, 'config.html'), { query });
}

function loadServerUrl(url) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.loadURL(url).catch((err) => {
    openConfigScreen(`No se pudo conectar con ${url}: ${err.message}`);
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 640,
    title: 'RoomieSmart',
    autoHideMenuBar: true,
    backgroundColor: '#020617',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.setMenuBarVisibility(false);

  // Atajo Ctrl+Shift+U para abrir pantalla de configuracion de IP/URL
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (
      input.type === 'keyDown' &&
      input.control &&
      input.shift &&
      !input.alt &&
      input.key.toLowerCase() === 'u'
    ) {
      event.preventDefault();
      openConfigScreen();
    }
  });

  // Si falla la carga del servidor remoto, mostrar pantalla de configuracion local
  mainWindow.webContents.on(
    'did-fail-load',
    (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
      if (!isMainFrame || errorCode === -3) {
        return;
      }
      if (validatedURL && validatedURL.startsWith('file://')) {
        return;
      }
      openConfigScreen(
        `No se pudo cargar ${validatedURL || readServerUrl()} (${errorDescription}, codigo ${errorCode}).`
      );
    }
  );

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  const initialUrl = readServerUrl();
  loadServerUrl(initialUrl);
}

ipcMain.handle('get-server-config', () => ({
  serverUrl: readServerUrl(),
  defaultUrl: DEFAULT_SERVER_URL,
  configPath: getConfigPath(),
}));

ipcMain.handle('save-server-url', (_event, rawUrl) => {
  const saved = saveServerUrl(rawUrl);
  loadServerUrl(saved);
  return { serverUrl: saved };
});

ipcMain.handle('retry-connection', () => {
  const currentUrl = readServerUrl();
  loadServerUrl(currentUrl);
  return { serverUrl: currentUrl };
});

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
