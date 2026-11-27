import React, { useEffect, useState } from 'react';
import {
  AppWindow,
  Captions,
  Check,
  Cpu,
  DownloadCloud,
  FolderOpen,
  Hammer,
  Monitor,
  RefreshCw,
  SlidersHorizontal,
  Video,
  X,
} from 'lucide-react';
import type { Health, Settings, UpdaterStatus } from './types';
import { useModalDialog } from './utils/dialog';
import { SelectValueButton } from './components/SelectValueButton';
import { SwitchInput } from './components/SwitchInput';

export type SettingsTab = 'transcribe' | 'video' | 'captions' | 'general' | 'updates';

export interface BeforeInstallPromptEventLike extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface SettingsModalProps {
  settings: Settings;
  health: Health | null;
  theme: 'light' | 'dark';
  initialTab?: SettingsTab;
  updaterStatus?: UpdaterStatus | null;
  deferredInstallPrompt?: BeforeInstallPromptEventLike | null;
  onClearInstallPrompt?: () => void;
  onUpdaterChange?: (status: UpdaterStatus) => void;
  onThemeChange: (theme: 'light' | 'dark') => void;
  onSave: (settings: Settings, extra?: { defaultSaveDir?: string }) => void;
  onClose: () => void;
}

export default function SettingsModal({
  settings,
  health,
  theme,
  initialTab = 'transcribe',
  updaterStatus = null,
  deferredInstallPrompt = null,
  onClearInstallPrompt,
  onUpdaterChange,
  onThemeChange,
  onSave,
  onClose,
}: SettingsModalProps) {
  const dialogRef = useModalDialog(true, onClose);
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [localSettings, setLocalSettings] = useState<Settings>({ ...settings });
  const [localTheme, setLocalTheme] = useState<'light' | 'dark'>(theme);
  const [saveDir, setSaveDir] = useState<string>(health?.defaultSaveDir || '');
  const [downloadsDir, setDownloadsDir] = useState<string>(health?.systemDownloadsDir || '');
  const [savingFolder, setSavingFolder] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [localUpdater, setLocalUpdater] = useState<UpdaterStatus | null>(updaterStatus);
  const [updateMsg, setUpdateMsg] = useState('');
  const [updateErr, setUpdateErr] = useState('');
  const [shortcutBusy, setShortcutBusy] = useState(false);
  const [shortcutMsg, setShortcutMsg] = useState('');
  const [installBusy, setInstallBusy] = useState(false);
  const [installStatus, setInstallStatus] = useState('');
  const [remoteInput, setRemoteInput] = useState(updaterStatus?.settings?.updateRemote || 'origin');
  const [branchInput, setBranchInput] = useState(updaterStatus?.settings?.updateBranch || '');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (updaterStatus) {
      setLocalUpdater(updaterStatus);
    }
  }, [updaterStatus]);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/updater/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((st: UpdaterStatus | null) => {
        if (cancelled || !st) return;
        setLocalUpdater(st);
        setRemoteInput(st.settings?.updateRemote || 'origin');
        setBranchInput(st.settings?.updateBranch || '');
        onUpdaterChange?.(st);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/settings')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { defaultSaveDir?: string; systemDownloadsDir?: string } | null) => {
        if (cancelled || !d) return;
        if (d.systemDownloadsDir) setDownloadsDir(d.systemDownloadsDir);
        if (d.defaultSaveDir) setSaveDir((prev) => prev || d.defaultSaveDir || '');
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const patch = (key: string, value: unknown) => {
    setLocalSettings((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async () => {
    setSaveError('');
    setSavingFolder(true);
    let savedDefaultDir = saveDir.trim() || downloadsDir;
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ defaultSaveDir: saveDir }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSaveError(data?.error || 'Could not update default save folder');
        setTab('general');
        setSavingFolder(false);
        return;
      }
      if (data?.defaultSaveDir) savedDefaultDir = data.defaultSaveDir;
    } catch {
      setSaveError('Unable to reach server while saving folder preferences');
      setTab('general');
      setSavingFolder(false);
      return;
    }
    setSavingFolder(false);
    onSave(localSettings, { defaultSaveDir: savedDefaultDir });
    onThemeChange(localTheme);
    onClose();
  };

  const handleReset = () => {
    setLocalTheme('dark');
    setSaveError('');
    if (downloadsDir) setSaveDir(downloadsDir);
    setLocalSettings({
      ...localSettings,
      model: 'small.en',
      language: 'auto',
      picker: 'heuristic',
      threshold: 0.6,
      framing: 'center',
      style: 'clean',
      font: 'anton',
      accentColor: '#ffe36c',
      captionPosition: 'lower',
      motionIntensity: 'punchy',
      punchIn: false,
      progressBar: false,
      watermark: '',
    });
  };

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      className="sf-dialog"
      aria-labelledby="settings-modal-title"
    >
      <div className="sf-modal-head">
        <div>
          <h2 id="settings-modal-title">
            <SlidersHorizontal size={18} aria-hidden="true" />
            <span>Workspace &amp; Export Settings</span>
          </h2>
          <p className="sf-modal-sub">
            Defaults applied to newly created ShotFrame clip projects and interface theme.
          </p>
        </div>
        <button type="button" className="icon-button" aria-label="Close settings" onClick={onClose}>
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      <div className="sf-modal-body">
        <div className="editor-tabs" role="tablist" aria-label="Settings sections">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'transcribe'}
            onClick={() => setTab('transcribe')}
          >
            <Cpu size={14} aria-hidden="true" />
            <span>Transcribe &amp; AI</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'video'}
            onClick={() => setTab('video')}
          >
            <Video size={14} aria-hidden="true" />
            <span>Video &amp; Layout</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'captions'}
            onClick={() => setTab('captions')}
          >
            <Captions size={14} aria-hidden="true" />
            <span>Captions</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'general'}
            onClick={() => setTab('general')}
          >
            <Monitor size={14} aria-hidden="true" />
            <span>General</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'updates'}
            onClick={() => setTab('updates')}
          >
            <DownloadCloud size={14} aria-hidden="true" />
            <span>Updates &amp; App</span>
            {localUpdater?.updateAvailable && <span className="sf-tab-badge" aria-label="Update available" />}
          </button>
        </div>

        {tab === 'transcribe' && (
          <div className="sf-settings-grid">
            <label>
              <span className="field-label">Whisper speech model</span>
              <select
                value={String(localSettings.model || 'small.en')}
                onChange={(e) => patch('model', e.target.value)}
              >
                <SelectValueButton />
                <option value="tiny.en">tiny.en (Fastest English)</option>
                <option value="base.en">base.en (Balanced)</option>
                <option value="small.en">small.en (Recommended accuracy)</option>
                <option value="medium.en">medium.en (Highest local detail)</option>
                <option value="large-v3-turbo">large-v3-turbo (Multilingual)</option>
              </select>
            </label>

            <label>
              <span className="field-label">Spoken language</span>
              <select
                value={String(localSettings.language || 'auto')}
                onChange={(e) => patch('language', e.target.value)}
              >
                <SelectValueButton />
                <option value="auto">Auto-detect</option>
                <option value="en">English</option>
                <option value="es">Spanish</option>
                <option value="fr">French</option>
                <option value="de">German</option>
                <option value="ja">Japanese</option>
                <option value="tl">Filipino / Tagalog</option>
              </select>
            </label>

            <label>
              <span className="field-label">Moment detection engine</span>
              <select
                value={String(localSettings.picker || 'heuristic')}
                onChange={(e) => patch('picker', e.target.value)}
              >
                <SelectValueButton />
                <option value="heuristic">Local Heuristic (Free, zero API cost)</option>
                <option value="openai" disabled={!health?.providers?.openai}>
                  OpenAI GPT ({health?.providers?.openai ? 'Key Ready' : 'Needs OPENAI_API_KEY'})
                </option>
                <option value="anthropic" disabled={!health?.providers?.anthropic}>
                  Anthropic Claude ({health?.providers?.anthropic ? 'Key Ready' : 'Needs ANTHROPIC_API_KEY'})
                </option>
              </select>
            </label>

            <label>
              <span className="field-label">Compute device</span>
              <select
                value={String(localSettings.device || 'auto')}
                onChange={(e) => patch('device', e.target.value)}
              >
                <SelectValueButton />
                <option value="auto">Auto (GPU when available)</option>
                <option value="cpu">CPU only</option>
                <option value="cuda">CUDA GPU</option>
              </select>
            </label>

            <label>
              <span className="field-label">Default clips per stream</span>
              <select
                value={String(localSettings.count ?? 'auto')}
                onChange={(e) => patch('count', e.target.value === 'auto' ? 'auto' : Number(e.target.value))}
              >
                <SelectValueButton />
                <option value="auto">Auto (3–8 best peaks)</option>
                <option value="3">3 clips</option>
                <option value="5">5 clips</option>
                <option value="8">8 clips</option>
                <option value="12">12 clips</option>
              </select>
            </label>

            <label>
              <span className="field-label">
                Highlight threshold ({Math.round(Number(localSettings.threshold ?? 0.6) * 100)}%)
              </span>
              <input
                type="range"
                min={0.3}
                max={0.95}
                step={0.05}
                value={Number(localSettings.threshold ?? 0.6)}
                onChange={(e) => patch('threshold', Number(e.target.value))}
              />
            </label>
          </div>
        )}

        {tab === 'video' && (
          <div className="sf-settings-grid">
            <label>
              <span className="field-label">Default output format</span>
              <select
                value={String(localSettings.outputFormat || 'shorts')}
                onChange={(e) => patch('outputFormat', e.target.value)}
              >
                <SelectValueButton />
                <option value="shorts">9:16 Vertical (Shorts / Reels / TikTok)</option>
                <option value="video">16:9 Landscape (YouTube Video)</option>
              </select>
            </label>

            <label>
              <span className="field-label">Default framing layout</span>
              <select
                value={String(localSettings.framing || 'center')}
                onChange={(e) => patch('framing', e.target.value)}
              >
                <SelectValueButton />
                <option value="center">Center Crop</option>
                <option value="face">Auto Face Track</option>
                <option value="fit">Fit Frame (Blurred Matte)</option>
                <option value="editorial">Editorial Card Stack</option>
                <option value="letterbox">Letterbox</option>
              </select>
            </label>

            <label>
              <span className="field-label">Motion intensity</span>
              <select
                value={String(localSettings.motionIntensity || 'punchy')}
                onChange={(e) => patch('motionIntensity', e.target.value)}
              >
                <SelectValueButton />
                <option value="subtle">Subtle</option>
                <option value="balanced">Balanced</option>
                <option value="punchy">Punchy (Dynamic zoom &amp; shakes)</option>
              </select>
            </label>

            <label>
              <span className="field-label">Long-stream scan depth</span>
              <select
                value={String(localSettings.scan || 'auto')}
                onChange={(e) => patch('scan', e.target.value)}
              >
                <SelectValueButton />
                <option value="auto">Auto</option>
                <option value="fast">Fast sample</option>
                <option value="full">Full dense transcript</option>
              </select>
            </label>

            <label className="check-option">
              <SwitchInput
                checked={Boolean(localSettings.punchIn)}
                onChange={(e) => patch('punchIn', e.target.checked)}
              />
              <span>Automatic reaction zoom punch-ins</span>
            </label>

            <label className="check-option">
              <SwitchInput
                checked={Boolean(localSettings.progressBar)}
                onChange={(e) => patch('progressBar', e.target.checked)}
              />
              <span>Burn thin playback progress bar</span>
            </label>
          </div>
        )}

        {tab === 'captions' && (
          <div className="sf-settings-grid">
            <label>
              <span className="field-label">Caption preset style</span>
              <select
                value={String(localSettings.style || 'clean')}
                onChange={(e) => patch('style', e.target.value)}
              >
                <SelectValueButton />
                {(health?.styles?.length ? health.styles : ['clean', 'bold', 'minimal', 'karaoke']).map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span className="field-label">Caption font family</span>
              <select
                value={String(localSettings.font || 'anton')}
                onChange={(e) => patch('font', e.target.value)}
              >
                <SelectValueButton />
                {(health?.fonts?.length
                  ? health.fonts
                  : [
                      { id: 'anton', name: 'Anton' },
                      { id: 'barlow', name: 'Barlow Condensed' },
                      { id: 'work', name: 'Work Sans' },
                    ]
                ).map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span className="field-label">Vertical caption placement</span>
              <select
                value={String(localSettings.captionPosition || 'lower')}
                onChange={(e) => patch('captionPosition', e.target.value)}
              >
                <SelectValueButton />
                <option value="lower">Lower third</option>
                <option value="middle">Middle</option>
                <option value="center">Center stage</option>
                <option value="upper">Upper banner</option>
                <option value="seam">Split-cam seam</option>
              </select>
            </label>

            <label>
              <span className="field-label">Word reveal style</span>
              <select
                value={String(localSettings.captionReveal || 'progressive')}
                onChange={(e) => patch('captionReveal', e.target.value)}
              >
                <SelectValueButton />
                <option value="progressive">Progressive word highlight</option>
                <option value="phrase">Full phrase block</option>
              </select>
            </label>

            <label>
              <span className="field-label">Highlight accent hex</span>
              <input
                type="color"
                value={String(localSettings.accentColor || '#ffe36c')}
                onChange={(e) => patch('accentColor', e.target.value)}
              />
            </label>
          </div>
        )}

        {tab === 'general' && (
          <div className="sf-grid-single">
            <div>
              <span className="field-label">Interface appearance</span>
              <div className="sf-theme-grid">
                <button
                  type="button"
                  className={`sf-theme-card ${localTheme === 'dark' ? 'is-selected' : ''}`}
                  onClick={() => setLocalTheme('dark')}
                >
                  <div className="sf-theme-swatch is-dark" aria-hidden="true" />
                  <div>
                    <strong>Obsidian</strong>
                    <small>Warm charcoal studio</small>
                  </div>
                </button>
                <button
                  type="button"
                  className={`sf-theme-card ${localTheme === 'light' ? 'is-selected' : ''}`}
                  onClick={() => setLocalTheme('light')}
                >
                  <div className="sf-theme-swatch is-light" aria-hidden="true" />
                  <div>
                    <strong>Warm Ivory</strong>
                    <small>Refined daylight canvas</small>
                  </div>
                </button>
              </div>
            </div>

            <label>
              <span className="field-label">Default save folder</span>
              <div className="sf-folder-row">
                <input
                  type="text"
                  aria-label="Default save folder"
                  className="sf-folder-input"
                  placeholder={downloadsDir || '~/Downloads'}
                  value={saveDir}
                  onChange={(e) => {
                    setSaveError('');
                    setSaveDir(e.target.value);
                  }}
                />
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={!downloadsDir || saveDir === downloadsDir}
                  onClick={() => {
                    setSaveError('');
                    if (downloadsDir) setSaveDir(downloadsDir);
                  }}
                >
                  <FolderOpen size={14} aria-hidden="true" />
                  <span>Use Downloads</span>
                </button>
              </div>
              <small className="sf-folder-hint">
                Edited clips and Studio projects are saved here automatically. Default:{' '}
                <code>{downloadsDir || 'Downloads'}</code>
              </small>
            </label>

            {saveError && (
              <div className="sf-modal-error" role="alert">
                {saveError}
              </div>
            )}

            <label>
              <span className="field-label">Optional channel watermark handle</span>
              <input
                type="text"
                maxLength={40}
                placeholder="@yourchannel"
                value={String(localSettings.watermark || '')}
                onChange={(e) => patch('watermark', e.target.value)}
              />
            </label>
          </div>
        )}

        {tab === 'updates' && (() => {
          const st = localUpdater;
          const upBusy = st?.state === 'checking' || st?.state === 'updating' || st?.state === 'restarting';
          const supportsWebInstall = typeof (navigator as { install?: () => Promise<void> }).install === 'function';
          const canWebInstall = supportsWebInstall || Boolean(deferredInstallPrompt);

          const saveUpdaterPatch = async (patchObj: Record<string, unknown>) => {
            setUpdateErr('');
            try {
              const r = await fetch('/api/updater/settings', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(patchObj),
              });
              const d = await r.json();
              if (!r.ok) throw new Error(d?.error || 'Could not save updater settings');
              setLocalUpdater((prev) => (prev ? { ...prev, settings: d } : prev));
            } catch (err) {
              setUpdateErr((err as Error).message);
            }
          };

          const checkNow = async () => {
            setUpdateErr('');
            setUpdateMsg('');
            try {
              const r = await fetch('/api/updater/check', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ remote: remoteInput.trim() || 'origin', branch: branchInput.trim() }),
              });
              const d = await r.json();
              if (!r.ok) throw new Error(d?.error || 'Update check failed');
              setLocalUpdater(d);
              onUpdaterChange?.(d);
              setUpdateMsg(d.phase || 'Checked for updates');
            } catch (err) {
              setUpdateErr((err as Error).message);
            }
          };

          const applyUpdate = async (mode: 'pull' | 'rebuild', force = false) => {
            setUpdateErr('');
            setUpdateMsg('');
            try {
              const r = await fetch('/api/updater/apply', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  mode,
                  force,
                  remote: remoteInput.trim() || 'origin',
                  branch: branchInput.trim(),
                }),
              });
              const d = await r.json();
              if (!r.ok) throw new Error(d?.error || 'Update failed');
              setLocalUpdater(d);
              onUpdaterChange?.(d);
              setUpdateMsg(d.phase || 'Update applied');
              if (d.reloaded) {
                setTimeout(() => window.location.reload(), 550);
              }
            } catch (err) {
              setUpdateErr((err as Error).message);
            }
          };

          const desktopBridge = typeof window !== 'undefined' ? window.shotframeDesktop : undefined;
          const isElectron = Boolean(desktopBridge?.isElectron || health?.electronApp);

          const installShortcut = async () => {
            setShortcutBusy(true);
            setShortcutMsg('');
            setUpdateErr('');
            try {
              const r = await fetch('/api/app/shortcut', { method: 'POST' });
              const d = await r.json();
              if (!r.ok) throw new Error(d?.error || 'Failed to install Desktop shortcut');
              const modeNote = d.launcherKind === 'packaged' ? ' -> ShotFrame.exe' : '';
              setShortcutMsg(
                d.shortcuts?.length
                  ? `Installed ${d.shortcuts.length} Windows shortcut(s) (Desktop & Start Menu${modeNote}).`
                  : 'Generated ShotFrame desktop launcher scripts.',
              );
            } catch (err) {
              setUpdateErr((err as Error).message);
            } finally {
              setShortcutBusy(false);
            }
          };

          const switchWorkspace = async () => {
            if (!desktopBridge?.selectWorkspace) return;
            setShortcutBusy(true);
            setShortcutMsg('');
            setUpdateErr('');
            try {
              const res = await desktopBridge.selectWorkspace();
              if (res.canceled) return;
              if (!res.ok) {
                if (res.error) setUpdateErr(res.error);
                return;
              }
              setShortcutMsg(`Linked Git workspace: ${res.workspaceRoot}`);
            } catch (err) {
              setUpdateErr((err as Error).message);
            } finally {
              setShortcutBusy(false);
            }
          };

          const triggerWebInstall = async () => {
            if (installBusy) return;
            setInstallBusy(true);
            setInstallStatus('');
            try {
              const nav = navigator as { install?: () => Promise<void> };
              if (typeof nav.install === 'function') {
                await nav.install();
                setInstallStatus('ShotFrame installed as an app.');
              } else if (deferredInstallPrompt) {
                const ev = deferredInstallPrompt;
                onClearInstallPrompt?.();
                await ev.prompt();
                const { outcome } = await ev.userChoice;
                setInstallStatus(outcome === 'accepted' ? 'ShotFrame installed as an app.' : 'Installation canceled.');
              }
            } catch (err) {
              setInstallStatus((err as Error).name === 'AbortError' ? 'Installation canceled.' : 'Installation failed.');
            } finally {
              setInstallBusy(false);
            }
          };

          return (
            <div className="sf-grid-single">
              <div className="sf-update-card">
                <div className="sf-update-head">
                  <div>
                    <strong className="sf-update-title">
                      ShotFrame v{st?.repo?.version || health?.version || '0.3.0'}
                    </strong>
                    <div className="sf-update-meta">
                      <span>Branch: <code>{st?.repo?.branch || 'local'}</code></span>
                      {st?.repo?.shortCommit && <span>Commit: <code>{st.repo.shortCommit}</code></span>}
                      <span>
                        Mode:{' '}
                        {isElectron
                          ? health?.workspaceMode === 'bundled'
                            ? 'Native Desktop App (Standalone)'
                            : 'Native Desktop App (.exe)'
                          : st?.desktopApp
                            ? 'Desktop App (Supervised)'
                            : st?.supervised
                              ? 'Supervised Host'
                              : 'Local Server'}
                      </span>
                      {(st?.repo?.dirtyCount || 0) > 0 && (
                        <span className="sf-update-pill is-warn">{st?.repo?.dirtyCount} local edit{st?.repo?.dirtyCount === 1 ? '' : 's'}</span>
                      )}
                    </div>
                    {health?.workspaceRoot && (
                      <div className="sf-update-meta">
                        <span>Workspace: <code>{health.workspaceRoot}</code></span>
                      </div>
                    )}
                  </div>
                  <span className={`sf-update-pill ${st?.updateAvailable ? 'is-ok' : st?.state === 'error' ? 'is-warn' : ''}`}>
                    {st?.state === 'updating'
                      ? 'Updating…'
                      : st?.state === 'restarting'
                        ? 'Restarting…'
                        : st?.updateAvailable
                          ? `${st.repo.behind} Update${st.repo.behind === 1 ? '' : 's'} Ready`
                          : st?.state === 'checking'
                            ? 'Checking…'
                            : 'Up to Date'}
                  </span>
                </div>

                {st?.phase && <p className="sf-update-phase">{st.phase}</p>}
                {st?.busyReason && (
                  <p className="sf-folder-hint">
                    Busy guard active: <strong>{st.busyReason}</strong>. Updates wait until idle unless forced.
                  </p>
                )}

                <div className="sf-update-actions">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={upBusy}
                    onClick={() => void checkNow()}
                  >
                    <RefreshCw size={14} className={st?.state === 'checking' ? 'spin' : ''} aria-hidden="true" />
                    <span>{st?.state === 'checking' ? 'Checking…' : 'Check for Updates'}</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={upBusy}
                    onClick={() => void applyUpdate('pull')}
                  >
                    <DownloadCloud size={14} className={st?.state === 'updating' ? 'spin' : ''} aria-hidden="true" />
                    <span>{st?.state === 'updating' ? 'Updating…' : 'Update Now'}</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={upBusy}
                    onClick={() => void applyUpdate('rebuild')}
                    title="Rebuild web bundle from current files and reload UI live"
                  >
                    <Hammer size={14} aria-hidden="true" />
                    <span>Rebuild &amp; Reload UI</span>
                  </button>
                </div>

                {(updateMsg || updateErr) && (
                  <p className={updateErr ? 'sf-modal-error' : 'sf-folder-hint'} role="status">
                    {updateErr || updateMsg}
                  </p>
                )}

                {Boolean(st?.repo?.pendingCommits?.length) && (
                  <ul className="sf-update-commits">
                    {st!.repo.pendingCommits.map((c) => (
                      <li key={c.hash}>
                        <code>{c.hash}</code>
                        <span>{c.subject}</span>
                        <small>{c.relativeDate}</small>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="sf-settings-grid">
                <label className="check-option sf-span2">
                  <SwitchInput
                    checked={Boolean(st?.settings?.autoUpdate)}
                    onChange={(e) => void saveUpdaterPatch({ autoUpdate: e.target.checked })}
                  />
                  <span>Automatic updates on the fly (checks remote &amp; applies when idle)</span>
                </label>

                <label>
                  <span className="field-label">Auto-check interval</span>
                  <select
                    value={String(st?.settings?.autoCheckIntervalMinutes ?? 30)}
                    onChange={(e) => void saveUpdaterPatch({ autoCheckIntervalMinutes: Number(e.target.value) })}
                  >
                    <SelectValueButton />
                    <option value="15">Every 15 minutes</option>
                    <option value="30">Every 30 minutes</option>
                    <option value="60">Every 1 hour</option>
                    <option value="360">Every 6 hours</option>
                  </select>
                </label>

                <label>
                  <span className="field-label">Git remote</span>
                  <input
                    type="text"
                    value={remoteInput}
                    placeholder="origin"
                    onChange={(e) => setRemoteInput(e.target.value)}
                    onBlur={() => void saveUpdaterPatch({ updateRemote: remoteInput })}
                  />
                </label>

                <label className="sf-span2">
                  <span className="field-label">Target branch override (optional)</span>
                  <input
                    type="text"
                    value={branchInput}
                    placeholder="Leave blank for current tracking branch"
                    onChange={(e) => setBranchInput(e.target.value)}
                    onBlur={() => void saveUpdaterPatch({ updateBranch: branchInput })}
                  />
                </label>
              </div>

              <div className="sf-update-card">
                <div className="sf-update-head">
                  <div>
                    <strong className="sf-update-title">Desktop &amp; App Launcher</strong>
                    <p className="sf-folder-hint">
                      Run ShotFrame in its own standalone desktop window with zero terminal popup (<code>npm run app</code>).
                    </p>
                  </div>
                </div>
                <div className="sf-update-actions">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={shortcutBusy}
                    onClick={() => void installShortcut()}
                  >
                    <AppWindow size={14} aria-hidden="true" />
                    <span>{shortcutBusy ? 'Installing…' : 'Create Desktop & Start Menu Shortcut'}</span>
                  </button>
                  {isElectron && desktopBridge?.selectWorkspace && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={shortcutBusy}
                      onClick={() => void switchWorkspace()}
                    >
                      <FolderOpen size={14} aria-hidden="true" />
                      <span>Link Git Workspace…</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    hidden={!canWebInstall}
                    aria-disabled={installBusy ? 'true' : undefined}
                    onClick={() => void triggerWebInstall()}
                  >
                    <DownloadCloud size={14} aria-hidden="true" />
                    <span>Install Web App</span>
                  </button>
                </div>
                {shortcutMsg && <p className="sf-folder-hint" role="status">{shortcutMsg}</p>}
                {installStatus && <p className="sf-folder-hint" role="status">{installStatus}</p>}
              </div>

              {Boolean(st?.logs?.length) && (
                <details className="sf-update-logs-details">
                  <summary>Updater activity log ({st!.logs.length})</summary>
                  <div className="sf-update-log">
                    {[...st!.logs].reverse().map((l, idx) => (
                      <div key={idx}>
                        <code>{new Date(l.time).toLocaleTimeString()}</code>
                        <span>{l.message}</span>
                      </div>
                    ))}
                  </div>
                </details>
              )}
            </div>
          );
        })()}
      </div>

      <div className="sf-modal-footer">
        <button type="button" className="btn btn-ghost" onClick={handleReset}>
          Reset Defaults
        </button>
        <button type="button" className="btn btn-secondary" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="btn btn-primary" disabled={savingFolder} onClick={() => void handleSave()}>
          <Check size={15} aria-hidden="true" />
          <span>{savingFolder ? 'Saving…' : 'Save Settings'}</span>
        </button>
      </div>
    </dialog>
  );
}
