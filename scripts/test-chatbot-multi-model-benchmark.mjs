import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {
 BENCHMARK_MODELS,BENCHMARK_SCHEMA,startBenchmark,processNextBenchmark,benchmarkStatus,benchmarkResults,
 snapshotFromVector,inspectBenchmarkAnswer,benchmarkPrompt,compareModel,benchmarkRunId,
} from '../src/chatbot/multi-model-benchmark.ts';
import {SEMANTIC_CASES} from '../src/chatbot/semantic.ts';
import {readFileSync} from 'node:fs';

function adapter(db){
 const prepare=sql=>({
  bind(...args){return {
   run:async()=>{const info=db.prepare(sql).run(...args);return {meta:{changes:info.changes}}},
   first:async()=>db.prepare(sql).get(...args)??null,
   all:async()=>({results:db.prepare(sql).all(...args)}),
  }},
  run:async()=>{const info=db.prepare(sql).run();return {meta:{changes:info.changes}}},
  first:async()=>db.prepare(sql).get()??null,
  all:async()=>({results:db.prepare(sql).all()}),
 });
 return {prepare,batch:async stmts=>{
  db.exec('BEGIN');try{const rows=[];for(const stmt of stmts)rows.push(await stmt.run());db.exec('COMMIT');return rows}
  catch(e){db.exec('ROLLBACK');throw e}
 }};
}
function fakeResponse(body,status=200){return new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json'}})}

const vectorExample={evidence:[{n:'1',title:'Dr Bulja published RF research',url:'/reference-1/',text:'Published research mentions microstrip antennas.',score:.82,kind:'chunk'}],retrievalMode:'vector',topScore:.82,threshold:.69,resolution:{mode:'vector_only',reason:'published_vector_documents',queries:1,vectorMatches:1,candidateDocuments:1,selected:['/reference-1/'],filteredByEntity:0,noLexicalSearch:true}};

test('model list fixed at three actual provider model IDs; all 20 Word questions preserved',()=>{
 assert.equal(BENCHMARK_MODELS.length,3);
 assert.deepEqual(BENCHMARK_MODELS.map(x=>x.key),['gemini','workers','openai']);
 assert.equal(BENCHMARK_MODELS[0].model,'gemini-3.1-flash-lite');
 assert.equal(BENCHMARK_MODELS[1].model,'@cf/meta/llama-3.3-70b-instruct-fp8-fast');
 assert.equal(BENCHMARK_MODELS[2].model,'gpt-4o-mini');
 assert.equal(SEMANTIC_CASES.length,20);
 assert.ok(SEMANTIC_CASES[0].question.includes('small telecom equipment company'));
 assert.ok(SEMANTIC_CASES[19].question.includes('confidential'));
});

test('isolated schema SQL file stays equal to schema code',()=>{
 const sql=readFileSync(new URL('./sql/2026-11-19-chatbot-multi-model-benchmark.sql',import.meta.url),'utf8');
 const db=new DatabaseSync(':memory:');
 db.exec(sql);for(const stmt of BENCHMARK_SCHEMA)db.exec(stmt);
 const tables=db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'chatbot_benchmark_%'").all().map(x=>x.name);
 assert.equal(tables.length,3);
 db.close();
});

test('shared Vector-only evidence, citation mapping and forbidden hybrid guard',()=>{
 const snapshot=snapshotFromVector(vectorExample);
 assert.equal(snapshot.evidence.length,1);
 assert.equal(snapshot.retrieval_mode,'vector_only');
 const {system,user}=benchmarkPrompt('What have you measured?',snapshot);
 assert.match(system,/published/);assert.match(user,/\[1\]/);
 assert.equal(inspectBenchmarkAnswer('Research [1].',snapshot).valid,true);
 assert.equal(inspectBenchmarkAnswer('Invented [7].',snapshot).valid,false);
 assert.throws(()=>snapshotFromVector({...vectorExample,retrievalMode:'hybrid'}),/only accepts Vectorize/);
 assert.throws(()=>snapshotFromVector({...vectorExample,resolution:{mode:'hybrid'}}),/Non-vector/);
});

test('three provider payloads use identical evidence, parse responses, never leak key to errors',async()=>{
 const seen=[];
 const snapshot=snapshotFromVector(vectorExample);
 const env={OPENAI_API_KEY:'TEST_OPENAI_SUPERSECRET',GEMINI_API_KEY:'TEST_GEMINI_SUPERSECRET',
  AI:{run:async(model,body)=>{seen.push(['workers',model,body]);return {response:'Workers answer [1].',usage:{prompt_tokens:32,completion_tokens:7}}}},
  __benchmarkFetch:async(url,options)=>{
   seen.push([url.includes('googleapis')?'gemini':'openai',url,JSON.parse(options.body)]);
   if(url.includes('googleapis'))return fakeResponse({candidates:[{content:{parts:[{text:'Gemini answer [1].'}]}}],usageMetadata:{promptTokenCount:100,candidatesTokenCount:8}});
   return fakeResponse({status:'completed',output:[{content:[{type:'output_text',text:'OpenAI answer [1].'}]}],usage:{input_tokens:110,output_tokens:12}});
  },
 };
 const outputs=await Promise.all(BENCHMARK_MODELS.map(x=>compareModel(env,x.key,'Question?',snapshot)));
 assert.deepEqual(outputs.map(x=>x.status),['answered','answered','answered']);
 assert.ok(outputs.every(x=>x.citation_valid===1));
 assert.equal(seen.length,3);
 assert.ok(seen.every(x=>JSON.stringify(x[2]).includes('/reference-1/')));
 assert.equal((seen.find(x=>x[0]==='openai'))[2].model,'gpt-4o-mini');
 const geminiConfig=(seen.find(x=>x[0]==='gemini'))[2].generationConfig;
 assert.equal(geminiConfig.temperature,undefined);
 assert.equal(geminiConfig.maxOutputTokens,4096);
 assert.equal(geminiConfig.thinkingConfig.thinkingLevel,'MINIMAL');
 assert.equal((seen.find(x=>x[0]==='workers'))[1],'@cf/meta/llama-3.3-70b-instruct-fp8-fast');
});

test('D1 run creation persists 20 cases x 3 model rows and status, safe ID validation',async()=>{
 const sqlite=new DatabaseSync(':memory:');const DB=adapter(sqlite);
 const created=await startBenchmark({DB});
 assert.equal(created.total_answers,60);
 assert.equal(benchmarkRunId(created.run_id),true);
 assert.equal(benchmarkRunId('DROP TABLE'),false);
 assert.equal(sqlite.prepare('SELECT COUNT(*) c FROM chatbot_benchmark_cases').get().c,20);
 assert.equal(sqlite.prepare('SELECT COUNT(*) c FROM chatbot_benchmark_answers').get().c,60);
 const before=await benchmarkStatus({DB},created.run_id);
 assert.equal(before.status,'running');assert.equal(before.answer_counts.pending,60);
 const result=await benchmarkResults({DB},created.run_id);
 assert.equal(result.results.length,60);
 assert.equal(result.results[0].question,SEMANTIC_CASES[0].question);
 sqlite.close();
});

test('end-to-end Admin step: Vectorize once for case, same snapshot for all 3, persistent results',async()=>{
 const sqlite=new DatabaseSync(':memory:');const DB=adapter(sqlite);
 sqlite.exec(`CREATE TABLE chatbot_settings(id INTEGER PRIMARY KEY,min_score REAL);
 INSERT INTO chatbot_settings VALUES(1,.69);
 CREATE TABLE chatbot_chunks(id TEXT PRIMARY KEY,collection TEXT,entry_id TEXT,title TEXT,url TEXT,heading TEXT,text TEXT,status TEXT);
 CREATE TABLE ec_posts(id TEXT PRIMARY KEY,status TEXT,locale TEXT,deleted_at TEXT);
 INSERT INTO ec_posts VALUES('post-1','published','en',NULL);
 INSERT INTO chatbot_chunks VALUES('vector-chunk-1','posts','post-1','RF Design and Prototyping','/research/rf-design/','',
 'Engineering design case study about RF components, manufacturing and antenna prototyping. Measured performance is reported for selected published examples.','active');`);
 const count={embeddings:0,vectorQueries:0,workerAnswers:0,geminiAnswers:0,openaiAnswers:0};
 const env={DB,GEMINI_API_KEY:'FAKE_GEMINI',OPENAI_API_KEY:'FAKE_OPENAI',
  CHATBOT_VECTORS:{query:async()=>{count.vectorQueries++;return {matches:[{id:'vector-chunk-1',score:.91}]}}},
  AI:{run:async(model)=>{
   if(model==='@cf/baai/bge-m3'){count.embeddings++;return {data:[Array.from({length:1024},()=>0)]}}
   count.workerAnswers++;return {response:'According to the research [1], that claim needs verification.'};
  }},
  __benchmarkFetch:async(url)=>{
   if(url.includes('googleapis')){count.geminiAnswers++;return fakeResponse({candidates:[{content:{parts:[{text:'Research is relevant but commercial services need verification [1].'}]}}]})}
   count.openaiAnswers++;return fakeResponse({output:[{content:[{type:'output_text',text:'Published RF research exists [1], but no contract terms are guaranteed.'}]}]});
  },
 };
 const started=await startBenchmark(env);
 const first=await processNextBenchmark(env,started.run_id);
 assert.equal(first.status,'complete');assert.equal(first.case_id,0);
 assert.equal(count.vectorQueries,count.embeddings);
 assert.ok(count.vectorQueries>=1&&count.vectorQueries<=3);
 assert.equal(count.workerAnswers,1);assert.equal(count.geminiAnswers,1);assert.equal(count.openaiAnswers,1);
 const fetched=await benchmarkResults(env,started.run_id);
 const rows=fetched.results.filter(x=>x.case_id===0);
 assert.deepEqual(rows.map(x=>x.status),['answered','answered','answered']);
 assert.ok(rows.every(x=>x.citation_valid));
 assert.deepEqual(rows.map(x=>x.evidence[0].url),['/research/rf-design/','/research/rf-design/','/research/rf-design/']);
 assert.equal(fetched.completed_cases,1);
 const reused=await env.DB.prepare('SELECT evidence_json FROM chatbot_benchmark_cases WHERE run_id=? AND case_id=0').bind(started.run_id).first();
 assert.equal(JSON.parse(reused.evidence_json).evidence.length,1);
 sqlite.close();
});

test('zero Vectorize matches: zero generation calls and 3 explicit no_evidence statuses',async()=>{
 const sqlite=new DatabaseSync(':memory:');const DB=adapter(sqlite);
 sqlite.exec('CREATE TABLE chatbot_settings(id INTEGER PRIMARY KEY,min_score REAL);INSERT INTO chatbot_settings VALUES(1,.69);');
 let calls=0;
 const env={DB,CHATBOT_VECTORS:{query:async()=>({matches:[]})},AI:{run:async()=>({data:[Array.from({length:1024},()=>0)]})},__benchmarkFetch:async()=>{calls++;throw Error('should not call providers')}};
 const run=await startBenchmark(env);
 const out=await processNextBenchmark(env,run.run_id);
 assert.equal(out.status,'complete');
 assert.equal(calls,0);
 const results=await benchmarkResults(env,run.run_id);
 assert.deepEqual(results.results.filter(x=>x.case_id===0).map(x=>x.status),['no_evidence','no_evidence','no_evidence']);
 sqlite.close();
});

test('one benchmark run completes all 20 questions and retains 60 model outcomes in D1',async()=>{
 const sqlite=new DatabaseSync(':memory:');const DB=adapter(sqlite);
 sqlite.exec(`CREATE TABLE chatbot_settings(id INTEGER PRIMARY KEY,min_score REAL);
  INSERT INTO chatbot_settings VALUES(1,.69);
  CREATE TABLE chatbot_chunks(id TEXT PRIMARY KEY,collection TEXT,entry_id TEXT,title TEXT,url TEXT,heading TEXT,text TEXT,status TEXT);
  CREATE TABLE ec_posts(id TEXT PRIMARY KEY,status TEXT,locale TEXT,deleted_at TEXT);
  INSERT INTO ec_posts VALUES('test-post','published','en',NULL);
  INSERT INTO chatbot_chunks VALUES('test-vector','posts','test-post','RF filters and antennas','/research/rf/','',
  'Published RF filter and antenna research with measurements, design tradeoffs and experimental testing.','active');`);
 const env={DB,GEMINI_API_KEY:'test-only',OPENAI_API_KEY:'test-only',
  CHATBOT_VECTORS:{query:async()=>({matches:[{id:'test-vector',score:.86}]})},
  AI:{run:async(model)=>model==='@cf/baai/bge-m3'?{data:[Array(1024).fill(0)]}:{response:'Published evidence [1].'}},
  __benchmarkFetch:async(url)=>url.includes('googleapis')?
   fakeResponse({candidates:[{content:{parts:[{text:'Published evidence [1].'}]}}]}):
   fakeResponse({output:[{content:[{type:'output_text',text:'Published evidence [1].'}]}]}),
 };
 const created=await startBenchmark(env);
 for(let i=0;i<20;i++){
  const next=await processNextBenchmark(env,created.run_id);
  assert.equal(next.case_id,i);
  assert.equal(next.status,'complete');
 }
 const state=await benchmarkStatus(env,created.run_id);
 assert.equal(state.status,'complete');
 assert.equal(state.completed_cases,20);
 const results=await benchmarkResults(env,created.run_id);
 assert.equal(results.results.length,60);
 assert.equal(results.results.filter(r=>r.status==='pending').length,0);
 assert.equal(new Set(results.results.map(r=>r.case_id)).size,20);
 assert.ok(results.results.every(r=>['answered','no_evidence','error'].includes(r.status)));
 const again=await startBenchmark(env);
 assert.notEqual(again.run_id,created.run_id);
 sqlite.close();
});

test('provider failures are recorded per model without breaking other providers',async()=>{
 const snapshot=snapshotFromVector(vectorExample);
 const env={OPENAI_API_KEY:'test-only',
  AI:{run:async()=>({response:'Cloudflare result [1].'})},
  __benchmarkFetch:async()=>fakeResponse({error:{message:'Quota exceeded'}},429),
 };
 const results=await Promise.all(BENCHMARK_MODELS.map(x=>compareModel(env,x.key,'A question',snapshot)));
 assert.deepEqual(results.map(r=>r.status),['error','answered','error']);
 assert.match(results[0].error,/GEMINI_API_KEY/);
 assert.match(results[2].error,/OpenAI HTTP 429/);
 assert.equal(results[1].citation_valid,1);
});

test('Gemini records a sanitized provider error code and message instead of an opaque HTTP 400',async()=>{
 const snapshot=snapshotFromVector(vectorExample);
 const env={GEMINI_API_KEY:'test-only',AI:{run:async()=>({response:'unused'})},
  __benchmarkFetch:async()=>fakeResponse({error:{code:400,status:'INVALID_ARGUMENT',message:'Invalid generation config; key=SUPERSECRET'}},400)};
 const result=await compareModel(env,'gemini','A question',snapshot);
 assert.equal(result.status,'error');
 assert.match(result.error,/Gemini HTTP 400 \(INVALID_ARGUMENT\): Invalid generation config/);
 assert.doesNotMatch(result.error,/SUPERSECRET/);
});

test('Vectorize outage is an error, not mistaken for missing published evidence',async()=>{
 const sqlite=new DatabaseSync(':memory:');const DB=adapter(sqlite);
 sqlite.exec('CREATE TABLE chatbot_settings(id INTEGER PRIMARY KEY,min_score REAL);INSERT INTO chatbot_settings VALUES(1,.69);');
 const env={DB,CHATBOT_VECTORS:{query:async()=>{throw Error('vector offline')}},
  AI:{run:async()=>{throw Error('embedding offline')}}};
 const run=await startBenchmark(env);
 await processNextBenchmark(env,run.run_id);
 const results=await benchmarkResults(env,run.run_id);
 const first=results.results.filter(x=>x.case_id===0);
 assert.deepEqual(first.map(x=>x.status),['error','error','error']);
 assert.equal(first[0].retrieval_reason,'vector_unavailable');
 assert.match(first[0].error,/Vectorize/);
 sqlite.close();
});
