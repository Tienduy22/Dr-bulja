#!/usr/bin/env node
/**
 * Opt-in local-only migration: add approved V5 Home editorial fields to an
 * EXISTING EmDash Page Home without touching other entries, Media, or D1 resets.
 * Default operation is read-only probe; --apply requires explicit target.
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cli, unwrap, listResult, safeTarget } from './archive-media-lib.mjs';

const ROOT = resolve(fileURLToPath(new URL('../', import.meta.url)));
const args = process.argv.slice(2);
const arg = key => { const i=args.indexOf(key); return i<0 ? null : args[i+1]; };
const apply=args.includes('--apply');
const origin=safeTarget(arg('--url')||'http://localhost:4321');
if (apply && arg('--confirm-target')!==origin) throw Error('Refusing CMS write: provide --confirm-target '+origin);
const workdir=resolve(arg('--work-dir')||join(ROOT,'../drbulja-home-v5-work'));
await mkdir(workdir,{recursive:true});
const seed=JSON.parse(await readFile(join(ROOT,'seed/seed.json'),'utf8'));
const page=seed.content?.pages?.find(p=>p.slug==='home' && p.status==='published');
const collection=seed.collections?.find(c=>c.slug==='pages');
if (!page || !collection) throw Error('Seed Home or Pages content model is absent');
const values=Object.fromEntries(Object.entries(page.data).filter(([key])=>key.startsWith('home_')));
const definitions=collection.fields.filter(f=>Object.hasOwn(values,f.slug));
if (definitions.length!==Object.keys(values).length || definitions.length<15) throw Error('Home field declarations and seed values disagree');

const schema=unwrap(await cli(['schema','get','pages'],origin));
const liveFields=schema.fields??schema.collection?.fields;
if(!Array.isArray(liveFields))throw Error('Unknown Pages schema format');
const liveList=listResult(await cli(['content','list','pages','--status','published','--limit','100'],origin),'content list pages').items.map(unwrap);
const home=liveList.find(x=>x.slug==='home');
if(!home?.id)throw Error('Published Page Home not found; stop instead of creating a duplicate');
const current=unwrap(await cli(['content','get','pages',home.id,'--raw'],origin));
if(!current || current.slug!=='home' || current.id!==home.id)throw Error('Unexpected Page Home ID');
if(current.hasDraft||current.has_draft)throw Error('Page Home has a draft; refusing to overwrite active editorial work');
const conflicts=Object.entries(values).filter(([key,v]) => current.data?.[key]!=null && current.data[key]!=='' && current.data[key]!==v);
if(conflicts.length) throw Error('Some Home fields have editor changes; refusing overwrite: '+conflicts.map(([key])=>key).join(', '));
const missingFields=definitions.filter(f=>!liveFields.some(x=>x.slug===f.slug));
const missingValues=Object.fromEntries(Object.entries(values).filter(([k,v]) => current.data?.[k]==null || current.data[k]===''));
const backupPath=join(workdir,'home-v5-before-'+Date.now()+'.json');
await writeFile(backupPath,JSON.stringify({origin,schema,home:current,expected:values},null,2)+'\n',{flag:'wx'});
console.log('[home-v5] SAFE PREFLIGHT: existing Page Home, missing schema fields:',missingFields.length,'missing values:',Object.keys(missingValues).length);
console.log('[home-v5] Backup:',backupPath);
if (!apply){console.log('[home-v5] READ-ONLY. Rerun with --apply --confirm-target '+origin+' to add fields and missing approved copy.');process.exit(0);}
for (const f of missingFields){
  await cli(['schema','add-field','pages',f.slug,'--type',f.type,'--label',f.label],origin);
  console.log('[home-v5] Field added:',f.slug);
}
if(Object.keys(missingValues).length){
  const fresh=unwrap(await cli(['content','get','pages',home.id,'--raw'],origin));
  if(!fresh._rev || fresh.hasDraft || fresh.has_draft)throw Error('Missing revision or draft conflict before content update');
  for(const [key,value] of Object.entries(values)){
    if(fresh.data?.[key]!=null && fresh.data[key]!=='' && fresh.data[key]!==value)throw Error('Concurrent edit detected for '+key);
  }
  const patch=Object.fromEntries(Object.entries(values).filter(([key])=>!fresh.data?.[key]));
  const patchFile=join(workdir,'home-v5-patch-'+Date.now()+'.json');
  await writeFile(patchFile,JSON.stringify(patch,null,2)+'\n',{flag:'wx'});
  await cli(['content','update','pages',fresh.id,'--rev',fresh._rev,'--file',patchFile],origin,150000);
  console.log('[home-v5] Applied missing Page Home copy fields:',Object.keys(patch).length);
}
const after=unwrap(await cli(['content','get','pages',home.id,'--raw'],origin));
const invalid=Object.entries(values).filter(([k,v])=>after.data?.[k]!==v);
if(invalid.length)throw Error('Read-back mismatch after migration: '+invalid.map(([k])=>k).join(', '));
console.log('[home-v5] PASS: approved V5 editorial fields confirmed on Page Home; no other content changed.');
