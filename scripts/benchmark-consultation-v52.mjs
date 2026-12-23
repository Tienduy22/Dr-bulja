// Root-only staging benchmark. Default candidate only: no need to pay for V4 again.
import {readFileSync,writeFileSync,existsSync,renameSync} from 'node:fs';
import {setTimeout as delay} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';
export async function runBenchmark(argv=process.argv.slice(2), {env=process.env,send=fetch,sleep=delay,log=console.log,warn=console.error}={}) {
const [base,input,output,...args]=argv,token=env.PLATFORM_ADMIN_SECRET;
const retryTransient=args.includes('--retry-transient');
const paceArg=args.find(x=>x.startsWith('--pace-ms='))?.slice(10);
const paceMs=paceArg===undefined?(retryTransient?30000:0):Number(paceArg);
if(!Number.isSafeInteger(paceMs)||paceMs<0||paceMs>120000)throw Error('Invalid --pace-ms');
if(!base||!input||!output||!token||token.length<32)throw Error('Usage: node scripts/benchmark-consultation-v52.mjs <staging URL> <30 original JSON> <output JSON> [--resume] [--retry-failed] [--cases=...] [--trace] [--retry-transient] [--pace-ms=30000] [--provider=gemini] [--model=gemini-3.8-flash]');
const u=new URL(base);if(u.protocol!=='https:'||!u.hostname.includes('staging')||u.username||u.password||u.pathname!=='/'||u.search||u.hash)throw Error('Staging URL required');
const data=JSON.parse(readFileSync(input,'utf8')),all=data.cases;
if(!Array.isArray(all)||!all.length||all.length>30||new Set(all.map(c=>c.case_id)).size!==all.length||all.some(c=>!Number.isInteger(c.case_id)||typeof c.question!=='string'||!c.question.trim()||c.question.length>1200||!['en','vi'].includes(c.locale)||c.depends_on!==undefined&&!all.some(p=>p.case_id===c.depends_on&&p.case_id<c.case_id)))throw Error('Invalid original cases');
const expectedProvider=args.find(x=>x.startsWith('--provider='))?.slice(11),expectedModel=args.find(x=>x.startsWith('--model='))?.slice(8);if(expectedProvider!==undefined&&!['openai','gemini','anthropic','openrouter','deepseek'].includes(expectedProvider)||expectedModel!==undefined&&!expectedModel)throw Error('Invalid expected provider/model');
const ids=args.find(x=>x.startsWith('--cases='))?.slice(8).split(',').map(Number);if(ids?.some(i=>!all.some(c=>c.case_id===i)))throw Error('Unknown case');
const selected=all.filter(c=>!ids||ids.includes(c.case_id));
const saved=existsSync(output)?(args.includes('--resume')?JSON.parse(readFileSync(output,'utf8')):(()=>{throw Error('Output exists; use --resume or a new filename');})()):{rows:[]};
const rows=saved.rows,retryHistory=saved.retryHistory??[];
if(!Array.isArray(retryHistory))throw Error('Invalid retry history');
if(!Array.isArray(rows)||new Set(rows.map(r=>r.id)).size!==rows.length||rows.some(r=>!all.some(c=>c.case_id===r.id&&c.question===r.question)||!r.candidate?.result?.answer))throw Error('Existing output incompatible');
if(rows.some(r=>expectedProvider&&r.provider!==expectedProvider||expectedModel&&r.model!==expectedModel))throw Error('Existing output provider/model mismatch or missing provider; use new filename');
if(args.includes('--resume')&&!args.includes('--retry-failed')&&rows.some(r=>r.candidate.result.answer.status==='generation_failed')){warn('Existing failed row; use --resume --retry-failed after fixing the cause.');return 1;}
const save=()=>{writeFileSync(output+'.tmp',JSON.stringify({...saved,notice:'V5.2 candidate-only live benchmark; original questions preserved; case 29 uses same-run case 28 history. Status is not a quality verdict. Superseded failed attempts are retained in retryHistory; their latency and usage are separate from final rows.',rows,retryHistory},null,2));renameSync(output+'.tmp',output);};
let previousCall=false;
for(const c of selected){const existing=rows.findIndex(r=>r.id===c.case_id);if(existing>=0){if(!args.includes('--retry-failed')||rows[existing].candidate.result.answer.status!=='generation_failed')continue;if(rows.some(r=>r.dependsOn===c.case_id))throw Error('Cannot retry a parent with existing dependent result');}
let history=[];if(c.depends_on!==undefined){const prior=rows.find(r=>r.id===c.depends_on),answer=prior?.candidate?.result?.answer;if(!answer||!['answered','partial'].includes(answer.status)||!answer.answer)throw Error(`Case ${c.case_id} needs a successful case ${c.depends_on} in this output`);if(answer.answer.length>6000)throw Error('Previous answer exceeds benchmark history limit');history=[{role:'user',content:prior.question},{role:'assistant',content:answer.answer}];}
 if(previousCall&&paceMs){log(`Pacing: ${paceMs/1000}s before case ${c.case_id}`);await sleep(paceMs);}
 for(let attempt=0;attempt<=(retryTransient?2:0);attempt++){
 const r=await send(new URL('/v1/admin',u),{method:'POST',headers:{authorization:`Bearer ${token}`,'content-type':'application/json',...(env.CF_ACCESS_JWT?{'cf-access-jwt-assertion':env.CF_ACCESS_JWT}:{})},body:JSON.stringify({tenant:'drbulja',op:'benchmarkConsultation',question:c.question,locale:c.locale,history,candidateOnly:true,expectedProvider,expectedModel,trace:args.includes('--trace')||retryTransient}),signal:AbortSignal.timeout(300000),redirect:'error'});previousCall=true;
 if(!r.ok)throw Error(`Benchmark HTTP ${r.status} | case ${c.case_id}`);
 const result=await r.json();if(expectedProvider&&result.provider!==expectedProvider||expectedModel&&result.model!==expectedModel)throw Error('Server provider/model mismatch; deploy provider-lock hotfix');if(rows.length&&['knowledgeRevision','provider','model','reasoning'].some(k=>result[k]!==rows[0][k]))throw Error('Corpus/model changed; retain partial output and restart with a new file');if(!result.candidate?.result?.answer||result.mirror!==null)throw Error('Unexpected server response; deploy V5.2 first');const row={id:c.case_id,question:c.question,locale:c.locale,dependsOn:c.depends_on??null,...result};
 const index=rows.findIndex(r=>r.id===c.case_id);
 if(index>=0){const old=rows[index];retryHistory.push({id:old.id,provider:old.provider,model:old.model,knowledgeRevision:old.knowledgeRevision,diagnostic:old.candidate.trace?.failureDiagnostic??old.candidate.trace?.failure??'unavailable',elapsedMs:old.candidate.elapsedMs,usage:old.candidate.result.usage??[],status:old.candidate.result.answer.status});rows[index]=row;}else rows.push(row);
 save();log(`Completed ${rows.length}/${all.length} | case ${c.case_id}: ${result.candidate.result.answer.status} | ${result.provider??'unknown'}:${result.model}`);
 if(result.candidate.result.answer.status!=='generation_failed')break;
 const diagnostic=result.candidate.trace?.failureDiagnostic??result.candidate.trace?.failure??'unavailable';
 if(retryTransient&&result.provider==='gemini'&&/^gemini_http_503(?:_unavailable)?$/.test(diagnostic)&&attempt<2){const wait=Math.max(paceMs,[30000,60000][attempt]);warn(`Case ${c.case_id}: ${diagnostic}; retry ${attempt+1}/2 after ${wait/1000}s (failed row saved).`);await sleep(wait);continue;}
 warn('Generation failed; failed row retained. Diagnostic:',diagnostic);return 1;
 }
}
return 0;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){try{process.exitCode=await runBenchmark();}catch(error){console.error(error instanceof Error?error.message:'Benchmark failed');process.exitCode=1;}}
