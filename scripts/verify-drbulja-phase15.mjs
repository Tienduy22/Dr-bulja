import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {resolve,dirname} from 'node:path';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const seed=JSON.parse(readFileSync(resolve(root,'seed/seed.json'),'utf8'));
const read=(name)=>readFileSync(resolve(root,name),'utf8');
const expectedPages=['home','about','contact','researches','patents','products','workshops','tutorials','solutions'];
const pages=seed.content.pages;
for (const slug of expectedPages){
 const entries=pages.filter(p=>p.slug===slug&&p.status==='published');
 assert.equal(entries.length,1,`Required published Page ${slug}`);
 assert.ok(entries[0].data.site_route=== (slug==='home'?'/':`/${slug}/`),`Site route for ${slug}`);
}
assert.equal(pages.length,11,'Phase1.5 page count');
assert.deepEqual(seed.collections.map(c=>c.slug),['pages','posts','products','services'],'Only editorial collections belong in EmDash Admin');
assert.equal(seed.content.wordpress_media_archive,undefined,'Orphan media must not be Content entries');
assert.equal(seed.content.site_heroes,undefined,'Hero is a Page field, not a separate collection');
const menus=new Map(seed.menus.map(x=>[x.name,x]));
for(const m of ['primary','footer','footer_connect','footer_contact','footer_legal'])assert.ok(menus.get(m)?.items?.length>0,`menu ${m}`);
assert.ok(menus.get('footer_contact').items.some(i=>i.url.startsWith('mailto:')),'CMS contact email');
assert.ok(menus.get('footer_legal').items.some(i=>i.type==='page'&&i.ref==='wp-page-9'),'CMS legal page');
const area=seed.widgetAreas.find(a=>a.name==='footer');
assert.ok(area?.widgets?.some(w=>w.type==='menu'&&w.menuName==='footer_connect'));
assert.ok(area?.widgets?.some(w=>w.type==='content'&&w.title==='SOURCE'));
const heroes=pages.filter(p=>p.data?.hero_background?.$media?.url);
const expectedHeroes=['home','patents','products','researches','services','tutorials'];
for(const slug of expectedHeroes){
 const rows=heroes.filter(x=>x.slug===slug&&x.data?.hero_background?.$media?.url);
 assert.equal(rows.length,1,`CMS Hero for ${slug}`);
}
const media=[];
function walk(value){if(!value||typeof value!=='object')return;
 if(value.$media?.url)media.push(value.$media.url);
 for(const [k,v] of Object.entries(value))if(k!=='$media')walk(v);
}
walk(seed.content);
const urls=[...new Set(media)];
const archive=JSON.parse(read('seed/media-archive.json'));
assert.equal(archive.items.length,183,'183 orphan media sources');
const sources=new Set(archive.items.map(i=>i.url));
assert.equal(sources.size,183,'Archive sources must be unique');
for (const url of sources) assert.ok(!urls.includes(url),'Archive source should not already be used in seed');
assert.equal(urls.length,444,'Unique Page/Post/Product/Service media sources');
assert.equal(media.length,522,'Media field occurrences in CMS seed');
assert.equal(urls.length+sources.size,627,'627 distinct source images including unused archive');
for(const u of urls)assert.match(u,/^https:\/\/drive\.google\.com\/uc\?export=download&id=[\w-]+$/);
for(const p of ['src/pages/index.astro','src/pages/[section].astro','src/pages/products/index.astro']){
 assert.match(read(p),/loadPagePresentation/);
}
const footer=read('src/site/shell/SiteFooter.astro');
assert.match(footer,/contactItems/);assert.match(footer,/legalItems/);assert.match(footer,/LocalizedWidgetArea/);
const layout=read('src/layouts/Base.astro');
assert.match(layout,/getMenuWithCacheHint\("footer_contact"/);
assert.match(layout,/getMenuWithCacheHint\("footer_legal"/);
assert.match(layout,/<ContactSection recipientEmail=\{contactRecipient\}/);
for(const name of ['HomePage','PostArchive','ProductArchive','ServicesArchive']){
 assert.match(read(`src/site/compositions/${name}.astro`),/heroImage/);
}
const sourceDirs=['src/pages','src/queries','src/site','src/components','src/layouts'];
// Check that public runtime does not read its bootstrap seed.
import {readdirSync,statSync} from 'node:fs';
for(const dir of sourceDirs){
 function scan(base){for(const f of readdirSync(base)){const loc=resolve(base,f);if(statSync(loc).isDirectory())scan(loc);else if(/\.(astro|ts|tsx|js|mjs)$/.test(f))assert.doesNotMatch(read(loc.slice(root.length+1)),/\b(?:import|readFileSync|require)\s*\(?[^\n]*seed\/seed\.json/,`runtime seed shadow: ${loc}`)}}scan(resolve(root,dir));
}
console.log(`PHASE20_STATIC_PASS: ${pages.length} Pages, ${heroes.length} in-Page Hero images, ${urls.length}+${sources.size}=627 image sources, 4 CMS collections; menus and routes passed.`);
