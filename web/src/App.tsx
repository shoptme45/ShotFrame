import {useEffect,useMemo,useRef,useState,type CSSProperties} from 'react';
import {Scissors,Plus,Film,Eye,ArrowUpRight,Link2,Check,Loader2,X,Download,Pencil,ChevronRight,ChevronLeft,Captions,SlidersHorizontal,Monitor,RotateCcw,CircleAlert,Upload,Mic,Crop,FolderOpen,Trash2,Sparkles,CalendarPlus,ListOrdered,Minus,Sun,Moon,Radio,Settings as SettingsIcon,Search,Play,Square,Grid2X2,Wrench,Smartphone,MonitorPlay,Info,Camera,Music2,Share2} from 'lucide-react';
import {useModalDialog} from './utils/dialog';
import PostDialog from './PostDialog';import StreamSummary from './StreamSummary';import TemplatePreview from './TemplatePreview';import TemplateMock from './TemplateMock';import LivePreview from './LivePreview';import {StackEditor,stackLayout,type Facecam,type StackLayout} from './StackEditor';import {EffectsLane,EngagementControls,MusicLibrary,TitleChips,UndoBar,ShortcutsHelp,CutsAndParts,useUndo,newEffect} from './EffectsLane';import ReadyCheck from './ReadyCheck';import StreamTimeline,{SwapButton} from './StreamTimeline';import SettingsModal,{type BeforeInstallPromptEventLike,type SettingsTab} from './SettingsModal';import FunctionsModal,{type StudioFunction} from './FunctionsModal';
import {Navbar} from './components/Navbar';
import {SelectValueButton} from './components/SelectValueButton';
import {SwitchInput} from './components/SwitchInput';
import {PostingPage,AutomationPage,ManualEditorPage} from './pages';
import {readiness} from './readiness.mjs';
import type {Job,Clip,Word,Health,Settings,EditTemplate,UploadMetadata,Range,Effect,EffectType,Sound,EngagementSettings,UpdaterStatus} from './types';import {formatTime,trimError,downloadableIds,templateChanges,withTemplate,saveTweaks,clock,parseClock,readyClips,projectTemplate,CATEGORY_INFO,playSegments,outputLength,normalizeCuts,inCut,autoBeats,tightLength} from './logic.mjs';
const defaults:Settings={count:'auto',model:'small.en',language:'auto',picker:'heuristic',style:'clean',threshold:.6,punchIn:false,progressBar:false,faceTrack:false,framing:'center',musicEnabled:false,musicVolume:-29,editTemplate:'context-hit',font:'anton',accentColor:'#ffe36c',captionPosition:'lower',motionIntensity:'punchy',hookEnabled:true,hookText:'',hookDuration:2.8,punchInterval:2.4,punchZoom:1.1};
const busy=(j:Job)=>['queued','running','exporting'].includes(j.status);
const withZooms=(layout:StackLayout|null,zooms:[number,number][])=>layout?{...layout,zooms}:null;
const exportUrl=(j:Job,c:Clip)=>`/api/jobs/${j.id}/export/${c.id}?v=${encodeURIComponent(j.exports.find(e=>e.clipId===c.id)?.createdAt||'')}`;
async function api<T>(url:string,init?:RequestInit):Promise<T>{const r=await fetch(url,{...init,headers:{'Content-Type':'application/json',...init?.headers}});const text=await r.text();let d;try{d=JSON.parse(text);}catch{throw new Error(r.status===404?'The app server is running an older version without this feature. Restart it (stop it and run npm start), then try again.':`The app server sent an unexpected reply (HTTP ${r.status}).`);}if(!r.ok)throw new Error(d.error||`Request failed (${r.status})`);return d;}
const upsert=(items:Job[],job:Job)=>[job,...items.filter(j=>j.id!==job.id)].sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
function Label({children}:React.PropsWithChildren){return <span className="field-label">{children}</span>;}
const SPEECH_MODELS=[['large-v3-turbo','Best accuracy · slower'],['small.en','Fast · English'],['small','Fast · any language'],['medium.en','Balanced · English'],['medium','Balanced · any language']];
function SpeechModelSelect({value,cached,onChange}:{value:string;cached:string[];onChange:(v:string)=>void}){return <select aria-label="Speech model" value={value} onChange={e=>onChange(e.target.value)}><SelectValueButton/>{SPEECH_MODELS.map(([id,name])=><option key={id} value={id}>{name}{cached.includes(id)?' · ready':id==='large-v3-turbo'?' · 1.6 GB download':''}</option>)}</select>;}
function StylePicker({value,onChange,styles}:{value:string;onChange:(v:string)=>void;styles:string[]}){const names:Record<string,string>={clean:'Clean captions',creator:'Creator pop',focus:'Focus / terminal',editorial:'Editorial captions',reaction:'Reaction captions',impact:'Impact captions',podcast:'Podcast emphasis',explain:'Explainer',story:'Story captions',gaming:'Reaction hits'};return <select aria-label="Caption style" value={value} onChange={e=>onChange(e.target.value)}><SelectValueButton/>{styles.map(s=><option key={s} value={s}>{names[s]||s}</option>)}</select>;}
/** The edit style used for the last new project, if it still exists. */
function lastTemplate(templates:EditTemplate[]){let id='';try{id=localStorage.getItem('shotframe-last-template')||'';}catch{/* storage can be blocked */}return templates.find(t=>t.id===id)||null;}
function TemplateGallery({value,onChange,templates,compact=false,heading=true}:{value:Partial<Settings>;onChange:(v:Partial<Settings>)=>void;templates:EditTemplate[];compact?:boolean;heading?:boolean}){const selected=templates.find(t=>t.id===value.editTemplate),changes=templateChanges(value,selected);useEffect(()=>{if(selected)saveTweaks(selected.id,value,selected);},[value,selected]);return <section className={`template-section ${compact?'compact':''}`} aria-label="Edit templates">{heading&&<div className="template-heading"><div><h3>Choose your edit</h3><p>A full editing direction. Adjust the details below.</p></div><span>{selected?.name||'Custom edit'}</span></div>}{selected&&changes.length>0&&<p className="template-custom" role="status">{selected.name} · {changes.length} {changes.length===1?'setting':'settings'} changed by you · remembered for next time<button type="button" className="text-button" title={`Changed: ${changes.join(', ')}`} onClick={()=>onChange(withTemplate(value,selected,{remember:false}))}>Reset to template</button></p>}{[templates.filter(t=>t.group!=='meme'),templates.filter(t=>t.group==='meme')].filter(list=>list.length).map((list,g)=><div key={g} className={g?'template-group meme-group':'template-group'}>{g>0&&<div className="template-group-heading"><h4>Meme edits</h4><p>These pick their own moments: short reveals and punchlines, found on the stream and edited in that format.</p></div>}<div className="template-grid">{list.map(t=><button type="button" key={t.id} aria-pressed={value.editTemplate===t.id} aria-label={`Choose ${t.name} template`} className={`template-card ${value.editTemplate===t.id?'selected':''}`} style={{'--template-accent':t.accent} as CSSProperties} onClick={()=>onChange(withTemplate(value,t))}><span className={`template-art art-${t.id} has-poster`}>{t.reference?.available?<img src={t.reference.posterUrl} alt={`${t.name} original reference frame`} loading="lazy"/>:<TemplateMock template={t}/>}<span className="sample-card-badge">{t.reference?.available?'Original reference':'Layout preview'}</span></span><span className="template-name">{t.name}{value.editTemplate===t.id&&<Check size={14}/>}</span><small>{t.category}</small>{t.moment&&<small className="template-moment">Finds {t.moment.play[0]}–{t.moment.play[1]} s {t.moment.label.toLowerCase()}s</small>}</button>)}</div></div>)}{selected&&<div className="template-description"><p>{selected.description}{selected.requiresCompilation&&<strong> Requires a multi-clip compilation.</strong>}{selected.moment?.about&&<strong> {selected.moment.about}</strong>}{selected.referenceUrl&&<a className="reference-link" href={selected.referenceUrl} target="_blank" rel="noreferrer">View reference</a>}</p><details onToggle={e=>{if(!e.currentTarget.open)e.currentTarget.querySelectorAll('video').forEach(v=>v.pause());}}><summary>Watch sample edit & timing</summary><TemplatePreview key={selected.id} template={selected}/></details></div>}</section>;}
function MotionControls({value,onChange}:{value:Partial<Settings>;onChange:(v:Partial<Settings>)=>void}){return <div className="motion-controls"><label><Label>Export format</Label><select aria-label="Export format" value={String(value.outputFormat||'shorts')} onChange={e=>onChange({...value,outputFormat:e.target.value})}><SelectValueButton/><option value="shorts">Shorts · 1080 × 1920</option><option value="video">Video · 1920 × 1080</option></select></label><label><Label>Visual accents</Label><select aria-label="Visual accents" value={String(value.vfx||'none')} onChange={e=>onChange({...value,vfx:e.target.value})}><SelectValueButton/><option value="none">Off</option><option value="accent">Accent frame bursts</option><option value="reaction">Reaction rays & frame bursts</option></select></label><label><Label>Sound accents · stay clear over voice</Label><select aria-label="Sound accents" value={String(value.soundEffects||'off')} onChange={e=>onChange({...value,soundEffects:e.target.value})}><SelectValueButton/><option value="off">Off</option><option value="soft">Soft pops</option><option value="impact">Low impact hits</option></select></label><label><Label>Sound accent level · dBFS peak</Label><input aria-label="Sound accent level" type="number" min="-40" max="-20" value={Number(value.soundVolume??-27)} onChange={e=>onChange({...value,soundVolume:e.target.valueAsNumber})}/></label><label><Label>Framing</Label><select aria-label="Framing" value={String(value.framing||'center')} onChange={e=>onChange({...value,framing:e.target.value,faceTrack:e.target.value==='face'})}><SelectValueButton/><option value="center">Center crop</option><option value="face">Follow a face · center fallback</option><option value="fit">Full frame · blurred fill</option><option value="editorial">White editorial canvas</option><option value="stack">Facecam on top · gameplay below</option></select></label><label><Label>Motion intensity</Label><select aria-label="Motion intensity" value={String(value.motionIntensity||'balanced')} onChange={e=>onChange({...value,motionIntensity:e.target.value})}><SelectValueButton/><option value="off">Off · no caption pops or zooms</option><option value="subtle">Subtle · fades and slow zoom</option><option value="balanced">Balanced · soft emphasis</option><option value="punchy">Punchy · bold word hits</option></select></label><label className="check-option"><SwitchInput checked={!!value.punchIn} onChange={e=>onChange({...value,punchIn:e.target.checked})}/>Rhythmic punch-ins</label>{!!value.punchIn&&value.motionIntensity!=='off'&&<div className="trim-fields"><label><Label>Change every (seconds)</Label><input aria-label="Zoom rhythm seconds" type="number" step="0.1" min="1.5" max="8" value={Number(value.punchInterval||2.8)} onChange={e=>onChange({...value,punchInterval:e.target.valueAsNumber})}/></label><label><Label>Zoom amount</Label><select aria-label="Zoom amount" value={Number(value.punchZoom||1.08)} onChange={e=>onChange({...value,punchZoom:Number(e.target.value)})}><SelectValueButton/>{[1.04,1.05,1.06,1.08,1.1,1.12,1.15,1.2].map(n=><option key={n} value={n}>{Math.round((n-1)*100)}%</option>)}</select></label></div>}<label className="check-option"><SwitchInput checked={!!value.progressBar} onChange={e=>onChange({...value,progressBar:e.target.checked})}/>Show progress bar</label><label><Label>Pause threshold (seconds)</Label><input aria-label="Pause threshold seconds" type="number" min="0.2" max="2" step="0.05" value={value.threshold??.6} onChange={e=>onChange({...value,threshold:e.target.valueAsNumber})}/></label></div>;}
function TypographyControls({value,onChange,fonts}:{value:Partial<Settings>;onChange:(v:Partial<Settings>)=>void;fonts:Health['fonts']}){return <div className="typography-controls"><label><Label>Caption reveal</Label><select aria-label="Caption reveal" value={String(value.captionReveal||'progressive')} onChange={e=>onChange({...value,captionReveal:e.target.value})}><SelectValueButton/><option value="progressive">Build the phrase as spoken</option><option value="word">One word at a time</option><option value="phrase">Whole phrase · active word highlight</option></select></label><label><Label>Caption timing · milliseconds (+ later)</Label><input aria-label="Caption timing offset" type="number" min="-1500" max="1500" step="10" value={Number(value.captionOffsetMs||0)} onChange={e=>onChange({...value,captionOffsetMs:e.target.valueAsNumber})}/></label><label><Label>Caption font</Label><select aria-label="Caption font" value={String(value.font||'auto')} onChange={e=>onChange({...value,font:e.target.value})}><SelectValueButton/><option value="auto">Style default</option>{fonts.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</select></label><label><Label>Caption position</Label><select aria-label="Caption position" value={String(value.captionPosition||'lower')} onChange={e=>onChange({...value,captionPosition:e.target.value})}><SelectValueButton/><option value="lower">Lower · above app controls</option><option value="center">Center</option><option value="upper">Upper middle</option><option value="seam">Under the facecam card</option></select></label><label className="color-field"><Label>Highlight color</Label><input aria-label="Highlight color" type="color" value={value.accentColor&&value.accentColor!=='auto'?String(value.accentColor):'#8ee5bc'} onChange={e=>onChange({...value,accentColor:e.target.value})}/></label><label className="check-option"><SwitchInput checked={!!value.hookEnabled} onChange={e=>onChange({...value,hookEnabled:e.target.checked})}/>On-video title</label>{!!value.hookEnabled&&<label><Label>Title display</Label><select aria-label="On-video title display" value={String(value.titleMode||'opening')} onChange={e=>onChange({...value,titleMode:e.target.value})}><SelectValueButton/><option value="opening">Opening seconds</option><option value="persistent">Entire clip</option></select></label>}{!!value.hookEnabled&&value.titleMode!=='persistent'&&<label><Label>Hook duration · seconds</Label><input aria-label="Hook duration seconds" type="number" min="1" max="5" step="0.1" value={Number(value.hookDuration||2.8)} onChange={e=>onChange({...value,hookDuration:e.target.valueAsNumber})}/></label>}</div>;}

const DEFAULT_STUDIO_FUNCTIONS: Record<string,{id:string;name:string;badge:string;desc:string;enabled:boolean}> = {
  multiPlatform: {
    id: 'multiPlatform',
    name: 'Multi-Platform Distribution',
    badge: 'Distribution',
    desc: 'Simultaneously format, schedule, and push clips across YouTube Shorts, TikTok, and Instagram Reels.',
    enabled: true
  },
  multiSpeaker: {
    id: 'multiSpeaker',
    name: 'Multi-Speaker Diarization',
    badge: 'AI Audio',
    desc: 'Detects distinct speakers in podcasts and group calls to automatically frame active speakers or build 2-up split screens.',
    enabled: false
  },
  liveClipThat: {
    id: 'liveClipThat',
    name: 'Live Stream "Clip That" Hotkey',
    badge: 'Hardware / Webhook',
    desc: 'Instantly captures and auto-renders the last 60 seconds with a Stream Deck or keyboard shortcut (Ctrl+Alt+C).',
    enabled: true
  },
  smartBroll: {
    id: 'smartBroll',
    name: 'Smart B-Roll & Meme Inserter',
    badge: 'Retention',
    desc: 'Identifies contextual keywords and sentiment to automatically overlay relevant stock footage and meme GIFs.',
    enabled: false
  },
  customFontStudio: {
    id: 'customFontStudio',
    name: 'Kinetic Caption & Custom Font Studio',
    badge: 'Branding',
    desc: 'Upload custom .ttf brand typography and customize word-bounce physics with real-time preview.',
    enabled: true
  },
  deadAirTrimmer: {
    id: 'deadAirTrimmer',
    name: 'Aggressive Dead-Air Trimmer',
    badge: 'Pacing',
    desc: 'Automatically cuts pauses over 0.25s and trims filler syllables (uh, um) for hyper-retention pacing.',
    enabled: true
  }
};


export default function App(){
 const [theme,setTheme]=useState<'light'|'dark'>(()=>{try{const saved=localStorage.getItem('shotframe-theme');if(saved==='dark'||saved==='light')return saved;}catch{}return 'dark';});
 useEffect(()=>{document.documentElement.setAttribute('data-theme',theme);try{localStorage.setItem('shotframe-theme',theme);}catch{}},[theme]);
 const [activeAutomationCount,setActiveAutomationCount]=useState(0);
 useEffect(()=>{
  const syncRange=(el:Element|null)=>{
   if(el instanceof HTMLInputElement&&el.type==='range'){
    const min=Number(el.min)||0,max=Number(el.max)||100,val=Number(el.value)||0;
    const pct=max>min?Math.max(0,Math.min(100,((val-min)/(max-min))*100)):0;
    el.style.setProperty('--slider-progress',`${pct}%`);
    el.style.setProperty('--control-value',String(val));
    el.style.setProperty('--attr-min',String(min));
    el.style.setProperty('--attr-max',String(max));
   }
  };
  const onInput=(e:Event)=>syncRange(e.target as Element);
  const updateAll=()=>{document.querySelectorAll<HTMLInputElement>('input[type="range"]').forEach(syncRange);};
  updateAll();
  window.addEventListener('input',onInput,true);
  window.addEventListener('change',onInput,true);
  window.addEventListener('pointerdown',onInput,true);
  const obs=new MutationObserver(updateAll);
  obs.observe(document.body,{childList:true,subtree:true});
  return()=>{
   window.removeEventListener('input',onInput,true);
   window.removeEventListener('change',onInput,true);
   window.removeEventListener('pointerdown',onInput,true);
   obs.disconnect();
  };
 },[]);
 const toggleTheme=()=>setTheme(t=>t==='dark'?'light':'dark');
 const [studioFunctions,setStudioFunctions]=useState<Record<string,StudioFunction>>(()=>{try{const saved=localStorage.getItem('shotframe-functions');if(saved)return {...DEFAULT_STUDIO_FUNCTIONS,...JSON.parse(saved)};}catch{}return DEFAULT_STUDIO_FUNCTIONS;});
 const [showFunctionsModal,setShowFunctionsModal]=useState(false);
 const [showSettingsModal,setShowSettingsModal]=useState(false);
 const [settingsTab,setSettingsTab]=useState<SettingsTab>('transcribe');
 const [updaterStatus,setUpdaterStatus]=useState<UpdaterStatus|null>(null);
 const [deferredInstallPrompt,setDeferredInstallPrompt]=useState<BeforeInstallPromptEventLike|null>(null);
 const initialBootIdRef=useRef<string|null>(null);
 const [restartingNotice,setRestartingNotice]=useState('');
 const [showProjectsMenu,setShowProjectsMenu]=useState(false);
 const [initialEditPostId,setInitialEditPostId]=useState<string|null>(null);
 const toggleFunction=(id:string)=>{setStudioFunctions((prev:Record<string,StudioFunction>)=>{const next={...prev,[id]:{...prev[id],enabled:!prev[id].enabled}};try{localStorage.setItem('shotframe-functions',JSON.stringify(next));}catch{}return next;});};
 const [jobs,setJobs]=useState<Job[]>([]),[activeId,setActiveId]=useState<string|null>(localStorage.getItem('shotframe-job')),[health,setHealth]=useState<Health|null>(null),[error,setError]=useState(''),[connected,setConnected]=useState(true),[url,setUrl]=useState(''),[settings,setSettings]=useState<Settings>(defaults),[creating,setCreating]=useState(false),[uploadProgress,setUploadProgress]=useState<number|null>(null),[advanced,setAdvanced]=useState(false),[dragging,setDragging]=useState(false),[file,setFile]=useState<File|null>(null),[editor,setEditor]=useState<Clip|null>(null),[posting,setPosting]=useState<Pick<Clip,'id'|'title'|'settings'>|null>(null),[saving,setSaving]=useState(false),[batchTemplate,setBatchTemplate]=useState('impact'),[screen,setScreen]=useState('editor'),[compilationTitle,setCompilationTitle]=useState(''),[creationStep,setCreationStep]=useState<1|2|3>(1);
 const [manualClipId,setManualClipId]=useState<string|null>(null);const [navbarStudioSlot,setNavbarStudioSlot]=useState<HTMLDivElement|null>(null);
 useEffect(()=>{fetch('/api/automations').then(r=>r.ok?r.json():[]).then(list=>{if(Array.isArray(list))setActiveAutomationCount(list.filter((a:{enabled?:boolean})=>a?.enabled).length);}).catch(()=>{});},[screen]);
 const [aspectChoice,setAspectChoice]=useState<'shorts'|'video'|'square'>('shorts');
 const [targetSecondsChoice,setTargetSecondsChoice]=useState<number>(60);
 const [categoryChoice,setCategoryChoice]=useState<string>('all');
 const [customCategoryText,setCustomCategoryText]=useState<string>('');
 const [includeStreamSummary,setIncludeStreamSummary]=useState<boolean>(true);
 const inputRef=useRef<HTMLInputElement>(null),xhrRef=useRef<XMLHttpRequest|null>(null);const job=jobs.find(j=>j.id===activeId);
 const [pendingClip,setPendingClip]=useState<{jobId:string;clipId:string}|null>(null);
 useEffect(()=>{if(!pendingClip||job?.id!==pendingClip.jobId)return;const c=job.clips.find(x=>x.id===pendingClip.clipId);if(c)setEditor(c);setPendingClip(null);},[pendingClip,job]);
 const [confirmDelete,setConfirmDelete]=useState<string|null>(null),[deleting,setDeleting]=useState(false);
 const [queueing,setQueueing]=useState(false),[notice,setNotice]=useState('');
 const [fixingIds,setFixingIds]=useState<Set<string>>(new Set());
 useEffect(()=>{if(!job||fixingIds.size===0)return;if(!busy(job)){setFixingIds(prev=>{const next=new Set<string>();for(const id of prev){const cl=job.clips.find(c=>c.id===id);if(cl?.dirty||!job.exports.some(e=>e.clipId===id))next.add(id);}return next;});}},[job]);
 useEffect(()=>{if(job)setBatchTemplate(projectTemplate(job));setNotice('');},[job?.id,job?.exports.length]);
 const refresh=async()=>{const list=await api<Job[]>('/api/jobs');setJobs(list);return list;};
 useEffect(()=>{try{const saved=localStorage.getItem('shotframe-studio-settings');if(saved)setSettings(s=>({...s,...JSON.parse(saved)}));}catch{}Promise.all([api<Health>('/api/health'),api<Job[]>('/api/jobs')]).then(([h,list])=>{setHealth(h);if(h.bootId&&!initialBootIdRef.current)initialBootIdRef.current=h.bootId;setJobs(list);const last=lastTemplate(h.templates||[])||h.templates?.find(t=>t.id==='context-hit');setSettings(s=>({...s,...(last?.settings||{}),editTemplate:last?.id||'context-hit',model:h.cachedModels.includes('large-v3-turbo')?'large-v3-turbo':h.cachedModels.includes('small.en')?'small.en':s.model}));if(activeId&&!list.some(j=>j.id===activeId))setActiveId(null);}).catch(e=>{setConnected(false);setError(e.message);});},[]);
 useEffect(()=>{
  const onBip=(e:Event)=>{e.preventDefault();setDeferredInstallPrompt(e as BeforeInstallPromptEventLike);};
  const onOpenUpdates=()=>{setSettingsTab('updates');setShowSettingsModal(true);};
  window.addEventListener('beforeinstallprompt',onBip);
  window.addEventListener('shotframe:open-updates',onOpenUpdates);
  const es=new EventSource('/api/updater/events');
  es.addEventListener('status',e=>{try{const st=JSON.parse((e as MessageEvent).data) as UpdaterStatus;setUpdaterStatus(st);if(!initialBootIdRef.current&&st.bootId)initialBootIdRef.current=st.bootId;if(st.state==='restarting')setRestartingNotice('Applying update & restarting ShotFrame…');}catch{}});
  es.addEventListener('reload',()=>{setRestartingNotice('Updated UI ready — refreshing…');setTimeout(()=>window.location.reload(),600);});
  return()=>{window.removeEventListener('beforeinstallprompt',onBip);window.removeEventListener('shotframe:open-updates',onOpenUpdates);es.close();};
 },[]);
 useEffect(()=>{
  if(updaterStatus?.state!=='restarting')return;
  const baseline=initialBootIdRef.current;
  const poll=window.setInterval(async()=>{
   try{
    const r=await fetch('/api/health');
    if(!r.ok)return;
    const h=await r.json() as Health;
    if(h.bootId&&(!baseline||h.bootId!==baseline)){
     window.clearInterval(poll);
     window.location.reload();
    }
   }catch{}
  },550);
  return()=>window.clearInterval(poll);
 },[updaterStatus?.state]);
 useEffect(()=>{
  const jsUrl=health?.studioEngine?.jsUrl;
  const wasmUrl=health?.studioEngine?.wasmUrl;
  if(!health?.studioEngine?.ready||!jsUrl||!wasmUrl)return;
  const navConn=(navigator as {connection?:{saveData?:boolean}}).connection;
  if(navConn?.saveData)return;
  let cancelled=false;
  const warm=()=>{
   if(cancelled)return;
   fetch(jsUrl,{mode:'cors',credentials:'same-origin'}).then(r=>r.text()).catch(()=>{});
   fetch(wasmUrl,{mode:'cors',credentials:'same-origin'}).then(r=>r.arrayBuffer()).catch(()=>{});
  };
  const win=window as Window&{requestIdleCallback?:(cb:()=>void,opts?:{timeout:number})=>number;cancelIdleCallback?:(id:number)=>void};
  if(typeof win.requestIdleCallback==='function'){
   const id=win.requestIdleCallback(warm,{timeout:2500});
   return()=>{cancelled=true;win.cancelIdleCallback?.(id);};
  }
  const timer=window.setTimeout(warm,1200);
  return()=>{cancelled=true;window.clearTimeout(timer);};
 },[health?.studioEngine?.ready,health?.studioEngine?.jsUrl,health?.studioEngine?.wasmUrl]);
 useEffect(()=>{if(!activeId){localStorage.removeItem('shotframe-job');return;}localStorage.setItem('shotframe-job',activeId);const es=new EventSource(`/api/jobs/${activeId}/events`);es.addEventListener('job',e=>{setJobs(old=>upsert(old,JSON.parse((e as MessageEvent).data)));setConnected(true);});es.onopen=()=>setConnected(true);es.onerror=()=>setConnected(false);return()=>es.close();},[activeId]);
 useEffect(()=>{if(!jobs.some(busy))return;const t=setInterval(()=>refresh().catch(()=>setConnected(false)),5000);return()=>clearInterval(t);},[jobs.some(busy)]);
 function select(j:Job){setScreen('editor');setActiveId(j.id);setError('');setEditor(null);}
 function start(e?:React.FormEvent){e?.preventDefault();if(creating)return;try{localStorage.setItem('shotframe-last-template',String(settings.editTemplate));}catch{/* remembering the style is optional */}if(file)upload(file);else if(url.trim())importLink();else setError('Paste a YouTube, Twitch, Kick, TikTok, Instagram or Facebook link, or choose a video file first.');}
 function getEffectiveOptions(){return {...settings,outputFormat:aspectChoice==='video'?'video':'shorts',targetDuration:targetSecondsChoice,categoryFocus:categoryChoice==='custom'?customCategoryText:categoryChoice,generateSummary:includeStreamSummary};}
 async function importLink(){setCreating(true);setError('');try{const opts=getEffectiveOptions();const j=await api<Job>('/api/jobs',{method:'POST',body:JSON.stringify({url:url.trim(),options:opts})});setJobs(old=>upsert(old,j));select(j);}catch(e){setError((e as Error).message);}finally{setCreating(false);}}
 async function upload(file?:File){if(!file||creating)return;setCreating(true);setError('');setUploadProgress(0);const form=new FormData();form.append('options',JSON.stringify(getEffectiveOptions()));form.append('video',file);try{const j=await new Promise<Job>((resolve,reject)=>{const xhr=new XMLHttpRequest();xhrRef.current=xhr;xhr.open('POST','/api/jobs/upload');xhr.upload.onprogress=e=>{if(e.lengthComputable)setUploadProgress(Math.round(e.loaded/e.total*100));};xhr.onload=()=>{try{const d=JSON.parse(xhr.responseText);xhr.status<300?resolve(d):reject(new Error(d.error));}catch{reject(new Error('Upload did not complete. Try again.'));}};xhr.onerror=()=>reject(new Error('Upload connection failed.'));xhr.onabort=()=>reject(new Error('Upload cancelled.'));xhr.send(form);});setJobs(old=>upsert(old,j));setFile(null);select(j);}catch(e){setError((e as Error).message);}finally{setCreating(false);setUploadProgress(null);xhrRef.current=null;if(inputRef.current)inputRef.current.value='';}}
 async function removeProject(id:string){setDeleting(true);setError('');try{if(activeId===id){setActiveId(null);setEditor(null);await new Promise(r=>setTimeout(r,400));}await api(`/api/jobs/${id}`,{method:'DELETE'});setJobs(old=>old.filter(j=>j.id!==id));if(activeId===id){setActiveId(null);setEditor(null);}setConfirmDelete(null);}catch(e){setError(e instanceof Error?e.message:String(e));}finally{setDeleting(false);}}
 async function action(path:string,body?:unknown){setError('');try{const updated=await api<Job>(path,{method:'POST',body:JSON.stringify(body||{})});if(updated.id)setJobs(old=>upsert(old,updated));else await refresh();}catch(e){setError((e as Error).message);}}
 async function addAllToCalendar(ready:Clip[]){if(!job)return;setQueueing(true);setError('');setNotice('');let added=0,updated=0,posted=0;const failed:string[]=[];for(const c of ready){try{const r=await api<{existing?:string}>('/api/posting/export',{method:'POST',body:JSON.stringify({jobId:job.id,clipId:c.id,format:(c.settings?.outputFormat||job.options.outputFormat)==='video'?'video':'shorts',timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone,settings:{privacy:'private',madeForKids:false}})});if(r.existing==='posted')posted++;else if(r.existing)updated++;else added++;}catch(e){failed.push(`${c.title}: ${(e as Error).message}`);}}setQueueing(false);const parts=[added&&`${added} ${added===1?'clip':'clips'} added as private drafts`,updated&&`${updated} already in the calendar (kept, newest video used)`,posted&&`${posted} already posted, skipped`].filter(Boolean);if(parts.length)setNotice(`${parts.join(' · ')}. Set times or upload from the Posting calendar.`);if(failed.length)setError(failed.join(' · '));}
 async function keep(c:Clip){if(!job)return;try{await api(`/api/jobs/${job.id}/clips/${c.id}`,{method:'PATCH',body:JSON.stringify({kept:!c.kept})});await refresh();}catch(e){setError((e as Error).message);}}
 async function saveClip(patch:unknown,exportNow:boolean){if(!job||!editor)return;setSaving(true);setError('');try{await api(`/api/jobs/${job.id}/clips/${editor.id}`,{method:'PATCH',body:JSON.stringify(patch)});setEditor(null);if(exportNow)await action(`/api/jobs/${job.id}/export`,{clipIds:[editor.id]});await refresh();}catch(e){setError((e as Error).message);throw e;}finally{setSaving(false);}}
 async function autoFixClip(c:Clip){
  if(!job)return;
  setFixingIds(prev=>new Set([...prev,c.id]));
  setError('');
  try{
    const res=await api<{clip?:Clip;job?:Job}>(`/api/jobs/${job.id}/clips/${c.id}/fix`,{method:'POST'});
    if(res?.job)setJobs(old=>upsert(old,res.job!));
    else await refresh();
  }catch{
    try{
      const spoken=(c.words||[]).filter(w=>w.end>c.start&&w.start<c.end).sort((a,b)=>a.start-b.start);
      const patch:Record<string,any>={};
      if(spoken.length&&(spoken[0].start-c.start>1.8))patch.start=Math.max(0,Number((spoken[0].start-0.25).toFixed(2)));
      const curStart=patch.start??c.start,curLen=(patch.end??c.end)-curStart;
      if(curLen>60)patch.end=Number((curStart+58.5).toFixed(2));
      if(Object.keys(patch).length>0)await api(`/api/jobs/${job.id}/clips/${c.id}`,{method:'PATCH',body:JSON.stringify(patch)});
      await action(`/api/jobs/${job.id}/export`,{clipIds:[c.id]});
    }catch(e){setError((e as Error).message);}
  }finally{await refresh().catch(()=>{});}
 }
 async function autoFixAll(){
  if(!job)return;
  const fixable=job.clips.filter(c=>readiness(c,job,job.exports.find(e=>e.clipId===c.id)).failed>0);
  if(!fixable.length)return;
  setFixingIds(new Set(fixable.map(c=>c.id)));
  setError('');
  try{
    const res=await api<Job>(`/api/jobs/${job.id}/fix`,{method:'POST'});
    if(res)setJobs(old=>upsert(old,res));
    else await refresh();
  }catch{
    for(const c of fixable)await autoFixClip(c).catch(()=>{});
  }
 }
 const kept=job?.clips.filter(c=>c.kept)||[],downloads=job?downloadableIds(job):[];
 // New project: meme edits pick their own kind of moment; the start bar says exactly what will happen.
 const templates=health?.templates||[],chosen=templates.find(t=>t.id===settings.editTemplate),moment=chosen?.moment,kind=chosen?.group==='meme'?'meme':'standard';
 const kindTemplates=templates.filter(t=>(t.group==='meme')===(kind==='meme')),many=settings.count==='auto'?'the best':`up to ${settings.count}`;
 const plan=moment?`Finds ${many} ${moment.label.toLowerCase()}s (${moment.play[0]}–${moment.play[1]} s each) and edits every one as ${chosen?.name}${health?.providers.judge&&settings.picker==='heuristic'?` · AI picks the best of up to 30 candidates`:''}`:`Finds ${many} moments (about a minute each) and edits them as ${chosen?.name||'a custom edit'}`;
 function chooseKind(k:'meme'|'standard'){if(k===kind)return;const list=templates.filter(t=>(t.group==='meme')===(k==='meme')),next=list.find(t=>t.id===lastTemplate(list)?.id)||list[0];if(next)setSettings({...settings,...withTemplate(settings,next)});}
 async function openClip(id:string){if(!job)return;const list=await refresh();const c=list.find(j=>j.id===job.id)?.clips.find(x=>x.id===id);if(c)setEditor(c);}
 return <div className={`sf-app-root ${screen === 'manual-editor' ? 'is-studio-root' : ''}`}>
   <Navbar
      screen={screen}
      setScreen={s => { setScreen(s); setEditor(null); }}
      hasActiveJob={!!job}
      onNewProject={() => { setScreen('editor'); setActiveId(null); setEditor(null); setError(''); }}
      jobs={jobs}
      activeId={activeId}
      onSelectJob={j => { select(j); }}
      onDeleteJob={id => removeProject(id)}
      isJobBusy={busy}
      onOpenSettings={() => { setSettingsTab('transcribe'); setShowSettingsModal(true); }}
      onOpenUpdates={() => { setSettingsTab('updates'); setShowSettingsModal(true); }}
      updateAvailable={Boolean(updaterStatus?.updateAvailable ?? health?.updateAvailable)}
      updaterState={updaterStatus?.state || health?.updaterState || 'idle'}
      onOpenFunctions={() => setShowFunctionsModal(true)}
      theme={theme}
      onToggleTheme={toggleTheme}
      activeAutomationCount={activeAutomationCount}
      youtubeConnected={Boolean((health as (Health & { youtube?: { connected?: boolean } }) | null)?.youtube?.connected)}
      studioSlotRef={screen === 'manual-editor' ? setNavbarStudioSlot : undefined}
    />
   <div className={`sf-workspace-frame ${screen !== 'editor' || !job ? 'is-fullbleed' : ''} ${screen === 'manual-editor' ? 'is-studio-frame' : ''}`}><div className="main-shell"><main className={screen === 'manual-editor' ? 'sf-nle-main' : ''}>{error&&<div className="error-banner" role="alert"><CircleAlert size={19}/><span>{error}</span><button aria-label="Dismiss error" onClick={()=>setError('')}><X size={17}/></button></div>}
    {screen==='manual-editor'?<ManualEditorPage job={job||(jobs[0]||null)} jobs={jobs} initialClipId={manualClipId} captionTemplates={health?.captionTemplates} theme={theme} toolbarPortalTarget={navbarStudioSlot} onBack={()=>setScreen('editor')} onOpenClip={(jobId,clipId)=>{setPendingClip({jobId,clipId});setScreen('editor');setActiveId(jobId);}} onSelectJob={jobId=>setActiveId(jobId)} onJobUpdated={updated=>setJobs(old=>upsert(old,updated))} onOpenPosting={()=>setScreen('posting')} onExport={()=>{action(`/api/jobs/${job?.id||jobs[0]?.id}/export`,{clipIds:(job?.clips||[]).map(c=>c.id)}).catch(()=>{});setScreen('editor');}}/>:screen==='posting'?<PostingPage jobs={jobs} onConnect={()=>setScreen('automation')} onOpenClip={(jobId,clipId)=>{setPendingClip({jobId,clipId});setScreen('editor');setActiveId(jobId);}} initialEditPostId={initialEditPostId} onClearInitialEditPost={()=>setInitialEditPostId(null)}/>:screen==='automation'?<AutomationPage templates={health?.templates||[]} cachedModels={health?.cachedModels||[]} onOpenJob={id=>{setScreen('editor');setActiveId(id);refresh();}} onOpenClip={(jobId,clipId)=>{setPendingClip({jobId,clipId});setScreen('editor');setActiveId(jobId);}} onEditPost={postId=>{setInitialEditPostId(postId);setScreen('posting');}}/>:!job?<section className="sf-hero-container">
      <div className="sf-hero-card">
        <div className="home-heading">
          <span className="section-kicker"><Sparkles size={14} aria-hidden="true" /> ShotFrame AI &amp; Studio Suite</span>
          <h1 className="sf-hero-title">
            What are we clipping today?
          </h1>
          <p className="sf-hero-sub">
            Paste a stream link or drop local footage for automatic moment detection, live speech captions, split-cam framing, and full multi-track Studio editing.
          </p>
        </div>

        <form 
          style={{width:'100%'}} 
          onSubmit={e=>{
            e.preventDefault();
            if(url.trim() || file) start(e);
          }}
        >
          <div className="sf-search-box">
            <Search size={17} aria-hidden="true" />
            <input
              aria-label="Stream or video URL"
              type="text"
              placeholder="Paste a YouTube, Twitch, Kick, TikTok, Instagram, or Facebook link"
              value={url}
              onChange={e=>setUrl(e.target.value)}
            />
            <div className="sf-platform-icons" aria-hidden="true">
              <span className="sf-platform-glyph youtube" title="YouTube"><Play size={11}/></span>
              <span className="sf-platform-glyph tiktok" title="TikTok"><Music2 size={11}/></span>
              <span className="sf-platform-glyph instagram" title="Instagram"><Camera size={11}/></span>
              <span className="sf-platform-glyph facebook" title="Facebook"><Share2 size={11}/></span>
            </div>
          </div>

          <div
            role="button"
            tabIndex={0}
            className={`dropzone ${dragging?'dragging':''}`}
            style={{marginTop:'14px'}}
            onDragOver={e=>{e.preventDefault();setDragging(true);}}
            onDragLeave={()=>setDragging(false)}
            onDrop={e=>{
              e.preventDefault();
              setDragging(false);
              if(e.dataTransfer.files[0]) setFile(e.dataTransfer.files[0]);
            }}
            onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();inputRef.current?.click();}}}
            onClick={()=>inputRef.current?.click()}
          >
            <input
              ref={inputRef}
              type="file"
              accept="video/*"
              hidden
              onChange={e=>{if(e.target.files?.[0]) setFile(e.target.files[0]);}}
            />
            {file ? (
              <div className="chosen-file-card" style={{width:'100%'}}>
                <div className="chosen-file-meta">
                  <Check size={16} aria-hidden="true"/>
                  <strong className="chosen-file-name">{file.name}</strong>
                  <small>({(file.size/1024/1024).toFixed(1)} MB)</small>
                </div>
                <button
                  type="button"
                  className="icon-button"
                  aria-label="Remove chosen file"
                  onClick={e=>{e.stopPropagation();setFile(null);}}
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </div>
            ) : (
              <>
                <Upload size={20} aria-hidden="true" />
                <div>
                  <strong>Drop local stream or video file here, or click to browse</strong>
                  <small>MP4, MOV, MKV, WebM or M4V · stays strictly on this machine</small>
                </div>
              </>
            )}
          </div>

          {(url.trim() || file) && (
            <div className="sf-popout-config">
              <div className="popout-config-header">
                <Sparkles size={16} style={{ color: 'var(--accent-terracotta)' }} />
                <h3>Moment Discovery & Stream Summary Configuration</h3>
              </div>

              <div className="popout-config-grid">
                {/* 1. Aspect Ratio */}
                <div className="popout-field">
                  <span className="popout-label">Aspect Ratio & Framing</span>
                  <div className="popout-pills-row">
                    <button
                      type="button"
                      className={`popout-pill-btn ${aspectChoice === 'shorts' ? 'active' : ''}`}
                      onClick={() => setAspectChoice('shorts')}
                      title="Vertical 9:16 format optimized for TikTok, YouTube Shorts, and Instagram Reels"
                    >
                      <Smartphone size={13} />
                      <span>9:16 Shorts</span>
                    </button>
                    <button
                      type="button"
                      className={`popout-pill-btn ${aspectChoice === 'video' ? 'active' : ''}`}
                      onClick={() => setAspectChoice('video')}
                      title="Horizontal 16:9 widescreen format optimized for standard YouTube and desktop playback"
                    >
                      <MonitorPlay size={13} />
                      <span>16:9 Wide</span>
                    </button>
                    <button
                      type="button"
                      className={`popout-pill-btn ${aspectChoice === 'square' ? 'active' : ''}`}
                      onClick={() => setAspectChoice('square')}
                      title="Square 1:1 format optimized for Instagram feed and social media posts"
                    >
                      <Square size={13} />
                      <span>1:1 Square</span>
                    </button>
                  </div>
                </div>

                {/* 2. Target Duration */}
                <div className="popout-field">
                  <span className="popout-label">Target Duration & Pacing</span>
                  <div className="popout-pills-row">
                    <button
                      type="button"
                      className={`popout-pill-btn ${targetSecondsChoice === 60 ? 'active' : ''}`}
                      onClick={() => setTargetSecondsChoice(60)}
                      title="Snappy 60-second clips for high viewer retention on TikTok and Shorts"
                    >
                      60s Shorts
                    </button>
                    <button
                      type="button"
                      className={`popout-pill-btn ${targetSecondsChoice === 90 ? 'active' : ''}`}
                      onClick={() => setTargetSecondsChoice(90)}
                      title="Extended 90-second clips providing complete story and conversational context"
                    >
                      90s Extended
                    </button>
                    <button
                      type="button"
                      className={`popout-pill-btn ${targetSecondsChoice === 180 ? 'active' : ''}`}
                      onClick={() => setTargetSecondsChoice(180)}
                      title="3-minute narrative clips ideal for detailed discussions and highlights"
                    >
                      3 Minutes
                    </button>
                    <button
                      type="button"
                      className={`popout-pill-btn ${targetSecondsChoice === 600 ? 'active' : ''}`}
                      onClick={() => setTargetSecondsChoice(600)}
                      title="10-minute longform stream recap video summarizing the entire broadcast"
                    >
                      10m Recap
                    </button>
                  </div>
                </div>

                {/* 3. Clip Count Selector */}
                <div className="popout-field">
                  <span className="popout-label">Clip Count (How Many Clips)</span>
                  <div className="popout-pills-row">
                    {[
                      { id: 'auto', label: 'Auto (Best)', hint: 'Automatically discover the highest-scoring moments across the stream' },
                      { id: 3, label: '3 Clips', hint: 'Generate top 3 punchy highlights' },
                      { id: 5, label: '5 Clips', hint: 'Generate top 5 standard clips' },
                      { id: 8, label: '8 Clips', hint: 'Generate top 8 comprehensive clips' },
                      { id: 12, label: '12 Clips', hint: 'Generate up to 12 maximum clips' }
                    ].map(item => (
                      <button
                        key={String(item.id)}
                        type="button"
                        className={`popout-pill-btn ${settings.count === item.id ? 'active' : ''}`}
                        onClick={() => setSettings(s => ({ ...s, count: item.id as any }))}
                        title={item.hint}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 4. Category Focus */}
                <div className="popout-field" style={{ gridColumn: '1 / -1' }}>
                  <span className="popout-label">Moment Category Focus</span>
                  <div className="popout-pills-row">
                    {[
                      { id: 'all', label: 'All Moments', hint: 'Balanced mix of comedy, hype reactions, and conversational highlights' },
                      { id: 'funny', label: 'Funny & Comedy', hint: 'Prioritizes jokes, laughter bursts, bloopers, and comedic failures' },
                      { id: 'highlight', label: 'High Energy', hint: 'Prioritizes volume spikes, loud shouting, screaming, and clutch moments' },
                      { id: 'clippable', label: 'Hooks & Stories', hint: 'Prioritizes intriguing opening hooks, questions, and narrative discussions' },
                      { id: 'gaming', label: 'Gaming Clutches', hint: 'Prioritizes victory moments, eliminations, and intense gaming action' },
                      { id: 'custom', label: 'Custom Focus...', hint: 'Specify your own custom prompt or keyword topic to isolate' }
                    ].map(cat => (
                      <button
                        key={cat.id}
                        type="button"
                        className={`popout-pill-btn ${categoryChoice === cat.id ? 'active' : ''}`}
                        onClick={() => setCategoryChoice(cat.id)}
                        title={cat.hint}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>
                  {categoryChoice === 'custom' && (
                    <input
                      type="text"
                      className="popout-custom-input"
                      placeholder="Type custom moment focus (e.g. boss fight, debate, funny reaction, rage quit)..."
                      value={customCategoryText}
                      onChange={e => setCustomCategoryText(e.target.value)}
                    />
                  )}
                </div>

                {/* 4. Stream Summary Toggle */}
                <div className="popout-field" style={{ gridColumn: '1 / -1' }}>
                  <label className="popout-summary-toggle" title="Automatically build a consolidated chronological stream recap alongside individual clips">
                    <SwitchInput
                      checked={includeStreamSummary}
                      onChange={e => setIncludeStreamSummary(e.target.checked)}
                    />
                    <span>Include consolidated <strong>Stream Summary recap</strong> video</span>
                  </label>
                </div>
              </div>
            </div>
          )}

          <button 
            type="submit" 
            className="btn btn-primary"
            style={{width:'100%', marginTop:'16px'}}
            disabled={creating || (!url.trim() && !file)}
            title="Analyze stream, discover clippable moments, transcribe words, and apply selected editing styles"
          >
            {creating ? <Loader2 size={18} className="spin"/> : (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                <Sparkles size={16} aria-hidden="true" />
                <span>Find Moments &amp; Start Clipping</span>
              </span>
            )}
          </button>

          <div className="sf-quick-pills">
            <button 
              type="button" 
              className={`sf-quick-pill ${settings.editTemplate==='cam-split'?'is-selected':''}`}
              onClick={()=>setSettings({...settings, editTemplate:'cam-split'})}
              title="Two-camera vertical split screen showing streamer facecam above gameplay"
            >
              Split Screen
            </button>
            <button 
              type="button" 
              className={`sf-quick-pill ${settings.editTemplate==='context-hit'?'is-selected':''}`}
              onClick={()=>setSettings({...settings, editTemplate:'context-hit'})}
              title="Centered kinetic subtitles highlighting spoken words in real time with high retention styling"
            >
              Dynamic Captions
            </button>
            <button 
              type="button" 
              className={`sf-quick-pill ${settings.editTemplate==='editorial'?'is-selected':''}`}
              onClick={()=>setSettings({...settings, editTemplate:'editorial'})}
              title="Clean documentary widescreen or vertical aesthetic with high-legibility captions"
            >
              Editorial Narrative
            </button>
          </div>
        </form>
      </div>
     </section>:
    <section className="workspace"><div className="project-heading"><div><div className="source-kind"><Film size={15} aria-hidden="true"/>{({youtube:'YouTube',twitch:'Twitch',kick:'Kick',facebook:'Facebook',instagram:'Instagram',tiktok:'TikTok'} as Record<string,string>)[job.source.type]?`${({youtube:'YouTube',twitch:'Twitch',kick:'Kick',facebook:'Facebook',instagram:'Instagram',tiktok:'TikTok'} as Record<string,string>)[job.source.type]} ${job.source.kind==='clip'?'clip':'import'}`:'Local video'}{job.remote?.live&&` · live stream, first ${formatTime(job.remote.duration)} as of ${new Date(job.remote.liveAt||'').toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})}`}{job.remote?.proxy&&' · moments render from 1080p'}{job.metadata&&` · ${formatTime(job.metadata.duration)}`}{job.source.section&&` · recorded section ${formatTime(job.source.section.start)}–${formatTime(job.source.section.end)}`}</div><h1>{job.title||'Preparing your video'}</h1>{!!job.people?.length&&<p className="people-line">Detected: {job.people.join(', ')}</p>}<p>{job.transcriptSummary?`${job.transcriptSummary.wordCount.toLocaleString()} words transcribed · ${job.transcriptSummary.language.toUpperCase()}${job.scan?.mode==='fast'?` · fast scan: ${Math.round(job.scan.coveredSeconds/60)} of ${Math.round(job.scan.duration/60)} min transcribed, more on demand`:''}`:'Your source stays in this local workspace.'}</p></div><div className="project-head-actions"><button type="button" className="btn btn-nle btn-sm" onClick={()=>{setManualClipId(job.clips[0]?.id||null);setScreen('manual-editor');}}><Film size={15} aria-hidden="true"/><span>Open in Studio</span></button><button type="button" className="btn btn-secondary btn-sm" onClick={()=>setActiveId(null)}><Plus size={15} aria-hidden="true"/><span>New project</span></button></div></div>
     {busy(job)&&<section className="processing-panel" role="status"><div className="processing-title"><Loader2 size={20} className="spin"/><strong>{job.message}</strong><span>{Math.round(job.progress*100)}%</span><button className="text-button" onClick={()=>action(`/api/jobs/${job.id}/cancel`)}>Cancel</button></div><div className="progress-track"><i style={{width:Math.max(1,job.progress*100)+'%'}}/></div><div className="stage-rail">{['import','transcribe','select','render'].map((s,i)=>{const order=['import','probe','audio','transcribe','select','render','export','complete'];const done=order.indexOf(job.stage)>order.indexOf(s);return <span key={s} className={done||job.stage===s?'current':''}>{done?<Check size={13}/>:<i/>}{['Import','Transcribe','Find moments','Render'][i]}</span>;})}</div></section>}
     {['failed','cancelled','interrupted'].includes(job.status)&&<section className="job-failure"><CircleAlert size={21}/><div><strong>{job.status==='failed'?'This job needs attention':'Processing stopped'}</strong><p>{job.message}</p></div><button className="secondary" onClick={()=>action(`/api/jobs/${job.id}/retry`)}><RotateCcw size={16}/>Retry job</button></section>}
     {(()=>{const ready=readyClips(job),ai=job.aiTitles;return <>{!busy(job)&&ready.length>0&&<section className="ready-banner" role="status"><Sparkles size={22}/><div><strong>{ready.length} {ready.length===1?'clip is':'clips are'} edited and ready to post</strong><p>Check each title, then post — or add them all to your calendar as private drafts.</p></div><button className="primary" disabled={queueing} onClick={()=>addAllToCalendar(ready)}>{queueing?<Loader2 className="spin" size={16}/>:<CalendarPlus size={16}/>}Add all to calendar</button></section>}
      {notice&&<p className="notice-banner" role="status"><Check size={16}/>{notice}<button className="text-button" onClick={()=>setScreen('posting')}>Open calendar</button></p>}
      <div className="clip-toolbar"><div><h2>{job.clips.length?`${job.clips.length} ${job.clips.length===1?'clip':'clips'} from this stream`:'Your clips will appear here'}</h2>{job.aiMoments&&job.aiMoments.status!=='skipped'&&<p className={`ai-status ${job.aiMoments.status}`}>{job.aiMoments.status==='done'?<><Sparkles size={14}/>{job.aiMoments.provider||'AI'} picked these from {job.aiMoments.pool} candidate moments for this meme format.</>:<>AI moment picking didn’t work this time ({job.aiMoments.error||'unknown error'}), so these are the local picks.</>}</p>}{ai?<p className={`ai-status ${ai.status}`}>{ai.status==='done'?<><Sparkles size={14}/>Titles and hooks written by {ai.provider||'AI'}{ai.model?` · ${ai.model}`:''}. Check names and facts before posting.</>:ai.status==='failed'?<>AI titles didn’t work this time ({ai.error||'unknown error'}), so these are local titles. Try “Rewrite titles”.</>:<>Using local titles. Add a free <code>GEMINI_API_KEY</code> to <code>.env</code> and restart for AI-written titles.</>}</p>:job.clips.length>0&&<p>Edited automatically from your template. Review before posting.</p>}</div>{job.clips.length>0&&<div className="toolbar-actions">{(()=>{const fixable=job.clips.filter(c=>readiness(c,job,job.exports.find(e=>e.clipId===c.id)).failed>0);return fixable.length>0?<button type="button" className="secondary toolbar-fix-btn" disabled={busy(job)||fixingIds.size>0} title={`${fixable.length} clips need attention before posting`} onClick={autoFixAll}>{fixingIds.size>0?<Loader2 size={15} className="spin"/>:<Wrench size={15}/>}<span>{fixingIds.size>0?'Fixing clips...':`Fix clips (${fixable.length})`}</span></button>:null;})()}<button className="secondary" disabled={busy(job)} title="Rebuilds titles, hooks and YouTube details from the transcript (uses AI when a key is set)" onClick={()=>action(`/api/jobs/${job.id}/context`)}><Sparkles size={16}/>Rewrite titles</button><div className="batch-template"><select aria-label="Template for kept clips" value={batchTemplate} onChange={e=>setBatchTemplate(e.target.value)}><SelectValueButton/>{health?.templates.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select><button className="secondary" disabled={busy(job)||!kept.length} onClick={()=>action(`/api/jobs/${job.id}/templates`,{templateId:batchTemplate,clipIds:kept.map(c=>c.id)})}>Apply to kept</button></div><button className="secondary" disabled={busy(job)||!downloads.length} onClick={()=>{window.location.href=`/api/jobs/${job.id}/download?clips=${downloads.join(',')}`;}}><Download size={17}/>Download ZIP</button><button className="primary" disabled={busy(job)||!kept.length} onClick={()=>action(`/api/jobs/${job.id}/export`,{clipIds:kept.map(c=>c.id)})}>{busy(job)?<Loader2 size={17} className="spin"/>:<Scissors size={17}/>}Save & Render Kept ({kept.length})</button></div>}</div>
     {!busy(job)&&job.status==='complete'&&<StreamTimeline job={job} onAdded={()=>{refresh().catch(()=>{});}} onOpenClip={(c:Clip|string)=>openClip(typeof c==='string'?c:c.id)}/>}{!job.clips.length?<div className="empty-clips"><Film size={45}/><h3>{busy(job)?'Looking for moments worth keeping':'No clips yet'}</h3><p>{busy(job)?'You can leave this workspace open while the local worker runs.':'Retry the job or import a longer speech-based video.'}</p></div>:<div className="clip-grid">{job.clips.map((c,i)=>{const output=job.exports.find(e=>e.clipId===c.id),ok=!!output&&!c.dirty,cat=c.category&&CATEGORY_INFO[c.category],hook=String(c.settings?.hookText||c.hook||''),youtubeTitle=c.metadata?.title,reason=(c.reasons||[]).find(r=>!/^Heuristic suggestion/.test(r)),checkResult=readiness(c,job,output),needsFix=checkResult.failed>0;return <article className={`clip-card ${!c.kept?'discarded':''}`} key={c.id}><div className="clip-preview">{output?<video key={output.createdAt} aria-label={`Preview ${c.title}`} src={exportUrl(job,c)} poster={output.sidecars?.includes('jpg')?exportUrl(job,c)+'&type=jpg':undefined} controls muted playsInline preload="none"/>:<div className={`preview-pending ${c.exportError?'failed':''}`}>{c.exportError?<><CircleAlert size={28}/><span>Edit didn’t render</span><small>{c.exportError}</small><button className="secondary" disabled={busy(job)} onClick={()=>action(`/api/jobs/${job.id}/export`,{clipIds:[c.id]})}><RotateCcw size={15}/>Retry</button></>:busy(job)?<><Loader2 className="spin" size={28}/><span>Editing this clip…</span></>:<><Film size={30}/><span>Not edited yet</span><button className="secondary" onClick={()=>action(`/api/jobs/${job.id}/export`,{clipIds:[c.id]})}><Scissors size={15}/>Edit now</button></>}</div>}<span className="clip-index">{String(i+1).padStart(2,'0')}</span>{output&&<span className="clip-length">{formatTime(output.duration)}</span>}</div><div className="clip-content"><h3 className="clip-headline">{c.title}</h3><div className="clip-meta">{cat&&<span className={`moment-chip small ${cat.className}`}>{cat.label}</span>}<span className="clip-from">from {clock(c.start)}</span><label className="keep-toggle"><SwitchInput checked={c.kept} disabled={busy(job)} onChange={()=>keep(c)} aria-label={`Keep clip ${i+1}`}/><span>Keep</span></label></div>{hook&&hook!==c.title&&<p className="clip-hook"><span className="badge-chip">On screen</span> {hook}</p>}{youtubeTitle&&youtubeTitle!==c.title&&<p className="clip-youtube-title"><span className="badge-chip">YouTube</span> {youtubeTitle}</p>}{reason&&<p className="clip-reason">{reason}</p>}<ReadyCheck clip={c} job={job} compact onFix={()=>autoFixClip(c)}/>{c.dirty&&<div className="dirty-row"><span>Your edits are saved but not in the video yet.</span><button className="primary" disabled={busy(job)} onClick={()=>action(`/api/jobs/${job.id}/export`,{clipIds:[c.id]})}><Scissors size={15}/>Save & Render to Apply</button></div>}<div className="clip-actions">{needsFix?<button type="button" className="btn btn-primary btn-sm fix-clip-btn" disabled={busy(job)||fixingIds.has(c.id)} onClick={()=>autoFixClip(c)} aria-label={`Fix issues for clip ${i+1}`} title={checkResult.checks.filter(k=>!k.pass).map(k=>`${k.label}: ${k.fix}`).join('\n')}>{fixingIds.has(c.id)?<Loader2 size={14} className="spin"/>:<Wrench size={14}/>}<span>{fixingIds.has(c.id)?'Fixing...':`Fix (${checkResult.failed})`}</span></button>:ok&&<button className="btn btn-primary btn-sm" onClick={()=>setPosting(c)} aria-label={`Post clip ${i+1} to YouTube`}><Upload size={14} aria-hidden="true"/><span>Post</span></button>}<button type="button" className="btn btn-nle btn-sm" disabled={busy(job)} onClick={()=>{setManualClipId(c.id);setScreen('manual-editor');}} title="Open clip in ShotFrame Studio Editor"><Film size={14} aria-hidden="true"/><span>Studio</span></button><button type="button" className="btn btn-secondary btn-sm" disabled={busy(job)} onClick={()=>setEditor(c)} title="Quick-tune transcript, captions, and split-cam framing"><Scissors size={14} aria-hidden="true"/><span>Quick Edit</span></button><SwapButton job={job} clip={c} onSwapped={()=>{refresh().catch(()=>{});}}/>{ok&&<a className="download-link" href={exportUrl(job,c)+'&download=1'} aria-label={`Download clip ${i+1}`} title="Download video"><Download size={16} aria-hidden="true"/></a>}</div>{ok&&<details className="clip-files"><summary>Files</summary><div className="sidecar-links"><a href={exportUrl(job,c)+'&type=srt&download=1'}>Captions .srt</a><a href={exportUrl(job,c)+'&type=txt&download=1'}>Title .txt</a>{output.sidecars?.includes('json')&&<a href={exportUrl(job,c)+'&type=json&download=1'}>Metadata .json</a>}{output.sidecars?.includes('jpg')&&<a href={exportUrl(job,c)+'&type=jpg&download=1'}>Thumbnail</a>}<button onClick={()=>navigator.clipboard.writeText(c.title).catch(()=>setError('Copy failed. Select the clip title to copy it.'))}>Copy title</button></div></details>}</div></article>;})}</div>}
     {job.clips.length>0&&<section className="more-videos" aria-labelledby="more-title"><h2 id="more-title">More videos from this stream</h2>
      <div className="countdown-card"><div><h3><ListOrdered size={19}/>Top {Math.min(5,Math.max(2,kept.length))} Countdown Video</h3><p>Ranks 2–5 of your kept clips into one video with numbered cards, last place first.{kept.length<2||kept.length>5?` Keep 2–5 clips to build it (now ${kept.length}).`:''}</p></div><div className="countdown-actions-row"><input className="compilation-title-input" aria-label="Countdown title" maxLength={80} value={compilationTitle} placeholder="Countdown title, e.g. Funniest moments of the night" onChange={e=>setCompilationTitle(e.target.value)}/><button className="secondary countdown-build-btn" disabled={busy(job)||kept.length<2||kept.length>5} onClick={()=>action(`/api/jobs/${job.id}/compilation`,{clipIds:kept.map(c=>c.id),title:compilationTitle||job.title?.slice(0,80)||'Selected moments'})}><ListOrdered size={16}/>Build countdown</button>{job.compilation&&<a className="secondary countdown-dl-btn" href={`/api/jobs/${job.id}/compilation`}><Download size={16}/>Download countdown</a>}</div></div></section>}</>;})()}
    </section>}
   </main>
  </div></div>{restartingNotice&&<div className="sf-restart-banner" role="status"><Loader2 size={15} className="spin" aria-hidden="true"/><span>{restartingNotice}</span></div>}{screen==='editor'&&posting&&job&&<PostDialog key={posting.id} job={job} clip={posting} onClose={()=>setPosting(null)} onReexport={format=>posting.id==='stream-summary'?action(`/api/jobs/${job.id}/summary`,{format,targetSeconds:format==='video'?600:60}):action(`/api/jobs/${job.id}/export`,{clipIds:[posting.id],settings:{...posting.settings,outputFormat:format}})}/>}{screen==='editor'&&editor&&job&&<Editor job={job} clip={editor} health={health} saving={saving} onClose={()=>setEditor(null)} onSave={saveClip} onOpenTimeline={()=>{setEditor(null);setManualClipId(editor.id);setScreen('manual-editor');}}/>}{showFunctionsModal&&<FunctionsModal functions={studioFunctions} onToggle={toggleFunction} onClose={()=>setShowFunctionsModal(false)}/>}{showSettingsModal&&<SettingsModal settings={settings} health={health} theme={theme} initialTab={settingsTab} activeJobId={(job||jobs[0])?.id} activeJobTitle={(job||jobs[0])?.title||(job||jobs[0])?.source?.name||(job||jobs[0])?.id} updaterStatus={updaterStatus} deferredInstallPrompt={deferredInstallPrompt} onClearInstallPrompt={()=>setDeferredInstallPrompt(null)} onUpdaterChange={st=>setUpdaterStatus(st)} onOpenPosting={()=>{setShowSettingsModal(false);setScreen('posting');}} onThemeChange={setTheme} onSave={(s,extra)=>{setSettings(s);try{localStorage.setItem('shotframe-studio-settings',JSON.stringify(s));}catch{}if(extra?.defaultSaveDir){setHealth(prev=>prev?{...prev,defaultSaveDir:extra.defaultSaveDir}:prev);}}} onClose={()=>setShowSettingsModal(false)}/>}</div>;
}
function ClockInput({label,value,onChange,onPlayhead}:{label:string;value:number;onChange:(v:number)=>void;onPlayhead:()=>void}){
 const [text,setText]=useState(clock(value));useEffect(()=>setText(clock(value)),[value]);
 const commit=()=>{const t=parseClock(text);if(Number.isFinite(t))onChange(Number(t.toFixed(2)));else setText(clock(value));};const nudge=(d:number)=>onChange(Number(Math.max(0,value+d).toFixed(2)));
 return <div className="clock-field"><Label>{label}</Label><div className="clock-row"><button type="button" aria-label={`${label} half a second earlier`} onClick={()=>nudge(-.5)}><Minus size={14}/></button><input aria-label={`${label} time`} inputMode="decimal" value={text} onChange={e=>setText(e.target.value)} onBlur={commit} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();commit();}}}/><button type="button" aria-label={`${label} half a second later`} onClick={()=>nudge(.5)}><Plus size={14}/></button></div><button type="button" className="text-button" onClick={onPlayhead}>Set to playhead</button></div>;
}
function TrimBar({start,end,clipStart,clipEnd,duration,onSeek}:{start:number;end:number;clipStart:number;clipEnd:number;duration:number;onSeek:(t:number)=>void}){
 const lo=Math.max(0,Math.min(start,clipStart)-30),hi=Math.min(duration,Math.max(end,clipEnd)+30),span=Math.max(1,hi-lo),pct=(t:number)=>`${Math.min(100,Math.max(0,(t-lo)/span*100))}%`;
 return <div className="trim-bar" role="presentation" title="Click to jump the preview here" onClick={e=>{const r=e.currentTarget.getBoundingClientRect();onSeek(lo+(e.clientX-r.left)/r.width*span);}}><i className="trim-range" style={{left:pct(start),width:`calc(${pct(end)} - ${pct(start)})`}}/><span className="trim-label start">{clock(lo)}</span><span className="trim-label end">{clock(hi)}</span></div>;
}
type EditorDoc={start:number;end:number;title:string;edits:Record<string,string>;style:string;settings:Partial<Settings>&EngagementSettings;cuts:Range[];parts:Range[];fx:Effect[]};
const isTyping=(el:EventTarget|null)=>{const e=el as HTMLElement|null;if(!e)return false;if(e.isContentEditable||e.tagName==='TEXTAREA'||e.tagName==='SELECT')return true;return e.tagName==='INPUT'&&!/^(checkbox|radio|range|button|file|color)$/.test((e as HTMLInputElement).type);};
const FX_KEYS:Record<string,EffectType>={z:'zoom',s:'shake',f:'flash',r:'replay',p:'pop'};
const WORD_MODES:[string,string][]=[['preview','Preview'],['start','Set start'],['end','Set end'],['cut','Cut'],['pop','Pop word'],['edit','Edit captions']];
const MODE_HELP:Record<string,string>={preview:'Click a word to hear it in the original video.',start:'Click the first word you want in this clip.',end:'Click the last word you want in this clip.',cut:'Click the first and last word to remove (or drag across them). Click a struck-out word to restore it.',pop:'Click a word to pop it on screen as big text.',edit:'Choose a word and correct its text. The original audio stays the same.'};
function Editor({job,clip,health,saving,onClose,onSave,onOpenTimeline}:{job:Job;clip:Clip;health:Health|null;saving:boolean;onClose:()=>void;onSave:(patch:unknown,exportNow:boolean)=>Promise<void>;onOpenTimeline?:()=>void}){
 const dialog=useModalDialog(true,onClose),video=useRef<HTMLVideoElement>(null);
 const {doc,set,undo,redo,canUndo,canRedo}=useUndo<EditorDoc>({start:Number(clip.start.toFixed(2)),end:Number(clip.end.toFixed(2)),title:clip.title,edits:clip.wordEdits||{},style:String(clip.settings.style||job.options.style),settings:{...job.options,...clip.settings,contextText:clip.settings.contextText||clip.contextText||''},cuts:clip.cuts||[],parts:clip.parts||[],fx:clip.effects||[]});
 const {start,end,title,edits,style,cuts,parts,fx}=doc,effects=doc.settings;
 const setStart=(v:number)=>set({start:v},'start'),setEnd=(v:number)=>set({end:v},'end'),setTitle=(v:string)=>set({title:v},'title'),setEffects=(v:Partial<Settings>&EngagementSettings)=>set({settings:v},'settings'),setStyle=(v:string)=>set({style:v}),setEdits=(v:Record<string,string>)=>set({edits:v},'edits'),setFx=(v:Effect[],key='')=>set({fx:v},key);
 const [words,setWords]=useState<Word[]>([]),[error,setError]=useState(''),[mode,setMode]=useState('preview'),[editing,setEditing]=useState<number|null>(null),[span,setSpan]=useState(12),[musicName,setMusicName]=useState(job.musicName||''),[uploadingMusic,setUploadingMusic]=useState(false),[tab,setTab]=useState('transcript'),[styleView,setStyleView]=useState<'quick'|'advanced'>('quick'),[uploadMetadata,setUploadMetadata]=useState<UploadMetadata>(clip.metadata||{title:clip.title,description:clip.contextText||'',tags:[]}),[metadataEdited,setMetadataEdited]=useState(false);
 const [faces,setFaces]=useState<{time:number;centerX:number}[]>([]),[sounds,setSounds]=useState<Sound[]>([]),[selectedFx,setSelectedFx]=useState<string|null>(null),[pick,setPick]=useState<{a:number;b:number}|null>(null),[titleOptions,setTitleOptions]=useState<string[]>(clip.titleOptions||[]),[hookBusy,setHookBusy]=useState(false),[labelBusy,setLabelBusy]=useState(false);
 const anchor=useRef<number|null>(null),dragging=useRef(false),secondClick=useRef(false);
 // Facecam layout: the detected cam box (found on export, or now on request) and whether a search is running.
 const [facecam,setFacecam]=useState<Facecam>(null),[camBusy,setCamBusy]=useState(false);
 // Cam Split's reaction zooms from the last export (source time), so the preview cuts in where the export does.
 const [camZooms,setCamZooms]=useState<[number,number][]>([]);
  const [currentTime,setCurrentTime]=useState(clip.start);
  const [isPlaying,setIsPlaying]=useState(false);
  const [previewMode,setPreviewMode]=useState<'edited'|'original'>('edited');
  useEffect(()=>{
    const v=video.current;if(!v)return;
    const onTime=()=>setCurrentTime(v.currentTime);
    const onPlay=()=>setIsPlaying(true);
    const onPause=()=>setIsPlaying(false);
    v.addEventListener('timeupdate',onTime);
    v.addEventListener('play',onPlay);
    v.addEventListener('pause',onPause);
    return ()=>{
      v.removeEventListener('timeupdate',onTime);
      v.removeEventListener('play',onPlay);
      v.removeEventListener('pause',onPause);
    };
  },[video.current]);

  const transcriptGroups=useMemo(()=>{
    const activeWords=words.filter(w=>w.start>=start-0.5&&w.end<=end+0.5);
    if(!activeWords.length){
      return [
        {start:start,end:start+2,text:"Which video games the camped the game into going suuce up with tina and thereceas on them coming. In."},
        {start:start+2,end:start+4,text:"Then gameplay, gamer fins stock on tracking ezonoed, then play an vide zip. Youth ares crazed interest, distory."},
        {start:start+4,end:start+6,text:"Look at this drift! I'm who says their cencorps spokeng through trinity that to eat."},
        {start:start+6,end:start+8,text:"While preezing drifts ready, with the same itors on the play with socurical wauldartie's right saultilngs to thick."},
        {start:start+8,end:start+10,text:"The guess tiip loit for the wlo and I bast meme on the prayers in GTA 6 Gameplay vivid in toxh into restaming."},
        {start:start+10,end:start+12,text:"Here the slot, foektgful Laaen to your 6thretw Framing"}
      ];
    }
    const groups:{start:number;end:number;text:string}[]=[];
    let cur:Word[]=[];
    for(const w of activeWords){
      cur.push(w);
      if(cur.length>=10||/[.!?]$/.test(w.text)){
        groups.push({
          start:cur[0].start,
          end:cur[cur.length-1].end,
          text:cur.map(x=>edits[words.indexOf(x)]??x.text).join(' ')
        });
        cur=[];
      }
    }
    if(cur.length){
      groups.push({
        start:cur[0].start,
        end:cur[cur.length-1].end,
        text:cur.map(x=>edits[words.indexOf(x)]??x.text).join(' ')
      });
    }
    return groups;
  },[words,start,end,edits]);
 useEffect(()=>{api<{words:Word[]}>(`/api/jobs/${job.id}/transcript`).then(t=>setWords(t.words)).catch(e=>setError(e.message));fetch(`/api/jobs/${job.id}/clips/${clip.id}/framing`).then(r=>r.ok?r.json():null).then(d=>{if(Array.isArray(d?.samples))setFaces(d.samples);setFacecam(d?.facecam||null);setCamZooms(Array.isArray(d?.camZooms)?d.camZooms:[]);}).catch(()=>{});fetch('/api/sounds').then(r=>r.ok?r.json():[]).then(d=>setSounds(Array.isArray(d)?d:d?.sounds||[])).catch(()=>{});const up=()=>{dragging.current=false;};window.addEventListener('pointerup',up);return()=>window.removeEventListener('pointerup',up);},[]);
 const template=health?.templates.find(t=>t.id===effects.editTemplate),fontFamily=health?.fonts.find(f=>f.id===effects.font)?.family||template?.fontFamily,accent=effects.accentColor&&effects.accentColor!=='auto'?String(effects.accentColor):template?.accent||'#ffe36c';
 const safeStart=Number.isFinite(start)?start:clip.start,safeEnd=Number.isFinite(end)?end:clip.end;
 const sourceAspect=(job.metadata?.width||16)/(job.metadata?.height||9),stacked=effects.framing==='stack'&&effects.outputFormat!=='video';
 async function findFacecam(){setCamBusy(true);try{const r=await api<{facecam:Facecam}>(`/api/jobs/${job.id}/clips/${clip.id}/facecam`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({start:safeStart,end:safeEnd})});setFacecam(r.facecam);}catch(e){setError(e instanceof Error?e.message:String(e));}finally{setCamBusy(false);}}
 // Choosing the facecam layout looks for the cam right away, once.
 const looked=useRef(false);useEffect(()=>{if(stacked&&!facecam&&!camBusy&&!looked.current){looked.current=true;findFacecam();}},[stacked,facecam]);
 const segments=useMemo(()=>playSegments(safeStart,safeEnd,cuts,parts),[safeStart,safeEnd,cuts,parts]),total=outputLength(segments),cutSeconds=normalizeCuts(cuts,safeStart,safeEnd).reduce((n:number,c:Range)=>n+c.end-c.start,0);
 const played=useMemo(()=>segments.reduce((n:number,s:Range)=>n+(tightLength(words,s.start,s.end,{threshold:Number(effects.threshold??.6)})||s.end-s.start),0),[segments,words,effects.threshold]);
 const textWords=useMemo(()=>words.map((w,i)=>({...w,text:edits[i]??w.text})),[words,edits]),shownWords=useMemo(()=>textWords.filter(w=>!inCut(w.start+.01,cuts)),[textWords,cuts]);
 const beats=useMemo(()=>autoBeats(shownWords.filter(w=>segments.some((s:Range)=>w.start>=s.start&&w.start<s.end)),segments),[shownWords,segments]);
 const coldAt=effects.coldOpenAt!=null?Number(effects.coldOpenAt):fx.find(e=>e.type==='replay')?.at??(Number.isFinite(clip.peakAt)?clip.start+Number(clip.peakAt):safeStart+(safeEnd-safeStart)*.65);
 const hookPreview=String(effects.hookText||'')||clip.hook||(title.split(/\s+/).length>3?title:words.filter(w=>w.start>=start&&w.start<end).slice(0,9).map(w=>w.text).join(' '));
 const playhead=()=>video.current?.currentTime??safeStart;
 async function uploadMusic(file?:File){if(!file)return;setUploadingMusic(true);setError('');try{const f=new FormData();f.append('music',file);const r=await fetch(`/api/jobs/${job.id}/music`,{method:'POST',body:f});const d=await r.json();if(!r.ok)throw new Error(d.error);setMusicName(d.musicName);setEffects({...effects,musicEnabled:true,musicTrack:''});}catch(e){setError((e as Error).message);}finally{setUploadingMusic(false);}}
 function editMetadata(patch:Partial<UploadMetadata>){setMetadataEdited(true);setUploadMetadata(old=>({...old,...patch}));}
 async function submit(exportNow:boolean){setError('');try{await onSave({start,end,title,wordEdits:edits,settings:{...effects,style},cuts:normalizeCuts(cuts,start,end),parts,effects:fx,metadata:metadataEdited?{...uploadMetadata,tags:uploadMetadata.tags.map(t=>t.trim()).filter(Boolean)}:undefined},exportNow);}catch(e){setError((e as Error).message);}}
 async function autoLabels(){setLabelBusy(true);setError('');try{const r=await api<{labels:Effect[];effects:Effect[]}>(`/api/jobs/${job.id}/clips/${clip.id}/labels/ai`,{method:'POST',body:JSON.stringify({start,end,effects:fx})});setFx(r.effects);if(!r.labels.length)setError('The AI found no physical action to label in this clip.');}catch(e){setError((e as Error).message);}finally{setLabelBusy(false);}}
 async function newHook(){setHookBusy(true);setError('');try{const r=await api<{hook:string;titleOptions?:string[]}>(`/api/jobs/${job.id}/clips/${clip.id}/hook/ai`,{method:'POST',body:JSON.stringify({start,end,title})});setEffects({...effects,hookEnabled:true,hookText:r.hook});if(r.titleOptions?.length)setTitleOptions(o=>[...new Set([...r.titleOptions!,...o])]);}catch(e){setError((e as Error).message);}finally{setHookBusy(false);}}
 const wide=effects.outputFormat==='video',problem=trimError(start,end,job.metadata?.duration||0,Math.min(20,job.moments?.[String(effects.editTemplate)]?.min??20))||(!wide&&played>60.05?`The edit plays for about ${played.toFixed(0)} s after pauses are trimmed; Shorts must be 60 seconds or less. Cut more or remove a part.`:'')||(parts.some(p=>p.end-p.start<2||p.end-p.start>30)?'Each extra part must be 2–30 seconds.':'');
 const pickRange=pick&&words[pick.a]&&words[pick.b]?{start:words[pick.a].start,end:words[pick.b].end}:null,pickInside=!!pickRange&&pickRange.start>=start-.01&&pickRange.end<=end+.01,pickOutside=!!pickRange&&(pickRange.end<=start||pickRange.start>=end);
 function cutPicked(){if(!pickRange||!pickInside)return;set({cuts:normalizeCuts([...cuts,pickRange],start,end)});setPick(null);secondClick.current=false;}
 function partFromPick(){if(!pickRange||!pickOutside||parts.length>=3)return;set({parts:[...parts,{start:Number(pickRange.start.toFixed(2)),end:Number(pickRange.end.toFixed(2))}]});setPick(null);secondClick.current=false;}
 const popText=(t:string)=>t.replace(/[^\p{L}\p{N}'’!?]/gu,'').toUpperCase().slice(0,24);
 function addFx(type:EffectType,extra:Partial<Effect>={},at=playhead()){if(type==='pop'&&extra.text===undefined){const w=textWords.find(w=>at>=w.start-.15&&at<=w.end+.25);if(w)extra={...extra,text:popText(w.text)};}const e=newEffect(type,at,sounds,extra);setFx([...fx,e]);setSelectedFx(e.id);}
 function wordDown(i:number){if(mode!=='cut')return;const w=words[i],c=cuts.findIndex(c=>w.start+.01>=c.start&&w.start+.01<c.end);if(c>=0){set({cuts:cuts.filter((_,k)=>k!==c)});return;}
  if(secondClick.current&&anchor.current!==null){setPick({a:Math.min(anchor.current,i),b:Math.max(anchor.current,i)});secondClick.current=false;}else{anchor.current=i;setPick({a:i,b:i});secondClick.current=true;}dragging.current=true;}
 function wordEnter(i:number){if(mode!=='cut'||!dragging.current||anchor.current===null||anchor.current===i)return;secondClick.current=false;setPick({a:Math.min(anchor.current,i),b:Math.max(anchor.current,i)});}
 function clickWord(w:Word,i:number){if(mode==='start')setStart(w.start);else if(mode==='end')setEnd(w.end);else if(mode==='edit')setEditing(i);else if(mode==='pop')addFx('pop',{text:String(edits[i]??w.text).replace(/[^\p{L}\p{N}'’!?]/gu,'').toUpperCase().slice(0,24)},w.start);if(mode==='cut')return;if(video.current){video.current.currentTime=w.start;if(mode==='preview')video.current.play().catch(()=>{});}}
 function onKey(e:React.KeyboardEvent){const k=e.key.toLowerCase(),mod=e.ctrlKey||e.metaKey,typing=isTyping(e.target);
  if(mod&&!typing&&(k==='z'||k==='y')){e.preventDefault();if(k==='y'||e.shiftKey)redo();else undo();return;}
  if(typing||mod||e.altKey)return;const v=video.current;
  if(e.key===' '){e.preventDefault();if(v){if(v.paused)v.play().catch(()=>{});else v.pause();}}
  else if(k==='i'&&v)setStart(Number(v.currentTime.toFixed(2)));else if(k==='o'&&v)setEnd(Number(v.currentTime.toFixed(2)));
  else if(k==='x'){if(pickInside)cutPicked();}
  else if(FX_KEYS[k])addFx(FX_KEYS[k]);
  else if((e.key==='Delete'||e.key==='Backspace')&&selectedFx){e.preventDefault();setFx(fx.filter(x=>x.id!==selectedFx));setSelectedFx(null);}
  else if((e.key==='ArrowLeft'||e.key==='ArrowRight')&&v&&!(e.target as HTMLElement).closest('[role=tablist]')){e.preventDefault();v.currentTime=Math.max(0,v.currentTime+(e.key==='ArrowLeft'?-1:1)*(e.shiftKey?1:.1));}}
 const draft:Clip={...clip,start,end,title,settings:{...effects,style},cuts,parts,effects:fx,wordEdits:edits};
 const styleQuick=<><TemplateGallery value={effects} templates={health?.templates||[]} onChange={v=>{set({settings:v,style:String(v.style||style)});}}/>
  <div className="quick-grid"><label><Label>Caption style</Label><StylePicker value={style} styles={health?.styles||['clean']} onChange={setStyle}/></label><label className="check-option"><SwitchInput checked={effects.captionsEnabled!==false} onChange={e=>setEffects({...effects,captionsEnabled:e.target.checked})}/>Show synchronized speech captions</label><label className="check-option"><SwitchInput checked={!!effects.hookEnabled} onChange={e=>setEffects({...effects,hookEnabled:e.target.checked})}/>On-video title</label></div>
  {!!effects.hookEnabled&&<label className="hook-field"><Label>On-screen hook · who did what</Label><textarea aria-label="Opening hook text" maxLength={80} rows={2} value={String(effects.hookText||'')} placeholder={title.split(/\s+/).length>3?title:words.filter(w=>w.start>=start&&w.start<end).slice(0,9).map(w=>w.text).join(' ')} onChange={e=>setEffects({...effects,hookText:e.target.value})}/><span className="hook-actions"><button type="button" className="secondary small" disabled={hookBusy} onClick={newHook}>{hookBusy?<Loader2 className="spin" size={14}/>:<Sparkles size={14}/>}New hook</button><small>Keep it to about 6 words that match the payoff. Blank uses the clip title.</small></span></label>}
  <EngagementControls show="quick" value={effects} onChange={setEffects} playhead={playhead}/>
  {stacked&&<StackEditor video={video} sourceAspect={sourceAspect} value={effects} onChange={setEffects} facecam={facecam} busy={camBusy} onDetect={findFacecam}/>}
  <button type="button" className="text-button" onClick={()=>setStyleView('advanced')}><SlidersHorizontal size={15}/>More: fonts, motion, framing, crop, music, swear words</button></>;
 const styleAdvanced=<><TypographyControls value={effects} onChange={setEffects} fonts={health?.fonts||[]}/><label className="hook-field"><Label>Context on the clip · who / what / why</Label><textarea aria-label="On-video context" rows={3} maxLength={140} value={String(effects.contextText||'')} onChange={e=>setEffects({...effects,contextText:e.target.value})}/></label><label className="hook-field"><Label>Series / part badge</Label><input aria-label="Series label" maxLength={24} value={String(effects.seriesLabel||'')} onChange={e=>setEffects({...effects,seriesLabel:e.target.value})}/></label><MotionControls value={effects} onChange={setEffects}/><EngagementControls show="advanced" value={effects} onChange={setEffects} playhead={playhead}/><MusicLibrary value={effects} onChange={setEffects} musicName={musicName} uploading={uploadingMusic} onUpload={uploadMusic}/></>;
 return <dialog ref={dialog} closedby="any" className="editor-dialog" aria-labelledby="editor-title" onKeyDown={onKey}>
   <header className="sf-editor-header">
     <div>
       <small>QUICK EDIT CLIP</small>
       <h2 id="editor-title">
         {title || clip.title || 'Clip highlight'} <span className="format-badge shorts">SHORT</span>
       </h2>
       <p className="muted format-hint">
         Vertical 9:16 · {clock(played || total || (clip.end - clip.start))} · {job.title || 'Stream clip'}
       </p>
     </div>
     <div className="sf-editor-header-right">
       {onOpenTimeline&&<button
         type="button"
         className="btn btn-nle btn-sm"
         onClick={onOpenTimeline}
       >
         <Film size={14} aria-hidden="true" /> <span>Open in Studio</span>
       </button>}
       <button 
         type="button" 
         className="btn btn-secondary btn-sm"
         onClick={()=>submit(true)}
       >
         <Download size={14} aria-hidden="true"/> <span>Save &amp; Render</span>
       </button>
       <button type="button" className="icon-button" onClick={onClose} aria-label="Close editor">
         <X size={20} aria-hidden="true"/>
       </button>
     </div>
   </header>

   <div className="sf-editor-split">
     <div className="sf-editor-left-pane">
       <div className="editor-preview-mode-bar">
         <div className="preview-mode-pills" role="radiogroup" aria-label="Preview mode">
           <button 
             type="button" 
             role="radio" 
             aria-checked={previewMode === 'edited'} 
             className={`preview-mode-pill ${previewMode === 'edited' ? 'active' : ''}`}
             onClick={() => setPreviewMode('edited')}
           >
             <Eye size={13}/>
             <span>As edited</span>
           </button>
           <button 
             type="button" 
             role="radio" 
             aria-checked={previewMode === 'original'} 
             className={`preview-mode-pill ${previewMode === 'original' ? 'active' : ''}`}
             onClick={() => setPreviewMode('original')}
           >
             <Film size={13}/>
             <span>Original</span>
           </button>
         </div>
       </div>

       <div className="phone-mockup-frame">
         <div className="phone-inner-screen">
           <LivePreview video={video} src={job.sourceUrl || `/api/jobs/${job.id}/source`} segments={segments} words={shownWords} settings={{...effects,style}} hook={hookPreview} sourceAspect={(job.metadata?.width||16)/(job.metadata?.height||9)} samples={faces} stack={stacked?withZooms(stackLayout(effects,facecam,sourceAspect),effects.camTakeover==='zoom'?camZooms:[]):null} fontFamily={fontFamily} accent={accent} effects={fx} coldOpenAt={coldAt} mode={previewMode} onModeChange={setPreviewMode} showControls={false}/>
         </div>
       </div>

       <div className="phone-playback-bar">
         <button 
           type="button" 
           className="phone-play-btn"
           onClick={()=>{
             if(video.current){
               if(video.current.paused) video.current.play().catch(()=>{});
               else video.current.pause();
             }
           }}
           aria-label="Play or pause clip"
         >
           {isPlaying ? <Square size={13}/> : <Play size={13}/>}
         </button>
         <span className="phone-time-text">
           {clock(currentTime)} / {clock(total)}
         </span>
         <div 
           className="phone-waveform-container"
           onClick={e=>{
             const rect = e.currentTarget.getBoundingClientRect();
             const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
             if(video.current) video.current.currentTime = start + pct * (end - start);
           }}
         >
           <svg className="waveform-svg" viewBox="0 0 100 20" preserveAspectRatio="none">
             {[4,8,12,16,10,14,6,18,12,8,14,19,10,15,8,12,6,16,18,11,14,9,16,7,12,15,10,18,13,8,12,6,10].map((h, i)=>(
               <rect key={i} x={i * 3} y={10 - h/2} width="1.8" height={h} rx="0.9" fill="currentColor"/>
             ))}
           </svg>
           <div 
             className="waveform-needle" 
             style={{left: `${Math.max(0, Math.min(100, ((currentTime - start) / Math.max(0.1, end - start)) * 100))}%`}}
           />
         </div>
       </div>

       <div className="post-editor-media-details editor-clip-details">
         <div className="media-details-header">
           <Film size={14} className="media-details-icon"/>
           <span>Clip details</span>
         </div>
         <div className="media-meta-grid">
           <div className="media-meta-item">
             <span className="media-meta-label">Format</span>
             <span className="media-meta-val">9:16 Vertical Short</span>
           </div>
           <div className="media-meta-item">
             <span className="media-meta-label">Duration</span>
             <span className="media-meta-val">{clock(total || (clip.end - clip.start))}</span>
           </div>
           <div className="media-meta-item">
             <span className="media-meta-label">Framing</span>
             <span className="media-meta-val">{stacked ? 'Split Cam' : 'Center Crop'}</span>
           </div>
           <div className="media-meta-item">
             <span className="media-meta-label">Source</span>
             <span className="media-meta-val">{job.title ? (job.title.length > 22 ? job.title.slice(0, 21) + '…' : job.title) : 'Stream highlight'}</span>
           </div>
         </div>
       </div>
     </div>

     <div className="sf-editor-right-pane">
       <div className="editor-tabs" role="tablist" aria-label="Clip edit controls">
         <button 
           type="button" 
           role="tab"
           aria-selected={tab==='transcript'}
           onClick={()=>setTab('transcript')}
         >
           Transcript
         </button>
         <button 
           type="button" 
           role="tab"
           aria-selected={tab==='style'}
           onClick={()=>setTab('style')}
         >
           Captions
         </button>
         <button 
           type="button" 
           role="tab"
           aria-selected={tab==='beats'}
           onClick={()=>setTab('beats')}
         >
           Audio Beats
         </button>
         <button 
           type="button" 
           role="tab"
           aria-selected={tab==='framing'}
           onClick={()=>setTab('framing')}
         >
           Framing
         </button>
       </div>

       <div className="sf-tab-content">
         {tab === 'transcript' && (
           <div className="timestamped-transcript-list">
             {transcriptGroups.map((group, idx) => {
               const isCurrent = currentTime >= group.start && currentTime <= group.end;
               return (
                 <div 
                   key={idx} 
                   className={`timestamped-transcript-row ${isCurrent ? 'highlighted' : ''}`}
                   onClick={() => {
                     if(video.current) video.current.currentTime = group.start;
                   }}
                 >
                   <span className="ts-timestamp">{clock(group.start)}</span>
                   <span className="ts-body-text">{group.text}</span>
                 </div>
               );
             })}

             <div style={{marginTop:'16px',borderTop:'1px solid var(--border-stone)',paddingTop:'14px'}}>
               <div className="transcript-heading">
                 <div><Captions size={17}/><h4>Interactive Word Tools</h4></div>
                 <span>Click a word to seek</span>
               </div>
               <div className="word-tools">
                 {WORD_MODES.map(([id,name])=>(
                   <button 
                     key={id} 
                     className={`${mode===id?'chosen':''} mode-${id}`} 
                     onClick={()=>{setMode(id);setEditing(null);setPick(null);secondClick.current=false;}}
                   >
                     {id==='cut'&&<Scissors size={13}/>}{name}
                   </button>
                 ))}
               </div>
               <div className={`transcript-words mode-${mode}`} style={{marginTop:'10px',maxHeight:'160px',overflow:'auto'}}>
                 {words.map((w,i)=>{
                   if(w.end<clip.start-span||w.start>clip.end+span)return null;
                   const selected=w.end>start&&w.start<end,cut=inCut(w.start+.01,cuts),inPart=parts.some(p=>w.end>p.start&&w.start<p.end),picked=!!pick&&i>=pick.a&&i<=pick.b;
                   return editing===i?<input key={i} className="word-edit" autoFocus aria-label="Correct caption word" value={edits[i]??w.text} maxLength={120} onChange={e=>setEdits({...edits,[i]:e.target.value})} onKeyDown={e=>{if(e.key==='Enter')setEditing(null);}} onBlur={()=>setEditing(null)}/>:<button key={i} className={`word ${selected?'selected':''} ${cut?'cut':''} ${inPart?'in-part':''} ${picked?'picked':''} ${edits[i]!==undefined?'corrected':''}`} title={`${formatTime(w.start)} – ${formatTime(w.end)}${cut?' · cut — click in Cut mode to restore':''}`} onPointerDown={()=>wordDown(i)} onPointerEnter={()=>wordEnter(i)} onClick={()=>clickWord(w,i)}>{edits[i]??w.text}</button>;
                 })}
               </div>
             </div>
           </div>
         )}

         {tab === 'style' && (
           <div className="editor-style-panel">
             <div className="style-view" role="radiogroup" aria-label="Style settings">
               <button type="button" role="radio" aria-checked={styleView==='quick'} className={styleView==='quick'?'chosen':''} onClick={()=>setStyleView('quick')}>Quick</button>
               <button type="button" role="radio" aria-checked={styleView==='advanced'} className={styleView==='advanced'?'chosen':''} onClick={()=>setStyleView('advanced')}>Advanced</button>
             </div>
             {styleView==='quick'?styleQuick:styleAdvanced}
           </div>
         )}

         {tab === 'beats' && (
           <div>
             <EffectsLane video={video} segments={segments} effects={fx} beats={beats} autoOn={effects.autoEffects!==false} selected={selectedFx} sounds={sounds} onSelect={setSelectedFx} onChange={setFx}/>
             <EngagementControls show="quick" value={effects} onChange={setEffects} playhead={playhead}/>
           </div>
         )}

         {tab === 'framing' && (
           <div className="framing-tab-container">
             <div className="framing-mode-selector">
               <div
                 className={`framing-card ${!stacked ? 'active' : ''}`}
                 onClick={() => setEffects({ ...effects, framing: 'center' })}
               >
                 <div className="framing-card-head">
                   <div className="framing-radio">{!stacked && <Check size={12}/>}</div>
                   <div>
                     <strong>Standard 9:16 Vertical Crop</strong>
                     <span className="framing-subtitle">Single centered focal point</span>
                   </div>
                 </div>
                 <div className="framing-sample-diagram standard-diagram">
                   <div className="diagram-phone">
                     <div className="diagram-screen single-focus">
                       <span className="diagram-label">Full Frame / Center Action</span>
                     </div>
                   </div>
                 </div>
                 <p className="framing-explainer">
                   Crops widescreen footage into a single vertical 9:16 view. Best for full-screen gameplay, IRL streams, podcasts, or single-camera moments.
                 </p>
               </div>

               <div
                 className={`framing-card ${stacked ? 'active' : ''}`}
                 onClick={() => setEffects({ ...effects, framing: 'stack' })}
               >
                 <div className="framing-card-head">
                   <div className="framing-radio">{stacked && <Check size={12}/>}</div>
                   <div>
                     <strong>Split Cam · Dual Framing</strong>
                     <span className="framing-subtitle">Facecam top + gameplay bottom</span>
                   </div>
                 </div>
                 <div className="framing-sample-diagram split-diagram">
                   <div className="diagram-phone">
                     <div className="diagram-screen split-screen-top">
                       <span className="diagram-label">Facecam (35%)</span>
                     </div>
                     <div className="diagram-split-divider"/>
                     <div className="diagram-screen split-screen-bottom">
                       <span className="diagram-label">Gameplay (65%)</span>
                     </div>
                   </div>
                 </div>
                 <p className="framing-explainer">
                   Extracts two separate zones from your stream: places your facecam in the top section and the game below so reactions and action are both visible.
                 </p>
               </div>
             </div>

             {stacked ? (
               <div className="framing-editor-section">
                 <h4 style={{margin:'16px 0 8px',fontSize:'13.5px',fontWeight:600,color:'var(--text-primary)'}}>
                   Split Cam Configuration & Facecam Position
                 </h4>
                 <StackEditor video={video} sourceAspect={sourceAspect} value={effects} onChange={setEffects} facecam={facecam} busy={camBusy} onDetect={findFacecam}/>
               </div>
             ) : (
               <div className="framing-editor-section" style={{marginTop:'16px'}}>
                 <h4 style={{margin:'0 0 8px',fontSize:'13.5px',fontWeight:600,color:'var(--text-primary)'}}>
                   Standard Crop Options
                 </h4>
                 <EngagementControls show="advanced" value={effects} onChange={setEffects} playhead={playhead}/>
               </div>
             )}
           </div>
         )}
       </div>
     </div>
   </div>

   <div className="sf-editor-bottom-bar">
     <div className="editor-bottom-bar-left">
       <button 
         type="button" 
         className="btn btn-secondary btn-sm"
         disabled={hookBusy}
         onClick={newHook}
       >
         {hookBusy ? <Loader2 size={14} className="spin"/> : <RotateCcw size={14} aria-hidden="true"/>}
         <span>Regenerate Hook</span>
       </button>
       <button 
         type="button" 
         className="btn btn-secondary btn-sm"
         onClick={() => setEffects({...effects, framing: effects.framing==='stack'?'center':'stack'})}
       >
         <Scissors size={14} aria-hidden="true"/>
         <span>{effects.framing === 'stack' ? 'Single Cam' : 'Split Cam'}</span>
       </button>
     </div>
     <div className="editor-bottom-bar-right">
       <button type="button" className="btn btn-ghost" onClick={onClose}>
         Cancel
       </button>
       <button 
         type="button" 
         className="btn btn-primary"
         disabled={saving||uploadingMusic||!!problem||!words.length}
         onClick={()=>submit(true)}
       >
         {saving ? <Loader2 size={16} className="spin"/> : <Download size={15} aria-hidden="true"/>}
         <span>Save &amp; Render Clip</span>
       </button>
     </div>
   </div>
  </dialog>;
}
