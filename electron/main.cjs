'use strict';

const { app, BrowserWindow, Menu, Tray, dialog, ipcMain, nativeImage, shell } = require('electron');
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const {
  buildBackendLaunchSpec,
  findAvailablePort,
  inspectWorkspace,
  loadElectronConfig,
  loadWindowState,
  resolveLaunchTarget,
  saveElectronConfig,
  saveWindowState,
} = require('./runtime.cjs');

const RESTART_EXIT_CODE = 75;
const APP_USER_MODEL_ID = 'com.shotframe.studio';

if (process.platform === 'win32') {
  app.setAppUserModelId(APP_USER_MODEL_ID);
}

const singleLock = app.requestSingleInstanceLock();
if (!singleLock) {
  app.quit();
}

let mainWindow = null;
let tray = null;
let backendProc = null;
let activeTarget = null;
let activePort = 0;
let isQuitting = false;
let restartInProgress = false;
let logStream = null;

function openLogStream(target) {
  try {
    const cacheDir = target?.cacheDir || path.join(app.getPath('userData'), '.cache');
    fs.mkdirSync(cacheDir, { recursive: true });
    logStream = fs.createWriteStream(path.join(cacheDir, 'shotframe-electron.log'), { flags: 'a' });
  } catch {
    logStream = null;
  }
}

function logLine(msg) {
  const line = `[${new Date().toISOString()}] ${msg}\n`;
  try {
    logStream?.write(line);
  } catch {
    // Ignore log write failures.
  }
}

function resolveIconPath() {
  const candidates = [
    activeTarget?.rootDir ? path.join(activeTarget.rootDir, 'assets', 'shotframe.ico') : '',
    path.join(__dirname, '..', 'assets', 'shotframe.ico'),
    path.join(__dirname, '..', 'web', 'public', 'icons', 'app-512.png'),
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return undefined;
}

function focusMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  if (!mainWindow.isVisible()) mainWindow.show();
  mainWindow.focus();
}

function isAllowedAppUrl(rawUrl, port) {
  if (!rawUrl || !port) return false;
  try {
    const parsed = new URL(rawUrl);
    return (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      ['127.0.0.1', 'localhost', '[::1]'].includes(parsed.hostname) &&
      String(parsed.port || '') === String(port)
    );
  } catch {
    return false;
  }
}

async function waitForHealth(port, proc, timeoutMs = 45000) {
  const start = Date.now();
  const healthUrl = `http://127.0.0.1:${port}/api/health`;
  while (Date.now() - start < timeoutMs) {
    if (isQuitting) return false;
    if (proc && proc.exitCode !== null) {
      throw new Error(`ShotFrame engine exited unexpectedly with code ${proc.exitCode}`);
    }
    try {
      const res = await fetch(healthUrl, { signal: AbortSignal.timeout(1500) });
      if (res.ok) return true;
    } catch {
      // Server still starting.
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting for ShotFrame engine on http://127.0.0.1:${port}`);
}

async function stopBackend() {
  const proc = backendProc;
  backendProc = null;
  if (!proc || proc.exitCode !== null) return;

  await new Promise((resolve) => {
    let finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      resolve();
    };
    proc.once('exit', done);
    try {
      proc.kill('SIGTERM');
    } catch {
      done();
      return;
    }
    setTimeout(() => {
      if (finished) return;
      if (process.platform === 'win32' && proc.pid) {
        try {
          spawnSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { windowsHide: true });
        } catch {
          // Ignore kill errors.
        }
      } else {
        try {
          proc.kill('SIGKILL');
        } catch {
          // Ignore kill errors.
        }
      }
      setTimeout(done, 400);
    }, 3500);
  });
}

async function startBackend(target) {
  activeTarget = target;
  if (!logStream) openLogStream(target);

  const preferred = Number(process.env.SHOTFRAME_PORT || 5173);
  if (!activePort) {
    activePort = await findAvailablePort(preferred, '127.0.0.1');
  }

  fs.mkdirSync(target.workDir, { recursive: true });
  fs.mkdirSync(target.cacheDir, { recursive: true });

  const spec = buildBackendLaunchSpec({
    target,
    port: activePort,
    baseEnv: process.env,
    electronExecPath: process.execPath,
  });

  logLine(
    `Launching backend mode=${target.mode} root=${target.rootDir} port=${activePort} cmd=${spec.command} embeddedNode=${spec.usingEmbeddedNode}`
  );

  const proc = spawn(spec.command, spec.args, {
    cwd: spec.cwd,
    env: spec.env,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  backendProc = proc;

  proc.stdout?.on('data', (chunk) => {
    try {
      logStream?.write(chunk);
    } catch {}
  });
  proc.stderr?.on('data', (chunk) => {
    try {
      logStream?.write(chunk);
    } catch {}
  });

  proc.on('exit', async (code, signal) => {
    logLine(`Backend exited code=${code} signal=${signal || ''}`);
    if (backendProc === proc) backendProc = null;
    if (isQuitting) return;

    if (code === RESTART_EXIT_CODE && !restartInProgress) {
      restartInProgress = true;
      try {
        await startBackend(activeTarget);
        if (mainWindow && !mainWindow.isDestroyed()) {
          await mainWindow.loadURL(`http://127.0.0.1:${activePort}/`);
          mainWindow.webContents.reloadIgnoringCache();
        }
      } catch (error) {
        logLine(`Restart error: ${error.stack || error.message}`);
        dialog.showErrorBox('ShotFrame Restart Failed', error.message || String(error));
      } finally {
        restartInProgress = false;
      }
    }
  });

  await waitForHealth(activePort, proc);
  return activePort;
}

async function switchWorkspaceTarget(newTarget) {
  if (restartInProgress) return false;
  restartInProgress = true;
  try {
    if (mainWindow && !mainWindow.isDestroyed()) {
      await mainWindow.loadFile(path.join(__dirname, 'splash.html')).catch(() => {});
    }
    await stopBackend();
    activePort = 0;
    const port = await startBackend(newTarget);
    if (mainWindow && !mainWindow.isDestroyed()) {
      await mainWindow.loadURL(`http://127.0.0.1:${port}/`);
    }
    buildMenu();
    return true;
  } finally {
    restartInProgress = false;
  }
}

async function promptWorkspaceSelection() {
  const result = await dialog.showOpenDialog(mainWindow || undefined, {
    title: 'Select ShotFrame Git Workspace Folder',
    properties: ['openDirectory'],
  });
  if (result.canceled || !result.filePaths?.[0]) return { ok: false, canceled: true };
  const picked = path.resolve(result.filePaths[0]);
  const info = inspectWorkspace(picked);
  if (!info.runnable) {
    const detail = info.hasServer
      ? 'This folder contains ShotFrame source files, but dependencies are not installed yet. Run "npm install && npm run setup && npm run build" in it first, or choose your ready ShotFrame workspace.'
      : 'Selected folder does not contain a runnable ShotFrame installation (server/index.mjs and node_modules).';
    await dialog.showMessageBox(mainWindow || undefined, {
      type: 'warning',
      title: 'Workspace Not Ready',
      message: picked,
      detail,
    });
    return { ok: false, error: detail, info };
  }
  saveElectronConfig(app.getPath('userData'), { workspaceRoot: picked });
  const nextTarget = resolveLaunchTarget({
    appRoot: app.getAppPath(),
    execPath: process.execPath,
    userDataDir: app.getPath('userData'),
    env: { ...process.env, SHOTFRAME_ROOT: picked },
    argv: [],
    isPackaged: app.isPackaged,
    documentsDir: app.getPath('documents'),
  });
  await switchWorkspaceTarget(nextTarget);
  return { ok: true, workspaceRoot: nextTarget.rootDir, mode: nextTarget.mode };
}

function buildMenu() {
  const isWorkspace = activeTarget?.mode === 'workspace';
  const template = [
    {
      label: 'File',
      submenu: [
        {
          label: 'Link Git Workspace Folder…',
          click: () => {
            promptWorkspaceSelection().catch((e) => dialog.showErrorBox('Workspace Error', e.message));
          },
        },
        ...(isWorkspace
          ? [
              {
                label: 'Open Workspace Folder',
                click: () => {
                  if (activeTarget?.rootDir) shell.openPath(activeTarget.rootDir);
                },
              },
            ]
          : []),
        ...(app.isPackaged && isWorkspace
          ? [
              {
                label: 'Use Bundled Standalone Mode',
                click: async () => {
                  saveElectronConfig(app.getPath('userData'), { workspaceRoot: '' });
                  const bundled = resolveLaunchTarget({
                    appRoot: app.getAppPath(),
                    execPath: process.execPath,
                    userDataDir: app.getPath('userData'),
                    env: { ...process.env, SHOTFRAME_ROOT: '' },
                    argv: [],
                    isPackaged: true,
                    documentsDir: '',
                  });
                  if (bundled.mode === 'bundled') {
                    await switchWorkspaceTarget(bundled);
                  }
                },
              },
            ]
          : []),
        { type: 'separator' },
        {
          label: 'Restart Engine',
          click: async () => {
            if (activeTarget) await switchWorkspaceTarget(activeTarget);
          },
        },
        { type: 'separator' },
        { role: 'quit', label: 'Quit ShotFrame' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    {
      label: 'Help',
      submenu: [
        {
          label: 'Check for Updates in ShotFrame',
          click: () => {
            focusMainWindow();
            mainWindow?.webContents.executeJavaScript("window.dispatchEvent(new CustomEvent('shotframe:open-updates'))").catch(() => {});
          },
        },
        {
          label: 'ShotFrame Version & Mode',
          click: () => {
            dialog.showMessageBox(mainWindow || undefined, {
              type: 'info',
              title: 'About ShotFrame',
              message: `ShotFrame Desktop v${app.getVersion()}`,
              detail: `Mode: ${activeTarget?.mode === 'workspace' ? 'Live Git Workspace' : 'Standalone Bundle'}\nRoot: ${activeTarget?.rootDir || ''}\nEngine: http://127.0.0.1:${activePort}`,
            });
          },
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function setupTray() {
  if (tray || process.env.SHOTFRAME_HEADLESS === '1') return;
  const iconPath = resolveIconPath();
  if (!iconPath) return;
  try {
    const img = nativeImage.createFromPath(iconPath);
    if (img.isEmpty()) return;
    tray = new Tray(img);
    tray.setToolTip('ShotFrame');
    tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: 'Show ShotFrame', click: focusMainWindow },
        {
          label: 'Open Workspace Folder',
          click: () => {
            if (activeTarget?.rootDir) shell.openPath(activeTarget.rootDir);
          },
        },
        { type: 'separator' },
        {
          label: 'Quit ShotFrame',
          click: () => {
            isQuitting = true;
            app.quit();
          },
        },
      ])
    );
    tray.on('click', focusMainWindow);
  } catch {
    tray = null;
  }
}

function createWindow() {
  const userDataDir = app.getPath('userData');
  const savedBounds = loadWindowState(userDataDir);
  const headless = process.env.SHOTFRAME_HEADLESS === '1';

  mainWindow = new BrowserWindow({
    width: Math.max(980, Number(savedBounds.width) || 1440),
    height: Math.max(680, Number(savedBounds.height) || 920),
    x: Number.isFinite(savedBounds.x) ? savedBounds.x : undefined,
    y: Number.isFinite(savedBounds.y) ? savedBounds.y : undefined,
    minWidth: 980,
    minHeight: 680,
    title: 'ShotFrame',
    icon: resolveIconPath(),
    backgroundColor: '#0e0e11',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webgl: true,
      backgroundThrottling: false,
    },
  });

  if (savedBounds.maximized && !headless) {
    mainWindow.maximize();
  }

  mainWindow.once('ready-to-show', () => {
    if (!headless && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
    }
  });

  const persistBounds = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const maximized = mainWindow.isMaximized();
    const bounds = maximized ? mainWindow.getNormalBounds() : mainWindow.getBounds();
    saveWindowState(userDataDir, {
      width: bounds.width,
      height: bounds.height,
      x: bounds.x,
      y: bounds.y,
      maximized,
    });
  };
  mainWindow.on('resized', persistBounds);
  mainWindow.on('moved', persistBounds);

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedAppUrl(url, activePort)) {
      return { action: 'allow' };
    }
    if (/^https?:\/\//i.test(url)) {
      shell.openExternal(url).catch(() => {});
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url.startsWith('file://') || isAllowedAppUrl(url, activePort)) return;
    if (/^https?:\/\//i.test(url)) {
      event.preventDefault();
      shell.openExternal(url).catch(() => {});
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.loadFile(path.join(__dirname, 'splash.html')).catch(() => {});
  return mainWindow;
}

ipcMain.handle('shotframe:get-info', () => ({
  isElectron: true,
  isPackaged: app.isPackaged,
  appVersion: app.getVersion(),
  executablePath: process.execPath,
  mode: activeTarget?.mode || 'workspace',
  workspaceRoot: activeTarget?.rootDir || '',
  workDir: activeTarget?.workDir || '',
  hasGit: Boolean(activeTarget?.hasGit),
  port: activePort,
  savedWorkspace: loadElectronConfig(app.getPath('userData')).workspaceRoot || '',
}));

ipcMain.handle('shotframe:select-workspace', () => promptWorkspaceSelection());

ipcMain.handle('shotframe:reset-bundled', async () => {
  if (!app.isPackaged) return { ok: false, error: 'Already running directly from development repo.' };
  saveElectronConfig(app.getPath('userData'), { workspaceRoot: '' });
  const bundled = resolveLaunchTarget({
    appRoot: app.getAppPath(),
    execPath: process.execPath,
    userDataDir: app.getPath('userData'),
    env: { ...process.env, SHOTFRAME_ROOT: '' },
    argv: [],
    isPackaged: true,
    documentsDir: '',
  });
  await switchWorkspaceTarget(bundled);
  return { ok: true, mode: activeTarget?.mode, workspaceRoot: activeTarget?.rootDir };
});

ipcMain.handle('shotframe:open-workspace-folder', () => {
  if (activeTarget?.rootDir) return shell.openPath(activeTarget.rootDir);
  return '';
});

ipcMain.handle('shotframe:reveal-path', (_evt, targetPath) => {
  if (targetPath && typeof targetPath === 'string') {
    shell.showItemInFolder(path.resolve(targetPath));
    return true;
  }
  return false;
});

ipcMain.handle('shotframe:open-external', (_evt, url) => {
  if (typeof url === 'string' && /^https?:\/\//i.test(url)) {
    return shell.openExternal(url);
  }
  return false;
});

ipcMain.handle('shotframe:restart-backend', async () => {
  if (!activeTarget) return false;
  return switchWorkspaceTarget(activeTarget);
});

app.on('second-instance', () => {
  focusMainWindow();
});

app.whenReady().then(async () => {
  try {
    const target = resolveLaunchTarget({
      appRoot: app.getAppPath(),
      execPath: process.execPath,
      userDataDir: app.getPath('userData'),
      env: process.env,
      argv: process.argv,
      isPackaged: app.isPackaged,
      documentsDir: app.getPath('documents'),
    });
    activeTarget = target;
    createWindow();
    buildMenu();
    setupTray();

    const port = await startBackend(target);
    if (mainWindow && !mainWindow.isDestroyed()) {
      await mainWindow.loadURL(`http://127.0.0.1:${port}/`);
    }

    if (process.env.SHOTFRAME_ELECTRON_SMOKE === '1') {
      await new Promise((r) => setTimeout(r, 800));
      isQuitting = true;
      await stopBackend();
      app.quit();
    }
  } catch (error) {
    logLine(`Startup failure: ${error.stack || error.message}`);
    dialog.showErrorBox('ShotFrame Startup Error', error.message || String(error));
    isQuitting = true;
    await stopBackend();
    app.exit(1);
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    isQuitting = true;
    app.quit();
  }
});

app.on('before-quit', async (event) => {
  if (!backendProc || backendProc.exitCode !== null) return;
  event.preventDefault();
  isQuitting = true;
  await stopBackend();
  app.quit();
});
