import {planIntents} from './v4-intents.ts';
import {normalizeFaq,analyze,suspectedSecret} from './nlu.ts';
import {hash,type Db} from '../shared.ts';
import type {FAQSourceBinding} from './faq-source.ts';
import type {Answer} from './types.ts';
export type BotConfig={tenant_id:string;enabled:number;locale:string;knowledge_revision:string;policy_version:string;knowledge_mode:'cms'|'local';model:string;reasoning_effort:string;instructions:string;provider?:import('./v3-models.ts').ModelProvider};
export const cacheEligible=(q:string,historyLength=0)=>{const a=analyze(q);return planIntents(q,'en').length===1&&!historyLength&&!a.followup&&!suspectedSecret(q)&&!Object.keys(a.slots).length&&['greeting','company_information','contact_information','service_inquiry'].includes(a.intent)&&!/[\d@]|\b(?:not|never|except|without|my|our|mine|password|private)\b/i.test(q)&&q.length<120&&!/[;\n]|\b(?:also|and|or|but)\b/i.test(q);};
export function cosine(a:number[],b:number[]){if(!Array.isArray(a)||!Array.isArray(b)||a.length!==b.length||!a.length||!a.every(Number.isFinite)||!b.every(Number.isFinite))return -1;const aa=Math.max(...a.map(Math.abs)),bb=Math.max(...b.map(Math.abs));if(!aa||!bb)return -1;let d=0,x=0,y=0;for(let i=0;i<a.length;i++){const u=a[i]/aa,v=b[i]/bb;d+=u*v;x+=u*u;y+=v*v;}return Math.max(-1,Math.min(1,d/Math.sqrt(x*y)));}
export function contactSignature(q:string){return [/(?:e-?mail|courriel)/i.test(q)?'email':'',/\b(?:phone|telephone|mobile|number)\b/i.test(q)?'phone':'',/\b(?:address|location|office)\b/i.test(q)?'address':''].filter(Boolean).join('+')||'generic';}

// Only reviewed generic answers are reusable. CMS entries require a current source binding.
export type AnswerKV={get(key:string):Promise<string|null>;put(key:string,value:string,options:{expirationTtl:number}):Promise<unknown>};
export async function findCache(db:Db,cfg:BotConfig,q:string,locale:string,historyLength:number,embedding?:()=>Promise<number[]>,validateSource?:(url:string,binding:FAQSourceBinding)=>Promise<boolean>,kv?:AnswerKV):Promise<{answer:Answer;route:string}|null>{
 if(!cacheEligible(q,historyLength))return null;
 const intent=analyze(q).intent;
 const scope=[cfg.tenant_id,locale,intent,cfg.knowledge_revision,cfg.policy_version];
 const where="tenant_id=? AND locale=? AND intent=? AND knowledge_revision=? AND policy_version=? AND expires_at>CURRENT_TIMESTAMP AND EXISTS(SELECT 1 FROM bot_configs b WHERE b.tenant_id=approved_cache.tenant_id AND b.knowledge_revision=approved_cache.knowledge_revision AND b.policy_version=approved_cache.policy_version AND b.enabled=1)";
 const answer=(r:any):Answer=>({answer:r.answer,sources:JSON.parse(r.sources_json),status:'answered',topScore:0});
 const valid=async(r:any)=>{try{if(typeof r.answer!=='string'||!r.answer.trim()||!Array.isArray(JSON.parse(r.sources_json)))return false;return cfg.knowledge_mode==='local'||Boolean(r.source_url&&r.source_binding_json&&validateSource&&await validateSource(r.source_url,JSON.parse(r.source_binding_json)));}catch{return false;}};
 const key=kv?`answer:v3:${await hash(JSON.stringify([...scope,normalizeFaq(q)]))}`:'';
 // KV is eventually consistent: cache ONLY the approved row pointer, not private or generated answer text.
 // Every hit is revalidated in authoritative D1, including revision, expiration, and source binding.
 if(kv){try{const id=await kv.get(key);if(id&&id.length<=100){const r=await db.prepare(`SELECT * FROM approved_cache WHERE ${where} AND id=? AND normalized_question=?`).bind(...scope,id,normalizeFaq(q)).first();if(r&&await valid(r))return {answer:answer(r),route:'cache_exact_kv'};}}catch{/* D1 remains authoritative */}}
 const exact=await db.prepare(`SELECT * FROM approved_cache WHERE ${where} AND normalized_question=?`).bind(...scope,normalizeFaq(q)).first();
 if(exact&&await valid(exact)){if(kv){try{const remaining=Math.floor((Date.parse(String(exact.expires_at).replace(' ','T')+'Z')-Date.now())/1000);if(remaining>=60)await kv.put(key,String(exact.id),{expirationTtl:Math.min(3600,remaining)});}catch{/* optional */}}return {answer:answer(exact),route:'cache_exact'};}
 const rows=(await db.prepare(`SELECT * FROM approved_cache WHERE ${where} AND embedding_json IS NOT NULL ORDER BY created_at DESC LIMIT 50`).bind(...scope).all()).results??[];
 if(!embedding||!rows.some((r:any)=>r.embedding_json)||!['greeting','contact_information'].includes(intent)||/[;]|\b(?:and|or|also|but|how much|which|different|another|personal|direct|mobile|phone|address)\b/i.test(q))return null;
 // Require semantic similarity AND manually bounded intent, no slots, no negation or history.
 let vec:number[];try{vec=await embedding()}catch{return null}const scored=rows.filter((r:any)=>r.embedding_json&&(intent!=='contact_information'||contactSignature(q)===contactSignature(r.question))).map((r:any)=>{try{return {r,s:cosine(vec,JSON.parse(r.embedding_json))}}catch{return {r,s:-1}}}).sort((a:any,b:any)=>b.s-a.s);
 if(scored[0]?.s>=.97&&(!scored[1]||scored[0].s-scored[1].s>=.04)&&await valid(scored[0].r))return {answer:answer(scored[0].r),route:'cache_semantic'};
 return null;
}
export async function approveCmsCache(db:Db,cfg:BotConfig,entry:{question:string;answer:string;locale:string;sourceUrl:string;sourceTitle:string;binding:FAQSourceBinding;embedding?:number[];expiresAt:string}){
 if(cfg.knowledge_mode!=='cms'||!cacheEligible(entry.question)||!entry.answer.trim()||entry.answer.length>2000||suspectedSecret(entry.answer)||!entry.sourceUrl.startsWith('/')||entry.sourceUrl.startsWith('//'))throw Error('Invalid reviewed cache');
 const expiry=new Date(entry.expiresAt);if(!Number.isFinite(+expiry)||+expiry<=Date.now()||+expiry>Date.now()+31*86400000)throw Error('Invalid expiry');
 const intent=analyze(entry.question).intent;await db.prepare("INSERT INTO approved_cache(id,tenant_id,locale,intent,question,normalized_question,answer,sources_json,knowledge_revision,policy_version,embedding_json,expires_at,source_binding_json,source_url) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(tenant_id,locale,intent,normalized_question,knowledge_revision,policy_version) DO UPDATE SET answer=excluded.answer,sources_json=excluded.sources_json,embedding_json=excluded.embedding_json,expires_at=excluded.expires_at,source_binding_json=excluded.source_binding_json,source_url=excluded.source_url").bind(crypto.randomUUID(),cfg.tenant_id,entry.locale,intent,entry.question,normalizeFaq(entry.question),entry.answer,JSON.stringify([{title:entry.sourceTitle,url:entry.sourceUrl}]),cfg.knowledge_revision,cfg.policy_version,entry.embedding?JSON.stringify(entry.embedding):null,expiry.toISOString().slice(0,19).replace('T',' '),JSON.stringify(entry.binding),entry.sourceUrl).run();
}
