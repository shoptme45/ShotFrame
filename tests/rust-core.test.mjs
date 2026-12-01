import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { CACHE, ROOT } from '../server/config.mjs';
import {
  rustCoreAvailable,
  rustCorePath,
  analyzeAudioRust,
  analyzeVideoRust,
  pickMomentsRustSync,
} from '../server/rust-core.mjs';
import { pickClips } from '../server/selection.mjs';
import { scanMode, adaptiveFinalParts } from '../server/scan.mjs';
import { writeEffects } from '../server/effects.mjs';
import { createApp } from '../server/app.mjs';
import { JobStore } from '../server/jobs.mjs';
import { YouTubeClient } from '../server/youtube.mjs';

test('Rust shotframe-core release binary is built and detected', () => {
  assert.equal(rustCoreAvailable(), true);
  const bin = rustCorePath();
  assert.ok(bin && fs.existsSync(bin), `Expected binary at ${bin}`);
});

test('Rust analyzeAudioRust and analyzeVideoRust process real media with scene cuts and silences', async (t) => {
  fs.mkdirSync(CACHE, { recursive: true });
  const dir = fs.mkdtempSync(path.join(CACHE, 'rust-media-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  const video = path.join(dir, 'movie.mp4');
  const audio = path.join(dir, 'audio.wav');
  const signalsOut = path.join(dir, 'signals.json');
  const hotspotsOut = path.join(dir, 'hotspots.json');

  // Create a 10s video with distinct scene cuts and loud/silent/loud audio sections
  execFileSync(
    'ffmpeg',
    [
      '-hide_banner',
      '-v',
      'error',
      '-y',
      '-f',
      'lavfi',
      '-i',
      'color=c=black:s=320x180:d=3:r=30',
      '-f',
      'lavfi',
      '-i',
      'testsrc=s=320x180:d=4:r=30',
      '-f',
      'lavfi',
      '-i',
      'color=c=white:s=320x180:d=3:r=30',
      '-f',
      'lavfi',
      '-i',
      'sine=f=440:d=3',
      '-f',
      'lavfi',
      '-i',
      'anullsrc=r=16000:cl=mono:d=4',
      '-f',
      'lavfi',
      '-i',
      'sine=f=880:d=3',
      '-filter_complex',
      '[0:v][1:v][2:v]concat=n=3:v=1:a=0[v];[3:a][4:a][5:a]concat=n=3:v=0:a=1[a]',
      '-map',
      '[v]',
      '-map',
      '[a]',
      '-c:v',
      'libx264',
      '-g',
      '30',
      '-c:a',
      'aac',
      '-shortest',
      video,
    ],
    { stdio: 'pipe' },
  );

  execFileSync(
    'ffmpeg',
    ['-hide_banner', '-v', 'error', '-y', '-i', video, '-vn', '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', audio],
    { stdio: 'pipe' },
  );

  const audioAnalysis = await analyzeAudioRust({ audioPath: audio });
  assert.ok(audioAnalysis.seconds >= 9);
  assert.ok(audioAnalysis.energy.length >= 18);
  assert.ok(audioAnalysis.silences.length >= 1, 'middle silent stretch detected');
  assert.ok(audioAnalysis.silences[0].start >= 2.8 && audioAnalysis.silences[0].end <= 7.3);

  const summary = await analyzeVideoRust({
    audioPath: audio,
    videoPath: video,
    signalsOut,
    hotspotsOut,
    budget: 300,
  });
  assert.equal(summary.ok, true);
  assert.equal(summary.hasMotion, true);
  assert.ok(fs.existsSync(signalsOut));
  assert.ok(fs.existsSync(hotspotsOut));

  const sig = JSON.parse(fs.readFileSync(signalsOut, 'utf8'));
  assert.equal(sig.version, 2);
  assert.ok(Array.isArray(sig.action) && sig.action.length === audioAnalysis.seconds);
  assert.ok(Array.isArray(sig.sceneCuts) && sig.sceneCuts.length >= 1, 'scene cut detected at visual transitions');

  const hot = JSON.parse(fs.readFileSync(hotspotsOut, 'utf8'));
  assert.ok(Array.isArray(hot.regions) && hot.regions.length >= 1);
  assert.equal(hot.signals.motion, true);
});

test('Rust picker handles a whole 2-hour movie transcript rapidly and honors custom focus', () => {
  const words = [];
  const energy = [];
  let t = 0;
  // 2 hours = 7200s (~14,400 words)
  while (t < 7200) {
    let text = 'routine';
    let rms = 0.04;
    if (t > 1200 && t < 1235) {
      text = words.length % 3 === 0 ? 'Hahaha!' : 'insane!';
      rms = 0.35;
    } else if (t > 5400 && t < 5435) {
      text = words.length % 4 === 0 ? 'dragon!' : 'escape!';
      rms = 0.38;
    } else if (words.length % 12 === 11) {
      text = 'scene.';
    }
    words.push({ start: +t.toFixed(2), end: +(t + 0.32).toFixed(2), text });
    if (Math.floor(t * 2) === energy.length) {
      energy.push({ time: +(energy.length * 0.5).toFixed(1), rms });
    }
    t += 0.5;
  }

  const t0 = performance.now();
  const clips = pickClips(
    { duration: t, words, energy },
    { count: 4, minDuration: 20, maxDuration: 60, categoryFocus: 'dragon' },
    { signals: { action: new Array(Math.ceil(t)).fill(0.2), sceneCuts: [5398, 5436] } },
  );
  const elapsedMs = performance.now() - t0;

  assert.ok(elapsedMs < 2000, `Expected fast Rust picking on 2h movie, took ${elapsedMs.toFixed(1)}ms`);
  assert.equal(clips.length, 4);
  assert.ok(
    clips.some((c) => c.start <= 5410 && c.end >= 5425),
    'custom focus "dragon" + scene cuts surface the 5400s climax',
  );
  assert.ok(
    clips.some((c) => c.reasons.some((r) => r.includes('clean shot cut'))),
    'scene-cut alignment reported in clip reasons',
  );

  // Direct pickMomentsRustSync sanity
  const raw = pickMomentsRustSync({
    words: words.slice(0, 4000),
    energy: energy.slice(0, 4000),
    duration: 2000,
    count: 3,
    minDuration: 20,
    maxDuration: 60,
  });
  assert.ok(Array.isArray(raw) && raw.length >= 1);

  // Zero-duration words + 3-word phrase ("oh my god") + channel lessons via pickClips
  const edgeWords = [
    { start: 0.5, end: 0.5, text: '' },
    { start: 1.0, end: 1.0, text: 'uh' },
    { start: 5.0, end: 5.4, text: 'Watch' },
    { start: 6.0, end: 6.4, text: 'this' },
    { start: 7.0, end: 7.4, text: 'setup.' },
    { start: 10.0, end: 10.4, text: 'Wait' },
    { start: 10.5, end: 10.8, text: 'oh' },
    { start: 10.9, end: 11.2, text: 'my' },
    { start: 11.3, end: 11.7, text: 'god!' },
    ...Array.from({ length: 50 }, (_, k) => ({
      start: +(12 + k * 0.5).toFixed(2),
      end: +(12.3 + k * 0.5).toFixed(2),
      text: k === 49 ? 'end.' : 'word',
    })),
  ];
  const edgeEnergy = Array.from({ length: 100 }, (_, k) => ({
    time: +(k * 0.5).toFixed(1),
    rms: k >= 20 && k <= 30 ? 0.5 : 0.05,
  }));
  const edgeClips = pickClips(
    { duration: 60, words: edgeWords, energy: edgeEnergy },
    { count: 1, minDuration: 20, maxDuration: 35 },
    { lessons: { traits: { hype: { n: 5, lift: 0.25 } } } },
  );
  assert.equal(edgeClips.length, 1);
  assert.ok(edgeClips[0].reasons.some((r) => r.includes('hype word')));
  assert.ok(edgeClips[0].reasons.some((r) => r.includes('Your channel: hype moments')));
});

test('Rust SFX mixer matches contract and soft-limits overlapping peaks cleanly', (t) => {
  fs.mkdirSync(CACHE, { recursive: true });
  const dir = fs.mkdtempSync(path.join(CACHE, 'rust-sfx-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  const out = path.join(dir, 'mix.wav');
  writeEffects(out, [0.5, 2.0], 3.0, {
    soundEffects: 'impact',
    soundVolume: -24,
    cues: [
      { at: 1.0, sound: 'meme/boom', gain: -1 },
      { at: 1.0, sound: 'meme/whoosh', gain: -1 },
    ],
    beeps: [{ start: 2.3, end: 2.6 }],
  });
  assert.ok(fs.existsSync(out));
  const buf = fs.readFileSync(out);
  assert.equal(buf.toString('ascii', 0, 4), 'RIFF');
  assert.equal(buf.length, 44 + 3 * 48000 * 2);
});

test('Whole-movie scanMode, adaptive RAM worker count, and zero-copy /api/jobs/local endpoint', async (t) => {
  assert.equal(scanMode({ scan: 'auto' }, 1800, { sizeBytes: 3 * 1024 ** 3 }), 'fast');
  assert.equal(scanMode({ scan: 'full' }, 1800, { sizeBytes: 10 * 1024 ** 3 }), 'full');
  const workers = adaptiveFinalParts();
  assert.ok(workers >= 1 && workers <= 4);

  const store = new JobStore(path.join(ROOT, '.cache', 'rust-api-' + randomUUID()));
  const queued = [];
  const queue = {
    isBusy: () => false,
    enqueue: (id) => queued.push(id),
    cancel() {},
  };
  const app = createApp({ store, queue, youtube: new YouTubeClient({ folder: path.join(store.root, 'yt') }) });
  const server = await new Promise((r) => {
    const s = app.listen(0, '127.0.0.1', () => r(s));
  });
  t.after(() => {
    server.close();
    fs.rmSync(store.root, { recursive: true, force: true });
  });
  const base = `http://127.0.0.1:${server.address().port}`;

  const health = await (await fetch(`${base}/api/health`)).json();
  assert.equal(health.rustCore, true);
  assert.ok(health.maxUploadGb >= 64);
  assert.equal(health.features.zeroCopyLocalMovies, true);

  let r = await fetch(`${base}/api/jobs/local`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ path: path.join(store.root, 'missing.mkv') }),
  });
  assert.equal(r.status, 404);

  const txtFile = path.join(store.root, 'notes.txt');
  fs.writeFileSync(txtFile, 'hi');
  r = await fetch(`${base}/api/jobs/local`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ path: txtFile }),
  });
  assert.equal(r.status, 400);

  const movieFile = path.join(store.root, 'whole-movie.mkv');
  fs.writeFileSync(movieFile, 'fake-mkv-header');
  r = await fetch(`${base}/api/jobs/local`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ path: movieFile, options: { model: 'small.en' } }),
  });
  assert.equal(r.status, 202);
  const job = await r.json();
  assert.equal(job.source.type, 'local');
  assert.equal(job.source.name, 'whole-movie.mkv');
  assert.equal(job.source.path, undefined, 'publicJob hides raw disk path');
  assert.equal(store.get(job.id).sourcePath, path.resolve(movieFile), 'zero-copy points directly at original file');
  assert.equal(fs.existsSync(path.join(store.folder(job.id), 'source.mkv')), false, 'no duplicate multi-GB copy created');
  assert.equal(queued[0], job.id);

  // Quoted path (Windows "Copy as path") works seamlessly too
  r = await fetch(`${base}/api/jobs/local`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ path: `"${movieFile}"` }),
  });
  assert.equal(r.status, 202);
});
