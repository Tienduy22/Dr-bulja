import test from 'node:test';
import assert from 'node:assert/strict';
import {ANSWER_MODEL,EMBED_MODEL,embed} from '../src/chatbot/shared.ts';
import {runAnswerModel} from '../src/chatbot/openai-generation.ts';
import {simpleGroundedAnswer} from '../src/chatbot/simple-grounded.ts';

function responses(...texts){
 const requests=[];
 const env={OPENAI_API_KEY:'test-secret-not-real',AI:{async run(model){assert.equal(model,EMBED_MODEL,'Only BGE-M3 is allowed through Workers AI');return {data:[Array(1024).fill(.1)]};}},
  async __chatbotOpenAIFetch(url,init){
   const request=JSON.parse(init.body);requests.push({url,init,request});
   const next=texts.shift();
   return new Response(JSON.stringify({status:'completed',output:[{type:'message',content:[{type:'output_text',text:next??''}]}]}),{status:200,headers:{'Content-Type':'application/json'}});
  }
 };
 return {env,requests};
}
const question='How can a thin-film microstrip line measure complex dielectric permittivity?';
const text='The multilayer thin-film microstrip line can be mapped to an equivalent parallel plate waveguide to extract complex dielectric permittivity.';
const evidence=[{n:'1',url:'/multilayer-test/',title:'Thin-film microstrip line',kind:'chunk',score:.88,text}];
const retrieval={evidence,topScore:.88,threshold:.69,matchedChunks:1,matchedCatalog:0,requiresChunks:true,retrievalMode:'hybrid'};
const draft={disposition:'complete',blocks:[{type:'paragraph',items:[{text:'The method maps the multilayer thin-film microstrip line to an equivalent parallel-plate waveguide to estimate complex permittivity.',sourceIds:['s1'],obligationIds:['main']}]}]};
const audit={supported:true,covered:true,accepted:[0],issues:[]};

test('generation uses OpenAI Responses GPT-4o mini without Cloudflare Llama',async()=>{
 const {env,requests}=responses('A clear answer.');
 // A leftover GPT-5 environment knob must not leak into GPT-4o mini requests.
 env.CHATBOT_OPENAI_REASONING_EFFORT='high';
 assert.equal(ANSWER_MODEL,'gpt-4o-mini');
 const result=await runAnswerModel(env,{messages:[{role:'system',content:'You are an expert.'},{role:'user',content:'Explain RF.'}],max_tokens:500,temperature:0.1});
 assert.equal(result.response,'A clear answer.');
 assert.equal(requests.length,1);
 const {url,init,request}=requests[0];
 assert.equal(url,'https://api.openai.com/v1/responses');
 assert.equal(init.method,'POST');
 assert.equal(init.headers.Authorization,'Bearer test-secret-not-real');
 assert.equal(request.model,'gpt-4o-mini');
 assert.equal(request.store,false);
 assert.equal('reasoning' in request,false);
 assert.equal(request.max_output_tokens,512);
 assert.equal(request.instructions,'You are an expert.');
 assert.deepEqual(request.input,[{role:'user',content:'Explain RF.'}]);
 assert.equal('temperature' in request,false);
});

test('missing key fails closed instead of falling back to Workers AI Llama',async()=>{
 const env={AI:{run(){throw Error('Worker model must never be called')}}};
 await assert.rejects(runAnswerModel(env,{messages:[{role:'user',content:'hello'}]}),/OPENAI_API_KEY/);
});

test('OpenAI response incomplete or refused is never passed off as an answer',async()=>{
 const env={OPENAI_API_KEY:'unit-test',async __chatbotOpenAIFetch(){return new Response(JSON.stringify({status:'incomplete',incomplete_details:{reason:'max_output_tokens'},output:[]}));}};
 await assert.rejects(runAnswerModel(env,{messages:[{role:'user',content:'Test'}]}),/incomplete/);
 const env2={OPENAI_API_KEY:'unit-test',async __chatbotOpenAIFetch(){return new Response(JSON.stringify({status:'completed',output:[{content:[{type:'refusal',refusal:'No'}]}]}));}};
 await assert.rejects(runAnswerModel(env2,{messages:[{role:'user',content:'Test'}]}),/declined/);
});

test('OpenAI errors do not reveal response payload or secret',async()=>{
 const env={OPENAI_API_KEY:'unit-test-secret',async __chatbotOpenAIFetch(){return new Response('{"error":"Sensitive"}',{status:429});}};
 await assert.rejects(runAnswerModel(env,{messages:[{role:'user',content:'Hi'}]}),err=>{
  assert.match(err.message,/429/);assert.doesNotMatch(err.message,/Sensitive|unit-test-secret/);return true;
 });
});

test('BGE-M3 retrieval embedding remains on Cloudflare Workers AI and keeps 1024 dims',async()=>{
 const {env,requests}=responses();const v=await embed(env,'test');assert.equal(v.length,1024);assert.equal(requests.length,0);
});

test('restored v3 pipeline synthesizes and audits via GPT-4o mini with citations',async()=>{
 const {env,requests}=responses(JSON.stringify(draft),JSON.stringify(audit));
 const out=await simpleGroundedAnswer(env,question,[],retrieval,true);
 assert.equal(out.status,'answered');assert.equal(out.simpleGrounded.architecture_revision,'evidence_pipeline_b');
 assert.equal(out.simpleGrounded.phase,'accepted');
 assert.equal(out.sources[0].url,'/multilayer-test/');
 assert.match(out.answer,/\[1\]/);assert.equal(requests.length,2);
 assert.ok(requests.every(x=>x.request.model==='gpt-4o-mini'));
});
