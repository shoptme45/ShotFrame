import {useEffect,useState} from 'react';import {Zap,ChevronDown} from 'lucide-react';import {SelectValueButton} from './components/SelectValueButton';import {SwitchInput} from './components/SwitchInput';

type Settings={enabled:boolean;postNow:number;times:string[];maxScheduled:number;titleStyle:'hook'|'standard';madeForKids:boolean;skipWarnings:boolean;connected?:boolean};

/** Auto-post: when a project finishes editing, post its best clips right away and schedule the rest. */
export default function AutoPost(){
 const [s,setS]=useState<Settings|null>(null),[msg,setMsg]=useState(''),[busy,setBusy]=useState(false);
 const [openRules,setOpenRules]=useState(false);
 useEffect(()=>{fetch('/api/autopost').then(r=>r.json()).then(setS).catch(()=>setMsg('Could not load auto-post settings'));},[]);
 if(!s)return <div className="posting-form auto-post"><h2><Zap size={18}/>Auto-post</h2><p className="muted">{msg||'Loading…'}</p></div>;
 async function save(next:Settings){setBusy(true);setMsg('');try{const r=await fetch('/api/autopost',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(next)});const d=await r.json();if(!r.ok&&r.status!==409)throw new Error(d.error||'Could not save');setS({...next,...d});setMsg(d.error||'Saved');}catch(e){setMsg((e as Error).message);}finally{setBusy(false);}}
 const set=(patch:Partial<Settings>)=>save({...s,...patch});
 return <div className="posting-form auto-post">
   <div className="auto-post-head">
     <h2><Zap size={18}/>Auto-post</h2>
     <p className="muted" style={{margin:'4px 0 12px',fontSize:'12.5px',lineHeight:'1.4'}}>When a project finishes editing, its best clips go to YouTube on their own.</p>
   </div>
   <label className="check-option auto-post-toggle" style={{marginBottom:'10px'}}>
     <SwitchInput checked={s.enabled} disabled={busy} onChange={e=>set({enabled:e.target.checked})}/>
     <span style={{fontWeight:500}}>Auto-post finished projects</span>
   </label>
   {!s.connected&&<p className="muted" style={{fontSize:'12px',color:'var(--accent-terracotta)',margin:'0 0 10px'}}>Connect YouTube in Automation first.</p>}
   
   <details className="auto-post-dropdown" open={openRules} onToggle={e=>setOpenRules(e.currentTarget.open)}>
     <summary className="auto-post-dropdown-summary">
       <span>Schedule & posting rules</span>
       <ChevronDown size={15} className="auto-post-chevron"/>
     </summary>
     <div className="auto-post-dropdown-body">
       <div className="auto-post-grid-2">
         <label>
           <span className="field-label">Post right away</span>
           <select value={s.postNow} disabled={busy} onChange={e=>set({postNow:Number(e.target.value)})}>
             <SelectValueButton/>
             {[0,1,2,3,4].map(n=><option key={n} value={n}>{n===0?'None, schedule all':`Best ${n}, public now`}</option>)}
           </select>
         </label>
         <label>
           <span className="field-label">Then schedule up to</span>
           <select value={s.maxScheduled} disabled={busy} onChange={e=>set({maxScheduled:Number(e.target.value)})}>
             <SelectValueButton/>
             {[0,3,6,9,12,15].map(n=><option key={n} value={n}>{n} more</option>)}
           </select>
         </label>
       </div>
       <label>
         <span className="field-label">Daily release times (Manila)</span>
         <input value={s.times.join(', ')} disabled={busy} onChange={e=>setS({...s,times:e.target.value.split(/[,\s]+/).filter(Boolean)})} onBlur={()=>save(s)}/>
       </label>
       <label>
         <span className="field-label">YouTube title</span>
         <select value={s.titleStyle} disabled={busy} onChange={e=>set({titleStyle:e.target.value as Settings['titleStyle']})}>
           <SelectValueButton/>
           <option value="hook">The hook + emoji + hashtags</option>
           <option value="standard">The clip title</option>
         </select>
       </label>
       <div className="auto-post-checks" style={{display:'flex',flexDirection:'column',gap:'8px',margin:'6px 0'}}>
         <label className="check-option">
           <SwitchInput checked={!s.madeForKids} disabled={busy} onChange={e=>set({madeForKids:!e.target.checked})}/>
           <span>Not made for kids</span>
         </label>
         <label className="check-option">
           <SwitchInput checked={s.skipWarnings} disabled={busy} onChange={e=>set({skipWarnings:e.target.checked})}/>
           <span>Skip clips with sound or picture warnings</span>
         </label>
       </div>
       <p className="muted" style={{fontSize:'11.5px',margin:'6px 0 0',lineHeight:'1.35'}}>YouTube allows about 6 uploads a day. Clips already on YouTube are never posted twice.</p>
     </div>
   </details>
   {msg&&<p className="muted" role="status" style={{fontSize:'12px',marginTop:'6px'}}>{msg}</p>}
 </div>;
}
