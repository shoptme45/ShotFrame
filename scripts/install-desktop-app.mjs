import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { PYTHON, ROOT, localEnv } from '../server/config.mjs';

export function findDesktopBrowser() {
  const candidates = [];
  if (process.platform === 'win32') {
    const pf = process.env.ProgramFiles || 'C:\\Program Files';
    const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
    const local = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    candidates.push(
      path.join(pf86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(pf, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(local, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(pf86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(local, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(pf, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'),
    );
    const pwDir = path.join(local, 'ms-playwright');
    if (fs.existsSync(pwDir)) {
      const dirs = fs
        .readdirSync(pwDir)
        .filter((d) => d.startsWith('chromium-'))
        .sort()
        .reverse();
      for (const d of dirs) {
        candidates.push(path.join(pwDir, d, 'chrome-win64', 'chrome.exe'));
      }
    }
  } else if (process.platform === 'darwin') {
    candidates.push(
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
    );
  } else {
    candidates.push(
      '/usr/bin/google-chrome',
      '/usr/bin/chromium',
      '/usr/bin/chromium-browser',
      '/usr/bin/microsoft-edge',
      '/usr/bin/brave-browser',
    );
  }
  return candidates.find((p) => p && fs.existsSync(p)) || null;
}

export async function ensureAppIcons(rootDir = ROOT) {
  const icon192 = path.join(rootDir, 'web', 'public', 'icons', 'app-192.png');
  const icon512 = path.join(rootDir, 'web', 'public', 'icons', 'app-512.png');
  const icoPath = path.join(rootDir, 'assets', 'shotframe.ico');
  const svgPath = path.join(rootDir, 'web', 'public', 'favicon.svg');

  if (!fs.existsSync(svgPath)) return { icon192, icon512, icoPath, generated: false };

  fs.mkdirSync(path.dirname(icon192), { recursive: true });
  fs.mkdirSync(path.dirname(icoPath), { recursive: true });

  const needPng = !fs.existsSync(icon192) || !fs.existsSync(icon512);
  if (needPng) {
    try {
      const { chromium } = await import('playwright');
      const exe = findDesktopBrowser();
      const svg = fs.readFileSync(svgPath, 'utf8');
      const browser = await chromium.launch({
        ...(exe ? { executablePath: exe } : {}),
        headless: true,
      });
      try {
        const page = await browser.newPage({ viewport: { width: 512, height: 512 }, deviceScaleFactor: 1 });
        await page.setContent(
          `<!doctype html><html><body style="margin:0;padding:0;background:transparent;width:512px;height:512px;">${svg.replace('<svg ', '<svg width="512" height="512" ')}</body></html>`,
        );
        await page.screenshot({ path: icon512, omitBackground: true });
        await page.setViewportSize({ width: 192, height: 192 });
        await page.setContent(
          `<!doctype html><html><body style="margin:0;padding:0;background:transparent;width:192px;height:192px;">${svg.replace('<svg ', '<svg width="192" height="192" ')}</body></html>`,
        );
        await page.screenshot({ path: icon192, omitBackground: true });
      } finally {
        await browser.close();
      }
    } catch {
      // Fallback: copy existing 512 if created manually, else skip silently
    }
  }

  if (!fs.existsSync(icoPath) && fs.existsSync(icon512) && fs.existsSync(PYTHON)) {
    spawnSync(
      PYTHON,
      [
        '-c',
        `from PIL import Image; im = Image.open(r'''${icon512}'''); im.save(r'''${icoPath}''', format='ICO', sizes=[(16,16),(24,24),(32,32),(48,48),(64,64),(128,128),(256,256)])`,
      ],
      { cwd: rootDir, env: localEnv(), windowsHide: true },
    );
  }

  return {
    icon192: fs.existsSync(icon192) ? icon192 : null,
    icon512: fs.existsSync(icon512) ? icon512 : null,
    icoPath: fs.existsSync(icoPath) ? icoPath : null,
    generated: true,
  };
}

export function findElectronApp(rootDir = ROOT) {
  const packagedExe = path.join(rootDir, 'dist-desktop', 'win-unpacked', 'ShotFrame.exe');
  if (fs.existsSync(packagedExe)) return { exe: packagedExe, kind: 'packaged' };
  const devElectron = path.join(
    rootDir,
    'node_modules',
    'electron',
    'dist',
    process.platform === 'win32' ? 'electron.exe' : 'electron',
  );
  if (fs.existsSync(devElectron)) return { exe: devElectron, kind: 'electron' };
  return null;
}

function persistElectronWorkspace(rootDir) {
  if (process.platform !== 'win32') return;
  const hasServer = fs.existsSync(path.join(rootDir, 'server', 'index.mjs'));
  const hasDeps = fs.existsSync(path.join(rootDir, 'node_modules', 'express', 'package.json'));
  if (!hasServer || !hasDeps) return;
  const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
  const cfgPath = path.join(appData, 'ShotFrame', 'electron-config.json');
  let prev = {};
  try {
    if (fs.existsSync(cfgPath)) prev = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) || {};
  } catch {
    prev = {};
  }
  fs.mkdirSync(path.dirname(cfgPath), { recursive: true });
  fs.writeFileSync(cfgPath, `${JSON.stringify({ ...prev, workspaceRoot: rootDir }, null, 2)}\n`, 'utf8');
}

export function writeLauncherFiles(rootDir = ROOT) {
  const vbsPath = path.join(rootDir, 'ShotFrame.vbs');
  const cmdPath = path.join(rootDir, 'ShotFrame.cmd');

  const vbs = [
    'Set shell = CreateObject("WScript.Shell")',
    'Set fso = CreateObject("Scripting.FileSystemObject")',
    'root = fso.GetParentFolderName(WScript.ScriptFullName)',
    'shell.CurrentDirectory = root',
    `shell.Run """${process.execPath.replace(/"/g, '""')}"" scripts/launch-app.mjs", 0, False`,
    '',
  ].join('\r\n');
  fs.writeFileSync(vbsPath, vbs, 'utf8');

  const cmd = [
    '@echo off',
    'cd /d "%~dp0"',
    `start "" /b wscript.exe //B //Nologo "%~dp0ShotFrame.vbs"`,
    '',
  ].join('\r\n');
  fs.writeFileSync(cmdPath, cmd, 'utf8');

  return { vbsPath, cmdPath };
}

export async function createDesktopShortcuts(rootDir = ROOT) {
  const icons = await ensureAppIcons(rootDir);
  const { vbsPath, cmdPath } = writeLauncherFiles(rootDir);
  persistElectronWorkspace(rootDir);
  const electronApp = findElectronApp(rootDir);
  const shortcuts = [];

  if (process.platform === 'win32') {
    const desktopDir = path.join(os.homedir(), 'Desktop');
    const startMenuDir = path.join(
      process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'),
      'Microsoft',
      'Windows',
      'Start Menu',
      'Programs',
    );
    const targets = [
      path.join(desktopDir, 'ShotFrame.lnk'),
      path.join(startMenuDir, 'ShotFrame.lnk'),
    ].filter((p) => fs.existsSync(path.dirname(p)));

    const ico = icons.icoPath || '';
    const usePackagedExe = electronApp?.kind === 'packaged';
    const targetPath = usePackagedExe ? electronApp.exe : '$env:SystemRoot\\System32\\wscript.exe';
    const shortcutArgs = usePackagedExe
      ? `--workspace="${rootDir.replace(/"/g, '')}"`
      : `//B //Nologo "${vbsPath.replace(/"/g, '')}"`;
    const script = `
$ws = New-Object -ComObject WScript.Shell
$targets = @(${targets.map((t) => `'${t.replace(/'/g, "''")}'`).join(', ')})
foreach ($lnk in $targets) {
  $s = $ws.CreateShortcut($lnk)
  $s.TargetPath = "${targetPath}"
  $s.Arguments = '${shortcutArgs.replace(/'/g, "''")}'
  $s.WorkingDirectory = '${rootDir.replace(/'/g, "''")}'
  $s.Description = 'ShotFrame AI Clip & Studio Editor'
  if ('${ico.replace(/'/g, "''")}' -ne '') {
    $s.IconLocation = '${ico.replace(/'/g, "''")}, 0'
  }
  $s.Save()
}
`;
    const res = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
      cwd: rootDir,
      windowsHide: true,
      encoding: 'utf8',
    });
    if (res.status !== 0) {
      throw new Error((res.stderr || res.stdout || 'Failed to create Windows shortcuts').trim());
    }
    shortcuts.push(...targets);
  }

  return {
    ok: true,
    shortcuts,
    vbsPath,
    cmdPath,
    launcherTarget: electronApp?.exe || vbsPath,
    launcherKind: electronApp?.kind || 'browser-app',
    ...icons,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await createDesktopShortcuts();
  console.log('ShotFrame desktop application installed:');
  if (result.icoPath) console.log(`  Icon:      ${result.icoPath}`);
  console.log(`  Launcher:  ${result.vbsPath}`);
  for (const s of result.shortcuts) console.log(`  Shortcut:  ${s}`);
}
