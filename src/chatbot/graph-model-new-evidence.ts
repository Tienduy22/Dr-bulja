/** Freeze one live V3 retrieval for both models, independent of generation. */
import {retrieveStructured} from './structured-retrieve.ts';
import {graphContext,graphRetrieve} from './graph-retrieve.ts';
import {verifyTrialProofs} from './graph-trial.ts';
import {buildCompleteContext} from './complete-context.ts';
import {consultationSupplement} from './consultation-v3.ts';
import {graphTestEnv,type GuardEnv} from './abuse-guard.ts';
import {EXTENDED_CASES} from './graph-model-extended-cases.ts';
import type {Snapshot} from './graph-model-compare.ts';
export function newCaseQuery(caseId:number,question:string){
 // Resolve the implicit reference to the previous product without using either
 // model's recommendation as a search query. Retrieve both frequency options.
 if(caseId===29)return `Compare published 49 GHz and 51.5 GHz compact SIW bandpass filters, RF power handling 1.5 W and operating temperature 85°C. ${question}`;
 return question;
}
export async function prepareNewEvidence(env:GuardEnv,s:Snapshot):Promise<Snapshot>{
 const q=EXTENDED_CASES.find(c=>c.id===s.caseId);
 if(!q||q.question!==s.question)throw Error('Extended customer question missing or changed');
 const query=newCaseQuery(s.caseId,s.question);
 const run=await env.DB.prepare("SELECT mode,bm25 FROM chatbot_graph_eval_runs WHERE id=? AND status='complete'").bind(s.sourceRun).first();
 if(!run||!['expand','enrich'].includes(String(run.mode)))throw Error('Completed source Graph trial not available');
 const scoped=Object.create(graphTestEnv(env));scoped.__chatbotDeadlineMs=Date.now()+60000;scoped.CHATBOT_GRAPH_BM25_RERANK=run.bm25?'1':'0';
 const t=Date.now();const base=await retrieveStructured(scoped,query,'',true,true,true,true);
 if(base.resolution?.reason==='vector_unavailable')throw Error('Vector retrieval unavailable; resume to retry evidence preparation');
 const graph=await graphRetrieve(scoped,query,base,run.mode as 'expand'|'enrich',s.sourceRun,true);
 const gc=graphContext(graph.retrieval.evidence);
 const valid=!!gc&&graph.proofs.length>0&&await verifyTrialProofs(scoped,graph.proofs,s.sourceRun,true);
 const groups=new Map<string,typeof base.evidence>();for(const e of base.evidence){const group=groups.get(e.url)??[];group.push(e);groups.set(e.url,group);}
 const ordered:typeof base.evidence=[];for(let i=0;i<6;i++)for(const group of groups.values())if(group[i])ordered.push(group[i]);
 const context=(valid?gc!:buildCompleteContext(ordered)).map((p,i)=>({id:String(i+1),title:p.title,url:p.url,text:p.text}));
 const supplemental=consultationSupplement(s.question);
 return {...s,context,graph:{added:valid?graph.added:0,reason:base.resolution?.reason?.startsWith('route_')?base.resolution.reason:graph.added&&!valid?'proof_recheck_failed':graph.reason,proofs:valid?graph.proofs.map(p=>({id:p.proof_id,url:p.url,quote:p.quote,predicate:p.predicate,source:p.source_id,target:p.target_id,hash:p.content_hash,revision:p.revision_id})):[]},supplemental:supplemental&&'calculation' in supplemental?supplemental.calculation:null,retrievalQuery:query,evidenceOrigin:'live_v3',retrievalMs:Date.now()-t,retrievalResolution:base.resolution??null};
}
