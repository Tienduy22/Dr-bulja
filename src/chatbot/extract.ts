/** Reads published live revisions; never reads draft bodies from fallback rows. */
import type {Db} from './shared.ts';
function parse(value:any):any{if(typeof value==='string'){try{return JSON.parse(value)}catch{return value}}return value}
export function extractText(input:any):string{
 const output:string[]=[];let seen=0;
 const visit=(v:any,depth=0):void=>{
  if(v==null||depth>24||seen++>80000)return;
  if(typeof v==='string'){const t=v.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,' ').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,' ').replace(/<[^>]*>/g,' ').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').trim();if(t)output.push(t);return}
  if(Array.isArray(v)){for(const x of v)visit(x,depth+1);return}
  if(typeof v!=='object')return;
  if(['image','figure','drbulja_figure'].includes(String(v._type||v.type||''))){visit(v.caption,depth+1);visit(v.alt,depth+1);return}
  const keys=['text','title','heading','subtitle','excerpt','summary','description','latex','formula','caption','body','content','content_html','children','spans','rows','cells','blocks','layout','sections','value','about_v5_html'];
  for(const key of keys)if(Object.prototype.hasOwnProperty.call(v,key))visit(v[key],depth+1);
 };
 visit(parse(input));return output.join('\n').replace(/\n{3,}/g,'\n\n').trim();
}
// Only approved homepage editorial fields; no CTA, slugs, paths, identifiers or raw JSON.
const homeFields: Record<string, readonly string[]> = {
 home_hero:['home_hero_title','home_hero_accent','home_hero_role','home_hero_intro','home_hero_stat_research_value','home_hero_stat_research_label','home_hero_stat_patents_value','home_hero_stat_patents_label','home_hero_stat_publications_value','home_hero_stat_publications_label'],
 home_profile:['home_profile_title','home_profile_accent','home_profile_summary','home_profile_keywords'],
 home_work:['home_work_title','home_work_summary'],
 home_services:['home_services_title','home_services_summary'],
 home_signal:['home_signal_title','home_signal_accent','home_signal_summary','home_signal_note'],
 home_articles:['home_articles_title','home_articles_summary'],
};
export function extractPublishedSnapshotText(snapshot:any,collection:string,slug:string):string {
 const isHome=collection==='pages'&&slug==='home';
 const existing=extractText({excerpt:snapshot.excerpt,body:snapshot.content,content_html:snapshot.content_html,layout:isHome?parse(snapshot.layout):snapshot.layout,about_v5_html:snapshot.about_v5_html,description:snapshot.description});
 // Preserve extraction for all non-home entries; recover approved homepage text.
 if(existing||!isHome)return existing;
 const layout=parse(snapshot.layout);if(!Array.isArray(layout))return '';
 const text:string[]=[];
 for(const block of layout){if(!block||typeof block!=='object'||typeof block._type!=='string'||!Object.prototype.hasOwnProperty.call(homeFields,block._type))continue;
  for(const field of homeFields[block._type])if(typeof block[field]==='string'){const value=extractText(block[field]);if(value)text.push(value);}
 }
 return text.join('\n').trim();
}
export async function loadPublished(db:Db,collection:string):Promise<any[]>{
 if(!['posts','pages','products','services'].includes(collection))throw Error('Collection not permitted');
 const rows=(await db.prepare(`SELECT * FROM ec_${collection} WHERE status='published' AND locale='en' AND deleted_at IS NULL`).all()).results || [];
 const results=[];
 for(const row of rows){
  let snapshot:any=row;
  if(row.live_revision_id){const rev=await db.prepare('SELECT data FROM revisions WHERE id=? AND collection=? AND entry_id=? LIMIT 1').bind(row.live_revision_id,collection,row.id).first();if(!rev)continue;const parsed=parse(rev.data);snapshot=parse(parsed?.data)||parsed;if(!snapshot||typeof snapshot!=='object')continue;}
  const title=String(snapshot.title||row.title||'').trim();const text=extractPublishedSnapshotText(snapshot,collection,String(row.slug));
  if(!title||!text)continue;
  results.push({collection,entry_id:String(row.id),slug:String(row.slug),title,text});
 }
 return results;
}
