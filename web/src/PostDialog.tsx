import { useEffect, useState } from 'react';
import { CalendarPlus, Check, Loader2, Sparkles, Upload, X } from 'lucide-react';
import type { Clip, Job, UploadMetadata } from './types';
import { useModalDialog } from './utils/dialog';
import { SelectValueButton } from './components/SelectValueButton';

type Post = {
  id: string;
  format: 'video' | 'shorts';
  state: string;
  locked: boolean;
  metadata: UploadMetadata;
};

type Publication = {
  uploaded: boolean;
  locked: boolean;
  url?: string;
};

type AiDraft = {
  title: string;
  description: string;
  tags: string[];
  model?: string;
};

const api = async <T,>(url: string, init?: RequestInit): Promise<T> => {
  const r = await fetch(url, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  });
  const d = await r.json();
  if (!r.ok) throw new Error(d.error || `Request failed (${r.status})`);
  return d;
};

export default function PostDialog({
  job,
  clip,
  onClose,
  onReexport,
}: {
  job: Job;
  clip: Pick<Clip, 'id' | 'title'> & { titleOptions?: string[] };
  onClose: () => void;
  onReexport?: (format: 'video' | 'shorts') => void;
}) {
  const dialog = useModalDialog(true, onClose);
  const [pub, setPub] = useState<Publication | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [post, setPost] = useState<Post | null>(null);
  const [postAs, setPostAs] = useState<'video' | 'shorts'>('shorts');
  const [writing, setWriting] = useState(false);
  const [ai, setAi] = useState<AiDraft | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [tags, setTags] = useState('');
  const [categoryId, setCategoryId] = useState('22');

  const meta =
    clip.id === 'stream-summary' ? job.summary?.metadata : (clip as Clip).metadata;
  const exportFormat: 'video' | 'shorts' =
    clip.id === 'stream-summary'
      ? job.summary?.format || 'video'
      : ((clip as Clip).settings?.outputFormat as 'video' | 'shorts') || 'shorts';
  const formatMatches = postAs === exportFormat;

  const close = () => {
    onClose();
  };

  useEffect(() => {
    setTitle(meta?.title || clip.title);
    setDescription(meta?.description || '');
    setTags((meta?.tags || []).join(', '));
    setCategoryId(meta?.categoryId || '22');
    setPostAs(exportFormat);
    api<Publication>(`/api/jobs/${job.id}/clips/${clip.id}/publication`)
      .then(setPub)
      .catch(() => {});
  }, [clip.id, clip.title, exportFormat, job.id, meta?.categoryId, meta?.description, meta?.tags, meta?.title]);

  const tagList = () =>
    tags
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

  const addToCalendar = async () => {
    setBusy(true);
    setError('');
    try {
      const p = await api<Post>('/api/posting/export', {
        method: 'POST',
        body: JSON.stringify({
          jobId: job.id,
          clipId: clip.id,
          format: postAs,
          metadata: { title, description, tags: tagList(), categoryId },
        }),
      });
      setPost(p);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const writeWithAi = async () => {
    setWriting(true);
    setError('');
    try {
      const r = await api<AiDraft>(
        `/api/jobs/${job.id}/clips/${clip.id}/metadata/ai`,
        { method: 'POST', body: JSON.stringify({ format: postAs }) },
      );
      setAi(r);
      setTitle(r.title);
      setDescription(r.description);
      setTags(r.tags.join(', '));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setWriting(false);
    }
  };

  return (
    <dialog
      ref={dialog}
      closedby="any"
      className="sf-dialog"
      aria-labelledby="post-title"
    >
      <header className="sf-modal-head">
        <div>
          <span className="source-kind">Posting Calendar · Private draft</span>
          <h2 id="post-title">{clip.title}</h2>
        </div>
        <button type="button" className="icon-button" aria-label="Close dialog" onClick={close}>
          <X size={18} aria-hidden="true" />
        </button>
      </header>

      <div className="sf-modal-body">
        {pub?.uploaded && (
          <div className="setup-warning">
            Already on YouTube
            {pub.url && (
              <>
                {' · '}
                <a href={pub.url} target="_blank" rel="noreferrer">
                  {pub.url}
                </a>
              </>
            )}
          </div>
        )}

        <div>
          <span className="field-label">Target destination format</span>
          <div className="format-choice" role="radiogroup" aria-label="Post destination format">
            <button
              type="button"
              role="radio"
              aria-checked={postAs === 'shorts'}
              className={`format-btn ${postAs === 'shorts' ? 'chosen' : ''}`}
              onClick={() => setPostAs('shorts')}
            >
              <strong>YouTube Short</strong>
              <small>9:16 vertical, up to 3 min</small>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={postAs === 'video'}
              className={`format-btn ${postAs === 'video' ? 'chosen' : ''}`}
              onClick={() => setPostAs('video')}
            >
              <strong>Main Video</strong>
              <small>16:9 widescreen, custom thumbnail</small>
            </button>
          </div>
        </div>

        {!formatMatches && (
          <div className="setup-warning">
            <strong>
              Exported as {exportFormat === 'shorts' ? 'Short (9:16)' : 'Main Video (16:9)'}
            </strong>{' '}
            —{' '}
            {onReexport ? (
              <button
                type="button"
                className="btn btn-secondary btn-xs"
                onClick={() => {
                  onReexport(postAs);
                  close();
                }}
              >
                Re-export as {postAs === 'shorts' ? 'Short' : 'Main Video'}
              </button>
            ) : (
              'Switch framing in Quick Edit to match.'
            )}
          </div>
        )}

        <label>
          <span className="field-label">YouTube Title</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} />
        </label>

        {clip.titleOptions && clip.titleOptions.length > 0 && (
          <div className="title-options">
            {clip.titleOptions.map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={title === option}
                onClick={() => setTitle(option)}
              >
                {option}
              </button>
            ))}
          </div>
        )}

        <label>
          <span className="field-label">Description</span>
          <textarea
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>

        <div className="sf-settings-grid">
          <label>
            <span className="field-label">Tags (comma separated)</span>
            <input value={tags} onChange={(e) => setTags(e.target.value)} />
          </label>
          <label>
            <span className="field-label">Category</span>
            <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <SelectValueButton />
              <option value="20">Gaming</option>
              <option value="22">People &amp; Blogs</option>
              <option value="23">Comedy</option>
              <option value="24">Entertainment</option>
              <option value="28">Science &amp; Tech</option>
            </select>
          </label>
        </div>

        {error && (
          <div className="error-banner" role="alert">
            <span>{error}</span>
          </div>
        )}

        {post && (
          <div className="post-state">
            <Check size={14} aria-hidden="true" /> Added to Posting Calendar as private draft
          </div>
        )}
      </div>

      <footer className="sf-modal-footer">
        <button
          type="button"
          className="btn btn-secondary"
          disabled={writing || busy}
          onClick={writeWithAi}
        >
          {writing ? (
            <Loader2 size={15} className="spin" aria-hidden="true" />
          ) : (
            <Sparkles size={15} aria-hidden="true" />
          )}
          <span>{writing ? 'Writing…' : ai ? 'Rewrite with AI' : 'Write with AI'}</span>
        </button>

        <button
          type="button"
          className="btn btn-primary"
          disabled={busy || !title.trim() || !formatMatches}
          onClick={addToCalendar}
        >
          {busy ? (
            <Loader2 size={15} className="spin" aria-hidden="true" />
          ) : post ? (
            <Upload size={15} aria-hidden="true" />
          ) : (
            <CalendarPlus size={15} aria-hidden="true" />
          )}
          <span>{busy ? 'Adding…' : post ? 'Update in Calendar' : 'Add to Posting Calendar'}</span>
        </button>
      </footer>
    </dialog>
  );
}
