// Offline diagnostic only. No API key, requests, or scientific accuracy verdict.
import {readFileSync} from 'node:fs';
import {validateSections} from '../src/chatbot/platform/v5-consultation.ts';
const file=process.argv[2];if(!file)throw Error('Usage: node --experimental-strip-types scripts/replay-consultation-validator-v51.mjs <old public benchmark JSON>');
const data=JSON.parse(readFileSync(file,'utf8'));if(!Array.isArray(data.rows))throw Error('Expected rows');
let cases=0,old=0,current=0;const deterministic=new Set(['unsupported_number','invalid_section','missing_source','unsupported_s_parameter','invalid_schema','nonfact_with_source','commitment','duplicate']);
for(const row of data.rows){const t=row.candidate?.trace;if(!t?.draft||!Array.isArray(t.context))continue;cases++;const before=(t.rejections??[]).filter(x=>deterministic.has(x.reason)).length;const after=validateSections(t.draft,t.context,row.question).rejected;old+=before;current+=after.length;console.log(JSON.stringify({id:row.id,before,after:after.length,rejections:after}));}
console.log(JSON.stringify({cases,oldDeterministicRejections:old,newDeterministicRejections:current,notice:'Offline prefilter only. No semantic review or live retrieval performed; reduced rejections do not establish factual accuracy.'},null,2));
