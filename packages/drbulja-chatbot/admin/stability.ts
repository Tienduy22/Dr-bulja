import {SEMANTIC_CASE_COUNT} from '../../../src/chatbot/semantic.ts';
/** Admin-only repeatability diagnostics; never approve factual correctness from source-free fixtures. */
export type SemanticSnapshot={id:number;scorable?:boolean;requires_manual_source_review?:boolean;question?:string;retrieval_pass:boolean;automated_pass:boolean;reason?:string;expected_url?:string;answer_status?:string;citation_pass?:boolean;generation_failure?:string;retrieval_mode?:string;top_score?:number;selected_sources?:{url:string}[];cited_sources?:{url:string}[];generation_debug?:{primarySource?:string|null;evidenceStrategy?:string;supportingSources?:string[];citedSources?:string[];v2FallbackUsed?:boolean;evidenceFirst?:{phase:string;generatorCalls:number;verifierCalls:number;rejected:string[];uncovered:string[]}|null;documentGrounded?:{phase:string;uncovered:string[];rejected:string[];documents:string[]}|null}|null};
export type SemanticRun={started_at:string;finished_at:string;cases:SemanticSnapshot[]};
const urls=(entries?:{url:string}[])=>[...new Set((entries||[]).map(e=>e.url))].sort();
const signature=(entries?:{url:string}[])=>JSON.stringify(urls(entries));
export function stabilityReport(runs:SemanticRun[]){
 const complete=runs.filter(r=>r.cases.length===SEMANTIC_CASE_COUNT&&new Set(r.cases.map(c=>c.id)).size===SEMANTIC_CASE_COUNT&&r.cases.every(c=>Number.isInteger(c.id)&&c.id>=0&&c.id<SEMANTIC_CASE_COUNT));
 const cases=Array.from({length:SEMANTIC_CASE_COUNT},(_,id)=>{
  const perRun=complete.map(run=>run.cases.find(c=>c.id===id)!);
  const retrievalFlags=perRun.map(c=>Boolean(c.retrieval_pass));
  const citationFlags=perRun.map(c=>Boolean(c.citation_pass));
  const retrievalStable=retrievalFlags.every(v=>v===retrievalFlags[0]);
  const citationStable=citationFlags.every(v=>v===citationFlags[0]);
  const selectionStable=perRun.every(c=>signature(c.selected_sources)===signature(perRun[0]?.selected_sources));
  const citedStable=perRun.every(c=>signature(c.cited_sources)===signature(perRun[0]?.cited_sources));
  const variation=!retrievalStable||!citationStable;
  const likelyLayer=!selectionStable?'retrieval_selection_changed':!citedStable?'generation_or_citation_changed':variation?'scoring_or_answer_status_changed':'stable';
  return {id,question:perRun[0]?.question||'',retrieval_passes:retrievalFlags.filter(Boolean).length,citation_passes:citationFlags.filter(Boolean).length,run_count:perRun.length,variation,selection_stable:selectionStable,citation_stable:citedStable,likely_layer:likelyLayer,per_run:perRun.map((c,index)=>({run:index+1,retrieval_pass:c.retrieval_pass,automated_pass:c.automated_pass,citation_pass:c.citation_pass,reason:c.reason,answer_status:c.answer_status,generation_failure:c.generation_failure,top_score:c.top_score,selected_urls:urls(c.selected_sources),cited_urls:urls(c.cited_sources),primary_source:c.generation_debug?.primarySource??null,evidence_strategy:c.generation_debug?.evidenceStrategy??'not_recorded',v2_fallback_used:c.generation_debug?.v2FallbackUsed??false,v2_phase:c.generation_debug?.evidenceFirst?.phase??null,v2_rejected:c.generation_debug?.evidenceFirst?.rejected??[],document_rag_phase:c.generation_debug?.documentGrounded?.phase??null,document_rag_uncovered:c.generation_debug?.documentGrounded?.uncovered??[],document_rag_rejected:c.generation_debug?.documentGrounded?.rejected??[]}))};
 });
 const scores=complete.map((r,index)=>({
  run:index+1,started_at:r.started_at,finished_at:r.finished_at,
  retrieval:r.cases.filter(c=>c.retrieval_pass).length,
  citation:r.cases.filter(c=>c.citation_pass).length,
  manual_review_required:r.cases.filter(c=>c.scorable===false).length
 }));
 // The user-supplied scenario list has no canonical expected URLs or reference
 // answers. A stability run detects fluctuations; it cannot authorize a PASS.
 return {version:3,total_cases:SEMANTIC_CASE_COUNT,complete_runs:complete.length,
  valid_for_stability_gate:complete.length>=3,all_runs_meet_target:null,
  requires_manual_factual_review:true,scores,
  volatile_cases:cases.filter(c=>c.variation).map(c=>c.id+1),cases};
}
