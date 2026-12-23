import assert from 'node:assert/strict';
import test from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import {semanticQueries,retrieveStructured} from '../src/chatbot/structured-retrieve.ts';
import {buildFacetPlan,facetCoverageIssues} from '../src/chatbot/facet-contract.ts';
import {querySlots,canonicalSlotMismatch} from '../src/chatbot/entity-slots.ts';
import {simpleGroundedAnswer} from '../src/chatbot/simple-grounded.ts';
import {runAnswerModel} from '../src/chatbot/openai-generation.ts';

function fixture(){
 const db=new DatabaseSync(':memory:');
 db.exec(`CREATE TABLE chatbot_settings(id INTEGER PRIMARY KEY,min_score REAL);
 INSERT INTO chatbot_settings(id,min_score) VALUES(1,0.69);
 CREATE TABLE chatbot_chunks(id TEXT PRIMARY KEY,collection TEXT,entry_id TEXT,title TEXT,url TEXT,heading TEXT,text TEXT,status TEXT);
 CREATE TABLE ec_posts(id TEXT PRIMARY KEY,status TEXT,locale TEXT,deleted_at TEXT);
 CREATE TABLE ec_pages(id TEXT PRIMARY KEY,status TEXT,locale TEXT,deleted_at TEXT);
 CREATE TABLE ec_products(id TEXT PRIMARY KEY,status TEXT,locale TEXT,deleted_at TEXT);
 CREATE TABLE ec_services(id TEXT PRIMARY KEY,status TEXT,locale TEXT,deleted_at TEXT);`);
 const queries=[],sqls=[];let response=()=>[];
 const add=(id,collection,title,url,text,status='published',chunkStatus='active')=>{
  db.prepare(`INSERT INTO ec_${collection}(id,status,locale,deleted_at) VALUES(?,?,?,NULL)`).run('entry_'+id,status,'en');
  db.prepare('INSERT INTO chatbot_chunks(id,collection,entry_id,title,url,heading,text,status) VALUES(?,?,?,?,?,?,?,?)').run(id,collection,'entry_'+id,title,url,title,text,chunkStatus);
 };
 const env={
  DB:{prepare(sql){sqls.push(sql);return {bind(...args){return {first:async()=>db.prepare(sql).get(...args)??null,all:async()=>({results:db.prepare(sql).all(...args)})};},first:async()=>db.prepare(sql).get()??null};}},
  AI:{run:async(_model,body)=>{queries.push(body.text[0]);return {data:[Array(1024).fill(queries.length-1)]};}},
  CHATBOT_VECTORS:{query:async(vector)=>({matches:response(vector[0],queries[vector[0]])})}
 };
 return {db,env,add,queries,sqls,setResponse(fn){response=fn}};
}
const hit=(id,score=.8)=>({id,score});
const noKeywordQueries=f=>assert.equal(f.sqls.some(s=>/\bLIKE\b|\bMATCH\b|\bfts5\b|chatbot_search_fts|\bbm25\b/i.test(s)),false,'only primary-key, publication and settings D1 lookups are allowed');

test('Vector-only semantic queries are bounded and never a keyword search',()=>{
 const queries=semanticQueries('How can continuously tunable directional couplers steer an antenna array beam?');
 assert.ok(queries.length>=2&&queries.length<=3);assert.ok(queries.some(x=>x.includes('beamforming antenna arrays')));
 assert.equal(semanticQueries('Give me the substrate thickness of a 3.6 GHz ceramic band-pass filter').length<=3,true);
});

test('3.6 GHz substrate question selects Vectorize-identified product over service without FTS/LIKE',async()=>{
 const f=fixture();
 f.add('srv','services','Ceramic bandpass filters','/services/ceramic-bandpass-filters/','Design of ceramic bandpass filters.');
 f.add('prd','products','3.6 GHz Ceramic band-pass filter','/3-6-ghz-ceramic-band-pass-filter-677/','Substrate thickness 1 mm, Er 3, loss tangent 0.003, conductivity 4x10^7 S/m.');
 f.setResponse(i=>i===0?[hit('srv',.89),hit('prd',.81)]:[hit('srv',.84),hit('prd',.82)]);
 const r=await retrieveStructured(f.env,'Give substrate thickness, relative permittivity, loss tangent and conductivity of the 3.6 GHz ceramic band-pass filter.');
 assert.equal(r.evidence[0].url,'/3-6-ghz-ceramic-band-pass-filter-677/');assert.equal(r.retrievalMode,'vector');noKeywordQueries(f);
});

test('Russian beamforming question can recover using alternate VECTOR query',async()=>{
 const f=fixture();f.add('beam','posts','Beamforming network based on novel continuously tunable couplers','/beamforming-network-based-on-novel-continuously-tunable-couplers-65/','Beamforming network uses reconfigurable couplers for amplitude tapering and phase shifters for beam steering.');
 f.setResponse(i=>i===0?[]:[hit('beam',.76)]);
 const r=await retrieveStructured(f.env,'How can continuously tunable directional couplers be used to steer an antenna array beam?');
 assert.equal(r.evidence[0].url,'/beamforming-network-based-on-novel-continuously-tunable-couplers-65/');assert.ok(f.queries.length>=2);noKeywordQueries(f);
});

test('Unpublished, deleted and inactive vector hits are not promoted',async()=>{
 const f=fixture();f.add('draft','posts','Beamforming antenna arrays','/draft/','Unpublished material.','draft');f.add('inactive','posts','Beamforming RF','/stale/','Stale snapshot.','published','deleting');
 f.setResponse(()=>[hit('draft',.96),hit('inactive',.98)]);
 const r=await retrieveStructured(f.env,'How do beamforming antenna arrays work?');
 assert.equal(r.evidence.length,0);assert.equal(r.status,undefined);noKeywordQueries(f);
});

test('Device frequency constraints block wrong SIW filter',async()=>{
 const f=fixture();f.add('a','products','52 GHz SIW filter','/52-ghz/','Bandpass 50.4 to 54.2 GHz.');f.add('b','products','49 GHz SIW filter','/49-ghz/','Bandpass 47.1 to 51.2 GHz.');
 f.setResponse(()=>[hit('a',.92),hit('b',.78)]);
 const r=await retrieveStructured(f.env,'What are the parameters for a 49 GHz SIW filter?');
 assert.equal(r.evidence[0]?.url,'/49-ghz/');noKeywordQueries(f);
});

test('No vectors means no lexical fallback and no invented evidence',async()=>{
 const f=fixture();f.add('a','products','3.6 GHz Ceramic filter','/product/','The substrate is 1 mm.');f.setResponse(()=>[]);
 const r=await retrieveStructured(f.env,'How thick is the 3.6 GHz ceramic filter substrate?');
 assert.equal(r.evidence.length,0);assert.equal(r.retrievalMode,'none');noKeywordQueries(f);
});

test('Missing Vectorize service fails closed, no SQL keyword recovery',async()=>{
 const f=fixture();f.add('a','posts','A publication','/post/','Research results.');f.env.CHATBOT_VECTORS.query=async()=>{throw Error('vector unavailable');};
 const warn=console.warn;console.warn=()=>{};
 try{const r=await retrieveStructured(f.env,'What are the experimental results?');assert.equal(r.evidence.length,0);}
 finally{console.warn=warn;}
 noKeywordQueries(f);
});

test('Four substrate facets are independent obligations',()=>{
 const plan=buildFacetPlan('Give substrate thickness, relative permittivity, loss tangent and conductivity of the 3.6 GHz ceramic filter.');
 assert.deepEqual(plan.obligations.filter(o=>o.id!=='construction_mechanism').map(o=>o.id),['substrate_thickness','relative_permittivity','loss_tangent','conductivity']);
 assert.ok(facetCoverageIssues(plan,[{text:'Substrate thickness is 1 mm.',obligationIds:plan.obligations.map(o=>o.id)}],[]).some(x=>x.includes('conductivity')));
});

test('Scientific measurement pairing catches swapped 288° and 260°',()=>{
 const text='Parallel configuration achieves 288° phase shift and FoM 88 deg/dB; series achieves 260° and FoM 94 deg/dB.';
 const plan=buildFacetPlan('Compare series and parallel phase shifters: maximum phase shift and FoM',text);
 const items=[{text:'Parallel achieves 260° and FoM 88 deg/dB.',obligationIds:['parallel_phase','parallel_fom']},{text:'Series achieves 288° and FoM 94 deg/dB.',obligationIds:['series_phase','series_fom']}];
 assert.ok(facetCoverageIssues(plan,items,[text]).some(x=>x.includes('parallel_phase')));
});

test('The canonical translation may not alter numeric identities and ratios',()=>{
 assert.deepEqual(querySlots('10 GHz 1:16 power divider').ratios,['1:16']);
 assert.deepEqual(canonicalSlotMismatch('10 GHz 1:16 power divider','10 GHz 1:2 power divider'),['lost_ratios:1:16']);
});

test('Structured scientific generation still uses strict OpenAI JSON Schema',async()=>{
 let sent;const env={OPENAI_API_KEY:'test',__chatbotOpenAIFetch:async(_url,init)=>{sent=JSON.parse(init.body);return {ok:true,headers:new Headers(),json:async()=>({status:'completed',model:'gpt-4o-mini',id:'resp_test',output_text:'{"answer":true}'})}}};
 const oldLog=console.info;console.info=()=>{};
 try{await runAnswerModel(env,{messages:[{role:'system',content:'JSON only'},{role:'user',content:'test'}],max_tokens:200,jsonSchema:{name:'unit_test',schema:{type:'object',additionalProperties:false,required:['answer'],properties:{answer:{type:'boolean'}}}}});}
 finally{console.info=oldLog;}
 assert.equal(sent.model,'gpt-4o-mini');assert.equal(sent.text.format.type,'json_schema');assert.equal(sent.text.format.strict,true);
});

test('Strict pipeline returns partial for missing facets even if auditor claims complete',async()=>{
 const question='Give substrate thickness, relative permittivity, loss tangent and conductivity of the 3.6 GHz ceramic filter.';
 const r={evidence:[{n:'1',kind:'chunk',title:'3.6 GHz ceramic filter',url:'/product/',text:'The substrate thickness is 1 mm, relative permittivity is 3, loss tangent 0.003 and conductivity 4x10^7 S/m.',score:.83}],topScore:.83,threshold:.69,matchedChunks:1,matchedCatalog:0,requiresChunks:true,retrievalMode:'vector'};
 let calls=0;const env={OPENAI_API_KEY:'test',__chatbotOpenAIFetch:async(_url,init)=>{calls++;const input=JSON.parse(init.body);const value=input.text.format.name==='drbulja_scientific_draft'?{disposition:'complete',blocks:[{type:'paragraph',items:[{text:'The substrate thickness is 1 mm.',sourceIds:['s1'],obligationIds:['substrate_thickness']}]}]}:{supported:true,covered:true,accepted:[0],issues:[]};return {ok:true,headers:new Headers(),json:async()=>({status:'completed',model:'gpt-4o-mini',id:'resp_mock_'+calls,output_text:JSON.stringify(value)})};}};
 const info=console.info,warn=console.warn;console.info=()=>{};console.warn=()=>{};
 let response;try{response=await simpleGroundedAnswer(env,question,[],r,true,true);}finally{console.info=info;console.warn=warn;}
 assert.equal(calls,4);assert.equal(response.status,'partial');assert.ok(response.simpleGrounded.unresolved_obligations.includes('conductivity'));
});
