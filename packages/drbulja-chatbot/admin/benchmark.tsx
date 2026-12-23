import React,{useCallback,useEffect,useRef,useState} from 'react';
const base='/_emdash/api/plugins/drbulja-chatbot/';
async function call(path:string,payload?:unknown){
 const response=await fetch(base+path,{method:payload===undefined?'GET':'POST',credentials:'same-origin',headers:{'content-type':'application/json','X-EmDash-Request':'1'},body:payload===undefined?undefined:JSON.stringify(payload)});
 const result=await response.json();
 if(!response.ok||result?.success===false)throw Error(typeof result?.error==='string'?result.error:JSON.stringify(result.error??`HTTP ${response.status}`));
 return result?.data??result;
}
const styles:{[key:string]:React.CSSProperties}={
 button:{border:0,borderRadius:7,padding:'10px 14px',background:'#1d4ed8',color:'#fff',fontWeight:600,cursor:'pointer'},
 secondary:{border:'1px solid #94a3b8',borderRadius:7,padding:'9px 13px',background:'transparent',color:'inherit',cursor:'pointer'},
 cell:{borderBottom:'1px solid #d1d5db',verticalAlign:'top',padding:10},
 prose:{whiteSpace:'pre-wrap',overflowWrap:'anywhere',fontSize:12,lineHeight:1.55,margin:'8px 0'},
};
const keys=['gemini','workers','openai'] as const;
const short:Record<string,string>={gemini:'Gemini 3.1 Flash-Lite',workers:'Workers AI · Llama 3.3',openai:'GPT-4o mini'};
const complete=(item:any)=>item&&['answered','no_evidence','error'].includes(item.status);
const csvValue=(value:unknown)=>{
 // Prevent spreadsheet formula injection while preserving multiline answers.
 const raw=String(value??'');
 const safe=/^[\s]*[=+@\-]/.test(raw)?`'${raw}`:raw;
 return `"${safe.replace(/"/g,'""')}"`;
};
export function benchmarkCSV(results:any[],runId:string){
 const columns=['run_id','question_number','question','model','model_id','status','answer','citations','citation_valid','vector_top_score','retrieval_reason','latency_ms','input_tokens','output_tokens','error'];
 const rows=results.map(r=>[runId,Number(r.case_id)+1,r.question,r.model,r.model_id,r.status,r.answer,
  (r.citations??[]).map((x:any)=>`[${x.marker}] ${x.url}`).join(' | '),r.citation_valid,r.top_score,r.retrieval_reason,r.latency_ms,r.input_tokens,r.output_tokens,r.error]);
 return '\uFEFF'+[columns,...rows].map(r=>r.map(csvValue).join(',')).join('\r\n');
}
export default function MultiModelBenchmark(){
 const [run,setRun]=useState<any>(null),[results,setResults]=useState<any[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState(''),[expanded,setExpanded]=useState<number[]>([]);
 const [probe,setProbe]=useState<any>(null),[probeBusy,setProbeBusy]=useState(false);
 const cancel=useRef(false),alive=useRef(true),runner=useRef(false);
 const refresh=useCallback(async(id?:string)=>{
  const rid=id||run?.run_id;
  if(!rid)return;
  const state=await call('benchmarkStatus',{run_id:rid});
  const output=await call('benchmarkResults',{run_id:rid});
  if(alive.current){setRun(state);setResults(output.results??[])}
  return state;
 },[run?.run_id]);
 useEffect(()=>{
  alive.current=true;
  void call('benchmarkLatest').then(async latest=>{if(!alive.current||!latest?.run_id)return;setRun(latest);const data=await call('benchmarkResults',{run_id:latest.run_id});if(alive.current)setResults(data.results??[]);}).catch(e=>{if(alive.current)setError(String(e))});
  return ()=>{alive.current=false;cancel.current=true};
 },[]);
 useEffect(()=>{
  if(!run?.run_id||run.status!=='running')return;
  const handle=setInterval(()=>{void refresh().catch(()=>{})},12000);
  return ()=>clearInterval(handle);
 },[run?.run_id,run?.status,refresh]);
 const process=async(id:string)=>{
  if(runner.current)return;
  runner.current=true;cancel.current=false;setBusy(true);setError('');
  try{
   // One click completes the run while the tab stays open. Cron is a fallback.
   for(let i=0;i<24&&!cancel.current;i++){
    const current=await call('benchmarkStatus',{run_id:id});
    if(current.status!=='running')break;
    const next=await call('benchmarkNext',{run_id:id});
    const state=await refresh(id);
    if(state?.status!=='running'||next.done||next.skipped)break;
   }
  }catch(err){setError(`Run paused: ${String(err)}. Use Resume; the Cloudflare cron can also continue.`)}
  finally{runner.current=false;setBusy(false)}
 };
 const start=async()=>{
  if(busy)return;
  if(probe?.ok!==true){setError('Run the Gemini Gateway probe successfully before starting a new 60-answer benchmark.');return;}
  try{
   setError('');const created=await call('benchmarkStart',{});
   setExpanded([]);setResults([]);setRun({...created,status:'running',completed_cases:0,answer_counts:{pending:60}});
   await process(created.run_id);
  }catch(err){setError(String(err));setBusy(false)}
 };
 const testGateway=async()=>{
  if(probeBusy)return;
  setProbeBusy(true);setProbe(null);
  try{setProbe(await call('benchmarkGeminiProbe',{}))}catch(err){setProbe({ok:false,message:String(err)})}
  finally{setProbeBusy(false)}
 };
 const exportCSV=async()=>{
  try{
   setError('');const data=await call('benchmarkResults',{run_id:run.run_id});
   const csv=benchmarkCSV(data.results??[],run.run_id);
   const link=document.createElement('a');const blob=new Blob([csv],{type:'text/csv;charset=utf-8;'});
   const url=URL.createObjectURL(blob);link.href=url;link.download=`drbulja-model-benchmark-${run.run_id.slice(0,8)}.csv`;
   link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }catch(err){setError(String(err))}
 };
 const groups=Array.from({length:20},(_,i)=>({id:i,items:results.filter(r=>Number(r.case_id)===i)}));
 const answered=results.filter(r=>r.status==='answered').length;
 const errors=results.filter(r=>r.status==='error').length;
 const noEvidence=results.filter(r=>r.status==='no_evidence').length;
 return <section style={{border:'1px solid #cbd5e1',padding:20,borderRadius:12,marginTop:20}}>
  <h2 style={{margin:'0 0 6px',fontSize:19}}>Multi-Model Benchmark — 20 × 3</h2>
  <p style={{fontSize:13,opacity:.75}}>Each question uses one shared published BGE-M3 + Vectorize evidence snapshot. Compares generation only. Not an automated scientific quality gate; a human must validate claims, commercial promises and citations. Stored in D1; no changes to the public chatbot. Published excerpts and questions are sent to Google, OpenAI and Cloudflare; do not include confidential materials.</p>
  <div style={{display:'flex',gap:8,alignItems:'center',flexWrap:'wrap',margin:'12px 0'}}>
   <button style={styles.button} disabled={busy||probe?.ok!==true} title={probe?.ok===true?'Start all 60 answers':'Test Gemini Gateway first'} onClick={()=>void start()}>{busy?'Running…':'Run All — 60 Answers'}</button>
   {run?.status==='running'&&!busy&&<button style={styles.secondary} onClick={()=>void process(run.run_id)}>Resume run</button>}
   {busy&&<button style={styles.secondary} onClick={()=>{cancel.current=true}}>Pause after current case</button>}
   <button style={styles.secondary} disabled={probeBusy} onClick={()=>void testGateway()}>{probeBusy?'Testing Gemini…':'Test Gemini Gateway'}</button>
   {run?.run_id&&<button style={styles.secondary} onClick={()=>void exportCSV()}>Export CSV</button>}
   {run?.run_id&&<button style={styles.secondary} onClick={()=>void refresh().catch(e=>setError(String(e)))}>Refresh</button>}
  </div>
  {probe&&<p role="status" style={{color:probe.ok?'#166534':'#b91c1c',whiteSpace:'pre-wrap',fontSize:12}}>
   Gemini Gateway: {probe.ok?'READY':'NOT READY'} · {probe.message}{probe.code?` · ${probe.code}`:''}{probe.upstream_status?` · HTTP ${probe.upstream_status}`:''}
   {probe.placement?` · Colo: ${probe.placement.colo??'unknown'} · Placement: ${probe.placement.placement??'not reported'}`:''}
  </p>}
  {error&&<p role="alert" style={{color:'#b91c1c',whiteSpace:'pre-wrap'}}>{error}</p>}
  <p style={{fontSize:12,opacity:.8}}>Test the Gemini Gateway before a new 60-answer run. A region hint does not guarantee Google accepts Cloudflare egress. A failed probe will not alter past D1 results.</p>
  <div style={{fontSize:13,opacity:.8}}>Models: Gemini 3.1 Flash-Lite (API quota required) · Workers AI Llama 3.3 70B · GPT-4o mini. Missing API keys or provider limits are saved as per-model errors.</div>
  {run&&<>
   <div style={{display:'flex',justifyContent:'space-between',marginTop:16,flexWrap:'wrap',gap:8}}><strong>Status: {run.status}</strong><span>{run.completed_cases??0}/20 questions · {answered} answered · {noEvidence} no evidence · {errors} errors</span></div>
   <progress value={run.completed_cases??0} max={20} style={{width:'100%',height:16,marginTop:8}}/>
   <p style={{fontSize:11,opacity:.7}}>Run: {run.run_id} · Started: {run.created_at??'just now'} · Results persist in D1. Cron resumes incomplete runs even if this tab closes.</p>
   <div style={{overflowX:'auto',maxHeight:700,marginTop:12}}><table style={{width:'100%',borderCollapse:'collapse',fontSize:12,minWidth:750}}>
    <thead><tr>{['Question','Gemini 3.1','Workers AI','GPT-4o mini'].map(h=><th key={h} style={{textAlign:'left',padding:10,borderBottom:'2px solid #94a3b8'}}>{h}</th>)}</tr></thead>
    <tbody>{groups.map(g=>{
     const first=g.items[0];const open=expanded.includes(g.id);
     return <React.Fragment key={g.id}><tr>
      <td style={{...styles.cell,width:'35%'}}><button style={{...styles.secondary,border:0,padding:0,textAlign:'left',fontWeight:600}} onClick={()=>setExpanded(x=>open?x.filter(v=>v!==g.id):[...x,g.id])}>{open?'▾':'▸'} {g.id+1}. {first?.question?.slice(0,140)??`Question ${g.id+1}`}{(first?.question?.length??0)>140?'…':''}</button></td>
      {keys.map(k=>{const item=g.items.find(x=>x.model===k);return <td style={styles.cell} key={k}><strong style={{color:item?.status==='error'?'#b91c1c':item?.status==='answered'?'#166534':'inherit'}}>{item?.status??'pending'}</strong><div style={{opacity:.65,fontSize:11}}>{item?.latency_ms!=null?`${(item.latency_ms/1000).toFixed(1)} s`:'—'} · {item?.citation_valid?'Citations valid':'Manual cite check'}</div>{item?.error&&<small style={{color:'#b91c1c'}}>{item.error}</small>}</td>})}
     </tr>{open&&<tr><td colSpan={4} style={{...styles.cell,padding:16,background:'rgba(148,163,184,.08)'}}><div style={{fontWeight:600,marginBottom:10}}>{first?.question??'No result yet'}</div><div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(240px,1fr))',gap:12}}>{keys.map(k=>{const item=g.items.find(x=>x.model===k);return <div key={k} style={{padding:12,border:'1px solid #cbd5e1',borderRadius:8,minWidth:0}}><strong>{short[k]}</strong><p style={styles.prose}>{item?.answer||item?.error||'Waiting for this model…'}</p><div style={{fontSize:11}}>{(item?.citations??[]).map((src:any)=><div key={`${src.marker}:${src.url}`} style={{overflowWrap:'anywhere'}}><a href={src.url} target="_blank" rel="noopener noreferrer">[{src.marker}] {src.url}</a></div>)}<p>Evidence score: {item?.top_score==null?'—':Number(item.top_score).toFixed(3)} · Retrieval: {item?.retrieval_reason||'—'} · Tokens: {item?.input_tokens??'—'} / {item?.output_tokens??'—'}</p></div></div>})}</div><details style={{marginTop:14}}><summary>Shared Vectorize evidence ({first?.evidence?.length??0} chunks)</summary><ol>{(first?.evidence??[]).map((e:any)=><li key={e.n}><a href={e.url} target="_blank" rel="noopener noreferrer">[{e.n}] {e.title}</a> · score {Number(e.score).toFixed(3)}</li>)}</ol></details></td></tr>}</React.Fragment>;
    })}</tbody>
   </table></div>
   <p style={{fontSize:12,opacity:.75}}>“Citations valid” checks marker identity only, not scientific truth. Failed provider calls are retained for investigation; exporting CSV does not certify the answers.</p>
  </>}
 </section>;
}
