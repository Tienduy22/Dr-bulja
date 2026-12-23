import React,{useEffect,useRef,useState} from 'react';
const base='/_emdash/api/plugins/drbulja-chatbot/';
async function call(path:string,payload:unknown){const r=await fetch(base+path,{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json','X-EmDash-Request':'1'},body:JSON.stringify(payload)});const j=await r.json();if(!r.ok||j?.success===false)throw Error(`HTTP ${r.status}`);return j?.data??j;}
const button:React.CSSProperties={padding:'8px 13px',border:'1px solid #9ca3af',borderRadius:6,background:'transparent',color:'inherit',margin:'4px'};
const labels:Record<string,string>={all:'All pending',unclassified:'Unclassified',recommend_approve:'Recommend approval',recommend_reject:'Recommend rejection',needs_review:'Needs human review',duplicate:'Possible duplicate',stale:'Stale evidence'};
export default function GraphValidation({indexRunning,onReview}:{indexRunning:boolean;onReview:()=>void}){
 const [data,setData]=useState<any>(null),[filter,setFilter]=useState('all'),[offset,setOffset]=useState(0),[selected,setSelected]=useState<string[]>([]),[running,setRunning]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[diagnostic,setDiagnostic]=useState(''),[error,setError]=useState('');
 const lock=useRef(false),runningRef=useRef(false);
 const load=async(f=filter,o=offset)=>{setData(await call('graphValidationState',{filter:f,offset:o}));};
 const act=async(path?:string,payload:unknown={},f=filter,o=offset)=>{
  if(lock.current)return;lock.current=true;setBusy(true);setError('');
  try{if(path){const r=await call(path,payload);setDiagnostic(typeof r.diagnostic==='string'&&/^(?:openai_http_[1-5][0-9]{2}|shared_openai_budget_denied|openai_timeout|missing_openai_key|openai_refusal|openai_empty_response|openai_incomplete|openai_failed_response|openai_response_parse_error|openai_transport_or_runtime_error|validation_runtime_error)$/.test(r.diagnostic)?r.diagnostic:'');setNotice(r.status==='reviewed'?`Saved ${r.saved}; skipped ${r.skipped}`:String(r.status));if(path==='graphValidationStep'&&!['processed','busy','source_changed'].includes(r.status)){runningRef.current=false;setRunning(false);}if(path==='graphValidationReview'){setSelected([]);onReview();}}
   await load(f,o);
  }catch(e){setError(String(e));runningRef.current=false;setRunning(false);}finally{lock.current=false;setBusy(false);}
 };
 useEffect(()=>{void act();return()=>{runningRef.current=false;};},[]);
 useEffect(()=>{if(!running||!runningRef.current||busy||indexRunning)return;const t=setTimeout(()=>{if(runningRef.current)void act('graphValidationStep');},1000);return()=>clearTimeout(t);},[running,busy,indexRunning,data,notice]);
 const counts:Record<string,number>=Object.fromEntries((data?.counts??[]).map((c:any)=>[c.verdict,Number(c.count)]));
 const total=Object.values(counts).reduce((a,b)=>a+b,0),unclassified=counts.unclassified??0;
 const items=data?.items??[],filtered=filter==='all'?total:counts[filter]??0;
 const selectedItems=items.filter((p:any)=>selected.includes(p.id));
 const approvals=selectedItems.length>0&&selectedItems.every((p:any)=>p.verdict==='recommend_approve');
 const rejects=selectedItems.length>0&&selectedItems.every((p:any)=>['recommend_reject','duplicate'].includes(p.verdict));
 const change=(f:string,o:number)=>{setFilter(f);setOffset(o);setSelected([]);void act(undefined,{},f,o);};
 return <section style={{border:'1px solid #d1d5db',borderRadius:8,padding:14,margin:'16px 0'}}>
 <h3>Graph Proof Auto Validation</h3>
 <p>Rule-based triage + GPT-4o mini. Suggestions are not verified scientific facts. No automatic proof approvals or rejections. Only explicitly selected, human-reviewed suggestions can be committed. Published excerpts are sent to OpenAI for semantic review. Keep this tab open; closing it stops automatic AI requests. Saved results can be resumed.</p>
 {error&&<p role="alert" style={{color:'#b91c1c'}}>Validation unavailable: {error}. Check migration and Workers logs.</p>}
 {indexRunning&&<p>Finish or pause the full indexing scan before validating proofs.</p>}
 {data&&<><p><b>Pending: {total}</b> · Classified: {total-unclassified} · Remaining: {unclassified} · Daily checks: {data.dailyLimit} · AI calls/day: {data.aiDailyLimit} (also subject to shared OpenAI budget)</p>
 <progress value={total-unclassified} max={Math.max(1,total)} style={{width:'100%'}}/>
 <p>{Object.entries(counts).map(([k,v])=>`${labels[k]??k}: ${v}`).join(' · ')||'No pending proofs'}</p></>}
 {notice&&<p role="status">{notice==='ai_error'?'AI validation stopped: provider error or shared AI budget. No proof was approved. Check budget/logs and resume.':notice==='budget_denied'||notice==='ai_budget_denied'?'Daily validation allowance reached; progress saved. Resume after UTC reset.':notice==='missing_openai_key'?'OpenAI secret is missing.':notice}</p>}
 {notice==='ai_error'&&diagnostic&&<p role="alert" style={{color:'#b91c1c'}}>Diagnostic: <b>{diagnostic}</b>. No provider response body or credentials are displayed.</p>}
 <button style={button} disabled={!data?.enabled||busy||running||indexRunning||unclassified===0} onClick={()=>{runningRef.current=true;setRunning(true);setNotice('running');}}>Validate all pending proofs</button>
 <button style={button} disabled={!running} onClick={()=>{runningRef.current=false;setRunning(false);setNotice('paused');}}>Pause validation</button>
 <button style={button} disabled={busy||running} onClick={()=>void act()}>Refresh validation</button>
 <p><label>Filter <select value={filter} disabled={busy||running} onChange={e=>change(e.target.value,0)}>{Object.entries(labels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label></p>
 <button style={button} disabled={busy||running||offset===0} onClick={()=>change(filter,Math.max(0,offset-30))}>Previous</button><button style={button} disabled={busy||running||offset+30>=filtered} onClick={()=>change(filter,offset+30)}>Next</button>
 <span> {filtered?Math.min(offset+1,filtered):0}–{Math.min(offset+30,filtered)} / {filtered}</span>
 <div style={{maxHeight:560,overflow:'auto'}}>{items.map((p:any)=><article key={p.id} style={{padding:'10px 0',borderTop:'1px solid #ddd'}}>
 <label><input type="checkbox" checked={selected.includes(p.id)} disabled={busy||running||!['recommend_approve','recommend_reject','duplicate'].includes(p.verdict)||(!selected.includes(p.id)&&selected.length>=10)} onChange={e=>setSelected(s=>e.target.checked?[...s,p.id]:s.filter(id=>id!==p.id))}/> <b>{p.title} · {p.predicate} · {p.entity}</b></label>
 <p><a href={p.url} target="_blank" rel="noopener noreferrer">Read published source</a></p><blockquote>{p.quote}</blockquote>
 <p>{labels[p.verdict??'unclassified']} {p.reason?`— ${p.reason} (${p.method})`:''}</p>{p.support&&<p><b>Suggested exact evidence:</b> {p.support}</p>}{p.duplicate_of&&<p>Duplicate candidate: {p.duplicate_of}</p>}
 </article>)}</div>
 <button style={button} disabled={busy||running||!items.some((p:any)=>p.verdict==='recommend_approve')} onClick={()=>setSelected(items.filter((p:any)=>p.verdict==='recommend_approve').slice(0,10).map((p:any)=>p.id))}>Select up to 10 approval suggestions</button>
 <button style={button} disabled={busy||running||!items.some((p:any)=>['recommend_reject','duplicate'].includes(p.verdict))} onClick={()=>setSelected(items.filter((p:any)=>['recommend_reject','duplicate'].includes(p.verdict)).slice(0,10).map((p:any)=>p.id))}>Select up to 10 rejection suggestions</button>
 <p>Selected: {selected.length}/10. Review each selected excerpt and source before confirming. Uncertain and stale proofs require manual review in the original panel.</p>
 <button style={button} disabled={busy||running||!approvals} onClick={()=>{if(confirm('I reviewed every selected source and confirm the exact relations, scope and polarity. Approve these proofs?'))void act('graphValidationReview',{ids:selected,approve:true});}}>Approve selected</button>
 <button style={button} disabled={busy||running||!rejects} onClick={()=>{if(confirm('I reviewed the selected suggestions. Reject these proofs?'))void act('graphValidationReview',{ids:selected,approve:false});}}>Reject selected</button>
 <button style={button} disabled={busy||running||!selected.length} onClick={()=>setSelected([])}>Clear selection</button>
 </section>;
}
