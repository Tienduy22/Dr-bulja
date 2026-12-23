import type {Db} from '../shared.ts';
/** Audit-only temporal query: observed graph state is not a historical RF claim.
 * No public answer route may use this archive until real valid-time facts and citations are reviewed. */
export async function observedGraphAt(db:Db,asOf:string){
 const date=new Date(asOf);if(!Number.isFinite(+date)||+date>Date.now())throw Error('Invalid observation date');
 const table=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='chatbot_graph_proof_history'").first();if(!table)return {configured:false,rows:[]};
 const time=date.toISOString().slice(0,19).replace('T',' ');
 const rows=await db.prepare('SELECT proof_id,document_id,revision_id,source_url,source_title,quote,predicate,target_id,observed_from,observed_to,valid_from,valid_to FROM chatbot_graph_proof_history WHERE observed_from<=? AND (observed_to IS NULL OR observed_to>?) ORDER BY observed_from DESC,id DESC LIMIT 100').bind(time,time).all();
 return {configured:true,asOf:time,meaning:'Graph proof state observed by the system; not proof of real-world validity or current publication.',rows:rows.results??[]};
}
