import {EMBED_MODEL,type Db,type Env} from '../shared.ts';
import type {ServiceEnv} from './v2-service.ts';

// Conservative default: bounded synchronous multi-text inference, not the async AI Batch API.
export const INDEX_BATCH_SIZE=20;
const active='FROM knowledge_chunks c JOIN knowledge_documents d ON d.id=c.document_id LEFT JOIN knowledge_vector_state v ON v.chunk_id=c.id WHERE d.active=1 AND d.tenant_id=?';
export async function indexProgress(db:Db,tenant:string){
 const counts=await db.prepare(`SELECT COUNT(*) total,COUNT(v.chunk_id) submitted ${active}`).bind(tenant).first();
 const job=await db.prepare("SELECT reindex_requested,last_batch_at,last_error,last_error_at,last_mutation_id,CASE WHEN lease_until>CURRENT_TIMESTAMP THEN 1 ELSE 0 END running FROM knowledge_index_jobs WHERE tenant_id=?").bind(tenant).first();
 const sync=await db.prepare('SELECT collection_index,cursor,last_complete_at,published_epoch,dirty FROM cms_sync_state WHERE tenant_id=?').bind(tenant).first();
 const sources=(await db.prepare('SELECT m.collection,COUNT(*) total FROM cms_source_metadata m JOIN knowledge_documents d ON d.id=m.document_id WHERE m.tenant_id=? AND d.tenant_id=m.tenant_id AND d.active=1 GROUP BY m.collection').bind(tenant).all()).results??[];
 const total=Number(counts?.total??0),submitted=Number(counts?.submitted??0);
 return {total,submitted,remaining:total-submitted,batchSize:INDEX_BATCH_SIZE,job:job??null,sync:sync??null,sources};
}
export async function requestReindex(db:Db,tenant:string){
 // Never remove documents or Vectorize vectors; the worker resets only the active tenant's submission markers under lease.
 await db.prepare("INSERT INTO knowledge_index_jobs(tenant_id,reindex_requested,last_reindex_requested_at) VALUES(?,1,CURRENT_TIMESTAMP) ON CONFLICT(tenant_id) DO UPDATE SET reindex_requested=1,last_reindex_requested_at=CURRENT_TIMESTAMP WHERE last_reindex_requested_at IS NULL OR last_reindex_requested_at<datetime('now','-1 minute')").bind(tenant).run();
}
export async function embedBatch(ai:Env['AI'],texts:string[]):Promise<number[][]>{
 if(!texts.length||texts.length>INDEX_BATCH_SIZE)throw Error('Invalid embedding batch size');
 const res=await ai.run(EMBED_MODEL,{text:texts});
 const data=res?.data??res?.result?.data;
 if(!Array.isArray(data)||data.length!==texts.length||data.some((v:unknown)=>!Array.isArray(v)||v.length!==1024||!v.every(n=>typeof n==='number'&&Number.isFinite(n))))throw Error('Invalid embedding batch response');
 return data;
}
export async function indexTenant(env:ServiceEnv,tenant:string){
 const db=env.CHATBOT_DB,token=crypto.randomUUID();
 await db.prepare('INSERT OR IGNORE INTO knowledge_index_jobs(tenant_id) VALUES(?)').bind(tenant).run();
 const claim=await db.prepare("UPDATE knowledge_index_jobs SET lease_token=?,lease_until=datetime('now','+5 minutes') WHERE tenant_id=? AND (lease_until IS NULL OR lease_until<=CURRENT_TIMESTAMP)").bind(token,tenant).run();
 if(Number(claim.meta?.changes)!==1)return {status:'busy',submitted:0};
 const owns='EXISTS(SELECT 1 FROM knowledge_index_jobs WHERE tenant_id=? AND lease_token=? AND lease_until>CURRENT_TIMESTAMP)';
 let stage='bindings';
 try{
  if(!env.AI||!env.CHATBOT_VECTORS)throw Error('Missing AI or Vectorize binding');
  stage='reindex-reset';
  const reset=await db.prepare('SELECT reindex_requested FROM knowledge_index_jobs WHERE tenant_id=? AND lease_token=?').bind(tenant,token).first();
  if(Number(reset?.reindex_requested)===1)await db.batch([
   db.prepare(`DELETE FROM knowledge_vector_state WHERE chunk_id IN (SELECT c.id FROM knowledge_chunks c JOIN knowledge_documents d ON d.id=c.document_id WHERE d.tenant_id=? AND d.active=1) AND ${owns}`).bind(tenant,tenant,token),
   db.prepare(`UPDATE knowledge_index_jobs SET reindex_requested=0 WHERE tenant_id=? AND ${owns}`).bind(tenant,tenant,token)]);
  stage='read';
  const rows=(await db.prepare(`SELECT c.id,c.body,d.title ${active} AND v.chunk_id IS NULL ORDER BY c.id LIMIT ?`).bind(tenant,INDEX_BATCH_SIZE).all()).results??[];
  if(!rows.length)return {status:'complete',submitted:0};
  stage='embedding';
  const vectors=await embedBatch(env.AI,rows.map((r:any)=>`${r.title}\n${r.body}`));
  stage='lease';
  if(!await db.prepare(`SELECT 1 WHERE ${owns}`).bind(tenant,token).first())throw Error('Index lease lost');
  stage='upsert';
  const mutation=await env.CHATBOT_VECTORS.upsert(rows.map((r:any,i:number)=>({id:r.id,values:vectors[i],namespace:tenant})));
  if(typeof mutation?.mutationId!=='string'||!mutation.mutationId)throw Error('Missing Vectorize mutation receipt');
  stage='commit';
  const writes=await db.batch([
   ...rows.map((r:any)=>db.prepare(`INSERT OR IGNORE INTO knowledge_vector_state(chunk_id) SELECT c.id FROM knowledge_chunks c JOIN knowledge_documents d ON d.id=c.document_id WHERE c.id=? AND d.tenant_id=? AND d.active=1 AND ${owns}`).bind(r.id,tenant,tenant,token)),
   db.prepare(`UPDATE knowledge_index_jobs SET last_batch_at=CURRENT_TIMESTAMP,last_error=NULL,last_error_at=NULL,last_mutation_id=? WHERE tenant_id=? AND ${owns}`).bind(mutation.mutationId,tenant,tenant,token)]);
  if(Number(writes.at(-1)?.meta?.changes)!==1)throw Error('Index lease lost');
  const pending=await db.prepare(`SELECT 1 ${active} AND v.chunk_id IS NULL LIMIT 1`).bind(tenant).first();
  const next=await db.prepare('SELECT reindex_requested FROM knowledge_index_jobs WHERE tenant_id=?').bind(tenant).first();
  return {status:pending||Number(next?.reindex_requested)===1?'progress':'complete',submitted:rows.length};
 }catch(e){
  // Persist a bounded stage code, not raw upstream error strings (may contain sensitive details).
  await db.prepare(`UPDATE knowledge_index_jobs SET last_error=?,last_error_at=CURRENT_TIMESTAMP WHERE tenant_id=? AND ${owns}`).bind(stage,tenant,tenant,token).run();
  console.error('[knowledge-index] failed',{tenant,stage,errorType:e instanceof Error?e.name:'unknown'});throw e;
 }finally{await db.prepare('UPDATE knowledge_index_jobs SET lease_token=NULL,lease_until=NULL WHERE tenant_id=? AND lease_token=?').bind(tenant,token).run();}
}
export async function pendingIndexTenants(db:Db){
 return ((await db.prepare("SELECT DISTINCT d.tenant_id FROM knowledge_chunks c JOIN knowledge_documents d ON d.id=c.document_id LEFT JOIN knowledge_vector_state v ON v.chunk_id=c.id WHERE d.active=1 AND v.chunk_id IS NULL UNION SELECT tenant_id FROM knowledge_index_jobs WHERE reindex_requested=1 ORDER BY tenant_id LIMIT 20").all()).results??[]).map((r:any)=>String(r.tenant_id));
}
export async function queueIndex(env:ServiceEnv,tenant:string){if(!env.EVENT_QUEUE)throw Error('Index queue unavailable');await env.EVENT_QUEUE.send({kind:'knowledge-index',tenant});}
