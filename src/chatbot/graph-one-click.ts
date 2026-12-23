import {graphV3Enabled,v3Run} from './graph-v3-profile.ts';
import {v3BackfillState,v3BackfillStep} from './graph-v3-index.ts';
/** Durable admin-only workflow. No paid cron calls, no public flag changes. */
import {acquireLease,releaseLease,enabled,graphTrialBudgetState,graphTestEnv} from './abuse-guard.ts';
import {startGraphIndexRun,graphIndexTick,pauseGraphIndex} from './graph-indexer.ts';
import {validationStep} from './graph-validation.ts';
import {trialCandidates,trialQuestionPool} from './graph-trial.ts';
import {startGraphEval,nextGraphEval,controlGraphEval,graphPreflightState,graphPreflightStep,type EvalEnv} from './graph-benchmark.ts';
export async function oneClickState(env:EvalEnv){
 const job=await env.DB.prepare('SELECT * FROM chatbot_graph_one_click WHERE id=1').first();
 const scan=await env.DB.prepare('SELECT status,batches,last_status FROM chatbot_graph_index_run WHERE id=1').first();
 const counts=(await env.DB.prepare("SELECT COALESCE(v.verdict,'unclassified') verdict,COUNT(*) count FROM chatbot_graph_edge_evidence p JOIN chatbot_graph_snapshots s ON s.id=p.snapshot_id AND s.state='active' JOIN chatbot_graph_documents d ON d.id=s.document_id AND d.active_snapshot=s.id LEFT JOIN chatbot_graph_proof_validation v ON v.proof_id=p.id WHERE p.state='pending' GROUP BY COALESCE(v.verdict,'unclassified')").all()).results??[];
 const run=job?.run_id?await env.DB.prepare('SELECT id,status,paused FROM chatbot_graph_eval_runs WHERE id=?').bind(job.run_id).first():null;
 const cases=run?await env.DB.prepare("SELECT COUNT(*) total,COALESCE(SUM(CASE WHEN status IN ('complete','error') THEN 1 ELSE 0 END),0) finished,COALESCE(SUM(CASE WHEN status='error' THEN 1 ELSE 0 END),0) errors,COALESCE(SUM(CASE WHEN status='complete' AND (json_extract(result_json,'$.baseline.status')='generation_failed' OR json_extract(result_json,'$.hybrid.status')='generation_failed') THEN 1 ELSE 0 END),0) generation_failures,COALESCE(SUM(CASE WHEN status='complete' AND json_extract(result_json,'$.graph.added')>0 THEN 1 ELSE 0 END),0) graph_hits FROM chatbot_graph_eval_cases WHERE run_id=?").bind(run.id).first():null;
 const preflight=run?await graphPreflightState(env,String(run.id)):null;
 const trial=run?await env.DB.prepare('SELECT COUNT(*) n FROM chatbot_graph_trial_proofs WHERE run_id=?').bind(run.id).first():null;
 const v3=graphV3Enabled(env);const backfill=v3?await v3BackfillState(env):null;const profile=run?await v3Run(env,String(run.id)):null;
 return {job,scan,counts,run,cases,preflight,v3,backfill,profile:profile?'graph_trial_v3':run?'graph_trial_v2':null,budgets:await graphTrialBudgetState(env),trialProofs:Number(trial?.n??0),enabled:enabled(env)&&env.CHATBOT_GRAPH_INDEX_ENABLED==='1'&&env.CHATBOT_RAG_ARCHITECTURE==='structured_vector_v2'&&(env as EvalEnv&{CHATBOT_GRAPH_VALIDATE_ENABLED?:string}).CHATBOT_GRAPH_VALIDATE_ENABLED!=='0'};
}
export async function oneClickStart(env:EvalEnv){
 const state=await oneClickState(env);if(!state.enabled)return {status:'disabled'};
 const lease=await acquireLease(env,'graph-one-click','graph-one-click',{global:1,perActor:1});if(!lease)return {status:'busy'};
 try{
  // Resume existing paid run, rather than starting over. A finished run needs explicit new start.
  const current=await oneClickState(env);
  if(current.run?.status==='cancelled'){await env.DB.prepare("UPDATE chatbot_graph_one_click SET status='idle',phase='index',run_id=NULL WHERE id=1").run();}
  if(current.job?.phase==='index'&&current.scan?.status==='running')await pauseGraphIndex(env,false);
  if(current.job?.phase==='evaluate'&&current.run?.status==='running'&&current.run.paused)await controlGraphEval(env,String(current.run.id),'resume');
  await env.DB.prepare("UPDATE chatbot_graph_one_click SET status='running',phase=CASE WHEN status IN ('idle','complete') THEN 'index' ELSE phase END,run_id=CASE WHEN status IN ('idle','complete') THEN NULL ELSE run_id END,last_status='started',updated_at=CURRENT_TIMESTAMP WHERE id=1").run();
  return {status:'running'};
 }finally{await releaseLease(env,lease);}
}
export async function oneClickPause(env:EvalEnv){const r=await env.DB.prepare("UPDATE chatbot_graph_one_click SET status='paused',last_status='paused',updated_at=CURRENT_TIMESTAMP WHERE id=1 AND status='running' RETURNING phase").all();if(r.results?.[0]?.phase==='index')await pauseGraphIndex(env,true);return {status:'paused'};}
export async function oneClickStep(env:EvalEnv){
 if(!enabled(env))return {status:'disabled'};
 const lease=await acquireLease(env,'graph-one-click','graph-one-click',{global:1,perActor:1});if(!lease)return {status:'busy'};
 const change=async(phase:string,status:string,last:string)=>{await env.DB.prepare("UPDATE chatbot_graph_one_click SET phase=?,status=?,last_status=?,updated_at=CURRENT_TIMESTAMP WHERE id=1 AND status='running' AND EXISTS(SELECT 1 FROM chatbot_guard_leases WHERE id=? AND expires_at>CURRENT_TIMESTAMP)").bind(phase,status,last,lease).run();return {status,phase,last_status:last};};
 let phase='index';
 try{
  const state=await oneClickState(env);phase=String(state.job?.phase??'index');if(state.job?.status!=='running')return {status:state.job?.status??'idle'};if(!state.enabled)return change(phase,'blocked','disabled');
  if(phase==='index'){
   if(state.scan?.status==='complete'){
    if(state.v3&&Number(state.backfill?.done)<Number(state.backfill?.total)){
     const r=await v3BackfillStep(graphTestEnv(env));if(['processed','source_changed','busy'].includes(r.status))return change(phase,'running','v3_backfill_'+r.status);
     if(r.status!=='complete')return change(phase,'blocked','v3_backfill_'+r.status);
    }
    return change('validate','running','existing_scan_reused');
   }
   if(state.scan?.status!=='running'){await startGraphIndexRun(env);return change('index','running','index_started');}
   const r=await graphIndexTick(graphTestEnv(env),true);if(r.status==='scan_wrapped')return change(state.v3?'index':'validate','running',r.status);
   if(['budget_denied','disabled','busy_or_paused','lease_lost','index_error'].includes(r.status))return change(phase,'blocked',r.status);
   return change(phase,'running',r.status);
  }
  if(phase==='validate'){
   const r=await validationStep(graphTestEnv(env));if(r.status==='complete')return change('prepare','running','validation_complete');
   if(r.status==='processed'||r.status==='source_changed')return change(phase,'running',r.status);
   return change(phase,'blocked','diagnostic' in r?String(r.diagnostic??r.status):r.status);
  }
  if(phase==='prepare'){
   const candidates=await trialCandidates(env,state.v3);
   if(!candidates.length){const verified=await env.DB.prepare("SELECT id FROM chatbot_graph_edge_evidence WHERE state='verified' LIMIT 1").first();if(!verified)return change(phase,'blocked','no_eligible_trial_proofs');}
   const questions=await trialQuestionPool(env,candidates,state.v3);if(!questions.length)return change(phase,'blocked','no_distinct_related_documents');
   await startGraphEval(env,'expand',questions,true,candidates);
   return {status:'running',phase:'evaluate',last_status:'trial_created'};
  }
  if(phase==='evaluate'){
   if(!state.run||state.run.status==='cancelled')return change(phase,'blocked','evaluation_missing_or_cancelled');
   if(state.run.status==='complete')return change('complete','complete','evaluation_finished');
   if(state.run.paused)return change(phase,'blocked','evaluation_paused');
   if(Number(state.preflight?.checked)!==Number(state.preflight?.total)||!Number(state.preflight?.targeted_hits)){
    const pre=await graphPreflightStep(env,String(state.run.id));
    if(pre.status==='preflight_checked'||pre.status==='preflight_busy')return change(phase,'running',pre.status);
    if(pre.status==='preflight_no_targeted_expansion'){await controlGraphEval(env,String(state.run.id),'cancel');return change(phase,'blocked',pre.status);}
    if(pre.status!=='preflight_passed')return change(phase,'blocked',pre.status);
   }
   const r=await nextGraphEval(env,String(state.run.id));
   if(r.status==='no_pending_case'){const after=await oneClickState(env);return after.run?.status==='complete'?change('complete','complete','evaluation_finished'):change(phase,'blocked','case_in_progress');}
   if(r.status==='preflight_drift'){await controlGraphEval(env,String(state.run.id),'cancel');return change(phase,'blocked',r.status);}
   if(['complete_case','generation_failed','error'].includes(r.status))return change(phase,'running',r.status);
   return change(phase,'blocked',r.status);
  }
  return change('complete','complete','evaluation_finished');
 }catch(error){const m=error instanceof Error?error.message:'';const reason=/cooldown/i.test(m)?'benchmark_cooldown':/budget reached/i.test(m)?'benchmark_budget_denied':/already running|evaluation is active|admission busy/i.test(m)?'other_benchmark_active':m==='One graph pair is already processing'?'evaluation_busy':'workflow_error';console.warn('[chatbot][graph-one-click]',{phase,reason});return change(phase,'blocked',reason);}
 finally{await releaseLease(env,lease);}
}
