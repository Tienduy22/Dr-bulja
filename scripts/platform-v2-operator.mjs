// Operator API helper. Never place PLATFORM_ADMIN_SECRET in browser code or a committed file.
import {readFile} from 'node:fs/promises';
const [file]=process.argv.slice(2);if(!file)throw Error('Usage: node scripts/platform-v2-operator.mjs <operator-request.json>');
const url=new URL(process.env.CHATBOT_PLATFORM_URL??'');if(url.protocol!=='https:'||url.username||url.password)throw Error('HTTPS platform URL required');
const secret=process.env.PLATFORM_ADMIN_SECRET;if(!secret||secret.length<32)throw Error('Set PLATFORM_ADMIN_SECRET in shell environment');
const payload=JSON.parse(await readFile(file,'utf8'));
const res=await fetch(new URL('/v1/admin',url),{method:'POST',headers:{authorization:`Bearer ${secret}`,'content-type':'application/json'},body:JSON.stringify(payload),redirect:'error',signal:AbortSignal.timeout(90000)});
const result=await res.json();console.log(JSON.stringify(result,null,2));if(!res.ok)process.exitCode=1;
