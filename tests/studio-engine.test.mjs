import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import express from 'express';
import { JobStore } from '../server/jobs.mjs';
import { JobQueue } from '../server/queue.mjs';
import { PostingQueue } from '../server/posting.mjs';
import { createApp } from '../server/app.mjs';
import { run } from '../server/process.mjs';
import { extractZipBuffer, ENGINE_VERSION } from '../scripts/setup-studio-engine.mjs';
import { registerStudioEngineRoutes, studioEngineStatus } from '../server/studio-engine.mjs';
import {
  detectVideoEncoder,
  encodeWithFallback,
  mapConcurrent,
  resetEncoderCache,
} from '../server/encoder.mjs';

function buildTestZip(entries) {
  const localChunks = [];
  const centralChunks = [];
  let offset = 0;

  for (const { name, data, compress = false } of entries) {
    const nameBuf = Buffer.from(name, 'utf8');
    const raw = Buffer.from(data);
    const payload = compress ? zlib.deflateRawSync(raw) : raw;
    const method = compress ? 8 : 0;

    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(payload.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    nameBuf.copy(local, 30);
    localChunks.push(local, payload);

    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(payload.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    nameBuf.copy(central, 46);
    centralChunks.push(central);

    offset += local.length + payload.length;
  }

  const centralBuf = Buffer.concat(centralChunks);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...localChunks, centralBuf, eocd]);
}

async function startStudioServer(t, { cacheRoot, store, posting }) {
  const app = express();
  app.use(express.json({ limit: '2mb' }));
  registerStudioEngineRoutes(app, { store, posting, cacheRoot });
  app.use((error, _req, res, _next) => {
    res.status(error.status || 400).json({ error: error.message });
  });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  t.after(() => server.close());
  return `http://127.0.0.1:${server.address().port}`;
}

test('extractZipBuffer prevents path traversal and strips single top-level wrapper folder', (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-zip-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

  const evil = buildTestZip([{ name: '../../escape.txt', data: 'nope' }]);
  assert.throws(() => extractZipBuffer(evil, path.join(tmp, 'evil')), /Unsafe archive/);

  const good = buildTestZip([
    { name: 'pkg-1.0/index.html', data: '<!doctype html>', compress: true },
    { name: 'pkg-1.0/audio-worklet.js', data: 'export {}' },
  ]);
  const extracted = extractZipBuffer(good, path.join(tmp, 'ok'), { stripTopDir: true });
  assert.equal(extracted.length, 2);
  assert.equal(fs.readFileSync(path.join(tmp, 'ok', 'index.html'), 'utf8'), '<!doctype html>');
});

test('Studio WASM runtime is installed and served under white-labeled /studio-engine/ with valid MIME headers', async (t) => {
  const status = studioEngineStatus();
  assert.equal(status.ready, true, 'Studio WASM runtime must be installed in .cache/studio-engine');
  assert.equal(status.version, ENGINE_VERSION);
  assert.ok(status.wasmBytes > 10_000_000);
  assert.match(status.jsUrl || '', /^\/studio-engine\/filmcraft_web\.js\?v=/);
  assert.match(status.wasmUrl || '', /^\/studio-engine\/filmcraft_web_bg\.wasm\?v=/);

  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-se-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const store = new JobStore(path.join(root, 'jobs'));
  const baseUrl = await startStudioServer(t, { store });

  const redir = await fetch(`${baseUrl}/studio-engine?host=parent`, { redirect: 'manual' });
  assert.equal(redir.status, 302);
  assert.equal(redir.headers.get('location'), '/studio-engine/?host=parent');

  const htmlRes = await fetch(`${baseUrl}/studio-engine/?host=parent`);
  assert.equal(htmlRes.status, 200);
  const html = await htmlRes.text();
  assert.match(html, /<title>ShotFrame<\/title>/);
  assert.doesNotMatch(html, /Loading FilmCraft/);
  assert.equal(htmlRes.headers.get('cache-control'), 'no-cache');

  const wasmRes = await fetch(`${baseUrl}/studio-engine/filmcraft_web_bg.wasm`);
  assert.equal(wasmRes.status, 200);
  assert.equal(wasmRes.headers.get('content-type'), 'application/wasm');
  assert.match(wasmRes.headers.get('cache-control') || '', /immutable/);
  const wasmBuf = Buffer.from(await wasmRes.arrayBuffer());
  assert.doesNotThrow(() => new WebAssembly.Module(wasmBuf));
  const wasmUtf8 = wasmBuf.toString('utf8');
  for (const forbidden of [
    'https://discord.gg/artcraft',
    'https://getartcraft.com',
    'Join the ArtCraft Discord',
    'FilmCraft on getartcraft.com',
    'FilmCraft on GitHub',
    'ArtCraft Website',
    'Untitled.fcproj',
  ]) {
    assert.equal(wasmUtf8.includes(forbidden), false, `Custom WASM still contains forbidden string: ${forbidden}`);
  }

  const dotfile = await fetch(`${baseUrl}/studio-engine/.studio-engine-manifest.json`);
  assert.equal(dotfile.status, 404);
});

test('Studio bridge persists .sfproj files, adopts rendered MP4 exports, posts to calendar, and generates SRT subtitles', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-bridge-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const store = new JobStore(path.join(root, 'jobs'));
  const posting = new PostingQueue({
    root: path.join(root, 'posting'),
    youtube: { status: () => ({ connected: false }) },
  });

  const job = store.create({ type: 'upload', name: 'stream.mp4' }, {});
  store.update(job.id, {
    title: 'Arena Session',
    clips: [
      {
        id: 'clip-1',
        start: 10,
        end: 16,
        title: 'Clutch Play',
        hook: 'WATCH THIS',
        score: 90,
        reasons: [],
        kept: true,
        dirty: true,
        wordEdits: { 1: 'AMAZING' },
        settings: { outputFormat: 'shorts' },
      },
    ],
  });

  const words = [
    { start: 9.2, end: 9.6, text: 'outside' },
    { start: 10.5, end: 11.0, text: 'dude' },
    { start: 11.1, end: 11.5, text: 'look' },
  ];
  fs.writeFileSync(path.join(store.folder(job.id), 'transcript.json'), JSON.stringify({ words }));

  const baseUrl = await startStudioServer(t, {
    cacheRoot: path.join(root, 'empty-cache'),
    store,
    posting,
  });

  const srt = await fetch(`${baseUrl}/api/jobs/${job.id}/clips/clip-1/srt`).then((r) => r.text());
  assert.match(srt, /00:00:00,500 -->/);
  assert.match(srt, /AMAZING/);

  const projBytes = Buffer.from('{"studioProject":true}');
  const saveProj = await fetch(`${baseUrl}/api/jobs/${job.id}/studio/save?name=Untitled.fcproj`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: projBytes,
  });
  assert.equal(saveProj.status, 201);
  const saveJson = await saveProj.json();
  assert.equal(saveJson.file.name, 'Untitled.sfproj');

  const sampleMp4 = path.join(root, 'clip.mp4');
  await run('ffmpeg', [
    '-v', 'error', '-y',
    '-f', 'lavfi', '-i', 'testsrc2=size=360x640:rate=30:duration=1.5',
    '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000:duration=1.5',
    '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-c:a', 'aac', '-shortest',
    sampleMp4,
  ]);
  const saveMp4 = await fetch(
    `${baseUrl}/api/jobs/${job.id}/studio/save?name=studio-final.mp4&adopt=1&clipId=clip-1`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: fs.readFileSync(sampleMp4),
    },
  );
  assert.equal(saveMp4.status, 201);
  const mp4Data = await saveMp4.json();
  assert.equal(mp4Data.adopted, true);
  assert.equal(mp4Data.job.clips[0].dirty, false);

  const postRes = await fetch(`${baseUrl}/api/jobs/${job.id}/studio/files/studio-final.mp4/posting`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ clipId: 'clip-1', title: 'Studio Final Edit' }),
  });
  assert.equal(postRes.status, 201);
  const createdPost = await postRes.json();
  assert.equal(createdPost.format, 'shorts');
  assert.equal(createdPost.metadata.title, 'Studio Final Edit');
});

test('Default save folder defaults to Downloads, validates updates, and mirrors saved Studio files', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-savefolder-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const store = new JobStore(path.join(root, 'jobs'));
  const queue = new JobQueue(store);
  const app = createApp({ store, queue, cacheRoot: path.join(root, 'empty') });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  t.after(() => {
    app.locals.posting.stop();
    app.locals.automation.shutdown();
    server.close();
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const initial = await fetch(`${baseUrl}/api/settings`).then((r) => r.json());
  assert.equal(initial.defaultSaveDir, path.join(os.homedir(), 'Downloads'));
  assert.equal(initial.systemDownloadsDir, path.join(os.homedir(), 'Downloads'));

  const blockingFile = path.join(root, 'not-a-folder.txt');
  fs.writeFileSync(blockingFile, 'x');
  const badRes = await fetch(`${baseUrl}/api/settings`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ defaultSaveDir: blockingFile }),
  });
  assert.equal(badRes.status, 400);

  const customDir = path.join(root, 'edited-outputs');
  const updateRes = await fetch(`${baseUrl}/api/settings`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ defaultSaveDir: customDir }),
  });
  assert.equal(updateRes.status, 200);
  const updated = await updateRes.json();
  assert.equal(updated.defaultSaveDir, customDir);
  assert.ok(fs.existsSync(customDir));

  const job = store.create({ type: 'upload', name: 'stream.mp4' }, {});
  const projPayload = Buffer.from('{"customSavedProject":true}');
  const saveProj = await fetch(`${baseUrl}/api/jobs/${job.id}/studio/save?name=custom-edit.sfproj`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: projPayload,
  });
  assert.equal(saveProj.status, 201);
  const saveJson = await saveProj.json();
  assert.equal(saveJson.savedTo, path.join(customDir, 'custom-edit.sfproj'));
  assert.equal(fs.readFileSync(path.join(customDir, 'custom-edit.sfproj'), 'utf8'), projPayload.toString('utf8'));

  const localSave = await fetch(`${baseUrl}/api/studio/save-local?name=standalone.sfproj`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: projPayload,
  });
  assert.equal(localSave.status, 201);
  assert.ok(fs.existsSync(path.join(customDir, 'standalone.sfproj')));
});

test('Studio routes expose captionTemplates, style-aware SRT, clean-video trim, and deduplicated .sfproj names', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-captions-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const store = new JobStore(path.join(root, 'jobs'));
  const queue = new JobQueue(store);
  const app = createApp({ store, queue, cacheRoot: path.join(root, 'empty') });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  t.after(() => {
    app.locals.posting.stop();
    app.locals.automation.shutdown();
    server.close();
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const health = await fetch(`${baseUrl}/api/health`).then((r) => r.json());
  assert.ok(Array.isArray(health.captionTemplates));
  assert.ok(health.captionTemplates.some((tpl) => tpl.id === 'impact' && tpl.uppercase === true));
  assert.ok(health.captionTemplates.every((tpl) => /^#[0-9a-f]{6}$/i.test(tpl.color)));

  const sourceVideo = path.join(root, 'source.mp4');
  await run('ffmpeg', [
    '-y',
    '-f', 'lavfi',
    '-i', 'color=c=black:s=320x240:d=3',
    '-f', 'lavfi',
    '-i', 'anullsrc=r=44100:cl=stereo',
    '-t', '3',
    '-c:v', 'libx264',
    '-preset', 'ultrafast',
    '-c:a', 'aac',
    sourceVideo,
  ]);

  const job = store.create({ type: 'upload', name: 'demo.mp4' }, {});
  store.update(job.id, {
    status: 'done',
    sourcePath: sourceVideo,
    clips: [
      {
        id: 'clip-1',
        title: 'Clip One',
        start: 0,
        end: 2.5,
      },
    ],
  });
  fs.writeFileSync(
    path.join(store.folder(job.id), 'transcript.json'),
    JSON.stringify({
      words: [
        { text: 'hello', start: 0.2, end: 0.6 },
        { text: 'world', start: 0.65, end: 1.0 },
        { text: 'studio', start: 1.1, end: 1.5 },
        { text: 'timeline', start: 1.55, end: 2.0 },
      ],
    }),
  );

  const defaultSrt = await fetch(`${baseUrl}/api/jobs/${job.id}/clips/clip-1/srt`).then((r) => r.text());
  assert.match(defaultSrt, /hello world/i);

  const impactSrt = await fetch(`${baseUrl}/api/jobs/${job.id}/clips/clip-1/srt?style=impact`).then((r) => r.text());
  assert.match(impactSrt, /HELLO WORLD/);

  const cleanRes = await fetch(`${baseUrl}/api/jobs/${job.id}/clips/clip-1/clean-video`);
  assert.equal(cleanRes.status, 200);
  const cleanBuf = Buffer.from(await cleanRes.arrayBuffer());
  assert.ok(cleanBuf.length > 1000);

  const customDir = path.join(root, 'save-dedup');
  await fetch(`${baseUrl}/api/settings`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ defaultSaveDir: customDir }),
  });
  const saveDup = await fetch(`${baseUrl}/api/jobs/${job.id}/studio/save?name=Untitled.sfproj.sfproj`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: Buffer.from('{"dedup":true}'),
  });
  assert.equal(saveDup.status, 201);
  const saveDupJson = await saveDup.json();
  assert.equal(saveDupJson.file.name, 'Untitled.sfproj');
  assert.equal(saveDupJson.savedTo, path.join(customDir, 'Untitled.sfproj'));

  const missingSourceJob = store.create({ type: 'upload', name: 'missing.mp4' }, {});
  store.update(missingSourceJob.id, {
    status: 'done',
    clips: [{ id: 'clip-1', title: 'Missing', start: 0, end: 2 }],
  });
  const missingClean = await fetch(`${baseUrl}/api/jobs/${missingSourceJob.id}/clips/clip-1/clean-video`);
  assert.equal(missingClean.status, 404);

  const exportRes = await fetch(`${baseUrl}/api/jobs/${job.id}/studio/export`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      clipId: 'clip-1',
      filename: 'Clip-One-studio.mp4',
      width: 1080,
      height: 1920,
      cues: [{ startSec: 0.1, endSec: 1.5, text: 'EDITED TIMELINE CAPTION' }],
      style: {
        font: 'Inter',
        fontStyle: 'Bold',
        size: 96,
        color: '#ffe600ff',
        outline: 2,
        outlineColor: '#000000ff',
        background: true,
        backgroundColor: '#141413d9',
        anchor: 'bottom',
        align: 'center',
        margin: 0.14,
      },
    }),
  });
  assert.equal(exportRes.status, 201);
  const exportJson = await exportRes.json();
  assert.equal(exportJson.file.name, 'Clip-One-studio.mp4');
  assert.equal(exportJson.adopted, true);
  assert.ok(exportJson.file.bytes > 1000);
  assert.equal(exportJson.savedTo, path.join(customDir, 'Clip-One-studio.mp4'));
  assert.ok(fs.existsSync(exportJson.savedTo));
});

test('encoder helper supports GPU detection fallback and bounded parallel worker execution', async () => {
  resetEncoderCache();
  const prevAllow = process.env.ALLOW_HW_ENCODE;
  try {
    process.env.ALLOW_HW_ENCODE = '0';
    const cpuOnly = await detectVideoEncoder();
    assert.deepEqual(cpuOnly, { codec: 'libx264', isHardware: false });
  } finally {
    if (prevAllow === undefined) delete process.env.ALLOW_HW_ENCODE;
    else process.env.ALLOW_HW_ENCODE = prevAllow;
    resetEncoderCache();
  }

  let attempts = [];
  const used = await encodeWithFallback(
    async (_args, enc) => {
      attempts.push(enc.codec);
      if (enc.isHardware) throw new Error('Simulated GPU init error');
      return enc.codec;
    },
    { fast: true },
  );
  assert.equal(used, 'libx264');
  assert.ok(attempts.length >= 1 && attempts[attempts.length - 1] === 'libx264');

  let active = 0;
  let peak = 0;
  const output = await mapConcurrent([10, 20, 30, 40, 50], 2, async (n) => {
    active += 1;
    peak = Math.max(peak, active);
    await new Promise((r) => setTimeout(r, 15));
    active -= 1;
    return n * 2;
  });
  assert.deepEqual(output, [20, 40, 60, 80, 100]);
  assert.ok(peak <= 2 && peak >= 1);
});
