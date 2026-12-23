#!/usr/bin/env node
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(fileURLToPath(new URL('../',import.meta.url)));
const seed=JSON.parse(await readFile(root+'/seed/seed.json','utf8'));
const allowed=new Set(['block','drbulja_figure','drbulja_table','drbulja_equation','drbulja_features','drbulja_resources']);
const stats={entries:0,blocks:0,headings:0,figureBlocks:0,tableBlocks:0,equationBlocks:0};
let errors=[];
for(const collection of ['pages','posts','products','services']){
 const def=seed.collections.find(x=>x.slug===collection);
 if(!def?.fields.some(x=>x.slug==='content'&&x.type==='portableText'))errors.push('Missing PortableText field '+collection);
 for(const entry of seed.content[collection]||[]){
  const d=entry.data||{};
  if(!d.content_html)continue;
  if(!Array.isArray(d.content)||!d.content.length){errors.push('Missing migrated content '+collection+'/'+entry.slug);continue;}
  stats.entries++;
  const keys=new Set();const figureKeys=new Set((d.scientific_figures||[]).map(x=>x.key));
  for(const block of d.content){
   stats.blocks++;
   if(!allowed.has(block._type))errors.push('Unexpected block '+collection+'/'+entry.slug+' '+block._type);
   if(!block._key || keys.has(block._key))errors.push('Invalid/duplicate _key '+collection+'/'+entry.slug);
   keys.add(block._key);
   if(block._type==='block'){
    if(!Array.isArray(block.children))errors.push('No text children '+collection+'/'+entry.slug);
    if(/^h[1-6]$/.test(block.style))stats.headings++;
   }
   if(block._type==='drbulja_figure'){
    stats.figureBlocks++;
    if(!figureKeys.has(block.figureKey))errors.push('Figure reference missing '+collection+'/'+entry.slug+': '+block.figureKey);
   }
   if(block._type==='drbulja_equation'){
    stats.equationBlocks++;
    if(!block.latex?.trim())errors.push('Empty LaTeX '+collection+'/'+entry.slug);
   }
   if(block._type==='drbulja_table'){
    stats.tableBlocks++;
    if(!Array.isArray(block.rows)||!block.rows.length)errors.push('Empty table '+collection+'/'+entry.slug);
   }
  }
 }
}
console.log(JSON.stringify(stats,null,2));
if(errors.length){console.error(errors.slice(0,60).join('\n'));process.exit(1)}
console.log('PASS: PT structure and figure references are consistent with seed');
