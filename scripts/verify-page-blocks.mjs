import fs from 'node:fs';
import assert from 'node:assert/strict';
const seed=JSON.parse(fs.readFileSync(new URL('../seed/seed.json',import.meta.url),'utf8'));
const pages=seed.collections.find(c=>c.slug==='pages');
assert(pages,'Missing pages collection');
assert(pages.fields.length < 60,`Pages schema is too wide (${pages.fields.length} fields)`);
const layout=pages.fields.find(f=>f.slug==='layout');
assert.equal(layout?.type,'blocks');
const blockTypes=new Map(seed.blockTypes.map(t=>[t.slug,t]));
assert.equal(blockTypes.size,seed.blockTypes.length);
const keys=new Set();
const requiredPages=['home','about','contact','researches','patents','products','services','tutorials'];
for(const slug of requiredPages)assert(seed.content.pages.some(page=>page.slug===slug),`Missing page: ${slug}`);
for(const entry of seed.content.pages){
 for(const block of entry.data.layout??[]){
  const def=blockTypes.get(block._type);
  assert(def,`Unknown block type ${block._type} on ${entry.slug}`);
  assert(def.versions.some(v=>v.version===block._version),`Invalid version for ${block._type}`);
  assert(!keys.has(block._key),`Duplicate block key ${block._key}`);keys.add(block._key);
  const fields=def.versions.find(v=>v.version===block._version).fields;
  for(const key of Object.keys(block).filter(k=>!k.startsWith('_')))
   assert(fields.some(f=>f.slug===key),`Unexpected ${key} in ${block._type}`);
 }
}
const expected={home:['home_hero','home_profile','home_work','home_services','home_signal','home_articles'],about:['about_biography'],contact:['contact_intro','contact_form','contact_status'],services:['archive_process']};
for(const [slug,types] of Object.entries(expected)){
 const entry=seed.content.pages.find(p=>p.slug===slug);
 for(const type of types)assert(entry.data.layout?.some(b=>b._type===type),`Missing ${type} block on ${slug}`);
}
console.log(`PASS: Pages uses ${pages.fields.length} fields (including layout); ${blockTypes.size} block types; ${keys.size} blocks checked.`);
