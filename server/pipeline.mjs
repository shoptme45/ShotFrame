import { fitPlayed } from './edl.mjs';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { run, probe } from './process.mjs';
import { defaultRenderConcurrency, mapConcurrent } from './encoder.mjs';
import { PYTHON, ROOT } from './config.mjs';
import { pickClips, clipCount, momentShape } from './selection.mjs';
import { titleClips } from './titles.mjs';
import { streamPeople } from './people.mjs';
import { renderClip } from './render.mjs';
import { pickWithProvider } from './providers.mjs';
import { ensureSignals } from './signals.mjs';
import { followLiveChat, jobChat } from './twitch-chat.mjs';
import { loadLessons } from './learning.mjs';
import { judgeMoments, judgeReady } from './meme-judge.mjs';
import { enrichClip } from './context.mjs';
import { importSource, prefetchSections } from './remote.mjs';
import { isRemote, PLATFORMS } from './sources.mjs';
import { sourceClip } from './source-clip.mjs';
import { collectCrowd, loadCrowd } from './twitch-clips.mjs';
import { scanMode, fastScan } from './scan.mjs';
import { prepareAudio } from './audio.mjs';
import { analyzeAudioRust, rustCoreAvailable } from './rust-core.mjs';

export const VIDEO_EXTENSIONS = ['.mp4', '.mov', '.mkv', '.webm', '.m4v', '.avi', '.ts', '.mts', '.m2ts'];

export async function runPipeline(store, id, { signal, render = true } = {}) {
  const folder = store.folder(id);
  let job = store.get(id);
  const update = (stage, progress, message, patch = {}) => {
    job = store.update(id, { status: 'running', stage, progress, message, ...patch });
  };
  try {
    update('import', 0.01, 'Importing source', { compilation: null, error: null, transcription: null });
    if (!job.sourcePath || !fs.existsSync(job.sourcePath)) {
      if (isRemote(job.source)) {
        const name = PLATFORMS[job.source.type];
        update('import', 0.02, `Checking the ${name} link`);
        const imported = await importSource(job.source, folder, {
          signal,
          onProgress: (p, mode) =>
            update(
              'import',
              0.02 + p * 0.13,
              mode === 'live'
                ? `Live stream: downloading everything streamed so far · ${Math.round(p * 100)}%`
                : mode === 'proxy'
                  ? `Long stream: downloading a light copy to find moments · ${Math.round(p * 100)}%`
                  : `Downloading video · ${Math.round(p * 100)}%`,
            ),
        });
        update(
          'probe',
          0.15,
          imported.remote?.live ? `Imported ${Math.round(imported.duration / 60)} min of the live stream` : 'Reading video details',
          {
            sourcePath: imported.path,
            title: imported.title,
            sourceInfo: imported.sourceInfo,
            remote: imported.remote,
            ...(imported.resolved ? { source: { ...job.source, ...imported.resolved } } : {}),
          },
        );
      } else {
        const ext = path.extname(job.source.path || '').toLowerCase();
        if (!VIDEO_EXTENSIONS.includes(ext))
          throw new Error('Choose an MP4, MOV, MKV, WebM, M4V, AVI, or TS video file');
        // Zero-copy for local movie/video paths when source.type === 'local'
        if (job.source.type === 'local' && fs.existsSync(job.source.path)) {
          update('probe', 0.15, 'Linking local movie file (zero-copy)', {
            sourcePath: path.resolve(job.source.path),
            title: job.source.name || path.basename(job.source.path),
          });
        } else {
          const target = path.join(folder, 'source' + ext);
          if (path.resolve(job.source.path) !== path.resolve(target)) fs.copyFileSync(job.source.path, target);
          update('probe', 0.15, 'Reading video details', {
            sourcePath: target,
            title: job.source.name || path.basename(job.source.path),
          });
        }
      }
    }
    try {
      followLiveChat(job);
    } catch {}
    if (job.source?.type === 'twitch' && job.source.kind === 'video' && !job.crowd) {
      update('probe', 0.155, 'Checking which moments viewers clipped');
      const crowd = await collectCrowd(job, folder);
      if (crowd)
        update(
          'probe',
          0.16,
          crowd.status === 'done' ? `Viewers made ${crowd.clips} clips of this stream` : 'Reading video details',
          { crowd },
        );
    }
    const metadata = await probe(job.sourcePath, { signal });
    update('audio', 0.17, 'Preparing local speech audio', { metadata });
    const audio = path.join(folder, 'audio.wav');
    await prepareAudio({
      sourcePath: job.sourcePath,
      audioPath: audio,
      sourceDuration: metadata.audioDuration || metadata.duration,
      signal,
    });

    // Single-pass streaming Rust audio analysis (silences + energy + dynamic climax)
    let rustAudio = null;
    if (rustCoreAvailable()) {
      try {
        rustAudio = await analyzeAudioRust({
          audioPath: audio,
          outPath: path.join(folder, 'audio-analysis.json'),
          signal,
        });
      } catch (e) {
        if (signal?.aborted) throw e;
        rustAudio = null;
      }
    }

    const transcriptFile = path.join(folder, 'transcript.json');
    if (
      !fs.existsSync(transcriptFile) &&
      job.source?.kind !== 'clip' &&
      scanMode(job.options, metadata.audioDuration || metadata.duration, { sizeBytes: metadata.size }) === 'fast'
    ) {
      const scan = await fastScan(job, folder, {
        audio,
        duration: metadata.audioDuration || metadata.duration,
        signal,
        update: (p, message) => update('transcribe', 0.2 + 0.35 * p, message),
      });
      job = store.update(id, { scan });
    }
    if (!fs.existsSync(transcriptFile)) {
      update('transcribe', 0.2, 'Loading local transcription model');
      await run(
        PYTHON,
        [
          path.join(ROOT, 'workers/transcribe.py'),
          audio,
          transcriptFile,
          '--model',
          job.options.model,
          '--language',
          job.options.language,
          '--min-words',
          '0',
        ],
        {
          signal,
          timeout: 0,
          idleTimeout: 15 * 60 * 1000,
          logFile: path.join(folder, 'transcribe.log'),
          onLine: (line) => {
            let e;
            try {
              e = JSON.parse(line);
            } catch {
              return;
            }
            if (e.stage === 'transcribe') {
              const progress = Number.isFinite(e.progress) ? Math.max(0, Math.min(1, e.progress)) : 0;
              const patch = Number.isFinite(e.processedSeconds)
                ? {
                    transcription: {
                      processedSeconds: e.processedSeconds,
                      totalSeconds: e.totalSeconds,
                      wordCount: e.wordCount,
                      checkpointSeconds: e.checkpointSeconds,
                      resumedFromSeconds: e.resumedFromSeconds || 0,
                      lastProgressAt: new Date().toISOString(),
                    },
                  }
                : {};
              update('transcribe', 0.2 + 0.35 * progress, e.message, patch);
            }
          },
        },
      );
    }
    const transcript = JSON.parse(fs.readFileSync(transcriptFile, 'utf8'));
    transcript.words ||= [];
    if ((!transcript.energy || !transcript.energy.length) && rustAudio?.energy?.length) {
      transcript.energy = rustAudio.energy;
    }
    const isShort = Number(metadata.duration) > 0 && metadata.duration <= 90,
      linkClip = job.source?.kind === 'clip' || isShort;
    const reused = !!job.clips?.length,
      count = clipCount(job.options.count, metadata.duration),
      picking = { ...job.options, count };
    const signals =
      !reused && !linkClip
        ? await ensureSignals(job, folder, {
            audio,
            signal,
            onProgress: (p, message) => update('select', 0.555 + 0.005 * p, message || 'Measuring on-screen action'),
          })
        : null;
    update('select', 0.56, momentShape(job.options) ? `Finding ${momentShape(job.options).label.toLowerCase()}s` : 'Finding the best moments');
    let clips;
    if (!reused && linkClip) clips = [sourceClip(job, metadata, transcript)];
    else if (!reused && judgeReady(picking)) {
      update('select', 0.565, `AI is choosing the best ${(momentShape(picking)?.label || 'moment').toLowerCase()}s`);
      const judged = await judgeMoments(
        { ...transcript, duration: metadata.duration },
        picking,
        {
          people: streamPeople(job, { folder }),
          crowd: loadCrowd(folder),
          signals,
          chat: jobChat(job),
          lessons: loadLessons(store.root),
        },
      );
      clips = judged.clips;
      job = store.update(id, { aiMoments: judged.status });
    } else
      clips = reused
        ? job.clips
        : job.options.picker === 'heuristic'
          ? pickClips(
              { ...transcript, duration: metadata.duration },
              picking,
              {
                people: streamPeople(job, { folder }),
                crowd: loadCrowd(folder),
                signals,
                chat: jobChat(job),
                lessons: loadLessons(store.root),
              },
            )
          : await pickWithProvider(transcript, picking, { signal });
    if (!clips.length) {
      if (Number(metadata.duration) <= 120) clips = [sourceClip(job, metadata, transcript)];
      else {
        const wanted = clipCount(picking.count, metadata.duration),
          step = metadata.duration / (wanted + 1);
        const winLen = Math.min(60, Math.max(30, 45)),
          fallback = [];
        for (let k = 1; k <= wanted; k++) {
          const center = k * step,
            start = Math.max(0, +(center - winLen / 2).toFixed(2)),
            end = Math.min(metadata.duration, +(start + winLen).toFixed(2));
          fallback.push({
            id: randomUUID(),
            start,
            end,
            title: `${job.title || 'Video'} Highlight ${k}`,
            hook: 'Watch this moment',
            score: 70 + k,
            reasons: ['Video highlight segment'],
            category: 'highlight',
            peakAt: +(winLen / 2).toFixed(2),
            titleSource: 'local',
          });
        }
        clips = fallback.length ? fallback : [sourceClip(job, metadata, transcript)];
      }
    }
    clips = clips.map((c) => ({ id: c.id && /^[a-f0-9-]{36}$/.test(c.id) ? c.id : randomUUID(), ...c }));
    if (!reused && !linkClip) clips = clips.map((c) => fitPlayed(transcript.words, c, job.options));
    let aiTitles = job.aiTitles;
    if (linkClip && transcript.words.length < 8) aiTitles = aiTitles || { status: 'skipped' };
    else if (!reused || aiTitles?.status !== 'done') {
      update('titles', 0.57, 'Writing hooks and titles');
      ({ clips, aiTitles } = await titleClips(job, clips, transcript, { folder }));
    }
    clips = clips.map((c) => enrichClip(c, transcript, job));
    fs.writeFileSync(path.join(folder, 'clips.json'), JSON.stringify(clips, null, 2));

    let silences = rustAudio?.silences;
    if (!Array.isArray(silences)) {
      const quiet = await run(
        'ffmpeg',
        ['-hide_banner', '-nostats', '-i', audio, '-af', 'silencedetect=noise=-35dB:d=0.3', '-f', 'null', '-'],
        { signal },
      );
      let silenceStart = 0;
      silences = [];
      for (const line of quiet.stderr.split('\n')) {
        let m = line.match(/silence_start: ([\d.]+)/);
        if (m) silenceStart = Number(m[1]);
        m = line.match(/silence_end: ([\d.]+)/);
        if (m) silences.push({ start: silenceStart, end: Number(m[1]) });
      }
    }

    const host = streamPeople(job, { folder }).host;
    update('render', 0.6, `${clips.length} moments found`, {
      clips,
      aiTitles,
      host: host ? { name: host.name, short: host.short } : null,
      transcriptSummary: {
        language: transcript.language,
        wordCount: transcript.words.length,
        model: transcript.model,
      },
      silences,
    });
    const kept = clips.filter((c) => c.kept !== false),
      auto = render && job.options.autoExport !== false;
    let failed = 0;
    if (auto && kept.length) {
      if (job.remote?.proxy)
        prefetchSections(
          job,
          folder,
          kept.map((c) => ({ start: c.start - 0.1, end: c.end + 0.3 })),
          { signal },
        );
      const clipProg = new Array(kept.length).fill(0);
      let finishedCount = 0;
      const reportRender = () => {
        const avg = clipProg.reduce((s, v) => s + v, 0) / kept.length;
        update('render', 0.6 + 0.39 * avg, `Editing clips (${finishedCount}/${kept.length} ready) · ${Math.round(avg * 100)}%`);
      };
      update('render', 0.6, `Editing ${kept.length} ${kept.length === 1 ? 'clip' : 'clips'} in parallel`);
      await mapConcurrent(
        kept,
        defaultRenderConcurrency(),
        async (targetClip, i) => {
          try {
            const output = await renderClip(job, targetClip, transcript, {
              folder,
              signal,
              onProgress: (p) => {
                clipProg[i] = p;
                reportRender();
              },
            });
            clipProg[i] = 1;
            finishedCount++;
            const latest = store.get(id);
            const exports = [...(latest.exports || []).filter((e) => e.clipId !== targetClip.id), output];
            job = store.update(id, {
              exports,
              clips: latest.clips.map((c) => {
                if (c.id !== targetClip.id) return c;
                const { exportError: _, ...rest } = c;
                return { ...rest, dirty: false };
              }),
            });
            reportRender();
          } catch (error) {
            if (signal?.aborted) throw error;
            clipProg[i] = 1;
            finishedCount++;
            failed++;
            const latest = store.get(id);
            job = store.update(id, {
              clips: latest.clips.map((c) => (c.id === targetClip.id ? { ...c, exportError: error.message } : c)),
            });
            reportRender();
          }
        },
        { signal },
      );
    }
    const ready = auto ? kept.length - failed : 0;
    return store.update(id, {
      status: 'complete',
      stage: 'complete',
      progress: 1,
      message: ready
        ? `${ready} clip${ready > 1 ? 's' : ''} edited and ready to post${failed ? ` · ${failed} failed, retry from the clip` : ''}`
        : failed
          ? 'Editing failed for every clip. Open a clip to retry.'
          : 'Clips are ready to review',
      finishedAt: new Date().toISOString(),
    });
  } catch (e) {
    const saved = store.get(id).transcription?.checkpointSeconds;
    if (saved > 0)
      e.message += ` Saved transcript through ${Math.floor(saved / 60)}m ${Math.floor(saved % 60)}s; Retry resumes from that checkpoint.`;
    store.update(id, {
      status: signal?.aborted ? 'cancelled' : 'failed',
      stage: 'error',
      message: e.message,
      error: e.message,
    });
    throw e;
  }
}
