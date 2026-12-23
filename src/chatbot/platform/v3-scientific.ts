import {consultationAnswer,consultationRoute,type ConsultationTrace} from './v5-consultation.ts';
import {embed,type Env} from '../shared.ts';
import {simpleGroundedAnswer} from '../simple-grounded.ts';
import {answerInDetectedLanguage} from '../multilingual.ts';
import {routeQuestion} from '../question-router.ts';
import {graphQueryTargets,graphV2Route} from '../graph-query-v2.ts';
import {VOCABULARY,matchesAlias} from '../graph-ontology.ts';
import {frequencyConflict} from '../hybrid.ts';
import {bm25fScore,searchTerms,lexicalTokens,type CorpusStats} from '../bm25f.ts';
import {mirrorReady} from './v3-cms-sync.ts';
import {temporalQuery,temporalClarification} from './v3-temporal.ts';
import {retrieveLocal,localAnswer,rrf} from './v2-knowledge.ts';
import type {Retrieval} from '../retrieve.ts';
import type {Answer,Usage,HistoryMessage} from './types.ts';
import type {BotConfig} from './v2-cache.ts';
const stale:Answer={answer:'The published knowledge snapshot is not ready or has expired. Please try again later or contact Dr Bulja directly.',sources:[],status:'generation_failed',topScore:0};
/** Independent scientific retrieval: source scope, current revision, FTS5/BM25F, vector candidates and verified graph quotes. */
export async function scientificRetrieve(env:Env,c:BotConfig,q:string):Promise<Retrieval>{
 const db=env.DB,tenant=c.tenant_id;const eligible=`d.tenant_id=? AND d.active=1 AND m.tenant_id=d.tenant_id`;
 const ts=searchTerms(q).slice(0,12);let lexical:any[]=[];
 if(ts.length){
  const match=ts.map(t=>`"${t}"`).join(' OR ');
  const candidates=(await db.prepare(`SELECT c.id,c.body,d.title,m.path FROM knowledge_fts JOIN knowledge_chunks c ON c.id=knowledge_fts.chunk_id JOIN knowledge_documents d ON d.id=c.document_id JOIN cms_source_metadata m ON m.document_id=d.id WHERE knowledge_fts MATCH ? AND ${eligible} ORDER BY bm25(knowledge_fts,0,4,1) LIMIT 60`).bind(match,tenant).all()).results??[];
  const length=(x:string)=>`CASE WHEN trim(${x})='' THEN 0 ELSE length(trim(${x}))-length(replace(trim(${x}),' ',''))+1 END`;
  const count=await db.prepare(`SELECT COUNT(*) n,avg(COALESCE(l.title_tokens,${length('d.title')})) t,avg(COALESCE(l.body_tokens,${length('c.body')})) b FROM knowledge_chunks c JOIN knowledge_documents d ON d.id=c.document_id JOIN cms_source_metadata m ON m.document_id=d.id LEFT JOIN cms_chunk_lengths l ON l.chunk_id=c.id WHERE ${eligible}`).bind(tenant).first();
  const counts=await Promise.all(ts.map(async t=>[t,Number((await db.prepare(`SELECT COUNT(*) n FROM knowledge_fts JOIN knowledge_chunks c ON c.id=knowledge_fts.chunk_id JOIN knowledge_documents d ON d.id=c.document_id JOIN cms_source_metadata m ON m.document_id=d.id WHERE knowledge_fts MATCH ? AND ${eligible}`).bind(`"${t}"`,tenant).first())?.n??0)] as const));
  const stats:CorpusStats={N:Number(count?.n??0),avg:{title:Number(count?.t??1),heading:1,body:Number(count?.b??1)},df:new Map(counts)};
  lexical=candidates.filter((r:any)=>!frequencyConflict(q,r.title)).map((r:any)=>({...r,rank:bm25fScore(ts,{title:r.title,heading:'',body:r.body},stats)})).sort((a:any,b:any)=>b.rank-a.rank).slice(0,20);
 }
 let semantic:any[]=[];try{const v=await embed(env,q);const matches=await env.CHATBOT_VECTORS.query(v,{topK:20,namespace:tenant});for(const x of matches.matches??[]){if(!Number.isFinite(x.score)||x.score<.4)continue;const r=await db.prepare(`SELECT c.id,c.body,d.title,m.path FROM knowledge_chunks c JOIN knowledge_documents d ON d.id=c.document_id JOIN cms_source_metadata m ON m.document_id=d.id WHERE c.id=? AND ${eligible}`).bind(x.id,tenant).first();if(r&&!frequencyConflict(q,r.title))semantic.push({...r,score:x.score});}}catch{/* lexical fallback */}
 const exact=q.match(/\bA\d{2}SNV\d+\b/gi);let exactRows:any[]=[];
 if(exact?.length){for(const code of [...new Set(exact.map(x=>x.toUpperCase()))].slice(0,4)){const matches=(await db.prepare(`SELECT c.id,c.body,d.title,m.path FROM knowledge_chunks c JOIN knowledge_documents d ON d.id=c.document_id JOIN cms_source_metadata m ON m.document_id=d.id WHERE ${eligible} AND m.collection='products' AND lower(d.title) LIKE ? ORDER BY c.ordinal LIMIT 24`).bind(tenant,`%${code.toLowerCase()}%`).all()).results??[];exactRows.push(...matches.filter((r:any)=>r.title.toUpperCase().match(/\bA\d{2}SNV\d+\b/g)?.includes(code)).slice(0,Math.max(2,Math.floor(6/exact.length))));}}
 const route=routeQuestion(q);if(route.kind==='about_lookup'){const terms=searchTerms(q);const matches=(await db.prepare(`SELECT c.id,c.body,d.title,m.path FROM knowledge_chunks c JOIN knowledge_documents d ON d.id=c.document_id JOIN cms_source_metadata m ON m.document_id=d.id WHERE ${eligible} AND m.path='/about/' ORDER BY c.ordinal LIMIT 80`).bind(tenant).all()).results??[];exactRows=matches.map((r:any)=>({...r,relevance:terms.filter(t=>lexicalTokens(r.body).includes(t)).length})).filter((r:any)=>r.relevance>0).sort((a:any,b:any)=>b.relevance-a.relevance).slice(0,8);}
 const all=new Map([...lexical,...semantic,...exactRows].map(r=>[r.id,r]));const ids=rrf([exactRows.map(r=>r.id),lexical.map(r=>r.id),semantic.map(r=>r.id)]);const ordered=[...new Set([...exactRows.map(r=>r.id),...ids])].slice(0,10);const rows=ordered.map(id=>all.get(id));
 if(graphV2Route(q,true)==='eligible'){
  const targets=graphQueryTargets(q,true);const labels=VOCABULARY.filter(n=>targets.includes(`entity:${n.key}`)).map(n=>n.label);if(labels.length){const records=(await db.prepare(`SELECT p.id,p.quote body,d.title,m.path,p.label FROM cms_mirror_proofs p JOIN cms_sync_state s ON s.tenant_id=p.tenant_id AND s.published_epoch=p.epoch JOIN knowledge_documents d ON d.id=p.document_id JOIN cms_source_metadata m ON m.document_id=d.id WHERE p.tenant_id=? AND d.tenant_id=p.tenant_id AND d.active=1 AND p.predicate!='MENTIONS' AND p.label IN (${labels.map(()=>'?').join(',')}) ORDER BY p.id LIMIT 4`).bind(tenant,...labels).all()).results??[];for(const r of records)if(!rows.some(x=>x.path===r.path&&x.body.includes(r.body)))rows.push(r);}
 }
 const evidence=rows.map((r,i)=>({n:String(i+1),title:r.title,url:r.path,text:r.body,kind:'chunk' as const,score:Number(r.score??0)}));
 return {evidence,matchedChunks:evidence.length,matchedCatalog:0,requiresChunks:true,topScore:Math.max(0,...semantic.map(r=>Number(r.score))),threshold:.4,retrievalMode:evidence.length?'hybrid':'none'};
}
export async function scientificMirrorAnswer(env:Env,c:BotConfig,q:string,history:HistoryMessage[],locale:string,usage:Usage[],candidate=false,trace?:ConsultationTrace):Promise<Answer>{
 const t=temporalQuery(q);if(t.kind==='clarify')return temporalClarification;if(t.kind==='point')return localAnswer(env,c,q,history,usage);
 if(!await mirrorReady(env.DB,c.tenant_id))return stale;
 const scoped=Object.create(env) as Env;scoped.__chatbotUsage=u=>usage.push(u);Object.assign(scoped,{CHATBOT_ANSWER_MODEL:c.model,CHATBOT_OPENAI_REASONING_EFFORT:c.reasoning_effort,CHATBOT_MODEL_PROVIDER:c.provider??'openai'});
 const response=await answerInDetectedLanguage(scoped,q,history,false,async english=>{
  const route=candidate?consultationRoute(english):routeQuestion(english);if(trace)trace.route=route.kind;
  // Counts on a complete snapshot only. Taxonomy-specific counts require taxonomy metadata; abstain instead of guessing.
  if(route.kind==='cms_count'||route.kind==='cms_list'){
   const subject=route.subject;
   if(subject.taxonomy&&!await env.DB.prepare('SELECT 1 FROM cms_taxonomy_coverage t JOIN cms_sync_state s ON s.tenant_id=t.tenant_id AND s.published_epoch=t.epoch WHERE t.tenant_id=? AND t.collection=? AND t.taxonomy=? AND t.term=?').bind(c.tenant_id,subject.collection,subject.taxonomy,subject.term).first())return {answer:'The published snapshot does not contain a complete verified taxonomy.',sources:[],status:'no_match',topScore:0};
   const base='SELECT d.id,d.title,m.path FROM cms_source_metadata m JOIN knowledge_documents d ON d.id=m.document_id WHERE m.tenant_id=? AND d.tenant_id=m.tenant_id AND d.active=1 AND m.collection=?';
   const rows=(await env.DB.prepare(base+(subject.taxonomy?' AND EXISTS(SELECT 1 FROM cms_taxonomy_membership t JOIN cms_sync_state s ON s.tenant_id=t.tenant_id AND s.published_epoch=t.epoch WHERE t.tenant_id=m.tenant_id AND t.collection=m.collection AND t.entry_id=m.entry_id AND t.taxonomy=? AND t.term=?)':'')+' ORDER BY d.title,d.id').bind(c.tenant_id,subject.collection,...(subject.taxonomy?[subject.taxonomy,subject.term]:[])).all()).results??[];
   const sources=[{n:'1',title:route.subject.label,url:route.subject.archive}];return {answer:route.kind==='cms_count'?`The synchronized published snapshot contains ${rows.length} ${route.subject.label}. [1]`:`The synchronized published snapshot contains ${rows.length} ${route.subject.label}. [1]\n${rows.slice(0,60).map((r:any)=>`- [${String(r.title).replace(/[\[\]()\r\n]/g," ")}](${r.path})`).join('\n')}${rows.length>60?'\nThe list is limited to the first 60 entries.':''}`,sources,status:route.kind==='cms_list'&&rows.length>60?'partial':'answered',topScore:0};
  }
  if(candidate)return consultationAnswer(scoped,c,english,history,trace);
  const r=await scientificRetrieve(scoped,c,english);return simpleGroundedAnswer(scoped,english,history,r,false,true,true,true);
 },locale,candidate);
 const current=await env.DB.prepare('SELECT knowledge_revision,policy_version FROM bot_configs WHERE tenant_id=?').bind(c.tenant_id).first();if(current?.knowledge_revision!==c.knowledge_revision||current?.policy_version!==c.policy_version||!await mirrorReady(env.DB,c.tenant_id))return stale;
 return {answer:response.answer,sources:response.sources,status:response.status,topScore:response.topScore};
}
