// Explicitly enabled staging-only benchmark. Sends only approved public RF benchmark questions.
import {readFileSync,writeFileSync} from 'node:fs';
const [base,input,output]=process.argv.slice(2);const token=process.env.PLATFORM_ADMIN_SECRET;if(!base||!input||!output||!token||token.length<32)throw Error('Usage: PLATFORM_ADMIN_SECRET=... node scripts/benchmark-rag-parity-v4.mjs <HTTPS staging worker URL> <public replay JSON> <output JSON>');const u=new URL(base);if(u.protocol!=='https:'||!u.hostname.includes('staging')||u.username||u.password||u.pathname!=='/'||u.search||u.hash)throw Error('Staging URL required');
const data=JSON.parse(readFileSync(input));if(!Array.isArray(data.cases)||data.cases.length>30)throw Error('Up to 30 public benchmark cases only');const rows=[];for(const c of data.cases){const r=await fetch(new URL('/v1/admin',u),{method:'POST',headers:{authorization:`Bearer ${token}`,'content-type':'application/json',...(process.env.CF_ACCESS_JWT?{'cf-access-jwt-assertion':process.env.CF_ACCESS_JWT}:{})},body:JSON.stringify({tenant:'drbulja',op:'benchmarkParity',question:c.question}),signal:AbortSignal.timeout(300000),redirect:'error'});if (!r.ok) {
    throw Error(
        'Benchmark HTTP ' + r.status +
        ' | Case: ' + c.case_id +
        ' | Response: ' + await r.text()
    );
};rows.push({id:c.case_id,question:c.question,...await r.json()});writeFileSync(output,JSON.stringify({notice:'Answer-quality parity requires independent RF review with identical model/config and verified corpus. This records paired outputs, elapsed time and usage, not a quality verdict.',rows},null,2));console.log('Completed',rows.length,'/',data.cases.length);}
