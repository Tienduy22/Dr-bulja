import {consultationSupplement} from './consultation-v3.ts';
import {liveSources} from './graph-source.ts';
import {isConsultation,trialDiscoveryQuery} from './graph-query-v2.ts';
import type {GraphSeed} from './graph-types.ts';
/** Structured Vector-only retrieval.
 * Candidate discovery uses BGE-M3 + Cloudflare Vectorize EXCLUSIVELY.
 * D1 may only resolve returned vector IDs, verify publication, and expand
 * adjacent chunks belonging to already verified documents.
 * No FTS, BM25, LIKE title recovery, catalog search or lexical candidate path.
 */
import {embed,type Env} from './shared.ts';
import type {Retrieval,Evidence} from './retrieve.ts';
import {queryEntityConflict,querySlots} from './entity-slots.ts';

const COLLECTIONS=new Set(['posts','pages','products','services']);
const MAX_VARIANTS=3;
const MAX_SOURCE_CHUNKS=10;
const TOP_K=50;
const RRF_K=60;
type Hit={id:string;score:number;rank:number;variant:number};
type Row={id:string;collection:string;entry_id:string;title:string;url:string;heading:string;text:string;content_hash?:string};
type Document={key:string;collection:string;entryId:string;title:string;url:string;hits:Array<Hit&{row:Row}>;bestScore:number;rankScore:number};
export type VectorResolution={mode:'vector_only';reason:string;queries:number;vectorMatches:number;candidateDocuments:number;selected:string[];filteredByEntity:number;noLexicalSearch:true};

function unique(items:string[]){return [...new Set(items.filter(Boolean))];}
/** A small number of semantic reformulations, all encoded into vector space.
 * No query is ever submitted to a keyword or title index. */
export function semanticQueries(question:string):string[]{
 const q=question.trim().replace(/\s+/g,' ');
 const slots=querySlots(q);
 const stripped=q.replace(/^(?:how (?:does|do|can|is|are)|what (?:are|is|does)|explain|describe|please|give|tell me about)\s+/i,'')
  .replace(/\b(?:with numbers and units|in detail|according to the website|please)\b/gi,'').trim();
 const queries=[q];
 // An explicit multi-device comparison must give every named frequency its
 // own BGE-M3 query. A single generic comparison vector can overlook one side.
 if(slots.frequencies.length>1){
  const device=slots.deviceTerms.filter(x=>!['filter','antenna'].includes(x)).join(' ')||slots.deviceTerms.join(' ')||'scientific device';
  for(const freq of slots.frequencies.slice(0,MAX_VARIANTS-1))queries.push(`Published ${freq} ${device}: technical specifications and measured performance`);
  return unique(queries).slice(0,MAX_VARIANTS);
 }
 if(stripped!==q&&stripped.length>18)queries.push(stripped);
 if(/\b(?:couplers?|beam(?:forming| steering)|antenna arrays?)\b/i.test(q)&&/\b(?:steer|beam|coupl)\w*/i.test(q))
  queries.push('Reconfigurable continuously tunable directional couplers in beamforming antenna arrays, amplitude tapering, phase shifters, beam steering');
 else if(slots.frequencies.length===1&&/\bsiw\b/i.test(q))
  queries.push(`${slots.frequencies[0]} surface mount SIW bandpass filter: structure, passband, insertion loss, return loss, dimensions, measured product specifications`);
 else if(slots.frequencies.length===1&&/\b(?:ceramic|substrate|permittivity|conductivity)\b/i.test(q))
  queries.push(`${slots.frequencies[0]} ceramic filter: dielectric substrate thickness, relative permittivity, loss tangent, electrical conductivity`);
 else if(/\b(?:series|parallel)\b/i.test(q)&&/\b(?:phase shifter|reflection.type|rtps)\b/i.test(q))
  queries.push('Experimental series versus parallel reflection-type phase shifters: measured phase excursion and figure of merit deg/dB');
 else if(/\b(?:microstrip|patch antenna)\b/i.test(q)&&/\b(?:thickness|surface wave|bandwidth)\b/i.test(q))
  queries.push('Microstrip patch antenna substrate thickness, impedance bandwidth, surface waves, radiation pattern design tradeoffs');
 else if(/\b(?:compare|versus| vs |tradeoff|difference|measured)\b/i.test(q))
  queries.push(`Published measured comparison and experimental results: ${stripped}`);
 return unique(queries).slice(0,MAX_VARIANTS);
}

function empty(threshold:number,topScore=0,reason='no_vectors',resolution?:Partial<VectorResolution>):Retrieval&{resolution?:VectorResolution}{
 return {evidence:[],topScore,threshold,matchedChunks:0,matchedCatalog:0,requiresChunks:true,retrievalMode:'none',
  resolution:{mode:'vector_only',reason,queries:0,vectorMatches:0,candidateDocuments:0,selected:[],filteredByEntity:0,noLexicalSearch:true,...resolution}};
}

export async function retrieveStructured(env:Env,question:string,previous='',diagnostic=false,includeGraphSeeds=false,trialV2=false,trialV3=false):Promise<Retrieval&{resolution?:VectorResolution;graphSeeds?:GraphSeed[]}>{
 const query=(question.split(/\s+/).length<5&&previous)?`${previous} ${question}`:question;
 if(trialV3){const direct=consultationSupplement(question);if(direct)return empty(.69,0,`route_${direct.kind}`);}
 const settings=await env.DB.prepare('SELECT min_score FROM chatbot_settings WHERE id=1').first();
 const threshold=Number(settings?.min_score??.69);
 const consult=trialV2&&isConsultation(query);
 const identityQuery=consult?trialDiscoveryQuery(query,trialV3):query;
 const variants=consult?unique([query,identityQuery,`Published research and engineering services: ${identityQuery}`]).slice(0,MAX_VARIANTS):semanticQueries(query);const rankHits:Hit[]=[];
 let maxScore=0;let successful=0;
 for(let i=0;i<variants.length;i++){
  try{
   const vector=await embed(env,variants[i]);
   const found=await env.CHATBOT_VECTORS.query(vector,{topK:TOP_K,returnMetadata:'none'});
   successful++;
   for(const [position,m] of (found?.matches??[]).entries()){
    const score=Number(m.score??0);maxScore=Math.max(maxScore,score);
    // Keep a wider pool for source-level fusion but do not accept weak matches.
    if(Number.isFinite(score)&&score>=.53&&m.id)rankHits.push({id:String(m.id),score,rank:position+1,variant:i});
   }
  }catch(error){
   console.warn('[chatbot][vector] semantic_query_failed',{variant:i,reason:'embedding_or_vectorize_unavailable'});
  }
 }
 const trace:Partial<VectorResolution>={queries:successful,vectorMatches:rankHits.length};
 if(!rankHits.length)return empty(threshold,maxScore,successful?'no_vector_candidates':'vector_unavailable',trace);
 const ids=unique(rankHits.map(x=>x.id));const active=new Map<string,Row>();
 // All D1 lookups are by IDs already obtained from Vectorize — no text search.
 for(let start=0;start<ids.length;start+=80){
  const batch=ids.slice(start,start+80);
  try{
   const results=await env.DB.prepare(`SELECT id,collection,entry_id,title,url,heading,text${trialV2?',content_hash':''} FROM chatbot_chunks WHERE status='active' AND id IN (${batch.map(()=>'?').join(',')})`).bind(...batch).all();
   for(const r of (results.results??[])){
    if(COLLECTIONS.has(String(r.collection))&&String(r.text||'').trim())active.set(String(r.id),r as Row);
   }
  }catch{console.warn('[chatbot][vector] chunk_resolution_failed',{stage:'ids_to_active_chunks'});}
 }
 const docs=new Map<string,Document>();let filteredByEntity=0;
 for(const hit of rankHits){
  const row=active.get(hit.id);if(!row)continue;
  if(queryEntityConflict(identityQuery,row.title)){filteredByEntity++;continue;}
  const key=`${row.collection}:${row.entry_id}`;
  let doc=docs.get(key);
  if(!doc){doc={key,collection:row.collection,entryId:row.entry_id,title:row.title,url:row.url,hits:[],bestScore:0,rankScore:0};docs.set(key,doc);}
  doc.hits.push({...hit,row});doc.bestScore=Math.max(doc.bestScore,hit.score);
 }
 const candidates=[...docs.values()];
 // Verify publication in the live EmDash CMS rather than trusting stale vectors.
 const published=new Set<string>();
 for(const collection of COLLECTIONS){
  const entries=unique(candidates.filter(d=>d.collection===collection).map(d=>d.entryId));
  for(let i=0;i<entries.length;i+=80){
   const ids=entries.slice(i,i+80);
   try{
    const results=await env.DB.prepare(`SELECT id FROM ec_${collection} WHERE id IN (${ids.map(()=>'?').join(',')}) AND status='published' AND locale='en' AND deleted_at IS NULL`).bind(...ids).all();
    for(const row of results.results??[])published.add(`${collection}:${row.id}`);
   }catch{console.warn('[chatbot][vector] publication_check_failed',{collection});}
  }
 }
 let valid=candidates.filter(d=>published.has(d.key));
 if(!valid.length)return empty(threshold,maxScore,'no_published_vector_candidates',{...trace,candidateDocuments:0,filteredByEntity});
 const slots=querySlots(identityQuery);const hasSpecs=/\b(?:substrate|permittivity|conductivity|loss tangent|thickness|dimensions?|specifications?)\b/i.test(query);
 const hasNamedFrequency=slots.frequencies.length===1;
 const matchedFreq=slots.frequencies.length?valid.filter(d=>querySlots(d.title).frequencies.some(f=>slots.frequencies.includes(f))):[];
 // These are identity checks only on Vectorize-returned documents, NEVER
 // keyword candidate discovery. For multi-entity queries keep each matched ID.
 if(matchedFreq.length)valid=matchedFreq;
 const productCandidates=hasSpecs&&hasNamedFrequency?valid.filter(d=>d.collection==='products'):[];
 if(productCandidates.length)valid=productCandidates;
 for(const doc of valid){
  const perVariant=new Map<number,number>();
  for(const h of doc.hits){const score=1/(RRF_K+h.rank);perVariant.set(h.variant,Math.max(perVariant.get(h.variant)??0,score));}
  doc.rankScore=[...perVariant.entries()].reduce((a,[variant,score])=>a+score*(variant===0?1.3:1),0);
 }
 valid.sort((a,b)=>b.rankScore-a.rankScore||b.bestScore-a.bestScore||a.key.localeCompare(b.key));
 // Reject weak semantic matches, even if a title/number constraint matches.
 let viable=valid.filter(d=>d.bestScore>=Math.max(.59,threshold-.08));
 // Trial V2 validates bounded vector-discovered candidates against the same
 // published revision/hash used by Graph; stale vector evidence cannot enter either arm.
 if(trialV2&&viable.length){
  try{
   const live=await liveSources(env,viable.slice(0,12).map(d=>({collection:d.collection,entry_id:d.entryId})));
   viable=viable.slice(0,12).filter(d=>{const current=live.get(`doc:${d.collection}:${d.entryId}`);if(!current||current.title!==d.title)return false;
    d.hits=d.hits.filter(h=>h.row.content_hash===current.content_hash);d.bestScore=Math.max(0,...d.hits.map(h=>h.score));
    const perVariant=new Map<number,number>();for(const h of d.hits)perVariant.set(h.variant,Math.max(perVariant.get(h.variant)??0,1/(RRF_K+h.rank)));
    d.rankScore=[...perVariant].reduce((sum,[variant,score])=>sum+score*(variant===0?1.3:1),0);
    return d.bestScore>=Math.max(.59,threshold-.08);
   }).sort((a,b)=>b.rankScore-a.rankScore||b.bestScore-a.bestScore||a.key.localeCompare(b.key));
  }catch{return empty(threshold,maxScore,'live_revision_check_failed',{...trace,candidateDocuments:0,filteredByEntity});}
  if(!viable.length)return empty(threshold,maxScore,'no_current_vector_candidates',{...trace,candidateDocuments:0,filteredByEntity});
 }
 if(!viable.length)return empty(threshold,maxScore,'below_vector_confidence',{...trace,candidateDocuments:valid.length,filteredByEntity});
 const first=viable[0],second=viable[1];
 const sameProductFreq=hasNamedFrequency&&first.collection==='products'&&second?.collection==='products'&&
  querySlots(first.title).frequencies.includes(slots.frequencies[0])&&querySlots(second.title).frequencies.includes(slots.frequencies[0])&&
  Math.abs(first.rankScore-second.rankScore)<.0006;
 if(sameProductFreq)return empty(threshold,maxScore,'ambiguous_similar_products',{...trace,candidateDocuments:viable.length,filteredByEntity});
 const asksMultiple=/\b(?:compare|contrast|differences?|versus|\bvs\b|between|both|each|several|different approaches|types of)\b/i.test(query);
 const selected:Document[]=[];
 if(slots.frequencies.length>1){
  // Greedy set coverage: select the best published, vector-matched document
  // containing a still-uncovered requested device frequency. One paper can
  // cover several frequencies, but a 46 GHz hit cannot stand in for a 49 GHz hit.
  const missing=new Set(slots.frequencies);
  for(let i=0;i<3&&missing.size;i++){
   const next=viable.filter(d=>!selected.includes(d))
    .map(d=>({doc:d,covers:querySlots(d.title).frequencies.filter(f=>missing.has(f))}))
    .filter(x=>x.covers.length)
    .sort((a,b)=>b.covers.length-a.covers.length||b.doc.rankScore-a.doc.rankScore)[0];
   if(!next)break;
   selected.push(next.doc);for(const freq of next.covers)missing.delete(freq);
  }
  if(!selected.length)selected.push(viable[0]);
 }else{
  selected.push(...(consult?viable.filter(d=>d.bestScore>=Math.max(.59,viable[0].bestScore-.12)).slice(0,3):asksMultiple?viable.filter(d=>d.bestScore>=Math.max(.59,viable[0].bestScore-.12)).slice(0,2):viable.slice(0,1)));
 }
 const evidence:Evidence[]=[];const graphSeeds:GraphSeed[]=[];
 for(const doc of selected){
  const byId=new Map<string,{hit:Hit;row:Row;score:number}>();
  for(const h of doc.hits){const old=byId.get(h.id);const score=h.score+0.015/(h.rank+1)+(h.variant===0?.005:0);
   if(!old||score>old.score)byId.set(h.id,{hit:h,row:h.row,score});}
  const ordered=[...byId.values()].sort((a,b)=>b.score-a.score);
  const maxPerDoc=selected.length===1?MAX_SOURCE_CHUNKS:selected.length===2?6:4;
  const used=new Set<string>();
  if(includeGraphSeeds&&ordered[0])graphSeeds.push({collection:doc.collection,entryId:doc.entryId,chunkId:ordered[0].row.id});
  for(const item of ordered.slice(0,maxPerDoc)){
   used.add(item.row.id);
   evidence.push({n:String(evidence.length+1),title:doc.title,url:doc.url,text:item.row.text,score:item.hit.score,kind:'chunk'});
  }
  // Bounded context expansion by (collection, entry_id) is permitted ONLY
  // after the document has been located by Vectorize and verified published.
  // It is not a keyword search or alternative candidate discovery path.
  if(used.size<maxPerDoc){
   try{
    const additional=await env.DB.prepare(`SELECT id,collection,entry_id,title,url,heading,text FROM chatbot_chunks WHERE status='active' AND collection=? AND entry_id=? ${trialV2?'AND content_hash=?':''} LIMIT 24`).bind(doc.collection,doc.entryId,...(trialV2?[ordered[0].row.content_hash]:[])).all();
    const neighbors=((additional.results??[]) as Row[]).filter(row=>row.text?.trim()&&!used.has(row.id))
     .sort((a,b)=>Number(a.id.match(/:(\d+)$/)?.[1]??-1)-Number(b.id.match(/:(\d+)$/)?.[1]??-1));
    for(const row of neighbors.slice(0,maxPerDoc-used.size)){
     used.add(row.id);evidence.push({n:String(evidence.length+1),title:doc.title,url:doc.url,text:row.text,score:doc.bestScore,kind:'chunk'});
    }
   }catch{if(diagnostic)console.warn('[chatbot][vector] selected_document_expansion_unavailable',{document:doc.key});}
  }
 }
 if(trialV2&&includeGraphSeeds){
  for(const doc of viable){if(graphSeeds.length>=5)break;if(graphSeeds.some(x=>x.collection===doc.collection&&x.entryId===doc.entryId))continue;
   if(doc.bestScore<Math.max(.59,first.bestScore-.12))continue;
   const h=[...doc.hits].sort((a,b)=>b.score-a.score)[0];if(h)graphSeeds.push({collection:doc.collection,entryId:doc.entryId,chunkId:h.id});
  }
 }
 const resolution:VectorResolution={mode:'vector_only',reason:'published_vector_documents',queries:successful,vectorMatches:rankHits.length,candidateDocuments:viable.length,selected:selected.map(d=>d.url),filteredByEntity,noLexicalSearch:true};
 if(diagnostic)console.info('[chatbot][vector] retrieval',{queries:successful,documents:viable.length,selected:resolution.selected,vectorMatches:rankHits.length});
 return {evidence,topScore:first.bestScore,threshold,matchedChunks:evidence.length,matchedCatalog:0,requiresChunks:true,retrievalMode:'vector',...(includeGraphSeeds?{graphSeeds}:{}),...(diagnostic?{resolution}:{})};
}
