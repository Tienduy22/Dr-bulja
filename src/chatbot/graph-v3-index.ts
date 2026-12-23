/** Add new ontology evidence to existing active snapshots without retiring or
 * resetting V1 proof IDs. Every new proof starts pending. Admin-only one-click. */
import {acquireLease,releaseLease,reserveCredits,budgetCap,type GuardEnv} from './abuse-guard.ts';
import {proposals} from './graph-ontology.ts';
import {liveSources,containsSourceQuote} from './graph-source.ts';
import {hash} from './shared.ts';
export async function v3BackfillState(env:GuardEnv){return await env.DB.prepare(`SELECT COUNT(*) total,COALESCE(SUM(CASE WHEN b.complete=1 THEN 1 ELSE 0 END),0) done FROM chatbot_graph_documents d JOIN chatbot_graph_snapshots s ON s.id=d.active_snapshot AND s.state='active' LEFT JOIN chatbot_graph_v3_backfill b ON b.snapshot_id=s.id WHERE d.collection IN ('posts','products')`).first();}
export async function v3BackfillStep(env:GuardEnv){
 const db=env.DB,lease=await acquireLease(env,'graph-v3-backfill','graph-v3-backfill',{global:1,perActor:1});if(!lease)return {status:'busy'};
 try{
  const s=await db.prepare(`SELECT s.id,s.content_hash,s.revision_id,d.id doc_id,d.collection,d.entry_id,COALESCE(b.cursor,'') cursor FROM chatbot_graph_documents d JOIN chatbot_graph_snapshots s ON s.id=d.active_snapshot AND s.state='active' LEFT JOIN chatbot_graph_v3_backfill b ON b.snapshot_id=s.id WHERE d.collection IN ('posts','products') AND COALESCE(b.complete,0)=0 ORDER BY s.id LIMIT 1`).first();
  if(!s)return {status:'complete'};
  if(!await reserveCredits(env,'graph_index',1,budgetCap(env,'graph_index')))return {status:'budget_denied'};
  const key={collection:String(s.collection),entry_id:String(s.entry_id)};const live=(await liveSources(env,[key])).get(String(s.doc_id));
  // Stale snapshots cannot contribute. Mark this snapshot scanned (no new evidence).
  const owns=`EXISTS(SELECT 1 FROM chatbot_guard_leases WHERE id=? AND expires_at>CURRENT_TIMESTAMP) AND EXISTS(SELECT 1 FROM chatbot_graph_documents d JOIN chatbot_graph_snapshots s ON s.id=d.active_snapshot AND s.state='active' WHERE s.id=?)`;
  const step=(sql:string,args:unknown[])=>db.prepare(sql).bind(...args,lease,s.id);
  const progress=(cursor:string,complete:boolean)=>step(`INSERT INTO chatbot_graph_v3_backfill(snapshot_id,cursor,complete) SELECT ?,?,? WHERE ${owns} ON CONFLICT(snapshot_id) DO UPDATE SET cursor=excluded.cursor,complete=excluded.complete`,[s.id,cursor,Number(complete)]);
  if(!live||live.content_hash!==s.content_hash||live.revision_id!==s.revision_id){await progress(String(s.cursor),true).run();return {status:'processed',stale:true};}
  const rows=(await db.prepare("SELECT id,text FROM chatbot_chunks WHERE collection=? AND entry_id=? AND content_hash=? AND status='active' AND id>? ORDER BY id LIMIT 3").bind(key.collection,key.entry_id,s.content_hash,s.cursor).all()).results??[];
  const batch=rows.slice(0,2),stmts:ReturnType<typeof db.prepare>[]=[];let candidates=0;
  for(const row of batch)for(const p of proposals(String(row.text),key.collection,true)){
   if(p.predicate==='MENTIONS'||!containsSourceQuote(live.text,p.quote))continue;
   const target=`entity:${p.node.key}`,edge=await hash(JSON.stringify([s.doc_id,target,p.predicate])),proof=await hash(JSON.stringify([edge,s.id,row.id,p.offset]));
   stmts.push(step(`INSERT OR IGNORE INTO chatbot_graph_nodes(id,kind,label) SELECT ?,?,? WHERE ${owns}`,[target,p.node.kind,p.node.label]));
   for(const alias of p.node.aliases)stmts.push(step(`INSERT OR IGNORE INTO chatbot_graph_aliases(node_id,alias) SELECT ?,? WHERE ${owns}`,[target,alias]));
   stmts.push(step(`INSERT OR IGNORE INTO chatbot_graph_edges(id,source_id,target_id,predicate) SELECT ?,?,?,? WHERE ${owns}`,[edge,s.doc_id,target,p.predicate]),step(`INSERT OR IGNORE INTO chatbot_graph_edge_evidence(id,edge_id,snapshot_id,chunk_id,quote,start_offset) SELECT ?,?,?,?,?,? WHERE ${owns}`,[proof,edge,s.id,row.id,p.quote,p.offset]));candidates++;
  }
  const latest=(await liveSources(env,[key])).get(String(s.doc_id));if(!latest||latest.content_hash!==live.content_hash||latest.revision_id!==live.revision_id)return {status:'source_changed'};
  stmts.push(progress(String(batch.at(-1)?.id??s.cursor),rows.length<=2));await db.batch(stmts);return {status:'processed',candidates};
 }finally{await releaseLease(env,lease);}
}
