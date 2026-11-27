import { useEffect, useState } from 'react';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Link2,
  Loader2,
  Music2,
  Play,
  Share2,
  Square,
  Upload,
  X,
} from 'lucide-react';
import type { EditTemplate } from './types';
import { formatTime } from './logic.mjs';
import {
  AutomationPlatformPanel,
  INITIAL_PLATFORM_CONFIGS,
  type AutomationPlatformId,
  type PlatformDraftConfigs,
  type YouTubeConnectionState,
} from './components/AutomationPlatformPanel';

type RecipeDestination = {
  platform: AutomationPlatformId;
  [key: string]: unknown;
};

type Recipe = {
  name: string;
  url: string;
  template: string;
  sourceMode: string;
  segmentSeconds: number;
  maxSegments: number;
  maxPending: number;
  minScore: number;
  maxUploadsPerRun: number;
  maxDailyUploads: number;
  posting: string;
  publishingEnabled: boolean;
  madeForKids: boolean;
  intervalMinutes: number;
  startAt: string;
  autoResume: boolean;
  outputMode: string;
  contextText: string;
  destination?: RecipeDestination;
  metadata: {
    titleTemplate?: string;
    descriptionTemplate?: string;
    categoryId?: string;
    tags?: string[];
  };
  options: {
    outputFormat?: string;
    model: string;
    language: string;
    picker: string;
    count: number;
  };
};

type Script = {
  id: string;
  recipe: Recipe;
  enabled: boolean;
  status: string;
  message: string;
  jobs: { id: string; key: string }[];
  publications: {
    key: string;
    jobId: string;
    state: string;
    videoId?: string;
    url?: string;
    error?: string;
    visibility?: string;
    publishAt?: string;
    metadata: { title: string; description: string; tags: string[] };
  }[];
  log: { time: string; message: string }[];
};

type ReleaseRow = {
  id: string;
  title: string;
  subtitle: string;
  platforms: { id: AutomationPlatformId; label: string }[];
  timeMain: string;
  timeSub: string;
  isScheduled: boolean;
  statusLabel: string;
  statusTone: 'ready' | 'scheduled' | 'pending' | 'error';
  videoUrl?: string;
  externalUrl?: string;
  jobId?: string;
  clipId?: string;
};

const MANILA_TIMEZONE = 'Asia/Manila';

const PLATFORM_TABS: { id: AutomationPlatformId; label: string }[] = [
  { id: 'youtube', label: 'YouTube' },
  { id: 'tiktok', label: 'TikTok' },
  { id: 'instagram', label: 'Instagram' },
  { id: 'facebook', label: 'Facebook' },
];

function PlatformIcon({ id, size = 13 }: { id: AutomationPlatformId; size?: number }) {
  if (id === 'instagram') return <Camera size={size} aria-hidden="true" />;
  if (id === 'tiktok') return <Music2 size={size} aria-hidden="true" />;
  if (id === 'facebook') return <Share2 size={size} aria-hidden="true" />;
  return <Play size={size} aria-hidden="true" />;
}

function formatReleaseSlot(iso?: string): { date: string; time: string } | null {
  if (!iso) return null;
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return null;
  const d = new Date(ts);
  return {
    date: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: MANILA_TIMEZONE }),
    time: d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: MANILA_TIMEZONE }),
  };
}

function scriptPlatformLabel(platform?: AutomationPlatformId): { id: AutomationPlatformId; label: string } {
  if (platform === 'instagram') return { id: 'instagram', label: 'Instagram Reels' };
  if (platform === 'tiktok') return { id: 'tiktok', label: 'TikTok' };
  if (platform === 'facebook') return { id: 'facebook', label: 'Facebook Reels' };
  return { id: 'youtube', label: 'YouTube Shorts' };
}

function buildSanitizedDestination(
  platform: AutomationPlatformId,
  configs: PlatformDraftConfigs,
): RecipeDestination {
  if (platform === 'instagram') {
    const { accessToken, ...safeIg } = configs.instagram;
    return { platform: 'instagram', ...safeIg, hasAccessToken: Boolean(accessToken.trim()) };
  }
  if (platform === 'tiktok') {
    const { accessToken, ...safeTt } = configs.tiktok;
    return { platform: 'tiktok', ...safeTt, hasAccessToken: Boolean(accessToken.trim()) };
  }
  if (platform === 'facebook') {
    const { pageAccessToken, ...safeFb } = configs.facebook;
    return { platform: 'facebook', ...safeFb, hasAccessToken: Boolean(pageAccessToken.trim()) };
  }
  return { platform: 'youtube' };
}

async function request<T>(url: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Request failed');
  return data;
}

export default function Automation({
  cachedModels,
  onOpenJob,
  onOpenClip,
  onEditPost,
}: {
  templates: EditTemplate[];
  cachedModels: string[];
  onOpenJob: (id: string) => void;
  onOpenClip?: (jobId: string, clipId: string) => void;
  onEditPost?: (postId: string) => void;
}) {
  const initial: Recipe = {
    name: 'Clip automation workflow',
    url: '',
    template: 'context-hit',
    sourceMode: 'auto',
    segmentSeconds: 300,
    maxSegments: 12,
    maxPending: 3,
    minScore: 65,
    maxUploadsPerRun: 6,
    maxDailyUploads: 3,
    posting: 'prepare',
    publishingEnabled: false,
    madeForKids: false,
    intervalMinutes: 180,
    startAt: '',
    autoResume: true,
    outputMode: 'clips',
    contextText: '',
    metadata: {
      titleTemplate: '{title}',
      descriptionTemplate: '{context}\n\n{transcript}\n\nSource: {sourceTitle}\n{sourceUrl}\n\n#Shorts',
      categoryId: '24',
      tags: [],
    },
    options: {
      outputFormat: 'shorts',
      model: cachedModels.includes('small.en') ? 'small.en' : 'small',
      language: 'auto',
      picker: 'heuristic',
      count: 3,
    },
  };

  const [recipe, setRecipe] = useState<Recipe>(initial);
  const [connection, setConnection] = useState<YouTubeConnectionState>({
    configured: false,
    connected: false,
    channelTitle: '',
  });
  const [scripts, setScripts] = useState<Script[]>([]);
  const [postingItems, setPostingItems] = useState<any[]>([]);
  const [previewModal, setPreviewModal] = useState<{ title: string; url: string } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [editId, setEditId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [platform, setPlatform] = useState<AutomationPlatformId>('youtube');
  const [platformConfigs, setPlatformConfigs] = useState<PlatformDraftConfigs>(INITIAL_PLATFORM_CONFIGS);
  const [showAdvanced, setShowAdvanced] = useState(false);

  async function refresh() {
    const [s, c, p] = await Promise.all([
      request<Script[]>('/api/automations'),
      request<YouTubeConnectionState>('/api/youtube/status'),
      request<{ posts?: any[] }>('/api/posting').catch(() => ({ posts: [] })),
    ]);
    setScripts(s);
    setConnection(c);
    setPostingItems(p?.posts || []);
  }

  useEffect(() => {
    refresh().catch((e) => setError((e as Error).message));
    const timer = setInterval(() => refresh().catch(() => {}), 3000);
    return () => clearInterval(timer);
  }, []);

  function update(patch: Partial<Recipe>) {
    setRecipe((old) => ({ ...old, ...patch }));
  }

  function updateConfig<K extends keyof PlatformDraftConfigs>(
    key: K,
    patch: Partial<PlatformDraftConfigs[K]>,
  ) {
    setPlatformConfigs((old) => ({
      ...old,
      [key]: { ...old[key], ...patch },
    }));
  }

  async function configureYouTubePayload(payload: unknown) {
    setBusy('configure');
    setError('');
    try {
      setConnection(await request<YouTubeConnectionState>('/api/youtube/configure', 'POST', payload));
      setMessage('YouTube OAuth client configured. Connect your channel to enable uploads.');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy('');
    }
  }

  async function configureFromFile(file?: File) {
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      await configureYouTubePayload(parsed);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function configureFromKeys() {
    const client_id = platformConfigs.youtube.clientId.trim();
    const client_secret = platformConfigs.youtube.clientSecret.trim();
    await configureYouTubePayload({ installed: { client_id, client_secret } });
  }

  async function connect() {
    const bridge = typeof window !== 'undefined' ? window.shotframeDesktop : undefined;
    const win = bridge?.openExternal ? null : window.open('', 'shotframe-youtube', 'width=620,height=760');
    setBusy('connect');
    setError('');
    try {
      const data = await request<{ url: string }>('/api/youtube/connect', 'POST', {});
      if (bridge?.openExternal) {
        await bridge.openExternal(data.url);
      } else if (win) {
        win.location.href = data.url;
      } else {
        window.location.href = data.url;
      }
    } catch (e) {
      win?.close();
      setError((e as Error).message);
    } finally {
      setBusy('');
    }
  }

  async function save(runAfterSave: boolean) {
    setBusy('save');
    setError('');
    setMessage('');
    try {
      const destination = buildSanitizedDestination(platform, platformConfigs);
      const isYouTube = platform === 'youtube';
      const body: Recipe = {
        ...recipe,
        posting: isYouTube ? recipe.posting : 'prepare',
        publishingEnabled: isYouTube ? recipe.posting !== 'prepare' : false,
        destination,
      };
      const script = await request<Script>(
        editId ? `/api/automations/${editId}` : '/api/automations',
        editId ? 'PUT' : 'POST',
        body,
      );

      const canStartNow =
        runAfterSave &&
        (body.posting === 'prepare' || (isYouTube && connection.connected));

      if (canStartNow) {
        await request(`/api/automations/${script.id}/start`, 'POST', {});
      }

      setEditId(null);
      if (!isYouTube) {
        const label = PLATFORM_TABS.find((t) => t.id === platform)?.label || platform;
        setMessage(
          `Saved ${label} workflow parameters (local clip pipeline started in prepare mode; direct ${label} auto-upload requires an external/server publisher integration).`,
        );
      } else if (body.posting !== 'prepare' && !connection.connected) {
        setMessage('Workflow saved. Connect your YouTube channel above before starting auto-uploads.');
      } else {
        setMessage(runAfterSave ? 'Workflow started. Follow each stage below.' : 'Workflow saved.');
      }
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy('');
    }
  }

  async function action(id: string, act: string, body = {}) {
    setBusy(id);
    setError('');
    try {
      await request(`/api/automations/${id}/${act}`, 'POST', body);
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy('');
    }
  }

  const scriptReleases: ReleaseRow[] = scripts.flatMap((s) =>
    (s.publications || []).map((p) => {
      const slot = formatReleaseSlot(p.publishAt);
      const isFailed = p.state === 'failed' || p.state === 'needs-retry';
      const isDone = p.state === 'published' || p.state === 'locked-private';
      const statusTone: ReleaseRow['statusTone'] = isFailed
        ? 'error'
        : isDone
          ? 'ready'
          : slot
            ? 'scheduled'
            : 'pending';
      const statusLabel = isFailed
        ? 'Needs retry'
        : p.state === 'published'
          ? 'Published'
          : p.state === 'locked-private'
            ? 'Locked private'
            : slot
              ? 'Scheduled'
              : 'Prepared';
      return {
        id: `${s.id}:${p.key || p.jobId}`,
        title: p.metadata?.title || s.recipe.name,
        subtitle: `Automation · ${s.recipe.name}`,
        platforms: [scriptPlatformLabel(s.recipe.destination?.platform)],
        timeMain: slot ? `${slot.date} · ${slot.time}` : 'Queued immediately',
        timeSub: slot ? 'Manila (UTC+8)' : s.recipe.posting === 'prepare' ? 'Prepare only' : 'Auto slot',
        isScheduled: Boolean(slot),
        statusLabel,
        statusTone,
        externalUrl: p.url,
        jobId: p.jobId,
        clipId: p.key,
      };
    }),
  );

  const postingReleases: ReleaseRow[] = (postingItems || [])
    .filter((p) => !p.duplicateOf)
    .map((p) => {
      const slot = formatReleaseSlot(p.settings?.publishAt);
      const isVideo = p.format === 'video';
      const dur = p.media?.duration ? formatTime(p.media.duration) : '';
      const formatLabel = isVideo ? '16:9 Video' : '9:16 Short';
      const parts = [formatLabel, dur, p.sourceTitle].filter(Boolean);

      let statusLabel = 'Draft · Review';
      let statusTone: ReleaseRow['statusTone'] = 'pending';
      if (p.state === 'needs-retry' || p.error) {
        statusLabel = 'Needs retry';
        statusTone = 'error';
      } else if (String(p.state || '').startsWith('uploaded') || p.url) {
        statusLabel = 'Uploaded';
        statusTone = 'ready';
      } else if (p.state === 'scheduled' || slot) {
        statusLabel = 'Scheduled';
        statusTone = 'scheduled';
      }

      const privacyLabel =
        p.settings?.privacy === 'private'
          ? 'Private draft'
          : p.settings?.privacy === 'unlisted'
            ? 'Unlisted draft'
            : p.settings?.privacy === 'public'
              ? 'Public on upload'
              : 'Not scheduled';

      return {
        id: p.id,
        title: p.metadata?.title || p.label || 'Untitled clip',
        subtitle: parts.join(' · '),
        platforms: [
          {
            id: 'youtube',
            label: isVideo ? 'YouTube Video' : 'YouTube Shorts',
          },
        ],
        timeMain: slot ? `${slot.date} · ${slot.time}` : 'Unscheduled',
        timeSub: slot ? 'Manila (UTC+8)' : privacyLabel,
        isScheduled: Boolean(slot),
        statusLabel,
        statusTone,
        videoUrl: `/api/posting/${p.id}/video`,
        externalUrl: p.url,
        jobId: p.source?.jobId,
        clipId: p.source?.clipId,
      };
    });

  const realReleases = [...scriptReleases, ...postingReleases];
  const scheduledCount = realReleases.filter((r) => r.isScheduled).length;
  const draftCount = realReleases.length - scheduledCount;

  return (
    <section className="sf-automation-screen">
      {error && (
        <div role="alert" className="error-banner">
          {error}
          <button type="button" aria-label="Dismiss automation error" onClick={() => setError('')}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}
      {message && (
        <div className="callout-box" role="status">
          <Check size={16} aria-hidden="true" /> {message}
        </div>
      )}

      {/* Top Card: Create an Automation Workflow */}
      <div className="sf-card">
        <h1 className="sf-card-title">Create an Automation Workflow</h1>
        <div className="automation-workflow-form">
          <div className="workflow-field-row">
            <label className="workflow-field-label" htmlFor="automation-source-url">
              Source Video, VOD, or Live Channel (YouTube · Twitch · Kick)
            </label>
            <input
              id="automation-source-url"
              className="workflow-input"
              placeholder="https://youtube.com/@channel/live or https://twitch.tv/channel"
              value={recipe.url}
              onChange={(e) => update({ url: e.target.value })}
            />
          </div>

          <div className="workflow-field-row">
            <span className="workflow-field-label">Platform destination</span>
            <div className="platform-destination-pills" role="tablist" aria-label="Destination platform">
              {PLATFORM_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={platform === tab.id}
                  className={`platform-dest-pill ${platform === tab.id ? 'is-active' : ''}`}
                  onClick={() => setPlatform(tab.id)}
                >
                  <PlatformIcon id={tab.id} size={13} />
                  <span>{tab.label}</span>
                </button>
              ))}
            </div>
          </div>

          <AutomationPlatformPanel
            platform={platform}
            connection={connection}
            posting={recipe.posting}
            madeForKids={recipe.madeForKids}
            titleTemplate={recipe.metadata.titleTemplate ?? '{title}'}
            categoryId={recipe.metadata.categoryId || '24'}
            busy={busy}
            configs={platformConfigs}
            onUpdateRecipeFields={(patch) => {
              setRecipe((old) => ({
                ...old,
                ...(patch.posting !== undefined ? { posting: patch.posting } : {}),
                ...(patch.publishingEnabled !== undefined ? { publishingEnabled: patch.publishingEnabled } : {}),
                ...(patch.madeForKids !== undefined ? { madeForKids: patch.madeForKids } : {}),
                metadata: {
                  ...old.metadata,
                  ...(patch.titleTemplate !== undefined ? { titleTemplate: patch.titleTemplate } : {}),
                  ...(patch.categoryId !== undefined ? { categoryId: patch.categoryId } : {}),
                },
              }));
            }}
            onChangeConfig={updateConfig}
            onConfigureYouTubeJson={configureFromFile}
            onConfigureYouTubeKeys={configureFromKeys}
            onConnectYouTube={connect}
          />

          <div className="workflow-steppers-row">
            <div className="steppers-group">
              <div className="stepper-item">
                <span>Uploads per day:</span>
                <div className="stepper-box">
                  <button
                    type="button"
                    aria-label="Decrease uploads per day"
                    className="stepper-btn"
                    onClick={() => update({ maxDailyUploads: Math.max(1, recipe.maxDailyUploads - 1) })}
                  >
                    -
                  </button>
                  <span className="stepper-val">{recipe.maxDailyUploads}</span>
                  <button
                    type="button"
                    aria-label="Increase uploads per day"
                    className="stepper-btn"
                    onClick={() => update({ maxDailyUploads: Math.min(50, recipe.maxDailyUploads + 1) })}
                  >
                    +
                  </button>
                </div>
              </div>
              <div className="stepper-item">
                <span>Min virality score:</span>
                <div className="stepper-box">
                  <button
                    type="button"
                    aria-label="Decrease min virality score"
                    className="stepper-btn"
                    onClick={() => update({ minScore: Math.max(10, recipe.minScore - 5) })}
                  >
                    -
                  </button>
                  <span className="stepper-val">{recipe.minScore}</span>
                  <button
                    type="button"
                    aria-label="Increase min virality score"
                    className="stepper-btn"
                    onClick={() => update({ minScore: Math.min(99, recipe.minScore + 5) })}
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
            <button
              type="button"
              className="workflow-save-btn"
              disabled={Boolean(busy)}
              onClick={() => save(true)}
            >
              {busy === 'save' ? (
                <Loader2 size={16} className="spin" />
              ) : platform === 'youtube' ? (
                'Save & Schedule'
              ) : (
                `Save ${PLATFORM_TABS.find((t) => t.id === platform)?.label} Workflow`
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Card: Scheduled Releases & Queue */}
      <div className="sf-card">
        <div className="releases-queue-header">
          <div className="releases-queue-title-group">
            <h2 className="sf-card-title">Scheduled Releases &amp; Queue</h2>
            <span className="releases-count-badge">{realReleases.length} items</span>
          </div>
          {realReleases.length > 0 && (
            <div className="releases-summary-pills">
              <span className="release-summary-pill is-scheduled">{scheduledCount} Scheduled</span>
              <span className="release-summary-pill">{draftCount} Drafts / Prep</span>
            </div>
          )}
        </div>

        <div className="releases-queue-list">
          {realReleases.length === 0 ? (
            <div className="releases-empty-state">
              <p className="releases-empty-title">No scheduled releases in queue</p>
              <p className="releases-empty-sub">Automated clips scheduled to post will appear here.</p>
            </div>
          ) : (
            <>
              <div className="release-list-head" aria-hidden="true">
                <span>Clip &amp; Source</span>
                <span>Destination</span>
                <span>Release Slot (Manila)</span>
                <span>Status</span>
                <span className="release-head-action">Action</span>
              </div>
              {realReleases.map((rel) => {
                const openRelease = () => {
                  if (rel.id && !rel.id.includes(':') && onEditPost) onEditPost(rel.id);
                  else if (rel.jobId && rel.clipId && onOpenClip) onOpenClip(rel.jobId, rel.clipId);
                  else if (rel.jobId) onOpenJob(rel.jobId);
                };
                return (
                  <article key={rel.id} className="release-row-item">
                    <div className="release-meta-cell">
                      <button
                        type="button"
                        className="release-thumb"
                        title="Play clip preview"
                        aria-label={`Play preview for ${rel.title}`}
                        onClick={() => {
                          const url =
                            rel.videoUrl ||
                            (rel.jobId && rel.clipId
                              ? `/api/jobs/${rel.jobId}/clips/${rel.clipId}/stream.mp4`
                              : null);
                          if (url) setPreviewModal({ title: rel.title, url });
                        }}
                      >
                        <Play size={14} aria-hidden="true" />
                      </button>
                      <div className="release-meta-text">
                        <strong className="release-title" title={rel.title}>
                          {rel.title}
                        </strong>
                        {rel.subtitle && (
                          <span className="release-subtitle" title={rel.subtitle}>
                            {rel.subtitle}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="release-platforms-cell">
                      {rel.platforms.map((p, i) => (
                        <span key={i} className={`platform-tag is-${p.id}`}>
                          <PlatformIcon id={p.id} size={12} />
                          <span>{p.label}</span>
                        </span>
                      ))}
                    </div>

                    <div className="release-time-cell">
                      <span className="release-time-main">{rel.timeMain}</span>
                      <span className="release-time-sub">{rel.timeSub}</span>
                    </div>

                    <div className="release-status-cell">
                      <span className={`status-pill is-${rel.statusTone}`}>
                        <span className="status-dot" aria-hidden="true" />
                        <span>{rel.statusLabel}</span>
                      </span>
                    </div>

                    <div className="release-actions-cell">
                      {rel.externalUrl ? (
                        <a
                          href={rel.externalUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-secondary btn-sm release-action-btn"
                        >
                          <ExternalLink size={13} aria-hidden="true" />
                          <span>View</span>
                        </a>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm release-action-btn"
                          onClick={openRelease}
                        >
                          Open
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </>
          )}
        </div>
      </div>

      {/* Advanced Script Engine & Saved Workflows */}
      <div className="sf-card">
        <button
          type="button"
          className="automation-advanced-toggle"
          aria-expanded={showAdvanced}
          onClick={() => setShowAdvanced(!showAdvanced)}
        >
          <span>Saved Automation Scripts &amp; Run Logs ({scripts.length})</span>
          {showAdvanced ? <ChevronUp size={18} aria-hidden="true" /> : <ChevronDown size={18} aria-hidden="true" />}
        </button>

        {showAdvanced && (
          <div className="automation-advanced-body">
            <section className="automation-runs">
              {!scripts.length && (
                <p className="automation-empty-runs">No saved automation workflows yet.</p>
              )}
              {scripts.map((s) => (
                <article className="automation-run" key={s.id}>
                  <div className="run-heading">
                    <div>
                      <span className={`run-status ${s.enabled ? 'running' : ''}`}>{s.status}</span>
                      <h4>{s.recipe.name}</h4>
                      <p>{s.message}</p>
                    </div>
                    <div className="run-actions">
                      {s.enabled ? (
                        <button
                          type="button"
                          className="secondary"
                          disabled={busy === s.id}
                          onClick={() => action(s.id, 'stop')}
                        >
                          <Square size={14} /> Stop
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="primary"
                          disabled={busy === s.id}
                          onClick={() => action(s.id, 'start')}
                        >
                          <Play size={14} /> Run
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </section>
          </div>
        )}
      </div>

      {/* Video Preview Modal */}
      {previewModal && (
        <div
          className="preview-video-modal-backdrop"
          onClick={() => setPreviewModal(null)}
        >
          <div
            className="preview-video-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="preview-video-modal-head">
              <h3>{previewModal.title}</h3>
              <button
                type="button"
                className="icon-button"
                aria-label="Close preview"
                onClick={() => setPreviewModal(null)}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>
            <div className="preview-video-modal-body">
              <video src={previewModal.url} controls autoPlay playsInline />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
