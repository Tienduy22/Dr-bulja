import type {GraphEvidence,GraphRetrieval} from './graph-types.ts';
import type {ContextSource} from './complete-context.ts';
import type {SimpleItem} from './simple-answer-audit.ts';
const normalized=(s:string)=>s.replace(/\s+/g,' ');
export function graphPathHints(r:GraphRetrieval,sources:ContextSource[]){
 const proofs=r.graphProofs??[],paths=new Map<string,{sourceIds:string[];relations:{subject:string;predicate:string;object:string;sourceIds:string[]}[]}>();
 for(const e of r.evidence as GraphEvidence[]){if(!e.graphOrigin||!e.graphProofIds?.length)continue;
  const path=e.graphProofIds.map(id=>proofs.find(p=>p.proof_id===id));if(path.some(p=>!p))continue;
  const relations=path.map(p=>({subject:p!.source_id,predicate:p!.predicate,object:p!.target_id,sourceIds:sources.filter(s=>s.url===p!.url&&normalized(s.text).includes(normalized(p!.quote))).map(s=>s.id)}));
  if(relations.some(x=>!x.sourceIds.length))continue;
  paths.set(e.graphProofIds.join(':'),{sourceIds:[...new Set(relations.flatMap(r=>r.sourceIds))],relations});
 }
 return [...paths.values()];
}
export function graphClaimIssues(items:SimpleItem[],hints:ReturnType<typeof graphPathHints>){
 const issues:string[]=[];
 for(const [i,item] of items.entries()){
  const referenced=hints.filter(h=>h.sourceIds.some(id=>item.sourceIds.includes(id)));
  if(!referenced.length)continue;
  // A graph path is NOT proof of a product having been derived from a paper.
  // This v1 conservative gate leaves those causal claims outside graph answers.
  if(/\b(?:derived from|developed from|led to|commerciali[sz]ed|based on (?:the |this )?(?:paper|publication|research)|invented by|authored by|patented by)\b/i.test(item.text))issues.push(`item_${i}:graph_unsupported_causal_relation`);
  if(/\b(?:both|same technology|shared|connected|linked|relationship|related to|also (?:uses?|studies|investigates))\b/i.test(item.text)&&!referenced.some(h=>h.relations.length>1&&h.relations.every(r=>r.sourceIds.some(id=>item.sourceIds.includes(id)))))issues.push(`item_${i}:graph_missing_path_citations`);
 }
 return issues;
}
