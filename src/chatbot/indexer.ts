import {hash,embed,EMBED_MODEL,allRows,type Env} from './shared.ts';
import {loadPublished} from './extract.ts';
import {chunkText} from './chunk.ts';
import {catalogFromEntries,contentPath} from './catalog.ts';
import {legacyHref} from '../site/config/legacy-permalinks';
import {interleaveCollections} from './schedule.ts';
const now=()=>new Date().toISOString();
const stateId=(item:any)=>`${item.collection}:${item.entry_id}`;

export async function indexBatch(env:Env,limit=3,force=false){
 const entries:any[]=[];const loadedCollections=new Set<string>();
 for(const col of ['posts','pages','products','services']){try{entries.push(...await loadPublished(env.DB,col));loadedCollections.add(col)}catch(e){console.error('[chatbot] read collection',col,String(e));}}
 const current=new Map(entries.map(e=>[stateId(e),e]));
 const states=await allRows(env.DB,'SELECT * FROM chatbot_index_state');const old=new Map(states.map(x=>[x.id,x]));
 const results={scanned:entries.length,indexed:0,failed:0,removed:0,skipped:0};
 // Publication deletions: first make all chunks unusable, then delete remote vectors.
 for(const s of states.filter(s=>loadedCollections.has(s.collection)&&!current.has(s.id)).slice(0,limit)){
  await env.DB.prepare("UPDATE chatbot_chunks SET status='deleting' WHERE collection=? AND entry_id=?").bind(s.collection,s.id.slice(s.collection.length+1)).run();
  const ids=(await allRows(env.DB,'SELECT id FROM chatbot_chunks WHERE collection=? AND entry_id=?',[s.collection,s.id.slice(s.collection.length+1)])).map(x=>x.id);
  try{if(ids.length)await env.CHATBOT_VECTORS.deleteByIds(ids);await env.DB.prepare('DELETE FROM chatbot_chunks WHERE collection=? AND entry_id=?').bind(s.collection,s.id.slice(s.collection.length+1)).run();await env.DB.prepare('DELETE FROM chatbot_index_state WHERE id=?').bind(s.id).run();results.removed++}catch(e){await env.DB.prepare("UPDATE chatbot_index_state SET status='failed',retry_count=retry_count+1,last_error=?,next_retry_at=datetime('now','+10 minutes') WHERE id=?").bind(String(e).slice(0,400),s.id).run();results.failed++}
 }
 for(const e of interleaveCollections(entries)){
  if(results.indexed+results.failed>=limit)break;
  const id=stateId(e);const contentHash=await hash('vector_v5_multigranularity\n'+e.title+'\n'+e.text);const prev=old.get(id);
  if(!force&&prev?.status==='active'&&prev?.content_hash===contentHash){results.skipped++;continue}
  if(!force&&prev?.next_retry_at&&Date.parse(prev.next_retry_at.replace(' ','T')+'Z')>Date.now()){results.skipped++;continue}
  const parts=chunkText(e.text);const records=[];
  // A document-level vector captures the title + introduction, while chunk
  // vectors preserve all original scientific facts. Both live in Vectorize.
  // D1 only resolves IDs discovered in Vectorize; the overview is never an
  // invented summary. The index version above schedules a gradual rebuild.
  const overview=e.text.trim().slice(0,2200);
  if(overview){records.push({id:`d:${(await hash(id)).slice(0,20)}:${contentHash.slice(0,20)}`,collection:e.collection,entry_id:e.entry_id,slug:e.slug,title:e.title,url:legacyHref(e.collection,e.slug)||contentPath(e.collection,e.slug),heading:'Document overview',text:overview,content_hash:contentHash});}
  for(let i=0;i<parts.length;i++){
   const vectorId=`c:${(await hash(id)).slice(0,20)}:${contentHash.slice(0,20)}:${i}`;
   records.push({id:vectorId,collection:e.collection,entry_id:e.entry_id,slug:e.slug,title:e.title,url:legacyHref(e.collection,e.slug)||contentPath(e.collection,e.slug),heading:e.title,text:parts[i],content_hash:contentHash});
  }
  try{
   await env.DB.prepare(`INSERT INTO chatbot_index_state(id,collection,slug,content_hash,chunk_count,status,updated_at) VALUES(?,?,?,?,?,'pending',?) ON CONFLICT(id) DO UPDATE SET status='pending',updated_at=excluded.updated_at`).bind(id,e.collection,e.slug,prev?.content_hash||'',prev?.chunk_count||0,now()).run();
   for(const record of records){await env.DB.prepare(`INSERT INTO chatbot_chunks(id,collection,entry_id,slug,title,url,heading,text,content_hash,embed_model,status,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,'pending',?) ON CONFLICT(id) DO UPDATE SET collection=excluded.collection,entry_id=excluded.entry_id,slug=excluded.slug,title=excluded.title,url=excluded.url,heading=excluded.heading,text=excluded.text,content_hash=excluded.content_hash,embed_model=excluded.embed_model,status='pending',updated_at=excluded.updated_at`).bind(record.id,record.collection,record.entry_id,record.slug,record.title,record.url,record.heading,record.text,record.content_hash,EMBED_MODEL,now()).run()}
   for(const r of records){const values=await embed(env,`${r.title}\n${r.heading}\n${r.text}`);await env.CHATBOT_VECTORS.upsert([{id:r.id,values,metadata:{collection:r.collection,slug:r.slug}}]);}
   // D1 batch transaction: activate new snapshot and deactivate previous atomically.
   const cmds=[env.DB.prepare("UPDATE chatbot_chunks SET status='deleting' WHERE collection=? AND entry_id=? AND content_hash<>?").bind(e.collection,e.entry_id,contentHash),env.DB.prepare("UPDATE chatbot_chunks SET status='active',embedded_at=?,updated_at=? WHERE collection=? AND entry_id=? AND content_hash=?").bind(now(),now(),e.collection,e.entry_id,contentHash),env.DB.prepare("UPDATE chatbot_index_state SET content_hash=?,chunk_count=?,status='active',retry_count=0,next_retry_at=NULL,last_error=NULL,indexed_at=?,updated_at=? WHERE id=?").bind(contentHash,records.length,now(),now(),id)];
   await env.DB.batch(cmds);
   const stale=await allRows(env.DB,"SELECT id FROM chatbot_chunks WHERE collection=? AND entry_id=? AND status='deleting'",[e.collection,e.entry_id]);
   if(stale.length){try{await env.CHATBOT_VECTORS.deleteByIds(stale.map(x=>x.id));await env.DB.prepare("DELETE FROM chatbot_chunks WHERE collection=? AND entry_id=? AND status='deleting'").bind(e.collection,e.entry_id).run()}catch(err){console.warn('[chatbot] stale vectors queued',String(err))}}
   results.indexed++;
  }catch(error){const attempts=(prev?.retry_count||0)+1;const delay=Math.min(3600,Math.pow(2,Math.min(attempts,7))*60);await env.DB.prepare("UPDATE chatbot_index_state SET status='failed',retry_count=?,last_error=?,next_retry_at=datetime('now', ?),updated_at=? WHERE id=?").bind(attempts,String(error).slice(0,400),`+${delay} seconds`,now(),id).run();results.failed++;console.error('[chatbot] index failed',id,String(error))}
 }
 // Rebuild catalog from published entries; never include draft documents.
 await env.DB.batch([env.DB.prepare('DELETE FROM chatbot_catalog'),...catalogFromEntries(entries).map(c=>env.DB.prepare('INSERT INTO chatbot_catalog(id,kind,title,url,summary,updated_at) VALUES(?,?,?,?,?,?)').bind(c.id,c.kind,c.title,c.url,c.summary,now()))]);
 return results;
}
export async function verifyIndex(env:Env){const db=env.DB;const counts=await db.prepare("SELECT status,COUNT(*) count FROM chatbot_chunks GROUP BY status").all();const ids=(await allRows(db,"SELECT id FROM chatbot_chunks WHERE status='active' LIMIT 25")).map(x=>x.id);let found:number|null=null;try{const data=await env.CHATBOT_VECTORS.getByIds?.(ids);found=Array.isArray(data)?data.length:null}catch{}return {counts:counts.results,sampled:ids.length,vectorsFound:found,check:'Vectorize sample check only; not a full consistency count'};}
export async function pruneLogs(env:Env){await env.DB.prepare("DELETE FROM chatbot_logs WHERE created_at < datetime('now','-30 days')").run();await env.DB.prepare("DELETE FROM chatbot_rate WHERE expires_at < datetime('now')").run()}
