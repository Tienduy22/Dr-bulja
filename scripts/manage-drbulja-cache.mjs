// Staging only. No secrets in files. Preview must be reviewed before explicit publication.
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
const [origin,mode,file,...flags]=process.argv.slice(2),token=process.env.PLATFORM_ADMIN_SECRET;
const run=async()=>{
 if(!origin||new URL(origin).origin!=='https://drbulja-chatbot-platform-staging.tienduy.workers.dev'||!token||!['preview','approve'].includes(mode)||!file)throw Error('Usage: node scripts/manage-drbulja-cache.mjs <staging-origin> preview|approve <review.json> [--reviewed] [--all-reviewed]');
 const call=async(op,args={})=>{const r=await fetch(new URL('/v1/admin',origin),{method:'POST',headers:{authorization:`Bearer ${token}`,'content-type':'application/json',...(process.env.CF_ACCESS_JWT?{'cf-access-jwt-assertion':process.env.CF_ACCESS_JWT}:{})},body:JSON.stringify({tenant:'drbulja',op,...args}),signal:AbortSignal.timeout(120000),redirect:'error'});const x=await r.json();if(!r.ok)throw Error(`${op}: HTTP ${r.status}: ${String(x.error??'').slice(0,300)}`);return x;};
 if(mode==='preview'){
  if(existsSync(file))throw Error('Output exists. Use a new review file.');const starter=await call('cacheStarter'),rows=[];
  for(const [i,draft] of starter.drafts.entries()){try{const p=await call('cachePreview',draft);rows.push({...p,approved:false});console.log(`Preview ${i+1}/${starter.drafts.length}: ${draft.question}`);}catch(e){rows.push({draft,error:e.message,approved:false});console.error(`Preview failed ${i+1}: ${e.message}`);}}
  writeFileSync(file,JSON.stringify({notice:'Review the current evidence. Set approved=true for each verified draft. Do not edit draft text without obtaining a new preview via admin UI.',rows},null,2)+'\n');return;
 }
 if(!flags.includes('--reviewed'))throw Error('Review the file, select approved=true, and pass --reviewed.');const data=JSON.parse(readFileSync(file,'utf8'));if(!Array.isArray(data.rows)||data.rows.length>50)throw Error('Invalid review file');const all=flags.includes('--all-reviewed');if(all&&data.rows.some(row=>row.error||!row.reviewKey))throw Error('Some drafts could not be previewed; review only valid selections or obtain a new preview');const out=[];
 for(const row of data.rows){if((!all&&row.approved!==true)||!row.reviewKey)continue;try{const x=await call('cacheApprove',{...row.draft,reviewKey:row.reviewKey,reviewed:true});out.push({question:row.draft.question,...x});console.log('Approved:',row.draft.question);}catch(e){out.push({question:row.draft.question,error:e.message});console.error(e.message);}}
 writeFileSync(file+'.published.json',JSON.stringify({rows:out},null,2)+'\n');console.log(`Approved ${out.filter(x=>x.ok).length}/${out.length} selected drafts.`);if(out.some(x=>!x.ok))process.exitCode=1;
};run().catch(e=>{console.error(e.message);process.exitCode=1;});
