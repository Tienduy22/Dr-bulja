#!/usr/bin/env node
/** Opt-in migration of existing LOCAL EmDash D1, guarded by slug/revision checks.
 * Default is a dry run and always exports a read-back backup before writes.
 * Never wipes DB, never updates existing nonempty Portable Text, never overwrites a draft.
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cli, unwrap, listResult, safeTarget } from './archive-media-lib.mjs';
const root=resolve(fileURLToPath(new URL('../',import.meta.url)));
const argv=process.argv.slice(2);
const arg=key=>{const i=argv.indexOf(key);return i<0?null:argv[i+1]};
const apply=argv.includes('--apply');
if (apply) {
 const wrangler = await readFile(join(root,'wrangler.jsonc'),'utf8');
 if (/"binding"\s*:\s*"DB"[\s\S]{0,350}?"remote"\s*:\s*true/.test(wrangler)) {
   throw Error('D1 DB binding is remote:true. Switch it to false and verify your dev environment before migration.');
 }
}

const origin=safeTarget(arg('--url')||'http://localhost:4321');
if(apply&&arg('--confirm-target')!==origin)throw Error('To allow write: --apply --confirm-target '+origin);
const workdir=resolve(arg('--work-dir')||join(root,'../drbulja-portable-text-backups'));
await mkdir(workdir,{recursive:true});
const seed=JSON.parse(await readFile(join(root,'seed/seed.json'),'utf8'));
const names=['pages','posts','products','services'];
const snapshot={origin,started:new Date().toISOString(),entries:[],schemas:{}};
let migrationCount=0, skipped=0;
for(const name of names){
 const targets=(seed.content[name]||[]).filter(e=>Array.isArray(e.data?.content)&&e.data.content.length);
 if(!targets.length)continue;
 const schema=unwrap(await cli(['schema','get',name],origin));
 const fields=schema.fields??schema.collection?.fields;
 if(!Array.isArray(fields))throw Error('Unexpected schema format: '+name);
 const f=fields.find(x=>x.slug==='content');
 if(f&&f.type!=='portableText')throw Error('Existing content field is NOT portableText in '+name+'; stop');
 snapshot.schemas[name]={hasContent:!!f,fields:fields.length};
 const bySlug=new Map();let cursor=null;const cursors=new Set();
 do{
  const command=['content','list',name,'--status','published','--limit','100'];
  if(cursor)command.push('--cursor',cursor);
  const list=listResult(await cli(command,origin),name);for(const row of list.items){const item=unwrap(row);if(item.slug)bySlug.set(item.slug,item);}
  cursor=list.cursor;
  if(cursor){if(cursors.has(cursor))throw Error('Repeated cursor for '+name);cursors.add(cursor)}
 }while(cursor);
 for(const target of targets){
  const candidate=bySlug.get(target.slug);
  if(!candidate?.id){snapshot.entries.push({collection:name,slug:target.slug,status:'missing-live'});skipped++;continue;}
  const current=unwrap(await cli(['content','get',name,candidate.id,'--raw'],origin));
  if(current.slug!==target.slug||current.id!==candidate.id)throw Error('ID/slug mismatch '+name+'/'+target.slug);
  const row={collection:name,slug:target.slug,id:current.id,rev:current._rev,status:'pending',before:current};
  snapshot.entries.push(row);
  if(current.hasDraft||current.has_draft||!current._rev){row.status='unsafe-draft-or-rev';skipped++;continue;}
  if(Array.isArray(current.data?.content)&&current.data.content.length){row.status='rich-content-already-present';skipped++;continue;}
  if(typeof current.data?.content_html !== 'string' || !current.data.content_html.trim()){
   row.status='source-html-not-present';skipped++;continue;
  }
  if(current.data.content_html!==target.data.content_html){row.status='source-html-differs-from-seed';skipped++;continue;}
  row.status='ready';migrationCount++;
 }
}
const backupPath=join(workdir,'before-pt-'+Date.now()+'.json');
await writeFile(backupPath,JSON.stringify(snapshot,null,2)+'\n',{flag:'wx'});
console.log('Backup',backupPath,'ready',migrationCount,'skipped',skipped,'total',snapshot.entries.length);
if(!apply){console.log('DRY RUN. To write: --apply --confirm-target '+origin);process.exit(0)}
// All pre-write snapshots are saved above. Add only missing schema fields now.
for(const [name,state] of Object.entries(snapshot.schemas)) {
 if(state.hasContent)continue;
 await cli(['schema','add-field',name,'content','--type','portableText','--label','Content (Rich Text)'],origin);
 const check=unwrap(await cli(['schema','get',name],origin));
 const fields=check.fields??check.collection?.fields;
 if(!fields?.some(f=>f.slug==='content'&&f.type==='portableText'))throw Error('Schema read-back mismatch '+name);
}
for(const row of snapshot.entries.filter(x=>x.status==='ready')){
 const fresh=unwrap(await cli(['content','get',row.collection,row.id,'--raw'],origin));
 if(fresh._rev!==row.rev||fresh.hasDraft||fresh.has_draft)throw Error('Revision changed: '+row.collection+'/'+row.slug);
 if(Array.isArray(fresh.data?.content)&&fresh.data.content.length)throw Error('Rich text changed: '+row.collection+'/'+row.slug);
 const target=seed.content[row.collection].find(x=>x.slug===row.slug);
 if(fresh.data?.content_html!==target.data.content_html)throw Error('Source HTML changed: '+row.collection+'/'+row.slug);
 const path=join(workdir,'patch-'+row.collection+'-'+row.slug.replace(/[^a-zA-Z0-9_-]/g,'_')+'-'+Date.now()+'.json');
 await writeFile(path,JSON.stringify({content:target.data.content},null,2)+'\n',{flag:'wx'});
 await cli(['content','update',row.collection,row.id,'--rev',fresh._rev,'--file',path],origin,180000);
 const after=unwrap(await cli(['content','get',row.collection,row.id,'--raw'],origin));
 if(JSON.stringify(after.data?.content)!==JSON.stringify(target.data.content))throw Error('PT read-back mismatch '+row.collection+'/'+row.slug);
 console.log('UPDATED',row.collection,row.slug,target.data.content.length,'blocks');
}
console.log('Migration complete. Original HTML untouched. Keep backup for rollback.');
