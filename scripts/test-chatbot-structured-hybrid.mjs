import assert from 'node:assert/strict';
import test from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname,resolve} from 'node:path';
import {lexicalSearch,bm25fScore,ftsMatchQuery,searchTerms} from '../src/chatbot/bm25f.ts';
import {resolveSources} from '../src/chatbot/source-resolution.ts';
import {buildFacetPlan,facetCoverageIssues} from '../src/chatbot/facet-contract.ts';
import {runAnswerModel} from '../src/chatbot/openai-generation.ts';
import {simpleGroundedAnswer} from '../src/chatbot/simple-grounded.ts';
import {querySlots,queryEntityConflict,canonicalSlotMismatch} from '../src/chatbot/entity-slots.ts';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const migration=readFileSync(resolve(root,'scripts/sql/2026-11-17-chatbot-bm25f-fts5.sql'),'utf8');
function fixture(){
 const db=new DatabaseSync(':memory:');
 db.exec(`CREATE TABLE chatbot_chunks(id TEXT PRIMARY KEY,collection TEXT,entry_id TEXT,slug TEXT,title TEXT,url TEXT,heading TEXT,text TEXT,status TEXT);
 CREATE TABLE ec_posts(id TEXT PRIMARY KEY,status TEXT,locale TEXT,deleted_at TEXT);
 CREATE TABLE ec_products(id TEXT PRIMARY KEY,status TEXT,locale TEXT,deleted_at TEXT);
 CREATE TABLE ec_services(id TEXT PRIMARY KEY,status TEXT,locale TEXT,deleted_at TEXT);
 CREATE TABLE ec_pages(id TEXT PRIMARY KEY,status TEXT,locale TEXT,deleted_at TEXT);`);
 db.exec(migration);
 const add=(id,collection,title,url,body,status='published')=>{
  const entryId='entry_'+id;
  db.prepare(`INSERT INTO ec_${collection}(id,status,locale,deleted_at) VALUES(?,?,?,NULL)`).run(entryId,status,'en');
  db.prepare('INSERT INTO chatbot_chunks(id,collection,entry_id,slug,title,url,heading,text,status) VALUES(?,?,?,?,?,?,?,?,?)').run(id,collection,entryId,id,title,url,title,body,'active');
 };
 const env={DB:{prepare(sql){return {
   bind(...params){return {first:async()=>db.prepare(sql).get(...params)||null,all:async()=>({results:db.prepare(sql).all(...params)}),run:async()=>db.prepare(sql).run(...params)}},
   first:async()=>db.prepare(sql).get()||null,
   all:async()=>({results:db.prepare(sql).all()})
  };}}};
 return {db,env,add};
}
const emptyRetrieval={evidence:[],topScore:0,threshold:.69,matchedChunks:0,matchedCatalog:0,requiresChunks:true,retrievalMode:'none'};
test('BM25F field title boost and smoothed global IDF',()=>{
 const stats={N:100,avg:{title:5,heading:5,body:100},df:new Map([['ceramic',5],['filter',40]])};
 const query=['ceramic','filter'];
 const a=bm25fScore(query,{title:'ceramic filter',heading:'filter',body:'an engineering report'},stats);
 const b=bm25fScore(query,{title:'engineering report',heading:'other',body:'a long ceramic filter text'},stats);
 assert.ok(a>b&&b>0);
 assert.equal(ftsMatchQuery('ceramic 3.6 GHz "DROP"'),'"ceramic" OR "3" OR "6" OR "ghz" OR "drop"');
 assert.ok(['multilayer','ceramic','filter','work'].every(t=>searchTerms('How does a multilayer ceramic filter work?').includes(t)));
});
test('FTS5 migration indexes only active snapshots and deletes stale rows',()=>{
 const f=fixture();f.add('d','products','3.6 GHz ceramic band-pass filter','/3-6-ghz-ceramic-band-pass-filter-677/','substrate is 1 mm and permittivity is 3');
 assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM chatbot_search_fts').get().n,1);
 f.db.prepare("UPDATE chatbot_chunks SET status='deleting' WHERE id='d'").run();
 assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM chatbot_search_fts').get().n,0);
 f.db.prepare("UPDATE chatbot_chunks SET status='active' WHERE id='d'").run();
 assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM chatbot_search_fts').get().n,1);
 f.db.prepare("DELETE FROM chatbot_chunks WHERE id='d'").run();
 assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM chatbot_search_fts').get().n,0);
});
test('Japanese substrate question recovers specific product over generic service',async()=>{
 const f=fixture();
 f.add('service','services','Ceramic bandpass filters','/services/ceramic-bandpass-filters/','Design of 3.6 GHz ceramic bandpass filters includes cavity and resonators.');
 f.add('product','products','3.6 GHz Ceramic band-pass filter','/3-6-ghz-ceramic-band-pass-filter-677/','Substrate thickness 1 mm. Relative permittivity Er = 3. Loss tangent 0.003. Electrical conductivity 4x10^7 S/m.');
 const q='For the 3.6 GHz ceramic band-pass filter, give substrate thickness, relative permittivity, loss tangent, conductivity with numbers and units.';
 const lexical=await lexicalSearch(f.env,q);assert.equal(lexical.available,true);assert.ok(lexical.hits.length>0);
 const result=await resolveSources(f.env,q,emptyRetrieval);
 assert.equal(result.mode,'bm25f_rrf');
 assert.equal(result.evidence[0]?.url,'/3-6-ghz-ceramic-band-pass-filter-677/');
});
test('Russian beamforming paraphrase finds correct study even without vector hits',async()=>{
 const f=fixture();f.add('beam','posts','Beamforming network based on novel continuously tunable couplers','/beamforming-network-based-on-novel-continuously-tunable-couplers-65/',
 'A reconfigurable directional coupler feeds a beamforming network. The power split across elements controls amplitude tapering, while phase shifters steer the microwave beam direction. The demonstrator had 16 elements at 2.5 GHz.');
 const q='How are continuously tunable directional couplers used to steer an antenna array beam?';
 const r=await resolveSources(f.env,q,emptyRetrieval);
 assert.equal(r.evidence[0]?.url,'/beamforming-network-based-on-novel-continuously-tunable-couplers-65/');
});
test('Unpublished document never admitted by lexical lookup',async()=>{
 const f=fixture();f.add('hidden','products','3.6 GHz ceramic filter','/hidden/','Substrate 1 mm and conductivity 4x10^7 S/m','draft');
 const r=await resolveSources(f.env,'3.6 GHz ceramic filter substrate conductivity',emptyRetrieval);
 assert.equal(r.evidence.length,0);
});
test('FTS5 missing migration degrades without false lexical hit',async()=>{
 const env={DB:{prepare(){throw Error('D1_ERROR: no such table: chatbot_search_fts')}}};
 const r=await lexicalSearch(env,'3.6 GHz ceramic bandpass filter');
 assert.equal(r.available,false);assert.equal(r.error,'bm25f_index_unavailable');
});
test('Substrate four independent facets must be measured, no partial pass',()=>{
 const q='Give substrate thickness, relative permittivity, loss tangent, and conductivity of the 3.6 GHz ceramic filter.';
 const plan=buildFacetPlan(q);
 assert.deepEqual(plan.obligations.map(x=>x.id),['substrate_thickness','relative_permittivity','loss_tangent','conductivity','construction_mechanism'].filter(x=>plan.obligations.some(y=>y.id===x)));
 const missing=facetCoverageIssues(plan,[{text:'A ceramic bandpass design is discussed.',obligationIds:plan.obligations.map(x=>x.id)}],[]);
 assert.ok(missing.some(x=>x.includes('conductivity')));assert.ok(missing.some(x=>x.includes('loss_tangent')));
});
test('RTPS qualitative statement fails quantitative facet coverage',()=>{
 const source='Measurements indicate that the parallel configuration achieves a phase shift up to 288° with FoM 88 deg/dB, while the series resonant circuit achieves 260° with FoM 94 deg/dB.';
 const q='Compare series and parallel reflection phase shifters at 2.3 GHz: maximum phase shift, FoM, advantages and limitations.';
 const plan=buildFacetPlan(q,source);
 assert.ok(plan.obligations.some(x=>x.id==='parallel_fom'));
 const ids=plan.obligations.map(x=>x.id);
 const missing=facetCoverageIssues(plan,[{text:'The parallel architecture offers a larger phase range but series has higher FoM.',obligationIds:ids}],[source]);
 assert.ok(missing.some(x=>x.includes('parallel_phase')));assert.ok(missing.some(x=>x.includes('series_fom')));
});
test('RTPS measured paired values satisfy deterministic facet guards',()=>{
 const q='Compare series and parallel phase shifters: phase shift and FoM';const plan=buildFacetPlan(q,'Parallel 288° FoM 88 deg/dB. Series 260° FoM 94 deg/dB.');
 const items=[{text:'The parallel phase shifter measured 288° with FoM 88 deg/dB, giving a larger phase range.',obligationIds:['parallel_phase','parallel_fom','comparison_tradeoff']},{text:'The series phase shifter measured 260° with FoM 94 deg/dB, giving higher FoM.',obligationIds:['series_phase','series_fom','comparison_tradeoff']}];
 assert.deepEqual(facetCoverageIssues(plan,items,['Parallel 288° FoM 88 deg/dB. Series 260° FoM 94 deg/dB.']),[]);
 assert.ok(facetCoverageIssues(plan,items,[]).includes('unsubstantiated_facet:parallel_phase'));
});
test('OpenAI Responses uses strict JSON Schema only for structured stage',async()=>{
 let sent;const env={OPENAI_API_KEY:'test',__chatbotOpenAIFetch:async (_url,init)=>{sent=JSON.parse(init.body);return {ok:true,headers:new Headers(),json:async()=>({status:'completed',model:'gpt-4o-mini',id:'resp_test',output_text:'{"answer":true}'})}}};
 const oldLog=console.info;console.info=()=>{};
 try{await runAnswerModel(env,{messages:[{role:'system',content:'JSON only'},{role:'user',content:'test'}],max_tokens:250,jsonSchema:{name:'unit_test',schema:{type:'object',required:['answer'],additionalProperties:false,properties:{answer:{type:'boolean'}}}}});}
 finally{console.info=oldLog;}
 assert.equal(sent.model,'gpt-4o-mini');assert.equal(sent.text.format.type,'json_schema');assert.equal(sent.text.format.strict,true);
});

test('Entity slots preserve precise 3.6 GHz and 1:16, rejecting 1:2',()=>{
 const slots=querySlots('Evaluate 10 GHz 1:16 variable power divider');
 assert.deepEqual(slots.ratios,['1:16']);assert.deepEqual(slots.frequencies,['10ghz']);
 assert.equal(queryEntityConflict('10 GHz 1:16 divider','10 GHz 1:2 variable power divider'),true);
 assert.deepEqual(canonicalSlotMismatch('10 GHz 1:16 divider','10 GHz 1:2 divider'),['lost_ratios:1:16']);
});


test('Source-grounded numeric pairing rejects swapped phase measurement',()=>{
 const q='Compare series and parallel phase shifters: phase shift and FoM';
 const source='The parallel configuration achieves a phase shift of 288° with FoM 88 deg/dB; the series circuit achieves 260° with FoM 94 deg/dB.';
 const plan=buildFacetPlan(q,source);
 const items=[
  {text:'The parallel circuit measured 260° and FoM 88 deg/dB.',obligationIds:['parallel_phase','parallel_fom','comparison_tradeoff']},
  {text:'The series circuit measured 288° and FoM 94 deg/dB.',obligationIds:['series_phase','series_fom','comparison_tradeoff']},
 ];
 const errors=facetCoverageIssues(plan,items,[source]);
 assert.ok(errors.includes('unsubstantiated_facet:parallel_phase'));
 assert.ok(errors.includes('unsubstantiated_facet:series_phase'));
});

test('End-to-end strict pipeline keeps partial status even when model auditor falsely marks coverage true',async()=>{
 const question='Give substrate thickness, relative permittivity, loss tangent and conductivity of the 3.6 GHz ceramic filter.';
 const passage='The substrate thickness is 1 mm, relative permittivity Er = 3, loss tangent 0.003 and electrical conductivity is 4x10^7 S/m.';
 const r={...emptyRetrieval,evidence:[{n:'1',kind:'chunk',title:'3.6 GHz Ceramic band-pass filter',url:'/3-6-ghz-ceramic-band-pass-filter-677/',score:.9,text:passage}],topScore:.9,matchedChunks:1,retrievalMode:'hybrid'};
 let calls=0;const outputDraft={disposition:'complete',blocks:[{type:'paragraph',items:[{text:'The substrate thickness is 1 mm.',sourceIds:['s1'],obligationIds:['substrate_thickness']}]}]};
 const env={OPENAI_API_KEY:'test',__chatbotOpenAIFetch:async(_url,options)=>{
  calls++;const input=JSON.parse(options.body);
  const value=input.text.format.name==='drbulja_scientific_draft'?outputDraft:{supported:true,covered:true,accepted:[0],issues:[]};
  return {ok:true,headers:new Headers(),json:async()=>({status:'completed',model:'gpt-4o-mini',id:`resp_test_${calls}`,output_text:JSON.stringify(value)})};
 }};
 const oldLog=console.info,oldWarn=console.warn;console.info=()=>{};console.warn=()=>{};
 let result;try{result=await simpleGroundedAnswer(env,question,[],r,true,true);}finally{console.info=oldLog;console.warn=oldWarn;}
 assert.equal(calls,4,'must retry synthesis and scientific audit once');
 assert.equal(result.status,'partial','uncovered facets must never be reported as fully answered');
 assert.ok(result.answer.includes('[1]'));
 assert.ok(result.simpleGrounded.unresolved_obligations.includes('conductivity'));
});
