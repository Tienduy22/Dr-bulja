/** Add only the AI binding, without changing production Worker/D1/R2/KV settings. */
import {readFileSync,writeFileSync,copyFileSync} from 'node:fs';
import {resolve} from 'node:path';
const file=resolve(process.cwd(),'wrangler.jsonc');
const original=readFileSync(file,'utf8');
if(/"ai"\s*:/.test(original)){
 if(/"ai"\s*:\s*\{\s*"binding"\s*:\s*"AI"\s*\}/.test(original)){
  console.log('AI binding already present; no changes made.');process.exit(0);
 }
 console.error('An AI binding already exists but differs; inspect wrangler.jsonc manually.');process.exit(1);
}
const index=original.indexOf('{');
if(index<0)throw Error('Not a valid wrangler.jsonc object');
const updated=original.slice(0,index+1)+'\n  "ai": { "binding": "AI" },'+original.slice(index+1);
const backup=file+'.before-workers-ai.bak';
copyFileSync(file,backup);
writeFileSync(file,updated);
console.log(`Added AI binding to ${file}. Saved backup at ${backup}.`);
