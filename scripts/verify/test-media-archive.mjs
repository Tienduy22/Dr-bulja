import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { resolve,dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {validateManifest, safeTarget,mediaMime,listResult,unwrap,safeName,sha256} from '../archive-media-lib.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const json=p=>JSON.parse(readFileSync(resolve(root,p),'utf8'));
const seed=json('seed/seed.json');
const manifest=json('seed/media-archive.json');
const original={home:'1-Qd5L9OpRw80dJI9cT-mD3kCb5AgC2ta',patents:'1vqBIOZ1frHwu0D-uMeHZjU31Qua9wTHn',products:'1eCXHtfc5UmIMwTkgJdzr3LCdi6vqbTPG',researches:'1R8huv-AuMyMbrv7ZMbX6B9kELvx1_USZ',services:'1GhYkLqTh5j9m7k13faHbcYCkdDrjzrVX',tutorials:'19T11MCDERbQzPVvrCT-tT27Aq0q8luZt'};
const refs=[];
function walk(o){if(!o||typeof o!=='object')return;if(o.$media?.url)refs.push(o.$media.url);for(const [k,v] of Object.entries(o)){if(k!=='$media')walk(v);}}
walk(seed.content);

test('Only intended editorial EmDash collections, 11 pages',()=>{
 assert.deepEqual(Object.keys(seed.content),['pages','posts','products','services']);
 assert.deepEqual(seed.collections.map(c=>c.slug),['pages','posts','products','services']);
 assert.equal(seed.content.pages.length,11);
 assert.ok(seed.collections.find(c=>c.slug==='pages').fields.some(f=>f.slug==='hero_background'&&f.type==='image'));
});
test('Exact six Hero images are owned by corresponding Pages',()=>{
 const pages=Object.fromEntries(seed.content.pages.map(x=>[x.slug,x]));
 for(const [slug,id] of Object.entries(original)) assert.equal(new URL(pages[slug].data.hero_background.$media.url).searchParams.get('id'),id);
 assert.equal(seed.content.pages.filter(x=>x.data.hero_background).length,6);
});
test('183 orphan URLs disjoint from 444 seed URLs; 627 overall',()=>{
 const items=validateManifest(manifest);
 const inSeed=new Set(refs);
 const orphan=new Set(items.map(x=>x.url));
 assert.equal(inSeed.size,444);assert.equal(refs.length,522);
 assert.equal(orphan.size,183);assert.ok([...orphan].every(x=>!inSeed.has(x)));
 assert.equal(new Set([...inSeed,...orphan]).size,627);
});
test('Six disallowed SVG sources have faithful bundled PNG conversions',()=>{
 const svgs=manifest.items.filter(x=>x.upload_png);
 assert.equal(svgs.length,6);
 for(const svg of svgs){const p=resolve(root,'seed',svg.upload_png);const file=readFileSync(p);assert.equal(mediaMime(file)?.[0],'image/png');assert.ok(file.length>200);}
});
test('Four scientific archive transcriptions retained; no content HTML lost',()=>{
 assert.equal(manifest.items.filter(x=>x.formula_transcription_html).length,4);
 assert.equal(['pages','posts','products','services'].reduce((n,k)=>n+seed.content[k].reduce((m,x)=>m+(x.data.content_html?.match(/data-emdash-figure-key=/g)||[]).length,0),0),425);
});
test('Only loopback targets permitted for automatic Media import',()=>{
 assert.equal(safeTarget('http://localhost:4321'),'http://localhost:4321');
 assert.throws(()=>safeTarget('https://example.com'));
 assert.throws(()=>safeTarget('http://10.0.0.1:4321'));
 assert.throws(()=>safeTarget('http://localhost:4321/admin'));
});
test('CLI envelope parsing fails closed on unexpected API format',()=>{
 assert.deepEqual(listResult({data:{items:[{id:'abc'}],nextCursor:'X'}},'media'),{items:[{id:'abc'}],cursor:'X'});
 assert.deepEqual(unwrap({data:{item:{id:'foo'}}}),{id:'foo'});
 assert.throws(()=>listResult({success:true},'media'));
 assert.match(safeName('foo/bar.PNG'),/bar/);
});
