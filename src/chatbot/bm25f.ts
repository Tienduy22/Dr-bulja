/** Independent D1 FTS5 candidate retrieval + Lucene-smoothed BM25F reranking.
 * FTS5 is an inverted index, not a vector filter. All candidates still require
 * live publication verification by the caller, never trust index metadata.
 * Missing migration returns `available:false` rather than breaking chat.
 */
import type {Env} from './shared.ts';
import {frequencyConflict} from './hybrid.ts';

const STOPWORDS=new Set('a an and are as at be been between by can compare could describe did do does for from had has have how in into is it its near of on or our the their there these this those to under using versus vs was were what when where which who why will with would you your about explain please give include following made based than that'.split(' '));
const FIELD_WEIGHT={title:4.0,heading:1.6,body:1.0} as const;
const FIELD_B={title:.18,heading:.18,body:.75} as const;
const K1=1.2;
export type LexicalHit={id:string;collection:string;entry_id:string;title:string;url:string;heading:string;text:string;score:number;rank:number;nativeScore:number};
export type LexicalResult={available:boolean;hits:LexicalHit[];error?:string};
export const lexicalTokens=(s:string):string[]=>s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().match(/[\p{L}\p{N}]+/gu)||[];
export function searchTerms(query:string):string[]{
 const tokens=lexicalTokens(query).filter(t=>(t.length>=2||/^\d$/.test(t))&&!STOPWORDS.has(t));
 // Expansion is only for retrieval; the original question is preserved in all audits.
 if(/\b(?:multiple|multi[ -]?layer(?:ed)?)\b.{0,55}\blayers?\b|\bmulti[ -]?layer(?:ed)?\b/i.test(query))tokens.push('multi','layered','multilayer');
 if(/\b(?:printed[ -]?circuit[ -]?board|pcb)\b/i.test(query))tokens.push('pcb');
 if(/\b(?:steer(?:ing)?|beamforming|beam[ -]?shaping)\b/i.test(query))tokens.push('beamforming');
 return [...new Set(tokens)].slice(0,18);
}
const termFreq=(tokens:readonly string[])=>{const freq=new Map<string,number>();for(const word of tokens)freq.set(word,(freq.get(word)||0)+1);return freq;};
export type CorpusStats={N:number;avg:{title:number;heading:number;body:number};df:Map<string,number>};
/** BM25F combines field-weighted, length-normalized frequencies BEFORE the one TF saturation. */
export function bm25fScore(queryTerms:readonly string[],fields:{title:string;heading:string;body:string},stats:CorpusStats):number{
 if(!stats.N||!queryTerms.length)return 0;
 const tfs={title:termFreq(lexicalTokens(fields.title)),heading:termFreq(lexicalTokens(fields.heading)),body:termFreq(lexicalTokens(fields.body))};
 const lengths={title:lexicalTokens(fields.title).length,heading:lexicalTokens(fields.heading).length,body:lexicalTokens(fields.body).length};
 let score=0;
 for(const term of new Set(queryTerms)){
  const df=Math.max(0,Math.min(stats.N,stats.df.get(term)??0));
  const idf=Math.log(1+(stats.N-df+.5)/(df+.5));
  let pooled=0;
  for(const field of ['title','heading','body'] as const){
   const tf=tfs[field].get(term)??0;
   const norm=1-FIELD_B[field]+FIELD_B[field]*(lengths[field]/Math.max(1,stats.avg[field]));
   pooled+=FIELD_WEIGHT[field]*tf/Math.max(.05,norm);
  }
  score+=idf*pooled*(K1+1)/(pooled+K1);
 }
 return score;
}
const statsCache=new WeakMap<object,{at:number;N:number;avg:CorpusStats['avg']}>();
async function corpusStats(env:Env):Promise<{N:number;avg:CorpusStats['avg']}>{
 const cache=statsCache.get(env.DB as object);if(cache&&Date.now()-cache.at<60000)return {N:cache.N,avg:cache.avg};
 // Space-count length is only used for average-field-length approximation.
 // Per-document BM25F token lengths and TFs are tokenized in JS above.
 const length=(column:string)=>`CASE WHEN trim(${column})='' THEN 0 ELSE length(trim(${column}))-length(replace(trim(${column}),' ',''))+1 END`;
 const row=await env.DB.prepare(`SELECT count(*) AS n,avg(${length('title')}) AS t,avg(${length('heading')}) AS h,avg(${length('body')}) AS b FROM chatbot_search_fts`).first();
 const value={N:Number(row?.n||0),avg:{title:Number(row?.t||1),heading:Number(row?.h||1),body:Number(row?.b||1)}};
 statsCache.set(env.DB as object,{...value,at:Date.now()});return value;
}
/** MATCH uses quoted literals only. Never interpolate untrusted query as FTS syntax. */
export function ftsMatchQuery(query:string):string{
 return searchTerms(query).map(x=>`"${x.replace(/"/g,'""')}"`).join(' OR ');
}
export async function lexicalSearch(env:Env,question:string,limit=90):Promise<LexicalResult>{
 const words=searchTerms(question);if(!words.length)return {available:true,hits:[]};
 try{
  const match=ftsMatchQuery(question);
  const response=await env.DB.prepare(`SELECT c.id,c.collection,c.entry_id,c.title,c.url,c.heading,c.text,
   bm25(chatbot_search_fts,4.0,1.6,1.0,0.0) AS native_score
   FROM chatbot_search_fts JOIN chatbot_chunks c ON c.rowid=chatbot_search_fts.rowid
   WHERE chatbot_search_fts MATCH ? AND c.status='active'
   ORDER BY native_score ASC LIMIT ?`).bind(match,Math.max(10,Math.min(160,limit))).all();
  const rows=(response.results||[]) as any[];
  const basics=await corpusStats(env);
  if(!rows.length)return {available:true,hits:[]};
  const placeholders=words.map(()=>'?').join(',');
  const vocab=await env.DB.prepare(`SELECT term,doc FROM chatbot_search_vocab WHERE term IN (${placeholders})`).bind(...words).all();
  const stats:CorpusStats={...basics,df:new Map((vocab.results||[]).map((r:any)=>[String(r.term),Number(r.doc)]))};
  const best=rows.filter(r=>!frequencyConflict(question,String(r.title)))
   .map(r=>({id:String(r.id),collection:String(r.collection),entry_id:String(r.entry_id),title:String(r.title),url:String(r.url),heading:String(r.heading||''),text:String(r.text),
    score:bm25fScore(words,{title:String(r.title),heading:String(r.heading||''),body:String(r.text)},stats),nativeScore:Number(r.native_score)}))
   .sort((a,b)=>b.score-a.score||a.nativeScore-b.nativeScore||a.id.localeCompare(b.id));
  return {available:true,hits:best.map((x,i)=>({...x,rank:i+1}))};
 }catch(error){
  const message=String(error);
  // Incomplete staging migration should never make the public chatbot fail.
  return {available:false,hits:[],error:/no such table|no such module|no such function/i.test(message)?'bm25f_index_unavailable':'bm25f_query_failed'};
 }
}
