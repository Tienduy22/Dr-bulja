import test from 'node:test';
import assert from 'node:assert/strict';
import {buildFacetPlan,facetCoverageIssues} from '../src/chatbot/facet-contract.ts';
import {scopedAbsenceAnswer} from '../src/chatbot/source-absence.ts';
import {simpleGroundedAnswer} from '../src/chatbot/simple-grounded.ts';
import {presentInQuestionLanguage} from '../src/chatbot/multilingual.ts';

const source='The substrate thickness is 1 mm. The relative permittivity is 3. The loss tangent is 0.003. The conductivity is 4×10^7 S/m.';
const retrieval={evidence:[{n:'1',kind:'chunk',title:'3.6 GHz Ceramic band-pass filter',url:'/3-6-ghz/',text:source,score:.83}],topScore:.83,threshold:.69,matchedChunks:1,matchedCatalog:0,requiresChunks:true,retrievalMode:'vector'};
function mockAI(steps){const requests=[];return {requests,env:{OPENAI_API_KEY:'test',__chatbotOpenAIFetch:async(_url,options)=>{const payload=JSON.parse(options.body);requests.push(payload);const reply=steps.shift();if(!reply)throw Error('too many model calls');const val=typeof reply==='function'?reply(payload):reply;return {ok:true,headers:new Headers(),json:async()=>({status:'completed',model:'gpt-4o-mini',id:'resp_test',output_text:JSON.stringify(val)})};}}};}
const claim=(text,id)=>({text,sourceIds:['s1'],obligationIds:[id]});
const draft=(items,disposition='partial')=>({disposition,blocks:[{type:'paragraph',items}]});
const verdict=(accepted,covered)=>({supported:true,covered,accepted,issues:[]});

test('causal thickness question creates NO numerical thickness obligation or irrelevant evaluation method',()=>{
 const p=buildFacetPlan('How does increasing substrate thickness affect bandwidth, surface waves and radiation pattern?');
 assert.equal(p.obligations.some(o=>o.id==='substrate_thickness'),false);
 assert.equal(p.obligations.some(o=>o.id==='evaluation_results'),false);
 assert.deepEqual(p.obligations.map(x=>x.id),['causal_thickness','bandwidth_effect','surface_waves_effect','radiation_pattern_effect']);
});
test('measured ratio does not create request for entire evaluation methodology or simulations',()=>{
 const p=buildFacetPlan('How does the 10 GHz power divider operate? Give its measured power splitting ratio.');
 assert.equal(p.obligations.some(o=>o.id==='evaluation_results'),false);
});
test('explicit how-was-it-evaluated request does create method obligation',()=>{
 const p=buildFacetPlan('How was the 10 GHz power divider evaluated, and what were the simulation and measurement results?');
 assert.ok(p.obligations.some(o=>o.id==='evaluation_results'));
});
test('numeric specs are asked independently when the question lists dimensions, passband and both losses',()=>{
 const p=buildFacetPlan('Describe the 46 GHz filter: dimensions, passband, insertion loss and return loss. Give numbers with units.');
 for(const id of ['spec_passband','spec_insertion_loss','spec_return_loss','spec_dimensions'])assert.ok(p.obligations.some(o=>o.id===id),id);
});
test('scope-limited negative answer works when user explicitly allows unreported measurement',()=>{
 const q="What is the exact experimentally measured radiation efficiency, in percent, of the 49 GHz SIW bandpass filter? Provide a source or clearly explain if the website does not report it.";
 const list=[{id:'s1',title:'49 GHz SIW Bandpass filter',url:'/49-ghz/',text:'Passband 47.1–51.2 GHz, insertion loss below 2 dB, return loss >20 dB.'}];
 const absence=scopedAbsenceAnswer(q,list);
 assert.ok(absence);assert.match(absence.text,/retrieved/i);assert.match(absence.text,/does not report/i);
 assert.equal(scopedAbsenceAnswer(q,[{...list[0],text:'Radiation efficiency is 75%.'}]),null);
 assert.equal(scopedAbsenceAnswer('What is the radiation efficiency?',list),null);
});
test('absence mode returns source-cited answer WITHOUT model generation and avoids site-wide claim',async()=>{
 const q="What is the exact experimentally measured radiation efficiency, in percent, of the 49 GHz SIW bandpass filter? Provide the value or clearly explain if the website does not report it.";
 const r={...retrieval,evidence:[{...retrieval.evidence[0],title:'49 GHz SIW bandpass filter',url:'/49-ghz/',text:'Passband 47.1–51.2 GHz. Insertion loss is less than 2 dB.'}]};
 const result=await simpleGroundedAnswer({OPENAI_API_KEY:'missing'},q,[],r,true,true);
 assert.equal(result.status,'answered');assert.equal(result.simpleGrounded.phase,'source_scoped_absence');assert.match(result.answer,/\[1\]/);assert.equal(result.sources[0].url,'/49-ghz/');
});
test('retains audited facts during selective repair rather than dropping first-pass measurements',async()=>{
 const q='Give the substrate thickness, relative permittivity, loss tangent and conductivity of the 3.6 GHz ceramic filter.';
 const first=draft([claim('Substrate thickness is 1 mm.','substrate_thickness'),claim('Relative permittivity is 3.','relative_permittivity')]);
 const second=draft([claim('Loss tangent is 0.003.','loss_tangent'),claim('Conductivity is 4×10^7 S/m.','conductivity')]);
 const {env,requests}=mockAI([first,verdict([0,1],false),second,verdict([0,1],false)]);
 const oldInfo=console.info;console.info=()=>{};
 try{
  const out=await simpleGroundedAnswer(env,q,[],retrieval,true,true);
  assert.equal(out.status,'answered',JSON.stringify(out.simpleGrounded));
  assert.match(out.answer,/1 mm/);assert.match(out.answer,/0\.003/);assert.match(out.answer,/4×10\^7/);
  assert.deepEqual(out.simpleGrounded.unresolved_obligations,[]);
  assert.equal(out.simpleGrounded.accepted_claim_count,4);
  const secondCall=JSON.parse(requests[2].input[0].content);
  assert.equal(secondCall.alreadyVerifiedClaims.length,2);
  assert.equal(secondCall.remainingObligations.length,2);
 }finally{console.info=oldInfo;}
});
test('invalid second-pass value cannot displace an earlier validated fact',async()=>{
 const q='Give the substrate thickness, relative permittivity, loss tangent and conductivity of the 3.6 GHz ceramic filter.';
 const first=draft([claim('Substrate thickness is 1 mm.','substrate_thickness'),claim('Relative permittivity is 3.','relative_permittivity')]);
 const second=draft([claim('Loss tangent is 9.999.','loss_tangent'),claim('Conductivity is 4×10^7 S/m.','conductivity')]);
 const {env}=mockAI([first,verdict([0,1],false),second,verdict([0,1],false)]);
 const oldInfo=console.info;console.info=()=>{};
 try{const out=await simpleGroundedAnswer(env,q,[],retrieval,true,true);
  assert.notEqual(out.status,'answered');assert.match(out.answer,/1 mm/);
  assert.ok(out.simpleGrounded.unresolved_obligations.includes('loss_tangent'));
 }finally{console.info=oldInfo;}
});
test('translation uses schema-bound output and audit; fallback preserves only verified source links',async()=>{
 const response={answer:'Substrate thickness is 1 mm. [1]',sources:[{n:'1',url:'/3-6-ghz/',title:'3.6 GHz filter'}],status:'answered',topScore:.8};
 const {env,requests}=mockAI(Array.from({length:3},()=>({lines:['wrong']})));
 const result=await presentInQuestionLanguage(env,response,{code:'vi',name:'Vietnamese',englishQuestion:'What is thickness?',detector:'model'},true);
 assert.equal(result.status,'generation_failed');assert.deepEqual(result.sources,response.sources);assert.equal(result.language.translation,'rejected');
 assert.equal(requests[0].text.format.type,'json_schema');
});

test('Admin diagnostic UI cannot render before authenticated Preview Mode',async()=>{
 const {readFileSync}=await import('node:fs');
 const widget=readFileSync(new URL('../src/site/shell/ChatWidget.astro',import.meta.url),'utf8');
 assert.match(widget,/if\(previewMode&&data\.diagnostic\)/);
 assert.match(widget,/code\.textContent=JSON\.stringify\(data\.diagnostic/);
 assert.doesNotMatch(widget,/innerHTML\s*=\s*JSON\.stringify/);
});
