import test from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseScientificDraft,renderScientificDraft} from '../src/chatbot/grounded-synthesis.ts';
import {atomicDraftIssues} from '../src/chatbot/atomic-audit.ts';
import {presentVerifiedAnswer} from '../src/chatbot/answer-presentation.ts';
import {chunkText} from '../src/chatbot/chunk.ts';import {extractText} from '../src/chatbot/extract.ts';import {sanitizeAnswer} from '../src/chatbot/validate.ts';import {hash} from '../src/chatbot/shared.ts';import {catalogFromEntries} from '../src/chatbot/catalog.ts';
test('long article chunked without cutting source to 15000 chars',()=>{const content=('RF power divider engineering equations $S_{11}$ and figures. '.repeat(1100)).trim();const chunks=chunkText(content);assert.ok(chunks.length>10);assert.ok(chunks.join(' ').length>50000)});
test('latex and table captions are extracted',()=>{const text=extractText({content:[{_type:'block',children:[{_type:'span',text:'RF design'}]},{latex:'\\alpha=1',caption:'Figure 1',rows:[{cells:['Input','Output']}]}]});assert.match(text,/alpha/);assert.match(text,/Figure 1/);assert.match(text,/Input/)});
test('valid catalog-only citation is accepted',()=>{const e=[{n:'C1',kind:'catalog',title:'Products',url:'/products/',text:'Catalog',score:1}];assert.equal(sanitizeAnswer('Products are listed here [C1].',e)?.sources[0].url,'/products/')});
test('invalid and model-generated links never pass through',()=>{const e=[{n:'1',kind:'chunk',title:'RF',url:'/rf/',text:'Hello',score:.9}];assert.equal(sanitizeAnswer('The result is [2].',e),null);assert.equal(sanitizeAnswer('See https://evil.example [1].',e)?.answer,'See  [1].')});
test('catalog includes pages and archive navigation',()=>{const rows=catalogFromEntries([{collection:'products',entry_id:'1',slug:'foo',title:'Sample',text:'Information'}]);assert.ok(rows.some(r=>r.url==='/products/'));assert.ok(rows.some(r=>r.id==='products:1'))});
test('content hashes stable',async()=>assert.equal(await hash('same'),await hash('same')));
import {checkRate} from '../src/chatbot/rate-limit.ts';
import {createPlugin as createChatbotPlugin} from '../packages/drbulja-chatbot/plugin.mjs';
test('admin Preview rate counters are isolated from public chat counters',async()=>{
 const buckets=[];const db={prepare(sql){return {args:[],bind(...args){this.args=args;return this},async run(){return {}},async first(){return {salt:'test-salt'};}}},async batch(statements){for(const statement of statements)buckets.push(statement.args[0]);return statements.map(()=>({results:[{count:1}]}));}};
 const limits={per_visitor_per_10min:5,per_visitor_per_day:20,global_per_day:100};
 assert.equal(await checkRate({DB:db},'admin-1',limits,'admin-preview'),true);
 assert.ok(buckets.every(name=>name.startsWith('admin-preview:')));
 buckets.length=0;assert.equal(await checkRate({DB:db},'visitor-1',limits),true);
 assert.ok(buckets.every(name=>!name.startsWith('admin-preview:')));
});
test('Admin Preview routes remain private and require plugins:manage',()=>{
 const routes=createChatbotPlugin().routes;
 for(const name of ['previewState','previewChat']){
  assert.equal(routes[name].permission,'plugins:manage');
  assert.notEqual(routes[name].public,true);
 }
 assert.ok(routes.previewChat.input);
});
test('Admin Preview and Admin Test use the same architecture-selected answer pipeline',()=>{
 const plugin=readFileSync(new URL('../packages/drbulja-chatbot/plugin.mjs',import.meta.url),'utf8');
 const preview=plugin.slice(plugin.indexOf('previewChat:'),plugin.indexOf('state:',plugin.indexOf('previewChat:')));
 assert.match(preview,/import\('\.\.\/\.\.\/src\/chatbot\/answer\.ts'\)/);
 assert.match(preview,/answerQuestion\(env,ctx\.input\.question,ctx\.input\.history\)/);
 assert.doesNotMatch(preview,/documentRagAnswer/);
 assert.match(preview,/presentVerifiedAnswer\(env,ctx\.input\.question,raw\)/);
 assert.match(preview,/architecture_effective:effective/);
});
test('Preview presentation preserves verified facts and citations while removing CMS chrome',async()=>{
 let call=0;const env={AI:{run:async()=>++call===1?{response:'Dr Senad Bulja has 20 years of wireless-industry research experience. [1]\n\nHis background spans academic research and industrial R&D. [1]'}:{response:'{"supported":true}'}}};
 const input={answer:'PROFILE & BIO Email: contact@example.com ↗ Dr Senad Bulja has 20 years of wireless-industry research experience. [1] His background spans academic research and industrial R&D. [1]',sources:[{n:'1',title:'Profile',url:'/about/'}],status:'answered'};
 const out=await presentVerifiedAnswer(env,'Who is Dr Senad Bulja?',input);assert.equal(out.presentation_status,'presented');assert.doesNotMatch(out.answer,/PROFILE|Email|@|↗/);assert.match(out.answer,/\n\n/);assert.deepEqual(out.sources.map(x=>x.url),['/about/']);
});
test('Preview presentation rejects changed measurements',async()=>{
 const env={AI:{run:async()=>({response:'The measured loss is 2.4 dB. [1]'})}};const input={answer:'The measured loss is 1.2 dB. [1]',sources:[{n:'1',title:'Paper',url:'/paper/'}],status:'answered'};
 const out=await presentVerifiedAnswer(env,'What was measured?',input);assert.equal(out.presentation_status,'numeric_audit_failed');assert.equal(out.answer,input.answer);
});
test('Preview presentation accepts equivalent numeric wording',async()=>{
 let call=0;const env={AI:{run:async()=>++call===1?{response:'He has more than 70 filed patents and 20 years of research experience. [1]'}:{response:'{"supported":true}'}}};
 const input={answer:'20+ YEARS IN RESEARCH 70+ FILED PATENTS [1]',sources:[{n:'1',title:'Profile',url:'/about/'}],status:'answered'};
 const out=await presentVerifiedAnswer(env,'What is his background?',input);assert.equal(out.presentation_status,'presented');assert.match(out.answer,/70 filed patents/);
});
test('home-page Admin Preview unwraps the EmDash plugin response envelope',()=>{
 const widget=readFileSync(new URL('../src/site/shell/ChatWidget.astro',import.meta.url),'utf8');
 assert.match(widget,/const data:ChatPayload=raw\.data\?\?/);
 assert.match(widget,/raw\.success===false/);
 assert.match(widget,/nestedError/);
});
test('dynamic chat bubbles use namespaced global CSS and a DOM-only Markdown renderer',()=>{
 const widget=readFileSync(new URL('../src/site/shell/ChatWidget.astro',import.meta.url),'utf8');
 assert.match(widget,/<style is:global>/);assert.match(widget,/\.db-chat \.db-chat-message-user\{align-self:flex-end/);assert.match(widget,/\.db-chat \.db-chat-message-assistant\{align-self:flex-start/);
 assert.match(widget,/background:#fff1bf/);assert.match(widget,/background:#f7f7f7;border:1px solid #e5e5e5/);assert.match(widget,/const renderMarkdown=/);assert.match(widget,/document\.createElement\('li'\)/);assert.doesNotMatch(widget,/\.innerHTML\s*=/);
 assert.match(widget,/const nearBottom=/);assert.match(widget,/navigator\.clipboard\.writeText/);
 assert.match(widget,/drbulja_chat_admin_preview_v2/);
});
test('structured scientific draft renders paragraphs, lists, and verified citations',()=>{
 const draft=parseScientificDraft({blocks:[{kind:'paragraph',items:[{text:'The verified design operates at 3.6 GHz under the documented test condition',claimIds:['e1']}]},{kind:'list',items:[{text:'The measured insertion loss is 1.2 dB in the reported passband',claimIds:['e2']}]}]},new Set(['e1','e2']));
 assert.ok(draft);assert.equal(draft.sentences.length,2);assert.equal(draft.blocks[1].kind,'list');
 const ledger=[{id:'e1',claim:'The design operates at 3.6 GHz.',quote:'The design operates at 3.6 GHz under the documented test condition.',kind:'measured',source:'1',url:'/paper/',review:'accepted'},{id:'e2',claim:'Insertion loss is 1.2 dB.',quote:'The measured insertion loss is 1.2 dB in the passband.',kind:'measured',source:'1',url:'/paper/',review:'accepted'}];
 const rendered=renderScientificDraft(draft,ledger,[{n:'1',kind:'chunk',title:'Paper',url:'/paper/',text:'Evidence',score:.8}]);assert.ok(rendered);assert.match(rendered.answer,/\n\n- /);assert.deepEqual(rendered.sources.map(x=>x.url),['/paper/']);
});
test('final atomic audit rejects source-identical synthesis and promotional copy',()=>{
 const text='This documented sentence is copied almost word for word from the original source passage';const draft={blocks:[{kind:'paragraph',items:[{text,claimIds:['e1']}]}],sentences:[{text,claimIds:['e1']}]};
 const ledger=[{id:'e1',claim:text,quote:`${text} with one additional word`,kind:'descriptive',source:'1',url:'/paper/',review:'accepted'}];
 const issues=atomicDraftIssues(draft,ledger);assert.ok(issues.some(x=>x.endsWith(':source_copy')));
});
test('final atomic audit permits a genuine paraphrase that preserves scientific terminology',()=>{
 const quote='At high frequency the insertion loss in the ON state of amorphous titanium oxide remains substantially lower than that measured for nickel oxide devices';
 const text='Amorphous titanium oxide devices show lower ON-state insertion loss than nickel oxide devices when operated at high frequencies';
 const draft={blocks:[{kind:'paragraph',items:[{text,claimIds:['e1']}]}],sentences:[{text,claimIds:['e1']}]};
 const ledger=[{id:'e1',claim:text,quote,kind:'measured',source:'1',url:'/paper/',review:'accepted'}];
 assert.equal(atomicDraftIssues(draft,ledger).some(x=>x.endsWith(':source_copy')),false);
});
import {retrieve} from '../src/chatbot/retrieve.ts';
import {answerQuestion,FALLBACK} from '../src/chatbot/answer.ts';
import {GOLDEN} from '../src/chatbot/golden.ts';
test('exactly 20 answerable + 10 out-of-scope golden examples',()=>{assert.equal(GOLDEN.filter(x=>x.type==='answerable').length,20);assert.equal(GOLDEN.filter(x=>x.type==='out_of_scope').length,10)});
test('retrieval never cites an unpublished CMS article even if vector is present',async()=>{
 const db={prepare(sql){return {bind(...args){return {first:async()=>sql.includes('chatbot_settings')?{min_score:.6}:sql.includes('chatbot_chunks')?{id:'x',status:'active',collection:'posts',entry_id:'p1',title:'Old paper',url:'/paper/',text:'abc'}:null,all:async()=>({results:[]})}},first:async()=>({min_score:.6}),all:async()=>({results:[]})}}};
 const env={DB:db,AI:{run:async()=>({data:[Array(1024).fill(.1)]})},CHATBOT_VECTORS:{query:async()=>({matches:[{id:'x',score:.95}]})}};
 const result=await retrieve(env,'Tell me about a discontinued paper');assert.equal(result.evidence.filter(x=>x.kind==='chunk').length,0);
});
test('no evidence means model generation is skipped',async()=>{
 let aiCount=0;const env={DB:{prepare(sql){return {bind(){return this},first:async()=>({min_score:.99}),all:async()=>({results:[]})}}},AI:{run:async()=>{aiCount++;return {data:[Array(1024).fill(.1)]}}},CHATBOT_VECTORS:{query:async()=>({matches:[]})}};
 const response=await answerQuestion(env,'What is today weather in Paris?');assert.equal(response.status,'no_match');assert.equal(response.answer,FALLBACK);assert.equal(aiCount,1);
});

// Regression: November 12 staging incident: Bitcoin returned a catalog-based
// answer despite topScore=0.43795222 being below min_score=0.69.
import {selectCatalog,isDetailedQuestion} from '../src/chatbot/catalog.ts';
const sampleCatalog=[
 {id:'products:p1',kind:'products',title:'3.6 GHz Ceramic band-pass filter',url:'/products/3-6-ghz-ceramic-band-pass-filter/',summary:'RF ceramic filter'},
 {id:'services:s1',kind:'services',title:'Variable power dividers and couplers',url:'/services/variable-power-dividers-and-couplers/',summary:'RF service'},
 {id:'archive:products',kind:'archive',title:'Products',url:'/products/',summary:'Product archive'},
 {id:'archive:contact',kind:'archive',title:'Contact',url:'/contact/',summary:'Contact archive'}
];
function ragEnv(opts={}){
 let generationCalls=0;
 const chunks=opts.chunks??{};
 const pub=opts.published??true;
 const catalog=opts.catalog??sampleCatalog;
 const db={prepare(sql){return {
   bind(...args){this.args=args;return this},
   async first(){if(sql.includes('chatbot_settings'))return {min_score:opts.threshold??0.69};if(sql.includes('chatbot_chunks'))return chunks[this.args?.[0]]??null;if(sql.startsWith('SELECT id FROM ec_'))return pub?{id:'published'}:null;return null},
   async all(){if(sql.includes('chatbot_catalog'))return {results:catalog};return {results:[]}}
 }}};
 return {env:{DB:db,AI:{run:async(model,payload)=>{
   if(model.includes('bge-m3'))return {data:[Array(1024).fill(.01)]};
   generationCalls++;return {response:opts.response??'The listed products are available [C1].'};
 }},CHATBOT_VECTORS:{query:async()=>({matches:opts.matches??[{id:'missing-vector',score:0.43795222}]})}},getGenerationCalls:()=>generationCalls};
}
test('Bitcoin 0.43795222 < 0.69 returns no_match without Llama or unrelated catalog citations',async()=>{
 const {env,getGenerationCalls}=ragEnv();
 const response=await answerQuestion(env,'What is the current price of Bitcoin and what will it be tomorrow?',[],{debug:true});
 assert.equal(response.status,'no_match');assert.equal(getGenerationCalls(),0);assert.equal(response.retrieval.topScore,0.43795222);
 assert.equal(response.retrieval.matchedChunks,0);assert.equal(response.retrieval.matchedCatalog,0);
 assert.equal(response.retrieval.generationCalled,false);assert.deepEqual(response.sources.map(x=>x.n),['C0']);
});
test('generic site name, price, or one title token do not unlock unrelated catalog',()=>{
 assert.equal(selectCatalog('What is the price of Bitcoin tomorrow on Dr Bulja?',sampleCatalog).length,0);
 assert.equal(selectCatalog('What is the design of filter?',sampleCatalog).length,0);
 assert.equal(selectCatalog('What does Dr Bulja say about Bitcoin?',sampleCatalog).length,0);
});
test('legitimate product-list intent still permits catalog-based citation',async()=>{
 const {env,getGenerationCalls}=ragEnv();const r=await answerQuestion(env,'What products do you offer?',[],{debug:true});
 assert.equal(r.status,'answered');assert.equal(getGenerationCalls(),1);
 assert.ok(r.sources.some(x=>x.url.includes('/products/')));assert.ok(r.retrieval.matchedCatalog>0);
});
test('detailed RF explanation requires a relevant published vector chunk',async()=>{
 const {env,getGenerationCalls}=ragEnv();const q='Explain the design and operating principle of the 3.6 GHz ceramic band-pass filter described on Dr Bulja.';
 assert.equal(isDetailedQuestion(q),true);
 const r=await answerQuestion(env,q,[],{debug:true});assert.equal(r.status,'no_match');assert.equal(getGenerationCalls(),0);
 const doc={id:'v1',collection:'products',entry_id:'p1',title:'3.6 GHz Ceramic band-pass filter',url:'/products/3-6-ghz-ceramic-band-pass-filter/',text:'The operating principle is described here.'};
 const good=ragEnv({matches:[{id:'v1',score:.81}],chunks:{v1:doc},response:'The operating principle is described in the paper [1].'});
 const answer=await answerQuestion(good.env,q,[],{debug:true});assert.equal(answer.status,'answered');
 assert.deepEqual(answer.sources.map(x=>x.n),['1']);assert.equal(answer.retrieval.matchedChunks,1);
});
test('published check rejects removed source before model generation',async()=>{
 const doc={id:'v1',collection:'posts',entry_id:'p1',title:'RF research',url:'/rf/',text:'Research'};
 const {env,getGenerationCalls}=ragEnv({matches:[{id:'v1',score:.95}],chunks:{v1:doc},published:false});
 const r=await answerQuestion(env,'Explain the research method',[],{debug:true});assert.equal(r.status,'no_match');assert.equal(getGenerationCalls(),0);
});
test('model abstention is treated as no_match even if it cites an existing source',async()=>{
 const {env}=ragEnv({response:'The provided evidence [C1] is insufficient to answer this question.'});
 const r=await answerQuestion(env,'What products do you offer?',[],{debug:true});assert.equal(r.status,'no_match');
});

// Index scheduling regression: 105 posts must not starve 7 products, 11 services,
// or pages when the cron processes just two documents per tick.
import {interleaveCollections} from '../src/chatbot/schedule.ts';
test('indexer interleaves every collection before draining 105 posts',()=>{
 const posts=Array.from({length:105},(_,i)=>({collection:'posts',slug:`post-${i}`}));
 const pages=Array.from({length:3},(_,i)=>({collection:'pages',slug:`page-${i}`}));
 const products=Array.from({length:7},(_,i)=>({collection:'products',slug:`product-${i}`}));
 const services=Array.from({length:11},(_,i)=>({collection:'services',slug:`service-${i}`}));
 const mixed=interleaveCollections([...posts,...pages,...products,...services]);
 assert.deepEqual(mixed.slice(0,8).map(x=>x.collection),['posts','pages','products','services','posts','pages','products','services']);
 assert.equal(mixed.length,126);
 assert.equal(new Set(mixed.map(x=>x.slug)).size,126);
 assert.equal(mixed.at(-1)?.slug,'post-104');
});
test('indexer interleaving preserves within-collection source order and handles absent collections',()=>{
 const entries=[{collection:'posts',slug:'first'},{collection:'posts',slug:'second'},{collection:'products',slug:'only'}];
 assert.deepEqual(interleaveCollections(entries).map(x=>x.slug),['first','only','second']);
 assert.deepEqual(interleaveCollections([]),[]);
});
test('incremental batches reach each collection without resetting indexed work',()=>{
 const entries=[...Array.from({length:105},(_,i)=>({collection:'posts',slug:`p${i}`})),{collection:'pages',slug:'about'},{collection:'products',slug:'ceramic-filter'},{collection:'services',slug:'rf-service'}];
 const done=new Set();const batches=[];
 for(let tick=0;tick<2;tick++){
  const scheduled=interleaveCollections(entries).filter(x=>!done.has(`${x.collection}:${x.slug}`)).slice(0,2);
  scheduled.forEach(x=>done.add(`${x.collection}:${x.slug}`));
  batches.push(scheduled.map(x=>x.collection));
 }
 assert.deepEqual(batches,[['posts','pages'],['products','services']]);
 assert.equal(done.size,4);
});

test('admin retrieval shows top 8 candidates and threshold decisions without admitting low scores',async()=>{
 const chunks={}; const matches=[];
 for(let i=0;i<10;i++){
  const id='v'+i;chunks[id]={id,collection:'products',entry_id:'p'+i,title:'RF filter '+i,url:'/products/rf-'+i+'/',text:'Scientific notes '+i};
  matches.push({id,score: i===0?.672:i===1?.66:.50-i*.01});
 }
 const {env}=ragEnv({chunks,matches});
 const r=await retrieve(env,'Explain the working principle of a filter','',{diagnostic:true});
 assert.equal(r.topCandidates.length,8);
 assert.equal(r.topCandidates[0].rank,1);assert.equal(r.topCandidates[0].title,'RF filter 0');
 assert.equal(r.topCandidates[0].score,.672);assert.equal(r.topCandidates[0].status,'below_threshold');
 assert.equal(r.topCandidates[0].url,'/products/rf-0/');
 assert.equal(r.matchedChunks,0);
 const publicR=await retrieve(env,'Explain the working principle of a filter');
 assert.equal('topCandidates' in publicR,false);
});
test('admin diagnostics distinguish valid, missing, and unpublished vector candidates',async()=>{
 const chunk={id:'active',collection:'products',entry_id:'p1',title:'Verified filter',url:'/products/verified/',text:'RF notes'};
 const {env}=ragEnv({matches:[{id:'missing',score:.96},{id:'active',score:.91}],chunks:{active:chunk}});
 const r=await retrieve(env,'Explain RF filter','',{diagnostic:true});
 assert.deepEqual(r.topCandidates.map(c=>c.status),['missing_or_inactive_chunk','selected']);
 assert.equal(r.matchedChunks,1);
 const {env:unpubEnv}=ragEnv({matches:[{id:'active',score:.91}],chunks:{active:chunk},published:false});
 const unpub=await retrieve(unpubEnv,'Explain RF filter','',{diagnostic:true});
 assert.equal(unpub.topCandidates[0].status,'unpublished_source');
 assert.equal(unpub.topCandidates[0].included,false);
});
test('admin-only answer debug includes candidate details; public answer never includes them',async()=>{
 const {env}=ragEnv({matches:[{id:'missing-vector',score:.67167556}]});
 const q='Explain the design and operating principle of the 3.6 GHz ceramic band-pass filter described on Dr Bulja.';
 const admin=await answerQuestion(env,q,[],{debug:true});
 assert.equal(admin.status,'no_match');assert.equal(admin.retrieval.topCandidates.length,1);
 const publicAnswer=await answerQuestion(env,q,[]);
 assert.equal('retrieval' in publicAnswer,false);
});

import {titleFromQuestion,exactTitleEvidence} from '../src/chatbot/exact-title.ts';
import {evaluateGolden} from '../src/chatbot/golden-evaluate.ts';
function exactEnv(rows,{published=true,vectorScore=.42}={}){
 const db={prepare(sql){return {args:[],bind(...values){this.args=values;return this},async first(){if(sql.includes('chatbot_settings'))return {min_score:.69};if(sql.startsWith('SELECT id FROM ec_'))return published?{id:'published'}:null;return null},async all(){if(sql.includes('FROM chatbot_chunks'))return {results:rows.filter(r=>r.title.toLowerCase()===String(this.args[0]).toLowerCase())};if(sql.includes('chatbot_catalog'))return {results:[]};return {results:[]}}}}};
 let generated=0;
 return {env:{DB:db,AI:{run:async(model)=>model.includes('bge-m3')?{data:[Array(1024).fill(.01)]}:(generated++,{response:'The listed design is described in the publication [1].'})},CHATBOT_VECTORS:{query:async()=>({matches:[{id:'not-there',score:vectorScore}]})}},generationCount:()=>generated};
}
const knownQuestion='What information does Dr Bulja provide about 3.6 GHz Ceramic band-pass filter?';
const knownDoc={id:'chunk-1',collection:'products',entry_id:'product-1',title:'3.6 GHz Ceramic band-pass filter',url:'/3-6-ghz-ceramic-band-pass-filter-677/',text:'The ceramic filter uses resonator structures.'};
test('extract exact title only from anchored template, not an off-topic prompt mentioning it',()=>{
 assert.equal(titleFromQuestion(knownQuestion),'3.6 GHz Ceramic band-pass filter');
 assert.equal(titleFromQuestion('What is the Bitcoin price? What information does Dr Bulja provide about 3.6 GHz Ceramic band-pass filter?'),null);
 assert.equal(titleFromQuestion('Explain 3.6 GHz Ceramic band-pass filter'),null);
});
test('exactly named document can be cited even when vector similarity is below threshold',async()=>{
 const e=exactEnv([knownDoc]);const response=await answerQuestion(e.env,knownQuestion,[],{debug:true});
 assert.equal(response.status,'answered');assert.equal(response.retrieval.retrievalMode,'exact_title');
 assert.equal(response.sources[0].url,knownDoc.url);assert.equal(e.generationCount(),1);
});
test('exact title retrieval never blends another product at the same 3.6 GHz frequency',async()=>{
 const other={...knownDoc,id:'other',entry_id:'product-2',title:'3.6 GHz filter mixed ceramic conductor',url:'/3-6-ghz-filter-mixed-ceramic-conductor-673/'};
 const e=exactEnv([other,knownDoc]);const result=await exactTitleEvidence(e.env,knownQuestion);
 assert.equal(result.evidence.length,1);assert.equal(result.evidence[0].url,knownDoc.url);
});
test('exact title cannot bypass published check',async()=>{
 const e=exactEnv([knownDoc],{published:false});const r=await exactTitleEvidence(e.env,knownQuestion);
 assert.equal(r.evidence.length,0);
});
test('duplicate exact titles from distinct documents remain ambiguous',async()=>{
 const e=exactEnv([knownDoc,{...knownDoc,id:'chunk-2',entry_id:'product-2'}]);const r=await exactTitleEvidence(e.env,knownQuestion);
 assert.equal(r.ambiguous,true);assert.equal(r.evidence.length,0);
});
test('golden diagnostics explain below-threshold and exact-title PASS separately',()=>{
 const base={evidence:[],retrievalMode:'none',topScore:.6716,threshold:.69,matchedChunks:0,matchedCatalog:0,requiresChunks:false,topCandidates:[{rank:1,id:'v',title:knownDoc.title,url:knownDoc.url,score:.6716,collection:'products',status:'below_threshold',included:false}]};
 const sample={type:'answerable',expected_url:knownDoc.url};
 const failed=evaluateGolden(sample,base);assert.equal(failed.reason,'below_threshold');assert.equal(failed.expected_rank,1);
 const passed=evaluateGolden(sample,{...base,evidence:[{...knownDoc,n:'1',kind:'chunk',score:1}],retrievalMode:'exact_title'});
 assert.equal(passed.passed,true);assert.equal(passed.reason,'exact_title_match');
});

import {SEMANTIC_CASES} from '../src/chatbot/semantic.ts';
import {evaluateSemantic} from '../src/chatbot/semantic-evaluate.ts';
test('semantic suite has 20 verbatim client questions requiring manual sources',()=>{
 assert.equal(SEMANTIC_CASES.length,20);
 assert.equal(new Set(SEMANTIC_CASES.map(s=>s.id)).size,20);
 assert.ok(SEMANTIC_CASES.every(s=>s.expected_url===null));
 for(const s of SEMANTIC_CASES){assert.ok(s.question.length>200);}
});
test('semantic evaluation refuses exact-title route even with expected source',()=>{
 const sample={...SEMANTIC_CASES[10],expected_url:'/test-expected/'};const ev={n:'1',kind:'chunk',title:'3.6 GHz Ceramic band-pass filter',url:sample.expected_url,text:'Relevant',score:.72};
 const r={evidence:[ev],retrievalMode:'exact_title',topScore:.72,threshold:.65,matchedChunks:1,matchedCatalog:0,requiresChunks:true,topCandidates:[]};
 const x=evaluateSemantic(sample,r,{status:'answered',answer:'Relevant [1]',sources:[{url:sample.expected_url,n:'1'}]});assert.equal(x.automated_pass,false);assert.equal(x.reason,'exact_title_bypass_detected');
});
test('semantic evaluator requires expected URL in both retrieved chunks and answer citations',()=>{
 const sample={...SEMANTIC_CASES[10],expected_url:'/test-expected/'};const ev={n:'1',kind:'chunk',title:'Filter',url:sample.expected_url,text:'Relevant',score:.72};
 const r={evidence:[ev],retrievalMode:'vector',topScore:.72,threshold:.65,matchedChunks:1,matchedCatalog:0,requiresChunks:true,topCandidates:[]};
 assert.equal(evaluateSemantic(sample,r,{status:'answered',answer:'Filter [1]',sources:[{url:sample.expected_url,n:'1'}]}).automated_pass,true);
 assert.equal(evaluateSemantic(sample,r,{status:'answered',answer:'Filter [1]',sources:[{url:'/wrong/',n:'1'}]}).automated_pass,false);
 assert.equal(evaluateSemantic(sample,{...r,evidence:[]},{status:'answered',sources:[{url:sample.expected_url,n:'1'}]}).automated_pass,false);
});
test('answer generator accepts precomputed retrieval without second embedding query',async()=>{
 const e=exactEnv([]);const answer=await answerQuestion(e.env,'Why is this important?',[],{precomputedRetrieval:{evidence:[],retrievalMode:'none',topScore:0,threshold:.65,matchedChunks:0,matchedCatalog:0,requiresChunks:true}});
 assert.equal(answer.status,'no_match');
});

import {titleAffinity,rankHybrid} from '../src/chatbot/hybrid.ts';
test('hybrid lexical matching rejects off-topic one-token overlap and mismatched frequencies',()=>{
 assert.equal(titleAffinity('What is the Bitcoin price tomorrow?','3.6 GHz Ceramic band-pass filter'),0);
 assert.equal(titleAffinity('How does a cavity band-pass filter work?','Ceramic bandpass filters'),0);
 assert.equal(titleAffinity('Designing a 49 GHz SIW band-pass filter','52 GHz surface mount SIW Bandpass filter'),0);
});
test('hybrid retrieval promotes a corroborated relevant chunk but not low-scored unrelated evidence',()=>{
 const q='How does a multilayer PCB distributed filter work?';
 const title='Multi-layered PCB distributed filter';
 const good={id:'a',collection:'posts',entry_id:'p1',title,url:'/a/',text:'RF evidence',score:.59,origin:'vector',lexical:0};
 const bad={id:'b',collection:'posts',entry_id:'p2',title:'Ceramic bandpass filters',url:'/b/',text:'Other evidence',score:.54,origin:'vector',lexical:0};
 assert.ok(titleAffinity(q,title)>.72);
 const result=rankHybrid(q,[good,bad],6,.65);
 assert.deepEqual(result.map(x=>x.id),['a']);
});
test('hybrid reranking does not duplicate a chunk across both diversity passes',()=>{
 const docs=[{id:'a',collection:'posts',entry_id:'p1',title:'RF design',url:'/a/',text:'Evidence',score:.8,origin:'vector',lexical:0}];
 assert.deepEqual(rankHybrid('How does RF design work?',docs,6,.65).map(x=>x.id),['a']);
});
test('hybrid reranking keeps frequency-specific products isolated with distinctive titles',()=>{
 const a={id:'a',collection:'products',entry_id:'p1',title:'3.6 GHz Ceramic band-pass filter',url:'/a/',text:'Product A',score:.69,origin:'vector',lexical:0};
 const b={id:'b',collection:'products',entry_id:'p2',title:'3.6 GHz filter mixed ceramic conductor',url:'/b/',text:'Product B',score:.68,origin:'vector',lexical:0};
 const chosen=rankHybrid('Explain the 3.6 GHz filter mixed ceramic conductor',[a,b],6,.65);
 assert.ok(chosen.some(x=>x.url==='/b/'));
 assert.ok(!chosen.some(x=>x.url==='/a/'));
});
test('integrated hybrid: published matching title below threshold is admitted with vector corroboration',async()=>{
 const doc={id:'v',collection:'posts',entry_id:'p1',title:'Multi-layered PCB distributed filter',url:'/pcb/',text:'Published multilayer circuit measurements.'};
 const env={DB:{prepare(sql){return {args:[],bind(...a){this.args=a;return this},async first(){if(sql.includes('chatbot_settings'))return {min_score:.65};if(sql.includes('FROM chatbot_chunks'))return this.args[0]==='v'?doc:null;if(sql.startsWith('SELECT id FROM ec_'))return {id:'p1'};return null},async all(){if(sql.includes('GROUP BY collection,entry_id,title'))return {results:[doc]};if(sql.includes("collection=? AND entry_id=?"))return {results:[doc]};return {results:[]}}}}},AI:{run:async()=>({data:[Array(1024).fill(.01)]})},CHATBOT_VECTORS:{query:async()=>({matches:[{id:'v',score:.6}]})}};
 const r=await retrieve(env,'How does multilayer PCB distributed filter design work?','',{diagnostic:true});
 assert.equal(r.retrievalMode,'hybrid');assert.equal(r.evidence[0].url,'/pcb/');assert.equal(r.topCandidates[0].status,'hybrid_promoted');
});
test('integrated hybrid: unpublished title cannot be admitted despite title match',async()=>{
 const doc={id:'v',collection:'posts',entry_id:'p1',title:'Multi-layered PCB distributed filter',url:'/pcb/',text:'Unpublished document.'};
 const env={DB:{prepare(sql){return {args:[],bind(...a){this.args=a;return this},async first(){if(sql.includes('chatbot_settings'))return {min_score:.65};if(sql.includes('FROM chatbot_chunks'))return doc;if(sql.startsWith('SELECT id FROM ec_'))return null;return null},async all(){if(sql.includes('GROUP BY collection,entry_id,title'))return {results:[doc]};if(sql.includes('chatbot_chunks'))return {results:[doc]};return {results:[]}}}}},AI:{run:async()=>({data:[Array(1024).fill(.01)]})},CHATBOT_VECTORS:{query:async()=>({matches:[{id:'v',score:.6}]})}};
 const r=await retrieve(env,'How does multilayer PCB distributed filter design work?');assert.equal(r.evidence.length,0);
});

test('semantic trace classifies expected page absent from raw top K',()=>{
 const sample={...SEMANTIC_CASES[0],expected_url:'/test-expected/'};const r={evidence:[],retrievalMode:'none',topScore:.7,threshold:.65,matchedChunks:0,matchedCatalog:0,requiresChunks:true,trace:{rawTopK:[],vectorOnly:[],hybridFinal:[],threshold:.65}};
 const x=evaluateSemantic(sample,r,{status:'no_match',sources:[]});assert.equal(x.expected_pipeline_reason,'not_in_vector_top_k');
});
test('semantic trace detects hybrid regression against vector-only baseline',()=>{
 const sample={...SEMANTIC_CASES[0],expected_url:'/test-expected/'};const c={id:'a',url:sample.expected_url,score:.76};const r={evidence:[],retrievalMode:'none',topScore:.76,threshold:.65,matchedChunks:0,matchedCatalog:0,requiresChunks:true,trace:{rawTopK:[{...c,rank:1,title:'Expected',status:'selected'}],vectorOnly:[c],hybridFinal:[],threshold:.65}};
 const x=evaluateSemantic(sample,r,{status:'no_match',sources:[]});assert.equal(x.expected_pipeline_reason,'lost_after_hybrid_reranking');
});
test('semantic trace detects expected source below vector threshold',()=>{
 const sample={...SEMANTIC_CASES[0],expected_url:'/test-expected/'};const c={id:'a',url:sample.expected_url,score:.61};const r={evidence:[],retrievalMode:'none',topScore:.61,threshold:.65,matchedChunks:0,matchedCatalog:0,requiresChunks:true,trace:{rawTopK:[{...c,rank:1,title:'Expected',status:'below_threshold'}],vectorOnly:[],hybridFinal:[],threshold:.65}};
 const x=evaluateSemantic(sample,r,{status:'no_match',sources:[]});assert.equal(x.expected_pipeline_reason,'below_vector_threshold_or_lexical_rejected');
});

// Reproduction from 2026-11-12 Staging Case 4: expected document was raw #1-3
// but title-only isolation incorrectly kept only PCB Distributed Filters.
test('hybrid never isolates generic lexical winner against stronger vector-first document',()=>{
 const query='What approaches to distributed RF filtering use multiple printed-circuit-board layers?';
 const source=(id,entry,title,score)=>({id,collection:'posts',entry_id:entry,title,url:entry==='expected'?'/multi-layered-pcb-distributed-filter-93/':'/pcb-distributed-filters-309/',text:'Published content',score,origin:'vector',lexical:0});
 const candidates=[
  source('expected-2','expected','Multi-layered PCB distributed filter',.7283732),
  source('expected-1','expected','Multi-layered PCB distributed filter',.7262077),
  source('expected-3','expected','Multi-layered PCB distributed filter',.6796047),
  source('other-0','other','PCB Distributed Filters',.67488706),
  source('expected-0','expected','Multi-layered PCB distributed filter',.67408776),
  source('other-1','other','PCB Distributed Filters',.6665217),
 ];
 const chosen=rankHybrid(query,candidates,6,.65);
 assert.ok(chosen.some(c=>c.entry_id==='expected'),'semantic leader must survive reranking');
 assert.equal(new Set(chosen.map(c=>c.id)).size,chosen.length,'no duplicate chunks');
});

// November 12 staging evidence-driven regressions.
import {serviceAnchorMatch,eligibleHybridCandidate,ambiguousProductFocus} from '../src/chatbot/hybrid.ts';
test('technical substrate/resonator questions cannot be answered using a generic catalog citation',()=>{
 assert.equal(isDetailedQuestion('What substrate and resonator configuration is described for the ceramic RF filter centered near 3.6 GHz?'),true);
});
test('distinctive published service titles permit conservative near-threshold vector evidence',()=>{
 const cases=[
  ['What considerations apply when designing a basic monopole radio antenna?','Monopole Antenna Design',.6498],
  ['How is a lens structure used to shape radiation from an antenna?','Lens Antenna Design',.6222],
  ['What does designing a microwave cavity-based band-pass filter involve?','Cavity bandpass filters',.63]
 ];
 for(const [q,title,score] of cases){
  const c={id:'x',collection:'services',entry_id:'s1',title,url:'/services/x/',text:'Actual published service content',score,origin:'vector',lexical:0};
  assert.equal(serviceAnchorMatch(q,title),true);
  assert.equal(eligibleHybridCandidate(q,c,.65),true);
 }
 const unrelated={id:'x',collection:'services',entry_id:'s1',title:'Lens Antenna Design',url:'/services/lens/',text:'',score:.60,origin:'vector',lexical:0};
 assert.equal(eligibleHybridCandidate('What are the winning lottery numbers tomorrow?',unrelated,.65),false);
 assert.equal(eligibleHybridCandidate('What is the weather tomorrow in Tokyo?',{...unrelated,score:.59},.65),false);
});
test('two similarly named 3.6 GHz products are never silently conflated for an underspecified technical question',()=>{
 const docs=[
  {id:'a',collection:'products',entry_id:'a',title:'3.6 GHz Ceramic band-pass filter',url:'/a/',text:'',score:.6159159,origin:'vector',lexical:0},
  {id:'b',collection:'products',entry_id:'b',title:'3.6 GHz filter mixed ceramic conductor',url:'/b/',text:'',score:.717981,origin:'vector',lexical:0}
 ];
 assert.equal(ambiguousProductFocus('What substrate and resonator configuration is described for the ceramic RF filter centered near 3.6 GHz?',docs),true);
 assert.equal(ambiguousProductFocus('Explain the 3.6 GHz filter mixed ceramic conductor design',docs),false);
 assert.equal(ambiguousProductFocus('What is the weather in Tokyo?',docs),false);
});
test('admin diagnostics distinguish NO_EVIDENCE from missing or invalid citations',async()=>{
 const evidence=[{n:'1',kind:'chunk',title:'52 GHz SIW Bandpass',url:'/52-ghz/',text:'The waveguide uses layered conductors.',score:.6944}];
 const precomputedRetrieval={evidence,topScore:.6944,threshold:.65,matchedChunks:1,matchedCatalog:0,requiresChunks:true,retrievalMode:'vector'};
 const makeEnv=(response)=>({AI:{run:async()=>({response})}});
 const a=await answerQuestion(makeEnv('NO_EVIDENCE'),'How is the SIW bandpass built?',[],{debug:true,precomputedRetrieval});
 assert.equal(a.retrieval.generationFailure,'model_no_evidence');
 const b=await answerQuestion(makeEnv('It is layered, but no citation.'),'How is the SIW bandpass built?',[],{debug:true,precomputedRetrieval});
 assert.equal(b.retrieval.generationFailure,'citation_retry_exhausted');
 const c=await answerQuestion(makeEnv('The waveguide uses layered conductors [1].'),'How is the SIW bandpass built?',[],{debug:true,precomputedRetrieval});
 assert.equal(c.retrieval.generationFailure,'none');
 assert.equal(c.status,'answered');
});

// RF lexical corroboration and per-frequency isolation: generic rules, not fixture IDs.
import {frequencyConflict} from '../src/chatbot/hybrid.ts';
test('technical paraphrases can corroborate long-titled publications without bypassing vector floor',()=>{
 const examples=[
  ['How can continuously tunable directional couplers be arranged to steer a microwave beam?', 'Beamforming network based on novel continuously tunable couplers'],
  ['How can distributed split resonators help reduce the size and thickness of microwave filters?', 'Low-profile and low-volume distributed-split resonators and filters'],
  ['How is the microwave response of electrochromic oxide thin films characterized over temperature?', 'Variable Temperature Broadband Microwave and Millimeter-Wave Characterization of Electrochromic (WO3/LiNbO3/NiO) Thin Films']
 ];
 for(const [question,title] of examples){
  const affinity=titleAffinity(question,title);
  assert.ok(affinity>=.70,`Expected technical paraphrase titleAffinity >= .70, got ${affinity}`);
  const doc={id:'x',collection:'posts',entry_id:'doc',title,url:'/doc/',text:'Published article',score:.6,origin:'vector',lexical:0};
  assert.equal(eligibleHybridCandidate(question,doc,.65),true);
  assert.equal(eligibleHybridCandidate(question,{...doc,score:.54},.65),false);
 }
});
test('single GHz product selection does not mix different explicit center frequencies',()=>{
 const question='What filter construction is discussed for surface mounting around 52 GHz using SIW?';
 assert.equal(frequencyConflict(question,'49 GHz surface mount SIW Bandpass filter'),true);
 assert.equal(frequencyConflict(question,'52 GHz surface mount SIW Bandpass filter'),false);
 assert.equal(frequencyConflict('Compare the 46 GHz and 52 GHz SIW filters','46 GHz surface mount SIW filter'),false);
 const candidates=[
  {id:'49',collection:'products',entry_id:'p49',title:'49 GHz surface mount SIW Bandpass filter',url:'/49/',text:'Different 49 GHz device',score:.75,origin:'vector',lexical:0},
  {id:'52',collection:'products',entry_id:'p52',title:'52 GHz surface mount SIW Bandpass filter',url:'/52/',text:'52 GHz device',score:.69,origin:'vector',lexical:0},
 ];
 assert.deepEqual(rankHybrid(question,candidates,6,.65).map(c=>c.id),['52']);
});
test('power divider at 10 GHz is not removed merely because RF words are generic',()=>{
 const question='How is RF power divided in the published variable splitter around 10 GHz?';
 const candidates=[
  {id:'divider',collection:'products',entry_id:'p10',title:'10 GHz power divider',url:'/10/',text:'10 GHz power splitter',score:.7145,origin:'vector',lexical:0},
  {id:'other',collection:'products',entry_id:'p5',title:'5 GHz power divider',url:'/5/',text:'Other frequency',score:.85,origin:'vector',lexical:0}
 ];
 const result=rankHybrid(question,candidates,6,.65);
 assert.equal(result.length,1);assert.equal(result[0].id,'divider');
});

// Evidence organization must not use the Golden Set expected URL or forge a citation.
import {focusEvidence,formatEvidence} from '../src/chatbot/evidence-focus.ts';
test('phase-shifter evidence focus keeps specific leading paper before generic tutorials',()=>{
 const q='What are the tradeoffs between series and parallel reflection architectures for microwave phase shifting?';
 const e=[
  {n:'3',title:'How to design a phase shifter?',url:'/tutorial/',text:'Generic RF phase shifter design.',score:.60677,kind:'chunk'},
  {n:'1',title:'Series vs Parallel Reflection-type Phase Shifters',url:'/series-v-parallel/',text:'A comparison of series and parallel reflection architectures and insertion loss.',score:.64323,kind:'chunk'},
  {n:'2',title:'Phase shifter design',url:'/services/phase-shifter/',text:'General phase shifter design service.',score:.61614,kind:'chunk'}
 ];
 const result=formatEvidence(q,e);
 assert.equal(result.focused.primary?.url,'/series-v-parallel/');
 assert.match(result.snippets,/^PRIMARY DOCUMENT \[1\]/);
 assert.match(result.snippets,/SUPPORTING DOCUMENT \[3\]/);
});
test('PIM answer may cite a different actually supporting article; no forced golden citation',async()=>{
 const evidence=[
  {n:'1',kind:'chunk',title:'Mitigation of PIM on Planar Microstrip Circuits',url:'/other-pim/',text:'Applying Ta2O5 coating reduces electric field and passive intermodulation.',score:.7431},
  {n:'2',kind:'chunk',title:'Practical Mitigation of Passive Intermodulation in Microstrip Circuits',url:'/practical-pim/',text:'Practical PIM mitigation is discussed.',score:.6825}
 ];
 let payload;
 const env={AI:{run:async(_model,p)=>{payload=p;return {response:'Ta2O5 film can reduce electric field intensity [1].'};}}};
 const precomputedRetrieval={evidence,topScore:.7431,threshold:.65,matchedChunks:2,matchedCatalog:0,requiresChunks:true,retrievalMode:'hybrid'};
 const r=await answerQuestion(env,'How can unwanted passive intermodulation be reduced in microstrip RF circuitry?',[],{debug:true,precomputedRetrieval});
 assert.equal(r.status,'answered');
 assert.deepEqual(r.sources.map(s=>s.url),['/other-pim/']);
 assert.deepEqual(r.retrieval.citedSources,['/other-pim/']);
 assert.equal(r.retrieval.primarySource,'/practical-pim/');
 assert.equal(r.retrieval.evidenceStrategy,'expanded_after_primary');
 assert.ok(payload.messages[0].content.includes('Never add a citation merely because a document is marked primary'));
});
test('admin-only evidence focus diagnostics do not appear in public answer response',async()=>{
 const evidence=[{n:'1',kind:'chunk',title:'RF phase shifter',url:'/phase/',text:'Phase shift measured.',score:.75}];
 const precomputedRetrieval={evidence,topScore:.75,threshold:.65,matchedChunks:1,matchedCatalog:0,requiresChunks:true,retrievalMode:'vector'};
 const env={AI:{run:async()=>({response:'The paper describes phase shift [1].'})}};
 const debug=await answerQuestion(env,'Explain phase shifting',[],{debug:true,precomputedRetrieval});
 const publicR=await answerQuestion(env,'Explain phase shifting',[],{precomputedRetrieval});
 assert.equal(debug.retrieval.primarySource,'/phase/');assert.deepEqual(debug.retrieval.citedSources,['/phase/']);
 assert.equal(publicR.retrieval,undefined);
});
test('frequency-separated devices retain citation identities and do not merge at prompt formatting',()=>{
 const evidence=[
  {n:'1',kind:'chunk',title:'52 GHz surface mount SIW Bandpass',url:'/52/',text:'52 GHz filter has shielded package.',score:.6944},
  {n:'2',kind:'chunk',title:'49 GHz surface mount SIW Bandpass',url:'/49/',text:'49 GHz filter uses another band.',score:.72}
 ];
 const focus=focusEvidence('What construction is used near 52 GHz using SIW?',evidence);
 // Formatting does not mutate evidence, URLs, or citation markers; the actual
 // frequency-conflict filter remains upstream in retrieve.ts.
 assert.equal(evidence[0].n,'1');assert.equal(evidence[1].n,'2');
 assert.equal(new Set(focus.ordered.map(e=>e.url)).size,2);
});

// Staging trace 15: semantic leader was correctly rank 1 but an overly broad
// 'same GHz == ambiguous' gate removed ALL chunks (hybridFinal=[]).
test('10 GHz 1:2 power divider is not suppressed merely because a 1:16 design exists',async()=>{
 const q='How is RF power divided in the published variable splitter around 10 GHz?';
 const docs={
  a:{id:'a',collection:'products',entry_id:'a',title:'Variable 1 to 2 10 GHz power divider',url:'/10-ghz-power-divider-727/',text:'A 10 GHz branch-line coupler implements a variable 1-to-2 divider.'},
  b:{id:'b',collection:'products',entry_id:'b',title:'10 GHz 1:16 variable power divider',url:'/10-ghz-116-variable-power-divider-739/',text:'A different 1:16 power divider.'}
 };
 const matches=[{id:'a',score:.71448314},{id:'b',score:.68301564}];
 const {env}=ragEnv({chunks:docs,matches,threshold:.65,catalog:[],response:'The reported design uses a branch-line coupler [1].'});
 assert.equal(ambiguousProductFocus(q,[
  {...docs.a,score:.71448314,origin:'vector',lexical:0},
  {...docs.b,score:.68301564,origin:'vector',lexical:0}
 ]),false);
 const retrieval=await retrieve(env,q,'',{diagnostic:true});
 assert.ok(retrieval.trace.vectorOnly.some(x=>x.url===docs.a.url));
 assert.ok(retrieval.trace.hybridFinal.some(x=>x.url===docs.a.url));
 assert.equal(retrieval.evidence[0].url,docs.a.url);
});
test('ambiguous 3.6 GHz ceramic details remain blocked despite a stronger competing vector',()=>{
 const candidates=[
  {id:'a',collection:'products',entry_id:'a',title:'3.6 GHz Ceramic band-pass filter',url:'/a/',text:'',score:.6159159,origin:'vector',lexical:0},
  {id:'b',collection:'products',entry_id:'b',title:'3.6 GHz filter mixed ceramic conductor',url:'/b/',text:'',score:.717981,origin:'vector',lexical:0}
 ];
 assert.equal(ambiguousProductFocus('What substrate and resonator configuration is described for the ceramic RF filter centered near 3.6 GHz?',candidates),true);
});
test('isolated lexical title cannot suppress all otherwise-qualified vector chunks',()=>{
 const q='How is RF power divided in the published variable splitter around 10 GHz?';
 const candidates=[
  {id:'weakTitle',collection:'posts',entry_id:'weak',title:'Variable 1 to 2 10 GHz power divider',url:'/weak/',text:'',score:.56,origin:'vector',lexical:0},
  {id:'strongVector',collection:'posts',entry_id:'strong',title:'10 GHz variable power divider',url:'/strong/',text:'',score:.72,origin:'vector',lexical:0}
 ];
 const chosen=rankHybrid(q,candidates,6,.65);
 assert.ok(chosen.some(x=>x.id==='strongVector'));
});

// Vectorize-only lexical support: natural-language paraphrases are not exact titles.
test('beam steering natural-language phrasing reinforces a specific tunable-coupler paper',()=>{
 const q='How can continuously tunable directional couplers be arranged to steer a microwave beam?';
 const title='Beamforming Network Based on Novel Continuously Tunable Couplers';
 assert.ok(titleAffinity(q,title)>=.75);
 assert.equal(titleAffinity(q,'General microwave antenna design'),0);
});
test('low-profile split resonators match size and thickness concepts without a URL rule',()=>{
 const q='How can distributed split resonators help reduce the size and thickness of microwave filters?';
 const title='Low-profile and low-volume distributed-split resonators and filters';
 assert.ok(titleAffinity(q,title)>=.85);
 assert.ok(titleAffinity(q,'Completely unrelated antenna lens design')<.70);
});
test('strong lexical agreement never accepts a zero-similarity chunk',()=>{
 const q='How can distributed split resonators help reduce the size and thickness of microwave filters?';
 const c={id:'x',collection:'posts',entry_id:'a',url:'/a/',title:'Low-profile and low-volume distributed-split resonators and filters',score:.40,text:'Unrelated',origin:'vector',lexical:0};
 assert.equal(eligibleHybridCandidate(q,c,.65),false);
 assert.deepEqual(rankHybrid(q,[c],6,.65),[]);
});
test('evidence formatting retains more of a technical chunk while preserving citation marker',()=>{
 const text='A'.repeat(1500)+' technical detail at end';
 const e=[{n:'7',title:'Paper',url:'/paper/',text,score:.7,kind:'chunk'}];
 const result=formatEvidence('What technical detail?',e);
 assert.ok(result.snippets.includes('technical detail at end'));
 assert.ok(result.snippets.includes('[7] Paper'));
});

// Staging citation regressions: a specifically identified document should get
// one evidence-only generation chance before other publications are introduced.
import {directEvidenceFocus} from '../src/chatbot/evidence-focus.ts';
test('specific series-versus-parallel paper is eligible for source-local generation, not forced citation',async()=>{
 const q='What are the tradeoffs between series and parallel reflection architectures for microwave phase shifting?';
 const evidence=[
  {n:'1',kind:'chunk',title:'Series vs Parallel Reflection-type Phase Shifters',url:'/comparison/',text:'Series and parallel reflection circuits differ in achievable phase shift and insertion loss.',score:.6432},
  {n:'2',kind:'chunk',title:'How to design a phase shifter?',url:'/general/',text:'General phase shifter introduction.',score:.6067}
 ];
 const direct=directEvidenceFocus(q,evidence);
 assert.deepEqual(direct?.map(e=>e.url),['/comparison/']);
 const calls=[];
 const env={AI:{run:async(_model,payload)=>{calls.push(payload);return {response:'The circuits differ in phase range and insertion loss [1].'};}}};
 const r=await answerQuestion(env,q,[],{debug:true,precomputedRetrieval:{evidence,topScore:.6432,threshold:.65,matchedChunks:2,matchedCatalog:0,requiresChunks:true,retrievalMode:'hybrid'}});
 assert.equal(r.status,'answered');assert.equal(calls.length,1);
 assert.deepEqual(r.sources.map(x=>x.url),['/comparison/']);
 assert.equal(r.retrieval.evidenceStrategy,'primary_first');
 assert.ok(!calls[0].messages[1].content.includes('General phase shifter introduction'));
});
test('NO_EVIDENCE from focused document falls back to all evidence without fabricated citation',async()=>{
 const q='What are the tradeoffs between series and parallel reflection architectures for microwave phase shifting?';
 const evidence=[
  {n:'1',kind:'chunk',title:'Series vs Parallel Reflection-type Phase Shifters',url:'/comparison/',text:'Short abstract; no design specifics.',score:.6432},
  {n:'2',kind:'chunk',title:'How to design a phase shifter?',url:'/general/',text:'Reference comparison with circuit insertion-loss measurements.',score:.6067}
 ];
 const calls=[];
 const env={AI:{run:async(_model,payload)=>{calls.push(payload);return {response:calls.length===1?'NO_EVIDENCE':'The general paper describes insertion loss [2].'};}}};
 const r=await answerQuestion(env,q,[],{debug:true,precomputedRetrieval:{evidence,topScore:.6432,threshold:.65,matchedChunks:2,matchedCatalog:0,requiresChunks:true,retrievalMode:'hybrid'}});
 assert.equal(r.status,'answered');assert.equal(calls.length,2);
 assert.deepEqual(r.sources.map(x=>x.url),['/general/']);
 assert.equal(r.retrieval.evidenceStrategy,'expanded_after_primary');
 assert.ok(calls[1].messages[1].content.includes('Reference comparison'));
});
test('ambiguous studies or generic question never force one primary document',()=>{
 const generic='How can passive intermodulation be reduced in microstrip RF circuitry?';
 const evidence=[
  {n:'1',kind:'chunk',title:'Mitigation of Passive Intermodulation on Planar Microstrip Circuits with Distributed Current-Driven Nonlinearities',url:'/one/',text:'Coating reduces parasitic intermodulation.',score:.7431},
  {n:'2',kind:'chunk',title:'Practical Mitigation of Passive Intermodulation in Microstrip Circuits',url:'/two/',text:'Alternate mitigation technique.',score:.6825}
 ];
 assert.deepEqual(directEvidenceFocus(generic,evidence)?.map(e=>e.url),['/two/']);
 assert.equal(directEvidenceFocus('What is the design?',evidence),null);
});
test('focused pass cannot cite evidence absent from its actual prompt',async()=>{
 const q='What are the tradeoffs between series and parallel reflection architectures for microwave phase shifting?';
 const evidence=[
  {n:'1',kind:'chunk',title:'Series vs Parallel Reflection-type Phase Shifters',url:'/comparison/',text:'Phase shift and loss.',score:.6432},
  {n:'2',kind:'chunk',title:'How to design a phase shifter?',url:'/general/',text:'General guidance.',score:.6067}
 ];
 let calls=0;
 const env={AI:{run:async()=>({response:++calls===1?'The phase loss is reduced [2].':'A study reports phase shift and loss [1].'})}};
 const r=await answerQuestion(env,q,[],{precomputedRetrieval:{evidence,topScore:.6432,threshold:.65,matchedChunks:2,matchedCatalog:0,requiresChunks:true,retrievalMode:'hybrid'}});
 assert.equal(calls,2);assert.deepEqual(r.sources.map(x=>x.url),['/comparison/']);
});

// Source-selection regression: design-service phrasing should not silently
// demote a precisely matching service page behind a generic antenna tutorial.
test('design-oriented microstrip patch query focuses corroborated specific service',async()=>{
 const {focusEvidence,directEvidenceFocus}=await import('../src/chatbot/evidence-focus.ts');
 const question='What are the key design considerations for a printed microstrip patch antenna?';
 const e=[
  {n:'1',kind:'chunk',title:'How to design and tune a microstrip antenna?',url:'/how-to-design-microstrip/',text:'A general tutorial on microstrip antennas and tuning.',score:.760},
  {n:'2',kind:'chunk',title:'Microstrip patch antenna design',url:'/services/microstrip-patch-antenna-design/',text:'Patch size, substrate dielectric constant, operational frequency, radiation characteristics and impedance bandwidth affect antenna design.',score:.7176},
  {n:'3',kind:'chunk',title:'Broadbanding microstrip antennas using unequal patches',url:'/broadbanding/',text:'Bandwidth methods for printed antennas.',score:.728}
 ];
 assert.equal(focusEvidence(question,e).primary?.url,'/services/microstrip-patch-antenna-design/');
 assert.deepEqual(directEvidenceFocus(question,e)?.map(x=>x.n),['2']);
 let payload;
 const env={AI:{run:async(_model,p)=>{payload=p;return {response:'Key factors are patch size, dielectric substrate, impedance bandwidth, and radiation characteristics [2].'};}}};
 const r=await answerQuestion(env,question,[],{debug:true,precomputedRetrieval:{evidence:e,topScore:.760,threshold:.65,matchedChunks:3,matchedCatalog:0,requiresChunks:true,retrievalMode:'vector'}});
 assert.equal(r.status,'answered');
 assert.deepEqual(r.sources.map(s=>s.url),['/services/microstrip-patch-antenna-design/']);
 assert.equal(r.retrieval.evidenceStrategy,'primary_first');
 assert.ok(!payload.messages[1].content.includes('A general tutorial'));
});

test('specific service cannot override a much stronger vector article',async()=>{
 const {focusEvidence}=await import('../src/chatbot/evidence-focus.ts');
 const q='What are the key design considerations for a printed microstrip patch antenna?';
 const e=[
  {n:'1',kind:'chunk',title:'Microstrip patch antenna theory',url:'/specific-paper/',text:'Theory and measured impedance.',score:.89},
  {n:'2',kind:'chunk',title:'Microstrip patch antenna design',url:'/services/microstrip-patch-antenna-design/',text:'A service summary.',score:.67}
 ];
 assert.equal(focusEvidence(q,e).primary?.url,'/specific-paper/');
});

test('service focus never overrides non-design antenna questions',async()=>{
 const {focusEvidence}=await import('../src/chatbot/evidence-focus.ts');
 const q='How do unequal microstrip antenna patches improve bandwidth?';
 const e=[
  {n:'1',kind:'chunk',title:'Broadbanding microstrip antennas using unequal patches',url:'/broadbanding/',text:'Patch resonance.',score:.76},
  {n:'2',kind:'chunk',title:'Microstrip patch antenna design',url:'/services/microstrip-patch-antenna-design/',text:'A design service.',score:.74}
 ];
 assert.equal(focusEvidence(q,e).primary?.url,'/broadbanding/');
});

test('service focus does not bypass insufficient vector support',async()=>{
 const {focusEvidence}=await import('../src/chatbot/evidence-focus.ts');
 const q='What are the key design considerations for a printed microstrip patch antenna?';
 const e=[
  {n:'1',kind:'chunk',title:'How to design and tune a microstrip antenna?',url:'/generic/',text:'A relevant study.',score:.75},
  {n:'2',kind:'chunk',title:'Microstrip patch antenna design',url:'/services/microstrip-patch-antenna-design/',text:'An insufficiently related service.',score:.60}
 ];
 assert.equal(focusEvidence(q,e).primary?.url,'/generic/');
});

// Admin-only diagnostic stability report: measure repeatability, never fudge scores.
import {stabilityReport} from '../packages/drbulja-chatbot/admin/stability.ts';
function stabilityFixture(citation=true, selected='/expected/', cited='/expected/'){
 return Array.from({length:40},(_,id)=>({id,question:`Q${id}`,retrieval_pass:true,automated_pass:citation,reason:citation?'citation_check_passed_manual_review_required':'expected_source_not_cited',selected_sources:[{url:selected}],cited_sources:[{url:cited}],generation_debug:{primarySource:selected,evidenceStrategy:'primary_first'}}));
}
test('stability report rejects incomplete runs and requires three complete passes',()=>{
 const incomplete=stabilityReport([{started_at:'a',finished_at:'b',cases:stabilityFixture().slice(0,39)}]);
 assert.equal(incomplete.complete_runs,0);assert.equal(incomplete.valid_for_stability_gate,false);
 const runs=[1,2].map(i=>({started_at:String(i),finished_at:String(i),cases:stabilityFixture()}));
 assert.equal(stabilityReport(runs).all_runs_meet_target,false);
 runs.push({started_at:'3',finished_at:'3',cases:stabilityFixture()});
 assert.equal(stabilityReport(runs).all_runs_meet_target,true);
});
test('stability report identifies citation randomness when retrieval selection stays fixed',()=>{
 const runs=[1,2,3].map(i=>({started_at:String(i),finished_at:String(i),cases:stabilityFixture()}));
 runs[1].cases[6]={...runs[1].cases[6],automated_pass:false,reason:'expected_source_not_cited',cited_sources:[{url:'/alternative/'}]};
 const report=stabilityReport(runs);
 assert.deepEqual(report.volatile_cases,[7]);assert.equal(report.cases[6].likely_layer,'generation_or_citation_changed');assert.equal(report.cases[6].selection_stable,true);
 assert.equal(report.all_runs_meet_target,true); // 19/20 clears 90% in the scientific cohort.
});
test('stability report identifies changing retrieval and does not conflate generation changes',()=>{
 const runs=[1,2,3].map(i=>({started_at:String(i),finished_at:String(i),cases:stabilityFixture()}));
 runs[2].cases[16]={...runs[2].cases[16],retrieval_pass:false,automated_pass:false,reason:'expected_source_not_selected',selected_sources:[{url:'/different/'}]};
 const report=stabilityReport(runs);
 assert.equal(report.cases[16].likely_layer,'retrieval_selection_changed');assert.deepEqual(report.volatile_cases,[17]);
});

// Staging stability: 7th semantic query has stable Vectorize output but
// citation flips when both papers are passed to the same generation call.
test('procedure-focused question promotes vector-corroborated practical methods without forced citation',async()=>{
 const q='How can unwanted passive intermodulation be reduced in microstrip RF circuitry?';
 const evidence=[
  {n:'1',kind:'chunk',title:'Mitigation of Passive Intermodulation on Planar Microstrip Circuits with Distributed Current-Driven Nonlinearities',url:'/mechanism/',text:'Nonlinear electric field and a coating decrease the PIM level.',score:.7431},
  {n:'2',kind:'chunk',title:'Practical Mitigation of Passive Intermodulation in Microstrip Circuits',url:'/practical/',text:'A practical technique to reduce passive intermodulation in microstrip circuits is described.',score:.6825}
 ];
 assert.equal(focusEvidence(q,evidence).primary?.url,'/practical/');
 assert.deepEqual(directEvidenceFocus(q,evidence)?.map(e=>e.n),['2']);
 let payload;
 const env={AI:{run:async(_model,p)=>{payload=p;return {response:'A practical method is described for reducing PIM in microstrip circuits [2].'};}}};
 const r=await answerQuestion(env,q,[],{debug:true,precomputedRetrieval:{evidence,topScore:.7431,threshold:.65,matchedChunks:2,matchedCatalog:0,requiresChunks:true,retrievalMode:'hybrid'}});
 assert.equal(r.status,'answered');assert.deepEqual(r.sources.map(s=>s.url),['/practical/']);
 assert.equal(r.retrieval.evidenceStrategy,'primary_first');
 assert.ok(!payload.messages[1].content.includes('Nonlinear electric field'));
});
test('practical framing alone cannot override a large vector deficit or unrelated subject',()=>{
 const q='How can unwanted passive intermodulation be reduced in microstrip RF circuitry?';
 const mech={n:'1',kind:'chunk',title:'Mitigation of Passive Intermodulation on Planar Microstrip Circuits',url:'/mechanism/',text:'A relevant technical method.',score:.82};
 const practical={n:'2',kind:'chunk',title:'Practical Mitigation of Passive Intermodulation in Microstrip Circuits',url:'/practical/',text:'Practical method.',score:.67};
 assert.equal(focusEvidence(q,[mech,practical]).primary?.url,'/mechanism/');
 const unrelated={...practical,title:'Practical Implementation Techniques for Ceramic Antenna Housing',score:.77};
 assert.equal(focusEvidence(q,[mech,unrelated]).primary?.url,'/mechanism/');
});
test('practical focus never applies to theory questions that do not request a procedure',()=>{
 const q='What causes passive intermodulation in planar microstrip circuits?';
 const a={n:'1',kind:'chunk',title:'Mitigation of Passive Intermodulation on Planar Microstrip Circuits with Distributed Current-Driven Nonlinearities',url:'/mechanism/',text:'Field-driven physics of intermodulation.',score:.7431};
 const b={n:'2',kind:'chunk',title:'Practical Mitigation of Passive Intermodulation in Microstrip Circuits',url:'/practical/',text:'Mitigation method.',score:.6825};
 assert.equal(focusEvidence(q,[a,b]).primary?.url,'/mechanism/');
 assert.ok(!directEvidenceFocus(q,[a,b])?.some(e=>e.url==='/practical/'));
});

// Controlled citation recovery: preserve evidence validation rather than
// attaching the expected Golden URL after a failed answer.
const recoveryQ='What are the tradeoffs between series and parallel reflection architectures for microwave phase shifting?';
const recoveryEvidence=[
 {n:'1',kind:'chunk',title:'Series vs Parallel Reflection-type Phase Shifters',url:'/series-parallel/',text:'Series and parallel reflection topologies differ in achievable phase shift and insertion loss.',score:.6432},
 {n:'2',kind:'chunk',title:'How to design a phase shifter?',url:'/phase-shifter-guide/',text:'General introduction to phase shifter design.',score:.607}
];
const recoveryRetrieval={evidence:recoveryEvidence,topScore:.6432,threshold:.65,matchedChunks:2,matchedCatalog:0,requiresChunks:true,retrievalMode:'hybrid'};
test('Case 6 retry: invalid focused and expanded citations recover from original supported text on third attempt',async()=>{
 const calls=[];
 const answers=['The designs differ in insertion loss but no citation.','These designs differ in loss [99].','The two architectures differ in phase shift and insertion loss [1].'];
 const env={AI:{run:async(_model,payload)=>{calls.push(payload);return {response:answers[calls.length-1]};}}};
 const r=await answerQuestion(env,recoveryQ,[],{debug:true,precomputedRetrieval:recoveryRetrieval});
 assert.equal(r.status,'answered');assert.equal(calls.length,3);
 assert.equal(r.retrieval.evidenceStrategy,'primary_retry_after_expansion');
 assert.deepEqual(r.sources.map(x=>x.url),['/series-parallel/']);
 assert.deepEqual(r.retrieval.generationAttempts.map(x=>x.outcome),['missing_citation','invalid_marker','accepted']);
 assert.deepEqual(r.retrieval.generationAttempts[1].markers,['99']);
 assert.equal(calls[2].temperature,0);
 assert.ok(!calls[2].messages[1].content.includes('General introduction to phase shifter'));
});
test('NO_EVIDENCE from primary is respected and never retried against the same insufficient document',async()=>{
 const calls=[];
 const env={AI:{run:async(_model,payload)=>{calls.push(payload);return {response:['NO_EVIDENCE','Expanded answer but no citation.','Expanded answer still no citation.'][calls.length-1]};}}};
 const r=await answerQuestion(env,recoveryQ,[],{debug:true,precomputedRetrieval:recoveryRetrieval});
 assert.equal(r.status,'no_match');assert.equal(r.retrieval.generationFailure,'citation_retry_exhausted');
 assert.equal(calls.length,3);
 assert.ok(calls[2].messages[1].content.includes('General introduction to phase shifter'));
 assert.deepEqual(r.retrieval.generationAttempts.map(x=>x.scope),['primary','expanded','expanded']);
});
test('NO_EVIDENCE in expanded evidence stops retries rather than forcing a citation',async()=>{
 let calls=0;
 const env={AI:{run:async()=>({response:++calls===1?'An answer with no marker.':'NO_EVIDENCE'})}};
 const r=await answerQuestion(env,recoveryQ,[],{debug:true,precomputedRetrieval:recoveryRetrieval});
 assert.equal(r.status,'no_match');assert.equal(calls,2);
 assert.equal(r.retrieval.generationFailure,'model_no_evidence');
});
test('citation-recovery diagnostics are hidden in public answer and invalid markers never appear in sources',async()=>{
 let calls=0;
 const env={AI:{run:async()=>({response:++calls===3?'Unsupported technical assertion [999].':'No numbered markers here.'})}};
 const r=await answerQuestion(env,recoveryQ,[],{debug:true,precomputedRetrieval:recoveryRetrieval});
 assert.equal(r.status,'no_match');assert.equal(r.retrieval.generationFailure,'citation_retry_exhausted');
 assert.equal(r.retrieval.generationAttempts.length,3);
 assert.deepEqual(r.sources.map(x=>x.url),['/contact/']);
 const publicR=await answerQuestion({AI:{run:async()=>({response:'Evidence supports the phase shift difference [1].'})}},recoveryQ,[],{precomputedRetrieval:recoveryRetrieval});
 assert.equal('retrieval' in publicR,false);
});
