#!/usr/bin/env node
/**
 * Opt-in, backed-up migration for an EXISTING local EmDash D1 with legacy
 * site_heroes and wordpress_media_archive collections. Never deletes either.
 * New projects only need `pnpm dev` + EmDash Setup, not this migration.
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { cli, listResult, unwrap, safeTarget, validateManifest, atomicWrite, getDriveImage, mediaMime, safeName } from './archive-media-lib.mjs';
const ROOT=resolve(fileURLToPath(new URL('../',import.meta.url)));
const params=process.argv.slice(2);
const value=k=>{let i=params.indexOf(k);return i===-1?null:params[i+1];};
const apply=params.includes('--apply');
const url=safeTarget(value('--url')||'http://localhost:4321');
if(apply && value('--confirm-target')!==url) throw Error('Confirm exact local target with --confirm-target before changing CMS');
const manifest=JSON.parse(await readFile(join(ROOT,'seed/media-archive.json'),'utf8'));
const items=validateManifest(manifest);
const work=resolve(value('--work-dir')||join(tmpdir(),`drbulja-media-${createHash('sha256').update(ROOT).digest('hex').slice(0,12)}`));
await mkdir(work,{recursive:true});
function msg(...v){console.log('[live-migrate]',...v);}
async function allRows(collection){let rows=[],cursor=null;const seen=new Set();for(let n=0;n<30;n++){
 const args=['content','list',collection,'--status','published','--limit','100'];if(cursor)args.push('--cursor',cursor);
 const result=listResult(await cli(args,url),'content list '+collection);
 rows.push(...result.items.map(x=>unwrap(x)));
 if(!result.cursor)return rows;
 if(seen.has(result.cursor))throw Error('Repeated pagination cursor for '+collection);
 seen.add(result.cursor);cursor=result.cursor;
 }throw Error('Listing '+collection+' exceeded 30 pages');}
async function get(collection,id){const o=unwrap(await cli(['content','get',collection,id,'--raw'],url));if(o?.id!==id)throw Error(`Content get returned wrong ID for ${collection}/${id}`);return o;}
const cols=listResult(await cli(['schema','list'],url),'schema list').items.map(x=>typeof x==='string'?x:x.slug??x.name??x.collection?.slug);
if(!cols.includes('pages')||!cols.includes('site_heroes')||!cols.includes('wordpress_media_archive'))throw Error('Expected both legacy collections and Pages in the live database');
const [heroList,pageList,archiveList]=await Promise.all(['site_heroes','pages','wordpress_media_archive'].map(allRows));
const slugs=['home','patents','products','researches','services','tutorials'];
if(heroList.length!==6||archiveList.length!==183)throw Error(`Refusing partial legacy data: hero=${heroList.length}/6, archive=${archiveList.length}/183`);
const heroes=Object.fromEntries(heroList.map(x=>[x.slug,x]));
const pages=Object.fromEntries(pageList.map(x=>[x.slug,x]));
if(slugs.some(s=>!pages[s]||!heroes[s]))throw Error('Missing six matching Pages/Hero entries');
const [liveHeroes,livePages,liveArchive]=await Promise.all([
 Promise.all(heroList.map(x=>get('site_heroes',x.id))),
 Promise.all(slugs.map(x=>get('pages',pages[x].id))),
 Promise.all(archiveList.map(x=>get('wordpress_media_archive',x.id))),
]);
// WordPress can reuse attachment IDs across physical variants (e.g. ID 287).
// The source path is unique and stable; never key by attachment ID alone.
const map=new Map(items.map(x=>[x.source_wp_path,x]));
const found=new Set();
for(const row of liveArchive){
 const sourcePath=row.data?.source_wp_path;
 const m=map.get(sourcePath);
 if(!m||found.has(sourcePath))throw Error('Archive manifest mismatch, missing/duplicate source path: '+sourcePath);
 found.add(sourcePath);
}
const imageRefs=liveHeroes.map(x=>x.data?.background_image);
if(imageRefs.some(x=>typeof x?.id!=='string'))throw Error('Site Hero image missing EmDash Media ID; do not delete collection');
const backup={url,timestamp:new Date().toISOString(),heroes:liveHeroes,pages:livePages,archive:liveArchive};
const backupPath=join(work,`live-backup-before-collection-move-${Date.now()}.json`);
await writeFile(backupPath,JSON.stringify(backup,null,2)+'\n',{flag:'wx'});
msg('Read-only preflight OK: 6 Heroes, 6 target Pages, 183 Archive entries. Backup:',backupPath);
if(!apply){msg('PROBE ONLY. To apply Page hero fields, rerun with --apply --confirm-target '+url);process.exit(0);}

const pageSchema=unwrap(await cli(['schema','get','pages'],url));
const fields=pageSchema.fields??pageSchema.collection?.fields??[];
if(!Array.isArray(fields))throw Error('Unknown Page schema field response; cannot ensure hero_background exists');
if(!fields.some(f=>f.slug==='hero_background')){
  await cli(['schema','add-field','pages','hero_background','--type','image','--label','Hero background (EmDash Media)'],url);
  msg('Added Pages.hero_background image field');
}
for(let i=0;i<slugs.length;i++){
 const slug=slugs[i],page=livePages[i];const hero=liveHeroes.find(h=>h.slug===slug);
 const image=hero.data.background_image;
 const current=await get('pages',page.id);
 if(current.data?.hero_background?.id===image.id){msg(`${slug}: already linked`);continue;}
 if(current.data?.hero_background?.id && current.data.hero_background.id!==image.id)throw Error(`${slug}: Page already has a different Hero; manual comparison required`);
 if(!current._rev||current.hasDraft||current.has_draft)throw Error(`${slug}: draft/rev conflict; do not overwrite editor data`);
 const tmp=join(work,`update-hero-${slug}.json`);await writeFile(tmp,JSON.stringify({hero_background:image},null,2));
 await cli(['content','update','pages',current.id,'--rev',current._rev,'--file',tmp],url,150000);
 const after=await get('pages',current.id);
 if(after.data?.hero_background?.id!==image.id)throw Error(`Read-back failed for Page ${slug}`);
 msg(`${slug}: linked to existing Media ${image.id}`);
}
// Preserve the already-uploaded 183 items as a resumable import receipt: when
// the obsolete content collection is later deleted, `pnpm dev` does not
// blindly re-import orphan pictures into Media.
const statePath=join(work,'archive-import-state.json');
let state={version:1,target:url,items:{}};
try{state=JSON.parse(await readFile(statePath,'utf8'));}catch{}
if(state.target!==url||state.version!==1)throw Error('Archive receipt belongs to a different local site');
let linked=0,missing=[];
for(const x of liveArchive){
 const m=map.get(x.data.source_wp_path);
 const id=x.data.archived_image?.id;
 let resolvedId=typeof id==='string'?id:null;
 try{
  if(resolvedId){
   const actual=unwrap(await cli(['media','get',resolvedId],url));
   if(actual?.id!==resolvedId) resolvedId=null;
  }
  if(!resolvedId){
    // Some existing seed uploads (notably 6 SVGs) may have been rejected.
    // Populate Media directly now, without relying on/rewriting old Content.
    let file;
    if(m.upload_png){const img=await readFile(resolve(ROOT,'seed',m.upload_png));if(mediaMime(img)?.[0]!=='image/png')throw Error('Bundled PNG MIME mismatch');file=join(work,`${m.drive_id}__${safeName(m.filename.replace(/\.svg$/i,'.png'))}`);await writeFile(file,img);}
    else {
      const bytes=await getDriveImage(m);
      file=join(work,`${m.drive_id}__${safeName(m.filename)}`);
      await writeFile(file,bytes);
    }
    const result=unwrap(await cli(['media','upload',file],url,180000));
    const media=result.media??result.item??result;
    resolvedId=media.id??media.mediaId??result.id;
    if(typeof resolvedId!=='string')throw Error('Upload returned no Media ID');
    const verify=unwrap(await cli(['media','get',resolvedId],url));
    if(verify?.id!==resolvedId)throw Error('Cannot verify fallback Media upload');
    msg(`Imported missing legacy Media: ${m.filename}`);
  }
  state.items[m.drive_id]={media_id:resolvedId,mode:'migrated-legacy-archive',sha256:m.source_sha256,updatedAt:new Date().toISOString()};linked++;
 }catch(e){missing.push(m.filename);msg(`Archive media failed: ${m.filename}: ${String(e.message).slice(0,150)}`);}
}
await atomicWrite(statePath,JSON.stringify(state,null,2)+'\n');
msg(`Archive Media verified/receipted: ${linked}/183; missing=${missing.length}. Receipts ${statePath}`);
if(missing.length){msg('Do not delete WordPress Media Archive until missing files are reviewed:',missing.join(', '));process.exitCode=2;}
else msg('Migration verified. Review Pages and Media in Admin. THEN, after backup, delete the 2 legacy collections manually via Admin. No collection was auto-deleted.');
