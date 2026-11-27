import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { ROOT } from '../server/config.mjs';
import {
  buildCustomStudioWasm,
  CUSTOM_WASM_FILENAME,
  STOCK_WASM_FILENAME,
} from './customize-studio-wasm.mjs';

export const ENGINE_VERSION = '0.20.1';
export const ENGINE_URL = `https://github.com/storytold/filmcraft/releases/download/v${ENGINE_VERSION}/filmcraft-web-${ENGINE_VERSION}.zip`;
export const ENGINE_SHA256 = '1cf3072e3f3b6535fcd024d6f6ab2a16cf7776345d868037dc630de0ad0dbbb8';
export const ENGINE_ARCHIVE_NAME = `studio-engine-${ENGINE_VERSION}.zip`;
export const REQUIRED_ENGINE_FILES = [
  'index.html',
  'filmcraft_web.js',
  'filmcraft_web_bg.wasm',
  'audio-worklet.js',
  'LICENSE-MIT',
  'LICENSE-APACHE',
  'NOTICE',
];

function sha256File(filePath) {
  const hash = createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex').toLowerCase();
}

function findEocdOffset(buf) {
  const minOffset = Math.max(0, buf.length - 65557);
  for (let i = buf.length - 22; i >= minOffset; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      const commentLen = buf.readUInt16LE(i + 20);
      if (i + 22 + commentLen === buf.length) return i;
    }
  }
  throw new Error('Invalid archive: End of Central Directory not found');
}

function safeEntryPath(targetRoot, rawName) {
  const normalized = rawName.replaceAll('\\', '/');
  if (!normalized || normalized.startsWith('/') || /^[a-zA-Z]:/.test(normalized)) {
    throw new Error(`Unsafe archive entry path: ${rawName}`);
  }
  const parts = normalized.split('/').filter(Boolean);
  if (parts.some((p) => p === '.' || p === '..')) {
    throw new Error(`Unsafe archive traversal entry: ${rawName}`);
  }
  const dest = path.resolve(targetRoot, ...parts);
  const rootResolved = path.resolve(targetRoot);
  if (dest !== rootResolved && !dest.startsWith(rootResolved + path.sep)) {
    throw new Error(`Archive entry escapes target directory: ${rawName}`);
  }
  return dest;
}

/** Extract a ZIP Buffer safely into destDir (supports Store & Deflate with Zip-Slip prevention). */
export function extractZipBuffer(buf, destDir, { stripTopDir = false } = {}) {
  const eocdOffset = findEocdOffset(buf);
  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);
  const entries = [];
  let cursor = cdOffset;

  for (let idx = 0; idx < totalEntries; idx++) {
    if (buf.readUInt32LE(cursor) !== 0x02014b50) {
      throw new Error(`Invalid Central Directory header at offset ${cursor}`);
    }
    const method = buf.readUInt16LE(cursor + 10);
    const compressedSize = buf.readUInt32LE(cursor + 20);
    const uncompressedSize = buf.readUInt32LE(cursor + 24);
    const nameLen = buf.readUInt16LE(cursor + 28);
    const extraLen = buf.readUInt16LE(cursor + 30);
    const commentLen = buf.readUInt16LE(cursor + 32);
    const externalAttr = buf.readUInt32LE(cursor + 38);
    const localOffset = buf.readUInt32LE(cursor + 42);
    const name = buf.toString('utf8', cursor + 46, cursor + 46 + nameLen);
    cursor += 46 + nameLen + extraLen + commentLen;
    entries.push({ name, method, compressedSize, uncompressedSize, externalAttr, localOffset });
  }

  let topPrefix = '';
  if (stripTopDir) {
    const fileNames = entries.filter((e) => !e.name.endsWith('/')).map((e) => e.name.replaceAll('\\', '/'));
    const roots = new Set(fileNames.map((n) => (n.includes('/') ? n.split('/')[0] : '')));
    if (roots.size === 1) {
      const onlyRoot = [...roots][0];
      if (onlyRoot) topPrefix = `${onlyRoot}/`;
    }
  }

  const extracted = [];
  fs.mkdirSync(destDir, { recursive: true });

  for (const entry of entries) {
    const isSymlink = ((entry.externalAttr >>> 16) & 0o170000) === 0o120000;
    if (isSymlink) {
      throw new Error(`Refusing symlink archive entry: ${entry.name}`);
    }
    let relName = entry.name.replaceAll('\\', '/');
    if (topPrefix && relName.startsWith(topPrefix)) {
      relName = relName.slice(topPrefix.length);
      if (!relName) continue;
    }
    if (relName.endsWith('/')) {
      fs.mkdirSync(safeEntryPath(destDir, relName), { recursive: true });
      continue;
    }

    if (buf.readUInt32LE(entry.localOffset) !== 0x04034b50) {
      throw new Error(`Invalid Local File header for ${entry.name}`);
    }
    const localNameLen = buf.readUInt16LE(entry.localOffset + 26);
    const localExtraLen = buf.readUInt16LE(entry.localOffset + 28);
    const dataStart = entry.localOffset + 30 + localNameLen + localExtraLen;
    const compressedSlice = buf.subarray(dataStart, dataStart + entry.compressedSize);

    let out;
    if (entry.method === 0) out = compressedSlice;
    else if (entry.method === 8) out = zlib.inflateRawSync(compressedSlice);
    else throw new Error(`Unsupported compression method ${entry.method}`);

    if (out.length !== entry.uncompressedSize) {
      throw new Error(`Size mismatch extracting ${entry.name}`);
    }

    const outPath = safeEntryPath(destDir, relName);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, out);
    extracted.push({ name: relName, bytes: out.length });
  }
  return extracted;
}

export function readEngineManifest(installDir) {
  const manifestPath = path.join(installDir, '.studio-engine-manifest.json');
  if (!fs.existsSync(manifestPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  } catch {
    return null;
  }
}

export function isEngineReady(installDir) {
  if (!fs.existsSync(installDir)) return false;
  return REQUIRED_ENGINE_FILES.every((rel) => fs.existsSync(path.join(installDir, rel)));
}

export async function installStudioEngine({
  cacheRoot = path.join(ROOT, '.cache'),
  url = ENGINE_URL,
  expectedSha256 = ENGINE_SHA256,
  force = false,
  fetchImpl = fetch,
} = {}) {
  const installDir = path.join(cacheRoot, 'studio-engine');
  const zipPath = path.join(cacheRoot, ENGINE_ARCHIVE_NAME);

  if (!force && isEngineReady(installDir)) {
    const existing = readEngineManifest(installDir);
    if (existing?.version === ENGINE_VERSION && existing?.sha256 === expectedSha256) {
      const stockWasm = path.join(installDir, STOCK_WASM_FILENAME);
      const customWasm = path.join(installDir, CUSTOM_WASM_FILENAME);
      if (!fs.existsSync(customWasm)) {
        buildCustomStudioWasm(stockWasm, customWasm);
      }
      return { ...existing, installDir, cached: true };
    }
  }

  fs.mkdirSync(cacheRoot, { recursive: true });

  let needDownload = !fs.existsSync(zipPath);
  if (!needDownload) {
    const hash = sha256File(zipPath);
    if (expectedSha256 && hash !== expectedSha256.toLowerCase()) {
      needDownload = true;
    }
  }

  if (needDownload) {
    const response = await fetchImpl(url, { redirect: 'follow' });
    if (!response.ok) {
      throw new Error(`Failed to download Studio WASM engine v${ENGINE_VERSION}: HTTP ${response.status}`);
    }
    const arrayBuffer = await response.arrayBuffer();
    const tmpZip = `${zipPath}.part`;
    fs.writeFileSync(tmpZip, Buffer.from(arrayBuffer));
    const hash = sha256File(tmpZip);
    if (expectedSha256 && hash !== expectedSha256.toLowerCase()) {
      fs.rmSync(tmpZip, { force: true });
      throw new Error(`SHA-256 mismatch for engine archive: expected ${expectedSha256}, got ${hash}`);
    }
    fs.renameSync(tmpZip, zipPath);
  }

  const zipBuf = fs.readFileSync(zipPath);
  const actualSha = createHash('sha256').update(zipBuf).digest('hex').toLowerCase();
  if (expectedSha256 && actualSha !== expectedSha256.toLowerCase()) {
    throw new Error(`SHA-256 verification failed for ${zipPath}`);
  }

  const stagingDir = path.join(cacheRoot, `.studio-engine-staging-${Date.now()}`);
  try {
    const files = extractZipBuffer(zipBuf, stagingDir, { stripTopDir: true });
    if (!isEngineReady(stagingDir)) {
      throw new Error('Extracted Studio engine archive is missing required runtime files');
    }
    const manifest = {
      version: ENGINE_VERSION,
      license: 'MIT OR Apache-2.0',
      sha256: actualSha,
      installedAt: new Date().toISOString(),
      files,
    };
    fs.writeFileSync(path.join(stagingDir, '.studio-engine-manifest.json'), JSON.stringify(manifest, null, 2));
    fs.rmSync(installDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    fs.renameSync(stagingDir, installDir);
    buildCustomStudioWasm(
      path.join(installDir, STOCK_WASM_FILENAME),
      path.join(installDir, CUSTOM_WASM_FILENAME),
    );
    return { ...manifest, installDir, cached: false };
  } finally {
    fs.rmSync(stagingDir, { recursive: true, force: true });
  }
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const force = process.argv.includes('--force');
  try {
    const result = await installStudioEngine({ force });
    console.log(
      `ShotFrame Studio WASM engine v${result.version} ready at ${result.installDir} (${result.files.length} files, sha256=${result.sha256.slice(0, 12)}…, cached=${result.cached})`,
    );
  } catch (error) {
    console.error(`Studio engine setup failed: ${error.message}`);
    process.exitCode = 1;
  }
}
