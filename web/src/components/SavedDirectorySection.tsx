import { useCallback, useEffect, useState } from 'react';
import { CalendarPlus, Download, FolderOpen, RefreshCw, Trash2 } from 'lucide-react';

export interface SavedStudioFile {
  name: string;
  ext: string;
  kind: string;
  bytes: number;
  updatedAt: string;
  url: string;
}

interface SavedDirectorySectionProps {
  saveDir: string;
  downloadsDir: string;
  saveError: string;
  activeJobId?: string;
  activeJobTitle?: string;
  onChangeSaveDir: (value: string) => void;
  onUseDownloads: () => void;
  onOpenPosting?: () => void;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatSavedTime(value: string): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function SavedDirectorySection({
  saveDir,
  downloadsDir,
  saveError,
  activeJobId,
  activeJobTitle,
  onChangeSaveDir,
  onUseDownloads,
  onOpenPosting,
}: SavedDirectorySectionProps) {
  const [files, setFiles] = useState<SavedStudioFile[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyFile, setBusyFile] = useState('');
  const [dirError, setDirError] = useState('');
  const [dirNotice, setDirNotice] = useState('');

  const desktopBridge = typeof window !== 'undefined' ? window.shotframeDesktop : undefined;
  const resolvedFolder = (saveDir || downloadsDir || '').trim();

  const loadFiles = useCallback(async () => {
    if (!activeJobId) {
      setFiles([]);
      setDirError('');
      return;
    }
    setLoading(true);
    setDirError('');
    try {
      const res = await fetch(`/api/jobs/${encodeURIComponent(activeJobId)}/studio/files`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(String(data?.error || 'Could not load saved Studio files'));
      }
      setFiles(Array.isArray(data?.files) ? data.files : []);
    } catch (err) {
      setDirError(err instanceof Error ? err.message : 'Could not load saved Studio files');
    } finally {
      setLoading(false);
    }
  }, [activeJobId]);

  useEffect(() => {
    void loadFiles();
  }, [loadFiles]);

  const handleOpenFolder = async () => {
    if (!desktopBridge?.revealPath || !resolvedFolder) return;
    setDirError('');
    setDirNotice('');
    try {
      const opened = await desktopBridge.revealPath(resolvedFolder);
      if (!opened) {
        setDirError(`Could not open folder "${resolvedFolder}". Save settings or verify the path exists.`);
      }
    } catch (err) {
      setDirError(err instanceof Error ? err.message : 'Could not open folder');
    }
  };

  const handleQueueToPosting = async (name: string) => {
    if (!activeJobId || busyFile) return;
    setBusyFile(name);
    setDirError('');
    setDirNotice('');
    try {
      const res = await fetch(
        `/api/jobs/${encodeURIComponent(activeJobId)}/studio/files/${encodeURIComponent(name)}/posting`,
        { method: 'POST' },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(String(data?.error || 'Could not queue file to Posting'));
      }
      setDirNotice(`Added "${name}" to the Posting Calendar queue.`);
    } catch (err) {
      setDirError(err instanceof Error ? err.message : 'Could not queue file to Posting');
    } finally {
      setBusyFile('');
    }
  };

  const handleDeleteFile = async (name: string) => {
    if (!activeJobId || busyFile) return;
    setBusyFile(name);
    setDirError('');
    setDirNotice('');
    try {
      const res = await fetch(
        `/api/jobs/${encodeURIComponent(activeJobId)}/studio/files/${encodeURIComponent(name)}`,
        { method: 'DELETE' },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(String(data?.error || 'Could not delete saved file'));
      }
      setFiles((prev) => prev.filter((item) => item.name !== name));
      setDirNotice(`Deleted "${name}".`);
    } catch (err) {
      setDirError(err instanceof Error ? err.message : 'Could not delete saved file');
    } finally {
      setBusyFile('');
    }
  };

  return (
    <>
      <label>
        <span className="field-label">Default save folder</span>
        <div className="sf-folder-row">
          <input
            type="text"
            aria-label="Default save folder"
            className="sf-folder-input"
            placeholder={downloadsDir || '~/Downloads'}
            value={saveDir}
            onChange={(e) => onChangeSaveDir(e.target.value)}
          />
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={!downloadsDir || saveDir === downloadsDir}
            onClick={onUseDownloads}
          >
            <FolderOpen size={14} aria-hidden="true" />
            <span>Use Downloads</span>
          </button>
          {desktopBridge?.revealPath && resolvedFolder && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => void handleOpenFolder()}
              title="Open save directory in file explorer"
            >
              <FolderOpen size={14} aria-hidden="true" />
              <span>Open Folder</span>
            </button>
          )}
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

      <div className="sf-update-card sf-saved-dir-card">
        <div className="sf-update-head">
          <div>
            <strong className="sf-update-title">Project Save Directory</strong>
            <div className="sf-update-meta">
              <span>
                {activeJobId
                  ? activeJobTitle || activeJobId
                  : 'No active project selected'}
              </span>
              {activeJobId && (
                <span>
                  <code>{files.length}</code> saved {files.length === 1 ? 'file' : 'files'}
                </span>
              )}
            </div>
          </div>

          {activeJobId && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={loading}
              onClick={() => void loadFiles()}
              title="Refresh saved Studio files"
            >
              <RefreshCw size={13} className={loading ? 'spin' : undefined} aria-hidden="true" />
              <span>Refresh</span>
            </button>
          )}
        </div>

        {dirError && (
          <div className="sf-modal-error" role="alert">
            {dirError}
          </div>
        )}

        {dirNotice && (
          <div className="sf-saved-dir-notice">
            <span>{dirNotice}</span>
            {onOpenPosting && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={onOpenPosting}
              >
                Open Posting
              </button>
            )}
          </div>
        )}

        {!activeJobId ? (
          <p className="sf-folder-hint">
            Open or create a project to view its saved Studio <code>.sfproj</code> timelines and rendered exports here.
          </p>
        ) : loading && files.length === 0 ? (
          <p className="sf-folder-hint">Loading saved Studio files…</p>
        ) : files.length === 0 ? (
          <p className="sf-folder-hint">
            No saved Studio files yet. Use <strong>Save</strong> in the Studio navbar to save a project snapshot into your workspace directory.
          </p>
        ) : (
          <ul className="sf-saved-files-list">
            {files.map((file) => {
              const isVideo = file.kind === 'video' || /\.(mp4|mov|webm|mkv)$/i.test(file.ext || file.name);
              const downloadHref = `${file.url}${file.url.includes('?') ? '&' : '?'}download=1`;
              const isBusy = busyFile === file.name;
              const formattedDate = formatSavedTime(file.updatedAt);
              return (
                <li key={file.name} className="sf-saved-file-row">
                  <div className="sf-saved-file-meta">
                    <div className="sf-saved-file-name-row">
                      <span className="sf-saved-file-badge">{(file.kind || 'file').toUpperCase()}</span>
                      <strong className="sf-saved-file-name" title={file.name}>
                        {file.name}
                      </strong>
                    </div>
                    <small className="sf-saved-file-sub">
                      {formatBytes(file.bytes)}
                      {formattedDate ? ` · ${formattedDate}` : ''}
                    </small>
                  </div>

                  <div className="sf-saved-file-actions">
                    <a
                      href={downloadHref}
                      download={file.name}
                      className="btn btn-secondary btn-sm"
                      title={`Download ${file.name}`}
                    >
                      <Download size={13} aria-hidden="true" />
                      <span>Download</span>
                    </a>
                    {isVideo && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={isBusy}
                        onClick={() => void handleQueueToPosting(file.name)}
                        title="Send export to Posting Calendar queue"
                      >
                        <CalendarPlus size={13} aria-hidden="true" />
                        <span>Post</span>
                      </button>
                    )}
                    <button
                      type="button"
                      className="icon-button sf-saved-file-delete"
                      disabled={isBusy}
                      onClick={() => void handleDeleteFile(file.name)}
                      aria-label={`Delete ${file.name}`}
                      title={`Delete ${file.name}`}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}
