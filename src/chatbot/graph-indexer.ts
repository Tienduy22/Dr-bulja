import {hash,type Env} from './shared.ts';
import {liveSources,containsSourceQuote} from './graph-source.ts';
import {proposals} from './graph-ontology.ts';
import {documentId,allowedCollection,type GraphEnv} from './graph-types.ts';
import {graphMetrics} from './graph-store.ts';
import {reserveCredits,budgetCap,logGuard} from './abuse-guard.ts';
// No LLM/embedding calls. One document, two chunks per tick. Lease token is
// checked inside the write transaction, so an expired owner cannot activate.
// The start command resumes the existing durable cursor. It does not reset or
// rebuild snapshots. Repeated starts and multiple tabs are idempotent.
export async function startGraphIndexRun(env:GraphEnv){
 if(env.CHATBOT_GRAPH_INDEX_ENABLED!=='1'||env.CHATBOT_SPAM_GUARD_ENABLED!=='1')return {status:'disabled'};
 await env.DB.batch([
  env.DB.prepare("UPDATE chatbot_graph_index_run SET status='running',started_at=CURRENT_TIMESTAMP,completed_at=NULL,batches=0,last_status=NULL WHERE id=1 AND status<>'running'"),
  env.DB.prepare('UPDATE chatbot_graph_index_state SET paused=0 WHERE id=1'),
 ]);
 return {status:'running'};
}
export async function graphIndexTick(env:GraphEnv,jobOnly=false){
 if(env.CHATBOT_GRAPH_INDEX_ENABLED!=='1'||env.CHATBOT_SPAM_GUARD_ENABLED!=='1')return {status:'disabled'};
 const token=crypto.randomUUID(),db=env.DB;
 const claim=await db.prepare("UPDATE chatbot_graph_index_state SET token=?,expires_at=datetime('now','+3 minutes') WHERE id=1 AND paused=0 AND (token IS NULL OR expires_at<=CURRENT_TIMESTAMP)"+(jobOnly?" AND EXISTS(SELECT 1 FROM chatbot_graph_index_run WHERE id=1 AND status='running')":"")+" RETURNING scan_cursor").bind(token).all();
 if(claim.results?.length!==1)return {status:'busy_or_paused'};
 const cursor=String(claim.results[0].scan_cursor??'');
 const owns="EXISTS(SELECT 1 FROM chatbot_graph_index_state WHERE id=1 AND token=? AND expires_at>CURRENT_TIMESTAMP AND paused=0)";
 const step=(sql:string,args:any[])=>db.prepare(sql).bind(...args,token);
 const record=async(status:string,increment=true)=>{
  await db.prepare(`UPDATE chatbot_graph_index_run SET last_status=?,batches=batches+? WHERE id=1 AND status='running' AND ${owns}`).bind(status,Number(increment),token).run();
  return {status};
 };
 try{
  if(!await reserveCredits(env,'graph_index',1,budgetCap(env,'graph_index'))){
   await logGuard(env,'graph_index','budget_denied');
   return await record('budget_denied',false);
  }
  const item=await db.prepare("SELECT id,collection,content_hash FROM chatbot_index_state WHERE status='active' AND id>? ORDER BY id LIMIT 1").bind(cursor).first();
  if(!item){
   // Complete the explicit run and reset the cursor in the same D1 transaction.
   // A paused or expired lease cannot mark a run complete.
   await db.batch([
    db.prepare(`UPDATE chatbot_graph_index_run SET status='complete',completed_at=CURRENT_TIMESTAMP,last_status='scan_wrapped',batches=batches+1 WHERE id=1 AND status='running' AND ${owns}`).bind(token),
    db.prepare(`UPDATE chatbot_graph_index_state SET scan_cursor='' WHERE id=1 AND ${owns}`).bind(token),
   ]);
   return {status:'scan_wrapped'};
  }
  const collection=String(item.collection),entry_id=String(item.id).slice(collection.length+1);
  if(!allowedCollection(collection))throw Error('Invalid index collection');
  const docId=documentId(collection,entry_id),source=(await liveSources(env,[{collection,entry_id}])).get(docId);
  const advance=async()=>db.prepare('UPDATE chatbot_graph_index_state SET scan_cursor=? WHERE id=1 AND token=? AND expires_at>CURRENT_TIMESTAMP AND paused=0').bind(item.id,token).run();
  if(!source||source.content_hash!==item.content_hash){await advance();return await record('not_current');}
  const snapshotId=await hash(JSON.stringify([docId,source.content_hash,source.revision_id]));
  await db.batch([
   step(`INSERT OR IGNORE INTO chatbot_graph_nodes(id,kind,label) SELECT ?,'Document',? WHERE ${owns}`,[docId,source.title]),
   step(`INSERT OR IGNORE INTO chatbot_graph_documents(id,collection,entry_id) SELECT ?,?,? WHERE ${owns}`,[docId,collection,entry_id]),
   step(`INSERT OR IGNORE INTO chatbot_graph_snapshots(id,document_id,content_hash,revision_id,state) SELECT ?,?,?,?,'building' WHERE ${owns}`,[snapshotId,docId,source.content_hash,source.revision_id]),
  ]);
  const snapshot=await db.prepare('SELECT state,cursor FROM chatbot_graph_snapshots WHERE id=?').bind(snapshotId).first();
  if(!snapshot){return {status:'lease_lost'};}
  if(snapshot.state==='active'){await advance();return await record('unchanged');}
  if(snapshot.state==='retired'){// Same content/revision restored: reactivation requires explicit review, not stale approvals.
   await advance();return await record('retired_snapshot_skipped');
  }
  const rows=(await db.prepare("SELECT id,text FROM chatbot_chunks WHERE collection=? AND entry_id=? AND content_hash=? AND status='active' AND id>? ORDER BY id LIMIT 3").bind(collection,entry_id,source.content_hash,snapshot.cursor).all()).results??[];
  const batch=rows.slice(0,2),stmts:any[]=[];let candidateCount=0;
  for(const row of batch){
   for(const p of proposals(String(row.text),collection)){
    if(p.predicate==='MENTIONS'||!containsSourceQuote(source.text,p.quote))continue;
    const target=`entity:${p.node.key}`,edge=await hash(JSON.stringify([docId,target,p.predicate])),proof=await hash(JSON.stringify([edge,snapshotId,row.id,p.offset]));
    stmts.push(step(`INSERT OR IGNORE INTO chatbot_graph_nodes(id,kind,label) SELECT ?,?,? WHERE ${owns}`,[target,p.node.kind,p.node.label]));
    for(const alias of p.node.aliases)stmts.push(step(`INSERT OR IGNORE INTO chatbot_graph_aliases(node_id,alias) SELECT ?,? WHERE ${owns}`,[target,alias]));
    stmts.push(step(`INSERT OR IGNORE INTO chatbot_graph_edges(id,source_id,target_id,predicate) SELECT ?,?,?,? WHERE ${owns}`,[edge,docId,target,p.predicate]));
    stmts.push(step(`INSERT OR IGNORE INTO chatbot_graph_edge_evidence(id,edge_id,snapshot_id,chunk_id,quote,start_offset) SELECT ?,?,?,?,?,? WHERE ${owns}`,[proof,edge,snapshotId,row.id,p.quote,p.offset]));candidateCount++;
   }
  }
  // Recheck live before any activation. Read-time checks remain mandatory.
  const latest=(await liveSources(env,[{collection,entry_id}])).get(docId);
  if(!latest||latest.content_hash!==source.content_hash||latest.revision_id!==source.revision_id){await advance();return await record('changed_during_index');}
  if(batch.length)stmts.push(step(`UPDATE chatbot_graph_snapshots SET cursor=? WHERE id=? AND state='building' AND ${owns}`,[batch.at(-1).id,snapshotId]));
  if(rows.length<=2){
   // Atomic snapshot switch. No proof becomes verified through indexing.
   stmts.push(step(`UPDATE chatbot_graph_snapshots SET state='retired' WHERE document_id=? AND id<>? AND state='active' AND ${owns}`,[docId,snapshotId]),step(`UPDATE chatbot_graph_snapshots SET state='active' WHERE id=? AND state='building' AND ${owns}`,[snapshotId]),step(`UPDATE chatbot_graph_documents SET active_snapshot=? WHERE id=? AND ${owns}`,[snapshotId,docId]),step(`UPDATE chatbot_graph_index_state SET scan_cursor=? WHERE id=1 AND token=? AND expires_at>CURRENT_TIMESTAMP AND paused=0`,[item.id]));
  }
  if(stmts.length)await db.batch(stmts);
  await graphMetrics(env,'index_tick');return {...await record(rows.length<=2?'snapshot_processed':'partial'),candidates:candidateCount};
 }catch(error){
  try{await record('index_error',false)}catch{/* preserve the original failure */}
  throw error;
 }finally{await db.prepare('UPDATE chatbot_graph_index_state SET token=NULL,expires_at=NULL WHERE id=1 AND token=?').bind(token).run();}
}
export async function pauseGraphIndex(env:Env,paused:boolean){await env.DB.prepare('UPDATE chatbot_graph_index_state SET paused=? WHERE id=1').bind(Number(paused)).run();return {ok:true};}
