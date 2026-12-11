const { app, BrowserWindow, ipcMain, Menu } = require('electron');
const fs = require('fs');
const http = require('http');
const https = require('https');
const path = require('path');

let mainWindow = null;
let lastError = '';

function getConfigPath() {
  return path.join(app.getPath('userData'), 'server-config.json');
}

function normalizeUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    return '';
  }
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
  return withProtocol.replace(/\/+$/, '');
}

function readServerUrl() {
  try {
    const configPath = getConfigPath();
    if (!fs.existsSync(configPath)) {
      return '';
    }
    const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    if (!parsed || typeof parsed !== 'object') {
      return '';
    }
    const candidate =
      typeof parsed.serverUrl === 'string' && parsed.serverUrl.trim()
        ? parsed.serverUrl
        : typeof parsed.url === 'string' && parsed.url.trim()
          ? parsed.url
          : '';
    return normalizeUrl(candidate);
  } catch (err) {
    console.warn('No se pudo leer server-config.json:', err.message);
    return '';
  }
}

function writeServerUrl(normalizedUrl) {
  const configPath = getConfigPath();
  fs.mkdirSync(path.dirname(configPath), { recursive: true });
  fs.writeFileSync(
    configPath,
    JSON.stringify(
      {
        serverUrl: normalizedUrl,
        updatedAt: new Date().toISOString(),
      },
      null,
      2
    ),
    'utf8'
  );
}

function checkServerReachable(url, timeoutMs = 3000) {
  return new Promise((resolve) => {
    let parsedUrl;
    try {
      parsedUrl = new URL(url);
      if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
        resolve(false);
        return;
      }
    } catch {
      resolve(false);
      return;
    }

    const client = parsedUrl.protocol === 'https:' ? https : http;
    let settled = false;

    const finish = (reachable) => {
      if (!settled) {
        settled = true;
        resolve(reachable);
      }
    };

    const req = client.request(
      {
        protocol: parsedUrl.protocol,
        hostname: parsedUrl.hostname,
        port: parsedUrl.port || (parsedUrl.protocol === 'https:' ? 443 : 80),
        path: '/',
        method: 'GET',
        timeout: timeoutMs,
      },
      (res) => {
        const statusCode = res.statusCode || 500;
        res.resume();
        finish(statusCode < 500);
      }
    );

    req.on('timeout', () => {
      req.destroy();
      finish(false);
    });

    req.on('error', () => {
      finish(false);
    });

    req.end();
  });
}

function openConfigScreen(errorMessage = '') {
  lastError = errorMessage || '';
  if (!mainWindow || mainWindow.isDestroyed()) {
    return;
  }
  mainWindow.loadFile(path.join(__dirname, 'config.html'));
}

async function connectOrConfigure() {
  const savedUrl = readServerUrl();
  if (!savedUrl) {
    openConfigScreen('Ingresa la IP o URL de tu servidor AWS EC2 para conectarte a RoomieSmart.');
    return;
  }

  const reachable = await checkServerReachable(savedUrl, 3000);
  if (!mainWindow || mainWindow.isDestroyed()) {
    return;
  }

  if (reachable) {
    lastError = '';
    mainWindow.loadURL(savedUrl).catch((err) => {
      openConfigScreen(`No se pudo cargar ${savedUrl}: ${err.message}`);
    });
  } else {
    openConfigScreen(
      `No se pudo conectar a ${savedUrl}. Si AWS Academy cambió la IP pública de tu EC2, ingresa la nueva dirección abajo.`
    );
  }
}

function buildApplicationMenu() {
  const template = [
    {
      label: 'Servidor',
      submenu: [
        {
          label: 'Cambiar IP del servidor',
          accelerator: 'CmdOrCtrl+Shift+U',
          click: () => openConfigScreen(''),
        },
        { type: 'separator' },
        {
          label: 'Recargar',
          role: 'reload',
        },
        {
          label: 'Herramientas de desarrollador',
          role: 'toggleDevTools',
        },
        { type: 'separator' },
        {
          label: 'Salir',
          role: 'quit',
        },
      ],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 640,
    title: 'RoomieSmart',
    autoHideMenuBar: true,
    backgroundColor: '#0f172a',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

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
        `Error al cargar ${validatedURL || readServerUrl()}: ${errorDescription} (código ${errorCode}).`
      );
    }
  );

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  connectOrConfigure();
}

ipcMain.handle('get-server-config', () => ({
  serverUrl: readServerUrl(),
  lastError,
}));

ipcMain.handle('save-server-url', async (_event, rawUrl) => {
  const normalized = normalizeUrl(rawUrl);
  if (!normalized) {
    return {
      ok: false,
      error: 'Ingresa una IP o URL válida (por ejemplo: 54.x.x.x o http://54.x.x.x).',
    };
  }

  try {
    const parsed = new URL(normalized);
    if (!parsed.hostname) {
      throw new Error('Hostname vacío');
    }
  } catch {
    return {
      ok: false,
      error: 'El formato de la IP o URL no es válido.',
    };
  }

  const reachable = await checkServerReachable(normalized, 3000);
  if (!reachable) {
    return {
      ok: false,
      error: `No se pudo conectar con ${normalized} (timeout 3s). Verifica la IP y que el servidor EC2 esté activo.`,
    };
  }

  writeServerUrl(normalized);
  lastError = '';

  setImmediate(() => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.loadURL(normalized).catch((err) => {
        openConfigScreen(`No se pudo cargar ${normalized}: ${err.message}`);
      });
    }
  });

  return { ok: true, serverUrl: normalized };
});

app.whenReady().then(() => {
  buildApplicationMenu();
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
