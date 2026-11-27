'use strict';

const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const CONFIG_FILENAME = 'electron-config.json';
const WINDOW_STATE_FILENAME = 'window-state.json';

function readJsonSafe(filePath, fallback = {}) {
  try {
    if (!fs.existsSync(filePath)) return { ...fallback };
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return parsed && typeof parsed === 'object' ? { ...fallback, ...parsed } : { ...fallback };
  } catch {
    return { ...fallback };
  }
}

function writeJsonSafe(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

function resolveConfigPaths(userDataDir) {
  const dir = path.resolve(userDataDir);
  return {
    configPath: path.join(dir, CONFIG_FILENAME),
    windowStatePath: path.join(dir, WINDOW_STATE_FILENAME),
  };
}

function loadElectronConfig(userDataDir) {
  const { configPath } = resolveConfigPaths(userDataDir);
  return readJsonSafe(configPath, { workspaceRoot: '' });
}

function saveElectronConfig(userDataDir, patch) {
  const { configPath } = resolveConfigPaths(userDataDir);
  const next = { ...loadElectronConfig(userDataDir), ...(patch || {}) };
  writeJsonSafe(configPath, next);
  return next;
}

function loadWindowState(userDataDir) {
  const { windowStatePath } = resolveConfigPaths(userDataDir);
  return readJsonSafe(windowStatePath, {
    width: 1440,
    height: 920,
    maximized: false,
  });
}

function saveWindowState(userDataDir, state) {
  const { windowStatePath } = resolveConfigPaths(userDataDir);
  writeJsonSafe(windowStatePath, state);
}

/**
 * Inspect whether a directory contains a runnable ShotFrame workspace.
 * Distinguishes synced source trees from workspaces with installed deps and web build.
 */
function inspectWorkspace(dir) {
  if (!dir || typeof dir !== 'string') {
    return {
      exists: false,
      runnable: false,
      hasServer: false,
      hasDeps: false,
      hasDist: false,
      hasGit: false,
      hasPython: false,
      pythonPath: '',
      rootDir: '',
    };
  }
  const rootDir = path.resolve(dir);
  const exists = fs.existsSync(rootDir);
  if (!exists) {
    return {
      exists: false,
      runnable: false,
      hasServer: false,
      hasDeps: false,
      hasDist: false,
      hasGit: false,
      hasPython: false,
      pythonPath: '',
      rootDir,
    };
  }
  const hasServer =
    fs.existsSync(path.join(rootDir, 'package.json')) &&
    fs.existsSync(path.join(rootDir, 'server', 'index.mjs')) &&
    fs.existsSync(path.join(rootDir, 'server', 'app.mjs'));
  const hasDeps = fs.existsSync(path.join(rootDir, 'node_modules', 'express', 'package.json'));
  const hasDist = fs.existsSync(path.join(rootDir, 'web', 'dist', 'index.html'));
  const hasGit = fs.existsSync(path.join(rootDir, '.git'));
  const pyRel = process.platform === 'win32' ? path.join('.venv', 'Scripts', 'python.exe') : path.join('.venv', 'bin', 'python');
  const pythonCandidate = path.join(rootDir, pyRel);
  const hasPython = fs.existsSync(pythonCandidate);
  return {
    exists,
    runnable: hasServer && hasDeps,
    hasServer,
    hasDeps,
    hasDist,
    hasGit,
    hasPython,
    pythonPath: hasPython ? pythonCandidate : '',
    rootDir,
  };
}

function parseWorkspaceArg(argv = []) {
  for (const arg of argv) {
    if (typeof arg === 'string' && arg.startsWith('--workspace=')) {
      return arg.slice('--workspace='.length).replace(/^["']|["']$/g, '').trim();
    }
  }
  return '';
}

function findAvailablePython(candidates) {
  for (const dir of candidates) {
    if (!dir) continue;
    const py = path.join(dir, '.venv', process.platform === 'win32' ? path.join('Scripts', 'python.exe') : path.join('bin', 'python'));
    if (fs.existsSync(py)) return py;
  }
  return '';
}

/**
 * Determine whether Electron should boot against an editable Git workspace or the bundled app.
 */
function resolveLaunchTarget({
  appRoot,
  execPath,
  userDataDir,
  env = process.env,
  argv = [],
  isPackaged = false,
  documentsDir = '',
}) {
  const cfg = loadElectronConfig(userDataDir);
  const argWorkspace = parseWorkspaceArg(argv);
  const envWorkspace = env.SHOTFRAME_ROOT || '';
  const exeParentWorkspace = execPath ? path.resolve(path.dirname(execPath), '..', '..') : '';
  const docsWorkspace = documentsDir ? path.join(documentsDir, 'ShotFrame') : '';

  const candidateDirs = [
    argWorkspace,
    envWorkspace,
    !isPackaged ? appRoot : '',
    cfg.workspaceRoot,
    isPackaged ? exeParentWorkspace : '',
    isPackaged ? docsWorkspace : '',
  ].filter(Boolean);

  const seen = new Set();
  for (const candidate of candidateDirs) {
    const resolved = path.resolve(candidate);
    if (seen.has(resolved)) continue;
    seen.add(resolved);
    const info = inspectWorkspace(resolved);
    if (info.runnable) {
      return {
        mode: 'workspace',
        rootDir: info.rootDir,
        workDir: env.SHOTFRAME_WORK ? path.resolve(env.SHOTFRAME_WORK) : path.join(info.rootDir, 'work'),
        cacheDir: env.SHOTFRAME_CACHE ? path.resolve(env.SHOTFRAME_CACHE) : path.join(info.rootDir, '.cache'),
        pythonPath:
          env.SHOTFRAME_PYTHON ||
          env.CLIP_PYTHON ||
          info.pythonPath ||
          findAvailablePython([cfg.workspaceRoot, exeParentWorkspace, docsWorkspace]),
        hasGit: info.hasGit,
        hasDist: info.hasDist,
        entryScript: path.join(info.rootDir, 'server', 'index.mjs'),
      };
    }
  }

  const resolvedAppRoot = path.resolve(appRoot);
  return {
    mode: 'bundled',
    rootDir: resolvedAppRoot,
    workDir: env.SHOTFRAME_WORK ? path.resolve(env.SHOTFRAME_WORK) : path.join(userDataDir, 'work'),
    cacheDir: env.SHOTFRAME_CACHE ? path.resolve(env.SHOTFRAME_CACHE) : path.join(userDataDir, '.cache'),
    pythonPath:
      env.SHOTFRAME_PYTHON ||
      env.CLIP_PYTHON ||
      findAvailablePython([cfg.workspaceRoot, exeParentWorkspace, docsWorkspace, resolvedAppRoot]),
    hasGit: false,
    hasDist: fs.existsSync(path.join(resolvedAppRoot, 'web', 'dist', 'index.html')),
    entryScript: path.join(resolvedAppRoot, 'server', 'index.mjs'),
  };
}

function resolveSystemNode() {
  const probeCmd = process.platform === 'win32' ? 'where' : 'which';
  try {
    const res = spawnSync(probeCmd, ['node'], { encoding: 'utf8', windowsHide: true });
    if (res.status === 0 && res.stdout) {
      const first = res.stdout.split(/\r?\n/).map((line) => line.trim()).find(Boolean);
      if (first && fs.existsSync(first)) return first;
    }
  } catch {
    // Fall back to Electron embedded Node runtime.
  }
  return '';
}

/**
 * Construct backend process spawn options. Uses system Node in workspace mode when available,
 * and falls back cleanly to Electron's built-in Node runtime (required inside app.asar / clean PCs).
 */
function buildBackendLaunchSpec({ target, port, baseEnv = process.env, electronExecPath }) {
  const systemNode = target.mode === 'workspace' ? resolveSystemNode() : '';
  const useEmbeddedNode = !systemNode;
  const command = useEmbeddedNode ? electronExecPath : systemNode;
  const env = {
    ...baseEnv,
    PORT: String(port),
    SHOTFRAME_SUPERVISED: '1',
    SHOTFRAME_DESKTOP: '1',
    SHOTFRAME_ELECTRON: '1',
    SHOTFRAME_WORKSPACE_MODE: target.mode,
    SHOTFRAME_ROOT: target.rootDir,
    SHOTFRAME_WORK: target.workDir,
    SHOTFRAME_CACHE: target.cacheDir,
  };
  if (target.pythonPath) {
    env.SHOTFRAME_PYTHON = target.pythonPath;
  }
  if (useEmbeddedNode) {
    env.ELECTRON_RUN_AS_NODE = '1';
  } else {
    delete env.ELECTRON_RUN_AS_NODE;
  }
  return {
    command,
    args: [target.entryScript],
    cwd: target.rootDir,
    env,
    usingEmbeddedNode: useEmbeddedNode,
  };
}

function tryBindPort(port, host = '127.0.0.1') {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.unref();
    server.on('error', () => resolve(0));
    server.listen({ port, host }, () => {
      const addr = server.address();
      const chosen = typeof addr === 'object' && addr ? addr.port : port;
      server.close(() => resolve(chosen));
    });
  });
}

async function findAvailablePort(preferredPort = 5173, host = '127.0.0.1') {
  const direct = await tryBindPort(preferredPort, host);
  if (direct > 0) return direct;
  return tryBindPort(0, host);
}

module.exports = {
  resolveConfigPaths,
  loadElectronConfig,
  saveElectronConfig,
  loadWindowState,
  saveWindowState,
  inspectWorkspace,
  parseWorkspaceArg,
  resolveLaunchTarget,
  buildBackendLaunchSpec,
  findAvailablePort,
};
