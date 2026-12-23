import {embed,allRows,type Env} from './shared.ts';
import {isDetailedQuestion,selectCatalog} from './catalog.ts';
import {exactTitleEvidence,verifiedTitleRecovery} from './exact-title.ts';
import {rankHybrid,titleAffinity,queryTitleSpecificity,passageRelevance,terms,eligibleHybridCandidate,ambiguousProductFocus,frequencyConflict,type RankedCandidate} from './hybrid.ts';
export type Evidence={n:string;title:string;url:string;text:string;score:number;kind:'chunk'|'catalog'};
export type CandidateReason='selected'|'below_threshold'|'missing_or_inactive_chunk'|'unpublished_source'|'per_page_limit'|'max_chunks'|'reranked_out'|'hybrid_promoted';
export type RetrievalCandidate={rank:number;id:string;score:number;title:string|null;url:string|null;collection:string|null;status:CandidateReason;included:boolean};
export type RetrievalTrace={rawTopK:{rank:number;id:string;url:string|null;title:string|null;score:number;status:string}[];vectorOnly:{id:string;url:string;score:number}[];hybridFinal:{id:string;url:string;score:number;origin:string;lexical:number}[];threshold:number};
export type Retrieval={trace?:RetrievalTrace;evidence:Evidence[];topScore:number;threshold:number;matchedChunks:number;matchedCatalog:number;requiresChunks:boolean;retrievalMode:'exact_title'|'lexical_recovery'|'vector'|'hybrid'|'none';exactTitle?:string|null;exactTitleAmbiguous?:boolean;recoveryReason?:string;recoveryTitles?:string[];topCandidates?:RetrievalCandidate[]};
/** Query the ACTIVE title index by distinctive terms rather than taking the
 * first arbitrary 400 documents. This is a bounded lexical complement to
 * Vectorize, not an unindexed full-document FTS claim or a relevance bypass. */
const genericTitleTerms=new Set('what why how can would should with from this that have into about does work published research technical design using made used question frequency filter antenna microwave approach approaches performance over under between method basic described centered near site website'.split(' '));
export function lexicalTitleAnchors(question:string):string[]{
 return terms(question).filter(t=>t.length>=4&&!genericTitleTerms.has(t)&&!/^[0-9]+$/.test(t)).slice(0,7);
}
/** Allocate evidence around a small number of independently corroborated
 * published documents, selecting the most informative active chunks for this
 * question rather than using chunk IDs / ingestion order. */
async function enrichDocumentChunks(env:Env,question:string,chosen:RankedCandidate[]):Promise<RankedCandidate[]>{
 if(!chosen.length)return chosen;
 const groups=new Map<string,RankedCandidate[]>();
 for(const c of chosen){const key=`${c.collection}:${c.entry_id}`;groups.set(key,[...(groups.get(key)||[]),c]);}
 const docs=[...groups.values()].slice(0,3);
 const maxPerDoc=docs.length===1?4:docs.length===2?3:2;
 const result:RankedCandidate[]=[];const selectedIds=new Set<string>();
 for(const selected of docs){
  const anchor=selected[0],publishedScore=Math.max(...selected.map(c=>c.score));
  let rows:any[]=[];
  try{rows=await allRows(env.DB,"SELECT id,collection,entry_id,title,url,heading,text FROM chatbot_chunks WHERE status='active' AND collection=? AND entry_id=? LIMIT 80",[anchor.collection,anchor.entry_id]);}catch{rows=[];}
  const known=new Map(selected.map(c=>[c.id,c]));
  const alternatives=rows.filter(r=>r.collection===anchor.collection&&r.entry_id===anchor.entry_id&&String(r.text||'').trim().length>=65)
   .map(r=>({id:String(r.id),collection:String(r.collection),entry_id:String(r.entry_id),title:String(r.title),url:String(r.url),text:String(r.text),score:known.get(String(r.id))?.score??publishedScore*.97,origin:known.get(String(r.id))?.origin??'hybrid' as const,lexical:titleAffinity(question,String(r.title)),heading:String(r.heading??'')}));
  // Use a similarity bonus only to break ties; a measured-results paragraph
  // must be able to beat a duplicated introductory Vectorize chunk.
  const pool=alternatives.length?alternatives:selected.map(c=>({...c,heading:''}));
  pool.sort((a,b)=>(passageRelevance(question,b.text,b.heading)+(known.has(b.id)?1.2:0))-
                     (passageRelevance(question,a.text,a.heading)+(known.has(a.id)?1.2:0))||b.score-a.score||a.id.localeCompare(b.id));
  const seenText=new Set<string>();
  for(const c of pool){
   if(result.filter(x=>x.collection===anchor.collection&&x.entry_id===anchor.entry_id).length>=maxPerDoc)break;
   if(selectedIds.has(c.id))continue;
   // Identical lead-in paragraphs from adjacent chunks add no evidence.
   const fingerprint=c.text.replace(/\s+/g,' ').trim().slice(0,180).toLowerCase();if(seenText.has(fingerprint))continue;
   seenText.add(fingerprint);selectedIds.add(c.id);result.push(c);
  }
 }
 return result.length?result:chosen;
}
export async function retrieve(env:Env,question:string,previousQuestion='',options:{diagnostic?:boolean}={}):Promise<Retrieval>{
 const query=(question.split(/\s+/).length<5&&previousQuestion)?previousQuestion+' '+question:question;
 const setting=await env.DB.prepare('SELECT min_score FROM chatbot_settings WHERE id=1').first();
 const threshold=Number(setting?.min_score??0.69);
 const embedding=await embed(env,query);
 const matches=await env.CHATBOT_VECTORS.query(embedding,{topK:25,returnMetadata:'none'});
 const rawMatches=matches?.matches||[];let high=0;
 const inspected:{rank:number;id:string;score:number;row:any;reason:CandidateReason}[]=[];
 const candidates:RankedCandidate[]=[];
 const pubCache=new Map<string,boolean>();
 async function isPublished(r:any){
  if(!r||!['posts','pages','products','services'].includes(String(r.collection)))return false;
  const key=`${r.collection}:${r.entry_id}`;
  if(!pubCache.has(key)){
   const p=await env.DB.prepare(`SELECT id FROM ec_${r.collection} WHERE id=? AND status='published' AND locale='en' AND deleted_at IS NULL`).bind(r.entry_id).first();
   pubCache.set(key,Boolean(p));
  }
  return pubCache.get(key)!;
 }
 for(let i=0;i<rawMatches.length;i++){
  const m=rawMatches[i],score=Number(m.score||0);high=Math.max(high,score);
  const fetched=score>=Math.min(.55,threshold)||options.diagnostic
   ?await env.DB.prepare("SELECT * FROM chatbot_chunks WHERE id=? AND status='active'").bind(m.id).first():null;
  const row=fetched&&String(fetched.id)===String(m.id)?fetched:null;
  const reason:CandidateReason=!row?'missing_or_inactive_chunk':!(await isPublished(row))?'unpublished_source':score<threshold?'below_threshold':'selected';
  if(row&&await isPublished(row))candidates.push({id:String(row.id),collection:String(row.collection),entry_id:String(row.entry_id),title:String(row.title),url:String(row.url),text:String(row.text),score,origin:'vector',lexical:titleAffinity(query,String(row.title))});
  if(options.diagnostic)inspected.push({rank:i+1,id:String(m.id),score,row,reason});
 }
 // Search document titles using query anchors; an arbitrary LIMIT 400 ordered
 // by ingestion order misses relevant documents once the corpus grows.
 let lexicalRows:any[]=[];
 const anchors=lexicalTitleAnchors(query);
 if(anchors.length){
  const where=anchors.map(()=>"lower(title) LIKE ? ESCAPE '\\'").join(' OR ');
  const params=anchors.map(a=>`%${a.replace(/[\\%_]/g,'\\$&')}%`);
  try{lexicalRows=await allRows(env.DB,`SELECT collection,entry_id,title,MIN(url) AS url FROM chatbot_chunks WHERE status='active' AND (${where}) GROUP BY collection,entry_id,title LIMIT 400`,params);}catch{lexicalRows=[];}
 }
 const lexicalMatches=lexicalRows.map(r=>({...r,affinity:titleAffinity(query,String(r.title)),specificity:queryTitleSpecificity(query,String(r.title))}))
  .filter(r=>r.affinity>=.64&&!frequencyConflict(query,String(r.title)))
  .sort((a,b)=>(b.specificity*.65+b.affinity*.35)-(a.specificity*.65+a.affinity*.35))
  .slice(0,6);
 for(const item of lexicalMatches){
  if(!(await isPublished(item)))continue;
  // Lexical matches must be corroborated by a vector from the SAME document.
  const sameDoc=candidates.filter(c=>c.collection===item.collection&&c.entry_id===item.entry_id&&c.origin==='vector');
  const similarity=Math.max(0,...sameDoc.map(c=>c.score));
  if(similarity<.55)continue;
  const rows=await allRows(env.DB,"SELECT id,collection,entry_id,title,url,heading,text FROM chatbot_chunks WHERE status='active' AND collection=? AND entry_id=? LIMIT 80",[item.collection,item.entry_id]);
  const ranked=rows.filter(r=>String(r.text||'').length>=65).sort((a,b)=>passageRelevance(query,String(b.text),String(b.heading??''))-passageRelevance(query,String(a.text),String(a.heading??''))).slice(0,3);
  for(const r of ranked){
   if(candidates.some(c=>c.id===String(r.id)))continue;
   candidates.push({id:String(r.id),collection:String(r.collection),entry_id:String(r.entry_id),title:String(r.title),url:String(r.url),text:String(r.text),score:similarity*.97,origin:'hybrid',lexical:item.affinity});
  }
 }
 const vectorOnly=candidates.filter(c=>c.origin==='vector'&&c.score>=threshold&&!frequencyConflict(query,c.title)).sort((a,b)=>b.score-a.score).slice(0,6);
 const chosen=rankHybrid(query,candidates,6,threshold).filter(c=>eligibleHybridCandidate(query,c,threshold));
 const productAmbiguity=isDetailedQuestion(question)&&ambiguousProductFocus(query,candidates,threshold);
 const safeChosen=productAmbiguity?[]:await enrichDocumentChunks(env,query,chosen);
 const selected:Evidence[]=safeChosen.map((c,i)=>({n:String(i+1),title:c.title,url:c.url,text:c.text,score:c.score,kind:'chunk'}));
 const selectedIds=new Set(safeChosen.map(c=>c.id));
 const topCandidates:RetrievalCandidate[]=inspected.slice(0,8).map(c=>({...c,row:undefined,title:c.row?.title??null,url:c.row?.url??null,collection:c.row?.collection??null,status:selectedIds.has(c.id)&&c.score<threshold?'hybrid_promoted':c.reason==='selected'&&!selectedIds.has(c.id)?'reranked_out':c.reason,included:selectedIds.has(c.id)})).map(({row,...rest}:any)=>rest);
 const trace:RetrievalTrace|undefined=options.diagnostic?{rawTopK:inspected.map(c=>({rank:c.rank,id:c.id,url:c.row?.url??null,title:c.row?.title??null,score:c.score,status:c.reason})),vectorOnly:vectorOnly.map(c=>({id:c.id,url:c.url,score:c.score})),hybridFinal:safeChosen.map(c=>({id:c.id,url:c.url,score:c.score,origin:c.origin,lexical:c.lexical})),threshold}:undefined;
 const exact=await exactTitleEvidence(env,question);
 const catalog=await allRows(env.DB,'SELECT * FROM chatbot_catalog ORDER BY kind,title LIMIT 120');
 const relevant=selectCatalog(question,catalog);
 const verified=[] as typeof relevant;
 for(const c of relevant){if(['products','services','pages'].includes(c.kind)){
   const entryId=String(c.id||'').slice(String(c.kind).length+1);
   const r=await env.DB.prepare(`SELECT id FROM ec_${c.kind} WHERE id=? AND status='published' AND locale='en' AND deleted_at IS NULL`).bind(entryId).first();if(!r)continue;
  }verified.push(c);
 }
 const entries:Evidence[]=verified.map((c,i)=>({n:`C${i+1}`,title:c.title,url:c.url,text:c.summary,score:1,kind:'catalog'}));
 const requiresChunks=isDetailedQuestion(question);
 const exactSelected=exact.evidence;
 const recovered=!exactSelected.length&&!selected.length&&!exact.ambiguous?await verifiedTitleRecovery(env,question):null;
 const evidence=exactSelected.length?exactSelected:recovered?.evidence.length?recovered.evidence:(requiresChunks?selected:[...selected,...entries]);
 const hybridUsed=safeChosen.some(c=>c.origin==='hybrid'||c.score<threshold);
 const mode=exactSelected.length?'exact_title':recovered?.evidence.length?'lexical_recovery':selected.length?(hybridUsed?'hybrid':'vector'):entries.length&&!requiresChunks?'vector':'none';
 return {evidence,topScore:high,threshold,matchedChunks:exactSelected.length||selected.length,matchedCatalog:entries.length,requiresChunks,retrievalMode:mode,...(options.diagnostic?{trace,topCandidates,exactTitle:exact.matchedTitle,exactTitleAmbiguous:exact.ambiguous,recoveryReason:recovered?.reason,recoveryTitles:recovered?.candidateTitles}:{})};
}
