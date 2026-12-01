import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT } from './config.mjs';
import { run } from './process.mjs';

const BIN_NAME = process.platform === 'win32' ? 'shotframe-core.exe' : 'shotframe-core';

export function rustCorePath() {
  if (process.env.SHOTFRAME_RUST_BIN) {
    return path.resolve(process.env.SHOTFRAME_RUST_BIN);
  }
  const release = path.join(ROOT, 'rust', 'shotframe-core', 'target', 'release', BIN_NAME);
  if (fs.existsSync(release)) return release;
  const debug = path.join(ROOT, 'rust', 'shotframe-core', 'target', 'debug', BIN_NAME);
  if (fs.existsSync(debug)) return debug;
  return null;
}

export function rustCoreAvailable() {
  if (process.env.SHOTFRAME_RUST === '0') return false;
  return Boolean(rustCorePath());
}

export async function analyzeAudioRust({
  audioPath,
  outPath,
  silenceDb = -35,
  silenceMin = 0.3,
  signal,
}) {
  const bin = rustCorePath();
  if (!bin || process.env.SHOTFRAME_RUST === '0') return null;
  const args = [
    'analyze-audio',
    audioPath,
    '--silence-db',
    String(silenceDb),
    '--silence-min',
    String(silenceMin),
  ];
  if (outPath) args.push('--out', outPath);
  const res = await run(bin, args, {
    signal,
    timeout: 10 * 60 * 1000,
    maxOutput: 64 * 1024 * 1024,
  });
  if (outPath) {
    return JSON.parse(fs.readFileSync(outPath, 'utf8'));
  }
  return JSON.parse(res.stdout);
}

export async function analyzeVideoRust({
  audioPath,
  videoPath,
  signalsOut,
  hotspotsOut,
  budget = 1200,
  crowdPath,
  before = 75,
  after = 45,
  signal,
  logFile,
}) {
  const bin = rustCorePath();
  if (!bin || process.env.SHOTFRAME_RUST === '0') return null;
  const args = ['analyze-video', audioPath, videoPath || '-'];
  if (signalsOut) args.push('--out-signals', signalsOut);
  if (hotspotsOut) args.push('--out-hotspots', hotspotsOut);
  args.push('--budget', String(budget), '--before', String(before), '--after', String(after));
  if (crowdPath && fs.existsSync(crowdPath)) {
    args.push('--crowd', crowdPath);
  }
  const res = await run(bin, args, {
    signal,
    timeout: 0,
    idleTimeout: 15 * 60 * 1000,
    logFile,
  });
  return JSON.parse(res.stdout.trim().split(/\r?\n/).pop() || '{}');
}

export function pickMomentsRustSync(payload) {
  const bin = rustCorePath();
  if (!bin || process.env.SHOTFRAME_RUST === '0') return null;
  const res = spawnSync(bin, ['pick-moments'], {
    input: JSON.stringify(payload),
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    windowsHide: true,
    timeout: 120 * 1000,
  });
  if (res.status !== 0 || !res.stdout) {
    return null;
  }
  return JSON.parse(res.stdout);
}

export function mixSfxRustSync(spec, outputPath) {
  const bin = rustCorePath();
  if (!bin || process.env.SHOTFRAME_RUST === '0') return false;
  const res = spawnSync(bin, ['mix-sfx', '--output', outputPath], {
    input: JSON.stringify(spec),
    encoding: 'utf8',
    maxBuffer: 4 * 1024 * 1024,
    windowsHide: true,
    timeout: 60 * 1000,
  });
  return res.status === 0 && fs.existsSync(outputPath);
}
