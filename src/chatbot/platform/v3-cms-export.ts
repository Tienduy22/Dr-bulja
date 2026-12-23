import type {Env} from "../shared.ts";
import {liveSources,containsSourceQuote} from "../graph-source.ts";
import {allowedCollection} from "../graph-types.ts";
import {contentPath} from "../catalog.ts";
import {legacyHref} from "../../site/config/legacy-permalinks.ts";
import type {MirrorPage,MirrorDocument,MirrorProof} from "./v3-cms-sync.ts";
/** Only published English live revisions. Missing/unreadable revision fails the whole page, not silently skipped. */
export async function exportCmsPage(env:Env,collection:string,cursor:string):Promise<MirrorPage>{
 if(!allowedCollection(collection)||typeof cursor!=='string'||cursor.length>250)throw Error('Invalid CMS cursor');
 const rows=(await env.DB.prepare(`SELECT id,slug FROM ec_${collection} WHERE status='published' AND locale='en' AND deleted_at IS NULL AND id>? ORDER BY id LIMIT 6`).bind(cursor).all()).results??[];
 const page=rows.slice(0,5);const live=await liveSources(env,page.map((r:any)=>({collection,entry_id:String(r.id)})));const documents:MirrorDocument[]=[];
 for(const row of page){const s=live.get(`doc:${collection}:${row.id}`);if(!s){console.error('[cms-export] published source unavailable',{collection,entryId:String(row.id),slug:String(row.slug)});throw Error('Published CMS source unavailable');}let proofs:MirrorProof[]=[];
  // Existing verified Graph V3 proofs only. Absence of graph tables is an explicit empty graph, not synthetic proof.
  const graphTable=await env.DB.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='chatbot_graph_edge_evidence'").first();
  if(graphTable){const records=(await env.DB.prepare(`SELECT p.id,p.quote,e.predicate,n.label FROM chatbot_graph_documents d JOIN chatbot_graph_snapshots s ON s.id=d.active_snapshot AND s.state='active' JOIN chatbot_graph_edge_evidence p ON p.snapshot_id=s.id AND p.state='verified' JOIN chatbot_graph_edges e ON e.id=p.edge_id AND e.source_id=d.id JOIN chatbot_graph_nodes n ON n.id=e.target_id WHERE d.id=? AND s.content_hash=? AND s.revision_id=? ORDER BY p.id LIMIT 50`).bind(s.id,s.content_hash,s.revision_id).all()).results??[];proofs=records.filter((p:any)=>containsSourceQuote(s.text,p.quote)).map((p:any)=>({id:p.id,predicate:p.predicate,label:p.label,quote:p.quote}));}
  documents.push({externalId:s.id,collection,entryId:s.entry_id,revisionId:s.revision_id,contentHash:s.content_hash,title:s.title,path:legacyHref(collection,String(row.slug))||contentPath(collection,String(row.slug)),text:s.text,proofs});
 }
 return {documents,nextCursor:rows.length>5?String(page.at(-1)?.id):null};
}
