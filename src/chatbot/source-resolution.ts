/** Source-level RRF of independent Vectorize and FTS5/BM25F retrieval.
 * Publication checks are mandatory even for exact title/lexical matches.
 */
import type {Env} from './shared.ts';
import type {Retrieval,Evidence} from './retrieve.ts';
import {lexicalSearch,type LexicalHit} from './bm25f.ts';
import {titleAffinity,queryTitleSpecificity,passageRelevance,frequencyConflict} from './hybrid.ts';
import {queryEntityConflict,querySlots} from './entity-slots.ts';

const COLLECTIONS=new Set(['posts','pages','products','services']);
type Doc={key:string;collection:string;entryId:string;title:string;url:string;vectorRank?:number;lexRank?:number;vector:Evidence[];lexical:LexicalHit[];score:number};
export type SourceResolution={evidence:Evidence[];mode:'bm25f_rrf'|'vector_fallback'|'ambiguous';trace:{lexicalAvailable:boolean;lexicalError?:string;candidateDocuments:number;selected:string[];reason:string}};
const documentKey=(collection:string,id:string)=>`${collection}:${id}`;
const numerical=(s:string)=>[...new Set([...s.matchAll(/\b\d+(?:[.,]\d+)?\s*(?:ghz|mhz)\b/gi)].map(m=>m[0].replace(/\s+/g,'').replace(',','.').toLowerCase()))];
function projectSpecific(query:string,doc:Doc){
 const affinity=titleAffinity(query,doc.title);
 const specificity=queryTitleSpecificity(query,doc.title);
 const queryFreq=numerical(query),docFreq=numerical(doc.title);
 const freqBonus=queryFreq.length===1&&docFreq.includes(queryFreq[0])?0.004:0;
 const targetSpecific=/\b(?:substrate|conductivity|loss tangent|permittivity|insertion loss|dimensions|thickness|specifications?)\b/i.test(query);
 // When asking for a device's parameters, a matching named product is more
 // relevant than a broad service page with the same two generic words.
 const slots=querySlots(query),targetHasRatio=slots.ratios.length===1;
 const ratioBonus=targetHasRatio&&querySlots(doc.title).ratios.includes(slots.ratios[0])?0.008:0;
 const docBonus=targetSpecific&&doc.collection==='products'&&queryFreq.length===1?0.007:0;
 const servicePenalty=targetSpecific&&doc.collection==='services'&&queryFreq.length===1?0.004:0;
 const serviceIntent=!queryFreq.length&&/\b(?:design(?:ing)?|services?|offer|provide|types of)\b/i.test(query);
 const serviceBonus=serviceIntent&&doc.collection==='services'?0.012:0;
 const titleTerms=doc.title.toLowerCase().match(/[a-z]+/g)||[];
 const exactSingleTitle=titleTerms.length===1&&new RegExp(`\\b${titleTerms[0]}\\b`,'i').test(query)?0.013:0;
 return affinity*.005+specificity*.008+freqBonus+ratioBonus+docBonus+serviceBonus+exactSingleTitle-servicePenalty;
}
export async function resolveSources(env:Env,question:string,vector:Retrieval):Promise<SourceResolution>{
 const lexical=await lexicalSearch(env,question,120);
 const fail=(reason:string):SourceResolution=>({evidence:vector.evidence,mode:'vector_fallback',trace:{lexicalAvailable:lexical.available,lexicalError:lexical.error,candidateDocuments:0,selected:[],reason}});
 if(!lexical.available)return fail('fts5_unavailable_using_existing_v3');
 if(!lexical.hits.length)return fail('lexical_no_hits');
 const docs=new Map<string,Doc>();
 const byUrl=new Map<string,Doc>();
 const getDoc=(c:{collection:string;entry_id:string;title:string;url:string}):Doc=>{
  const key=documentKey(c.collection,c.entry_id);let doc=docs.get(key);
  if(!doc){doc={key,collection:c.collection,entryId:c.entry_id,title:c.title,url:c.url,vector:[],lexical:[],score:0};docs.set(key,doc);byUrl.set(doc.url,doc);}
  return doc;
 };
 for(const hit of lexical.hits){
  if(!COLLECTIONS.has(hit.collection)||frequencyConflict(question,hit.title)||queryEntityConflict(question,hit.title))continue;
  const d=getDoc(hit);if(!d.lexRank)d.lexRank=hit.rank;
  if(d.lexical.length<8)d.lexical.push(hit);
 }
 // Vector-only documents are genuine independent candidates. Resolve their
 // document ID from the ACTIVE chunk snapshot, not from the public URL slug.
 const vectorRows=new Map<string,{collection:string;entry_id:string;title:string;url:string}>();
 for(const e of vector.evidence.filter(e=>e.kind==='chunk')){
  if(vectorRows.has(e.url))continue;
  try{
   const row=await env.DB.prepare("SELECT collection,entry_id,title,url FROM chatbot_chunks WHERE status='active' AND url=? LIMIT 1").bind(e.url).first();
   if(row&&COLLECTIONS.has(String(row.collection)))vectorRows.set(e.url,{collection:String(row.collection),entry_id:String(row.entry_id),title:String(row.title),url:String(row.url)});
  }catch{/* preserve verified lexical results if vector metadata lookup fails */}
 }
 vector.evidence.filter(e=>e.kind==='chunk').forEach((e,i)=>{
  const row=vectorRows.get(e.url);if(!row)return;
  const doc=getDoc(row);if(!doc.vectorRank)doc.vectorRank=i+1;
  doc.vector.push(e);
 });
 // A bounded candidate set prevents 100+ one-document D1 round-trips on
 // broad queries. Verify publication in one SQL call per collection.
 const rrf=(d:Doc)=>1.15/(60+(d.lexRank??99999))+1/(60+(d.vectorRank??99999))+projectSpecific(question,d);
 const preliminary=[...docs.values()].filter(d=>!queryEntityConflict(question,d.title))
  .sort((a,b)=>rrf(b)-rrf(a)||a.key.localeCompare(b.key)).slice(0,30);
 const activeIds=new Set<string>();
 for(const collection of COLLECTIONS){
  const ids=preliminary.filter(d=>d.collection===collection).map(d=>d.entryId);
  if(!ids.length)continue;
  try{
   const sql=`SELECT id FROM ec_${collection} WHERE id IN (${ids.map(()=>'?').join(',')}) AND status='published' AND locale='en' AND deleted_at IS NULL`;
   const response=await env.DB.prepare(sql).bind(...ids).all();
   for(const row of (response.results||[]))activeIds.add(documentKey(collection,String(row.id)));
  }catch{/* other collections remain independent */}
 }
 const published:Doc[]=[];
 for(const doc of preliminary){
  if(!activeIds.has(doc.key))continue;
  const singleTitle=doc.title.trim().match(/^[a-z][a-z-]{7,}$/i)?.[0]??'';
  const exactDistinctiveTitle=singleTitle&&doc.lexRank&&doc.lexRank<=40&&new RegExp(`\\b${singleTitle}\\b`,'i').test(question);
  const meaningful=Boolean(doc.vectorRank)||Boolean(exactDistinctiveTitle)||titleAffinity(question,doc.title)>=.34||queryTitleSpecificity(question,doc.title)>=.24||
   (doc.lexical.some(h=>passageRelevance(question,h.text,h.heading)>=5)&&Boolean(doc.vectorRank));
  if(!meaningful)continue;
  doc.score=(doc.lexRank?1.15/(60+doc.lexRank):0)+(doc.vectorRank?1/(60+doc.vectorRank):0)+projectSpecific(question,doc);
  published.push(doc);
 }
 if(!published.length)return fail('no_published_relevant_lexical_document');
 published.sort((a,b)=>b.score-a.score||a.key.localeCompare(b.key));
 const first=published[0],second=published.find(d=>d.key!==first.key);
 const asksMultiple=/\b(?:various|different approaches|types of|several designs|compare publications)\b/i.test(question);
 const queryFreq=numerical(question);
 // Do not conflate two equally likely product designs at the same frequency.
 const closeProducts=queryFreq.length===1&&first.collection==='products'&&second?.collection==='products'&&
  numerical(first.title).includes(queryFreq[0])&&numerical(second.title).includes(queryFreq[0])&&
  Math.abs(first.score-second.score)<.0025&&
  Math.abs(titleAffinity(question,first.title)-titleAffinity(question,second.title))<.12;
 if(closeProducts)return {evidence:[],mode:'ambiguous',trace:{lexicalAvailable:true,candidateDocuments:published.length,selected:[],reason:'multiple_same_frequency_products'}};
 const docsToUse=[first];
 if(asksMultiple&&second&&second.score>=first.score*.55)docsToUse.push(second);
 else if(!queryFreq.length&&second&&second.score>=first.score*.85&&second.collection!=='services')docsToUse.push(second);
 const evidence:Evidence[]=[];const seen=new Set<string>();
 for(const doc of docsToUse){
  const scored=[...doc.lexical].sort((a,b)=>{
   const as=passageRelevance(question,a.text,a.heading)+(doc.vector.some(v=>v.text===a.text)?2:0);
   const bs=passageRelevance(question,b.text,b.heading)+(doc.vector.some(v=>v.text===b.text)?2:0);
   return bs-as||a.rank-b.rank;
  });
  for(const hit of scored){
   if(evidence.filter(e=>e.url===doc.url).length>=(docsToUse.length===1?5:3))break;
   const fp=hit.text.replace(/\s+/g,' ').slice(0,140).toLowerCase();if(seen.has(fp))continue;
   seen.add(fp);
   evidence.push({n:String(evidence.length+1),title:hit.title,url:hit.url,text:hit.text,kind:'chunk',score:hit.score});
  }
  if(!scored.length){
   for(const vectorEvidence of doc.vector.slice(0,docsToUse.length===1?4:2)){
    if(evidence.some(e=>e.url===vectorEvidence.url&&e.text===vectorEvidence.text))continue;
    evidence.push({...vectorEvidence,n:String(evidence.length+1)});
   }
  }
 }
 // Do not append snippets from unrelated Vectorize documents after resolving
 // the principal published source. That can produce scientifically mixed
 // citations (e.g. two distinct 3.6 GHz products).
 return {evidence:evidence.length?evidence:vector.evidence,mode:'bm25f_rrf',trace:{lexicalAvailable:true,candidateDocuments:published.length,selected:docsToUse.map(d=>d.url),reason:evidence.length?'published_bm25f_rrf':'vector_selected'}};
}
