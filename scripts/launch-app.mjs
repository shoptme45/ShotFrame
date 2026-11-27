import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { CACHE, ROOT, localEnv } from '../server/config.mjs';
import { ensureAppIcons, findDesktopBrowser, findElectronApp } from './install-desktop-app.mjs';

const RESTART_EXIT_CODE = 75;
const port = Number(process.env.PORT) || 5173;
const host = process.env.HOST || '127.0.0.1';
const baseUrl = `http://${host}:${port}`;

async function isHealthy(timeoutMs = 1200) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const res = await fetch(`${baseUrl}/api/health`, { signal: ac.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function waitForHealth(timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const h = await isHealthy(1000);
    if (h) return h;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`ShotFrame server did not answer on ${baseUrl} within ${timeoutMs / 1000}s`);
}

function buildMissingDist() {
  const distIndex = path.join(ROOT, 'web', 'dist', 'index.html');
  if (fs.existsSync(distIndex)) return;
  const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const r = spawnSync(npmCmd, ['run', 'build'], {
    cwd: ROOT,
    env: localEnv(),
    windowsHide: true,
    shell: process.platform === 'win32',
    stdio: 'pipe',
  });
  if (r.status !== 0) {
    throw new Error(`Initial UI build failed: ${(r.stderr || r.stdout || '').toString().trim()}`);
  }
}

function startSupervisedServer(logStream) {
  let activeChild = null;
  let shuttingDown = false;
  let restarting = false;

  const launchOnce = () => {
    if (shuttingDown) return;
    const child = spawn(process.execPath, ['server/index.mjs'], {
      cwd: ROOT,
      env: localEnv({
        SHOTFRAME_SUPERVISED: '1',
        SHOTFRAME_DESKTOP: '1',
        PORT: String(port),
        HOST: host,
      }),
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    activeChild = child;
    restarting = false;
    child.stdout?.pipe(logStream, { end: false });
    child.stderr?.pipe(logStream, { end: false });

    child.on('exit', (code) => {
      if (activeChild === child) activeChild = null;
      if (shuttingDown) return;
      if (code === RESTART_EXIT_CODE) {
        restarting = true;
        setTimeout(launchOnce, 250);
      }
    });
  };

  launchOnce();

  return {
    isRunning: () => Boolean(activeChild || restarting),
    async stopIfIdle() {
      if (!activeChild && !restarting) return;
      try {
        const res = await fetch(`${baseUrl}/api/updater/status`);
        if (res.ok) {
          const st = await res.json();
          if (st.busyReason) {
            // Leave background work (jobs/uploads/automation) running safely instead of aborting.
            return;
          }
        }
      } catch {
        // Proceed cleanly
      }
      shuttingDown = true;
      if (activeChild) {
        activeChild.kill('SIGTERM');
        await new Promise((r) => setTimeout(r, 800));
        if (activeChild) activeChild.kill('SIGKILL');
      }
    },
  };
}

function openStandaloneWindow(url) {
  const browser = findDesktopBrowser();
  const profileDir = path.join(CACHE, 'app-profile');
  fs.mkdirSync(profileDir, { recursive: true });

  if (browser) {
    return spawn(
      browser,
      [
        `--app=${url}`,
        `--user-data-dir=${profileDir}`,
        '--window-size=1440,900',
        '--class=ShotFrame',
        '--no-first-run',
        '--no-default-browser-check',
      ],
      {
        cwd: ROOT,
        windowsHide: false,
        stdio: 'ignore',
      },
    );
  }

  if (process.platform === 'win32') {
    return spawn('cmd.exe', ['/c', 'start', '', url], { windowsHide: true, stdio: 'ignore' });
  }
  const opener = process.platform === 'darwin' ? 'open' : 'xdg-open';
  return spawn(opener, [url], { stdio: 'ignore' });
}

async function main() {
  fs.mkdirSync(CACHE, { recursive: true });
  const logFile = path.join(CACHE, 'shotframe-app.log');
  const logStream = fs.createWriteStream(logFile, { flags: 'a' });
  logStream.write(`\n--- ShotFrame Desktop Launch ${new Date().toISOString()} ---\n`);

  await ensureAppIcons(ROOT).catch(() => {});
  buildMissingDist();

  const browserOnly = process.argv.includes('--browser');
  const electronApp = browserOnly ? null : findElectronApp(ROOT);
  if (electronApp) {
    const args =
      electronApp.kind === 'packaged'
        ? [`--workspace=${ROOT}`]
        : [ROOT];
    logStream.write(`Launching native Electron desktop (${electronApp.kind}): ${electronApp.exe}\n`);
    const appProc = spawn(electronApp.exe, args, {
      cwd: ROOT,
      env: localEnv(),
      detached: true,
      stdio: 'ignore',
      windowsHide: false,
    });
    appProc.unref();
    logStream.end();
    return;
  }

  const alreadyUp = await isHealthy();
  const supervisor = alreadyUp ? null : startSupervisedServer(logStream);

  if (!alreadyUp) {
    await waitForHealth(25000);
  }

  const launchedAt = Date.now();
  const win = openStandaloneWindow(baseUrl);
  win.on('exit', async () => {
    const aliveMs = Date.now() - launchedAt;
    if (supervisor && aliveMs >= 3500) {
      await supervisor.stopIfIdle();
    }
    logStream.end();
    process.exit(0);
  });

  const handleExit = async () => {
    if (supervisor) await supervisor.stopIfIdle();
    process.exit(0);
  };
  process.on('SIGINT', handleExit);
  process.on('SIGTERM', handleExit);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
