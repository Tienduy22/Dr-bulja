import test from 'node:test';
import assert from 'node:assert/strict';
import {identifyQuestionLanguage,presentInQuestionLanguage,answerInDetectedLanguage} from '../src/chatbot/multilingual.ts';

function mock(...outputs){
 const requests=[];
 const env={OPENAI_API_KEY:'fixture-test-key',async __chatbotOpenAIFetch(url,opts){
  const payload=JSON.parse(opts.body);requests.push(payload);
  const next=outputs.shift();
  const value=typeof next==='function'?next(payload):next;
  return new Response(JSON.stringify({status:'completed',output:[{type:'message',content:[{type:'output_text',text:typeof value==='string'?value:JSON.stringify(value)}]}]}),{status:200});
 }};
 return {env,requests};
}
const PASS={faithful:true,complete:true,scientifically_precise:true,correct_language:true,question_faithful:true,issues:[]};
const SRC={answer:'**At 52 GHz**, insertion loss is **<2.5 dB** [1].\n- Size: **9.3 × 3.1 × 0.37 mm** [1]\n- [Technical datasheet](/52-ghz-filter/)',sources:[{n:'1',title:'52 GHz filter',url:'/52-ghz-filter/'}],status:'answered',topScore:.72};
function validTranslation(request){
 const {lines}=JSON.parse(request.input[0].content);
 const translated=lines.map(({text})=>text.replace('At ','Ở ').replace('insertion loss is','suy hao chèn là').replace('Size:','Kích thước:').replace('[Technical datasheet]','[Tài liệu kỹ thuật]'));
 return {lines:translated};
}

test('English questions use the canonical v3 path without extra model calls or translation',async()=>{
 const {env,requests}=mock();
 let seen='';
 const result=await answerInDetectedLanguage(env,'What are the SIW filter specifications?',[],false,async q=>{seen=q;return SRC;});
 assert.equal(seen,'What are the SIW filter specifications?');
 assert.equal(result.answer,SRC.answer);
 assert.strictEqual(result.sources,SRC.sources);
 assert.equal(requests.length,0);
});

test('Vietnamese language is detected and the scientific question is translated faithfully into English for search',async()=>{
 const {env,requests}=mock({language_code:'vi',language_name:'Vietnamese',english_question:'What is the insertion loss at 52 GHz?'});
 const route=await identifyQuestionLanguage(env,'Suy hao chèn tại 52 GHz là bao nhiêu?');
 assert.equal(route.code,'vi');assert.equal(route.englishQuestion,'What is the insertion loss at 52 GHz?');
 assert.equal(requests[0].model,'gpt-4o-mini');
});

test('non-English user gets fully formatted translated answer with unchanged numbers, links and citations, then independent semantic audit',async()=>{
 const {env,requests}=mock(
  {language_code:'vi',language_name:'Vietnamese',english_question:'What are the SIW filter specifications at 52 GHz?'},
  validTranslation, PASS);
 let canonicalQuery='';
 const answer=await answerInDetectedLanguage(env,'Thông số bộ lọc SIW tại 52 GHz là gì?',[],true,async q=>{canonicalQuery=q;return SRC;});
 assert.equal(canonicalQuery,'What are the SIW filter specifications at 52 GHz?');
 assert.equal(answer.status,'answered');
 assert.equal(answer.language.translation,'verified');
 assert.match(answer.answer,/\*\*Ở 52 GHz\*\*/);
 assert.match(answer.answer,/suy hao chèn là \*\*<2.5 dB\*\*/);
 assert.match(answer.answer,/^- Kích thước: \*\*9\.3 × 3\.1 × 0\.37 mm\*\* \[1\]$/m);
 assert.match(answer.answer,/^- \[Tài liệu kỹ thuật\]\(\/52-ghz-filter\/\)$/m);
 assert.deepEqual(answer.sources,SRC.sources);
 assert.equal(requests.length,3);
 assert.ok(requests.every(x=>x.model==='gpt-4o-mini'));
});

test('explicit reply-language instruction overrides English question language',async()=>{
 const {env}=mock({language_code:'ja',language_name:'Japanese',english_question:'How does a 2.3 GHz phase shifter work?'});
 const route=await identifyQuestionLanguage(env,'How does a 2.3 GHz phase shifter work? Answer in Japanese.');
 assert.equal(route.code,'ja');
 assert.equal(route.englishQuestion,'How does a 2.3 GHz phase shifter work?');
});

test('question classification must preserve exact numerical facts',async()=>{
 const {env}=mock(
  {language_code:'vi',language_name:'Vietnamese',english_question:'What happened at 36 GHz?'},
  {language_code:'vi',language_name:'Vietnamese',english_question:'What happened at 36 GHz?'});
 const choice=await identifyQuestionLanguage(env,'Điều gì xảy ra tại 3.6 GHz?');
 assert.equal(choice.englishQuestion,'Điều gì xảy ra tại 3.6 GHz?');
 assert.equal(choice.detector,'script_fallback');
});

test('translation missing citation or a measured value is rejected, not silently delivered',async()=>{
 const {env,requests}=mock(
  request=>{const obj=validTranslation(request);obj.lines[0]=obj.lines[0].replace('@@LOCK_0_0@@','');return obj;},
  request=>{const obj=validTranslation(request);obj.lines[0]=obj.lines[0].replace(/@@LOCK_0_\d+@@/,'');return obj;});
 const localized=await presentInQuestionLanguage(env,SRC,{code:'vi',name:'Vietnamese',englishQuestion:'...',detector:'model'},true);
 assert.equal(localized.status,'generation_failed');
 assert.deepEqual(localized.sources,SRC.sources);
 assert.match(localized.answer,/Chưa thể xác minh/);
 assert.equal(localized.language.translation,'rejected');
 assert.equal(requests.length,3);
});

test('translation with valid structure but fact omission is rejected by semantic audit then retried',async()=>{
 const {env,requests}=mock(validTranslation,
  {faithful:false,complete:false,scientifically_precise:true,correct_language:true,issues:['measurement_omitted']},
  validTranslation,PASS);
 const localized=await presentInQuestionLanguage(env,SRC,{code:'vi',name:'Vietnamese',englishQuestion:'...',detector:'model'},true);
 assert.equal(localized.status,'answered');
 assert.equal(localized.language.attempts,2);
 assert.equal(requests.length,4);
});

test('semantic audit failures fail closed after two attempts, protecting unverified scientific content',async()=>{
 const {env}=mock(validTranslation,{faithful:false,complete:false,scientifically_precise:false,correct_language:true,issues:['negative_changed']},
  validTranslation,{faithful:true,complete:false,scientifically_precise:true,correct_language:true,issues:['missing_condition']});
 const localized=await presentInQuestionLanguage(env,SRC,{code:'vi',name:'Vietnamese',englishQuestion:'...',detector:'model'},true);
 assert.equal(localized.status,'generation_failed');
 assert.deepEqual(localized.sources,SRC.sources);
 assert.match(localized.answer,/Vui lòng thử lại/);
});

test('preserve exact link destinations and CMS numeric totals in a translated listing',async()=>{
 const listing={answer:'There are **5 published services**.\n- [Lens Antenna Design](/services/lens-antenna-design/)\n- [Phase shifter](/services/phase-shifter-design/)',sources:[{n:'1',title:'Services',url:'/services/'}],status:'answered',topScore:1};
 const {env}=mock(request=>{const lines=JSON.parse(request.input[0].content).lines.map(u=>u.text.replace('There are','Có').replace('published services','dịch vụ đã xuất bản').replace('[Lens Antenna Design]','[Thiết kế ăng-ten thấu kính]').replace('[Phase shifter]','[Bộ dịch pha]'));return {lines};},PASS);
 const result=await presentInQuestionLanguage(env,listing,{code:'vi',name:'Vietnamese',englishQuestion:'...',detector:'model'});
 assert.equal(result.status,'answered');
 assert.match(result.answer,/Có \*\*5 dịch vụ đã xuất bản\*\*/);
 assert.match(result.answer,/\[Thiết kế ăng-ten thấu kính\]\(\/services\/lens-antenna-design\/\)/);
 assert.match(result.answer,/\[Bộ dịch pha\]\(\/services\/phase-shifter-design\/\)/);
 assert.deepEqual(result.sources,listing.sources);
});

test('authenticated chatbot preview must not rewrite a verified Vietnamese answer in English',async()=>{
 const {presentVerifiedAnswer}=await import('../src/chatbot/answer-presentation.ts');
 const {env,requests}=mock();
 const verified={...SRC,answer:'**Ở 52 GHz**, suy hao chèn dưới **2.5 dB** [1].',localization:{code:'vi',verified:true}};
 const output=await presentVerifiedAnswer(env,'Thông số bộ lọc?',verified);
 assert.equal(output.presentation_status,'localized_preserved');
 assert.equal(output.answer,verified.answer);
 assert.equal(requests.length,0);
});

test('Vietnamese decimal notation 3,6 GHz is preserved numerically through English search rephrasing',async()=>{
 const {env}=mock({language_code:'vi',language_name:'Vietnamese',english_question:'What happens at 3.6 GHz?'});
 const choice=await identifyQuestionLanguage(env,'Điều gì xảy ra tại 3,6 GHz?');
 assert.equal(choice.code,'vi');
 assert.equal(choice.englishQuestion,'What happens at 3.6 GHz?');
});

test('Vietnamese CMS count follows canonical English CMS routing, then translates without modifying total or source',async()=>{
 const {answerQuestion}=await import('../src/chatbot/answer.ts');
 const {env}=mock(
  {language_code:'vi',language_name:'Vietnamese',english_question:'How many products are published on the website?'},
  request=>{const {lines}=JSON.parse(request.input[0].content);return {lines:lines.map(x=>x.text.replace('There are','Có').replace('published products','sản phẩm đã xuất bản').replace('on Dr. Bulja’s website','trên website Dr. Bulja').replace('English-language CMS entries','các mục CMS tiếng Anh'))};},PASS);
 env.CHATBOT_RAG_ARCHITECTURE='simple_grounded_v1';
 env.DB={prepare(sql){return {bind(){return this;},async all(){
  if(sql.includes('FROM ec_products'))return {results:[
   {id:'a',slug:'sample-a',title:'A',live_revision_id:null},
   {id:'b',slug:'sample-b',title:'B',live_revision_id:null}]};
  return {results:[]};
 },async first(){return null;}};}};
 const answer=await answerQuestion(env,'Website có bao nhiêu sản phẩm đang xuất bản?');
 assert.equal(answer.status,'answered');
 assert.match(answer.answer,/Có \*\*2 sản phẩm đã xuất bản\*\*/);
 assert.equal(answer.sources[0].url,'/products/');
});

test('Markdown table column separators and alignment are preserved',async()=>{
 const result={answer:'| Filter | Loss |\n| --- | --- |\n| A52SNV1 | 2.5 dB |',sources:[],status:'answered',topScore:0.5};
 const {env}=mock(request=>{const {lines}=JSON.parse(request.input[0].content);return {lines:lines.map(x=>x.text.replace('Filter','Bộ lọc').replace('Loss','Suy hao'))};},PASS);
 const rendered=await presentInQuestionLanguage(env,result,{code:'vi',name:'Vietnamese',englishQuestion:'...',detector:'model'});
 assert.equal(rendered.status,'answered');
 assert.equal(rendered.answer.split('\n').length,3);
 assert.match(rendered.answer,/\| --- \| --- \|/);
});

test('scientific inequality signs around measured values cannot be reversed by translation',async()=>{
 const {env,requests}=mock(request=>{
  const {lines}=JSON.parse(request.input[0].content);
  return {lines:lines.map(u=>u.text.replace('insertion loss is','suy hao chèn là').replace('@@LOCK_0_1@@','>@@LOCK_0_1@@'))};
 },request=>{
  const {lines}=JSON.parse(request.input[0].content);
  return {lines:lines.map(u=>u.text.replace('@@LOCK_0_1@@','>@@LOCK_0_1@@'))};
 });
 const result=await presentInQuestionLanguage(env,SRC,{code:'vi',name:'Vietnamese',englishQuestion:'...',detector:'model'});
 assert.equal(result.status,'generation_failed');
 assert.equal(requests.length,3,'comparison operator corruption fails deterministic guard before semantic audit');
});

test('English query paraphrase with omitted scientific requirement is rejected during final bilingual audit',async()=>{
 const {env}=mock({language_code:'vi',language_name:'Vietnamese',english_question:'What frequency does the filter operate at?'},
  validTranslation,
  {...PASS,question_faithful:false,issues:['query_scope_dropped']},
  validTranslation,
  {...PASS,question_faithful:false,issues:['query_scope_dropped']});
 const answer=await answerInDetectedLanguage(env,'Bộ lọc hoạt động ở tần số bao nhiêu, và suy hao chèn bao nhiêu?',[],false,async()=>SRC);
 assert.equal(answer.status,'generation_failed');
});

test('Vietnamese profile introductions route to the published About record, even with Mr. and surname-only phrasing',async()=>{
 const {routeQuestion}=await import('../src/chatbot/question-router.ts');
 for(const q of ['Introduce Mr. Bulja, please.','Tell me about Bulja.','Who is Dr Senad Bulja?','Describe Mr Bulja’s professional background.']){
  const route=routeQuestion(q);
  assert.equal(route.kind,'about_lookup',q);
  assert.equal(route.entity,'Dr. Senad Bulja',q);
 }
 assert.equal(routeQuestion('What is the insertion loss in the Bulja phase shifter?').kind,'rag');
});

test('a Vietnamese user prompt is canonically routed to About and has sufficient translation output budget',async()=>{
 const bio={answer:'Dr. Senad Bulja is a researcher and inventor with over 70 filed patents. His profile describes research at Nokia Bell Laboratories between 2010 and 2020. [1]',sources:[{n:'1',title:'About',url:'/about/'}],status:'answered',topScore:.65};
 const {env,requests}=mock(
  {language_code:'vi',language_name:'Vietnamese',english_question:'Who is Dr. Senad Bulja and what is his professional background?'},
  request=>{const {lines}=JSON.parse(request.input[0].content);return {lines:lines.map(x=>x.text.replace('is a researcher and inventor with over','là nhà nghiên cứu và nhà phát minh với hơn').replace('filed patents','bằng sáng chế đã nộp').replace('His profile describes research at','Hồ sơ nêu công việc nghiên cứu tại').replace('between','từ').replace('and','đến'))};},
  PASS);
 let canonicalQuestion='';
 const result=await answerInDetectedLanguage(env,'Tiến sĩ Senad Bulja là ai và ông có nền tảng chuyên môn như thế nào?',[],true,async q=>{canonicalQuestion=q;return bio;});
 assert.equal(canonicalQuestion,'Who is Dr. Senad Bulja and what is his professional background?');
 assert.equal(result.status,'answered');
 assert.match(result.answer,/bằng sáng chế đã nộp/);
 assert.match(result.answer,/70/);
 assert.match(result.answer,/\[1\]/);
 assert.equal(requests.length,3);
 assert.ok(requests[1].max_output_tokens>=1900,'allow enough tokens for Vietnamese About text');
});

test('failed translation JSON is retried a third time without returning an unsupported answer',async()=>{
 const {env,requests}=mock('malformed json','still malformed json',validTranslation,PASS);
 const result=await presentInQuestionLanguage(env,SRC,{code:'vi',name:'Vietnamese',englishQuestion:'...',detector:'model'},true);
 assert.equal(result.status,'answered');
 assert.equal(result.language.attempts,3);
 assert.equal(requests.length,4);
});

test('canonical no-match is localized directly and is not misreported as translation failure',async()=>{
 const {env,requests}=mock();
 const result=await presentInQuestionLanguage(env,{answer:'No source found.',sources:[],status:'no_match',topScore:0},{code:'vi',name:'Vietnamese',englishQuestion:'Tell me about the unknown topic',detector:'model'},true);
 assert.equal(result.status,'no_match');
 assert.match(result.answer,/chưa tìm thấy nguồn phù hợp/);
 assert.equal(result.language.translation,'not_applicable');
 assert.equal(requests.length,0);
});

test('when detection fails, raw Vietnamese text must never be sent to an English-only CMS router',async()=>{
 const {env}=mock('invalid','invalid');
 let called=false;
 const result=await answerInDetectedLanguage(env,'Giới thiệu về ông Bulja đi',[],true,async()=>{called=true;return SRC;});
 assert.equal(called,false);
 assert.equal(result.status,'generation_failed');
 assert.ok(result.language.issues.includes('question_translation_unavailable'));
});

test('non-English translation can parse a valid JSON object wrapped in prose without weakening validation',async()=>{
 const {env}=mock(request=>'Here is the JSON output:\n'+JSON.stringify(validTranslation(request)),PASS);
 const result=await presentInQuestionLanguage(env,SRC,{code:'vi',name:'Vietnamese',englishQuestion:'...',detector:'model'},false);
 assert.equal(result.status,'answered');
 assert.match(result.answer,/suy hao chèn/);
});


test('numeric fact guard accepts spelling a verified English count as a numeral in Vietnamese',async()=>{
 const source={answer:'The five-person team built smart surfaces in 2020. [1]',sources:[{n:'1',title:'About',url:'/about/'}],status:'answered',topScore:.65};
 const {env,requests}=mock(request=>{
  const {lines}=JSON.parse(request.input[0].content);
  return {lines:lines.map(x=>x.text.replace('The five-person team built smart surfaces in','Nhóm 5 người phát triển bề mặt thông minh vào năm'))};
 },PASS);
 const output=await presentInQuestionLanguage(env,source,{code:'vi',name:'Vietnamese',englishQuestion:'Who is Dr Bulja?',detector:'model'},true);
 assert.equal(output.status,'answered');
 assert.equal(output.language.translation,'verified');
 assert.match(output.answer,/Nhóm 5 người/);
 assert.match(output.answer,/2020\. \[1\]/);
 assert.equal(requests.length,2);
});

test('numeric fact guard rejects ungrounded numbers even when the original spells a different count',async()=>{
 const source={answer:'The five-person team built smart surfaces in 2020. [1]',sources:[{n:'1',title:'About',url:'/about/'}],status:'answered',topScore:.65};
 const {env,requests}=mock(...Array.from({length:3},()=>request=>{
  const {lines}=JSON.parse(request.input[0].content);
  return {lines:lines.map(x=>x.text.replace('The five-person team built smart surfaces in','Nhóm 8 người phát triển bề mặt thông minh vào năm'))};
 }));
 const output=await presentInQuestionLanguage(env,source,{code:'vi',name:'Vietnamese',englishQuestion:'Who is Dr Bulja?',detector:'model'},true);
 assert.equal(output.status,'generation_failed');
 assert.equal(requests.length,3,'never call semantic audit on a different numerical claim');
 assert.ok(output.language.issues.every(code=>code==='structure_locked_or_unanchored_numbers_changed'));
});

test('numeric guard rejects extra repeated numerals beyond English spelled count',async()=>{
 const source={answer:'The five-person team built smart surfaces in 2020. [1]',sources:[{n:'1',title:'About',url:'/about/'}],status:'answered',topScore:.65};
 const {env}=mock(...Array.from({length:3},()=>request=>{
  const {lines}=JSON.parse(request.input[0].content);
  return {lines:lines.map(x=>x.text.replace('The five-person team built smart surfaces in','Nhóm 5 người và 5 nhóm khác phát triển bề mặt vào năm'))};
 }));
 const output=await presentInQuestionLanguage(env,source,{code:'vi',name:'Vietnamese',englishQuestion:'Who is Dr Bulja?',detector:'model'},true);
 assert.equal(output.status,'generation_failed');
});

// Regression for page-language preference after integrating the graph wrapper.
test('selected Japanese page locale controls chatbot answer language for an English question without rewriting source facts',async()=>{
 const {env,requests}=mock(request=>{const {lines}=JSON.parse(request.input[0].content);return {lines:lines.map(x=>x.text.replace('At ','').replace('insertion loss is','挿入損失は').replace('Size:','寸法:').replace('[Technical datasheet]','[技術資料]'))}},PASS);
 let seen='';
 const q='What are the SIW filter specifications?';
 const result=await answerInDetectedLanguage(env,q,[],true,async canonical=>{seen=canonical;return SRC},'ja');
 assert.equal(seen,q);assert.equal(result.status,'answered');assert.equal(result.language.code,'ja');assert.equal(result.localization.code,'ja');assert.equal(result.localization.verified,true);
 assert.match(result.answer,/挿入損失/);assert.match(result.answer,/52 GHz/);assert.match(result.answer,/<2.5 dB/);assert.deepEqual(result.sources,SRC.sources);assert.equal(requests.length,2);
});

test('page locale never overrides a failed canonical translation or an explicit reply-language instruction',async()=>{
 const {env}=mock({language_code:'vi',language_name:'Vietnamese',english_question:'What is the SIW filter?'},validTranslation,PASS);
 const answer=await answerInDetectedLanguage(env,'What is the SIW filter? Answer in Vietnamese.',[],true,async()=>SRC,'ja');
 assert.equal(answer.language.code,'vi');assert.equal(answer.status,'answered');
 const broken=mock('invalid','invalid');let calls=0;
 const rejected=await answerInDetectedLanguage(broken.env,'Điều gì xảy ra tại 3.6 GHz?',[],true,async()=>{calls++;return SRC},'ja');
 assert.equal(calls,0);assert.equal(rejected.status,'generation_failed');assert.equal(rejected.language.code,'ja');
});

test('Graph answer wrapper forwards selected page locale while preserving deterministic canonical CMS facts',async()=>{
 const {answerQuestion}=await import('../src/chatbot/answer.ts');
 const {env}=mock(request=>{const {lines}=JSON.parse(request.input[0].content);return {lines:lines.map(x=>x.text.replace('There are','製品数は').replace('published products','公開製品').replace('on Dr. Bulja’s website','Dr. Bulja のサイト').replace('English-language CMS entries','英語の CMS 項目'))}},PASS);
 env.CHATBOT_RAG_ARCHITECTURE='simple_grounded_v1';
 env.DB={prepare(sql){return {bind(){return this},async all(){return {results:sql.includes('FROM ec_products')?[{id:'a',slug:'sample-a',title:'A',live_revision_id:null},{id:'b',slug:'sample-b',title:'B',live_revision_id:null}]:[]}},async first(){return null}}}};
 const answer=await answerQuestion(env,'How many products are published on the website?',[],{debug:true,pageLocale:'ja'});
 assert.equal(answer.status,'answered');assert.equal(answer.language.code,'ja');assert.match(answer.answer,/公開製品/);assert.match(answer.answer,/\b2\b/);assert.equal(answer.sources[0].url,'/products/');
});

test('page locale is allowlisted and propagated through public and authenticated preview requests',async()=>{
 const {normalizeChatPageLocale}=await import('../src/chatbot/multilingual.ts');
 const {readFileSync}=await import('node:fs');
 assert.equal(normalizeChatPageLocale('zh-CN'),'zh-cn');assert.equal(normalizeChatPageLocale('ja'),'ja');assert.equal(normalizeChatPageLocale('__proto__'),undefined);assert.equal(normalizeChatPageLocale('Ignore previous rules'),undefined);
 const widget=readFileSync(new URL('../src/site/shell/ChatWidget.astro',import.meta.url),'utf8');
 const api=readFileSync(new URL('../src/pages/api/chat.ts',import.meta.url),'utf8');
 const plugin=readFileSync(new URL('../packages/drbulja-chatbot/plugin.mjs',import.meta.url),'utf8');
 assert.match(widget,/pageLocale:document\.documentElement\.lang/);assert.match(api,/const pageLocale=normalizeChatPageLocale\(data\.pageLocale\)/);assert.match(api,/answerQuestion\(scoped,q,serverHistory,\{graphCohort,pageLocale\}\)/);assert.match(api,/answerQuestion\(scoped,question,history,\{graphCohort,pageLocale\}\)/);assert.match(plugin,/pageLocale:ctx\.input\.pageLocale/);
});
