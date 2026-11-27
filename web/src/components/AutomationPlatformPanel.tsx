import { Camera, Check, Link2, Loader2, Music2, Play, Share2, Upload } from 'lucide-react';
import { SelectValueButton } from './SelectValueButton';
import { SwitchInput } from './SwitchInput';

export type AutomationPlatformId = 'youtube' | 'tiktok' | 'instagram' | 'facebook';

export interface YouTubeConnectionState {
  configured: boolean;
  connected: boolean;
  channelTitle: string;
}

export interface InstagramDestinationConfig {
  igUserId: string;
  accessToken: string;
  pageId: string;
  apiVersion: 'v22.0' | 'v21.0' | 'v20.0';
  captionTemplate: string;
  coverUrl: string;
  thumbOffsetMs: number;
  shareToFeed: boolean;
}

export interface TikTokDestinationConfig {
  clientKey: string;
  accessToken: string;
  privacyLevel: 'SELF_ONLY' | 'PUBLIC_TO_EVERYONE' | 'MUTUAL_FOLLOW_FRIENDS' | 'FOLLOWER_OF_CREATOR';
  titleTemplate: string;
  allowComment: boolean;
  allowDuet: boolean;
  allowStitch: boolean;
}

export interface FacebookDestinationConfig {
  pageId: string;
  pageAccessToken: string;
  videoState: 'PUBLISHED' | 'DRAFT' | 'SCHEDULED';
  titleTemplate: string;
  descriptionTemplate: string;
  shareToFeed: boolean;
}

export interface PlatformDraftConfigs {
  youtube: {
    clientId: string;
    clientSecret: string;
  };
  instagram: InstagramDestinationConfig;
  tiktok: TikTokDestinationConfig;
  facebook: FacebookDestinationConfig;
}

export const INITIAL_PLATFORM_CONFIGS: PlatformDraftConfigs = {
  youtube: {
    clientId: '',
    clientSecret: '',
  },
  instagram: {
    igUserId: '',
    accessToken: '',
    pageId: '',
    apiVersion: 'v22.0',
    captionTemplate: '{hook} {hashtags}',
    coverUrl: '',
    thumbOffsetMs: 0,
    shareToFeed: true,
  },
  tiktok: {
    clientKey: '',
    accessToken: '',
    privacyLevel: 'SELF_ONLY',
    titleTemplate: '{title} #fyp #clips',
    allowComment: true,
    allowDuet: true,
    allowStitch: true,
  },
  facebook: {
    pageId: '',
    pageAccessToken: '',
    videoState: 'DRAFT',
    titleTemplate: '{title}',
    descriptionTemplate: '{hook} — {context}',
    shareToFeed: true,
  },
};

export interface AutomationPlatformPanelProps {
  platform: AutomationPlatformId;
  connection: YouTubeConnectionState;
  posting: string;
  madeForKids: boolean;
  titleTemplate: string;
  categoryId: string;
  busy: string;
  configs: PlatformDraftConfigs;
  onUpdateRecipeFields: (patch: {
    posting?: string;
    publishingEnabled?: boolean;
    madeForKids?: boolean;
    titleTemplate?: string;
    categoryId?: string;
  }) => void;
  onChangeConfig: <K extends keyof PlatformDraftConfigs>(
    key: K,
    patch: Partial<PlatformDraftConfigs[K]>,
  ) => void;
  onConfigureYouTubeJson: (file?: File) => void;
  onConfigureYouTubeKeys: () => void;
  onConnectYouTube: () => void;
}

export function AutomationPlatformPanel({
  platform,
  connection,
  posting,
  madeForKids,
  titleTemplate,
  categoryId,
  busy,
  configs,
  onUpdateRecipeFields,
  onChangeConfig,
  onConfigureYouTubeJson,
  onConfigureYouTubeKeys,
  onConnectYouTube,
}: AutomationPlatformPanelProps) {
  if (platform === 'youtube') {
    const yt = configs.youtube;
    const statusText = connection.connected
      ? `Connected · ${connection.channelTitle || 'YouTube channel'}`
      : connection.configured
        ? 'Client configured · Sign in required'
        : 'OAuth client credentials required';

    return (
      <div className="workflow-platform-panel" data-platform="youtube" role="region" aria-label="YouTube automation parameters">
        <div className="workflow-platform-head">
          <div className="workflow-platform-title">
            <Play size={15} aria-hidden="true" />
            <strong>YouTube Data API v3 · Channel &amp; Upload Parameters</strong>
          </div>
          <span className={`workflow-platform-badge ${connection.connected ? 'is-live' : connection.configured ? 'is-warn' : ''}`}>
            {connection.connected && <Check size={12} aria-hidden="true" />}
            {statusText}
          </span>
        </div>

        <div className="workflow-cred-bar">
          <label className="workflow-param-field">
            <span>Google OAuth Client ID</span>
            <input
              type="text"
              placeholder="1234567890-xxx.apps.googleusercontent.com"
              value={yt.clientId}
              onChange={(e) => onChangeConfig('youtube', { clientId: e.target.value })}
            />
          </label>
          <label className="workflow-param-field">
            <span>Google OAuth Client Secret</span>
            <input
              type="password"
              placeholder="GOCSPX-..."
              value={yt.clientSecret}
              onChange={(e) => onChangeConfig('youtube', { clientSecret: e.target.value })}
            />
          </label>
          <div className="workflow-cred-actions">
            <button
              type="button"
              className="secondary small"
              disabled={busy === 'configure' || !yt.clientId.trim() || !yt.clientSecret.trim()}
              onClick={onConfigureYouTubeKeys}
            >
              {busy === 'configure' ? <Loader2 size={14} className="spin" /> : <Check size={14} />}
              <span>Save keys</span>
            </button>
            <label className="secondary small workflow-upload-json-btn">
              <input
                type="file"
                accept="application/json"
                className="sr-only"
                onChange={(e) => onConfigureYouTubeJson(e.target.files?.[0])}
              />
              <Upload size={14} aria-hidden="true" />
              <span>Load client JSON</span>
            </label>
            {connection.configured && !connection.connected && (
              <button
                type="button"
                className="primary small"
                disabled={busy === 'connect'}
                onClick={onConnectYouTube}
              >
                {busy === 'connect' ? <Loader2 size={14} className="spin" /> : <Link2 size={14} />}
                <span>Connect channel</span>
              </button>
            )}
          </div>
        </div>

        <div className="workflow-params-grid">
          <label className="workflow-param-field">
            <span>Publish mode</span>
            <select
              aria-label="YouTube publish mode"
              value={posting}
              onChange={(e) =>
                onUpdateRecipeFields({
                  posting: e.target.value,
                  publishingEnabled: e.target.value !== 'prepare',
                })
              }
            >
              <SelectValueButton />
              <option value="prepare">Prepare drafts in queue only</option>
              <option value="schedule">Schedule automatic slots</option>
              <option value="private">Upload as Private</option>
              <option value="unlisted">Upload as Unlisted</option>
              <option value="public">Upload Public immediately</option>
            </select>
          </label>

          <label className="workflow-param-field">
            <span>YouTube category</span>
            <select
              aria-label="YouTube category"
              value={categoryId}
              onChange={(e) => onUpdateRecipeFields({ categoryId: e.target.value })}
            >
              <SelectValueButton />
              <option value="24">Entertainment (24)</option>
              <option value="20">Gaming (20)</option>
              <option value="22">People &amp; Blogs (22)</option>
              <option value="23">Comedy (23)</option>
              <option value="28">Science &amp; Tech (28)</option>
            </select>
          </label>

          <label className="workflow-param-field workflow-param-span2">
            <span>Title template</span>
            <input
              type="text"
              placeholder="{title}"
              value={titleTemplate}
              onChange={(e) => onUpdateRecipeFields({ titleTemplate: e.target.value })}
            />
          </label>
        </div>

        <div className="workflow-param-switches">
          <label className="check-option">
            <SwitchInput
              checked={madeForKids}
              onChange={(e) => onUpdateRecipeFields({ madeForKids: e.target.checked })}
            />
            <span>Content made for kids (<code>selfDeclaredMadeForKids</code>)</span>
          </label>
        </div>
      </div>
    );
  }

  if (platform === 'instagram') {
    const ig = configs.instagram;
    return (
      <div className="workflow-platform-panel" data-platform="instagram" role="region" aria-label="Instagram automation parameters">
        <div className="workflow-platform-head">
          <div className="workflow-platform-title">
            <Camera size={15} aria-hidden="true" />
            <strong>Instagram Graph API · Reels Resumable (rupload) Parameters</strong>
          </div>
          <span className="workflow-platform-badge">Meta Graph {ig.apiVersion} · Saves to recipe</span>
        </div>

        <div className="workflow-params-grid">
          <label className="workflow-param-field">
            <span>IG Professional Account ID (<code>ig-user-id</code>)</span>
            <input
              type="text"
              placeholder="17841400000000000"
              value={ig.igUserId}
              onChange={(e) => onChangeConfig('instagram', { igUserId: e.target.value })}
            />
          </label>

          <label className="workflow-param-field">
            <span>Graph Access Token (<code>instagram_content_publish</code>)</span>
            <input
              type="password"
              placeholder="EAAG... (held in memory, never exported in JSON)"
              value={ig.accessToken}
              onChange={(e) => onChangeConfig('instagram', { accessToken: e.target.value })}
            />
          </label>

          <label className="workflow-param-field">
            <span>Linked Facebook Page ID (optional)</span>
            <input
              type="text"
              placeholder="102938475610"
              value={ig.pageId}
              onChange={(e) => onChangeConfig('instagram', { pageId: e.target.value })}
            />
          </label>

          <label className="workflow-param-field">
            <span>Graph API version</span>
            <select
              aria-label="Instagram Graph API version"
              value={ig.apiVersion}
              onChange={(e) =>
                onChangeConfig('instagram', {
                  apiVersion: e.target.value as InstagramDestinationConfig['apiVersion'],
                })
              }
            >
              <SelectValueButton />
              <option value="v22.0">Graph v22.0 (Latest)</option>
              <option value="v21.0">Graph v21.0</option>
              <option value="v20.0">Graph v20.0</option>
            </select>
          </label>

          <label className="workflow-param-field workflow-param-span2">
            <span>Reel caption template (<code>caption</code>)</span>
            <input
              type="text"
              placeholder="{hook} {hashtags}"
              value={ig.captionTemplate}
              onChange={(e) => onChangeConfig('instagram', { captionTemplate: e.target.value })}
            />
          </label>

          <label className="workflow-param-field">
            <span>Thumb offset ms (<code>thumb_offset</code>)</span>
            <input
              type="number"
              min={0}
              step={500}
              value={ig.thumbOffsetMs}
              onChange={(e) =>
                onChangeConfig('instagram', { thumbOffsetMs: Math.max(0, Number(e.target.value) || 0) })
              }
            />
          </label>

          <label className="workflow-param-field">
            <span>Cover URL (<code>cover_url</code>, optional)</span>
            <input
              type="url"
              placeholder="https://cdn.example.com/cover.jpg"
              value={ig.coverUrl}
              onChange={(e) => onChangeConfig('instagram', { coverUrl: e.target.value })}
            />
          </label>
        </div>

        <div className="workflow-param-switches">
          <label className="check-option">
            <SwitchInput
              checked={ig.shareToFeed}
              onChange={(e) => onChangeConfig('instagram', { shareToFeed: e.target.checked })}
            />
            <span>Share Reel to main profile grid (<code>share_to_feed</code>)</span>
          </label>
        </div>

        <p className="workflow-platform-note">
          Uses <code>POST /{'{ig-user-id}'}/media</code> (<code>media_type=REELS</code>, <code>upload_type=resumable</code>), <code>rupload.facebook.com</code>, and <code>/media_publish</code>. Local auto-upload currently supports YouTube only; saving here prepares clips and stores your Instagram parameters on the workflow.
        </p>
      </div>
    );
  }

  if (platform === 'tiktok') {
    const tt = configs.tiktok;
    return (
      <div className="workflow-platform-panel" data-platform="tiktok" role="region" aria-label="TikTok automation parameters">
        <div className="workflow-platform-head">
          <div className="workflow-platform-title">
            <Music2 size={15} aria-hidden="true" />
            <strong>TikTok Content Posting API v2 · Direct Post Parameters</strong>
          </div>
          <span className="workflow-platform-badge">/v2/post/publish/video/init · Saves to recipe</span>
        </div>

        <div className="workflow-params-grid">
          <label className="workflow-param-field">
            <span>App Client Key (<code>client_key</code>)</span>
            <input
              type="text"
              placeholder="aw... (TikTok for Developers key)"
              value={tt.clientKey}
              onChange={(e) => onChangeConfig('tiktok', { clientKey: e.target.value })}
            />
          </label>

          <label className="workflow-param-field">
            <span>Creator OAuth Access Token (<code>video.publish</code>)</span>
            <input
              type="password"
              placeholder="act.... (held in memory, never exported in JSON)"
              value={tt.accessToken}
              onChange={(e) => onChangeConfig('tiktok', { accessToken: e.target.value })}
            />
          </label>

          <label className="workflow-param-field">
            <span>Privacy level (<code>post_info.privacy_level</code>)</span>
            <select
              aria-label="TikTok privacy level"
              value={tt.privacyLevel}
              onChange={(e) =>
                onChangeConfig('tiktok', {
                  privacyLevel: e.target.value as TikTokDestinationConfig['privacyLevel'],
                })
              }
            >
              <SelectValueButton />
              <option value="SELF_ONLY">SELF_ONLY (Private / Unaudited default)</option>
              <option value="PUBLIC_TO_EVERYONE">PUBLIC_TO_EVERYONE</option>
              <option value="MUTUAL_FOLLOW_FRIENDS">MUTUAL_FOLLOW_FRIENDS</option>
              <option value="FOLLOWER_OF_CREATOR">FOLLOWER_OF_CREATOR</option>
            </select>
          </label>

          <label className="workflow-param-field">
            <span>Title &amp; hashtags (<code>post_info.title</code>)</span>
            <input
              type="text"
              placeholder="{title} #fyp #clips"
              value={tt.titleTemplate}
              onChange={(e) => onChangeConfig('tiktok', { titleTemplate: e.target.value })}
            />
          </label>
        </div>

        <div className="workflow-param-switches">
          <label className="check-option">
            <SwitchInput
              checked={tt.allowComment}
              onChange={(e) => onChangeConfig('tiktok', { allowComment: e.target.checked })}
            />
            <span>Allow comments</span>
          </label>
          <label className="check-option">
            <SwitchInput
              checked={tt.allowDuet}
              onChange={(e) => onChangeConfig('tiktok', { allowDuet: e.target.checked })}
            />
            <span>Allow duets</span>
          </label>
          <label className="check-option">
            <SwitchInput
              checked={tt.allowStitch}
              onChange={(e) => onChangeConfig('tiktok', { allowStitch: e.target.checked })}
            />
            <span>Allow stitch</span>
          </label>
        </div>

        <p className="workflow-platform-note">
          Audited TikTok apps query <code>/v2/post/publish/creator_info/query/</code>; unaudited clients restrict to <code>SELF_ONLY</code>. Direct auto-upload is not yet wired on this local server.
        </p>
      </div>
    );
  }

  const fb = configs.facebook;
  return (
    <div className="workflow-platform-panel" data-platform="facebook" role="region" aria-label="Facebook automation parameters">
      <div className="workflow-platform-head">
        <div className="workflow-platform-title">
          <Share2 size={15} aria-hidden="true" />
          <strong>Facebook Page Video Reels Graph API Parameters</strong>
        </div>
        <span className="workflow-platform-badge">/{'{page-id}'}/video_reels · Saves to recipe</span>
      </div>

      <div className="workflow-params-grid">
        <label className="workflow-param-field">
          <span>Facebook Page ID (<code>page_id</code>)</span>
          <input
            type="text"
            placeholder="102938475610"
            value={fb.pageId}
            onChange={(e) => onChangeConfig('facebook', { pageId: e.target.value })}
          />
        </label>

        <label className="workflow-param-field">
          <span>Page Access Token (<code>pages_manage_posts</code>)</span>
          <input
            type="password"
            placeholder="EAAG... (held in memory, never exported in JSON)"
            value={fb.pageAccessToken}
            onChange={(e) => onChangeConfig('facebook', { pageAccessToken: e.target.value })}
          />
        </label>

        <label className="workflow-param-field">
          <span>Finish state (<code>video_state</code>)</span>
          <select
            aria-label="Facebook video state"
            value={fb.videoState}
            onChange={(e) =>
              onChangeConfig('facebook', {
                videoState: e.target.value as FacebookDestinationConfig['videoState'],
              })
            }
          >
            <SelectValueButton />
            <option value="DRAFT">DRAFT</option>
            <option value="PUBLISHED">PUBLISHED</option>
            <option value="SCHEDULED">SCHEDULED</option>
          </select>
        </label>

        <label className="workflow-param-field">
          <span>Reel title (<code>title</code>)</span>
          <input
            type="text"
            placeholder="{title}"
            value={fb.titleTemplate}
            onChange={(e) => onChangeConfig('facebook', { titleTemplate: e.target.value })}
          />
        </label>

        <label className="workflow-param-field workflow-param-span2">
          <span>Reel description (<code>description</code>)</span>
          <input
            type="text"
            placeholder="{hook} — {context}"
            value={fb.descriptionTemplate}
            onChange={(e) => onChangeConfig('facebook', { descriptionTemplate: e.target.value })}
          />
        </label>
      </div>

      <div className="workflow-param-switches">
        <label className="check-option">
          <SwitchInput
            checked={fb.shareToFeed}
            onChange={(e) => onChangeConfig('facebook', { shareToFeed: e.target.checked })}
          />
          <span>Share Reel to Page feed (<code>share_to_feed</code>)</span>
        </label>
      </div>

      <p className="workflow-platform-note">
        Follows Graph API <code>upload_phase=start</code> &rarr; binary <code>rupload</code> &rarr; <code>upload_phase=finish</code>. Direct Facebook Page upload is not yet wired on this local server.
      </p>
    </div>
  );
}
