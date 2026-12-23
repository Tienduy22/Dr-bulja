import {GRAPH_LIMITS as L,documentId,type GraphResult,type GraphProof,type GraphMode,type VectorWithSeeds,type GraphEvidence,type GraphRetrieval} from './graph-types.ts';
import {graphV2Route,graphQueryTargets,trialDiscoveryQuery,isConsultation} from './graph-query-v2.ts';
import {graphEligible} from './graph-config.ts';
import {PROOF_SELECT,validProof} from './graph-store.ts';
import {liveSources} from './graph-source.ts';
import {trialWhere,eligibleTrialProofs} from './graph-trial.ts';
import {queryEntityConflict} from './entity-slots.ts';
import {bm25fScore,lexicalTokens,searchTerms} from './bm25f.ts';
import {cleanEvidenceText,buildCompleteContext} from './complete-context.ts';
import type {Env} from './shared.ts';
import type {Retrieval} from './retrieve.ts';
// Local graph expansion: document -> explicit technology/material -> document.
// No SQL from the user, no global search, no synthetic evidence or vector score.
export async function graphRetrieve(env:Env,question:string,base:VectorWithSeeds,mode:GraphMode,trialRunId?:string,trialV3=false):Promise<GraphResult>{
 const started=Date.now(),deadline=started+L.readMs;
 let observedEdges=0;
 const fallback=(reason:string):GraphResult=>({retrieval:base,proofs:[],mode,reason,edges:observedEdges,added:0,elapsedMs:Date.now()-started});
 if(mode==='off'||(!trialRunId&&!graphEligible(question))||base.retrievalMode!=='vector'||!base.graphSeeds?.length)return fallback(trialRunId?'no_vector_seed':'ineligible_or_no_seed');
 if(trialRunId&&graphV2Route(question,trialV3)!=='eligible'&&!(graphV2Route(question,trialV3)==='no_graph_topic'&&graphEligible(question)))return fallback('route_'+graphV2Route(question,trialV3));
 const explicitTargets=trialRunId?graphQueryTargets(question,trialV3):[];
 const check=()=>{if(Date.now()>=deadline)throw Error('Graph read deadline');};
 const read=async(column:'source_id'|'target_id',ids:string[],limit:number,seedChunks:string[]=[]):Promise<GraphProof[]>=>{
  check();if(!ids.length||limit<=0)return [];
  const rows=(await env.DB.prepare(`${PROOF_SELECT} WHERE ${trialWhere(trialRunId)} AND d.collection IN ('posts','products') AND e.predicate IN ('STUDIES','USES_TECHNOLOGY','USES_MATERIAL') AND e.${column} IN (${ids.map(()=>'?').join(',')}) ${column==='source_id'&&explicitTargets.length?`AND e.target_id IN (${explicitTargets.map(()=>'?').join(',')})`:''} ${seedChunks.length?`AND EXISTS (SELECT 1 FROM chatbot_chunks v WHERE v.id IN (${seedChunks.map(()=>'?').join(',')}) AND v.collection=d.collection AND v.entry_id=d.entry_id AND v.content_hash=s.content_hash AND v.status='active')`:''} ORDER BY e.id,p.id LIMIT ?`).bind(...(trialRunId?[trialRunId]:[]),...ids,...(column==='source_id'?explicitTargets:[]),...seedChunks,limit).all()).results??[];
  const eligible=trialRunId?await eligibleTrialProofs(env,rows as GraphProof[],trialRunId,trialV3):rows as GraphProof[];check();return eligible;
 };
 const run=async():Promise<GraphResult>=>{
  const seeds=[...new Set(base.graphSeeds!.map(s=>documentId(s.collection,s.entryId)))].slice(0,L.seeds),seedSet=new Set(seeds);
  const first=await read('source_id',seeds,Math.min(L.edges,15),base.graphSeeds!.slice(0,L.seeds).map(s=>s.chunkId));
  observedEdges=first.length;const live1=await liveSources(env,first);check();
  const perSeed=new Map<string,number>();
  const targets=explicitTargets;
  const anchor=trialV3?question.match(/^Which other publications or products are related to (.+?) through the use or study of /i)?.[1]:undefined;
  const norm=(x:string)=>x.toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
  const hop1=first.filter(p=>{if(anchor&&norm(p.title)!==norm(anchor))return false;if(!validProof(p,live1)||(targets.length&&!targets.includes(p.target_id)))return false;const n=perSeed.get(p.source_id)??0;if(n>=L.fanout)return false;perSeed.set(p.source_id,n+1);return true;});
  if(!hop1.length)return fallback(first.length?'seed_edges_invalid_or_topic_mismatch':'no_verified_seed_edges');
  // Each intermediary has at least one valid path from a vector-picked doc.
  const entities=[...new Set(hop1.map(p=>p.target_id))].slice(0,L.fanout);
  const second=await read('target_id',entities,trialRunId?Math.min(15,L.edges-first.length):L.edges-first.length);
  observedEdges+=second.length;const live2=await liveSources(env,second);check();
  const perEntity=new Map<string,number>(),seenDoc=new Set<string>(),proofs=new Map<string,GraphProof>(),extra:GraphEvidence[]=[];
  const baseEvidence=base.evidence,existing=new Set(baseEvidence.map(e=>`${e.url}\n${e.text}`));
  const guaranteedBase=trialRunId?buildCompleteContext(graphBaseOrder(baseEvidence),L.context-L.graphContext):[];
  const baseChars=buildCompleteContext(baseEvidence).reduce((n,s)=>n+s.text.length,0);
  // Preserve existing vector context; reserve at most 30% for graph passages.
  // The strict renderer reserves space for graph by truncating only entire passages.
  const budget=Math.min(L.graphContext,Math.floor(baseChars*3/7));let used=0;
  const add=(p:GraphProof,chain:GraphProof[])=>{
   const key=`${p.url}\n${p.text}`;if(!trialRunId&&existing.has(key))return true;
   if(trialRunId&&(guaranteedBase.some(e=>e.url===p.url&&e.text.replace(/\s+/g,' ').includes(p.quote.replace(/\s+/g,' ')))||extra.some(e=>e.url===p.url&&e.text.replace(/\s+/g,' ').includes(p.quote.replace(/\s+/g,' ')))))return true;
   if(trialRunId&&!baseEvidence.some(e=>e.url===p.url)&&!extra.some(e=>e.url===p.url)&&new Set(extra.filter(e=>!baseEvidence.some(b=>b.url===e.url)).map(e=>e.url)).size>=L.docs)return false;
   const raw=trialV3?proofWindow(p):trialRunId?p.quote:p.text;const cleaned=cleanEvidenceText(raw,4200);
   // Trial uses the exact verified sentence rather than importing an entire unrelated chunk.
   // No truncated or cleaned-away proof may be represented as an edge.
   if(!trialRunId&&existing.has(`${p.url}\n${raw}`))return true;
   if(!cleaned||!cleaned.includes(p.quote.replace(/\s+/g,' '))||used+cleaned.length>budget||extra.length>=L.chunks)return false;
   if(extra.filter(x=>x.url===p.url).length>=2)return false;
   extra.push({n:String(baseEvidence.length+extra.length+1),title:p.title,url:p.url,text:raw,score:0,kind:'chunk',graphOrigin:true,graphProofIds:chain.map(x=>x.proof_id),graphRank:extra.length+1,graphHops:chain.length});
   used+=cleaned.length;existing.add(`${p.url}\n${raw}`);return true;
  };
  const ranked=rankVerifiedCandidates(question,second.filter(p=>validProof(p,live2)&&!queryEntityConflict(trialRunId&&isConsultation(question)?trialDiscoveryQuery(question,trialV3):question,p.title)),seeds,(env as Env&{CHATBOT_GRAPH_BM25_RERANK?:string}).CHATBOT_GRAPH_BM25_RERANK==='1');
  for(const p of ranked){
   check();
   const n=perEntity.get(p.target_id)??0;if(n>=L.fanout)continue;perEntity.set(p.target_id,n+1);
   const parent=hop1.find(h=>h.target_id===p.target_id&&h.source_id!==p.source_id&&(!trialRunId||h.title.trim().toLowerCase()!==p.title.trim().toLowerCase())&&(!trialV3||norm(h.quote)!==norm(p.quote)));
   if(trialV3&&[...proofs.values()].some(x=>x.source_id!==p.source_id&&norm(x.quote)===norm(p.quote)&&norm(x.title)===norm(p.title)))continue;
   if(!parent||mode==='enrich'&&!seedSet.has(p.source_id))continue;
   const isNew=!seedSet.has(p.source_id);if(isNew&&!seenDoc.has(p.source_id)&&seenDoc.size>=L.docs)continue;
   // Include both proofs; if either cannot be included, discard this path.
   const before=extra.length,oldUsed=used,oldKeys=new Set(existing);
   if(!add(parent,[parent,p])||!add(p,[parent,p])){extra.splice(before);used=oldUsed;existing.clear();oldKeys.forEach(k=>existing.add(k));continue;}
   if(extra.length===before)continue;
   if(isNew)seenDoc.add(p.source_id);proofs.set(parent.proof_id,parent);proofs.set(p.proof_id,p);
  }
  // Enrichment can add a validated passage from a selected document even if
  // no second document shares this entity; no new candidates in enrich mode.
  if(mode==='enrich')for(const p of hop1){check();const before=extra.length;if(add(p,[p])&&extra.length>before)proofs.set(p.proof_id,p);}
  if(!extra.length)return fallback(!second.length?'no_second_hop_edges':!ranked.some(p=>hop1.some(h=>h.target_id===p.target_id&&h.source_id!==p.source_id))?'no_distinct_verified_neighbor':'no_bounded_graph_passages');
  const context=graphContext([...baseEvidence,...extra]);
  if(!context||![...proofs.values()].every(p=>context.some(s=>s.url===p.url&&s.text.replace(/\s+/g,' ').includes(p.quote.replace(/\s+/g,' ')))))return fallback('proof_context_incomplete');
  const retrieval:GraphRetrieval={...base,evidence:[...baseEvidence,...extra],matchedChunks:base.matchedChunks+extra.length,graphProofs:[...proofs.values()]};
  return {retrieval,proofs:[...proofs.values()],mode,reason:trialRunId?'provisional_graph_evidence':'verified_graph_evidence',edges:first.length+second.length,added:extra.length,elapsedMs:Date.now()-started};
 };
 let timer:ReturnType<typeof setTimeout>|undefined;
 try{return await Promise.race([run(),new Promise<GraphResult>(resolve=>{timer=setTimeout(()=>resolve(fallback('graph_timeout')),L.readMs);})]);}
 catch{return fallback('graph_unavailable');}finally{if(timer!==undefined)clearTimeout(timer);}
}
// Graph does not claim a vector similarity score. Use distinct source ordering,
// keep all graph proof passages together, and fall back to V5 if cap cannot fit.
export function graphContext(evidence:Retrieval['evidence']){
 const base=evidence.filter(e=>!(e as GraphEvidence).graphOrigin),extra=evidence.filter(e=>(e as GraphEvidence).graphOrigin);
 if(!extra.length)return null;
 const graph=buildCompleteContext(extra,L.graphContext),chars=graph.reduce((n,s)=>n+s.text.length,0);
 const vector=buildCompleteContext(graphBaseOrder(base),L.context-chars);
 const vectorChars=vector.reduce((n,s)=>n+s.text.length,0);
 if(graph.length!==extra.length||chars>Math.floor(vectorChars*3/7)||!vector.length)return null;
 return [...vector,...graph].map((s,i)=>({...s,id:`s${i+1}`}));
}

function graphBaseOrder(base:Retrieval['evidence']){
 const groups=new Map<string,Retrieval['evidence']>();
 for(const e of base){const g=groups.get(e.url)??[];g.push(e);groups.set(e.url,g);}
 const ordered:Retrieval['evidence']=[];for(let depth=0;depth<6;depth++)for(const g of groups.values())if(g[depth])ordered.push(g[depth]);return ordered;
}
// Optional lexical rerank on already graph-discovered candidates ONLY.
// No FTS query, no new candidates, no fake vector scores.
export function rankGraphProofs(question:string,rows:GraphProof[]){
 const terms=searchTerms(question),N=rows.length;if(!N||!terms.length)return rows;
 const df=new Map<string,number>();const lengths={title:0,heading:0,body:0};
 for(const p of rows){const title=lexicalTokens(p.title),body=lexicalTokens(p.quote);lengths.title+=title.length;lengths.body+=body.length;for(const t of new Set([...title,...body]))df.set(t,(df.get(t)??0)+1);}
 const stats={N,df,avg:{title:lengths.title/N,heading:1,body:lengths.body/N}};
 return rows.map(p=>({p,s:bm25fScore(terms,{title:p.title,heading:'',body:p.quote},stats)})).sort((a,b)=>b.s-a.s||a.p.proof_id.localeCompare(b.p.proof_id)).map(x=>x.p);
}

// Independent graph rank + vector document rank, optional candidate-set BM25F.
// The original V5 document order stays intact; fusion orders additions only.
export function rankVerifiedCandidates(question:string,rows:GraphProof[],seeds:string[],bm25:boolean){
 const terms=new Set(searchTerms(question));
 const relevance=(p:GraphProof)=>[...new Set(lexicalTokens(p.title+' '+p.quote))].filter(t=>terms.has(t)).length;
 const ranked=[...rows].sort((a,b)=>relevance(b)-relevance(a)||a.proof_id.localeCompare(b.proof_id));
 const lexical=bm25?rankGraphProofs(question,ranked):[];
 const lexicalRanks=new Map(lexical.map((p,i)=>[p.proof_id,i+1]));
 return ranked.map((p,i)=>{const vr=seeds.indexOf(p.source_id)+1,lr=lexicalRanks.get(p.proof_id);return {p,score:(vr?1/(60+vr):0)+.65/(60+i+1)+(lr? .2/(60+lr):0)};}).sort((a,b)=>b.score-a.score||a.p.proof_id.localeCompare(b.p.proof_id)).map(x=>x.p);
}

/** Include adjacent complete sentence context only when bounded; never replace the verified quote. */
export function proofWindow(p:GraphProof){
 const start=p.start_offset,end=start+p.quote.length;if(p.text.slice(start,end)!==p.quote)return p.quote;
 const suffix=p.text.slice(end,end+500).match(/^\s*([^.!?\n]+[.!?](?=\s|$))/)?.[1];
 if(suffix&&!/\b(?:references?|bibliography|et al\.|doi|figure|fig\.)\b/i.test(suffix)&&p.quote.length+suffix.length<=650)return p.quote+' '+suffix.trim();
 return p.quote;
}
