#!/usr/bin/env node
/** Targeted, provenance-preserving syntax fixes. Do not infer RF equations. */
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const root=path.resolve(import.meta.dirname,'..');
const seedPath=path.join(root,'seed/seed.json');
const seed=JSON.parse(fs.readFileSync(seedPath,'utf8'));
const katexModule=await import(pathToFileURL(path.join(root,'packages/drbulja-science-pt/admin/vendor/katex-mathml.mjs')).href);
const katex=katexModule.default??katexModule;
const repairs=[];const failures=[];const inspected=[];
const oldToNew=new Map([
 ['drbpt000001449',String.raw`\begin{equation}
S_{11} = 0,\quad \text{and}\quad S_{21} = -j * \Gamma
\end{equation}`],
 ['drbpt00000144c',String.raw`\begin{equation}
\Gamma = \frac{Z_v + R - Z_0}{Z_v + R + Z_0}
\end{equation}`],
 ['drbpt00000153a',String.raw`\begin{equation}
C = \frac{1}{\omega Z_0},\quad \text{and}\quad L = \frac{Z_0}{\omega}
\end{equation}`],
]);
for(const collection of ['posts','products','services','pages'])for(const entry of seed.content[collection]||[]){
 for(const block of entry.data.content||[]){
  if(block._type!=='drbulja_equation')continue;
  const original=block.latex;
  let previousError=null;
  try{katex.renderToString(original,{output:'mathml',displayMode:true,throwOnError:true,trust:false,maxExpand:300});}
  catch(e){previousError=String(e.message??e)}
  if(previousError && oldToNew.has(block._key)){
   if(collection!=='posts'||entry.slug!=='how-to-design-an-attenuator')throw Error('Formula key unexpectedly belongs to '+entry.slug);
   if(!/\\\(, and\\|\\label\{eq:poly\}/.test(original))throw Error('Source formula differs from audited original for '+block._key);
   const fixed=oldToNew.get(block._key);
   // Keep original source verbatim in HTML snapshot and in this report.
   katex.renderToString(fixed,{output:'mathml',displayMode:true,throwOnError:true,trust:false,maxExpand:300});
   block.latex=fixed;
   repairs.push({collection,slug:entry.slug,key:block._key,before:original,after:fixed,reason:previousError});
  }else if(previousError)failures.push({collection,slug:entry.slug,key:block._key,error:previousError,latex:original});
  inspected.push({collection,slug:entry.slug,key:block._key,validAfter:!failures.some(x=>x.key===block._key)});
 }
}
fs.mkdirSync(path.join(root,'reports'),{recursive:true});
fs.writeFileSync(path.join(root,'reports/scientific-latex-audit.json'),JSON.stringify({total:inspected.length,repairs,unresolved:failures,inspected},null,2));
if(process.argv.includes('--apply'))fs.writeFileSync(seedPath,JSON.stringify(seed,null,2)+'\n');
console.log(`Audited ${inspected.length} equations; repaired ${repairs.length}; unresolved ${failures.length}`);
if(failures.length)process.exitCode=1;
