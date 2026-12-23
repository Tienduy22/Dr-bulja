import type {Env} from './shared.ts';
import type {Evidence} from './retrieve.ts';

// Only the narrow, complete title-question templates opt into exact-title lookup.
// Unrelated questions containing a title are not enough to bypass the vector threshold.
export function titleFromQuestion(question:string):string|null {
 const q=question.trim();
 const m=q.match(/^what information does dr\s+bulja provide about\s+(.+?)\s*\?\s*$/i);
 if(!m)return null;
 const title=m[1].trim().replace(/\s+/g,' ');
 return title.length>=8&&title.length<=240?title:null;
}
export function normalizeTitle(title:string):string {
 return title.normalize('NFKC').toLowerCase().replace(/[\u2010-\u2015]/g,'-').replace(/\s+/g,' ').trim();
}
export type ExactTitleResult={evidence:Evidence[];matchedTitle:string|null;ambiguous:boolean};
export async function exactTitleEvidence(env:Env, question:string):Promise<ExactTitleResult> {
 const title=titleFromQuestion(question);
 if(!title)return {evidence:[],matchedTitle:null,ambiguous:false};
 // Query only the persisted ACTIVE index, never the public catalog.
 // Use case-insensitive SQL matching; normalized titles are compared again in JS.
 const rows=(await env.DB.prepare("SELECT id,collection,entry_id,title,url,text FROM chatbot_chunks WHERE status='active' AND lower(title)=lower(?) ORDER BY id LIMIT 40").bind(title).all()).results||[];
 const normalized=normalizeTitle(title);
 const matching=rows.filter((r:any)=>normalizeTitle(String(r.title))===normalized);
 const groups=new Map<string,any[]>();
 for(const row of matching){
  if(!['posts','pages','products','services'].includes(String(row.collection)))continue;
  const key=`${row.collection}:${row.entry_id}`;
  groups.set(key,[...(groups.get(key)||[]),row]);
 }
 // Never combine identical title strings from two different entries.
 if(groups.size>1)return {evidence:[],matchedTitle:title,ambiguous:true};
 if(groups.size===0)return {evidence:[],matchedTitle:title,ambiguous:false};
 const rowsForEntry=[...groups.values()][0];
 const first=rowsForEntry[0];
 const published=await env.DB.prepare(`SELECT id FROM ec_${first.collection} WHERE id=? AND status='published' AND locale='en' AND deleted_at IS NULL`).bind(first.entry_id).first();
 if(!published)return {evidence:[],matchedTitle:title,ambiguous:false};
 // Evidence always comes from the single named article/product/service.
 return {matchedTitle:title,ambiguous:false,evidence:rowsForEntry.sort((a:any,b:any)=>passageRelevance(question,String(b.text),String(b.heading??''))-passageRelevance(question,String(a.text),String(a.heading??''))).slice(0,4).map((r:any,i:number)=>({n:String(i+1),title:String(r.title),url:String(r.url),text:String(r.text),score:1,kind:'chunk' as const}))};
}

/** Recovery for a semantic miss, not a replacement for strong vector results.
 * Titles and chunks must exist in the active index AND the live CMS row must
 * be published, English, and not deleted. Never query seed or public catalog.
 */
import {allRows} from './shared.ts';
import {titleAffinity,frequencyConflict,terms,passageRelevance} from './hybrid.ts';
const genericRecovery=new Set('what how which why does did can could would should whose this that there from when where about described describe configuration information technical features currently operation performance evidence evaluate evaluation achieved research discussed centered around near using over under basic novel service design the an a and it for into with what was done rf microwave antenna filter power'.split(' '));
function ratios(s:string){
 return [...s.toLowerCase().matchAll(/\b(\d+)\s*(?::|to|[-–])\s*(\d+)\b/g)].map(m=>`${Number(m[1])}:${Number(m[2])}`);
}
function ratioConflict(question:string,title:string){
 const asked=ratios(question),listed=ratios(title);
 return asked.length>0&&!asked.every(r=>listed.includes(r));
}
export type VerifiedTitleRecovery={evidence:Evidence[];reason:'unique_title'|'ambiguous_title'|'no_verified_title';candidateTitles:string[]};
export async function verifiedTitleRecovery(env:Env,question:string):Promise<VerifiedTitleRecovery>{
 const none=(reason:VerifiedTitleRecovery['reason'],candidateTitles:string[]=[])=>({evidence:[],reason,candidateTitles});
 const anchors=terms(question).filter(t=>t.length>=4&&!genericRecovery.has(t)).slice(0,16);
 if(!anchors.length)return none('no_verified_title');
 const where=anchors.map(()=>"lower(title) LIKE ? ESCAPE '\\'").join(' OR ');
 const likes=anchors.map(a=>`%${a.replace(/[\\%_]/g,'\\$&')}%`);
 const rows=await allRows(env.DB,
  `SELECT collection,entry_id,title,MIN(url) AS url FROM chatbot_chunks WHERE status='active' AND (${where}) GROUP BY collection,entry_id,title LIMIT 1500`,likes);
 const ranked=rows.filter((row:any)=>['posts','pages','products','services'].includes(String(row.collection))&&
   !frequencyConflict(question,String(row.title))&&!ratioConflict(question,String(row.title)))
  .map((row:any)=>({...row,affinity:titleAffinity(question,String(row.title))}))
  .filter((row:any)=>row.affinity>=.60)
  .sort((a:any,b:any)=>b.affinity-a.affinity||String(a.entry_id).localeCompare(String(b.entry_id)));
 if(!ranked.length)return none('no_verified_title');
 // Verification is required for EVERY rival before deciding that a title is unique.
 const verified:typeof ranked=[];
 for(const row of ranked.slice(0,12)){
  const published=await env.DB.prepare(`SELECT id FROM ec_${row.collection} WHERE id=? AND status='published' AND locale='en' AND deleted_at IS NULL`).bind(row.entry_id).first();
  if(published)verified.push(row);
 }
 if(!verified.length)return none('no_verified_title');
 const best=verified[0];
 const runnerUp=verified.find((x:any)=>x.collection!==best.collection||x.entry_id!==best.entry_id);
 const margin=runnerUp?best.affinity-runnerUp.affinity:1;
 // A merely generic topic label must never bypass the vector threshold.
 if(best.affinity<.62||(runnerUp&&margin<.12)||
  (best.affinity<.75&&!/\b\d+(?:\.\d+)?\s*(?:ghz|mhz)\b/i.test(question)))
  return none('ambiguous_title',verified.slice(0,5).map((x:any)=>String(x.title)));
 const chunks=await allRows(env.DB,"SELECT id,collection,entry_id,title,url,text FROM chatbot_chunks WHERE status='active' AND collection=? AND entry_id=? ORDER BY id LIMIT 100",[best.collection,best.entry_id]);
 const q=new Set(terms(question).filter(t=>!genericRecovery.has(t)));
 const ordered=chunks.filter((c:any)=>c.collection===best.collection&&c.entry_id===best.entry_id).map((row:any)=>{
  const rt=terms(String(row.text));const overlap=rt.filter(t=>q.has(t)).length;
  const numeric=ratios(question).length&&ratios(String(row.text)).some(r=>ratios(question).includes(r))?2:0;
  return {...row,localScore:overlap+numeric+passageRelevance(question,String(row.text),String(row.heading??''))};
 }).sort((a:any,b:any)=>b.localScore-a.localScore||String(a.id).localeCompare(String(b.id)));
 if(!ordered.length)return none('no_verified_title');
 return {reason:'unique_title',candidateTitles:[String(best.title)],evidence:ordered.slice(0,4).map((row:any,i:number)=>({n:String(i+1),title:String(row.title),url:String(row.url),text:String(row.text),score:Math.min(1,best.affinity),kind:'chunk' as const}))};
}
