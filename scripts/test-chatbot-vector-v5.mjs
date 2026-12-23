import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {ANSWER_MODEL} from '../src/chatbot/shared.ts';
import {extractText} from '../src/chatbot/extract.ts';
import {runAnswerModel} from '../src/chatbot/openai-generation.ts';
import {buildFacetPlan,facetCoverageIssues} from '../src/chatbot/facet-contract.ts';
import {retrieveStructured} from '../src/chatbot/structured-retrieve.ts';
import {answerQuestion} from '../src/chatbot/answer.ts';
const seed=JSON.parse(readFileSync(new URL('../seed/seed.json',import.meta.url),'utf8'));
const cases=JSON.parse(readFileSync(new URL('./chatbot-vector-v5-17-cases.json',import.meta.url),'utf8'));
const documents=['posts','products','pages','services'].flatMap(collection=>(seed.content[collection]||[]).map(record=>({...record,collection,title:record.data?.title??''})));
const source={id:'s1',text:'The 52 GHz SIW filter has a passband of 50.4–54.2 GHz. The insertion loss is less than 2.5 dB. Size (LxWxH) 9.3 x 3.1 x 0.37 mm³.'};
const question='Describe the 52 GHz SIW filter passband, insertion loss, and physical dimensions with units.';
const answer='The 52 GHz SIW filter passband is 50.4–54.2 GHz. The insertion loss is less than 2.5 dB. Physical dimensions: 9.3 × 3.1 × 0.37 mm³.';
const rtps='Measurements indicate that the parallel circuit configuration achieves a variable phase shift up to 288o with a corresponding Figure-of-Merit (FoM) of about 88 deg/dB, while the series resonant circuit exhibits a variation of phase up to 260o with a FoM of about 94 deg/dB.';

test('17 multilingual regression questions refer to scientific content actually present in the WordPress seed',()=>{
 assert.equal(cases.length,17);
 for(const c of cases){
  assert.ok(c.question.length>20&&c.canonicalEnglishQuestion.length>20,c.name);
  for(const slug of c.expectedSlugs){assert.ok(documents.some(d=>d.slug.startsWith(slug)),`${c.name}: source ${slug} missing from seed`);}
 }
});
test('SIW source local checks accept all accurate passband, insertion-loss, dimensions values',()=>{
 const plan=buildFacetPlan(question,source.text);
 assert.deepEqual(plan.obligations.map(o=>o.id),['spec_passband','spec_insertion_loss','spec_dimensions']);
 const items=plan.obligations.map(o=>({text:answer,obligationIds:[o.id],sourceIds:['s1']}));
 assert.deepEqual(facetCoverageIssues(plan,items,[source]),[]);
});
test('SIW source local checks reject a wrongly attributed numeric value',()=>{
 const plan=buildFacetPlan(question,source.text);
 const items=[{text:'Passband 47.1–51.2 GHz.',obligationIds:['spec_passband'],sourceIds:['s1']},{text:'Insertion loss 2.5 dB.',obligationIds:['spec_insertion_loss'],sourceIds:['s1']},{text:'Dimensions 10.93 × 2.9 × 0.37 mm³.',obligationIds:['spec_dimensions'],sourceIds:['s1']}];
 const issues=facetCoverageIssues(plan,items,[source]);
 assert.ok(issues.includes('unsubstantiated_facet:spec_passband'));
 assert.ok(issues.includes('unsubstantiated_facet:spec_dimensions'));
});
test('SIW 46/49/52 GHz passband, insertion and dimensions match the actual seed scientific body',()=>{
 const fixtures=[
  [46,'43.6–47.9','2','10.93 × 2.9 × 0.37'],
  [49,'47.1–51.2','2','10.06 × 2.9 × 0.37'],
  [52,'50.4–54.2','2.5','9.3 × 3.1 × 0.37'],
 ];
 for(const [freq,passband,loss,size] of fixtures){
  const entry=seed.content.products.find(e=>e.slug.startsWith(`${freq}-ghz-surface-mount`));
  assert.ok(entry,`${freq} GHz missing from seed`);
  const sourceText=extractText(entry.data),question=`Describe ${freq} GHz SIW passband insertion loss and physical dimensions with units.`;
  const plan=buildFacetPlan(question,sourceText);
  assert.deepEqual(plan.obligations.map(x=>x.id),['spec_passband','spec_insertion_loss','spec_dimensions']);
  const answer=`Passband: ${passband} GHz. Insertion loss: less than ${loss} dB. Dimensions: ${size} mm³.`;
  const items=plan.obligations.map(x=>({text:answer,obligationIds:[x.id],sourceIds:['s1']}));
  assert.deepEqual(facetCoverageIssues(plan,items,[{id:'s1',text:sourceText}]),[],`${freq} GHz source`);
 }
});
test('RTPS original WordPress 288o/260o notation is equivalent to degrees but not swapped',()=>{
 const plan=buildFacetPlan('Compare series vs parallel phase shifters at 2.3 GHz: maximum phase shift and FoM of each.',rtps);
 const ids=['parallel_phase','series_phase','parallel_fom','series_fom'];
 const good='Parallel phase shift 288° with FoM 88 deg/dB; series phase shift 260° with FoM 94 deg/dB.';
 const items=ids.map(id=>({text:good,obligationIds:[id],sourceIds:['s1']}));
 assert.deepEqual(facetCoverageIssues({...plan,obligations:plan.obligations.filter(o=>ids.includes(o.id))},items,[{id:'s1',text:rtps}]),[]);
 const bad=ids.map(id=>({text:'Parallel phase shift 260° with FoM 88 deg/dB; series phase shift 288° with FoM 94 deg/dB.',obligationIds:[id],sourceIds:['s1']}));
 assert.ok(facetCoverageIssues(plan,bad,[{id:'s1',text:rtps}]).includes('unsubstantiated_facet:parallel_phase'));
});
test('GPT-4o mini used without reasoning effort and with strict JSON; BGE-M3 unchanged',async()=>{
 let body;
 const env={OPENAI_API_KEY:'mock',__chatbotOpenAIFetch:async(_u,init)=>{body=JSON.parse(init.body);return {ok:true,headers:new Headers(),json:async()=>({status:'completed',output_text:'{"ok":true}'})}}};
 const prev=console.info;console.info=()=>{};
 try{await runAnswerModel(env,{messages:[{role:'user',content:'test'}],max_tokens:80,jsonSchema:{name:'audit',schema:{type:'object',additionalProperties:false,required:['ok'],properties:{ok:{type:'boolean'}}}}});}
 finally{console.info=prev;}
 assert.equal(ANSWER_MODEL,'gpt-4o-mini');assert.equal(body.model,'gpt-4o-mini');assert.equal('reasoning' in body,false);assert.equal(body.max_output_tokens,512);
 assert.equal(body.text.format.strict,true);
});
function fixture(){
 const db=new DatabaseSync(':memory:');db.exec(`CREATE TABLE chatbot_settings(id INTEGER PRIMARY KEY,min_score REAL);INSERT INTO chatbot_settings VALUES(1,.69);
 CREATE TABLE chatbot_chunks(id TEXT PRIMARY KEY,collection TEXT,entry_id TEXT,title TEXT,url TEXT,heading TEXT,text TEXT,status TEXT);
 CREATE TABLE ec_posts(id TEXT PRIMARY KEY,status TEXT,locale TEXT,deleted_at TEXT);
 CREATE TABLE ec_pages(id TEXT PRIMARY KEY,status TEXT,locale TEXT,deleted_at TEXT);
 CREATE TABLE ec_products(id TEXT PRIMARY KEY,status TEXT,locale TEXT,deleted_at TEXT);
 CREATE TABLE ec_services(id TEXT PRIMARY KEY,status TEXT,locale TEXT,deleted_at TEXT);`);
 const sqls=[];
 const env={
  CHATBOT_RAG_ARCHITECTURE:'structured_vector_v2',
  DB:{prepare(sql){
   sqls.push(sql);
   return {
    first:async()=>db.prepare(sql).get()??null,
    bind(...args){return {
     first:async()=>db.prepare(sql).get(...args)??null,
     all:async()=>({results:db.prepare(sql).all(...args)})
    };}
   };
  }},
  AI:{run:async()=>({data:[Array(1024).fill(.1)]})},
  CHATBOT_VECTORS:{query:async()=>({matches:[{id:'v1',score:.86}]})}
 };
 db.prepare('INSERT INTO ec_posts VALUES(?,?,?,?)').run('doc','published','en',null);
 for(const [id,text] of [['v1','The measured 2.3 GHz phase shift is 288o and 260o.'],['v2','The parallel FoM is 88 deg/dB while the series FoM is 94 deg/dB.']])db.prepare('INSERT INTO chatbot_chunks VALUES(?,?,?,?,?,?,?,?)').run(id,'posts','doc','Series vs Parallel Reflection-type Phase Shifters','/series-vs-parallel-reflection-type-phase-shifters-114/','Results',text,'active');
 return {env,sqls};
}
test('Vectorize-picked document may resolve additional same-document chunks by IDs only',async()=>{
 const {env,sqls}=fixture();
 const r=await retrieveStructured(env,'Compare series and parallel phase shifter performance at 2.3 GHz');
 assert.equal(r.retrievalMode,'vector');assert.equal(r.evidence.length,2);
 assert.ok(r.evidence.some(e=>e.text.includes('88 deg/dB')));
 assert.ok(sqls.every(sql=>!/\bLIKE\b|\bMATCH\b|\bbm25\b|\bfts5\b/i.test(sql)));
});
test('Vector-only count queries do not bypass retrieval using CMS count SQL',async()=>{
 const {env,sqls}=fixture();env.CHATBOT_VECTORS.query=async()=>({matches:[]});
 const r=await answerQuestion(env,'How many patents are on the site?',[],{});
 assert.equal(r.status,'generation_failed');assert.ok(!sqls.some(sql=>/\bCOUNT\s*\(/i.test(sql)));
});
