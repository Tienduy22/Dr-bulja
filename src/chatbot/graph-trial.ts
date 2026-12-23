/** Evaluation only: provisional AI recommendations never become verified/public. */
import {PROOF_SELECT,validProof} from './graph-store.ts';
import {proofFingerprint,ruleTriage} from './graph-validation.ts';
import {liveSources} from './graph-source.ts';
import {VOCABULARY,matchesAlias,referenceLike} from './graph-ontology.ts';
import type {Env} from './shared.ts';
import type {GraphProof} from './graph-types.ts';
type TrialRow={proof_id:string;fingerprint:string;support:string;verdict:string;reason:string;method:string};
// Extra conservative gate for existing v1 recommendations, which sometimes
// confuse citations or prior art with the document's own work.
export function trialDirectSupport(p:GraphProof,r:TrialRow){
 const q=p.quote, node=VOCABULARY.find(n=>`entity:${n.key}`===p.target_id);
 if(!node||r.verdict!=='recommend_approve'||r.reason!=='direct_support'||r.method!=='ai'||!r.support||!q.includes(r.support)||!matchesAlias(r.support,node.aliases)||ruleTriage(p))return false;
 if(/\b(?:previously|prior art|previous studies|earlier work|already found use|we are interested|in the literature|international patent|patent application|et al\.?|references?)\b|^\s*[,;“"]|^\s*(?:in|according to)\s*\[\d+\]|https?:\/\//i.test(q))return false;
 // Direct current-document attribution or explicit named device construction.
 return /\b(?:this (?:paper|study|article|work|invention|product|device)|we (?:report|present|investigate|study|address|use|fabricat\w*|demonstrat\w*|describe)|in this invention|the main idea of the invention|is disclosed|are introduced and described|is fabricated|were fabricated|is a conductor loaded)\b/i.test(q);
}
export async function trialCandidates(env:Env,v3=false){
 const rows=(await env.DB.prepare(`${PROOF_SELECT} WHERE p.state='pending' AND EXISTS(SELECT 1 FROM chatbot_graph_proof_validation v WHERE v.proof_id=p.id AND v.verdict='recommend_approve') ORDER BY p.id LIMIT ${v3?400:100}`).all()).results as GraphProof[];
 const output:{id:string;fingerprint:string;proof:GraphProof}[]=[];
 const seen=new Set<string>();
 // Keep reads within the D1 variable limit and bounded source lookups.
 for(let i=0;i<rows.length;i+=15){const batch=rows.slice(i,i+15),live=await liveSources(env,batch);
  const recs=(await env.DB.prepare(`SELECT * FROM chatbot_graph_proof_validation WHERE proof_id IN (${batch.map(()=>'?').join(',')})`).bind(...batch.map(p=>p.proof_id)).all()).results as TrialRow[];
  for(const p of batch){const rec=recs.find(r=>r.proof_id===p.proof_id),key=p.edge_id+'\n'+p.snapshot_id;
   if((v3&&referenceLike(p.quote))||!rec||seen.has(key)||!validProof(p,live)||!trialDirectSupport(p,rec)||rec.fingerprint!==await proofFingerprint(p))continue;
   seen.add(key);output.push({id:p.proof_id,fingerprint:rec.fingerprint,proof:p});
  }
 }
 return output;
}
export function trialWhere(runId?:string){return runId?"(p.state='verified' OR (p.state='pending' AND EXISTS(SELECT 1 FROM chatbot_graph_trial_proofs t WHERE t.run_id=? AND t.proof_id=p.id)))":"p.state='verified'";}
export async function eligibleTrialProofs(env:Env,rows:GraphProof[],runId:string,v3=false){
 if(!rows.length)return [];
 const ids=[...new Set(rows.map(p=>p.proof_id))];
 const recs=(await env.DB.prepare(`SELECT p.id AS proof_id,p.state,t.fingerprint AS trial_fingerprint,v.fingerprint,v.verdict,v.reason,v.method,v.support FROM chatbot_graph_edge_evidence p LEFT JOIN chatbot_graph_trial_proofs t ON t.proof_id=p.id AND t.run_id=? LEFT JOIN chatbot_graph_proof_validation v ON v.proof_id=p.id WHERE p.id IN (${ids.map(()=>'?').join(',')})`).bind(runId,...ids).all()).results as (TrialRow&{state:string;trial_fingerprint:string})[];
 const result:GraphProof[]=[];
 for(const p of rows){if(v3&&referenceLike(p.quote))continue;const r=recs.find(x=>x.proof_id===p.proof_id);if(r?.state==='verified'||(r?.state==='pending'&&r.trial_fingerprint===r.fingerprint&&r.fingerprint===await proofFingerprint(p)&&trialDirectSupport(p,r)))result.push(p);}
 return result;
}
export async function verifyTrialProofs(env:Env,proofs:GraphProof[],runId:string,v3=false){
 if(!proofs.length||proofs.length>30)return false;
 try{const ids=[...new Set(proofs.map(p=>p.proof_id))];const current=(await env.DB.prepare(`${PROOF_SELECT} WHERE ${trialWhere(runId)} AND p.id IN (${ids.map(()=>'?').join(',')})`).bind(runId,...ids).all()).results as GraphProof[];
 const eligible=await eligibleTrialProofs(env,current,runId,v3),live=await liveSources(env,eligible);
 return proofs.every(p=>eligible.some(c=>c.proof_id===p.proof_id&&c.edge_id===p.edge_id&&c.snapshot_id===p.snapshot_id&&c.chunk_id===p.chunk_id&&c.quote===p.quote&&c.text===p.text&&c.url===p.url&&validProof(c,live)));
 }catch{return false;}
}
export function trialQuestions(candidates:Awaited<ReturnType<typeof trialCandidates>>){
 const groups=new Map<string,GraphProof[]>();for(const {proof:p} of candidates){const group=groups.get(p.target_id)??[];if(!group.some(x=>x.document_id===p.document_id||x.title.trim().toLowerCase()===p.title.trim().toLowerCase()))group.push(p);groups.set(p.target_id,group);}
 const questions:string[]=[];for(const [target,group] of groups){if(group.length<2)continue;const label=VOCABULARY.find(n=>`entity:${n.key}`===target)?.label;if(!label)continue;const q=`Which other publications or products are related to ${group[0].title} through the use or study of ${label}?`;if(q.length<=500)questions.push(q);if(questions.length>=10)break;}
 return questions;
}

// Include already reviewed sources when building targeted cases; never convert pending to verified.
export async function trialQuestionPool(env:Env,candidates:Awaited<ReturnType<typeof trialCandidates>>,v3=false){
 const rows=(await env.DB.prepare(`${PROOF_SELECT} WHERE p.state='verified' AND e.predicate IN ('STUDIES','USES_TECHNOLOGY','USES_MATERIAL') ORDER BY p.id LIMIT 100`).all()).results as GraphProof[];
 const all=[...candidates];for(let i=0;i<rows.length;i+=15){const group=rows.slice(i,i+15),live=await liveSources(env,group);for(const p of group)if(validProof(p,live)&&(!v3||!referenceLike(p.quote)))all.push({id:p.proof_id,fingerprint:await proofFingerprint(p),proof:p});}
 return trialQuestions(all);
}
