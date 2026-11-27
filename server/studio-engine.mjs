import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { ROOT } from './config.mjs';
import { CAPTION_STYLES, groupWords, makeSrt } from './captions.mjs';
import { publicJob } from './jobs.mjs';
import { probe, run } from './process.mjs';
import { encodeWithFallback } from './encoder.mjs';
import { loadAppSettings, mirrorToSaveFolder } from './app-settings.mjs';
import {
  ENGINE_SHA256,
  ENGINE_VERSION,
  installStudioEngine,
  isEngineReady,
  readEngineManifest,
} from '../scripts/setup-studio-engine.mjs';
import {
  buildCustomStudioWasm,
  CUSTOM_WASM_FILENAME,
  STOCK_WASM_FILENAME,
} from '../scripts/customize-studio-wasm.mjs';

const fail = (message, status = 400) => Object.assign(new Error(message), { status });

const ALLOWED_STUDIO_EXTS = new Set([
  '.sfproj',
  '.fcproj',
  '.mp4',
  '.mov',
  '.webm',
  '.otio',
  '.edl',
  '.fcpxml',
  '.srt',
  '.vtt',
  '.json',
  '.wav',
  '.png',
]);

const MIME_BY_EXT = new Map([
  ['.wasm', 'application/wasm'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.mjs', 'text/javascript; charset=utf-8'],
  ['.html', 'text/html; charset=utf-8'],
  ['.png', 'image/png'],
  ['.css', 'text/css; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.md', 'text/markdown; charset=utf-8'],
]);

function extractBuildHash(rawHtml) {
  const m = rawHtml.match(/const\s+build\s*=\s*"([^"]+)"/);
  return m ? m[1] : 'shotframe';
}

function ensureCustomStudioWasm(installRoot) {
  const stockPath = path.join(installRoot, STOCK_WASM_FILENAME);
  const customPath = path.join(installRoot, CUSTOM_WASM_FILENAME);
  const customizerPath = path.join(ROOT, 'scripts', 'customize-studio-wasm.mjs');
  if (!fs.existsSync(stockPath)) return null;
  const brPath = `${customPath}.br`;
  const gzPath = `${customPath}.gz`;
  let needBuild = !fs.existsSync(customPath) || !fs.existsSync(brPath) || !fs.existsSync(gzPath);
  if (!needBuild) {
    try {
      const customMtime = fs.statSync(customPath).mtimeMs;
      const stockMtime = fs.statSync(stockPath).mtimeMs;
      const scriptMtime = fs.existsSync(customizerPath) ? fs.statSync(customizerPath).mtimeMs : 0;
      if (customMtime < stockMtime || customMtime < scriptMtime) {
        needBuild = true;
      }
    } catch {
      needBuild = true;
    }
  }
  if (needBuild) {
    buildCustomStudioWasm(stockPath, customPath);
  }
  return customPath;
}

function resolveStudioAssetVersion(installRoot) {
  const indexPath = path.join(installRoot, 'index.html');
  const rawHtml = fs.existsSync(indexPath) ? fs.readFileSync(indexPath, 'utf8') : '';
  const buildHash = extractBuildHash(rawHtml);
  let customTag = 'sf3';
  try {
    const customPath = ensureCustomStudioWasm(installRoot);
    if (customPath) {
      customTag = `sf3-${Math.floor(fs.statSync(customPath).mtimeMs)}`;
    }
  } catch {
    customTag = 'sf3';
  }
  const query = buildHash.startsWith('__') ? `?v=${customTag}` : `?v=${buildHash}-${customTag}`;
  return { buildHash, customTag, query };
}

function buildWhiteLabeledHtml(buildHash, customTag = 'sf3') {
  const v = buildHash.startsWith('__') ? `?v=${customTag}` : `?v=${buildHash}-${customTag}`;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="dark light">
  <title>ShotFrame</title>
  <link rel="modulepreload" href="./filmcraft_web.js${v}">
  <link rel="preload" href="./filmcraft_web_bg.wasm${v}" as="fetch" crossorigin="anonymous">
  <style>
    html, body { margin: 0; height: 100%; overflow: hidden; background: #141413; scrollbar-width: none; -ms-overflow-style: none; }
    html::-webkit-scrollbar, body::-webkit-scrollbar { display: none; }
    canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
    #loading {
      position: absolute; inset: 0; display: flex; flex-direction: column; gap: 14px;
      align-items: center; justify-content: center; color: #cbc8bf;
      font: 14px/1.4 'Inter', system-ui, sans-serif; pointer-events: none;
    }
    #loading .logo {
      width: 48px; height: 48px; border-radius: 13px;
      background: linear-gradient(145deg, #e88d6e 0%, #d97757 58%, #b95534 100%);
      color: #f9f8f4;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.24);
      display: grid; place-items: center;
    }
    #loading .err { color: #f87171; white-space: pre-wrap; max-width: 70ch; pointer-events: auto; }
    #fatal {
      position: absolute; inset: 0; display: none; align-items: center; justify-content: center;
      background: rgba(20, 20, 19, 0.9); color: #f0efea; font: 14px/1.45 'Inter', system-ui, sans-serif; z-index: 10;
    }
    #fatal.on { display: flex; }
    #fatal .box { max-width: min(78ch, calc(100vw - 32px)); padding: 20px 24px; background: #1c1c1a; border: 1px solid rgba(255,255,245,0.12); border-radius: 12px; }
    #fatal h1 { margin: 0 0 8px; font-size: 17px; color: #f87171; }
    #fatal pre { max-height: 40vh; overflow: auto; white-space: pre-wrap; font-size: 12px; color: #aba9a1; }
    #fatal button { font: inherit; padding: 7px 14px; border: 0; border-radius: 7px; background: #d97757; color: #141413; font-weight: 600; cursor: pointer; }
  </style>
</head>
<body>
  <canvas id="filmcraft_canvas"></canvas>
  <div id="loading">
    <div class="logo" aria-hidden="true">
      <svg width="26" height="26" viewBox="0 0 64 64" fill="none">
        <path d="M14 26 V17 a4 4 0 0 1 4-4 h9 M50 38 V47 a4 4 0 0 1-4 4 h-9" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M27.5 22.8 c0-1.45 1.6-2.32 2.82-1.54 l14.1 9.0 c1.12.72 1.12 2.36 0 3.08 l-14.1 9.0 c-1.22.78-2.82-.09-2.82-1.54 Z" fill="currentColor"/>
        <circle cx="47.5" cy="16.5" r="3.2" fill="currentColor"/>
      </svg>
    </div>
    <div id="status">Loading Studio Editor…</div>
  </div>
  <div id="fatal" role="alertdialog" aria-labelledby="fatal-title">
    <div class="box">
      <h1 id="fatal-title">Studio Editor stopped responding</h1>
      <div>Recent project state is cached locally in your browser and restores when you reload.</div>
      <pre id="fatal-msg"></pre>
      <button id="fatal-reload" type="button">Reload Studio</button>
    </div>
  </div>
  <script>
    const origOpen = window.open.bind(window);
    window.open = (url, ...rest) => {
      if (
        typeof url === "string" &&
        ["artcraft", "filmcraft", "discord.gg", "github.com/storytold"].some((k) =>
          url.toLowerCase().includes(k)
        )
      ) {
        return null;
      }
      return origOpen(url, ...rest);
    };
    window.filmcraftLoad = {};
    let lastPanic = null;
    const consoleError = console.error.bind(console);
    console.error = (...a) => {
      const m = a.map(String).join(" ");
      if (/panicked at|memory allocation of/.test(m)) lastPanic = m;
      consoleError(...a);
    };
    window.filmcraftFatal = (what) => {
      if (window.filmcraftLoad.fatal) return;
      const msg = lastPanic || String(what && (what.stack || what.message) || what);
      window.filmcraftLoad.fatal = msg;
      const el = document.getElementById("fatal");
      document.getElementById("fatal-msg").textContent = msg.split("\\n\\nStack:")[0];
      el.classList.add("on");
    };
    document.getElementById("fatal-reload").onclick = () => location.reload();
    const isFatal = (e) => e instanceof WebAssembly.RuntimeError || /panicked at|unreachable|memory access out of bounds/.test(String(e && e.message || e));
    addEventListener("error", (ev) => { if (window.filmcraftLoad.readyMs && isFatal(ev.error || ev.message)) window.filmcraftFatal(ev.error || ev.message); });
    addEventListener("unhandledrejection", (ev) => { if (window.filmcraftLoad.readyMs && isFatal(ev.reason)) window.filmcraftFatal(ev.reason); });
  </script>
  <script type="module">
    const v = ${JSON.stringify(buildHash.startsWith('__') ? `?v=${customTag}` : `?v=${buildHash}-${customTag}`)};
    const t0 = performance.now();
    const params = new URLSearchParams(location.search);
    try {
      const wasmUrl = new URL("filmcraft_web_bg.wasm" + v, location.href);
      const wasmPromise = fetch(wasmUrl, { mode: "cors", credentials: "same-origin" });
      const { default: init, start } = await import("./filmcraft_web.js" + v);
      await init({ module_or_path: wasmPromise });
      window.filmcraftLoad.wasmMs = performance.now() - t0;
      await start("filmcraft_canvas");
      window.filmcraftLoad.readyMs = performance.now() - t0;
    } catch (e) {
      const text = String(e && e.stack || e);
      window.filmcraftLoad.error = String(e);
      if (!params.has("webgl") && !params.has("cpu") && /wgpu|webgpu|requestDevice|requestAdapter|GPUDevice|surface/i.test(text)) {
        params.set("webgl", "");
        location.replace(location.pathname + "?" + params.toString().replace(/=(&|$)/g, "$1") + location.hash);
      } else {
        const s = document.getElementById("status");
        if (s) { s.className = "err"; s.textContent = "Studio Editor could not initialize:\\n" + text; }
      }
      throw e;
    }
  </script>
</body>
</html>`;
}

function sanitizeFilename(raw) {
  const input = String(raw || '').trim();
  if (!input || input.includes('/') || input.includes('\\') || input.includes('\0')) {
    throw fail('Invalid project file name');
  }
  let clean = path.basename(input).replace(/[^\w.\- ]+/g, '_').trim();
  clean = clean.replace(/(?:\.(?:sf|fc)proj)+$/i, '.sfproj');
  if (!clean || clean.startsWith('.') || clean.includes('..') || clean.length > 120) {
    throw fail('Invalid project file name');
  }
  const ext = path.extname(clean).toLowerCase();
  if (!ALLOWED_STUDIO_EXTS.has(ext)) {
    throw fail(`Unsupported Studio file extension: ${ext || 'none'}`);
  }
  return clean;
}

function fileKind(ext) {
  if (ext === '.sfproj' || ext === '.fcproj') return 'project';
  if (ext === '.mp4' || ext === '.mov' || ext === '.webm') return 'video';
  if (ext === '.otio' || ext === '.edl' || ext === '.fcpxml') return 'interchange';
  if (ext === '.srt' || ext === '.vtt') return 'subtitles';
  return 'asset';
}

function describeJobFile(jobId, filePath, stat) {
  const name = path.basename(filePath);
  const ext = path.extname(name).toLowerCase();
  return {
    name,
    ext,
    kind: fileKind(ext),
    bytes: stat.size,
    updatedAt: stat.mtime.toISOString(),
    url: `/api/jobs/${jobId}/studio/files/${encodeURIComponent(name)}`,
  };
}

function cssHexToAss(input, fallback = '&H00FFFFFF&') {
  const m = String(input || '').trim().match(/^#([0-9a-f]{6})([0-9a-f]{2})?$/i);
  if (!m) return fallback;
  const rgb = m[1].toUpperCase();
  const rr = rgb.slice(0, 2);
  const gg = rgb.slice(2, 4);
  const bb = rgb.slice(4, 6);
  const alphaByte = m[2] ? 255 - parseInt(m[2], 16) : 0;
  const aa = Math.max(0, Math.min(255, alphaByte)).toString(16).padStart(2, '0').toUpperCase();
  return `&H${aa}${bb}${gg}${rr}&`;
}

function mapStudioAssFont(font) {
  const clean = String(font || '').toLowerCase();
  if (clean.includes('mono')) return 'Red Hat Mono';
  return 'Work Sans';
}

function buildStudioExportAss(cues = [], style = {}, width = 1080, height = 1920) {
  const alignCol = style.align === 'left' ? 1 : style.align === 'right' ? 3 : 2;
  const rowBase = style.anchor === 'top' ? 6 : style.anchor === 'middle' ? 3 : 0;
  const alignment = rowBase + alignCol;
  const marginV = Math.round(height * Math.max(0.04, Math.min(0.4, Number(style.margin ?? 0.14))));
  const marginH = Math.round(width * 0.06);
  const fontName = mapStudioAssFont(style.font);
  const fontSize = Math.max(28, Math.min(180, Math.round((Number(style.size) || 96) * (height / 1920))));
  const bold = /bold/i.test(String(style.fontStyle || '')) ? -1 : 0;
  const italic = /italic/i.test(String(style.fontStyle || '')) ? -1 : 0;
  const primary = cssHexToAss(style.color, '&H00FFFFFF&');
  const outlineCol = cssHexToAss(style.outlineColor, '&H00000000&');
  const backCol = cssHexToAss(style.backgroundColor, '&H33000000&');
  const borderStyle = style.background ? 3 : 1;
  const outline = style.background ? 0 : Math.max(0, Math.min(12, Math.round(Number(style.outline ?? 4))));
  const fmtTime = (sec) => {
    const cs = Math.max(0, Math.round(Number(sec || 0) * 100));
    const h = Math.floor(cs / 360000);
    const m = Math.floor((cs % 360000) / 6000);
    const s = Math.floor((cs % 6000) / 100);
    const c = cs % 100;
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(c).padStart(2, '0')}`;
  };
  const header = [
    '[Script Info]',
    'ScriptType: v4.00+',
    `PlayResX: ${width}`,
    `PlayResY: ${height}`,
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: Studio,${fontName},${fontSize},${primary},&H00FFFFFF&,${outlineCol},${backCol},${bold},${italic},0,0,100,100,0,0,${borderStyle},${outline},1,${alignment},${marginH},${marginH},${marginV},1`,
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ];
  const lines = cues
    .filter((c) => String(c?.text || '').trim() && Number(c?.endSec) > Number(c?.startSec))
    .map((c) => {
      const txt = String(c.text).trim().replace(/[{}]/g, '').replace(/\r?\n+/g, '\\N');
      return `Dialogue: 0,${fmtTime(c.startSec)},${fmtTime(c.endSec)},Studio,,0,0,0,,${txt}`;
    });
  return `${header.join('\n')}\n${lines.join('\n')}\n`;
}

export function studioEngineStatus(cacheRoot = path.join(ROOT, '.cache')) {
  const installDir = path.join(cacheRoot, 'studio-engine');
  const ready = isEngineReady(installDir);
  const manifest = readEngineManifest(installDir);
  let wasmBytes = 0;
  let wasmBrotliBytes = 0;
  let assetQuery = '';
  try {
    if (ready) {
      const customPath = ensureCustomStudioWasm(installDir) || path.join(installDir, STOCK_WASM_FILENAME);
      wasmBytes = fs.statSync(customPath).size;
      if (fs.existsSync(`${customPath}.br`)) {
        wasmBrotliBytes = fs.statSync(`${customPath}.br`).size;
      }
      assetQuery = resolveStudioAssetVersion(installDir).query;
    }
  } catch {
    wasmBytes = 0;
  }
  return {
    ready,
    version: manifest?.version || ENGINE_VERSION,
    license: 'MIT OR Apache-2.0',
    sha256: manifest?.sha256 || ENGINE_SHA256,
    installedAt: manifest?.installedAt || null,
    mountPath: '/studio-engine/',
    wasmBytes,
    wasmBrotliBytes,
    jsUrl: ready ? `/studio-engine/filmcraft_web.js${assetQuery}` : null,
    wasmUrl: ready ? `/studio-engine/filmcraft_web_bg.wasm${assetQuery}` : null,
  };
}

export function registerStudioEngineRoutes(app, { store, posting, cacheRoot = path.join(ROOT, '.cache') } = {}) {
  const getJob = (id) => {
    try {
      return store.get(id);
    } catch (error) {
      throw fail(error.message, 404);
    }
  };

  app.use('/studio-engine', (req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return res.status(405).json({ error: 'Method not allowed' });
    }
    const rawPath = req.originalUrl.split('?')[0];
    if (rawPath === '/studio-engine') {
      const q = req.originalUrl.includes('?') ? req.originalUrl.slice(req.originalUrl.indexOf('?')) : '';
      return res.redirect(302, `/studio-engine/${q}`);
    }

    let decoded;
    try {
      decoded = decodeURIComponent(req.path || '/');
    } catch {
      return res.status(400).send('Bad path');
    }
    if (decoded.includes('\0') || decoded.includes('\\')) {
      return res.status(400).send('Bad path');
    }

    let rel = decoded.replace(/^\/+/, '');
    if (!rel) rel = 'index.html';
    const segments = rel.split('/').filter(Boolean);
    if (!segments.length || segments.some((s) => s === '.' || s === '..' || s.startsWith('.'))) {
      return res.status(404).send('Not found');
    }

    const installRoot = path.resolve(cacheRoot, 'studio-engine');
    let resolved = path.resolve(installRoot, ...segments);
    if (!resolved.startsWith(installRoot + path.sep)) {
      return res.status(403).send('Forbidden');
    }

    if (rel === STOCK_WASM_FILENAME) {
      const customResolved = ensureCustomStudioWasm(installRoot);
      if (customResolved) {
        resolved = customResolved;
      }
    }

    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
      if (rel === 'index.html') {
        return res
          .status(503)
          .type('text/plain; charset=utf-8')
          .set('Cache-Control', 'no-store')
          .send('Studio Editor WASM engine is not installed yet. Run npm run setup:studio.');
      }
      return res.status(404).send('Not found');
    }

    if (rel === 'index.html') {
      const { buildHash, customTag } = resolveStudioAssetVersion(installRoot);
      const wrapped = buildWhiteLabeledHtml(buildHash, customTag);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      return res.send(wrapped);
    }

    const ext = path.extname(resolved).toLowerCase();
    const contentType = MIME_BY_EXT.get(ext) || 'text/plain; charset=utf-8';
    const isImmutable = ext === '.wasm' || ext === '.js' || ext === '.mjs';
    const cacheControl = isImmutable ? 'public, max-age=31536000, immutable' : 'public, max-age=3600';

    let fileToSend = resolved;
    let contentEncoding = null;
    if (isImmutable && !req.headers.range) {
      const acceptEnc = String(req.headers['accept-encoding'] || '').toLowerCase();
      if (acceptEnc.includes('br') && fs.existsSync(`${resolved}.br`)) {
        fileToSend = `${resolved}.br`;
        contentEncoding = 'br';
      } else if (acceptEnc.includes('gzip') && fs.existsSync(`${resolved}.gz`)) {
        fileToSend = `${resolved}.gz`;
        contentEncoding = 'gzip';
      }
    }

    res.setHeader('Content-Type', contentType);
    if (isImmutable) res.setHeader('Vary', 'Accept-Encoding');
    if (contentEncoding) res.setHeader('Content-Encoding', contentEncoding);
    res.setHeader('Cache-Control', cacheControl);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    return res.sendFile(fileToSend, { dotfiles: 'allow', cacheControl: false });
  });

  app.get('/api/studio-engine/status', (req, res) => {
    res.json(studioEngineStatus(cacheRoot));
  });

  app.post('/api/studio-engine/setup', async (req, res) => {
    await installStudioEngine({ cacheRoot, force: req.body?.force === true });
    res.json(studioEngineStatus(cacheRoot));
  });

  app.get('/api/jobs/:id/studio/files', (req, res) => {
    const job = getJob(req.params.id);
    const dir = path.join(store.folder(job.id), 'studio');
    if (!fs.existsSync(dir)) return res.json({ files: [] });
    const files = fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
      .map((entry) => {
        const full = path.join(dir, entry.name);
        return describeJobFile(job.id, full, fs.statSync(full));
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    res.json({ files });
  });

  app.get('/api/jobs/:id/studio/files/:name', (req, res) => {
    const job = getJob(req.params.id);
    const name = sanitizeFilename(req.params.name);
    const file = path.join(store.folder(job.id), 'studio', name);
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
      throw fail('Saved Studio file not found', 404);
    }
    res.set('Cache-Control', 'no-store');
    if (req.query.download === '1') return res.download(file, name, { dotfiles: 'allow' });
    return res.sendFile(file, { dotfiles: 'allow' });
  });

  app.delete('/api/jobs/:id/studio/files/:name', (req, res) => {
    const job = getJob(req.params.id);
    const name = sanitizeFilename(req.params.name);
    const file = path.join(store.folder(job.id), 'studio', name);
    if (!fs.existsSync(file)) throw fail('Saved Studio file not found', 404);
    fs.rmSync(file, { force: true });
    res.json({ ok: true });
  });

  const rawSaveParser = express.raw({ type: '*/*', limit: '256mb' });
  app.post('/api/jobs/:id/studio/save', rawSaveParser, (req, res) => {
    const job = getJob(req.params.id);
    const rawName = req.query.name || req.get('x-studio-filename') || `project-${job.id.slice(0, 8)}.sfproj`;
    const name = sanitizeFilename(rawName);
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    if (!body.length) throw fail('Project save payload is empty');

    const dir = path.join(store.folder(job.id), 'studio');
    fs.mkdirSync(dir, { recursive: true });
    const target = path.join(dir, name);
    const tmp = `${target}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, body);
    fs.renameSync(tmp, target);
    const savedStat = fs.statSync(target);
    const saved = describeJobFile(job.id, target, savedStat);

    let adopted = false;
    let updatedJob = null;
    if (req.query.adopt === '1' && typeof req.query.clipId === 'string' && saved.ext === '.mp4') {
      const clip = job.clips?.find((c) => c.id === req.query.clipId);
      if (!clip) throw fail('Clip not found', 404);
      const exportsDir = path.join(store.folder(job.id), 'exports');
      fs.mkdirSync(exportsDir, { recursive: true });
      fs.copyFileSync(target, path.join(exportsDir, `${clip.id}.mp4`));
      const nextExports = Array.isArray(job.exports) ? [...job.exports] : [];
      if (!nextExports.some((e) => e.clipId === clip.id)) {
        nextExports.push({ clipId: clip.id, filename: `${clip.id}.mp4`, size: savedStat.size });
      }
      const nextClips = job.clips.map((c) => (c.id === clip.id ? { ...c, dirty: false } : c));
      updatedJob = store.update(job.id, { exports: nextExports, clips: nextClips });
      adopted = true;
    }

    let savedTo = null;
    try {
      savedTo = mirrorToSaveFolder(target, name, store.root);
    } catch {
      savedTo = null;
    }

    res.status(201).json({
      file: saved,
      adopted,
      savedTo,
      ...(updatedJob ? { job: publicJob(updatedJob) } : {}),
    });
  });

  app.post('/api/studio/save-local', rawSaveParser, (req, res) => {
    const name = sanitizeFilename(req.query.name || req.get('x-studio-filename') || 'studio-project.sfproj');
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    if (!body.length) throw fail('Project save payload is empty');
    const { defaultSaveDir } = loadAppSettings(store.root);
    fs.mkdirSync(defaultSaveDir, { recursive: true });
    const target = path.join(defaultSaveDir, name);
    const tmp = `${target}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, body);
    fs.renameSync(tmp, target);
    res.status(201).json({
      file: { name, bytes: body.length },
      savedTo: target,
    });
  });

  app.post('/api/jobs/:id/studio/files/:name/posting', async (req, res) => {
    if (!posting) throw fail('Posting queue unavailable', 503);
    const job = getJob(req.params.id);
    const name = sanitizeFilename(req.params.name);
    const file = path.join(store.folder(job.id), 'studio', name);
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
      throw fail('Saved Studio file not found', 404);
    }
    if (path.extname(name).toLowerCase() !== '.mp4') {
      throw fail('Export an MP4 before adding to Posting Calendar');
    }
    const media = await probe(file);
    const baseTitle = path.basename(name, '.mp4').replace(/[-_]+/g, ' ').trim();
    const post = posting.create(file, media, {
      format: req.body?.format || 'auto',
      label: req.body?.label || `Studio · ${baseTitle}`,
      metadata: {
        title: req.body?.title || baseTitle || job.title || 'Studio Export',
        description: req.body?.description || '',
        tags: Array.isArray(req.body?.tags) ? req.body.tags : [],
      },
      source: req.body?.clipId ? { jobId: job.id, clipId: String(req.body.clipId) } : undefined,
    });
    res.status(201).json(posting.public(post));
  });

  app.get('/api/jobs/:id/clips/:clipId/srt', (req, res) => {
    const job = getJob(req.params.id);
    const clip = job.clips?.find((c) => c.id === req.params.clipId);
    if (!clip) throw fail('Clip not found', 404);

    const folder = store.folder(job.id);
    const transcriptFile = path.join(folder, 'transcript.json');
    let words = [];
    if (fs.existsSync(transcriptFile)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(transcriptFile, 'utf8'));
        words = Array.isArray(parsed.words) ? parsed.words : [];
      } catch {
        words = [];
      }
    }

    const clipped = words
      .map((w, i) => ({
        start: Math.max(0, Number(w.start) - clip.start),
        end: Math.min(Math.max(0, clip.end - clip.start), Number(w.end) - clip.start),
        text: String(clip.wordEdits?.[i] ?? w.text ?? '').trim(),
      }))
      .filter((w) => w.text && w.end > 0 && w.start < clip.end - clip.start && w.end > w.start);

    const styleId = typeof req.query.style === 'string' ? req.query.style.trim() : '';
    const stylePreset = styleId && CAPTION_STYLES[styleId] ? CAPTION_STYLES[styleId] : null;
    const formatWords = (list) => {
      if (!stylePreset) return makeSrt(list);
      const stamp = (t) => {
        const n = Math.round(t * 1000);
        return `${String(Math.floor(n / 3600000)).padStart(2, '0')}:${String(Math.floor(n / 60000) % 60).padStart(2, '0')}:${String(Math.floor(n / 1000) % 60).padStart(2, '0')},${String(n % 1000).padStart(3, '0')}`;
      };
      const kase = stylePreset.case || (stylePreset.uppercase ? 'upper' : 'none');
      const applyCase = (s) => (kase === 'upper' ? s.toUpperCase() : kase === 'lower' ? s.toLowerCase() : s);
      return groupWords(list, {
        maxWords: stylePreset.maxWords,
        maxChars: stylePreset.maxChars,
        pairing: stylePreset.pairing,
      })
        .map((g, i) => `${i + 1}\n${stamp(g[0].start)} --> ${stamp(g.at(-1).end)}\n${applyCase(g.map((w) => w.text).join(' '))}\n`)
        .join('\n');
    };

    let srt = clipped.length ? formatWords(clipped) : '';
    if (!srt) {
      const exportedSrt = path.join(folder, 'exports', `${clip.id}.srt`);
      if (fs.existsSync(exportedSrt)) srt = fs.readFileSync(exportedSrt, 'utf8');
    }
    if (!srt) throw fail('No timed captions exist for this clip yet', 404);

    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.send(srt);
  });

  app.get('/api/jobs/:id/clips/:clipId/clean-video', async (req, res) => {
    const job = getJob(req.params.id);
    const clip = job.clips?.find((c) => c.id === req.params.clipId);
    if (!clip) throw fail('Clip not found', 404);
    if (!job.sourcePath || !fs.existsSync(job.sourcePath)) {
      throw fail('Source video not available for clean clip extraction', 404);
    }
    const start = Math.max(0, Number(clip.start) || 0);
    const end = Math.max(start + 0.25, Number(clip.end) || start + 1);
    const studioDir = path.join(store.folder(job.id), 'studio');
    fs.mkdirSync(studioDir, { recursive: true });
    const cacheName = `clean-v2-${clip.id.replace(/[^\w-]+/g, '_')}-${start.toFixed(2)}-${end.toFixed(2)}.mp4`;
    const cachedFile = path.join(studioDir, cacheName);
    if (!fs.existsSync(cachedFile) || fs.statSync(cachedFile).size < 1024) {
      const tmp = `${cachedFile}.${Date.now()}.tmp.mp4`;
      try {
        await encodeWithFallback(
          async (vArgs) => {
            if (fs.existsSync(tmp)) fs.rmSync(tmp, { force: true });
            await run('ffmpeg', [
              '-hide_banner',
              '-nostdin',
              '-v',
              'error',
              '-y',
              '-ss',
              String(start),
              '-to',
              String(end),
              '-i',
              job.sourcePath,
              '-vf',
              'fps=30',
              ...vArgs,
              '-c:a',
              'aac',
              '-b:a',
              '128k',
              '-movflags',
              '+faststart',
              tmp,
            ]);
          },
          { fast: true, crf: 23, maxrate: '4.5M', bufsize: '9M' },
        );
        fs.renameSync(tmp, cachedFile);
      } catch (err) {
        fs.rmSync(tmp, { force: true });
        throw fail(err?.message || 'Unable to trim clean clip video', 500);
      }
    }
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    return res.sendFile(cachedFile, { dotfiles: 'allow' });
  });

  app.post('/api/jobs/:id/studio/export', async (req, res) => {
    const t0 = performance.now();
    const job = getJob(req.params.id);
    const clipId = typeof req.body?.clipId === 'string' ? req.body.clipId : '';
    const clip = clipId ? job.clips?.find((c) => c.id === clipId) : null;
    if (clipId && !clip) throw fail('Clip not found', 404);

    const rawName = String(req.body?.filename || `${clip?.title || job.title || 'studio-edit'}.mp4`).replace(
      /\.[a-z0-9]+$/i,
      '.mp4',
    );
    const name = sanitizeFilename(rawName.endsWith('.mp4') ? rawName : `${rawName}.mp4`);
    const width = Math.max(320, Math.min(3840, Math.round(Number(req.body?.width) || 1080) & ~1));
    const height = Math.max(320, Math.min(3840, Math.round(Number(req.body?.height) || 1920) & ~1));
    const cues = Array.isArray(req.body?.cues) ? req.body.cues : [];
    const style = req.body?.style && typeof req.body.style === 'object' ? req.body.style : {};

    const hasSource = Boolean(job.sourcePath && fs.existsSync(job.sourcePath));
    const fallbackExport =
      !hasSource && clipId ? path.join(store.folder(job.id), 'exports', `${clipId}.mp4`) : null;
    const inputPath = hasSource
      ? job.sourcePath
      : fallbackExport && fs.existsSync(fallbackExport)
        ? fallbackExport
        : null;
    if (!inputPath) {
      throw fail('Source video or clip export not available for Studio render', 404);
    }

    const studioDir = path.join(store.folder(job.id), 'studio');
    fs.mkdirSync(studioDir, { recursive: true });
    const target = path.join(studioDir, name);
    const tmpOut = `${target}.${Date.now()}.tmp.mp4`;
    const assName = `.studio-export-${Date.now()}.ass`;
    const assPath = path.join(studioDir, assName);
    const hasCues = cues.some((c) => String(c?.text || '').trim() && Number(c?.endSec) > Number(c?.startSec));
    if (hasCues) {
      fs.writeFileSync(assPath, buildStudioExportAss(cues, style, width, height), 'utf8');
    }

    const fontsRel = path.relative(studioDir, path.join(ROOT, 'assets', 'fonts')).replace(/\\/g, '/');
    const bgW = width >= height ? 320 : 270;
    const bgH = width >= height ? 180 : 480;
    const assStep = hasCues ? `,ass=filename=${assName}:fontsdir=${fontsRel}` : '';
    const filterComplex = `[0:v]fps=30,split=2[bg][fg];[bg]scale=${bgW}:${bgH}:force_original_aspect_ratio=increase,crop=${bgW}:${bgH},boxblur=6:2,scale=${width}:${height}:flags=fast_bilinear[b];[fg]scale=${width}:${height}:force_original_aspect_ratio=decrease[f];[b][f]overlay=(W-w)/2:(H-h)/2,setsar=1${assStep},format=yuv420p[v]`;

    const inputArgs = [];
    if (hasSource && clip) {
      const start = Math.max(0, Number(clip.start) || 0);
      const end = Math.max(start + 0.25, Number(clip.end) || start + 1);
      inputArgs.push('-ss', String(start), '-to', String(end));
    }
    inputArgs.push('-i', inputPath);

    try {
      await encodeWithFallback(
        async (vArgs) => {
          if (fs.existsSync(tmpOut)) fs.rmSync(tmpOut, { force: true });
          await run(
            'ffmpeg',
            [
              '-hide_banner',
              '-nostdin',
              '-v',
              'error',
              '-y',
              ...inputArgs,
              '-filter_complex',
              filterComplex,
              '-map',
              '[v]',
              '-map',
              '0:a?',
              ...vArgs,
              '-c:a',
              'aac',
              '-b:a',
              '160k',
              '-ar',
              '48000',
              '-ac',
              '2',
              '-movflags',
              '+faststart',
              tmpOut,
            ],
            { cwd: studioDir },
          );
        },
        { crf: 20, maxrate: '6M', bufsize: '12M' },
      );
      await probe(tmpOut);
      fs.renameSync(tmpOut, target);
    } catch (err) {
      fs.rmSync(tmpOut, { force: true });
      throw fail(err?.message || 'Studio export failed', 500);
    } finally {
      fs.rmSync(assPath, { force: true });
    }

    const stat = fs.statSync(target);
    const file = describeJobFile(job.id, target, stat);
    let adopted = false;
    let updatedJob = null;
    if (clip) {
      const exportsDir = path.join(store.folder(job.id), 'exports');
      fs.mkdirSync(exportsDir, { recursive: true });
      fs.copyFileSync(target, path.join(exportsDir, `${clip.id}.mp4`));
      const nextExports = Array.isArray(job.exports) ? [...job.exports] : [];
      if (!nextExports.some((e) => e.clipId === clip.id)) {
        nextExports.push({ clipId: clip.id, filename: `${clip.id}.mp4`, size: stat.size });
      }
      const nextClips = job.clips.map((c) => (c.id === clip.id ? { ...c, dirty: false } : c));
      updatedJob = store.update(job.id, { exports: nextExports, clips: nextClips });
      adopted = true;
    }

    let savedTo = null;
    try {
      savedTo = mirrorToSaveFolder(target, name, store.root);
    } catch {
      savedTo = null;
    }

    res.status(201).json({
      file,
      adopted,
      savedTo,
      ms: Math.round(performance.now() - t0),
      ...(updatedJob ? { job: publicJob(updatedJob) } : {}),
    });
  });
}
