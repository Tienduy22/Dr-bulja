import {graphV3Enabled,v3Run,V3_HOLDOUTS} from './graph-v3-profile.ts';
/** Admin-only retrieval A/B. One pair per explicit action, same baseline evidence.
 * Does not change the 20x3 benchmark or public settings. All paid calls use
 * existing OpenAI guard; shared admission lock/cooldown/run budget prevent bypass. */
import {acquireLease,releaseLease,enabled,reserveCredits,budgetCap,reserveGraphTrialPair,graphTestEnv,graphTestActive,type GuardEnv} from './abuse-guard.ts';
import {ensureBenchmarkSchema} from './multi-model-benchmark.ts';
import {retrieveStructured} from './structured-retrieve.ts';
import {simpleGroundedAnswer} from './simple-grounded.ts';
import {graphRetrieve,graphContext} from './graph-retrieve.ts';
import {verifyProofs} from './graph-store.ts';
import {verifyTrialProofs,trialCandidates} from './graph-trial.ts';
import {SEMANTIC_CASES} from './semantic.ts';
import {hash,ANSWER_MODEL} from './shared.ts';
import type {GraphEnv} from './graph-types.ts';
export type EvalEnv=GraphEnv&GuardEnv;
export async function graphEvalAdmission(env:GuardEnv){
 const exists=await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='chatbot_graph_eval_runs'").first();
 if(!exists)return;
 const active=await env.DB.prepare("SELECT id FROM chatbot_graph_eval_runs WHERE status='running' LIMIT 1").first();if(active)throw Error('A Graph A/B run is active; finish or cancel it before starting a model benchmark');
 const last=await env.DB.prepare('SELECT created_at FROM chatbot_graph_eval_runs ORDER BY created_at DESC LIMIT 1').first();
 enforceCooldown(env,last?.created_at);
}
function enforceCooldown(env:GuardEnv,last:unknown){if(graphTestActive(env))return;const minutes=Math.max(1,Math.min(1440,Number(env.CHATBOT_BENCHMARK_COOLDOWN_MINUTES)||60));if(last&&Date.now()-Date.parse(String(last).replace(' ','T')+(String(last).endsWith('Z')?'':'Z'))<minutes*60000)throw Error(`Shared benchmark cooldown: ${minutes} minutes`);}
const requireGuard=(env:EvalEnv)=>{if(!enabled(env))throw Error('Graph evaluation requires active anti-spam / AI budgets');if(env.CHATBOT_RAG_ARCHITECTURE!=='structured_vector_v2')throw Error('Graph evaluation requires V5 architecture');};
export async function startGraphEval(env:EvalEnv,mode:'enrich'|'expand',additional:string[],bm25=false,trial?:Awaited<ReturnType<typeof trialCandidates>>){
 requireGuard(env);if(!['enrich','expand'].includes(mode)||!Array.isArray(additional)||additional.length>50||additional.some(q=>typeof q!=='string'||!q.trim()||q.length>500))throw Error('Invalid graph evaluation inputs');
 const v3=!!trial&&graphV3Enabled(env);
 if(trial)env=graphTestEnv(env);
 await ensureBenchmarkSchema(env.DB);
 const lease=await acquireLease(env,'benchmark-start','benchmark-admission',{global:1,perActor:1});if(!lease)throw Error('Benchmark admission busy');
 try{
  const {assertNoGraphModelRun}=await import('./graph-model-compare.ts');await assertNoGraphModelRun(env);
  const existing=await env.DB.prepare("SELECT id FROM chatbot_graph_eval_runs WHERE status='running' LIMIT 1").first();if(existing){if(trial)throw Error('Another Graph evaluation is active; finish it before starting a trial');return {id:String(existing.id),resumed:true};}
  const legacy=await env.DB.prepare('SELECT status,created_at FROM chatbot_benchmark_runs ORDER BY created_at DESC LIMIT 1').first();if(await env.DB.prepare("SELECT id FROM chatbot_benchmark_runs WHERE status='running' LIMIT 1").first())throw Error('Multi-model benchmark already running');enforceCooldown(env,legacy?.created_at);
  const prior=await env.DB.prepare('SELECT created_at FROM chatbot_graph_eval_runs ORDER BY created_at DESC LIMIT 1').first();enforceCooldown(env,prior?.created_at);
  const cap=Math.max(1,Math.min(20,Number(env.CHATBOT_BENCHMARK_DAILY_RUNS)||2));if(!await reserveCredits(env,'benchmark-runs',1,cap))throw Error('Shared benchmark run budget reached');
  const id=crypto.randomUUID(),questions=[...SEMANTIC_CASES.map(c=>c.question),...(v3?V3_HOLDOUTS:[]),...additional.map(q=>q.trim())];
  const stmts=[env.DB.prepare("INSERT INTO chatbot_graph_eval_runs(id,mode,bm25,status) VALUES(?,?,?,'running')").bind(id,mode,Number(bm25)),env.DB.prepare('INSERT INTO chatbot_graph_eval_cases(run_id,case_id,question) SELECT ?,CAST(key AS INTEGER),value FROM json_each(?)').bind(id,JSON.stringify(questions))];
  if(trial){stmts.push(env.DB.prepare('INSERT INTO chatbot_graph_trial_runs(run_id) VALUES(?)').bind(id),env.DB.prepare("INSERT INTO chatbot_graph_trial_proofs(run_id,proof_id,fingerprint) SELECT ?,json_extract(value,'$.id'),json_extract(value,'$.fingerprint') FROM json_each(?)").bind(id,JSON.stringify(trial.map(p=>({id:p.id,fingerprint:p.fingerprint})))),env.DB.prepare("UPDATE chatbot_graph_one_click SET phase='evaluate',run_id=?,last_status='trial_created',updated_at=CURRENT_TIMESTAMP WHERE id=1").bind(id));}
  if(v3)stmts.push(env.DB.prepare("INSERT INTO chatbot_graph_v3_runs(run_id,targeted_start) VALUES(?,?)").bind(id,SEMANTIC_CASES.length+V3_HOLDOUTS.length));
  await env.DB.batch(stmts);
  return {id,total:questions.length};
 }finally{await releaseLease(env,lease);}
}
export async function graphEvalStatus(env:EvalEnv){
 const run=await env.DB.prepare('SELECT * FROM chatbot_graph_eval_runs ORDER BY created_at DESC LIMIT 1').first();if(!run)return {run:null,cases:[]};
 const cases=(await env.DB.prepare('SELECT case_id,question,status,result_json,review_json,error,attempts FROM chatbot_graph_eval_cases WHERE run_id=? ORDER BY case_id LIMIT 70').bind(run.id).all()).results??[];
 const hasTrial=await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='chatbot_graph_trial_runs'").first();
 const trial=hasTrial?!!await env.DB.prepare('SELECT run_id FROM chatbot_graph_trial_runs WHERE run_id=?').bind(run.id).first():false;
 const profile=trial?await v3Run(env,String(run.id)):null;
 return {run:{...run,trial,profile:profile?'graph_trial_v3':trial?'graph_trial_v2':'graph_eval'},cases:cases.map((c:any)=>({id:c.case_id,group:profile?(Number(c.case_id)<SEMANTIC_CASES.length?'customer_regression':Number(c.case_id)<Number(profile.targeted_start)?'independent_holdout':'graph_positive_control'):undefined,question:c.question,status:c.status,result:c.result_json?JSON.parse(c.result_json):null,review:c.review_json?JSON.parse(c.review_json):null,error:c.error,attempts:c.attempts}))};
}
/** Preflight only embeds and reads live evidence. No synthesis/audit or pair credits. */
export async function graphPreflightState(env:EvalEnv,id:string){
 const profile=await v3Run(env,id);
 return await env.DB.prepare(`SELECT COUNT(*) total,COALESCE(SUM(CASE WHEN json_extract(result_json,'$.preflight.version') IN (2,3) THEN 1 ELSE 0 END),0) checked,COALESCE(SUM(CASE WHEN json_extract(result_json,'$.preflight.added')>0 THEN 1 ELSE 0 END),0) hits,COALESCE(SUM(CASE WHEN case_id>=? AND json_extract(result_json,'$.preflight.newDocuments')>0 THEN 1 ELSE 0 END),0) targeted_hits FROM chatbot_graph_eval_cases WHERE run_id=?`).bind(Number(profile?.targeted_start??SEMANTIC_CASES.length),id).first();
}
export async function graphPreflightStep(env:EvalEnv,id:string){
 requireGuard(env);const db=env.DB;
 const profile=await v3Run(env,id);const v3=!!profile;const targetedStart=Number(profile?.targeted_start??SEMANTIC_CASES.length);
 const run=await db.prepare("SELECT r.* FROM chatbot_graph_eval_runs r JOIN chatbot_graph_trial_runs t ON t.run_id=r.id WHERE r.id=? AND r.status='running' AND r.paused=0").bind(id).first();if(!run)return {status:'preflight_inactive'};
 env=graphTestEnv(env);
 const lease=await acquireLease(env,'graph-eval','graph-eval',{global:1,perActor:1});if(!lease)return {status:'preflight_busy'};
 try{
  const item=await db.prepare("SELECT case_id,question FROM chatbot_graph_eval_cases WHERE run_id=? AND status='pending' AND result_json IS NULL ORDER BY CASE WHEN case_id>=? THEN 0 ELSE 1 END,case_id LIMIT 1").bind(id,targetedStart).first();
  if(!item){const state=await graphPreflightState(env,id);return {status:Number(state?.targeted_hits)>0&&Number(state?.checked)===Number(state?.total)?'preflight_passed':'preflight_no_targeted_expansion'};}
  if(!await reserveCredits(env,'graph_trial_preflight',1,budgetCap(env,'graph_trial_preflight')))return {status:'preflight_budget_denied'};
  const scoped=Object.create(env) as EvalEnv&{CHATBOT_GRAPH_BM25_RERANK?:string};scoped.__chatbotDeadlineMs=Date.now()+30000;scoped.CHATBOT_GRAPH_BM25_RERANK=run.bm25?'1':'0';
  const q=String(item.question),base=await retrieveStructured(scoped,q,'',true,true,true,v3);
  const graph=await graphRetrieve(scoped,q,base,run.mode,id,v3);
  const valid=graph.proofs.length>0&&!!graphContext(graph.retrieval.evidence)&&await verifyTrialProofs(scoped,graph.proofs,id,v3);
  const preflight={version:v3?3:2,reason:v3&&base.resolution?.reason?.startsWith('route_')?base.resolution.reason:graph.added&&!valid?'proof_recheck_failed':graph.reason,added:valid?graph.added:0,newDocuments:valid?new Set(graph.retrieval.evidence.filter(e=>!base.evidence.some(b=>b.url===e.url)).map(e=>e.url)).size:0,edges:graph.edges,elapsedMs:graph.elapsedMs,seedCount:base.graphSeeds?.length??0,vectorResolution:base.resolution,proofIds:valid?graph.proofs.map(p=>p.proof_id):[]};
  const saved=await db.prepare("UPDATE chatbot_graph_eval_cases SET result_json=? WHERE run_id=? AND case_id=? AND status='pending' AND result_json IS NULL AND EXISTS(SELECT 1 FROM chatbot_graph_eval_runs WHERE id=? AND status='running' AND paused=0) AND EXISTS(SELECT 1 FROM chatbot_guard_leases WHERE id=? AND expires_at>CURRENT_TIMESTAMP)").bind(JSON.stringify({preflight}),id,item.case_id,id,lease).run();
  return {status:Number(saved.meta?.changes)===1?'preflight_checked':'preflight_claim_lost'};
 }catch(error){console.warn('[chatbot][graph-preflight]',{reason:'retrieval_failed'});return {status:'preflight_error'};}finally{await releaseLease(env,lease);}
}
export async function nextGraphEval(env:EvalEnv,id:string){
 requireGuard(env);const db=env.DB;
 const run=await db.prepare("SELECT * FROM chatbot_graph_eval_runs WHERE id=? AND status='running' AND paused=0").bind(id).first();if(!run)throw Error('Graph run is not active');
 const trialTable=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='chatbot_graph_trial_runs'").first();
 const trial=trialTable?!!await db.prepare('SELECT run_id FROM chatbot_graph_trial_runs WHERE run_id=?').bind(id).first():false;
 const profile=trial?await v3Run(env,id):null;const v3=!!profile;const targetedStart=Number(profile?.targeted_start??SEMANTIC_CASES.length);
 if(trial)env=graphTestEnv(env);
 const lease=await acquireLease(env,'graph-eval','graph-eval',{global:1,perActor:1});if(!lease)throw Error('One graph pair is already processing');
 const token=crypto.randomUUID();let caseId:number|undefined;
 try{
  if(trial){const preflight=await graphPreflightState(env,id);if(Number(preflight?.checked)!==Number(preflight?.total)||!Number(preflight?.targeted_hits))return {status:'preflight_required'};}
  // Expired work can retry once; after two attempts report errors, never infinite paid retries.
  await db.prepare("UPDATE chatbot_graph_eval_cases SET status='error',error='interrupted_twice',claim_token=NULL WHERE run_id=? AND status='running' AND locked_until<=CURRENT_TIMESTAMP AND attempts>=2").bind(id).run();
  const item=await db.prepare("SELECT case_id,question,attempts,result_json FROM chatbot_graph_eval_cases WHERE run_id=? AND (status='pending' OR (status='running' AND locked_until<=CURRENT_TIMESTAMP AND attempts<2)) ORDER BY CASE WHEN json_extract(result_json,'$.preflight.newDocuments')>0 AND case_id>=? THEN 0 ELSE 1 END,case_id LIMIT 1").bind(id,targetedStart).first();
  if(!item){await finishIfDone(env,id);return {status:'no_pending_case'};}
  // Trial reservations are atomic; ordinary Admin admission is unchanged.
  if(trial){const denied=await reserveGraphTrialPair(env);if(denied)return {status:denied};}
  else if(!await reserveCredits(env,'admin',1,budgetCap(env,'admin'))||!await reserveCredits(env,'benchmark:openai',2,budgetCap(env,'benchmark:openai')))return {status:'budget_denied'};
  const claim=await db.prepare("UPDATE chatbot_graph_eval_cases SET status='running',claim_token=?,locked_until=datetime('now','+3 minutes'),attempts=attempts+1 WHERE run_id=? AND case_id=? AND EXISTS(SELECT 1 FROM chatbot_graph_eval_runs r WHERE r.id=chatbot_graph_eval_cases.run_id AND r.status='running' AND r.paused=0) AND (status='pending' OR (status='running' AND locked_until<=CURRENT_TIMESTAMP AND attempts<2)) RETURNING case_id").bind(token,id,item.case_id).all();if(claim.results?.length!==1)return {status:'claim_lost'};
  caseId=Number(item.case_id);
  const scoped=Object.create(env) as EvalEnv&{CHATBOT_GRAPH_BM25_RERANK?:string};scoped.__chatbotDeadlineMs=Date.now()+150000;scoped.CHATBOT_GRAPH_BM25_RERANK=run.bm25?'1':'0';
  const q=String(item.question),started=Date.now();const base=await retrieveStructured(scoped,q,'',true,true,trial,v3);const vectorMs=Date.now()-started;
  const graph=await graphRetrieve(scoped,q,base,run.mode,trial?id:undefined,v3);
  const valid=graph.proofs.length>0&&!!graphContext(graph.retrieval.evidence)&&await (trial?verifyTrialProofs(scoped,graph.proofs,id,v3):verifyProofs(scoped,graph.proofs));
  const preflight=trial?JSON.parse(String(item.result_json??'{}')).preflight:undefined;
  // Targeted positive-control cases go first. If their graph path vanished after
  // preflight, do not spend OpenAI calls on a misleading fallback pair.
  if(trial&&caseId>=targetedStart&&preflight?.newDocuments>0&&(!valid||!graph.retrieval.evidence.some(e=>!base.evidence.some(b=>b.url===e.url)))){
   await db.prepare("UPDATE chatbot_graph_eval_cases SET status='error',error='preflight_drift',result_json=?,claim_token=NULL,locked_until=NULL WHERE run_id=? AND case_id=? AND claim_token=?").bind(JSON.stringify({preflight,graph:{reason:graph.reason,added:0,edges:graph.edges}}),id,caseId,token).run();
   return {status:'preflight_drift',case_id:caseId};
  }
  // A/B runs are canonical-English only. Same evidence snapshot for both.
  const runMode=async(r:typeof base|typeof graph.retrieval)=>{const t=Date.now();const a=await simpleGroundedAnswer(scoped,q,[],r,true,true,trial,v3);return {answer:a.answer,status:a.status,sources:a.sources,trace:(a as any).simpleGrounded??null,...(v3?{consultation:(a as any).consultation??null,evidenceAudit:(a as any).evidenceAudit??null}:{}),ms:Date.now()-t};};
  const providerStop=<T extends {trace:any}>(a:T)=>trial&&a.trace?.issues?.some((x:string)=>x.startsWith('provider_stop:'));
  const skipped=(a:Awaited<ReturnType<typeof runMode>>)=>({answer:'Not run because the paired provider call failed.',status:'generation_failed' as const,sources:[],trace:a.trace,ms:0,skippedProviderFailure:true});
  let off,hybrid;const alternate=caseId%2===1&&valid;
  if(alternate){hybrid=await runMode(graph.retrieval);off=providerStop(hybrid)?skipped(hybrid):await runMode(base);}else{off=await runMode(base);hybrid=providerStop(off)?skipped(off):valid?await runMode(graph.retrieval):{...off,ms:0,reusedBaseline:true};}
  const fresh=!valid||await (trial?verifyTrialProofs(scoped,graph.proofs,id,v3):verifyProofs(scoped,graph.proofs));
  if(!fresh)hybrid={answer:'Graph proof changed during evaluation',status:'generation_failed',sources:[],trace:null,ms:hybrid.ms};
  const ids=base.graphSeeds??[],fingerprint=await hash(JSON.stringify(base.evidence.map(e=>[e.url,e.text])));
  const result={...(trial?{preflight,vectorProfile:v3?'graph_trial_v3':'graph_trial_v2'}:{}),provisionalGraphTrial:trial,model:ANSWER_MODEL,question:q,vector_ms:vectorMs,vector_fingerprint:fingerprint,seed_ids:ids,baseline:off,hybrid,graph:{mode:run.mode,reason:!fresh?'proof_changed':v3&&base.resolution?.reason?.startsWith('route_')?base.resolution.reason:graph.added&&!valid?'proof_recheck_failed':graph.reason,added:valid&&fresh?graph.added:0,edges:graph.edges,elapsedMs:graph.elapsedMs,proofs:valid&&fresh?graph.proofs.map(p=>({id:p.proof_id,url:p.url,quote:p.quote,predicate:p.predicate,source:p.source_id,target:p.target_id,hash:p.content_hash,revision:p.revision_id})):[]},reviewRequired:true,...(v3?{quality:{newGraphSourcesCited:hybrid.sources.filter(s=>graph.retrieval.evidence.some(e=>e.url===s.url&&(e as any).graphOrigin)&&!base.evidence.some(e=>e.url===s.url)).map(s=>s.url),reviewed:false}}:{})};
  const saved=await db.prepare("UPDATE chatbot_graph_eval_cases SET status='complete',result_json=?,claim_token=NULL,locked_until=NULL WHERE run_id=? AND case_id=? AND claim_token=? AND locked_until>CURRENT_TIMESTAMP").bind(JSON.stringify(result),id,caseId,token).run();
  if(Number(saved.meta?.changes)!==1)return {status:'lease_lost'};
  await finishIfDone(env,id);const sharedBudgetStop=trial&&[off,hybrid].some(a=>a.trace?.issues?.includes('provider_stop:budget_denied'));return {status:sharedBudgetStop?'shared_openai_budget_denied':providerStop(off)||providerStop(hybrid)?'provider_failure':trial&&(off.status==='generation_failed'||hybrid.status==='generation_failed')?'generation_failed':'complete_case',case_id:caseId};
 }catch{if(caseId!==undefined)await db.prepare("UPDATE chatbot_graph_eval_cases SET status='error',error='evaluation_failed',claim_token=NULL,locked_until=NULL WHERE run_id=? AND case_id=? AND claim_token=?").bind(id,caseId,token).run();await finishIfDone(env,id);return {status:'error',case_id:caseId};}
 finally{await releaseLease(env,lease);}
}
async function finishIfDone(env:EvalEnv,id:string){await env.DB.prepare("UPDATE chatbot_graph_eval_runs SET status='complete',completed_at=CURRENT_TIMESTAMP WHERE id=? AND status='running' AND NOT EXISTS(SELECT 1 FROM chatbot_graph_eval_cases WHERE run_id=? AND status IN ('pending','running'))").bind(id,id).run();}
export async function controlGraphEval(env:EvalEnv,id:string,action:'pause'|'resume'|'cancel'){
 if(action==='cancel')await env.DB.prepare("UPDATE chatbot_graph_eval_runs SET status='cancelled',completed_at=CURRENT_TIMESTAMP WHERE id=? AND status='running' AND NOT EXISTS(SELECT 1 FROM chatbot_graph_eval_cases WHERE run_id=? AND status='running' AND locked_until>CURRENT_TIMESTAMP)").bind(id,id).run();
 else await env.DB.prepare("UPDATE chatbot_graph_eval_runs SET paused=? WHERE id=? AND status='running'").bind(Number(action==='pause'),id).run();return graphEvalStatus(env);
}
export async function reviewGraphEval(env:EvalEnv,id:string,caseId:number,review:{baselineCorrect:boolean;hybridCorrect:boolean;citationsCorrect:boolean;relationsCorrect:boolean;multiHop:boolean;notes:string}){
 const result=await env.DB.prepare("UPDATE chatbot_graph_eval_cases SET review_json=? WHERE run_id=? AND case_id=? AND status='complete'").bind(JSON.stringify(review),id,caseId).run();if(Number(result.meta?.changes)!==1)throw Error('Case not ready');return {ok:true};
}
