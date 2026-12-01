import os from 'node:os';
import { run } from './process.mjs';

const HW_CANDIDATES = [
  { codec: 'h264_nvenc', probeArgs: ['-c:v', 'h264_nvenc', '-preset', 'p4'] },
  { codec: 'h264_qsv', probeArgs: ['-c:v', 'h264_qsv', '-preset', 'veryfast'] },
  { codec: 'h264_amf', probeArgs: ['-c:v', 'h264_amf'] },
];

let cachedEncoder = null;
let probePromise = null;

export function resetEncoderCache() {
  cachedEncoder = null;
  probePromise = null;
}

export async function detectVideoEncoder({ runCommand = run } = {}) {
  if (process.env.ALLOW_HW_ENCODE === '0') {
    return { codec: 'libx264', isHardware: false };
  }
  if (cachedEncoder && runCommand === run) return cachedEncoder;

  const probe = async () => {
    for (const candidate of HW_CANDIDATES) {
      try {
        await runCommand(
          'ffmpeg',
          [
            '-hide_banner',
            '-nostdin',
            '-v',
            'error',
            '-f',
            'lavfi',
            '-i',
            'color=c=black:s=256x256:r=30:d=0.1',
            '-frames:v',
            '1',
            ...candidate.probeArgs,
            '-f',
            'null',
            '-',
          ],
          { timeout: 6000 },
        );
        return { codec: candidate.codec, isHardware: true };
      } catch {
        // Hardware encoder unavailable on this host; continue probing fallbacks
      }
    }
    return { codec: 'libx264', isHardware: false };
  };

  if (runCommand !== run) return probe();
  if (!probePromise) {
    probePromise = probe()
      .then((res) => {
        cachedEncoder = res;
        return res;
      })
      .finally(() => {
        probePromise = null;
      });
  }
  return probePromise;
}

export function videoEncodeArgs({
  codec = 'libx264',
  crf = 18,
  fast = false,
  maxrate = '8M',
  bufsize = '16M',
  threads,
} = {}) {
  if (codec === 'h264_nvenc') {
    const cq = fast ? Math.max(crf, 22) : Math.min(23, crf + 3);
    return [
      '-c:v',
      'h264_nvenc',
      '-preset',
      fast ? 'p1' : 'p5',
      '-profile:v',
      'high',
      '-rc',
      'vbr',
      '-cq',
      String(cq),
      '-qmin',
      '14',
      '-qmax',
      '28',
      '-maxrate',
      maxrate,
      '-bufsize',
      bufsize,
      '-pix_fmt',
      'yuv420p',
    ];
  }

  if (codec === 'h264_qsv') {
    return [
      '-c:v',
      'h264_qsv',
      '-preset',
      fast ? 'veryfast' : 'faster',
      '-global_quality',
      String(fast ? Math.max(crf, 22) : crf + 2),
      '-maxrate',
      maxrate,
      '-bufsize',
      bufsize,
      '-pix_fmt',
      'yuv420p',
    ];
  }

  if (codec === 'h264_amf') {
    return [
      '-c:v',
      'h264_amf',
      '-quality',
      fast ? 'speed' : 'quality',
      '-rc',
      'cqp',
      '-qp_i',
      String(crf),
      '-qp_p',
      String(crf + 1),
      '-pix_fmt',
      'yuv420p',
    ];
  }

  const cpuThreads = threads || Math.max(2, Math.min(12, os.cpus()?.length || 4));
  return [
    '-c:v',
    'libx264',
    '-preset',
    fast ? 'ultrafast' : 'veryfast',
    '-profile:v',
    'high',
    '-level:v',
    '4.2',
    '-crf',
    String(crf),
    '-maxrate',
    maxrate,
    '-bufsize',
    bufsize,
    '-threads',
    String(cpuThreads),
    '-pix_fmt',
    'yuv420p',
  ];
}

export async function encodeWithFallback(
  runEncode,
  { crf = 18, fast = false, maxrate = '8M', bufsize = '16M', threads, signal, runCommand = run } = {},
) {
  const enc = await detectVideoEncoder({ runCommand });
  try {
    return await runEncode(
      videoEncodeArgs({ codec: enc.codec, crf, fast, maxrate, bufsize, threads }),
      enc,
    );
  } catch (err) {
    if (!enc.isHardware || signal?.aborted) throw err;
    const cpuEnc = { codec: 'libx264', isHardware: false };
    return await runEncode(
      videoEncodeArgs({ codec: cpuEnc.codec, crf, fast, maxrate, bufsize, threads }),
      cpuEnc,
    );
  }
}

export function defaultRenderConcurrency() {
  const envVal = Number(process.env.RENDER_CONCURRENCY);
  if (Number.isFinite(envVal) && envVal >= 1) return Math.min(4, Math.floor(envVal));
  return (os.cpus()?.length || 4) >= 6 ? 2 : 1;
}

export async function mapConcurrent(items, concurrency, fn, { signal } = {}) {
  const results = new Array(items.length);
  const workerCount = Math.max(1, Math.min(concurrency, items.length));
  let cursor = 0;

  async function worker() {
    while (cursor < items.length) {
      if (signal?.aborted) throw new Error('Job cancelled');
      const idx = cursor++;
      results[idx] = await fn(items[idx], idx);
    }
  }

  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return results;
}
