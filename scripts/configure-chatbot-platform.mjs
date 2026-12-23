import fs from 'node:fs';
const [id,...flags]=process.argv.slice(2);
if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id??'')||flags.some(f=>!['--enable','--hybrid'].includes(f)))throw Error('Usage: node scripts/configure-chatbot-platform.mjs <new-staging-d1-uuid> [--enable] [--hybrid]');
const path=new URL('../wrangler.jsonc',import.meta.url),raw=fs.readFileSync(path,'utf8');
const split=raw.indexOf('"env": {');if(split<0)throw Error('Cannot locate staging configuration');
const top=raw.slice(0,split);let staging=raw.slice(split);
if([...raw.matchAll(/"database_id"\s*:\s*"([^"]+)"/g)].some(m=>m[1]===id)&&!staging.includes(`"database_id": "${id}", "migrations_dir": "migrations/chatbot-platform"`))throw Error('Use a NEW D1 database, not a CMS or other existing binding');
if(!staging.includes('"binding": "CHATBOT_DB"')){
 const anchor=/"d1_databases"\s*:\s*\[/;if(!anchor.test(staging))throw Error('D1 list not found');
 staging=staging.replace(anchor,`"d1_databases": [\n                {"binding": "CHATBOT_DB", "database_name": "drbulja-chatbot-staging", "database_id": "${id}", "migrations_dir": "migrations/chatbot-platform"},`);
}else if(!staging.includes(`"database_id": "${id}", "migrations_dir": "migrations/chatbot-platform"`))throw Error('Existing binding differs; inspect manually');
if(flags.includes('--enable'))staging=staging.replace(/"CHATBOT_PLATFORM_ENABLED": "0"/,'"CHATBOT_PLATFORM_ENABLED": "1"');
if(flags.includes('--hybrid'))staging=staging.replace(/"CHATBOT_PLATFORM_HYBRID": "0"/,'"CHATBOT_PLATFORM_HYBRID": "1"');
fs.writeFileSync(path,top+staging);console.log('Staging configuration updated. No remote action performed. Apply migrations before deploying.');
