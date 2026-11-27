// Public video links the app imports: single YouTube videos (live ones too), Twitch VODs, clips and live channels,
// Kick VODs and clips, TikTok videos and clips, Instagram reels and videos, and Facebook videos and reels.
// Channels, profiles, playlists and collections are refused; each link is rebuilt in a canonical form,
// so nothing but the validated ID reaches yt-dlp.
import {parseYouTubeUrl} from './ingest.mjs';

export const PLATFORMS={youtube:'YouTube',twitch:'Twitch',kick:'Kick',facebook:'Facebook',instagram:'Instagram',tiktok:'TikTok'};
const TWITCH_HOSTS=['twitch.tv','www.twitch.tv','m.twitch.tv','go.twitch.tv'];
const KICK_HOSTS=['kick.com','www.kick.com'];
const TIKTOK_HOSTS=['tiktok.com','www.tiktok.com','m.tiktok.com','vm.tiktok.com','vt.tiktok.com'];
const INSTAGRAM_HOSTS=['instagram.com','www.instagram.com','m.instagram.com','instagr.am'];
const FACEBOOK_HOSTS=['facebook.com','www.facebook.com','m.facebook.com','web.facebook.com','fb.watch','fb.com','www.fb.com'];

const CLIP_SLUG=/^[A-Za-z0-9_-]{3,120}$/,LOGIN=/^[A-Za-z0-9_]{1,40}$/,KICK_SLUG=/^[A-Za-z0-9_-]{1,40}$/;
const KICK_VOD=/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i,KICK_CLIP=/^clip_[A-Za-z0-9]{6,60}$/;
const TIKTOK_USER=/^@?[A-Za-z0-9_.-]{1,60}$/,TIKTOK_ID=/^\d{10,30}$/,TIKTOK_SLUG=/^[A-Za-z0-9_-]{5,40}$/;
const INSTA_CODE=/^[A-Za-z0-9_-]{5,50}$/,INSTA_USER=/^[A-Za-z0-9._]{1,40}$/;
const FB_ID=/^\d{6,30}$/,FB_SLUG=/^[A-Za-z0-9_-]{5,40}$/,FB_USER=/^[A-Za-z0-9.]{1,60}$/;

// Twitch site pages that look like a channel name.
const TWITCH_PAGES=new Set(['directory','search','settings','videos','downloads','jobs','turbo','subscriptions','inventory','wallet','drops','friends','following','messages','p','store','prime','login','signup','u','team','broadcast','moderator','dashboard']);
const INSTA_PAGES=new Set(['explore','direct','stories','accounts','emails','developer','about','legal','reels','reel','p','tv']);
const FB_PAGES=new Set(['watch','reel','reels','share','video.php','videos','gaming','live','groups','pages','events','marketplace','help','settings','login']);
const SUPPORTED='Paste a public YouTube, Twitch, Kick, TikTok, Instagram or Facebook link';

function parseTwitch(u){
 const host=u.hostname.toLowerCase(),parts=u.pathname.split('/').filter(Boolean);
 if(host==='clips.twitch.tv'){const slug=parts[0]==='embed'?u.searchParams.get('clip'):parts[0];if(parts.length>1&&parts[0]!=='embed'||!CLIP_SLUG.test(slug||''))throw new Error('Enter a single Twitch clip link');return {platform:'twitch',kind:'clip',id:slug,url:`https://clips.twitch.tv/${slug}`};}
 // twitch.tv/videos/123, twitch.tv/<login>/v/123 or /video/123
 let vod=parts[0]==='videos'&&parts.length===2?parts[1]:LOGIN.test(parts[0]||'')&&['v','video'].includes(parts[1])&&parts.length===3?parts[2]:null;
 if(vod){if(!/^\d{6,14}$/.test(vod))throw new Error('Enter a single Twitch VOD link (twitch.tv/videos/…)');return {platform:'twitch',kind:'video',id:vod,url:`https://www.twitch.tv/videos/${vod}`};}
 // twitch.tv/<login>/clip/<slug>
 if(parts.length===3&&LOGIN.test(parts[0])&&parts[1]==='clip'&&CLIP_SLUG.test(parts[2]))return {platform:'twitch',kind:'clip',id:parts[2],url:`https://clips.twitch.tv/${parts[2]}`};
 // A channel: while it is live, the stream so far is imported from its in-progress past broadcast.
 if(parts.length===1&&LOGIN.test(parts[0])&&!TWITCH_PAGES.has(parts[0].toLowerCase()))return {platform:'twitch',kind:'channel',id:parts[0].toLowerCase(),url:`https://www.twitch.tv/${parts[0].toLowerCase()}`};
 if(parts.length<=1)throw new Error('Paste a Twitch channel, past broadcast (twitch.tv/videos/…) or clip link');
 throw new Error('Enter a single Twitch VOD or clip link, not a list of videos');
}
function parseKick(u){
 const parts=u.pathname.split('/').filter(Boolean),clipParam=u.searchParams.get('clip');
 if(parts.length===1&&clipParam){if(!KICK_SLUG.test(parts[0])||!KICK_CLIP.test(clipParam))throw new Error('Enter a single Kick clip link');return {platform:'kick',kind:'clip',id:clipParam,url:`https://kick.com/${parts[0]}/clips/${clipParam}`};}
 if(parts.length===3&&KICK_SLUG.test(parts[0])&&parts[1]==='videos'){if(!KICK_VOD.test(parts[2]))throw new Error('Enter a single Kick VOD link (kick.com/<channel>/videos/…)');return {platform:'kick',kind:'video',id:parts[2].toLowerCase(),url:`https://kick.com/${parts[0]}/videos/${parts[2].toLowerCase()}`};}
 if(parts.length===3&&KICK_SLUG.test(parts[0])&&parts[1]==='clips'){if(!KICK_CLIP.test(parts[2]))throw new Error('Enter a single Kick clip link');return {platform:'kick',kind:'clip',id:parts[2],url:`https://kick.com/${parts[0]}/clips/${parts[2]}`};}
 if(parts.length===1)throw new Error('That is a Kick channel. While a stream is live, Kick only shares its last few seconds, so it cannot be clipped yet: paste the past broadcast (kick.com/<channel>/videos/…) once the stream ends, or a clip.');
 throw new Error('Enter a single Kick VOD or clip link, not a list of videos');
}
function parseTikTok(u){
 const host=u.hostname.toLowerCase(),parts=u.pathname.split('/').filter(Boolean);
 if(host==='vm.tiktok.com'||host==='vt.tiktok.com'){
  const slug=parts[0];
  if(parts.length!==1||!TIKTOK_SLUG.test(slug||''))throw new Error('Enter a single TikTok video link');
  return {platform:'tiktok',kind:'clip',id:slug,url:`https://${host}/${slug}`};
 }
 if(parts[0]==='t'&&parts.length===2&&TIKTOK_SLUG.test(parts[1])){
  return {platform:'tiktok',kind:'clip',id:parts[1],url:`https://www.tiktok.com/t/${parts[1]}`};
 }
 if(parts[0]==='share'&&parts[1]==='video'&&TIKTOK_ID.test(parts[2])){
  return {platform:'tiktok',kind:'clip',id:parts[2],url:`https://www.tiktok.com/video/${parts[2]}`};
 }
 if(parts.length===3&&parts[1]==='photo')throw new Error('TikTok photo slideshows cannot be imported as video. Enter a TikTok video link.');
 if(parts.length===3&&parts[1]==='video'){
  const user=parts[0].startsWith('@')?parts[0]:`@${parts[0]}`;
  if(!TIKTOK_USER.test(user)||!TIKTOK_ID.test(parts[2]))throw new Error('Enter a single TikTok video link');
  return {platform:'tiktok',kind:'clip',id:parts[2],url:`https://www.tiktok.com/${user}/video/${parts[2]}`};
 }
 if(parts[0]==='v'&&parts.length===2){
  const id=parts[1].replace(/\.html$/i,'');
  if(!TIKTOK_ID.test(id))throw new Error('Enter a single TikTok video link');
  return {platform:'tiktok',kind:'clip',id,url:`https://www.tiktok.com/video/${id}`};
 }
 if(parts.length===2&&parts[1]==='live')throw new Error('TikTok live streams cannot be imported while live. Paste a TikTok video link.');
 if(parts.length===1&&TIKTOK_USER.test(parts[0]))throw new Error('Enter a single TikTok video link, not a user profile');
 throw new Error('Enter a single TikTok video link (tiktok.com/@username/video/…)');
}
function parseInstagram(u){
 const parts=u.pathname.split('/').filter(Boolean);
 if(parts[0]==='share'&&parts.length>=3){
  const sub=parts[1],code=parts[2];
  if(['reel','reels'].includes(sub)&&INSTA_CODE.test(code))return {platform:'instagram',kind:'clip',id:code,url:`https://www.instagram.com/reel/${code}/`};
  if(['p','tv'].includes(sub)&&INSTA_CODE.test(code))return {platform:'instagram',kind:'video',id:code,url:`https://www.instagram.com/${sub}/${code}/`};
 }
 if(['reel','reels'].includes(parts[0])&&parts.length>=2){
  if(!INSTA_CODE.test(parts[1]))throw new Error('Enter a single Instagram reel link');
  return {platform:'instagram',kind:'clip',id:parts[1],url:`https://www.instagram.com/reel/${parts[1]}/`};
 }
 if(parts[0]==='p'&&parts.length>=2){
  if(!INSTA_CODE.test(parts[1]))throw new Error('Enter a single Instagram post link');
  return {platform:'instagram',kind:'video',id:parts[1],url:`https://www.instagram.com/p/${parts[1]}/`};
 }
 if(parts[0]==='tv'&&parts.length>=2){
  if(!INSTA_CODE.test(parts[1]))throw new Error('Enter a single Instagram video link');
  return {platform:'instagram',kind:'video',id:parts[1],url:`https://www.instagram.com/tv/${parts[1]}/`};
 }
 if(parts[0]==='stories')throw new Error('Instagram stories are temporary and require login. Enter a public Instagram reel or video link.');
 if(parts.length===1&&INSTA_USER.test(parts[0])&&!INSTA_PAGES.has(parts[0].toLowerCase()))throw new Error('Enter a single Instagram reel or video link, not a user profile');
 throw new Error('Enter a single Instagram reel or video link (instagram.com/reel/… or instagram.com/p/…)');
}
function parseFacebook(u){
 const host=u.hostname.toLowerCase(),parts=u.pathname.split('/').filter(Boolean);
 if(host==='fb.watch'){
  const slug=parts[0];
  if(parts.length!==1||!FB_SLUG.test(slug||''))throw new Error('Enter a single Facebook video link (fb.watch/…)');
  return {platform:'facebook',kind:'video',id:slug,url:`https://fb.watch/${slug}/`};
 }
 if(['reel','reels'].includes(parts[0])&&parts.length>=2){
  if(!FB_SLUG.test(parts[1]))throw new Error('Enter a single Facebook reel link');
  return {platform:'facebook',kind:'clip',id:parts[1],url:`https://www.facebook.com/reel/${parts[1]}`};
 }
 if(parts[0]==='share'&&parts.length>=3){
  if(parts[1]==='r'){
   if(!FB_SLUG.test(parts[2]))throw new Error('Enter a single Facebook reel link');
   return {platform:'facebook',kind:'clip',id:parts[2],url:`https://www.facebook.com/reel/${parts[2]}`};
  }
  if(parts[1]==='v'){
   if(!FB_SLUG.test(parts[2]))throw new Error('Enter a single Facebook video link');
   return {platform:'facebook',kind:'video',id:parts[2],url:`https://www.facebook.com/watch/?v=${parts[2]}`};
  }
 }
 const vParam=u.searchParams.get('v');
 if(vParam){
  if(!FB_ID.test(vParam))throw new Error('Enter a single Facebook video link (facebook.com/watch/?v=…)');
  return {platform:'facebook',kind:'video',id:vParam,url:`https://www.facebook.com/watch/?v=${vParam}`};
 }
 if(parts[0]==='watch')throw new Error('Enter a single Facebook video link (facebook.com/watch/?v=…)');
 if(parts.length===3&&parts[1]==='videos'){
  if(!FB_ID.test(parts[2]))throw new Error('Enter a single Facebook video link');
  return {platform:'facebook',kind:'video',id:parts[2],url:`https://www.facebook.com/watch/?v=${parts[2]}`};
 }
 if(parts.length===2&&parts[0]==='videos'){
  if(!FB_ID.test(parts[1]))throw new Error('Enter a single Facebook video link');
  return {platform:'facebook',kind:'video',id:parts[1],url:`https://www.facebook.com/watch/?v=${parts[1]}`};
 }
 if(parts.length===1&&FB_USER.test(parts[0])&&!FB_PAGES.has(parts[0].toLowerCase()))throw new Error('Enter a single Facebook video or reel link, not a page or profile');
 throw new Error('Enter a single Facebook video or reel link (facebook.com/watch/?v=… or facebook.com/reel/…)');
}
/** Validate a pasted link and return {platform, kind:'video'|'clip'|'channel', id, url} with a canonical URL. */
export function parseSourceUrl(value){
 let u;try{u=new URL(String(value||'').trim());}catch{throw new Error(SUPPORTED);}
 if(u.protocol!=='https:'&&u.protocol!=='http:'||u.username||u.password||u.port)throw new Error(SUPPORTED);
 const host=u.hostname.toLowerCase();
 if(TWITCH_HOSTS.includes(host)||host==='clips.twitch.tv')return parseTwitch(u);
 if(KICK_HOSTS.includes(host))return parseKick(u);
 if(TIKTOK_HOSTS.includes(host))return parseTikTok(u);
 if(INSTAGRAM_HOSTS.includes(host))return parseInstagram(u);
 if(FACEBOOK_HOSTS.includes(host))return parseFacebook(u);
 if(u.protocol!=='https:')throw new Error(SUPPORTED);
 try{const yt=parseYouTubeUrl(u.href);return {platform:'youtube',kind:'video',...yt};}
 catch(e){if(/single YouTube video/.test(e.message))throw e;throw new Error(SUPPORTED);}
}
/** Job source record for a parsed link. YouTube keeps type 'youtube' so older projects and automations stay compatible. */
export function jobSource(parsed){return {type:parsed.platform,kind:parsed.kind,url:parsed.url,id:parsed.id};}
export const isRemote=source=>!!source&&Object.hasOwn(PLATFORMS,source.type);
