import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const root=process.cwd();
const m=await import(pathToFileURL(path.join(root,'packages/drbulja-science-pt/admin/vendor/katex-mathml.mjs')).href);
const k=m.default??m;
const seed=JSON.parse(fs.readFileSync('seed/seed.json','utf8'));
const result=[];
for(const c of ['posts','products','services','pages']) for(const e of seed.content[c]||[]) for(const [i,b] of (e.data.content||[]).entries()) if(b._type==='drbulja_equation') {
 try{k.renderToString(b.latex,{output:'mathml',displayMode:true,throwOnError:true,trust:false,maxExpand:300});result.push({collection:c,slug:e.slug,index:i,key:b._key,ok:true,latex:b.latex});}
 catch(err){result.push({collection:c,slug:e.slug,index:i,key:b._key,ok:false,error:String(err.message??err),latex:b.latex});}
}
const counts={total:result.length,valid:result.filter(x=>x.ok).length,invalid:result.filter(x=>!x.ok).length};
fs.mkdirSync('reports',{recursive:true});fs.writeFileSync('reports/katex-audit.json',JSON.stringify({counts,result},null,2));
console.log(counts);for(const f of result.filter(x=>!x.ok))console.log(f.slug,f.key,f.error.slice(0,120));
