// Generates STAGING only; never provisions or deploys remotely. No secrets in config.
import fs from 'node:fs';
const [id,vector,queue,...flags]=process.argv.slice(2);
if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id??'')||!/^[-a-z0-9]{3,64}$/.test(vector??'')||!/^[-a-z0-9]{3,64}$/.test(queue??'')||flags.some(x=>x!=='--enable'))throw Error('Usage: node scripts/configure-platform-v2.mjs <new chatbot D1 UUID> <new vector index> <queue name> [--enable]');
const raw=fs.readFileSync('wrangler.jsonc','utf8');const split=raw.indexOf('"env": {');let staging=raw.slice(split);const top=raw.slice(0,split);if(top.includes(id)||[...staging.matchAll(/"binding":\s*"DB"[\s\S]{0,200}?"database_id":\s*"([^"]+)"/g)].some(m=>m[1]===id))throw Error('Never reuse CMS DB');
// Match the flat D1 binding object, not a particular line layout or property order.
const chatbotD1Objects=[...staging.matchAll(/\{[^{}]*"binding"\s*:\s*"CHATBOT_DB"[^{}]*\}/g)].map(m=>m[0]);
if(chatbotD1Objects.length===0){
 if(/"binding"\s*:\s*"CHATBOT_DB"/.test(staging))throw Error('Cannot parse existing chatbot D1 binding; inspect manually');
 const anchor=/"d1_databases"\s*:\s*\[/;if(!anchor.test(staging))throw Error('Missing staging D1 list');
 staging=staging.replace(anchor,`"d1_databases": [\n {"binding": "CHATBOT_DB", "database_name": "drbulja-chatbot-staging", "database_id": "${id}", "migrations_dir": "migrations/chatbot-platform"},`);
}else{
 if(chatbotD1Objects.length!==1)throw Error('Duplicate CHATBOT_DB bindings');
 const binding=chatbotD1Objects[0];
 const value=(key)=>binding.match(new RegExp(`"${key}"\\s*:\\s*"([^"\\\\]*)"`))?.[1];
 if(value('database_id')?.toLowerCase()!==id.toLowerCase()||value('database_name')!=='drbulja-chatbot-staging'||value('migrations_dir')!=='migrations/chatbot-platform')throw Error('Existing chatbot D1 differs; verify database_id, database_name and migrations_dir');
}
if(!staging.includes('"binding": "CHATBOT_PLATFORM"'))staging=staging.replace(/"services"\s*:\s*\[/,'"services": [\n {"binding": "CHATBOT_PLATFORM", "service": "drbulja-chatbot-platform-staging"},');
const existingQueue=staging.match(/"binding"\s*:\s*"EVENT_QUEUE"\s*,\s*"queue"\s*:\s*"([^"]+)"/);
if(existingQueue&&existingQueue[1]!==queue)throw Error('Existing CMS event queue differs');
if(!existingQueue&&/"queues"\s*:/.test(staging))throw Error('Merge EVENT_QUEUE into existing staging queues manually');
if(!staging.includes('\"binding\": \"EVENT_QUEUE\"'))staging=staging.replace(/\"services\"\s*:\s*\[/,`\"queues\": {\"producers\": [{\"binding\": \"EVENT_QUEUE\", \"queue\": \"${queue}\"}]},\n \"services\": [`);
if(flags.includes('--enable')){
 const shared=(field)=>{const re=new RegExp(`"${field}"\\s*:\\s*"([^"]+)"`,'g');const a=new Set([...top.matchAll(re)].map(x=>x[1]));return [...staging.matchAll(re)].map(x=>x[1]).filter(x=>a.has(x));};
 for(const f of ['database_id','bucket_name','index_name','namespace_id'])if(shared(f).length)throw Error(`Staging shares production ${f}; isolate resources before --enable`);
 if(top.includes(`"${vector}"`)||top.includes(`"${queue}"`))throw Error('Never reuse production vector/queue');
}
if(flags.includes('--enable'))for(const f of ['CHATBOT_PLATFORM_ENABLED','CHATBOT_PLATFORM_REMOTE','CHATBOT_PLATFORM_HYBRID'])staging=staging.replace(new RegExp(`"${f}": "0"`),`"${f}": "1"`);
const common={compatibility_date:'2026-02-24',compatibility_flags:['nodejs_compat'],ai:{binding:'AI'},d1_databases:[{binding:'CHATBOT_DB',database_name:'drbulja-chatbot-staging',database_id:id,migrations_dir:'../../migrations/chatbot-platform'}],vectorize:[{binding:'CHATBOT_VECTORS',index_name:vector}],services:[{binding:'CMS_KNOWLEDGE',service:'drbulja-v2-staging'}],vars:{WEBSITE_TENANT:'drbulja',CHATBOT_SPAM_GUARD_ENABLED:'1'}};
for(const [app,name,extra] of [['chatbot-worker','drbulja-chatbot-platform-staging',{queues:{producers:[{binding:'EVENT_QUEUE',queue}]}}],['jobs-worker','drbulja-chatbot-jobs-staging',{queues:{producers:[{binding:'EVENT_QUEUE',queue}],consumers:[{queue,max_batch_size:1,max_retries:5,retry_delay:30}]},triggers:{crons:['*/5 * * * *']},workers_dev:false}]])fs.writeFileSync(`apps/${app}/wrangler.json`,JSON.stringify({...common,name,main:'index.ts',...extra},null,2)+'\n');
fs.writeFileSync('wrangler.jsonc',top+staging);console.log('Generated staging configs only. Configure secrets, isolate CMS staging, migrate, then deploy.');
