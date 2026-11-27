import {useState} from 'react';
import {Sparkles,Download,Upload,MonitorPlay,Smartphone} from 'lucide-react';
import type {Job} from './types';
import {formatTime} from './logic.mjs';
import {SelectValueButton} from './components/SelectValueButton';

const LENGTHS={video:[[300,'5 min'],[600,'10 min'],[900,'15 min'],[1200,'20 min']],shorts:[[30,'30 s'],[60,'60 s'],[90,'90 s'],[180,'3 min']]} as const;
const CATEGORY_CLASS={funny:'is-fun',highlight:'is-worth',clippable:'is-clip'};

/** Builds one video from the stream's fun, worth-it and clippable moments, as a main video or a Short. */
export default function StreamSummary({job,busy,onBuild,onPost}:{job:Job;busy:boolean;onBuild:(format:'video'|'shorts',targetSeconds:number)=>void;onPost:()=>void}){
 const summary=job.summary;
 const [format,setFormat]=useState<'video'|'shorts'>(summary?.format||'video');
 const initialSeconds=summary?.targetSeconds||(summary?.format==='shorts'?60:600);
 const initialUnit=initialSeconds>=60&&initialSeconds%60===0?'min':'sec';
 const [durationVal,setDurationVal]=useState<number>(initialUnit==='min'?initialSeconds/60:initialSeconds);
 const [unit,setUnit]=useState<'min'|'sec'>(initialUnit);

 const pick=(f:'video'|'shorts')=>{
   setFormat(f);
   if(f==='video'){
     setDurationVal(10);
     setUnit('min');
   }else{
     setDurationVal(60);
     setUnit('sec');
   }
 };

 const targets=format==='video'?[300,600,900,1200]:[30,60,90,180];
 const rawSeconds=unit==='min'?durationVal*60:durationVal;
 const closestTarget=targets.reduce((prev,curr)=>Math.abs(curr-rawSeconds)<Math.abs(prev-rawSeconds)?curr:prev);
 const targetSeconds=targets.includes(rawSeconds)?rawSeconds:closestTarget;

 const src=summary&&`/api/jobs/${job.id}/summary?v=${encodeURIComponent(summary.createdAt)}`;
 return <section className="summary-panel" aria-labelledby="summary-title">
  <div className="summary-heading"><div><h3 id="summary-title"><Sparkles size={18}/>Stream summary</h3><p>One recap video of the stream’s funniest, biggest and most clippable moments, in order — as a main video with chapters or a quick Short.</p></div></div>
  <div className="summary-controls">
   <div className="format-choice" role="radiogroup" aria-label="Summary format">
    <button type="button" role="radio" aria-checked={format==='video'} className={`format-btn ${format==='video'?'chosen':''}`} onClick={()=>pick('video')}>
      <MonitorPlay size={20}/>
      <strong>Main video</strong>
      <small>16:9 · chapters in description</small>
    </button>
    <button type="button" role="radio" aria-checked={format==='shorts'} className={`format-btn ${format==='shorts'?'chosen':''}`} onClick={()=>pick('shorts')}>
      <Smartphone size={20}/>
      <strong>Shorts</strong>
      <small>9:16 vertical · quick recap</small>
    </button>
   </div>
   <div className="summary-actions-row">
     <div className="summary-duration-control">
       <span className="summary-duration-label">Target duration</span>
       <div className="timer-input-group">
         <input
           type="number"
           className="timer-user-input"
           aria-label="Summary timer duration"
           min={1}
           max={unit==='min'?60:3600}
           value={durationVal}
           onChange={e=>setDurationVal(Math.max(1,Number(e.target.value)||1))}
         />
         <div className="timer-input-divider" />
         <div className="timer-unit-wrapper">
           <select
             className="timer-unit-select"
             aria-label="Summary duration unit"
             value={unit}
             onChange={e=>{
               const newUnit=e.target.value as 'min'|'sec';
               if(newUnit!==unit){
                 setUnit(newUnit);
                 if(newUnit==='min'){
                   setDurationVal(Math.max(1,Math.round(durationVal/60))||(format==='video'?10:1));
                 }else{
                   setDurationVal(durationVal*60||(format==='video'?600:60));
                 }
               }
             }}
           >
             <SelectValueButton />
             <option value="min">minutes</option>
             <option value="sec">seconds</option>
           </select>
         </div>
       </div>
     </div>
     <button className="primary summary-build-btn" disabled={busy} onClick={()=>onBuild(format,targetSeconds)}>
       <Sparkles size={16}/>
       <span>{summary?'Rebuild summary':'Build summary'}</span>
     </button>
     {!targets.includes(rawSeconds)&&(
       <small className="summary-target-hint">
         Will build nearest preset: {closestTarget>=60?`${closestTarget/60} min`:`${closestTarget}s`}
       </small>
     )}
   </div>
  </div>
  {summary&&<div className={`summary-result ${summary.format}`}>
   <video src={src!} controls preload="metadata" poster={`/api/jobs/${job.id}/summary?type=jpg&v=${encodeURIComponent(summary.createdAt)}`}/>
   <div className="summary-details">
    <p className="summary-meta"><strong>{summary.format==='video'?'Main video':'Short'}</strong> · {formatTime(summary.duration)} · {summary.moments.length} moments</p>
    <ol className="moment-list">{summary.moments.map(m=><li key={m.index}><span className="moment-title">{m.title}</span><span className={`moment-chip small ${CATEGORY_CLASS[m.category]}`}>{m.label}</span><small>from {formatTime(m.start)}</small></li>)}</ol>
    {summary.chapters.length>0&&<details><summary>YouTube chapters ({summary.chapters.length})</summary><pre>{summary.chapters.map(c=>c.line).join('\n')}</pre></details>}
    <div className="summary-actions"><button className="primary" disabled={busy} onClick={onPost}><Upload size={15}/>Post summary</button><a className="secondary" href={`/api/jobs/${job.id}/summary?download=1`}><Download size={15}/>Download</a></div>
   </div>
  </div>}
 </section>;
}
