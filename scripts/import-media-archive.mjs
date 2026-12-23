#!/usr/bin/env node
/**
 * One-time, resumable WordPress orphan-media import into EmDash Media.
 * Never creates CMS content or collections. Safe local target ONLY.
 * `pnpm dev` starts this in --wait mode after the user imports seed content.
 */
import { readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import { resolve, join, extname, basename } from 'node:path';
import { homedir, tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { cli, listResult, unwrap, safeTarget, validateManifest, sha256, mediaMime, getDriveImage, safeName, sleep, atomicWrite } from './archive-media-lib.mjs';
const ROOT=resolve(fileURLToPath(new URL('../',import.meta.url)));
const SEED_DIR=join(ROOT,'seed');
const manifest=JSON.parse(await readFile(join(SEED_DIR,'media-archive.json'),'utf8'));
const items=validateManifest(manifest);
const argv=process.argv.slice(2);
const has=k=>argv.includes(k);
const next=k=>{const ix=argv.indexOf(k);return ix<0?null:argv[ix+1];};
const target=safeTarget(next('--url')||process.env.EMDASH_ARCHIVE_MEDIA_URL||'http://localhost:4321');
const dryRun=has('--inventory')||has('--dry-run');
const wait=has('--wait-for-setup');
const signature=createHash('sha256').update(ROOT).digest('hex').slice(0,12);
const work=resolve(next('--work-dir')||join(tmpdir(),`drbulja-media-${signature}`));
const imgDir=join(work,'images');
const statePath=join(work,'archive-import-state.json');
const reportPath=join(work,'archive-import-report.json');
const print=(...args)=>console.log('[archive-media]',...args);

if(dryRun){
  const kinds={};for(const e of items){const x=extname(e.filename).toLowerCase();kinds[x]=(kinds[x]||0)+1;}
  print(`INVENTORY: ${items.length} unique sources; formats ${JSON.stringify(kinds)}; 6 safe PNG SVG conversions.`);
  print('No CMS or network operations performed.');
  process.exit(0);
}
await mkdir(imgDir,{recursive:true});
let state;
try{state=JSON.parse(await readFile(statePath,'utf8'));}catch{state={version:1,target,items:{}};}
if(state.target!==target||state.version!==1) throw Error(`Import work state belongs to ${state.target}; use a new --work-dir for ${target}`);
const save=()=>atomicWrite(statePath,JSON.stringify(state,null,2)+'\n');
const record=(id,value)=>{state.items[id]={...state.items[id],...value,updatedAt:new Date().toISOString()};return save();};

async function preflight() {
  const schemaRaw=await cli(['schema','list'],target,60000);
  const {items:cols}=listResult(schemaRaw,'schema list');
  const names=cols.map(x=>typeof x==='string'?x:(x.slug??x.name??x.collection?.slug));
  if(!names.includes('pages'))throw Error('Site has not yet created Pages collection');
  if(names.includes('wordpress_media_archive'))return 'legacy';
  const rows=listResult(await cli(['content','list','pages','--status','published','--limit','100'],target,60000),'pages');
  const slugs=new Set(rows.items.map(x=>x.slug??x.item?.slug??x.data?.slug));
  if(!slugs.has('home')||!slugs.has('services')) throw Error('Sample seed content not imported yet');
  listResult(await cli(['media','list','--limit','1'],target,60000),'media list');
  return 'ready';
}
async function waitReady() {
  let lastWarning=0;
  do{
    try{return await preflight();}
    catch(e){if(!wait) throw e;const now=Date.now();if(now-lastWarning>60000){print('Waiting for EmDash Admin setup / Pages seed import:',String(e.message).slice(0,190));lastWarning=now;}await sleep(12000);}
  }while(wait);
}
const status=await waitReady();
if(status==='legacy'){
  print('SKIPPED: existing WordPress Media Archive collection detected. This is an older database; its 183 images may already be in Media. Back up and migrate existing Pages/Media before deleting that collection; automatic import is disabled to avoid duplicates.');
  process.exit(0);
}

// Gather hashes of previously imported media. Reuse only a proven byte-for-byte match,
// never guess from the filename (WordPress has many identical basenames).
const existing=new Map();
let cursor=null;const cursors=new Set();
for(let page=0;page<50;page++){
  const args=['media','list','--limit','100'];if(cursor)args.push('--cursor',cursor);
  const list=listResult(await cli(args,target,80000),'media list');
  for(const raw of list.items){const m=unwrap(raw);const hash=m.sha256||m.contentHash||m.content_hash||m.checksum;
    if(typeof hash==='string'&&/^[0-9a-f]{64}$/i.test(hash)&&m.id)existing.set(hash.toLowerCase(),m.id);
  }
  if(!list.cursor)break;
  if(cursors.has(list.cursor))throw Error('Media pagination cursor repeated');
  cursors.add(list.cursor);cursor=list.cursor;
  if(page===49)throw Error('Too many Media pages; refusing partial deduplication');
}
let uploaded=0,reused=0,failed=0,verified=0;
const errors=[];
for(let index=0;index<items.length;index++){
  const item=items[index]; const key=item.drive_id;
  try{
    // Existing receipt is useful only if the Media item still exists in this D1 database.
    const prior=state.items[key];
    if(prior?.media_id){
      try{const media=unwrap(await cli(['media','get',prior.media_id],target,50000));if(media?.id===prior.media_id){verified++;print(`[${index+1}/183] existing ${item.filename}`);continue;}}
      catch{}
    }
    if(!item.upload_png && item.source_sha256 && existing.has(item.source_sha256.toLowerCase())){
      const id=existing.get(item.source_sha256.toLowerCase());
      const media=unwrap(await cli(['media','get',id],target,50000));
      if(media?.id===id){await record(key,{media_id:id,mode:'existing-hash',sha256:item.source_sha256});reused++;verified++;print(`[${index+1}/183] hash-reused ${item.filename}`);continue;}
    }
    let path;
    if(item.upload_png){
      // EmDash disallows SVG by default. Preserve the original Drive URL in
      // the manifest and use a faithful pre-rasterized, bundled PNG for Media.
      const packaged=resolve(SEED_DIR,item.upload_png);
      if(!packaged.startsWith(SEED_DIR+'/')&&!packaged.startsWith(SEED_DIR+'\\'))throw Error('Invalid asset path');
      const content=await readFile(packaged);
      if(mediaMime(content)?.[0]!=='image/png')throw Error('Bundled SVG-to-PNG conversion is invalid');
      path=join(imgDir,`${key}__${safeName(item.filename.replace(/\.svg$/i,'.png'))}`);
      await writeFile(path,content);
    }else{
      const cached=join(imgDir,`${key}__${safeName(item.filename)}`);
      const loadCache=async()=>{
        try{const bytes=await readFile(cached);
          if(!mediaMime(bytes)||sha256(bytes)!==item.source_sha256) return false;
          return true;
        }catch{return false;}
      };
      if(!(await loadCache())){
        const bytes=await getDriveImage(item);
        await writeFile(cached,bytes);
      }
      path=cached;
    }
    const uploadedObj=unwrap(await cli(['media','upload',path],target,180000));
    const media=uploadedObj.media??uploadedObj.item??uploadedObj;
    const id=media.id??media.mediaId??uploadedObj.id;
    if(typeof id!=='string'||!id.trim())throw Error('Media CLI upload returned no ID');
    const check=unwrap(await cli(['media','get',id],target,60000));
    if(check?.id!==id)throw Error('Media upload succeeded but get could not verify its ID');
    await record(key,{media_id:id,mode:item.upload_png?'svg-rasterized':'uploaded',sha256:item.source_sha256});
    uploaded++;verified++;
    print(`[${index+1}/183] ${item.upload_png?'PNG from SVG':'uploaded'}: ${item.filename}`);
  }catch(e){failed++;errors.push({id:key,filename:item.filename,error:String(e.message||e)});print(`[${index+1}/183] FAILED ${item.filename}: ${String(e.message||e).slice(0,260)}`);}
}
const result={status:failed===0&&verified===183?'PASS':'PARTIAL',target,manifestCount:items.length,verified,uploaded,reused,failed,errors,workDir:work};
await atomicWrite(reportPath,JSON.stringify(result,null,2)+'\n');
print(`FINAL: status=${result.status}; verified=${verified}/183; uploaded=${uploaded}; hash-reused=${reused}; failed=${failed}; report=${reportPath}`);
if(failed)process.exitCode=1;
