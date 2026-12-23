import {liveSources} from '../graph-source.ts';
import type {Env} from '../shared.ts';
export type FAQSourceBinding={collection:string;entryId:string;revisionId:string;contentHash:string};
/** Resolve only a currently indexed, published source. Do not infer identity from a slug. */
export async function resolveFaqSource(env:Env,url:string):Promise<FAQSourceBinding|null>{
 const rows=(await env.DB.prepare("SELECT DISTINCT collection,entry_id,content_hash FROM chatbot_chunks WHERE status='active' AND url=? LIMIT 3").bind(url).all()).results??[];
 if(rows.length!==1)return null;
 const row=rows[0];const live=(await liveSources(env,[{collection:row.collection,entry_id:row.entry_id}])).get(`doc:${row.collection}:${row.entry_id}`);
 if(!live||live.content_hash!==row.content_hash)return null;
 return {collection:row.collection,entryId:row.entry_id,revisionId:live.revision_id,contentHash:live.content_hash};
}
export async function faqSourceCurrent(env:Env,url:string,stored:FAQSourceBinding){try{const live=await resolveFaqSource(env,url);return !!live&&live.collection===stored.collection&&live.entryId===stored.entryId&&live.revisionId===stored.revisionId&&live.contentHash===stored.contentHash}catch{return false}}
