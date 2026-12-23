import {hash,type Db} from '../shared.ts';
import {analyze,normalizeFaq,suspectedSecret} from './nlu.ts';
import {cacheEligible,approveCmsCache,contactSignature,type BotConfig} from './v2-cache.ts';
import {mirrorSourceCurrent} from './v3-cms-sync.ts';
import type {FAQSourceBinding} from './faq-source.ts';
import {starterCache} from './v6-cache-starter.ts';
export class CacheAdminError extends Error { status:number; constructor(message:string,status=400){super(message);this.status=status} }
const fail=(message:string,status=400):never=>{throw new CacheAdminError(message,status)};
const safePath=(x:unknown):x is string=>typeof x==='string'&&/^\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]*\/?$/.test(x)&&x.length<=300&&!x.includes('//');
type Check=(url:string,binding:FAQSourceBinding)=>Promise<boolean>;
export async function previewCache(db:Db,c:BotConfig,d:any,check:Check){
 if(c.tenant_id!=='drbulja'||c.knowledge_mode!=='cms')fail('CMS cache is available only for Dr Bulja',409);
 if(typeof d.question!=='string'||!cacheEligible(d.question)||d.locale!=='en'||typeof d.answer!=='string'||!d.answer.trim()||d.answer.length>2000||suspectedSecret(d.answer)||!safePath(d.sourceUrl)||!Number.isInteger(d.ttlDays)||d.ttlDays<1||d.ttlDays>31)fail('Invalid public English cache draft or expiry');
 const question=d.question.trim(),answer=d.answer.trim(),sourceUrl=d.sourceUrl,locale='en',ttlDays=d.ttlDays,semantic=d.semantic===true,intent=analyze(question).intent;
 // Do not enable embedding search for technical claims, products, requirements or multi-intent questions.
 if(semantic&&!(intent==='greeting'||intent==='contact_information'&&['generic','email'].includes(contactSignature(question))))fail('Semantic cache only supports reviewed generic contact/greeting');
 const rows=(await db.prepare('SELECT m.collection,m.entry_id,m.revision_id,m.content_hash,m.document_id,d.title FROM cms_source_metadata m JOIN knowledge_documents d ON d.id=m.document_id AND d.tenant_id=m.tenant_id WHERE m.tenant_id=? AND m.path=? AND d.active=1 LIMIT 2').bind(c.tenant_id,sourceUrl).all()).results??[];
 if(rows.length!==1)fail('Current source not found or ambiguous',409);
 const r=rows[0],binding:FAQSourceBinding={collection:r.collection,entryId:r.entry_id,revisionId:r.revision_id,contentHash:r.content_hash};
 if(!await mirrorSourceCurrent(db,c.tenant_id,sourceUrl,binding)||!await check(sourceUrl,binding))fail('Source is not current; wait for CMS sync',409);
 const chunks=(await db.prepare('SELECT body FROM knowledge_chunks WHERE document_id=? ORDER BY ordinal LIMIT 80').bind(r.document_id).all()).results??[];
 const sourceText=chunks.map((x:any)=>String(x.body)).join('\n\n');if(!sourceText)fail('Source has no indexed text',409);
 const draft={question,answer,sourceUrl,locale,ttlDays,semantic};
 const reviewKey=await hash(JSON.stringify([c.tenant_id,c.knowledge_revision,c.policy_version,binding,draft]));
 return {draft,intent,sourceTitle:r.title,sourceText,binding,reviewKey,knowledgeRevision:c.knowledge_revision,policyVersion:c.policy_version};
}
export async function publishCache(db:Db,c:BotConfig,d:any,check:Check,embedding:(q:string)=>Promise<number[]>){
 if(d.reviewed!==true||typeof d.reviewKey!=='string')fail('Explicit source review required');
 const p=await previewCache(db,c,d,check);if(p.reviewKey!==d.reviewKey)fail('Draft, source or configuration changed; preview again',409);
 const vector=p.draft.semantic?await embedding(p.draft.question):undefined;
 if(vector&&(!Array.isArray(vector)||vector.length!==1024||!vector.every(Number.isFinite)||!vector.some(Boolean)))fail('Invalid semantic embedding',409);
 // Recheck after optional network call; D1 revision/TTL checks also fence any racing publication on read.
 const current=await db.prepare('SELECT knowledge_revision,policy_version FROM bot_configs WHERE tenant_id=? AND enabled=1').bind(c.tenant_id).first();
 if(!current||current.knowledge_revision!==c.knowledge_revision||current.policy_version!==c.policy_version||!await mirrorSourceCurrent(db,c.tenant_id,p.draft.sourceUrl,p.binding)||!await check(p.draft.sourceUrl,p.binding))fail('Source or configuration changed; preview again',409);
 await approveCmsCache(db,c,{...p.draft,sourceTitle:p.sourceTitle,binding:p.binding,embedding:vector,expiresAt:new Date(Date.now()+p.draft.ttlDays*86400000).toISOString()});
 const row=await db.prepare('SELECT id FROM approved_cache WHERE tenant_id=? AND locale=? AND intent=? AND normalized_question=? AND knowledge_revision=? AND policy_version=?').bind(c.tenant_id,p.draft.locale,p.intent,normalizeFaq(p.draft.question),c.knowledge_revision,c.policy_version).first();
 return {ok:true,id:row?.id??null};
}
export async function listCache(db:Db,c:BotConfig){const rows=(await db.prepare(`SELECT id,locale,intent,question,answer,source_url,expires_at,created_at,embedding_json IS NOT NULL AS semantic,CASE WHEN knowledge_revision=? AND policy_version=? AND expires_at>CURRENT_TIMESTAMP THEN 'current_scope' ELSE 'expired_or_stale' END AS scope_status FROM approved_cache WHERE tenant_id=? ORDER BY created_at DESC,id LIMIT 200`).bind(c.knowledge_revision,c.policy_version,c.tenant_id).all()).results??[];return {rows,limit:200,notice:'Current scope is not a guarantee of a hit; source validity is checked again on every read.'};}
export async function removeCache(db:Db,c:BotConfig,d:any){if(d.confirmed!==true||typeof d.id!=='string'||!/^[a-f0-9-]{36}$/i.test(d.id))fail('Confirm a valid cache ID');const r=await db.prepare('DELETE FROM approved_cache WHERE tenant_id=? AND id=?').bind(c.tenant_id,d.id).run();return {ok:true,removed:Number(r.meta?.changes??0)};}
export function publicCacheDrafts(c:BotConfig){if(c.tenant_id!=='drbulja'||c.knowledge_mode!=='cms')fail('Starter pack is only for Dr Bulja',409);return {drafts:starterCache,notice:'These are source-based drafts, not approved cache. Preview current CMS source and approve each selected draft.'};}
