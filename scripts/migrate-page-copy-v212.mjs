#!/usr/bin/env node
/**
 * One-time LOCAL ONLY. Populate missing approved V5 Page excerpts/longform
 * without touching nonempty editor values. Optionally attach the approved V5
 * portrait to About via the real EmDash Media CLI.
 *
 * This script is NOT invoked by dev/build and never serves runtime content.
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cli, unwrap, listResult, safeTarget, mediaMime, sha256 } from './archive-media-lib.mjs';

const ROOT = resolve(fileURLToPath(new URL('../', import.meta.url)));
const argv = process.argv.slice(2);
const getArg = key => { const i=argv.indexOf(key); return i < 0 ? null : argv[i + 1]; };
const apply = argv.includes('--apply');
const attachPortrait = argv.includes('--attach-portrait');
const url = safeTarget(getArg('--url') || 'http://localhost:4321');
if (apply && getArg('--confirm-target') !== url) throw Error('Write requires --confirm-target '+url);
if (attachPortrait && !apply) console.log('Portrait import is not executed in read-only mode.');
const work = resolve(getArg('--work-dir') || join(ROOT,'../drbulja-page-v212-work'));
await mkdir(work,{recursive:true});
const seed = JSON.parse(await readFile(join(ROOT,'seed/seed.json'),'utf8'));
const allowed = new Set(['about','contact','researches','patents','products','workshops','tutorials','solutions']);
const entries = (seed.content?.pages ?? []).filter(x=>allowed.has(x.slug));
if (entries.length !== 8) throw Error('Expected exactly 8 approved V5 Pages');

const rawList = await cli(['content','list','pages','--status','published','--limit','100'],url);
const liveList = listResult(rawList,'Pages').items.map(unwrap);
const liveMap = new Map(liveList.map(x=>[x.slug,x]));
const reviewed = [];
for(const wanted of entries){
 const ref=liveMap.get(wanted.slug);
 if(!ref?.id)throw Error('Missing published Page '+wanted.slug+'; no automatic creation');
 const item = unwrap(await cli(['content','get','pages',ref.id,'--raw'],url));
 if(item.slug !== wanted.slug || item.hasDraft || item.has_draft || !item._rev)throw Error('Unsafe Page revision/draft for '+wanted.slug);
 const patch = {};
 const conflicts = [];
 for(const key of ['excerpt','content_html']){
  const desired = wanted.data?.[key];
  if(typeof desired !== 'string' || !desired.trim()) continue;
  const existing = item.data?.[key];
  if(existing == null || existing === '')patch[key]=desired;
  else if(existing!==desired)conflicts.push(key); // Never overwrite editor copy.
 }
 reviewed.push({slug:wanted.slug,id:item.id,rev:item._rev,current:item,patch,conflicts});
}
const backup = join(work,'pages-before-v212-'+Date.now()+'.json');
await writeFile(backup,JSON.stringify({url,reviewed},null,2)+'\n',{flag:'wx'});
console.log('[v212] READ:',entries.length,'Pages. Proposed missing fields:',reviewed.reduce((n,x)=>n+Object.keys(x.patch).length,0));
console.log('[v212] Editor-owned differences (preserved):',reviewed.filter(x=>x.conflicts.length).map(x=>`${x.slug} (${x.conflicts.join(', ')})`).join('; ') || 'none');
console.log('[v212] Backup:',backup);
if(!apply){console.log('[v212] PROBE ONLY. To write, --apply --confirm-target '+url);process.exit(0);}
for(const row of reviewed){
 if(!Object.keys(row.patch).length) continue;
 const fresh=unwrap(await cli(['content','get','pages',row.id,'--raw'],url));
 if(fresh._rev!==row.rev || fresh.hasDraft || fresh.has_draft)throw Error('Concurrent edit/draft on '+row.slug);
 const p=join(work,`page-copy-${row.slug}-${Date.now()}.json`);
 await writeFile(p,JSON.stringify(row.patch,null,2)+'\n',{flag:'wx'});
 await cli(['content','update','pages',row.id,'--rev',row.rev,'--file',p],url,150000);
 const after=unwrap(await cli(['content','get','pages',row.id,'--raw'],url));
 for(const [k,v] of Object.entries(row.patch))if(after.data?.[k]!==v)throw Error('Read-back mismatch '+row.slug+'.'+k);
 console.log('[v212] Filled Page',row.slug,Object.keys(row.patch).join(','));
}
if(attachPortrait){
 const aboutRef=liveMap.get('about');
 const about=unwrap(await cli(['content','get','pages',aboutRef.id,'--raw'],url));
 if(about.data?.featured_image?.id){console.log('[v212] About already has CMS featured_image, preserved.');}
 else{
  if(!about._rev || about.hasDraft || about.has_draft)throw Error('Page About has a draft/revision conflict');
  const portraitPath=join(ROOT,'seed/assets/dr-bulja-portrait.png');
  const bytes=await readFile(portraitPath);
  if(mediaMime(bytes)?.[0]!=='image/png')throw Error('Invalid bundled approved portrait');
  const fileHash=sha256(bytes);
  let media=null;
  // A prior import receipt is reused only if the Media record still exists.
  const receipt=join(work,'about-portrait-receipt.json');
  try{
   const r=JSON.parse(await readFile(receipt,'utf8'));
   if(r.url===url&&r.sha256===fileHash&&r.id){
    const found=unwrap(await cli(['media','get',r.id],url));
    if(found.id===r.id)media=found;
   }
  }catch{}
  if(!media){
   const uploaded=unwrap(await cli(['media','upload',portraitPath,'--alt','Portrait of Dr. Senad Bulja'],url,180000));
   const id=uploaded?.id??uploaded?.media?.id??uploaded?.item?.id;
   if(typeof id!=='string'||!id)throw Error('Media upload returned no ID');
   media=unwrap(await cli(['media','get',id],url));
   if(media.id!==id)throw Error('Uploaded Media could not be verified');
   await writeFile(receipt,JSON.stringify({url,sha256:fileHash,id},null,2)+'\n');
  }
  const latest=unwrap(await cli(['content','get','pages',about.id,'--raw'],url));
  if(latest.data?.featured_image?.id){console.log('[v212] About featured_image was filled concurrently; preserving.');}
  else {
   if(!latest._rev || latest.hasDraft || latest.has_draft)throw Error('Concurrent Page About edit');
   const imageRef={id:media.id, ...(typeof media.src==='string'?{src:media.src}:{}),...(media.meta?{meta:media.meta}:{})};
   const patchFile=join(work,'about-portrait-patch-'+Date.now()+'.json');
   await writeFile(patchFile,JSON.stringify({featured_image:imageRef},null,2)+'\n',{flag:'wx'});
   await cli(['content','update','pages',about.id,'--rev',latest._rev,'--file',patchFile],url,150000);
   const after=unwrap(await cli(['content','get','pages',about.id,'--raw'],url));
   if(after.data?.featured_image?.id!==media.id)throw Error('Portrait Page Media link failed read-back verification');
   console.log('[v212] About portrait linked to EmDash Media',media.id);
  }
 }
}
console.log('[v212] PASS: missing approved Page fields filled; existing editor changes preserved.');
