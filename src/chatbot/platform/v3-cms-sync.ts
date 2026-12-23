import {hash,type Db} from '../shared.ts';
import {lexicalTokens} from '../bm25f.ts';
import {chunkText} from '../chunk.ts';
import {containsSourceQuote} from '../graph-source.ts';
import {collections,allowedCollection} from '../graph-types.ts';
import {SUBJECTS} from '../question-router.ts';
import {suspectedSecret} from './nlu.ts';
import type {FAQSourceBinding} from './faq-source.ts';
export type MirrorProof={id:string;predicate:string;label:string;quote:string};
export type MirrorDocument={externalId:string;collection:string;entryId:string;revisionId:string;contentHash:string;title:string;path:string;text:string;proofs:MirrorProof[]};
export type MirrorTaxonomy={taxonomy:string;term:string;entryIds:string[]};
export type MirrorPage={documents:MirrorDocument[];nextCursor:string|null;taxonomy?:MirrorTaxonomy[]};
const validPath=(v:string)=>typeof v==='string'&&v.startsWith('/')&&!v.startsWith('//')&&!/[\\?#\r\n]/.test(v)&&v.length<=600;
async function stage(db:Db,tenant:string,epoch:string,token:string,d:MirrorDocument,origin:string){
 if(!allowedCollection(d.collection)||d.externalId!==`doc:${d.collection}:${d.entryId}`||!validPath(d.path)||typeof d.title!=='string'||!d.title.trim()||d.title.length>500||typeof d.text!=='string'||!d.text.trim()||d.text.length>120000||suspectedSecret(d.text)||typeof d.revisionId!=='string'||!/^[0-9a-f]{64}$/.test(d.contentHash)||await hash('vector_v5_multigranularity\n'+d.title+'\n'+d.text)!==d.contentHash)throw Error('Invalid CMS document');
 const u=new URL(origin);if(u.protocol!=='https:'||u.username||u.password)throw Error('Invalid CMS origin');
 const revision=await hash(JSON.stringify([d.contentHash,d.revisionId,d.path])),id=await hash(JSON.stringify([tenant,d.externalId,revision,'cms-mirror']));
 const owns="EXISTS(SELECT 1 FROM cms_sync_state WHERE tenant_id=? AND lease_token=? AND lease_until>CURRENT_TIMESTAMP AND epoch=?)";
 const bind=(sql:string,...args:unknown[])=>db.prepare(sql).bind(...args,tenant,token,epoch);
 const exists=await db.prepare('SELECT document_id FROM cms_source_metadata WHERE tenant_id=? AND document_id=?').bind(tenant,id).first();
 if(!exists){const chunks=chunkText(d.text,200,320);if(!chunks.length||chunks.length>80)throw Error('CMS document exceeds bounded chunk budget');
  const stmts=[bind(`INSERT OR IGNORE INTO knowledge_documents(id,tenant_id,external_id,title,url,revision,active) SELECT ?,?,?,?,?,?,0 WHERE ${owns}`,id,tenant,d.externalId,d.title,new URL(d.path,u.origin).href,revision),bind(`INSERT OR IGNORE INTO cms_source_metadata SELECT ?,?,?,?,?,?,? WHERE ${owns}`,id,tenant,d.collection,d.entryId,d.revisionId,d.contentHash,d.path)];
  for(let i=0;i<chunks.length;i++){const cid=await hash(`${id}:${i}`);stmts.push(bind(`INSERT OR IGNORE INTO knowledge_chunks(id,document_id,ordinal,body) SELECT ?,?,?,? WHERE ${owns}`,cid,id,i,chunks[i]),bind(`INSERT INTO knowledge_fts(chunk_id,title,body) SELECT ?,?,? WHERE NOT EXISTS(SELECT 1 FROM knowledge_fts WHERE chunk_id=?) AND ${owns}`,cid,d.title,chunks[i],cid));}
  await db.batch(stmts);
 }
 const missingLengths=(await db.prepare("SELECT c.id,c.body FROM knowledge_chunks c LEFT JOIN cms_chunk_lengths l ON l.chunk_id=c.id WHERE c.document_id=? AND l.chunk_id IS NULL").bind(id).all()).results??[];
 for(let j=0;j<missingLengths.length;j+=40)await db.batch(missingLengths.slice(j,j+40).map((r:any)=>bind(`INSERT OR IGNORE INTO cms_chunk_lengths SELECT ?,?,? WHERE ${owns}`,r.id,lexicalTokens(d.title).length,lexicalTokens(r.body).length)));
 const stmts=[bind(`INSERT INTO cms_sync_entries(tenant_id,external_id,epoch,document_id) SELECT ?,?,?,? WHERE ${owns} ON CONFLICT(tenant_id,external_id) DO UPDATE SET epoch=excluded.epoch,document_id=excluded.document_id`,tenant,d.externalId,epoch,id),bind(`DELETE FROM cms_mirror_proofs WHERE tenant_id=? AND epoch=? AND document_id=? AND ${owns}`,tenant,epoch,id)];
 if(!Array.isArray(d.proofs)||d.proofs.length>50)throw Error('Invalid proof list');for(const p of d.proofs){if(!p.id||p.id.length>200||!['MENTIONS','STUDIES','USES_MATERIAL','USES_TECHNOLOGY'].includes(p.predicate)||typeof p.label!=='string'||p.label.length>200||typeof p.quote!=='string'||p.quote.length>900||!containsSourceQuote(d.text,p.quote))throw Error('Invalid CMS proof');stmts.push(bind(`INSERT OR IGNORE INTO cms_mirror_proofs(tenant_id,epoch,id,document_id,predicate,label,quote) SELECT ?,?,?,?,?,?,? WHERE ${owns}`,tenant,epoch,p.id,id,p.predicate,p.label,p.quote));}
 const result=await db.batch(stmts);if(Number(result[0]?.meta?.changes)!==1)throw Error('Sync lease lost');
}
/** Durable cursor, resumable on failure, atomic publication at end of scan.
 * Observation time is not real-world valid_from. No inferred historical validity. */
export async function syncCms(db:Db,tenant:string,origin:string,readPage:(collection:string,cursor:string)=>Promise<MirrorPage>,pageBudget=12){
 if(!Number.isInteger(pageBudget)||pageBudget<1||pageBudget>40)throw Error('Invalid page budget');
 await db.prepare('INSERT OR IGNORE INTO cms_sync_state(tenant_id) VALUES(?)').bind(tenant).run();const token=crypto.randomUUID();
 const claim=await db.prepare("UPDATE cms_sync_state SET lease_token=?,lease_until=datetime('now','+4 minutes'),epoch=CASE WHEN epoch='' THEN ? ELSE epoch END WHERE tenant_id=? AND (lease_until IS NULL OR lease_until<=CURRENT_TIMESTAMP) RETURNING *").bind(token,crypto.randomUUID(),tenant).all();
 const row=claim.results?.[0];if(!row)return {status:'busy'};const epoch=String(row.epoch);let ci=Number(row.collection_index),cursor=String(row.cursor);
 try{for(let i=0;i<pageBudget;i++){
  const page=await readPage(collections[ci],cursor);if(!page||!Array.isArray(page.documents)||page.documents.length>5||page.nextCursor!==null&&(typeof page.nextCursor!=='string'||page.nextCursor<=cursor)||page.documents.some(d=>d.collection!==collections[ci]))throw Error('Invalid CMS page');
  for(const d of page.documents)await stage(db,tenant,epoch,token,d,origin);
  if(page.nextCursor!==null)cursor=page.nextCursor;else{ci++;cursor='';}
  const owns="EXISTS(SELECT 1 FROM cms_sync_state WHERE tenant_id=? AND lease_token=? AND lease_until>CURRENT_TIMESTAMP AND epoch=?)";
  const stmt=(sql:string,...args:unknown[])=>db.prepare(sql).bind(...args,tenant,token,epoch);
  if(page.taxonomy!==undefined){
   if(page.nextCursor!==null||!Array.isArray(page.taxonomy))throw Error('Invalid taxonomy snapshot');
   const collection=collections[ci-1];const required=Object.values(SUBJECTS).filter(x=>x.collection===collection&&'taxonomy' in x) as {taxonomy:string;term:string}[];
   if(page.taxonomy.length!==required.length||required.some(x=>page.taxonomy!.filter(t=>t.taxonomy===x.taxonomy&&t.term===x.term).length!==1))throw Error('Incomplete taxonomy snapshot');
   for(const t of page.taxonomy){if(!Array.isArray(t.entryIds)||t.entryIds.length>5000||t.entryIds.some(id=>typeof id!=='string'||!id||id.length>250))throw Error('Invalid taxonomy member');
    await stmt(`DELETE FROM cms_taxonomy_membership WHERE tenant_id=? AND epoch=? AND collection=? AND taxonomy=? AND term=? AND ${owns}`,tenant,epoch,collection,t.taxonomy,t.term).run();
    for(let j=0;j<t.entryIds.length;j+=40)await db.batch([...new Set(t.entryIds.slice(j,j+40))].map(id=>stmt(`INSERT OR IGNORE INTO cms_taxonomy_membership SELECT ?,?,?,?,?,? WHERE ${owns}`,tenant,epoch,collection,t.taxonomy,t.term,id)));
    await stmt(`INSERT OR IGNORE INTO cms_taxonomy_coverage SELECT ?,?,?,?,? WHERE ${owns}`,tenant,epoch,collection,t.taxonomy,t.term).run();
   }
  }
  if(ci===collections.length){
   // Publish a complete corpus, including unpublishes. Preserve manually reviewed historical rows.
   // Invalidate only on document or graph changes (same manifest -> retain cache revision).
   const changed=await db.prepare(`SELECT 1 WHERE EXISTS(SELECT 1 FROM cms_source_metadata m JOIN knowledge_documents d ON d.id=m.document_id WHERE m.tenant_id=? AND d.active!=CASE WHEN EXISTS(SELECT 1 FROM cms_sync_entries e WHERE e.tenant_id=m.tenant_id AND e.document_id=d.id AND e.epoch=?) THEN 1 ELSE 0 END) OR EXISTS(SELECT id,document_id,predicate,label,quote FROM cms_mirror_proofs WHERE tenant_id=? AND epoch=? EXCEPT SELECT id,document_id,predicate,label,quote FROM cms_mirror_proofs WHERE tenant_id=? AND epoch=(SELECT published_epoch FROM cms_sync_state WHERE tenant_id=?)) OR EXISTS(SELECT id,document_id,predicate,label,quote FROM cms_mirror_proofs WHERE tenant_id=? AND epoch=(SELECT published_epoch FROM cms_sync_state WHERE tenant_id=?) EXCEPT SELECT id,document_id,predicate,label,quote FROM cms_mirror_proofs WHERE tenant_id=? AND epoch=?)`).bind(tenant,epoch,tenant,epoch,tenant,tenant,tenant,tenant,tenant,epoch).first();
   if(await db.prepare(`SELECT 1 FROM cms_taxonomy_membership t WHERE t.tenant_id=? AND t.epoch=? AND NOT EXISTS(SELECT 1 FROM cms_sync_entries e JOIN cms_source_metadata m ON m.document_id=e.document_id WHERE e.tenant_id=t.tenant_id AND e.epoch=t.epoch AND m.tenant_id=t.tenant_id AND m.collection=t.collection AND m.entry_id=t.entry_id) LIMIT 1`).bind(tenant,epoch).first())throw Error("Taxonomy contains unpublished or missing member");
   const coverageChanged=await db.prepare(`SELECT 1 WHERE EXISTS(SELECT collection,taxonomy,term FROM cms_taxonomy_coverage WHERE tenant_id=? AND epoch=? EXCEPT SELECT collection,taxonomy,term FROM cms_taxonomy_coverage WHERE tenant_id=? AND epoch=(SELECT published_epoch FROM cms_sync_state WHERE tenant_id=?)) OR EXISTS(SELECT collection,taxonomy,term FROM cms_taxonomy_coverage WHERE tenant_id=? AND epoch=(SELECT published_epoch FROM cms_sync_state WHERE tenant_id=?) EXCEPT SELECT collection,taxonomy,term FROM cms_taxonomy_coverage WHERE tenant_id=? AND epoch=?)`).bind(tenant,epoch,tenant,tenant,tenant,tenant,tenant,epoch).first();
   const taxonomyChanged=await db.prepare(`SELECT 1 WHERE EXISTS(SELECT collection,taxonomy,term,entry_id FROM cms_taxonomy_membership WHERE tenant_id=? AND epoch=? EXCEPT SELECT collection,taxonomy,term,entry_id FROM cms_taxonomy_membership WHERE tenant_id=? AND epoch=(SELECT published_epoch FROM cms_sync_state WHERE tenant_id=?)) OR EXISTS(SELECT collection,taxonomy,term,entry_id FROM cms_taxonomy_membership WHERE tenant_id=? AND epoch=(SELECT published_epoch FROM cms_sync_state WHERE tenant_id=?) EXCEPT SELECT collection,taxonomy,term,entry_id FROM cms_taxonomy_membership WHERE tenant_id=? AND epoch=?)`).bind(tenant,epoch,tenant,tenant,tenant,tenant,tenant,epoch).first();
   const batch=[stmt(`UPDATE knowledge_documents SET active=CASE WHEN EXISTS(SELECT 1 FROM cms_sync_entries e WHERE e.tenant_id=? AND e.document_id=knowledge_documents.id AND e.epoch=?) THEN 1 ELSE 0 END WHERE tenant_id=? AND id IN (SELECT document_id FROM cms_source_metadata WHERE tenant_id=?) AND ${owns}`,tenant,epoch,tenant,tenant)];
   if(changed||taxonomyChanged||coverageChanged||Number(row.dirty)){batch.push(stmt(`UPDATE bot_configs SET knowledge_revision=? WHERE tenant_id=? AND ${owns}`,crypto.randomUUID(),tenant),stmt(`DELETE FROM approved_cache WHERE tenant_id=? AND ${owns}`,tenant));}
   batch.push(stmt(`DELETE FROM cms_taxonomy_coverage WHERE tenant_id=? AND epoch!=? AND ${owns}`,tenant,epoch),stmt(`DELETE FROM cms_taxonomy_membership WHERE tenant_id=? AND epoch!=? AND ${owns}`,tenant,epoch),stmt(`DELETE FROM cms_sync_entries WHERE tenant_id=? AND epoch!=? AND ${owns}`,tenant,epoch),stmt(`DELETE FROM cms_mirror_proofs WHERE tenant_id=? AND epoch!=? AND ${owns}`,tenant,epoch),stmt(`UPDATE cms_sync_state SET published_epoch=?,last_complete_at=CURRENT_TIMESTAMP,dirty=0,collection_index=0,cursor='',epoch='' WHERE tenant_id=? AND ${owns}`,epoch,tenant));
   const result=await db.batch(batch);if(Number(result.at(-1)?.meta?.changes)!==1)throw Error('Sync publish lease lost');return {status:'complete',changed:Boolean(changed||taxonomyChanged||coverageChanged||Number(row.dirty))};
  }
  const r=await stmt(`UPDATE cms_sync_state SET collection_index=?,cursor=? WHERE tenant_id=? AND ${owns}`,ci,cursor,tenant).run();if(Number(r.meta?.changes)!==1)throw Error('Sync lease lost');
 }return {status:'progress',collection:collections[ci],cursor};}finally{await db.prepare('UPDATE cms_sync_state SET lease_token=NULL,lease_until=NULL WHERE tenant_id=? AND lease_token=?').bind(tenant,token).run();}
}
export async function mirrorReady(db:Db,tenant:string){return Boolean(await db.prepare("SELECT 1 FROM cms_sync_state WHERE tenant_id=? AND published_epoch IS NOT NULL AND dirty=0 AND last_complete_at>datetime('now','-30 minutes')").bind(tenant).first());}
export async function mirrorSourceCurrent(db:Db,tenant:string,url:string,b:FAQSourceBinding){if(!await mirrorReady(db,tenant))return false;return Boolean(await db.prepare('SELECT 1 FROM cms_source_metadata m JOIN knowledge_documents d ON d.id=m.document_id WHERE m.tenant_id=? AND d.active=1 AND m.path=? AND m.collection=? AND m.entry_id=? AND m.revision_id=? AND m.content_hash=?').bind(tenant,url,b.collection,b.entryId,b.revisionId,b.contentHash).first());}
