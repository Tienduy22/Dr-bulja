/** Exact CMS answers. Never use Vectorize or catalogue snippets for totals.
 * Taxonomy queries use EmDash's published-collection API (same where filters as
 * the public website) intersected with the current D1 published English IDs.
 */
import {allRows,type Env} from './shared.ts';
import {legacyHref} from '../site/config/legacy-permalinks.ts';
import type {CmsSubject} from './question-router.ts';

type Row={id:string;slug:string;title:string};
type Listing={entries:any[];nextCursor?:string|null;error?:unknown};
export type TaxonomyList=(collection:string,params:Record<string,unknown>)=>Promise<Listing>;
export type CmsQueryResult={answer:string;sources:{n:string;title:string;url:string}[];status:'answered';topScore:number;cmsQuery:{collection:string;taxonomy:string|null;term:string|null;total:number;returned:number;complete:boolean;backend:'d1'|'emdash_taxonomy'}};

const allowed=new Set(['posts','products','services']);
const humanTitle=(s:string)=>s.replace(/[-_]+/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
function publicPath(collection:string,slug:string){
 return legacyHref(collection,slug)??(collection==='posts'?`/${encodeURIComponent(slug)}/`:`/${collection}/${encodeURIComponent(slug)}/`);
}
function validUrl(url:string){return url.startsWith('/')&&!url.startsWith('//')&&!/[\r\n]/.test(url)}
const safeLabel=(s:string)=>s.replace(/[\[\]()\r\n]/g,' ').replace(/\s+/g,' ').trim().slice(0,130);

async function defaultTaxonomyList(collection:string,params:Record<string,unknown>):Promise<Listing>{
 const {getEmDashCollection}=await import('emdash');
 return getEmDashCollection(collection as Parameters<typeof getEmDashCollection>[0],params as Parameters<typeof getEmDashCollection>[1]) as Promise<Listing>;
}
/** Errors are explicit: a failed taxonomy read must never silently count ALL posts. */
export async function loadCmsPublished(env:Env,subject:CmsSubject,queryTaxonomy:TaxonomyList=defaultTaxonomyList):Promise<Row[]>{
 if(!allowed.has(subject.collection))throw new Error('CMS collection not allowed');
 const rows=await allRows(env.DB,`SELECT id,slug,title,live_revision_id FROM ec_${subject.collection} WHERE status='published' AND locale='en' AND deleted_at IS NULL ORDER BY slug`);
 const live=new Map<string,Row>();
 for(const row of rows){
  let title=String(row.title??'');
  // EmDash can have an unpublished draft edit alongside a published live revision.
  // Read the published snapshot for display titles and ignore broken revision links.
  if(row.live_revision_id){
   const revision=await env.DB.prepare('SELECT data FROM revisions WHERE id=? AND collection=? AND entry_id=? LIMIT 1').bind(row.live_revision_id,subject.collection,row.id).first();
   if(!revision)continue;
   try{const parsed=typeof revision.data==='string'?JSON.parse(revision.data):revision.data;
    const snapshot=parsed?.data??parsed;if(snapshot?.title)title=String(snapshot.title);
   }catch{continue;}
  }
  live.set(String(row.id),{id:String(row.id),slug:String(row.slug),title});
 }
 if(!subject.taxonomy)return [...live.values()];
 if(!subject.term)throw new Error('Taxonomy term required');
 const matched=new Map<string,Row>();const seenCursors=new Set<string>();let cursor:string|undefined;
 for(let page=0;page<50;page++){
  const params:Record<string,unknown>={locale:'en',where:{[subject.taxonomy]:subject.term},limit:100};
  if(cursor)params.cursor=cursor;
  const result=await queryTaxonomy(subject.collection,params);
  if(result.error)throw new Error('CMS taxonomy lookup failed');
  if(!Array.isArray(result.entries))throw new Error('Invalid CMS taxonomy response');
  for(const entry of result.entries){
   const id=String(entry?.data?.id??'');const published=live.get(id);
   if(!published)continue; // ignore unpublished, deleted and non-English entries
   matched.set(id,{...published,title:String(entry?.data?.title||published.title)});
  }
  if(!result.nextCursor)return [...matched.values()];
  const next=String(result.nextCursor);
  if(seenCursors.has(next))throw new Error('CMS taxonomy cursor loop');
  seenCursors.add(next);cursor=next;
 }
 throw new Error('CMS taxonomy pagination exceeded safe limit; cannot claim exact total');
}
export async function answerCmsQuestion(env:Env,subject:CmsSubject,mode:'cms_count'|'cms_list',queryTaxonomy?:TaxonomyList):Promise<CmsQueryResult>{
 const entries=await loadCmsPublished(env,subject,queryTaxonomy);
 const archiveTitle=`Published ${subject.label}`;
 const archive={n:'1',title:archiveTitle,url:subject.archive};
 const total=entries.length;
 const limited=mode==='cms_list'?entries.slice(0,60):[];
 const text=mode==='cms_count'
  ?`There ${total===1?'is':'are'} **${total} published ${subject.label}** on Dr. Bulja’s website (English-language CMS entries).`
  :total===0?`There are no published ${subject.label} listed in the English-language CMS.`
  :[`Dr. Bulja’s website currently has **${total} published ${subject.label}**.`,...limited.map(row=>{
     const url=publicPath(subject.collection,row.slug);
     return `- [${safeLabel(row.title)||humanTitle(row.slug)}](${validUrl(url)?url:subject.archive})`;
    }),...(total>limited.length?[`Showing the first ${limited.length} of ${total}. See the [full archive](${subject.archive}) for the rest.`]:[])].join('\n');
 return {answer:text,sources:[archive],status:'answered',topScore:1,cmsQuery:{collection:subject.collection,taxonomy:subject.taxonomy??null,term:subject.term??null,total,returned:mode==='cms_count'?total:limited.length,complete:mode==='cms_count'||total<=limited.length,backend:subject.taxonomy?'emdash_taxonomy':'d1'}};
}
