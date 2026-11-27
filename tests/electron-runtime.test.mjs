import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';

const require = createRequire(import.meta.url);
const runtime = require('../electron/runtime.cjs');

function makeWorkspace(dir, { withDeps = true, withGit = false, withDist = false, withPython = false } = {}) {
  fs.mkdirSync(path.join(dir, 'server'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'shotframe', version: '0.3.0' }));
  fs.writeFileSync(path.join(dir, 'server', 'index.mjs'), '// entry\n');
  fs.writeFileSync(path.join(dir, 'server', 'app.mjs'), '// app\n');
  if (withDeps) {
    fs.mkdirSync(path.join(dir, 'node_modules', 'express'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'node_modules', 'express', 'package.json'), '{"name":"express"}');
  }
  if (withGit) fs.mkdirSync(path.join(dir, '.git'), { recursive: true });
  if (withDist) {
    fs.mkdirSync(path.join(dir, 'web', 'dist'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'web', 'dist', 'index.html'), '<!doctype html>');
  }
  if (withPython) {
    const py =
      process.platform === 'win32'
        ? path.join(dir, '.venv', 'Scripts', 'python.exe')
        : path.join(dir, '.venv', 'bin', 'python');
    fs.mkdirSync(path.dirname(py), { recursive: true });
    fs.writeFileSync(py, '');
  }
}

test('inspectWorkspace separates source-only checkouts from runnable workspaces', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-el-ws-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const empty = runtime.inspectWorkspace(path.join(root, 'missing'));
  assert.equal(empty.exists, false);
  assert.equal(empty.runnable, false);

  const sourceOnly = path.join(root, 'source-only');
  makeWorkspace(sourceOnly, { withDeps: false, withGit: true });
  const srcInfo = runtime.inspectWorkspace(sourceOnly);
  assert.equal(srcInfo.exists, true);
  assert.equal(srcInfo.hasServer, true);
  assert.equal(srcInfo.hasDeps, false);
  assert.equal(srcInfo.hasGit, true);
  assert.equal(srcInfo.runnable, false);

  const runnableDir = path.join(root, 'runnable');
  makeWorkspace(runnableDir, { withDeps: true, withGit: true, withDist: true, withPython: true });
  const runInfo = runtime.inspectWorkspace(runnableDir);
  assert.equal(runInfo.runnable, true);
  assert.equal(runInfo.hasDist, true);
  assert.equal(runInfo.hasPython, true);
  assert.ok(runInfo.pythonPath);
});

test('resolveLaunchTarget selects explicit/saved workspace first and falls back to bundled mode cleanly', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-el-target-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const bundleDir = path.join(root, 'bundle', 'resources', 'app');
  const userDataDir = path.join(root, 'userData');
  const savedWs = path.join(root, 'saved-ws');
  const cliWs = path.join(root, 'cli-ws');
  makeWorkspace(bundleDir, { withDeps: true, withDist: true });
  makeWorkspace(savedWs, { withDeps: true, withGit: true, withPython: true });
  makeWorkspace(cliWs, { withDeps: true, withGit: true });

  const bundled = runtime.resolveLaunchTarget({
    appRoot: bundleDir,
    execPath: path.join(root, 'ProgramFiles', 'ShotFrame.exe'),
    userDataDir,
    env: {},
    argv: [],
    isPackaged: true,
    documentsDir: path.join(root, 'Documents'),
  });
  assert.equal(bundled.mode, 'bundled');
  assert.equal(bundled.rootDir, path.resolve(bundleDir));
  assert.equal(bundled.workDir, path.join(userDataDir, 'work'));
  assert.equal(bundled.cacheDir, path.join(userDataDir, '.cache'));

  runtime.saveElectronConfig(userDataDir, { workspaceRoot: savedWs });
  const fromSaved = runtime.resolveLaunchTarget({
    appRoot: bundleDir,
    execPath: path.join(root, 'ProgramFiles', 'ShotFrame.exe'),
    userDataDir,
    env: {},
    argv: [],
    isPackaged: true,
    documentsDir: '',
  });
  assert.equal(fromSaved.mode, 'workspace');
  assert.equal(fromSaved.rootDir, path.resolve(savedWs));
  assert.ok(fromSaved.pythonPath.includes('.venv'));

  const fromCli = runtime.resolveLaunchTarget({
    appRoot: bundleDir,
    execPath: path.join(root, 'ProgramFiles', 'ShotFrame.exe'),
    userDataDir,
    env: {},
    argv: [`--workspace="${cliWs}"`],
    isPackaged: true,
    documentsDir: '',
  });
  assert.equal(fromCli.mode, 'workspace');
  assert.equal(fromCli.rootDir, path.resolve(cliWs));
});

test('buildBackendLaunchSpec isolates Electron Node mode for bundled builds and configures supervision env', () => {
  const bundledSpec = runtime.buildBackendLaunchSpec({
    target: {
      mode: 'bundled',
      rootDir: 'C:\\Program Files\\ShotFrame\\resources\\app',
      workDir: 'C:\\Users\\Test\\AppData\\Roaming\\ShotFrame\\work',
      cacheDir: 'C:\\Users\\Test\\AppData\\Roaming\\ShotFrame\\.cache',
      pythonPath: 'C:\\ShotFrame\\.venv\\Scripts\\python.exe',
      entryScript: 'C:\\Program Files\\ShotFrame\\resources\\app\\server\\index.mjs',
    },
    port: 15173,
    baseEnv: {},
    electronExecPath: 'C:\\Program Files\\ShotFrame\\ShotFrame.exe',
  });
  assert.equal(bundledSpec.command, 'C:\\Program Files\\ShotFrame\\ShotFrame.exe');
  assert.equal(bundledSpec.usingEmbeddedNode, true);
  assert.equal(bundledSpec.env.ELECTRON_RUN_AS_NODE, '1');
  assert.equal(bundledSpec.env.PORT, '15173');
  assert.equal(bundledSpec.env.SHOTFRAME_SUPERVISED, '1');
  assert.equal(bundledSpec.env.SHOTFRAME_DESKTOP, '1');
  assert.equal(bundledSpec.env.SHOTFRAME_ELECTRON, '1');
  assert.equal(bundledSpec.env.SHOTFRAME_WORK, 'C:\\Users\\Test\\AppData\\Roaming\\ShotFrame\\work');
  assert.equal(bundledSpec.env.SHOTFRAME_PYTHON, 'C:\\ShotFrame\\.venv\\Scripts\\python.exe');
});

test('findAvailablePort skips busy port and config honors SHOTFRAME_* overrides', async (t) => {
  const blocker = net.createServer();
  await new Promise((resolve) => blocker.listen(0, '127.0.0.1', resolve));
  t.after(() => blocker.close());
  const busyPort = blocker.address().port;

  const chosen = await runtime.findAvailablePort(busyPort, '127.0.0.1');
  assert.ok(chosen > 0 && chosen !== busyPort);

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-cfg-env-'));
  t.after(() => fs.rmSync(tmpRoot, { recursive: true, force: true }));
  const customWork = path.join(tmpRoot, 'custom-work');
  const customCache = path.join(tmpRoot, 'custom-cache');
  const res = spawnSync(
    process.execPath,
    ['-e', "import('./server/config.mjs').then(m => console.log(JSON.stringify({ROOT:m.ROOT,WORK:m.WORK,CACHE:m.CACHE,PYTHON:m.PYTHON})))"],
    {
      env: {
        ...process.env,
        SHOTFRAME_WORK: customWork,
        SHOTFRAME_CACHE: customCache,
        SHOTFRAME_PYTHON: 'C:\\custom\\python.exe',
      },
      encoding: 'utf8',
    },
  );
  assert.equal(res.status, 0, res.stderr);
  const parsed = JSON.parse(res.stdout.trim());
  assert.equal(parsed.WORK, customWork);
  assert.equal(parsed.CACHE, customCache);
  assert.equal(parsed.PYTHON, 'C:\\custom\\python.exe');
});
