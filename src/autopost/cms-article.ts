import { findLegacyByPath } from '../site/config/legacy-permalinks';
import { resolveMediaUrl } from '../components/media/media-url';

/** Resolve the Analytics URL against Dr Bulja's generated permalink map.
 * The map is generated from source/seed; D1 remains the source of truth for publication and content.
 * Never accept arbitrary collection names or URLs from Analytics.
 */
export function resolvePublishedPost(path: string): {slug:string;path:string}|null {
  let url:URL;
  try{ url=new URL(path,'https://invalid.example'); }catch{return null;}
  const clean=url.pathname.replace(/\/{2,}/g,'/').replace(/\/+$/,'')||'/';
  const entry=findLegacyByPath(clean);
  if(!entry || entry.collection!=='posts')return null;
  return {slug:entry.slug,path:entry.legacyPath};
}

type D1 = { prepare(sql:string): {bind(...values:unknown[]): {first<T=unknown>():Promise<T|null>}} };
type Row=Record<string,unknown>;

function objectValue(input:unknown):unknown {
  if(typeof input==='string'){
    try{return JSON.parse(input);}catch{return input;}
  }
  return input;
}
const stripHtml=(html:string)=>html.replace(/<(script|style|svg|iframe)[^>]*>[\s\S]*?<\/\1>/gi,' ')
  .replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;/gi,' ')
  .replace(/&amp;/gi,'&').replace(/&lt;/gi,'<').replace(/&gt;/gi,'>')
  .replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(Number(n))).replace(/\s+/g,' ').trim();

/** Scientific Portable Text: retains text, equations, table cells and captions in reading order.
 * Media IDs/URLs are deliberately ignored; no invented text is added.
 */
export function plainPublishedText(input:unknown):string {
 const root=objectValue(input);
 const out:string[]=[];
 let nodes=0;
 function visit(value:unknown,depth:number){
  if(value==null||depth>22||nodes++>40000)return;
  if(typeof value==='string'){const text=stripHtml(value);if(text)out.push(text);return;}
  if(Array.isArray(value)){for(const x of value)visit(x,depth+1);return;}
  if(typeof value!=='object')return;
  const v=value as Record<string,unknown>;
  // Skip decorative media; keep caption and alt text only when meaningful.
  const t=String(v._type||v.type||'');
  if(['image','drbulja_figure','figure'].includes(t)){
    for(const k of ['caption','alt'])if(v[k])visit(v[k],depth+1);
    return;
  }
  if(t==='span' || t==='text'){
    if(typeof v.text==='string')visit(v.text,depth+1);
    return;
  }
  // Avoid stringifying IDs, markup keys, objects, or HTML metadata.
  for(const k of ['text','latex','equation','formula','caption','content','children','spans','rows','cells','tableRows','body','blocks','value']){
   if(Object.prototype.hasOwnProperty.call(v,k))visit(v[k],depth+1);
  }
 }
 visit(root,0);
 return out.join(' ').replace(/\s+/g,' ').trim().slice(0,15000);
}

/** Only a CMS-authored featured image is eligible; no fabricated placeholder.
 * Keep the same EmDash media URL resolver that public post pages use.
 */
export function publishedFeaturedImage(input:unknown,origin:string):string|undefined {
 const parsed=objectValue(input);
 let resolved=resolveMediaUrl(parsed,origin);
 // Seed-style payload may still occur in imported snapshots prior to media normalization.
 if(!resolved && parsed && typeof parsed==='object') {
  const wrapped=(parsed as Record<string,unknown>).$media;
  if(wrapped && typeof wrapped==='object') {
   const url=(wrapped as Record<string,unknown>).url;
   if(typeof url==='string') resolved=url;
  }
 }
 if(!resolved)return undefined;
 try {
  const url=new URL(resolved,origin);
  if(url.protocol!=='https:' || url.username || url.password)return undefined;
  return url.toString();
 }catch{return undefined;}
}

/** Reads only published posts, in the primary/default English locale.
 * The live revision is authoritative when present. Never fall back to a draft-bearing
 * collection row when the live revision pointer cannot be resolved.
 */
export async function readPublishedCmsArticle(
 env:{DB:D1}, analyticsPath:string, origin:string,
):Promise<{title:string;url:string;text:string;featuredImageUrl?:string}> {
 const mapped=resolvePublishedPost(analyticsPath);
 if(!mapped)throw Error(`CMS article unavailable: unsupported or unmapped post ${analyticsPath}`);
 const row=await env.DB.prepare(
  "SELECT id,slug,status,locale,title,excerpt,content,content_html,featured_image,live_revision_id FROM ec_posts WHERE slug=? AND locale='en' AND status='published' AND deleted_at IS NULL LIMIT 1"
 ).bind(mapped.slug).first<Row>();
 if(!row)throw Error(`CMS article unavailable: post not published ${mapped.slug}`);
 let values:Row=row;
 if(row.live_revision_id){
   const rev=await env.DB.prepare(
     "SELECT data FROM revisions WHERE id=? AND collection='posts' AND entry_id=? LIMIT 1"
   ).bind(row.live_revision_id,row.id).first<Row>();
   if(!rev)throw Error(`CMS published content missing: live revision not found for ${mapped.slug}`);
   const snapshot=objectValue(rev.data);
   if(!snapshot || typeof snapshot!=='object' || Array.isArray(snapshot))
     throw Error(`CMS published content missing: invalid live revision for ${mapped.slug}`);
   const obj=snapshot as Row;
   // Compatible with flat and data-wrapped EmDash revision snapshots.
   const nested=objectValue(obj.data);
   values=(nested && typeof nested==='object'&&!Array.isArray(nested) ? nested:obj) as Row;
 }
 const title=String(values.title||'').trim();
 const content=plainPublishedText(values.content);
 const html=typeof values.content_html==='string'?stripHtml(values.content_html):'';
 const excerpt=typeof values.excerpt==='string'?stripHtml(values.excerpt):'';
 // Scientific bodies can be stored as JSON Portable Text or legacy HTML backup.
 const text=(content.length>=160?content:[content,html,excerpt].filter(Boolean).join(' ')).slice(0,15000).trim();
 if(!title || text.length<160)throw Error(`CMS published content missing: insufficient title/body for ${mapped.slug}`);
 return {title:title.slice(0,250),url:new URL(mapped.path,origin).toString(),text,featuredImageUrl:publishedFeaturedImage(values.featured_image,origin)};
}
