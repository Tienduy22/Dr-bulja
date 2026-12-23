import React,{useEffect,useRef,useState} from 'react';
const base='/_emdash/api/plugins/drbulja-chatbot/';
async function call(path:string,payload?:unknown){const r=await fetch(base+path,{method:payload===undefined?'GET':'POST',credentials:'same-origin',headers:{'content-type':'application/json','X-EmDash-Request':'1'},body:payload===undefined?undefined:JSON.stringify(payload)});const j=await r.json();if(!r.ok||j?.success===false)throw Error(typeof j.error==='string'?j.error:`HTTP ${r.status}`);return j?.data??j;}
const names:Record<string,string>={openai:'GPT-4o mini',deepseek:'DeepSeek V4.1 Flash',luna:'GPT-6 Luna'};
const btn:React.CSSProperties={padding:'8px 12px',border:'1px solid #9ca3af',borderRadius:6,background:'transparent',color:'inherit',marginRight:8,marginBottom:6};
export default function GraphModelCompare({disabled=false}:{disabled?:boolean}){
 const [state,setState]=useState<any>(null),[running,setRunning]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');const active=useRef(false),lock=useRef(false),mounted=useRef(true);
 const stop=()=>{active.current=false;setRunning(false);};
 const action=async(path?:string,payload?:unknown)=>{if(lock.current)return;lock.current=true;setBusy(true);setError('');try{if(path){const r=await call(path,payload??{});if(path==='graphModelNext'&&!['answered','evidence_prepared'].includes(r.status)){stop();if(r.status!=='complete')setError(r.status==='dependency_required'?'Question 30 requires the same model’s answer to question 29. Retry failed answers first.':r.status==='error'?`Stopped: question ${Number(r.caseId)+1} · ${names[r.model]??r.model} · ${r.error??'Provider error'}. Retry failed answers to continue.`:`Stopped: ${r.status}. Inspect result, then retry failed answers or resume.`);}}const s=await call('graphModelState');if(!mounted.current)return;setState(s);if(s.run?.status!=='running')stop();}catch(e){stop();setError(String(e));}finally{lock.current=false;if(mounted.current)setBusy(false);}};
 useEffect(()=>{mounted.current=true;void action();return()=>{mounted.current=false;active.current=false;};},[]);
 useEffect(()=>{if(disabled)stop();},[disabled]);
 const id=state?.run?.id;
 useEffect(()=>{if(!running||busy||disabled||!active.current||!id)return;const t=setTimeout(()=>{if(active.current)void action('graphModelNext',{id});},350);return()=>clearTimeout(t);},[state,running,busy,disabled,id]);
 const start=()=>{if(disabled||busy||running)return;active.current=true;setRunning(true);void action('graphModelStart',{});};
 const resume=()=>{if(disabled||busy||running||!id)return;active.current=true;setRunning(true);setError('');};
 const retry=()=>{if(!id)return;active.current=true;setRunning(true);void action('graphModelControl',{id,action:'retry'});};
 const exportReport=async()=>{try{const s=await call('graphModelExport');const url=URL.createObjectURL(new Blob([JSON.stringify(s,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=`drbulja-graph-v3-luna-${s.cases.length}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){setError(String(e));}};
 const rows=state?.answers??[],done=rows.filter((a:any)=>a.status==='answered').length,errors=rows.filter((a:any)=>a.status==='error').length,isActive=state?.run?.status==='running',caseCount=state?.cases?.length??0,total=rows.length;
 if(state?.enabled===false)return null;
 return <section style={{border:'1px solid #9ca3af',borderRadius:8,padding:16,margin:'12px 0'}}><h3 style={{margin:'0 0 8px'}}>Graph V3 — GPT-6 Luna (30 questions)</h3><p>Replay the exact 30 evidence snapshots from the completed GPT-4o mini / DeepSeek comparison. No new retrieval or reindex. Question 25 is in Vietnamese; question 30 uses GPT-6 Luna’s answer to question 29. Luna uses low reasoning with a 4096-token output limit. Paid calls may occur. No automatic model fallback.</p>
 <p>Replay source: {state?.replay?.id??'Complete original 30 × 2 first'} · Source V3 run: {state?.source?.id??'not available'}{state?.run&&state.run.source_run!==state?.source?.id?` · Current comparison uses ${state.run.source_run}`:''}</p>
 {error&&<p role="alert" style={{color:'#b91c1c'}}>{error}</p>}
 <button style={btn} disabled={!state?.replay||disabled||busy||running||isActive} onClick={start}>Run GPT-6 Luna — 30 answers</button>
 <button style={btn} disabled={!isActive||disabled||busy||running} onClick={resume}>Resume</button>
 <button style={btn} disabled={!running} onClick={stop}>Pause after current answer</button>
 <button style={btn} disabled={!isActive||!errors||disabled||busy||running} onClick={retry}>Retry failed answers</button>
 <button style={btn} disabled={!isActive||busy||running} onClick={()=>{if(confirm('Cancel comparison? Completed answers remain saved.'))void action('graphModelControl',{id,action:'cancel'});}}>Cancel</button>
 <button style={btn} disabled={busy||running} onClick={()=>void action()}>Refresh</button>
 <button style={btn} disabled={!id||busy||running} onClick={()=>void exportReport()}>Export JSON</button>
 {id&&<><p><b>{state.run.status}</b> · {done}/{total} generated · {errors} errors · {state.cases.filter((c:any)=>Number(c.graph_added)>0).length}/{caseCount} questions with additional Graph evidence</p><progress value={done} max={total||1} style={{width:'100%'}}/>
 <div style={{maxHeight:650,overflow:'auto'}}>{state.cases.map((c:any)=><details key={c.case_id} style={{borderTop:'1px solid #ddd',padding:'8px 0'}}><summary>{c.case_id+1}. {c.question} · Graph additions: {c.graph_added} · {c.replay_from?'Replayed exact evidence':c.case_id<20?'Archived evidence':c.fingerprint?'Live evidence frozen':'Evidence pending'}{c.case_id===29?' · Follow-up to question 29':''}</summary><div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(230px,1fr))',gap:14}}>{Object.keys(state.models??{}).map(k=>{const a=rows.find((x:any)=>x.case_id===c.case_id&&x.model===k);return <div key={k} style={{minWidth:0}}><b>{names[k]??k}</b><p>{a?.status??'pending'} · {a?.result?.latencyMs!=null?`${(a.result.latencyMs/1000).toFixed(2)} s`:'—'}</p><p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{a?.result?.answer??a?.result?.error??'Not run yet'}</p><small>Tokens (input/output): {a?.result?.inputTokens??'—'} / {a?.result?.outputTokens??'—'} · Reasoning: {a?.result?.reasoningTokens??'—'} · Cached: {a?.result?.cachedInputTokens??'—'} · Unknown citation markers: {a?.result?.citations?.unknown?.join(', ')||'none reported'}</small></div>})}</div></details>)}</div></>}
 </section>;
}
