import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarPlus,
  Captions,
  Check,
  Download,
  Film,
  FolderOpen,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import type { CaptionTemplate, Clip, Job } from '../types';
import { SelectValueButton } from '../components/SelectValueButton';
import { SwitchInput } from '../components/SwitchInput';

export interface ManualEditorPageProps {
  job: Job | null;
  jobs?: Job[];
  initialClipId?: string | null;
  captionTemplates?: CaptionTemplate[];
  theme?: 'light' | 'dark';
  toolbarPortalTarget?: HTMLElement | null;
  onBack: () => void;
  onOpenClip?: (jobId: string, clipId: string) => void;
  onExport?: (clipData?: unknown) => void;
  onSelectJob?: (jobId: string) => void;
  onJobUpdated?: (job: Job) => void;
  onOpenPosting?: () => void;
}

interface StudioEngineStatus {
  ready: boolean;
  version: string;
  sha256: string;
  installedAt: string | null;
  mountPath: string;
  wasmBytes: number;
}

interface SavedStudioFile {
  name: string;
  ext: string;
  kind: 'project' | 'video' | 'interchange' | 'subtitles' | 'asset';
  bytes: number;
  updatedAt: string;
  url: string;
}

interface EngineBridgeApi {
  importUrl: (url: string, name?: string) => Promise<{ items?: number[]; errors?: string[]; paths?: string[] }>;
  importFiles?: (files: File[]) => Promise<{ items?: number[]; errors?: string[]; paths?: string[] }>;
  execute: (commandId: string, params?: Record<string, unknown>) => Promise<unknown>;
  request: (method: string, params?: Record<string, unknown>) => Promise<unknown>;
  files?: () => Promise<string[]>;
  readFile?: (path: string) => Promise<Uint8Array>;
}

const sanitizeBase = (value: string, fallback = 'clip') => {
  const cleaned = value
    .replace(/[^\w.\- ]+/g, ' ')
    .replace(/\s+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || fallback;
};

const formatBytes = (bytes: number) => {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const text = await res.text();
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`Unexpected server response (HTTP ${res.status})`);
  }
  if (!res.ok) {
    const errMsg = (data as { error?: string })?.error;
    throw new Error(errMsg || `Request failed (HTTP ${res.status})`);
  }
  return data as T;
}

const TICKS_PER_SECOND = 254016000000;

const FALLBACK_CAPTION_TEMPLATES: CaptionTemplate[] = [
  { id: 'clean', label: 'Clean captions', font: 'Work Sans', size: 100, uppercase: false, outline: 5, color: '#ffffff', outlineColor: '#101010', background: false, backgroundColor: '#141413cc' },
  { id: 'creator', label: 'Creator pop', font: 'Work Sans', size: 130, uppercase: true, outline: 7, color: '#8ee5bc', outlineColor: '#000000', background: false, backgroundColor: '#141413cc' },
  { id: 'impact', label: 'Impact', font: 'Anton', size: 160, uppercase: true, outline: 7, color: '#ffe36c', outlineColor: '#000000', background: false, backgroundColor: '#141413cc' },
  { id: 'focus', label: 'Focus / terminal', font: 'Red Hat Mono', size: 84, uppercase: false, outline: 3, color: '#8ee5bc', outlineColor: '#000000', background: true, backgroundColor: '#0f2118d9' },
  { id: 'editorial', label: 'Editorial captions', font: 'Noto Serif', size: 100, uppercase: false, outline: 4, color: '#ffffff', outlineColor: '#101010', background: false, backgroundColor: '#141413cc' },
  { id: 'boxed-yellow', label: 'Boxed yellow', font: 'Anton', size: 160, uppercase: true, outline: 0, color: '#f2c60e', outlineColor: '#000000', background: true, backgroundColor: '#000000d9' },
];

interface StudioCaptionStyle {
  font: 'Inter' | 'JetBrains Mono' | 'Noto Serif';
  fontStyle: 'Regular' | 'Medium' | 'SemiBold' | 'Bold' | 'Italic';
  size: number;
  color: string;
  outline: number;
  outlineColor: string;
  background: boolean;
  backgroundColor: string;
  align: 'left' | 'center' | 'right';
  anchor: 'bottom' | 'middle' | 'top';
  margin: number;
}

interface StudioCaptionCue {
  id: number;
  in: string;
  out: string;
  startSec: number;
  endSec: number;
  text: string;
}

function toStudioFont(family?: string): 'Inter' | 'JetBrains Mono' | 'Noto Serif' {
  const lower = String(family || '').toLowerCase();
  if (lower.includes('mono')) return 'JetBrains Mono';
  if (lower.includes('serif') || lower.includes('editorial') || lower.includes('newsreader')) return 'Noto Serif';
  return 'Inter';
}

function styleFromTemplate(tpl: CaptionTemplate, position?: string): StudioCaptionStyle {
  const font = toStudioFont(tpl.font);
  const pos = String(position || 'lower');
  const anchor: 'bottom' | 'middle' | 'top' =
    pos === 'upper' ? 'top' : pos === 'center' || pos === 'middle' || pos === 'seam' ? 'middle' : 'bottom';
  return {
    font,
    fontStyle: font === 'Inter' ? (tpl.size >= 110 || tpl.outline >= 6 ? 'Bold' : 'SemiBold') : 'Regular',
    size: Math.max(42, Math.min(112, Math.round((Number(tpl.size) || 100) * 0.62))),
    color: (tpl.color || '#ffffff').slice(0, 7),
    outline: Math.max(0, Math.min(12, Math.round((Number(tpl.outline) || 0) * 0.75))),
    outlineColor: (tpl.outlineColor || '#000000').slice(0, 7),
    background: Boolean(tpl.background),
    backgroundColor: (tpl.backgroundColor || '#141413').slice(0, 7),
    align: 'center',
    anchor,
    margin: anchor === 'middle' ? 0.04 : 0.14,
  };
}

function toRgbaHex(hex: string, alpha = 'ff') {
  const clean = /^#[0-9a-f]{6}$/i.test(hex) ? hex.toLowerCase() : '#ffffff';
  return `${clean}${alpha}`;
}

const DEFAULT_BIN_DOCK_CHAIN: ReadonlyArray<readonly [string, string]> = [
  ['Project', 'Metadata'],
  ['MediaBrowser', 'Project'],
  ['Libraries', 'MediaBrowser'],
  ['Info', 'Libraries'],
  ['Effects', 'Info'],
  ['Markers', 'Effects'],
  ['History', 'Markers'],
];

/** Dock Project/bin tabs into the top-left group so the Timeline spans the full lower row. */
async function applyDefaultStudioLayout(api: EngineBridgeApi): Promise<void> {
  try {
    await api.execute('window.workspace.editing', {});
    for (const [panel, anchor] of DEFAULT_BIN_DOCK_CHAIN) {
      await api.execute('window.panel.move', { panel, anchor, zone: 'center' });
    }
    await api.execute('window.panel.activate', { panel: 'Project' });
    await api.execute('window.panel.activate', { panel: 'Properties' });
    await api.execute('window.workspace.saveChanges', {}).catch(() => {});
  } catch {
    // Ignore if Studio layout bridge is unavailable
  }
}

export function ManualEditorPage({
  job,
  jobs = [],
  initialClipId,
  captionTemplates = [],
  theme = 'dark',
  toolbarPortalTarget,
  onBack,
  onSelectJob,
  onJobUpdated,
  onOpenPosting,
}: ManualEditorPageProps) {
  const availableJobs = useMemo(() => {
    if (!job) return jobs;
    return jobs.some((j) => j.id === job.id) ? jobs : [job, ...jobs];
  }, [job, jobs]);

  const [selectedJobId, setSelectedJobId] = useState<string>(job?.id || availableJobs[0]?.id || '');
  useEffect(() => {
    if (job?.id) setSelectedJobId(job.id);
  }, [job?.id]);

  const activeJob = useMemo(
    () => availableJobs.find((j) => j.id === selectedJobId) || job || availableJobs[0] || null,
    [availableJobs, job, selectedJobId],
  );

  const [selectedClipId, setSelectedClipId] = useState<string>(
    initialClipId || activeJob?.clips?.[0]?.id || '',
  );
  useEffect(() => {
    if (initialClipId && activeJob?.clips?.some((c) => c.id === initialClipId)) {
      setSelectedClipId(initialClipId);
    } else if (activeJob?.clips?.length && !activeJob.clips.some((c) => c.id === selectedClipId)) {
      setSelectedClipId(activeJob.clips[0].id);
    } else if (!activeJob?.clips?.length) {
      setSelectedClipId('');
    }
  }, [activeJob, initialClipId, selectedClipId]);

  const activeClip: Clip | null = useMemo(() => {
    if (!activeJob?.clips?.length) return null;
    return activeJob.clips.find((c) => c.id === selectedClipId) || activeJob.clips[0] || null;
  }, [activeJob, selectedClipId]);

  const iframeRef = useRef<HTMLIFrameElement>(null);
  const localFileInputRef = useRef<HTMLInputElement>(null);
  const autoLoadedClipRef = useRef<string | null>(null);
  const captionMutationSeqRef = useRef(0);
  const editingCueIdRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const [runtime, setRuntime] = useState<StudioEngineStatus | null>(null);
  const [runtimeLoading, setRuntimeLoading] = useState(true);
  const [installing, setInstalling] = useState(false);

  const [engineReady, setEngineReady] = useState(false);
  const [engineError, setEngineError] = useState('');
  const [dirty, setDirty] = useState(false);
  const [webglCompat, setWebglCompat] = useState(false);
  const [frameKey, setFrameKey] = useState(0);

  const [busyAction, setBusyAction] = useState('');
  const [notice, setNotice] = useState<{ kind: 'info' | 'ok' | 'warn'; text: string } | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [captionsOpen, setCaptionsOpen] = useState(false);
  const [savedFiles, setSavedFiles] = useState<SavedStudioFile[]>([]);
  const [filesLoading, setFilesLoading] = useState(false);

  const templateList = useMemo(
    () => (captionTemplates.length ? captionTemplates : FALLBACK_CAPTION_TEMPLATES),
    [captionTemplates],
  );
  const [selectedCaptionStyleId, setSelectedCaptionStyleId] = useState<string>('impact');
  const [captionStyle, setCaptionStyle] = useState<StudioCaptionStyle>(() =>
    styleFromTemplate(FALLBACK_CAPTION_TEMPLATES[2]),
  );
  const [captionTrackId, setCaptionTrackId] = useState<string>('C1');
  const [captionCues, setCaptionCues] = useState<StudioCaptionCue[]>([]);
  const [cuesSyncing, setCuesSyncing] = useState(false);

  useEffect(() => {
    const clipStyle = String(activeClip?.settings?.style || activeJob?.options?.style || 'impact');
    const matched = templateList.find((t) => t.id === clipStyle) || templateList[0];
    setSelectedCaptionStyleId(matched.id);
    setCaptionStyle(styleFromTemplate(matched, String(activeClip?.settings?.captionPosition || 'lower')));
  }, [activeClip?.id, activeClip?.settings?.style, activeClip?.settings?.captionPosition, activeJob?.options?.style, templateList]);

  const iframeSrc = useMemo(() => {
    const base = '/studio-engine/?host=parent';
    return webglCompat ? `${base}&webgl` : base;
  }, [webglCompat]);

  const checkStatus = useCallback(async () => {
    setRuntimeLoading(true);
    try {
      const s = await apiJson<StudioEngineStatus>('/api/studio-engine/status');
      setRuntime(s);
    } catch (err) {
      setEngineError(err instanceof Error ? err.message : 'Unable to reach Studio engine status');
    } finally {
      setRuntimeLoading(false);
    }
  }, []);

  const refreshSavedFiles = useCallback(async (jobId?: string) => {
    if (!jobId) {
      setSavedFiles([]);
      return;
    }
    setFilesLoading(true);
    try {
      const res = await apiJson<{ files: SavedStudioFile[] }>(`/api/jobs/${jobId}/studio/files`);
      setSavedFiles(res.files || []);
    } catch {
      setSavedFiles([]);
    } finally {
      setFilesLoading(false);
    }
  }, []);

  useEffect(() => {
    void checkStatus();
  }, [checkStatus]);

  useEffect(() => {
    void refreshSavedFiles(activeJob?.id);
  }, [activeJob?.id, refreshSavedFiles]);

  const getApi = useCallback((): EngineBridgeApi | null => {
    try {
      const win = iframeRef.current?.contentWindow as (Window & { [k: string]: unknown }) | null;
      const bridgeKey = ['film', 'craft'].join('');
      return (win?.[bridgeKey] as EngineBridgeApi | undefined) || null;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    if (!engineReady) return;
    const api = getApi();
    if (!api) return;
    const method = theme === 'light' ? 'view.theme.light' : 'view.theme.dark';
    void Promise.resolve(api.request(method)).catch(() => {});
  }, [engineReady, getApi, theme]);

  const persistBytesToJob = useCallback(
    async (jobId: string, filename: string, rawBytes: ArrayBuffer | Uint8Array, extraQuery = '') => {
      const copy = rawBytes instanceof Uint8Array ? new Uint8Array(rawBytes).buffer : rawBytes.slice(0);
      const url = `/api/jobs/${jobId}/studio/save?name=${encodeURIComponent(filename)}${extraQuery}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: copy,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || `Save failed (HTTP ${res.status})`);
      if (data.job && onJobUpdated) onJobUpdated(data.job as Job);
      await refreshSavedFiles(jobId);
      return data as { file: SavedStudioFile; adopted: boolean; savedTo?: string | null };
    },
    [onJobUpdated, refreshSavedFiles],
  );

  const saveTriggeredBy = useRef<{ adoptClipId?: string } | null>(null);
  const msgPrefix = ['film', 'craft:'].join('');

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (!iframeRef.current?.contentWindow || event.source !== iframeRef.current.contentWindow) return;
      const msg = event.data as Record<string, unknown> | null;
      if (!msg || typeof msg.type !== 'string' || !msg.type.startsWith(msgPrefix)) return;
      const action = msg.type.slice(msgPrefix.length);

      if (action === 'ready') {
        setEngineError('');
        const api = getApi();
        if (api) {
          void Promise.resolve(api.request(theme === 'light' ? 'view.theme.light' : 'view.theme.dark')).catch(() => {});
          void applyDefaultStudioLayout(api).finally(() => {
            if (mountedRef.current) setEngineReady(true);
          });
        } else if (mountedRef.current) {
          setEngineReady(true);
        }
        return;
      }

      if (action === 'dirty') {
        setDirty(Boolean(msg.dirty));
        return;
      }

      if (action === 'failed') {
        setEngineError(typeof msg.error === 'string' ? msg.error : 'Studio engine reported an unexpected error');
        return;
      }

      if (action === 'save') {
        const rawName = typeof msg.name === 'string' && msg.name ? msg.name : 'studio-project.sfproj';
        const displayName = rawName.replace(/(?:\.(?:sf|fc)proj)+$/i, '.sfproj');
        const rawBytes = msg.bytes;
        if (!(rawBytes instanceof ArrayBuffer) && !(rawBytes instanceof Uint8Array)) return;

        if (!activeJob) {
          const blobBytes = rawBytes instanceof Uint8Array ? new Uint8Array(rawBytes) : new Uint8Array(rawBytes);
          void fetch(`/api/studio/save-local?name=${encodeURIComponent(displayName)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/octet-stream' },
            body: blobBytes.buffer.slice(0),
          })
            .then(async (res) => {
              const data = await res.json();
              if (!res.ok) throw new Error(data?.error || `Save failed (HTTP ${res.status})`);
              setDirty(false);
              setNotice({
                kind: 'ok',
                text: `Saved ${data.file?.name || displayName} (${formatBytes(blobBytes.byteLength)}) to ${data.savedTo}`,
              });
            })
            .catch(() => {
              const url = URL.createObjectURL(new Blob([blobBytes], { type: 'application/octet-stream' }));
              const a = document.createElement('a');
              a.href = url;
              a.download = displayName;
              a.click();
              setTimeout(() => URL.revokeObjectURL(url), 10000);
              setNotice({ kind: 'ok', text: `Downloaded ${displayName} (${formatBytes(blobBytes.byteLength)})` });
            });
          return;
        }

        const pendingAdopt = saveTriggeredBy.current?.adoptClipId;
        saveTriggeredBy.current = null;
        const adoptQuery =
          pendingAdopt && displayName.toLowerCase().endsWith('.mp4')
            ? `&adopt=1&clipId=${encodeURIComponent(pendingAdopt)}`
            : '';

        void persistBytesToJob(activeJob.id, displayName, rawBytes, adoptQuery)
          .then(({ file, adopted, savedTo }) => {
            setDirty(false);
            setNotice({
              kind: 'ok',
              text: adopted
                ? `Saved ${file.name} and updated clip export${savedTo ? ` -> ${savedTo}` : ''}`
                : `Saved ${file.name} (${formatBytes(file.bytes)})${savedTo ? ` -> ${savedTo}` : ' to project'}`,
            });
          })
          .catch((err) => {
            setNotice({
              kind: 'warn',
              text: err instanceof Error ? err.message : 'Failed to save Studio file',
            });
          });
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [activeJob, getApi, msgPrefix, persistBytesToJob, theme]);

  const syncTimelineCaptions = useCallback(async () => {
    const api = getApi();
    if (!api || !engineReady) return [];
    const pollSeq = captionMutationSeqRef.current;
    setCuesSyncing(true);
    try {
      const res = (await api.execute('captions.list', {})) as {
        tracks?: Array<{
          id: number;
          label?: string;
          captions?: Array<{ id: number; in: string; out: string; start: number; end: number; text: string }>;
        }>;
      } | null;
      if (pollSeq !== captionMutationSeqRef.current) return [];
      const tracks = res?.tracks || [];
      const primary = tracks.find((t) => (t.captions?.length || 0) > 0) || tracks[0];
      if (primary) {
        setCaptionTrackId(primary.label || String(primary.id) || 'C1');
        setCaptionCues((prev) => {
          const prevById = new Map(prev.map((item) => [item.id, item]));
          return (primary.captions || []).map((c) => {
            const activeEdit = editingCueIdRef.current === c.id ? prevById.get(c.id) : undefined;
            return {
              id: c.id,
              in: c.in || '00:00:00:00',
              out: c.out || '00:00:00:00',
              startSec: Number(((c.start || 0) / TICKS_PER_SECOND).toFixed(2)),
              endSec: Number(((c.end || 0) / TICKS_PER_SECOND).toFixed(2)),
              text: activeEdit ? activeEdit.text : c.text || '',
            };
          });
        });
        return tracks;
      }
      setCaptionCues([]);
      return [];
    } catch {
      return [];
    } finally {
      setCuesSyncing(false);
    }
  }, [engineReady, getApi]);

  const applyStyleToTrack = useCallback(
    async (styleCfg: StudioCaptionStyle, track = captionTrackId || 'C1') => {
      const api = getApi();
      if (!api || !engineReady) return;
      await api.execute('captions.setStyle', {
        track,
        font: styleCfg.font,
        fontStyle: styleCfg.font === 'Inter' ? styleCfg.fontStyle : 'Regular',
        size: styleCfg.size,
        color: toRgbaHex(styleCfg.color, 'ff'),
        background: styleCfg.background,
        backgroundColor: toRgbaHex(styleCfg.backgroundColor, 'd9'),
        outline: styleCfg.outline,
        outlineColor: toRgbaHex(styleCfg.outlineColor, 'ff'),
        align: styleCfg.align,
        anchor: styleCfg.anchor,
        margin: styleCfg.margin,
        lineSpacing: 1.2,
      });
    },
    [captionTrackId, engineReady, getApi],
  );

  const ensureEditableCaptionTrack = useCallback(
    async (styleId: string, styleCfg: StudioCaptionStyle) => {
      const api = getApi();
      if (!api || !engineReady) return 'C1';
      let tracks = await syncTimelineCaptions();
      if (!tracks.length) {
        if (activeJob && activeClip) {
          try {
            const titleSlug = sanitizeBase(activeClip.title || activeClip.id);
            const srtRes = await fetch(
              `/api/jobs/${activeJob.id}/clips/${activeClip.id}/srt?style=${encodeURIComponent(styleId)}`,
            );
            if (srtRes.ok) {
              const srtPath = (
                await api.importUrl(
                  `/api/jobs/${activeJob.id}/clips/${activeClip.id}/srt?style=${encodeURIComponent(styleId)}`,
                  `${titleSlug}.srt`,
                )
              )?.paths?.[0];
              if (srtPath) {
                await api.execute('captions.import', { path: srtPath, format: 'srt', track: 'C1' });
                tracks = await syncTimelineCaptions();
              }
            }
          } catch {
            // Fall through to starter track
          }
        }
      }
      if (!tracks.length) {
        await api.execute('captions.newTrack', { format: 'Subtitle', name: 'ShotFrame Captions' }).catch(() => {});
        await api.execute('captions.add', {
          track: 'C1',
          text: activeClip?.title || 'Editable Timeline Caption',
          seconds: 0.1,
          durationSeconds: 2.5,
        }).catch(() => {});
        tracks = await syncTimelineCaptions();
      }
      const trackRef = tracks.find((t) => (t.captions?.length || 0) > 0)?.label || tracks[0]?.label || 'C1';
      setCaptionTrackId(trackRef);
      await applyStyleToTrack(styleCfg, trackRef).catch(() => {});
      await syncTimelineCaptions();
      return trackRef;
    },
    [activeClip, activeJob, applyStyleToTrack, engineReady, getApi, syncTimelineCaptions],
  );

  const handleSelectCaptionTemplate = async (templateId: string) => {
    const tpl = templateList.find((t) => t.id === templateId);
    if (!tpl) return;
    setSelectedCaptionStyleId(tpl.id);
    const nextStyle = styleFromTemplate(tpl, String(activeClip?.settings?.captionPosition || 'lower'));
    setCaptionStyle(nextStyle);
    if (!engineReady) return;
    try {
      const trackRef = await ensureEditableCaptionTrack(tpl.id, nextStyle);
      setNotice({ kind: 'ok', text: `Applied "${tpl.label}" caption template to timeline track ${trackRef}` });
    } catch (err) {
      setNotice({ kind: 'warn', text: err instanceof Error ? err.message : 'Unable to apply caption template' });
    }
  };

  const handleStylePatch = (patch: Partial<StudioCaptionStyle>) => {
    setCaptionStyle((prev) => {
      const next = { ...prev, ...patch };
      if (engineReady) {
        void applyStyleToTrack(next, captionTrackId).catch(() => {});
      }
      return next;
    });
  };

  useEffect(() => {
    if (!captionsOpen || !engineReady) return;
    void syncTimelineCaptions();
    const timer = window.setInterval(() => {
      void syncTimelineCaptions();
    }, 2500);
    return () => window.clearInterval(timer);
  }, [captionsOpen, engineReady, syncTimelineCaptions]);

  const loadClipIntoStudio = useCallback(
    async (targetClip: Clip | null, mode: 'clip' | 'source' = 'clip') => {
      if (!activeJob) return;
      const api = getApi();
      if (!api || !engineReady) {
        setNotice({ kind: 'warn', text: 'Wait for Studio Editor engine to finish loading.' });
        return;
      }

      setBusyAction(mode === 'source' ? 'Loading source video into Studio…' : 'Importing clip + caption template…');
      setNotice(null);
      try {
        const hasExport =
          mode === 'clip' && targetClip && activeJob.exports?.some((e) => e.clipId === targetClip.id);
        const titleSlug = sanitizeBase(
          mode === 'clip' && targetClip ? targetClip.title || targetClip.id : activeJob.title || 'source',
        );
        const preferredUrl =
          mode === 'clip' && targetClip && activeJob.sourceUrl
            ? `/api/jobs/${activeJob.id}/clips/${targetClip.id}/clean-video`
            : hasExport && targetClip
              ? `/api/jobs/${activeJob.id}/export/${targetClip.id}`
              : `/api/jobs/${activeJob.id}/source`;
        const mediaFilename = mode === 'clip' && targetClip ? `${titleSlug}.mp4` : `${titleSlug}-source.mp4`;

        let importResult = await api.importUrl(preferredUrl, mediaFilename);
        if (importResult?.errors?.length && hasExport && targetClip && preferredUrl.includes('clean-video')) {
          importResult = await api.importUrl(`/api/jobs/${activeJob.id}/export/${targetClip.id}`, mediaFilename);
        }
        if (importResult?.errors?.length) throw new Error(importResult.errors[0]);
        const firstItem = importResult?.items?.[0];

        if (mode === 'clip') {
          const activeTplId = String(targetClip?.settings?.style || activeJob.options?.style || selectedCaptionStyleId || 'impact');
          const activeTpl = templateList.find((t) => t.id === activeTplId) || templateList[0];
          const nextStyle = styleFromTemplate(activeTpl, String(targetClip?.settings?.captionPosition || 'lower'));
          setSelectedCaptionStyleId(activeTpl.id);
          setCaptionStyle(nextStyle);

          // Import SRT BEFORE file.newSequence so importUrl stores it in VFS without auto-creating duplicate tracks
          let srtPath: string | null = null;
          if (targetClip) {
            try {
              const srtEndpoint = `/api/jobs/${activeJob.id}/clips/${targetClip.id}/srt?style=${encodeURIComponent(activeTpl.id)}`;
              const srtRes = await fetch(srtEndpoint);
              if (srtRes.ok) {
                srtPath = (await api.importUrl(srtEndpoint, `${titleSlug}.srt`))?.paths?.[0] || null;
              }
            } catch {
              // Optional captions
            }
          }

          const isWide = targetClip?.settings?.outputFormat === 'video';
          await api.execute('file.newSequence', {
            name: (targetClip?.title) || titleSlug,
            width: isWide ? 1920 : 1080,
            height: isWide ? 1080 : 1920,
            fps: 30,
            sampleRate: 48000,
            ...(firstItem !== undefined ? { fromItem: firstItem } : {}),
          });

          if (srtPath) {
            await api.execute('captions.import', { path: srtPath, format: 'srt', track: 'C1' });
          } else {
            await api.execute('captions.newTrack', { format: 'Subtitle', name: 'ShotFrame Captions' }).catch(() => {});
            await api.execute('captions.add', {
              track: 'C1',
              text: targetClip?.title || 'Editable Caption',
              seconds: 0.1,
              durationSeconds: 2.5,
            }).catch(() => {});
          }

          await applyStyleToTrack(nextStyle, 'C1').catch(() => {});
          const tracks = await syncTimelineCaptions();
          const firstCueId = tracks?.[0]?.captions?.[0]?.id;
          if (firstCueId) {
            await api.execute('captions.goTo', { caption: firstCueId }).catch(() => {});
            await api.execute('captions.select', { captions: [firstCueId] }).catch(() => {});
          }
        } else if (firstItem !== undefined) {
          await api.execute('file.newSequence', {
            name: activeJob.title || 'Stream Timeline',
            width: activeJob.metadata?.width || 1920,
            height: activeJob.metadata?.height || 1080,
            fps: 30,
            sampleRate: 48000,
            fromItem: firstItem,
          });
        }

        setNotice({
          kind: 'ok',
          text:
            mode === 'source'
              ? 'Loaded source stream into Studio'
              : `Loaded "${targetClip?.title || 'Clip'}" into Studio timeline`,
        });
      } catch (err) {
        setNotice({
          kind: 'warn',
          text: err instanceof Error ? err.message : 'Failed to import media into Studio',
        });
      } finally {
        setBusyAction('');
      }
    },
    [activeJob, applyStyleToTrack, engineReady, getApi, selectedCaptionStyleId, syncTimelineCaptions, templateList],
  );

  useEffect(() => {
    if (!engineReady || !initialClipId || !activeJob || !activeClip) return;
    const key = `${activeJob.id}:${activeClip.id}`;
    if (autoLoadedClipRef.current === key) return;
    autoLoadedClipRef.current = key;
    void loadClipIntoStudio(activeClip, 'clip');
  }, [activeClip, activeJob, engineReady, initialClipId, loadClipIntoStudio]);

  const handleSaveProject = async () => {
    const api = getApi();
    if (!api || !engineReady) return;
    setBusyAction('Saving project to workspace…');
    try {
      await api.execute('file.save');
    } catch (err) {
      setNotice({ kind: 'warn', text: err instanceof Error ? err.message : 'Save command failed' });
    } finally {
      setBusyAction('');
    }
  };

  const handleExportMp4 = async () => {
    const api = getApi();
    if (!api || !engineReady) return;
    const baseName = sanitizeBase(activeClip?.title || activeJob?.title || 'studio-edit');
    const targetName = `${baseName}-studio.mp4`;
    setBusyAction('Rendering H.264 MP4 on native encoder…');
    try {
      if (activeJob) {
        const res = (await api.execute('captions.list', {}).catch(() => null)) as {
          tracks?: Array<{
            id: number;
            label?: string;
            style?: Record<string, unknown>;
            captions?: Array<{ id: number; start: number; end: number; text: string }>;
          }>;
        } | null;
        const primaryTrack =
          res?.tracks?.find((t) => (t.captions?.length || 0) > 0) || res?.tracks?.[0] || null;
        const liveCues = (primaryTrack?.captions || []).map((c) => ({
          startSec: Number(((c.start || 0) / TICKS_PER_SECOND).toFixed(3)),
          endSec: Number(((c.end || 0) / TICKS_PER_SECOND).toFixed(3)),
          text: c.text || '',
        }));
        const cuesPayload = liveCues.length ? liveCues : captionCues;
        const isWide = activeClip?.settings?.outputFormat === 'video';
        const result = await apiJson<{
          file: SavedStudioFile;
          adopted: boolean;
          savedTo: string | null;
          job?: Job;
          ms?: number;
        }>(`/api/jobs/${activeJob.id}/studio/export`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            clipId: activeClip?.id || undefined,
            filename: targetName,
            width: isWide ? 1920 : 1080,
            height: isWide ? 1080 : 1920,
            cues: cuesPayload,
            style: captionStyle,
          }),
        });
        await refreshSavedFiles(activeJob.id);
        if (result.job && onJobUpdated) onJobUpdated(result.job);
        const elapsed = Number.isFinite(result.ms) ? ` in ${(Number(result.ms) / 1000).toFixed(1)}s` : '';
        setNotice({
          kind: 'ok',
          text: `Exported ${result.file.name} (${formatBytes(result.file.bytes)})${elapsed}${result.savedTo ? ` -> ${result.savedTo}` : ''}`,
        });
        setDrawerOpen(true);
        return;
      }

      const beforeFiles = api.files ? await api.files() : [];
      await api.execute('file.exportMedia', { format: 'h264', path: targetName });
      if (api.files && api.readFile) {
        const afterFiles = await api.files();
        const candidate =
          afterFiles.find((p) => p.endsWith(targetName)) ||
          afterFiles.find((p) => p.toLowerCase().endsWith('.mp4') && !beforeFiles.includes(p));
        if (candidate) {
          const bytes = await api.readFile(candidate);
          const url = URL.createObjectURL(new Blob([bytes.buffer.slice(0) as ArrayBuffer], { type: 'video/mp4' }));
          const a = document.createElement('a');
          a.href = url;
          a.download = targetName;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 10000);
          setNotice({ kind: 'ok', text: `Downloaded ${targetName} (${formatBytes(bytes.byteLength)})` });
        }
      }
    } catch (err) {
      saveTriggeredBy.current = null;
      setNotice({ kind: 'warn', text: err instanceof Error ? err.message : 'Studio export failed' });
    } finally {
      setBusyAction('');
    }
  };

  const handleOpenSavedProject = async (file: SavedStudioFile) => {
    const iframeWin = iframeRef.current?.contentWindow;
    if (!iframeWin || !engineReady) return;
    setBusyAction(`Opening ${file.name}…`);
    try {
      if (file.kind === 'project') {
        const res = await fetch(file.url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const bytes = await res.arrayBuffer();
        const openName = file.name.replace(/\.sfproj$/i, `.${['f', 'c', 'p', 'r', 'o', 'j'].join('')}`);
        iframeWin.postMessage({ type: `${msgPrefix}open`, name: openName, bytes }, window.location.origin, [bytes]);
        setDrawerOpen(false);
        setNotice({ kind: 'ok', text: `Opened ${file.name}` });
      } else {
        const api = getApi();
        if (api) {
          await api.importUrl(file.url, file.name);
          setDrawerOpen(false);
          setNotice({ kind: 'ok', text: `Imported ${file.name} into Project Bin` });
        }
      }
    } catch (err) {
      setNotice({ kind: 'warn', text: err instanceof Error ? err.message : 'Unable to open saved file' });
    } finally {
      setBusyAction('');
    }
  };

  const handleLocalFileUpload = async (files: FileList | null) => {
    if (!files?.length || !engineReady) return;
    const first = files[0];
    const lower = first.name.toLowerCase();
    if (lower.endsWith('.sfproj') || lower.endsWith(`.${['f', 'c', 'p', 'r', 'o', 'j'].join('')}`)) {
      const bytes = await first.arrayBuffer();
      const openName = first.name.replace(/\.sfproj$/i, `.${['f', 'c', 'p', 'r', 'o', 'j'].join('')}`);
      iframeRef.current?.contentWindow?.postMessage(
        { type: `${msgPrefix}open`, name: openName, bytes },
        window.location.origin,
        [bytes],
      );
      setNotice({ kind: 'ok', text: `Opened project ${first.name}` });
      return;
    }
    const api = getApi();
    if (api?.importFiles) {
      setBusyAction(`Importing ${files.length} file(s)…`);
      try {
        await api.importFiles(Array.from(files));
        setNotice({ kind: 'ok', text: `Imported ${files.length} media file(s)` });
      } finally {
        setBusyAction('');
      }
    }
  };

  const handleSendToPosting = async (file: SavedStudioFile) => {
    if (!activeJob) return;
    setBusyAction(`Adding ${file.name} to Posting Calendar…`);
    try {
      await apiJson(`/api/jobs/${activeJob.id}/studio/files/${encodeURIComponent(file.name)}/posting`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clipId: activeClip?.id }),
      });
      setNotice({ kind: 'ok', text: `Queued "${file.name}" in Posting Calendar` });
      onOpenPosting?.();
    } catch (err) {
      setNotice({ kind: 'warn', text: err instanceof Error ? err.message : 'Unable to add export to Posting' });
    } finally {
      setBusyAction('');
    }
  };

  const handleDeleteSavedFile = async (file: SavedStudioFile) => {
    if (!activeJob) return;
    try {
      await apiJson(`/api/jobs/${activeJob.id}/studio/files/${encodeURIComponent(file.name)}`, {
        method: 'DELETE',
      });
      await refreshSavedFiles(activeJob.id);
    } catch (err) {
      setNotice({ kind: 'warn', text: err instanceof Error ? err.message : 'Delete failed' });
    }
  };

  const handleInstallEngine = async () => {
    setInstalling(true);
    setEngineError('');
    try {
      const s = await apiJson<StudioEngineStatus>('/api/studio-engine/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      setRuntime(s);
      setFrameKey((k) => k + 1);
    } catch (err) {
      setEngineError(err instanceof Error ? err.message : 'Failed to install Studio runtime');
    } finally {
      setInstalling(false);
    }
  };

  const handleUpdateCueText = async (cueId: number, text: string) => {
    const api = getApi();
    if (!api || !engineReady) return;
    captionMutationSeqRef.current += 1;
    setCaptionCues((prev) => prev.map((c) => (c.id === cueId ? { ...c, text } : c)));
    try {
      await api.execute('captions.setText', { caption: cueId, text });
    } catch (err) {
      setNotice({ kind: 'warn', text: err instanceof Error ? err.message : 'Unable to update caption text' });
    }
  };

  const handleUpdateCueTimes = async (cueId: number, startSeconds: number, endSeconds: number) => {
    const api = getApi();
    if (!api || !engineReady) return;
    captionMutationSeqRef.current += 1;
    if (!Number.isFinite(startSeconds) || !Number.isFinite(endSeconds) || endSeconds <= startSeconds + 0.05) {
      setNotice({ kind: 'warn', text: 'Caption end time must be after start time.' });
      await syncTimelineCaptions();
      return;
    }
    try {
      await api.execute('captions.setTimes', {
        caption: cueId,
        startSeconds: Math.max(0, startSeconds),
        endSeconds: Math.max(startSeconds + 0.08, endSeconds),
      });
      await syncTimelineCaptions();
    } catch (err) {
      setNotice({ kind: 'warn', text: err instanceof Error ? err.message : 'Caption times conflict on track' });
      await syncTimelineCaptions();
    }
  };

  const handleJumpToCue = async (cueId: number) => {
    const api = getApi();
    if (!api || !engineReady) return;
    try {
      await api.execute('captions.goTo', { caption: cueId });
      await api.execute('captions.select', { captions: [cueId] });
    } catch {
      // Ignore if track selection changed
    }
  };

  const handleAddCue = async () => {
    const api = getApi();
    if (!api || !engineReady) return;
    captionMutationSeqRef.current += 1;
    try {
      const lastEnd = captionCues.length ? Math.max(...captionCues.map((c) => c.endSec)) : 0;
      const startSec = captionCues.length ? Number((lastEnd + 0.1).toFixed(2)) : 0.1;
      await api.execute('captions.newTrack', { format: 'Subtitle', name: 'ShotFrame Captions' }).catch(() => {});
      await api.execute('captions.add', {
        track: captionTrackId || 'C1',
        text: 'New caption',
        seconds: startSec,
        durationSeconds: 2.0,
      }).catch(async () => {
        await api.execute('captions.add', {
          track: captionTrackId || 'C1',
          text: 'New caption',
          durationSeconds: 2.0,
        });
      });
      await applyStyleToTrack(captionStyle, captionTrackId || 'C1').catch(() => {});
      await syncTimelineCaptions();
    } catch (err) {
      setNotice({ kind: 'warn', text: err instanceof Error ? err.message : 'Open a sequence first to add timeline captions' });
    }
  };

  const handleDeleteCue = async (cueId: number) => {
    const api = getApi();
    if (!api || !engineReady) return;
    captionMutationSeqRef.current += 1;
    try {
      await api.execute('captions.delete', { captions: [cueId] });
      await syncTimelineCaptions();
    } catch (err) {
      setNotice({ kind: 'warn', text: err instanceof Error ? err.message : 'Unable to delete caption cue' });
    }
  };

  const handleUpgradeCuesToV2 = async (cueIds?: number[]) => {
    const api = getApi();
    if (!api || !engineReady) return;
    captionMutationSeqRef.current += 1;
    const targets = cueIds?.length ? cueIds : captionCues.map((c) => c.id);
    if (!targets.length) {
      setNotice({ kind: 'warn', text: 'No caption cues on the track to upgrade.' });
      return;
    }
    setBusyAction('Converting captions to editable V2 timeline graphics…');
    try {
      await api.execute('captions.select', { captions: targets });
      await api.execute('graphics.upgradeCaption', {});
      await syncTimelineCaptions();
      setNotice({
        kind: 'ok',
        text: `Upgraded ${targets.length} ${targets.length === 1 ? 'caption' : 'captions'} to editable V2 graphic layers on the timeline`,
      });
    } catch (err) {
      setNotice({ kind: 'warn', text: err instanceof Error ? err.message : 'Unable to upgrade captions to V2 graphics' });
    } finally {
      setBusyAction('');
    }
  };

  const handleReimportSrt = async () => {
    if (!activeJob || !activeClip || !engineReady) return;
    const api = getApi();
    if (!api) return;
    setBusyAction('Loading caption template onto timeline…');
    try {
      const titleSlug = sanitizeBase(activeClip.title || activeClip.id);
      const srtEndpoint = `/api/jobs/${activeJob.id}/clips/${activeClip.id}/srt?style=${encodeURIComponent(selectedCaptionStyleId)}`;
      const res = await fetch(srtEndpoint);
      if (!res.ok) throw new Error('No timed transcript captions available for this clip');
      const srtPath = (await api.importUrl(srtEndpoint, `${titleSlug}-${selectedCaptionStyleId}.srt`))?.paths?.[0];
      if (!srtPath) throw new Error('Unable to stage SRT into Studio workspace');
      await api.execute('captions.import', { path: srtPath, format: 'srt', track: 'C1' });
      await applyStyleToTrack(captionStyle, 'C1');
      await syncTimelineCaptions();
      setNotice({ kind: 'ok', text: `Loaded timeline captions formatted with "${selectedCaptionStyleId}"` });
    } catch (err) {
      setNotice({ kind: 'warn', text: err instanceof Error ? err.message : 'Failed to load SRT captions' });
    } finally {
      setBusyAction('');
    }
  };

  const handleSaveTemplateToClip = async () => {
    if (!activeJob || !activeClip) return;
    const pos = captionStyle.anchor === 'top' ? 'upper' : captionStyle.anchor === 'middle' ? 'center' : 'lower';
    try {
      const updatedClip = await apiJson<Clip>(`/api/jobs/${activeJob.id}/clips/${activeClip.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          settings: {
            style: selectedCaptionStyleId,
            captionPosition: pos,
            accentColor: captionStyle.color.slice(0, 7),
          },
        }),
      });
      if (onJobUpdated) {
        onJobUpdated({
          ...activeJob,
          clips: activeJob.clips.map((c) => (c.id === updatedClip.id ? updatedClip : c)),
        });
      }
      setNotice({ kind: 'ok', text: `Saved "${selectedCaptionStyleId}" caption template to clip "${activeClip.title}"` });
    } catch (err) {
      setNotice({ kind: 'warn', text: err instanceof Error ? err.message : 'Unable to save template onto clip' });
    }
  };

  const studioControls = (
    <>
      {activeJob && activeJob.clips?.length > 0 && (
        <label className="fc-picker fc-clip-picker">
          <span className="sr-only">Clip</span>
          <select
            aria-label="Clip to import"
            value={activeClip?.id || ''}
            onChange={(e) => setSelectedClipId(e.target.value)}
            title={activeClip ? activeClip.title : 'Select clip'}
          >
            <SelectValueButton />
            {activeJob.clips.map((c, idx) => (
              <option key={c.id} value={c.id}>
                Clip {idx + 1}: {c.title}
              </option>
            ))}
          </select>
        </label>
      )}

      <label className="fc-picker fc-cap-picker">
        <span className="sr-only">Caption template</span>
        <select
          aria-label="Caption template"
          title="Apply a live ShotFrame caption template along the timeline"
          value={selectedCaptionStyleId}
          disabled={!engineReady}
          onChange={(e) => void handleSelectCaptionTemplate(e.target.value)}
        >
          <SelectValueButton />
          {templateList.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>
      </label>

      <button
        type="button"
        className={`btn btn-ghost btn-sm ${captionsOpen ? 'is-active' : ''}`}
        disabled={!engineReady}
        aria-expanded={captionsOpen}
        title="Edit caption template style, cues, and timing along the timeline"
        onClick={() => {
          setDrawerOpen(false);
          setCaptionsOpen((v) => !v);
        }}
      >
        <Captions size={14} aria-hidden="true" />
        <span>Captions{captionCues.length ? ` (${captionCues.length})` : ''}</span>
      </button>

      {activeJob && activeClip && (
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled={!engineReady || Boolean(busyAction)}
          onClick={() => void loadClipIntoStudio(activeClip, 'clip')}
          aria-label="Load Clip"
          title="Import clean clip video + editable caption template onto timeline"
        >
          <Sparkles size={14} aria-hidden="true" />
          <span>Load</span>
        </button>
      )}

      {activeJob?.sourceUrl && (
        <button
          type="button"
          className="btn btn-ghost btn-sm fc-icon-action"
          disabled={!engineReady || Boolean(busyAction)}
          onClick={() => void loadClipIntoStudio(activeClip, 'source')}
          aria-label="Load source stream"
          title="Import full source stream video into Studio"
        >
          <Layers size={14} aria-hidden="true" />
        </button>
      )}

      <button
        type="button"
        className="btn btn-ghost btn-sm fc-icon-action"
        disabled={!engineReady}
        onClick={() => localFileInputRef.current?.click()}
        aria-label="Import file"
        title="Open saved .sfproj or import media files from disk"
      >
        <Upload size={14} aria-hidden="true" />
      </button>

      <span className="fc-divider" aria-hidden="true" />

      <button
        type="button"
        className="btn btn-secondary btn-sm"
        disabled={!engineReady || Boolean(busyAction)}
        onClick={() => void handleSaveProject()}
        title={dirty ? 'Save timeline project (unsaved changes)' : 'Save timeline project into ShotFrame workspace'}
      >
        <Save size={14} aria-hidden="true" />
        <span>Save</span>
        {dirty && <span className="sf-unsaved-dot" aria-hidden="true" />}
      </button>

      <button
        type="button"
        className="btn btn-primary btn-sm"
        disabled={!engineReady || Boolean(busyAction)}
        onClick={() => void handleExportMp4()}
        title="Render edited timeline to H.264 MP4"
      >
        <Download size={14} aria-hidden="true" />
        <span>Export MP4</span>
      </button>

      <button
        type="button"
        className={`btn btn-ghost btn-sm ${drawerOpen ? 'is-active' : ''}`}
        onClick={() => {
          setCaptionsOpen(false);
          setDrawerOpen((v) => !v);
        }}
        aria-expanded={drawerOpen}
        aria-label={`Saved (${savedFiles.length})`}
        title={`View saved Studio projects and exports (${savedFiles.length})`}
      >
        <FolderOpen size={14} aria-hidden="true" />
        <span>{savedFiles.length}</span>
      </button>
    </>
  );

  return (
    <div className={`fc-shell ${toolbarPortalTarget ? 'is-portaled' : ''}`}>
      <input
        ref={localFileInputRef}
        type="file"
        multiple
        accept=".sfproj,.mp4,.mov,.webm,.mkv,.mp3,.wav,.srt,.vtt,.png,.jpg"
        className="sr-only"
        onChange={(e) => {
          void handleLocalFileUpload(e.target.files);
          e.target.value = '';
        }}
      />

      {toolbarPortalTarget ? (
        createPortal(<div className="sf-studio-nav">{studioControls}</div>, toolbarPortalTarget)
      ) : (
        <header className="fc-bridge-bar">
          <div className="fc-bridge-left">
            <button type="button" className="btn btn-ghost btn-sm" onClick={onBack}>
              <ArrowLeft size={15} aria-hidden="true" />
              <span>Back</span>
            </button>

            {availableJobs.length > 0 && (
              <label className="fc-picker">
                <span className="sr-only">Project</span>
                <select
                  aria-label="ShotFrame project"
                  value={activeJob?.id || ''}
                  onChange={(e) => {
                    setSelectedJobId(e.target.value);
                    onSelectJob?.(e.target.value);
                  }}
                >
                  <SelectValueButton />
                  {availableJobs.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.title || `Project ${j.id.slice(0, 6)}`}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          <div className="fc-bridge-actions">{studioControls}</div>
        </header>
      )}

      {(busyAction || notice || engineError) && (
        <div
          className={`fc-status-strip ${engineError || notice?.kind === 'warn' ? 'is-warn' : notice?.kind === 'ok' ? 'is-ok' : ''}`}
          role="status"
          aria-live="polite"
        >
          {busyAction ? (
            <span className="fc-status-text">
              <Loader2 size={14} className="spin" aria-hidden="true" />
              {busyAction}
            </span>
          ) : engineError ? (
            <span className="fc-status-text">
              <AlertTriangle size={14} aria-hidden="true" />
              {engineError}
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => {
                  setWebglCompat((prev) => !prev);
                  setEngineError('');
                  setEngineReady(false);
                  setFrameKey((k) => k + 1);
                }}
              >
                <RefreshCw size={13} aria-hidden="true" />
                {webglCompat ? 'Retry Default GPU' : 'Switch to WebGL2 Compatibility'}
              </button>
            </span>
          ) : notice ? (
            <span className="fc-status-text">
              <Check size={14} aria-hidden="true" />
              {notice.text}
            </span>
          ) : null}
          {(notice || engineError) && !busyAction && (
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={() => {
                setNotice(null);
                setEngineError('');
              }}
            >
              Dismiss
            </button>
          )}
        </div>
      )}

      <div className="fc-stage">
        {runtimeLoading ? (
          <div className="fc-empty-state">
            <Loader2 size={28} className="spin" aria-hidden="true" />
            <h2>Initializing Studio Editor…</h2>
            <p>Verifying local non-linear video engine runtime</p>
          </div>
        ) : !runtime?.ready ? (
          <div className="fc-empty-state">
            <Film size={32} aria-hidden="true" />
            <h2>Studio Runtime Not Installed</h2>
            <p>Install the local WebAssembly editing engine bundle to launch multi-track Studio timelines.</p>
            <div className="fc-empty-actions">
              <button
                type="button"
                className="btn btn-primary"
                disabled={installing}
                onClick={() => void handleInstallEngine()}
              >
                {installing ? <Loader2 size={16} className="spin" aria-hidden="true" /> : <Download size={16} aria-hidden="true" />}
                <span>{installing ? 'Installing Runtime…' : 'Install Studio Runtime'}</span>
              </button>
              <code className="fc-cli-hint">npm run setup:studio</code>
            </div>
          </div>
        ) : (
          <iframe
            key={frameKey}
            ref={iframeRef}
            src={iframeSrc}
            title="ShotFrame Studio Non-Linear Video Editor"
            className="fc-iframe"
            allow="fullscreen; clipboard-read; clipboard-write"
          />
        )}

        {captionsOpen && (
          <aside className="fc-drawer fc-caption-drawer" aria-label="Timeline caption template editor">
            <div className="fc-drawer-head">
              <div>
                <h3>Caption Template &amp; Timeline</h3>
                <p>
                  Track {captionTrackId} · {captionCues.length} {captionCues.length === 1 ? 'cue' : 'cues'} editable live
                </p>
              </div>
              <div className="fc-drawer-head-actions">
                <button
                  type="button"
                  className="btn btn-ghost btn-xs"
                  onClick={() => void syncTimelineCaptions()}
                  title="Refresh cues from Studio timeline"
                >
                  <RefreshCw size={13} className={cuesSyncing ? 'spin' : ''} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-xs"
                  onClick={() => setCaptionsOpen(false)}
                  aria-label="Close caption template drawer"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="fc-cap-scroll">
              <div className="fc-cap-section">
                <span className="field-label">Template Preset</span>
                <div className="fc-cap-presets" role="group" aria-label="Caption template presets">
                  {templateList.slice(0, 10).map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      className={`fc-cap-chip ${selectedCaptionStyleId === tpl.id ? 'is-selected' : ''}`}
                      onClick={() => void handleSelectCaptionTemplate(tpl.id)}
                    >
                      <span
                        className="fc-cap-swatch"
                        style={{ backgroundColor: tpl.color }}
                        aria-hidden="true"
                      />
                      <span>{tpl.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="fc-cap-section">
                <span className="field-label">Track Style along Timeline ({captionTrackId})</span>
                <div className="fc-cap-style-grid">
                  <label>
                    <small>Font</small>
                    <select
                      aria-label="Track font"
                      value={captionStyle.font}
                      onChange={(e) => {
                        const font = e.target.value as StudioCaptionStyle['font'];
                        handleStylePatch({
                          font,
                          fontStyle: font === 'Inter' ? captionStyle.fontStyle : 'Regular',
                        });
                      }}
                    >
                      <SelectValueButton />
                      <option value="Inter">Inter (Sans)</option>
                      <option value="JetBrains Mono">JetBrains Mono</option>
                      <option value="Noto Serif">Noto Serif</option>
                    </select>
                  </label>

                  <label>
                    <small>Weight</small>
                    <select
                      aria-label="Track font weight"
                      value={captionStyle.font === 'Inter' ? captionStyle.fontStyle : 'Regular'}
                      disabled={captionStyle.font !== 'Inter'}
                      onChange={(e) =>
                        handleStylePatch({ fontStyle: e.target.value as StudioCaptionStyle['fontStyle'] })
                      }
                    >
                      <SelectValueButton />
                      <option value="Regular">Regular</option>
                      <option value="Medium">Medium</option>
                      <option value="SemiBold">SemiBold</option>
                      <option value="Bold">Bold</option>
                      <option value="Italic">Italic</option>
                    </select>
                  </label>

                  <label className="fc-cap-span2">
                    <small>Size · {captionStyle.size}px</small>
                    <input
                      type="range"
                      aria-label="Caption size"
                      min={28}
                      max={128}
                      step={2}
                      value={captionStyle.size}
                      onChange={(e) => handleStylePatch({ size: e.target.valueAsNumber })}
                    />
                  </label>

                  <label>
                    <small>Text Color</small>
                    <input
                      type="color"
                      aria-label="Caption color"
                      value={captionStyle.color}
                      onChange={(e) => handleStylePatch({ color: e.target.value })}
                    />
                  </label>

                  <label>
                    <small>Outline ({captionStyle.outline})</small>
                    <input
                      type="range"
                      aria-label="Caption outline width"
                      min={0}
                      max={12}
                      step={1}
                      value={captionStyle.outline}
                      onChange={(e) => handleStylePatch({ outline: e.target.valueAsNumber })}
                    />
                  </label>

                  <label>
                    <small>Position</small>
                    <select
                      aria-label="Caption vertical position"
                      value={captionStyle.anchor}
                      onChange={(e) => {
                        const anchor = e.target.value as StudioCaptionStyle['anchor'];
                        handleStylePatch({ anchor, margin: anchor === 'middle' ? 0.04 : 0.14 });
                      }}
                    >
                      <SelectValueButton />
                      <option value="bottom">Bottom</option>
                      <option value="middle">Middle</option>
                      <option value="top">Top</option>
                    </select>
                  </label>

                  <label>
                    <small>Align</small>
                    <select
                      aria-label="Caption alignment"
                      value={captionStyle.align}
                      onChange={(e) =>
                        handleStylePatch({ align: e.target.value as StudioCaptionStyle['align'] })
                      }
                    >
                      <SelectValueButton />
                      <option value="left">Left</option>
                      <option value="center">Center</option>
                      <option value="right">Right</option>
                    </select>
                  </label>
                </div>

                <label className="fc-cap-switch-row">
                  <span>Background Box</span>
                  <SwitchInput
                    aria-label="Caption background box"
                    checked={captionStyle.background}
                    onChange={(e) => handleStylePatch({ background: e.target.checked })}
                  />
                </label>

                {captionStyle.background && (
                  <label className="fc-cap-bg-row">
                    <small>Box Color</small>
                    <input
                      type="color"
                      aria-label="Caption box color"
                      value={captionStyle.backgroundColor}
                      onChange={(e) => handleStylePatch({ backgroundColor: e.target.value })}
                    />
                  </label>
                )}
              </div>

              <div className="fc-cap-section">
                <div className="fc-cap-cues-head">
                  <span className="field-label">Timeline Cues</span>
                  <div className="fc-cap-cues-btns">
                    <button
                      type="button"
                      className="btn btn-secondary btn-xs"
                      onClick={() => void handleAddCue()}
                      title="Add caption cue on timeline track"
                    >
                      <Plus size={12} aria-hidden="true" />
                      <span>Add Cue</span>
                    </button>
                    {activeJob && activeClip && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs"
                        onClick={() => void handleReimportSrt()}
                        title="Reload clip transcript formatted for this template"
                      >
                        Reload SRT
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-primary btn-xs"
                      disabled={!captionCues.length || Boolean(busyAction)}
                      onClick={() => void handleUpgradeCuesToV2()}
                      title="Upgrade caption track cues into movable, keyframeable V2 Graphic clips on the timeline"
                    >
                      <Wand2 size={12} aria-hidden="true" />
                      <span>To V2 Clips</span>
                    </button>
                  </div>
                </div>

                {captionCues.length === 0 ? (
                  <div className="fc-cap-empty">
                    Pick a Caption Template above or click <strong>Add Cue</strong> to place editable captions along your Studio timeline.
                  </div>
                ) : (
                  <ul className="fc-cap-cue-list">
                    {captionCues.map((cue, i) => (
                      <li key={cue.id} className="fc-cap-cue-row">
                        <div className="fc-cap-cue-top">
                          <button
                            type="button"
                            className="fc-cap-time-pill mono"
                            onClick={() => void handleJumpToCue(cue.id)}
                            title="Jump playhead to this caption cue"
                          >
                            #{i + 1} · {cue.in}–{cue.out}
                          </button>
                          <div className="fc-cap-cue-actions">
                            <button
                              type="button"
                              className="btn btn-ghost btn-xs"
                              onClick={() => void handleUpgradeCuesToV2([cue.id])}
                              title="Upgrade this cue to a V2 Graphic clip"
                            >
                              V2
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-xs"
                              onClick={() => void handleDeleteCue(cue.id)}
                              aria-label={`Delete cue ${i + 1}`}
                            >
                              <Trash2 size={12} aria-hidden="true" />
                            </button>
                          </div>
                        </div>

                        <textarea
                          rows={2}
                          aria-label={`Caption cue ${i + 1} text`}
                          value={cue.text}
                          onFocus={() => {
                            editingCueIdRef.current = cue.id;
                          }}
                          onBlur={() => {
                            if (editingCueIdRef.current === cue.id) editingCueIdRef.current = null;
                          }}
                          onChange={(e) => void handleUpdateCueText(cue.id, e.target.value)}
                        />

                        <div className="fc-cap-times-row">
                          <label>
                            <small>In (s)</small>
                            <input
                              type="number"
                              step="0.05"
                              min="0"
                              aria-label={`Cue ${i + 1} start seconds`}
                              defaultValue={cue.startSec}
                              key={`${cue.id}-s-${cue.startSec}`}
                              onBlur={(e) => {
                                const val = e.target.valueAsNumber;
                                if (Number.isFinite(val) && Math.abs(val - cue.startSec) > 0.01) {
                                  void handleUpdateCueTimes(cue.id, val, cue.endSec);
                                }
                              }}
                            />
                          </label>
                          <label>
                            <small>Out (s)</small>
                            <input
                              type="number"
                              step="0.05"
                              min="0.1"
                              aria-label={`Cue ${i + 1} end seconds`}
                              defaultValue={cue.endSec}
                              key={`${cue.id}-e-${cue.endSec}`}
                              onBlur={(e) => {
                                const val = e.target.valueAsNumber;
                                if (Number.isFinite(val) && Math.abs(val - cue.endSec) > 0.01) {
                                  void handleUpdateCueTimes(cue.id, cue.startSec, val);
                                }
                              }}
                            />
                          </label>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {activeJob && activeClip && (
                <div className="fc-cap-footer">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => void handleSaveTemplateToClip()}
                  >
                    <Check size={14} aria-hidden="true" />
                    <span>Save Template to Clip Settings</span>
                  </button>
                </div>
              )}
            </div>
          </aside>
        )}

        {drawerOpen && (
          <aside className="fc-drawer" aria-label="Saved Studio files">
            <div className="fc-drawer-head">
              <div>
                <h3>Project Studio Files</h3>
                <p>
                  {activeJob ? activeJob.title || `Job ${activeJob.id.slice(0, 8)}` : 'Select a ShotFrame project'}
                </p>
              </div>
              <button type="button" className="btn btn-ghost btn-xs" onClick={() => setDrawerOpen(false)}>
                Close
              </button>
            </div>

            {filesLoading ? (
              <div className="fc-drawer-empty">Loading saved files…</div>
            ) : savedFiles.length === 0 ? (
              <div className="fc-drawer-empty">
                Use <strong>Save Project</strong> or <strong>Ctrl+S / Export</strong> to store timelines, renders, and captions here.
              </div>
            ) : (
              <ul className="fc-file-list">
                {savedFiles.map((file) => (
                  <li key={file.name} className="fc-file-row">
                    <div className="fc-file-meta">
                      <span className="fc-file-name">{file.name}</span>
                      <span className="fc-file-sub mono">
                        {file.kind.toUpperCase()} · {formatBytes(file.bytes)}
                      </span>
                    </div>
                    <div className="fc-file-actions">
                      <button
                        type="button"
                        className="btn btn-secondary btn-xs"
                        disabled={!engineReady}
                        onClick={() => void handleOpenSavedProject(file)}
                      >
                        Open
                      </button>
                      {file.kind === 'video' && (
                        <button
                          type="button"
                          className="btn btn-primary btn-xs"
                          onClick={() => void handleSendToPosting(file)}
                          title="Add exported MP4 to Posting Calendar"
                        >
                          <CalendarPlus size={13} aria-hidden="true" />
                          <span>Post</span>
                        </button>
                      )}
                      <a
                        href={`${file.url}?download=1`}
                        download={file.name}
                        className="btn btn-ghost btn-xs"
                        title={`Download ${file.name}`}
                      >
                        <Download size={13} aria-hidden="true" />
                      </a>
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs"
                        onClick={() => void handleDeleteSavedFile(file)}
                        aria-label={`Delete ${file.name}`}
                      >
                        <Trash2 size={13} aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
