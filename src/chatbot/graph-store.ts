import {liveSources,containsSourceQuote} from './graph-source.ts';
import {allowedCollection,type GraphProof} from './graph-types.ts';
import type {Env} from './shared.ts';
import {budgetCap} from './abuse-guard.ts';
export const PROOF_SELECT=`SELECT p.id AS proof_id,e.id AS edge_id,e.source_id,e.target_id,e.predicate,s.id AS snapshot_id,d.id AS document_id,d.collection,d.entry_id,s.content_hash,s.revision_id,p.chunk_id,p.quote,p.start_offset,c.title,c.url,c.text
 FROM chatbot_graph_edge_evidence p JOIN chatbot_graph_edges e ON e.id=p.edge_id
 JOIN chatbot_graph_snapshots s ON s.id=p.snapshot_id AND s.state='active'
 JOIN chatbot_graph_documents d ON d.id=s.document_id AND d.active_snapshot=s.id AND e.source_id=d.id
 JOIN chatbot_chunks c ON c.id=p.chunk_id AND c.collection=d.collection AND c.entry_id=d.entry_id AND c.content_hash=s.content_hash AND c.status='active'`;
export function validProof(p:GraphProof,live:Awaited<ReturnType<typeof liveSources>>):boolean{
 const source=live.get(p.document_id);
 return !!source&&allowedCollection(p.collection)&&source.content_hash===p.content_hash&&source.revision_id===p.revision_id&&source.title===p.title&&Number.isInteger(p.start_offset)&&p.start_offset>=0&&p.quote.length>=10&&p.text.slice(p.start_offset,p.start_offset+p.quote.length)===p.quote&&containsSourceQuote(source.text,p.quote)&&p.url.startsWith('/')&&!p.url.startsWith('//');
}
async function verifyProofsRead(env:Env,proofs:GraphProof[]){
 if(!proofs.length)return true;if(proofs.length>30)return false;
 const ids=[...new Set(proofs.map(p=>p.proof_id))];
 const current=(await env.DB.prepare(`${PROOF_SELECT} WHERE p.state='verified' AND p.id IN (${ids.map(()=>'?').join(',')})`).bind(...ids).all()).results as GraphProof[];
 if(current.length!==ids.length)return false;
 const live=await liveSources(env,current);
 return proofs.every(p=>current.some(c=>c.proof_id===p.proof_id&&c.edge_id===p.edge_id&&c.snapshot_id===p.snapshot_id&&c.chunk_id===p.chunk_id&&c.quote===p.quote&&c.text===p.text&&c.url===p.url&&validProof(c,live)));
}
export async function verifyProofs(env:Env,proofs:GraphProof[]){
 let timer:ReturnType<typeof setTimeout>|undefined;
 try{return await Promise.race([verifyProofsRead(env,proofs),new Promise<boolean>(resolve=>{timer=setTimeout(()=>resolve(false),800)})]);}catch{return false;}finally{if(timer!==undefined)clearTimeout(timer);}
}
export async function graphMetrics(env:Env,outcome:string){try{await env.DB.prepare("INSERT INTO chatbot_graph_metrics(day,outcome,count) VALUES(date('now'),?,1) ON CONFLICT(day,outcome) DO UPDATE SET count=count+1").bind(outcome).run()}catch{/* metrics must not affect response */}}
export async function graphReport(env:Env){
 const [snapshots,edges,metrics,state,job,scan]=await Promise.all([
  env.DB.prepare('SELECT state,COUNT(*) AS count FROM chatbot_graph_snapshots GROUP BY state').all(),
  env.DB.prepare(`${PROOF_SELECT} WHERE p.state='pending' ORDER BY p.id LIMIT 30`).all(),
  env.DB.prepare("SELECT * FROM chatbot_graph_metrics WHERE day>=date('now','-6 days') ORDER BY day DESC LIMIT 100").all(),
  env.DB.prepare('SELECT paused,scan_cursor,expires_at FROM chatbot_graph_index_state WHERE id=1').first(),
  env.DB.prepare('SELECT status,started_at,completed_at,batches,last_status FROM chatbot_graph_index_run WHERE id=1').first(),
  env.DB.prepare("SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN id>(SELECT scan_cursor FROM chatbot_graph_index_state WHERE id=1) THEN 1 ELSE 0 END),0) AS remaining FROM chatbot_index_state WHERE status='active'").first(),
 ]);
 const counts=await env.DB.prepare('SELECT state,COUNT(*) AS count FROM chatbot_graph_edge_evidence GROUP BY state').all();
 const verified=(await env.DB.prepare(`${PROOF_SELECT} WHERE p.state='verified' ORDER BY p.id LIMIT 30`).all()).results??[];
 return {snapshots:snapshots.results,pending:(edges.results??[]).map((p:any)=>({id:p.proof_id,predicate:p.predicate,entity:p.target_id,title:p.title,url:p.url,quote:p.quote})),verified:verified.map((p:any)=>({id:p.proof_id,predicate:p.predicate,entity:p.target_id,title:p.title,url:p.url,quote:p.quote})),counts:counts.results,metrics:metrics.results,state,job,scan,indexDailyLimit:budgetCap(env,'graph_index')};
}
export async function reviewGraphProof(env:Env,id:string,approve:boolean){
 const p=await env.DB.prepare(`${PROOF_SELECT} WHERE p.id=? AND p.state IN ('pending','verified')`).bind(id).first() as GraphProof|null;
 if(!p)throw Error('Proof is no longer pending in an active snapshot');
 if(approve&&(!validProof(p,await liveSources(env,[p]))||p.predicate==='MENTIONS'))throw Error('Proof is stale or navigation-only');
 const result=await env.DB.prepare("UPDATE chatbot_graph_edge_evidence SET state=?,reviewed_at=CURRENT_TIMESTAMP WHERE id=? AND state IN ('pending','verified') AND snapshot_id=? AND EXISTS(SELECT 1 FROM chatbot_graph_documents WHERE id=? AND active_snapshot=?)").bind(approve?'verified':'rejected',id,p.snapshot_id,p.document_id,p.snapshot_id).run();
 if(Number(result.meta?.changes)!==1)throw Error('Concurrent review or snapshot change');return {ok:true};
}
