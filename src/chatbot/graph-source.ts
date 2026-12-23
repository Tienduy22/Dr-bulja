import {extractPublishedSnapshotText} from './extract.ts';
import {hash,type Env} from './shared.ts';
import {allowedCollection,documentId} from './graph-types.ts';
function parse(value:any):any{if(typeof value==='string'){try{return JSON.parse(value)}catch{return value}}return value}
export type LiveGraphSource={id:string;collection:string;entry_id:string;revision_id:string;content_hash:string;title:string;text:string};
// Targeted, same extraction/hash as V5; never scans CMS for retrieval.
export async function liveSources(env:Env,keys:{collection:string;entry_id:string}[]):Promise<Map<string,LiveGraphSource>>{
 const result=new Map<string,LiveGraphSource>();
 for(const collection of [...new Set(keys.map(k=>k.collection))]){
  if(!allowedCollection(collection))throw Error('Invalid graph collection');
  const ids=[...new Set(keys.filter(k=>k.collection===collection).map(k=>k.entry_id))];
  if(ids.length>60)throw Error('Graph source bound exceeded');
  const rows=(await env.DB.prepare(`SELECT e.*,r.data AS graph_revision_data FROM ec_${collection} e LEFT JOIN revisions r ON r.id=e.live_revision_id AND r.collection=? AND r.entry_id=e.id WHERE e.id IN (${ids.map(()=>'?').join(',')}) AND e.status='published' AND e.locale='en' AND e.deleted_at IS NULL`).bind(collection,...ids).all()).results??[];
  for(const row of rows){
   let snapshot:any=row;
   if(row.live_revision_id){if(row.graph_revision_data==null)continue;const parsed=parse(row.graph_revision_data);snapshot=parse(parsed?.data)||parsed;if(!snapshot||typeof snapshot!=='object')continue;}
   const title=String(snapshot.title||row.title||'').trim();
   const text=extractPublishedSnapshotText(snapshot,collection,String(row.slug));
   if(!title||!text)continue;
   const entry_id=String(row.id),id=documentId(collection,entry_id);
   result.set(id,{id,collection,entry_id,revision_id:String(row.live_revision_id??''),content_hash:await hash('vector_v5_multigranularity\n'+title+'\n'+text),title,text});
  }
 }
 return result;
}

export function containsSourceQuote(text:string,quote:string){return text.replace(/\s+/g,' ').includes(quote.replace(/\s+/g,' '));}
