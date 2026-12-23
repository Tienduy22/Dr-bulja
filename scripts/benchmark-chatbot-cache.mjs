// Explicitly opt in. Synthetic prompt ONLY; never send actual customer data.
import {randomUUID} from 'node:crypto';
const {CHATBOT_AI_GATEWAY_ACCOUNT:account,CHATBOT_AI_GATEWAY_ID:gateway,CHATBOT_AI_GATEWAY_TOKEN:cfToken,OPENAI_API_KEY:key}=process.env;
if(!process.argv.includes('--run')||!key||!/^[a-f0-9]{32}$/i.test(account??'')||!/^[a-z0-9_-]{1,64}$/i.test(gateway??''))throw Error('Set the gateway account, ID, OpenAI key, optional gateway token and pass --run. This incurs API usage.');
const url=`https://gateway.ai.cloudflare.com/v1/${account}/${gateway}/openai/responses`;
const body=JSON.stringify({model:'gpt-4o-mini',store:false,input:`Synthetic cache benchmark ${randomUUID()}. Explain what RF stands for in one short sentence.`,max_output_tokens:128});
const headers={'content-type':'application/json',authorization:`Bearer ${key}`,'cf-aig-collect-log-payload':'false','cf-aig-max-attempts':'1','cf-aig-cache-ttl':'120',...(cfToken?{'cf-aig-authorization':`Bearer ${cfToken}`}:{})};
const results=[];
for(let i=0;i<5;i++){
 const start=performance.now();const r=await fetch(url,{method:'POST',headers,body,signal:AbortSignal.timeout(45000)});const json=await r.json();if(!r.ok)throw Error(`Gateway HTTP ${r.status}`);
 results.push({attempt:i+1,latency_ms:Math.round(performance.now()-start),cache_status:r.headers.get('cf-aig-cache-status')??'UNKNOWN',reported_input_tokens:json.usage?.input_tokens??null,reported_output_tokens:json.usage?.output_tokens??null});
}
console.table(results);console.log('Only confirmed HIT bypasses provider generation. Cached response may repeat the original usage object; do not sum it as newly billed tokens. Compare provider and Gateway billing for actual savings.');
