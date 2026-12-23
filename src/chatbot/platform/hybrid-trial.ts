import type {Env} from '../shared.ts';
import type {Retrieval} from '../retrieve.ts';
import {resolveSources} from '../source-resolution.ts';
import {liveSources} from '../graph-source.ts';
/** Staging-only candidate fusion. Fail back to vector baseline on infrastructure errors.
 * Revalidate active CMS revisions before passing selected passages to generation. */
export async function hybridTrial(env:Env,question:string,vector:Retrieval):Promise<Retrieval>{
 try{
  const fused=await resolveSources(env,question,vector);
  if(fused.mode==='vector_fallback')return vector;
  if(fused.mode==='ambiguous')return {...vector,evidence:[],matchedChunks:0,retrievalMode:'none'};
  const checked=[];
  for(const e of fused.evidence.slice(0,10)){
   const row=await env.DB.prepare("SELECT collection,entry_id,content_hash FROM chatbot_chunks WHERE status='active' AND url=? AND title=? AND text=? LIMIT 1").bind(e.url,e.title,e.text).first();
   if(!row)continue;
   const live=(await liveSources(env,[{collection:row.collection,entry_id:row.entry_id}])).get(`doc:${row.collection}:${row.entry_id}`);
   if(live&&live.content_hash===row.content_hash&&live.title===e.title)checked.push({...e,n:String(checked.length+1)});
  }
  // Never present a partial selection if a source changed while resolving it.
  if(checked.length!==fused.evidence.length||!checked.length)return vector;
  return {...vector,evidence:checked,matchedChunks:checked.length,retrievalMode:'hybrid'};
 }catch{return vector;}
}
