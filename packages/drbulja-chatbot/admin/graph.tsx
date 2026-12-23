import React,{useState,useEffect,useRef} from 'react';
import GraphValidation from './graph-validation';
import GraphOneClick from './graph-one-click';
import GraphModelCompare from './graph-model-compare';
const base='/_emdash/api/plugins/drbulja-chatbot/';
async function call(path:string,payload?:unknown){const r=await fetch(base+path,{method:payload===undefined?'GET':'POST',credentials:'same-origin',headers:{'content-type':'application/json','X-EmDash-Request':'1'},body:payload===undefined?undefined:JSON.stringify(payload)});const j=await r.json();if(!r.ok||j?.success===false)throw Error(typeof j.error==='string'?j.error:`HTTP ${r.status}`);return j?.data??j;}
const btn:React.CSSProperties={padding:'8px 13px',border:'1px solid #9ca3af',borderRadius:6,background:'transparent',color:'inherit',cursor:'pointer',marginRight:8};
const section:React.CSSProperties={border:'1px solid #d1d5db',borderRadius:10,padding:20,margin:'18px 0'};
function Review({runId,c,save,disabled}:{runId:string;c:any;save:(p:any)=>void;disabled:boolean}){
 const [v,set]=useState(c.review??{baselineCorrect:false,hybridCorrect:false,citationsCorrect:false,relationsCorrect:false,multiHop:false,notes:''});
 return <div style={{margin:'12px 0'}}>{(['baselineCorrect','hybridCorrect','citationsCorrect','relationsCorrect','multiHop'] as const).map(k=><label key={k} style={{display:'block'}}><input type="checkbox" checked={!!v[k]} onChange={e=>set({...v,[k]:e.target.checked})}/> {k}</label>)}<textarea maxLength={1000} value={v.notes} onChange={e=>set({...v,notes:e.target.value})} placeholder="Human reviewer: evidence and limitations" style={{width:'100%',minHeight:50}}/><button style={btn} disabled={disabled} onClick={()=>save({id:runId,caseId:c.id,...v})}>Save manual review</button></div>;
}
export default function GraphDashboard(){
 const [state,setState]=useState<any>(null),[evaluation,setEvaluation]=useState<any>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[mode,setMode]=useState<'enrich'|'expand'>('expand'),[bm25,setBm25]=useState(false),[additional,setAdditional]=useState('');
 const inFlight=useRef(false);
 const [advanced,setAdvanced]=useState(false),[oneClickRunning,setOneClickRunning]=useState(false);
 const refresh=async(graphOnly=false)=>{if(graphOnly){setState(await call('graphState'));return;}const [a,b]=await Promise.all([call('graphState'),call('graphEvalState')]);setState(a);setEvaluation(b)};
 const action=async(path?:string,payload?:any)=>{
  if(inFlight.current)return;inFlight.current=true;setBusy(true);setError('');
  try{
   if(path){const r=await call(path,payload??{});setNotice(String(r?.status??'Saved'));}else setNotice('');
   await refresh(path==='graphIndex'||path==='graphPause'||path==='graphReview');
  }catch(e){setError(String(e));}finally{inFlight.current=false;setBusy(false);}
 };
 useEffect(()=>{void action()},[]);
 const job=state?.job,paused=!!state?.state?.paused;
 const autoStopped=!!error||['index_error','budget_denied','disabled'].includes(notice);
 const autoRunning=advanced&&!oneClickRunning&&state?.indexEnabled&&job?.status==='running'&&!paused&&!autoStopped;
 // One request at a time. Each step is bounded by the server lease and quota;
 // no long-running HTTP request or parallel requests, even with multiple tabs.
 useEffect(()=>{
  if(!autoRunning||busy)return;
  const timer=setTimeout(()=>{void action('graphIndex',{action:'step'})},1000);
  return ()=>clearTimeout(timer);
 },[autoRunning,busy,state,notice]);
 const run=evaluation?.run,cases=evaluation?.cases??[];
 return <section style={section}>
 <h2 style={{margin:'0 0 8px'}}>Hybrid Vector + Knowledge Graph (staging evaluation)</h2>
 <p>Public Graph is unchanged. Experimental relations are isolated from production verified proofs.</p>
 <GraphOneClick onRunning={setOneClickRunning} onFinished={()=>{setAdvanced(true);void action();}}/>
 <GraphModelCompare disabled={oneClickRunning}/>
 <button style={btn} disabled={oneClickRunning} onClick={()=>setAdvanced(v=>!v)}>{advanced?'Hide advanced controls':'Show advanced controls and A/B results'}</button>
 {advanced&&!oneClickRunning&&<>
 <button style={btn} onClick={()=>void action()} disabled={busy}>Refresh graph</button>
 {error&&<p role="alert" style={{color:'#b91c1c'}}>Graph request failed: {error}. Check Workers logs for the cause; apply the migration only if a required table is missing. Refresh to retry.</p>}
 {notice==='budget_denied'?<p role="status" style={{color:'#92400e'}}>Graph indexing daily batch limit reached. Progress is saved; cron can resume after the UTC day resets. Admin AI budget is separate.</p>:notice==='index_error'?<p role="alert" style={{color:'#b91c1c'}}>Indexing step failed. Progress is saved. Check Workers logs and use Resume indexing to retry; cron may retry the saved cursor.</p>:notice&&<p role="status">{notice}</p>}
 {state&&<><p>Mode: <b>{state.mode}</b> · Index: {state.indexEnabled?'enabled':'disabled'} · Owner flag: {state.approved?'on':'off'} · Canary: {state.canary}%</p><p>Snapshots: {state.snapshots?.map((x:any)=>`${x.state}: ${x.count}`).join(' · ')||'none'} · Proofs: {state.counts?.map((x:any)=>`${x.state}: ${x.count}`).join(' · ')||'none'}</p>
 <p>Full scan: <b>{job?.status==='running'&&paused?'paused':job?.status??'idle'}</b> · Batches: {job?.batches??0} · Last step: {job?.last_status??'none'} · Daily batch limit: {state.indexDailyLimit??1000}</p>
 {job?.status==='running'&&<p>Current pass: {state.scan?.remaining??'—'} active source entries remain at or after the saved cursor (of {state.scan?.total??'—'}). Includes the document currently being processed.</p>}
 {job?.status==='complete'&&<p role="status" style={{color:'#15803d'}}>Scan reached the end of the active vector-indexed documents. Skipped/stale sources may need a later scan. Review pending proofs before activating Graph retrieval.</p>}
 <button style={btn} disabled={busy||!state.indexEnabled||!!autoRunning} onClick={()=>void action('graphIndex',{action:'start'})}>{job?.status==='running'?(autoRunning?'Indexing all…':'Resume indexing'):'Index all documents'}</button>
 <button style={btn} disabled={busy||!state.indexEnabled} onClick={()=>void action('graphPause',{paused:!paused})}>{paused?'Resume':'Pause'} graph indexing</button>
 <p style={{fontSize:'0.9em'}}>Keep this page open for rapid sequential batches. You may close it: cron continues from the saved cursor at its normal interval. No AI calls or automatic proof approvals.</p>
 <GraphValidation indexRunning={!!autoRunning} onReview={()=>void action()}/>
 <h3>Pending source review (up to 30)</h3><p>Approve only if the exact excerpt proves the relation, including subject, scope and polarity. A shared keyword alone is not sufficient.</p>
 <div style={{maxHeight:450,overflow:'auto'}}>{state.pending?.map((p:any)=><article key={p.id} style={{padding:'10px 0',borderTop:'1px solid #ddd'}}><b>{p.title} · {p.predicate} · {p.entity}</b><p><a href={p.url} target="_blank" rel="noopener noreferrer">Read published source</a></p><blockquote style={{whiteSpace:'pre-wrap',margin:'6px 0'}}>{p.quote}</blockquote><button style={btn} disabled={busy} onClick={()=>{if(confirm('I verified this explicit relation against the current scientific source.'))void action('graphReview',{id:p.id,approve:true});}}>Approve proof</button><button style={btn} disabled={busy} onClick={()=>void action('graphReview',{id:p.id,approve:false})}>Reject</button></article>)}</div>
 <details><summary>Verified proofs (up to 30; revoke if needed)</summary>{state.verified?.map((p:any)=><div key={p.id} style={{padding:8,borderTop:'1px solid #ddd'}}><b>{p.title} · {p.predicate} · {p.entity}</b><p>{p.quote}</p><button style={btn} disabled={busy} onClick={()=>{if(confirm('Revoke this proof? It will no longer be used by Graph.'))void action('graphReview',{id:p.id,approve:false})}}>Revoke proof</button></div>)}</details><details><summary>Graph telemetry (last 7 days)</summary><pre style={{whiteSpace:'pre-wrap'}}>{JSON.stringify(state.metrics??[],null,2)}</pre></details></>}
 <h3>Retrieval A/B evaluation — GPT-4o mini</h3><p>20 original English questions plus up to 50 reviewed English questions. Each pair shares one Vectorize retrieval; no extra generation when graph has no usable evidence. Runs use the shared daily benchmark quota/cooldown. Processing is manual and resumable.</p>
 <label>Candidate mode <select disabled={busy||run?.status==='running'} value={mode} onChange={e=>setMode(e.target.value as 'enrich'|'expand')}><option value="enrich">Enrichment</option><option value="expand">Expansion</option></select></label> <label><input type="checkbox" checked={bm25} disabled={busy||run?.status==='running'} onChange={e=>setBm25(e.target.checked)}/> BM25F rerank graph candidates only</label>
 <textarea value={additional} disabled={busy||run?.status==='running'} onChange={e=>setAdditional(e.target.value)} placeholder="Optional additional reviewer-approved English questions, one per line (up to 50)" style={{width:'100%',minHeight:80,margin:'8px 0'}}/>
 <button style={btn} disabled={busy||run?.status==='running'||!state} onClick={()=>void action('graphEvalStart',{mode,bm25,additional:additional.split(/\n+/).map(x=>x.trim()).filter(Boolean)})}>Start paired run</button>
 {run&&<><p>Run {run.id} · {run.trial?'PROVISIONAL / experimental · ':''}{run.status}{run.paused?' (paused)':''} · {cases.filter((c:any)=>c.status==='complete'||c.status==='error').length}/{cases.length} finished · {cases.filter((c:any)=>c.review).length} reviewed</p><button style={btn} disabled={busy||run.status!=='running'||!!run.paused} onClick={()=>void action('graphEvalNext',{id:run.id})}>Run next pair</button><button style={btn} disabled={busy||run.status!=='running'} onClick={()=>void action('graphEvalControl',{id:run.id,action:run.paused?'resume':'pause'})}>{run.paused?'Resume':'Pause'}</button><button style={btn} disabled={busy||run.status!=='running'} onClick={()=>{if(confirm('Cancel this run? Existing results remain saved.'))void action('graphEvalControl',{id:run.id,action:'cancel'});}}>Cancel</button><button style={btn} disabled={busy} onClick={()=>{const u=URL.createObjectURL(new Blob([JSON.stringify(evaluation,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download='drbulja-graph-eval.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}}>Export JSON</button>
 <div style={{maxHeight:600,overflow:'auto'}}>{cases.map((c:any)=><details key={c.id} style={{padding:9,borderTop:'1px solid #ddd'}}><summary>{c.id+1}. {c.status} — {c.question}</summary>{c.error&&<p>{c.error}</p>}{c.result?.preflight&&<details><summary>Retrieval preflight</summary><pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{JSON.stringify(c.result.preflight,null,2)}</pre></details>}{c.result?.baseline&&<><div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(250px,1fr))',gap:12}}>{(['baseline','hybrid'] as const).map(k=><div key={k}><b>{k} · {c.result[k]?.status} · {c.result[k]?.ms} ms</b><p style={{whiteSpace:'pre-wrap'}}>{c.result[k]?.answer}</p><ul>{c.result[k]?.sources?.map((s:any)=><li key={s.n}><a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a></li>)}</ul></div>)}</div><details><summary>Graph evidence and pair diagnostics</summary><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{JSON.stringify(c.result.graph,null,2)}</pre></details><Review runId={run.id} c={c} disabled={busy} save={p=>void action('graphEvalReview',p)}/></>}</details>)}</div></>}
 </>}</section>;
}
