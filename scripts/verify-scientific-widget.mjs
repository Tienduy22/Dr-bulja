import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const seed=JSON.parse(fs.readFileSync(path.join(root,'seed/seed.json'),'utf8'));
const expected=['pages','posts','products','services'];
let ok=true;
for(const slug of expected){
 const col=seed.collections.find(x=>x.slug===slug);
 const field=col?.fields?.find(f=>f.slug==='content');
 const valid=field?.type==='portableText' && field.widget==='drbulja-science-pt:scientificContent';
 console.log(`${valid?'PASS':'FAIL'} ${slug}.content widget: ${field?.widget ?? '(not set)'}`);
 if(!valid)ok=false;
}
const base=path.join(root,'packages/drbulja-science-pt');
const descriptor=await import(pathToFileURL(path.join(base,'index.mjs')).href);
const d=descriptor.default();
const files=['admin/index.tsx','admin/portable-text-utils.mjs','admin/RichTextGroup.tsx','admin/portable-text-rich-adapter.mjs','admin/MathPreview.tsx','admin/MediaPicker.tsx'];
for(const f of files){const exists=fs.existsSync(path.join(base,f));console.log(`${exists?'PASS':'FAIL'} file ${f}`);if(!exists)ok=false;}
const native=d.adminEntry==='@drbulja/science-pt/admin' && d.entrypoint==='@drbulja/science-pt/plugin' && d.format==='native' && d.version==='1.3.0';
console.log(`${native?'PASS':'FAIL'} native admin descriptor`);if(!native)ok=false;
const admin=fs.readFileSync(path.join(base,'admin/index.tsx'),'utf8');
if(!admin.includes('export const fields = { scientificContent: ScientificContent }')) { console.log('FAIL missing widget export');ok=false; }
else console.log('PASS widget export');
if(!ok)process.exitCode=1;
