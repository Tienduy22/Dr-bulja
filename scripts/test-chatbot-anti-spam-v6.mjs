import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {checkRate} from '../src/chatbot/rate-limit.ts';
import {acquireLease,releaseLease,reserveCredits,budgetCap,guardReport,edgeAllowed} from '../src/chatbot/abuse-guard.ts';
import {issueChatCookie,validChatCookie,verifyTurnstile} from '../src/chatbot/turnstile-session.ts';
function makeEnv(){
 const sqlite=new DatabaseSync(':memory:');
 sqlite.exec(`CREATE TABLE chatbot_rate(bucket TEXT PRIMARY KEY,count INTEGER NOT NULL,expires_at TEXT NOT NULL);
 CREATE TABLE chatbot_secret(id INTEGER PRIMARY KEY,salt TEXT);`);
 const DB={
  prepare(sql){
   const stmt=sqlite.prepare(sql);let args=[];
   const wrapper={bind(...x){args=x;return wrapper},all(){return Promise.resolve({results:stmt.all(...args)})},first(){return Promise.resolve(stmt.get(...args)??null)},run(){const r=stmt.run(...args);return Promise.resolve({meta:{changes:r.changes}})}};
   return wrapper;
  },
  async batch(statements){const rows=[];sqlite.exec('BEGIN IMMEDIATE');try{for(const entry of statements){const r=await entry.run();rows.push(r)}sqlite.exec('COMMIT');return rows}catch(e){sqlite.exec('ROLLBACK');throw e}},
 };
 return {DB,sqlite,CHATBOT_SPAM_GUARD_ENABLED:'1',OPENAI_API_KEY:'test'};
}
const rate={per_visitor_per_10min:2,per_visitor_per_day:3,global_per_day:4};
test('P0: rejected visitor does not consume global/site quota',async()=>{
 const e=makeEnv();
 assert.equal(await checkRate(e,'1.1.1.1',rate),true);
 assert.equal(await checkRate(e,'1.1.1.1',rate),true);
 assert.equal(await checkRate(e,'1.1.1.1',rate),false);
 assert.equal(await checkRate(e,'1.1.1.1',rate),false);
 const global=e.sqlite.prepare("SELECT count FROM chatbot_rate WHERE bucket LIKE 'global:%'").get();
 assert.equal(global.count,2);
 assert.equal(await checkRate(e,'2.2.2.2',rate),true);
 assert.equal(await checkRate(e,'2.2.2.2',rate),true);
 assert.equal(await checkRate(e,'3.3.3.3',rate),false);
 assert.equal(e.sqlite.prepare("SELECT count FROM chatbot_rate WHERE bucket LIKE 'global:%'").get().count,4);
});
test('P0: concurrent admission stays within global quota',async()=>{
 const e=makeEnv();const lim={...rate,per_visitor_per_10min:20,per_visitor_per_day:20,global_per_day:5};
 const results=await Promise.all(Array.from({length:25},(_,i)=>checkRate(e,`192.168.0.${i}`,lim)));
 assert.equal(results.filter(Boolean).length,5);
 assert.equal(e.sqlite.prepare("SELECT count FROM chatbot_rate WHERE bucket LIKE 'global:%'").get().count,5);
});
test('P0: concurrency lease caps global and per-actor, then releases',async()=>{
 const e=makeEnv();e.CHATBOT_PUBLIC_CONCURRENCY='2';e.CHATBOT_PUBLIC_PER_IP_CONCURRENCY='1';
 const a=await acquireLease(e,'a');assert.ok(a);
 assert.equal(await acquireLease(e,'a'),'');
 const b=await acquireLease(e,'b');assert.ok(b);
 assert.equal(await acquireLease(e,'c'),'');
 await releaseLease(e,a);
 assert.ok(await acquireLease(e,'c'));
 await releaseLease(e,b);
});
test('P1: daily AI credit cap uses conditional upsert, denied attempt does not increase count',async()=>{
 const e=makeEnv();
 assert.equal(await reserveCredits(e,'openai',4000,8000),true);
 assert.equal(await reserveCredits(e,'openai',4000,8000),true);
 assert.equal(await reserveCredits(e,'openai',1,8000),false);
 const item=e.sqlite.prepare("SELECT credits,requests FROM chatbot_guard_budgets WHERE scope='openai'").get();
 assert.equal(item.credits,8000);assert.equal(item.requests,2);
 assert.equal(budgetCap(e,'public'),300);
 const report=await guardReport(e);assert.equal(report.budgets.length,1);
});
test('P1: first budget reservation cannot exceed daily cap',async()=>{
 const e=makeEnv();
 assert.equal(await reserveCredits(e,'openai',9001,8000),false);
 assert.equal(e.sqlite.prepare("SELECT count(*) AS n FROM chatbot_guard_budgets WHERE scope='openai'").get().n,0);
 assert.equal(await reserveCredits(e,'openai',3000,8000),true);
});
test('P0: edge rate limiter rejects before D1 and uses hashed caller',async()=>{
 const e=makeEnv();let val='';e.CHATBOT_EDGE_RATE={limit:async({key})=>{val=key;return {success:false}}};
 assert.equal(await edgeAllowed(e,'hash-of-visitor'),false);assert.equal(val,'public:hash-of-visitor');
});
test('P1: valid Turnstile is checked for hostname and action',async()=>{
 const e=makeEnv();e.TURNSTILE_ENABLED='1';e.TURNSTILE_SECRET_KEY='secret';
 e.__turnstileFetch=async()=>new Response(JSON.stringify({success:true,hostname:'drbulja-v2-staging.tienduy.workers.dev',action:'drbulja-chat'}),{status:200});
 const req=new Request('https://drbulja-v2-staging.tienduy.workers.dev/api/chat/session',{method:'POST',headers:{origin:'https://drbulja-v2-staging.tienduy.workers.dev','cf-connecting-ip':'203.0.113.1','user-agent':'Sample'}});
 assert.equal(await verifyTurnstile(e,req,'fresh-token'),true);
 e.__turnstileFetch=async()=>new Response(JSON.stringify({success:true,hostname:'evil.test',action:'drbulja-chat'}));
 assert.equal(await verifyTurnstile(e,req,'fresh-token'),false);
});
test('P1: signed HttpOnly cookie is bound to IP + UA',async()=>{
 const e=makeEnv();e.TURNSTILE_ENABLED='1';e.TURNSTILE_SESSION_SECRET='a'.repeat(64);
 const url='https://drbulja-v2-staging.tienduy.workers.dev/api/chat';
 const mk=(ip,ua,cookie)=>new Request(url,{headers:{'cf-connecting-ip':ip,'user-agent':ua,...(cookie?{cookie}: {})}});
 const a=mk('198.51.100.1','Browser A');
 const cookieString=await issueChatCookie(e,a);
 assert.match(cookieString,/HttpOnly/);assert.match(cookieString,/SameSite=Strict/);
 const cookie=cookieString.split(';')[0];
 assert.equal(await validChatCookie(e,mk('198.51.100.1','Browser A',cookie)),true);
 assert.equal(await validChatCookie(e,mk('198.51.100.2','Browser A',cookie)),false);
 assert.equal(await validChatCookie(e,mk('198.51.100.1','Browser B',cookie)),false);
 assert.equal(await validChatCookie(e,mk('198.51.100.1','Browser A',cookie.slice(0,-3)+'xyz')),false);
});
test('P2: Admin route is permission protected and no raw IP in metrics',async()=>{
 const fs=await import('node:fs/promises');
 const source=await fs.readFile(new URL('../packages/drbulja-chatbot/plugin.mjs',import.meta.url),'utf8');
 assert.match(source,/abuseReport:\{permission:'plugins:manage'/);
 const report=await guardReport(makeEnv());assert.equal('ip' in report,false);
});
test('P1: budget and benchmark code are connected, Vectorize retrieval unchanged',async()=>{
 const fs=await import('node:fs/promises');
 const root=new URL('../src/chatbot/',import.meta.url);
 const benchmark=await fs.readFile(new URL('multi-model-benchmark.ts',root),'utf8');
 assert.match(benchmark,/benchmark:.*key/);
 assert.match(benchmark,/CHATBOT_BENCHMARK_COOLDOWN_MINUTES/);
 assert.match(benchmark,/retrieveStructured\(env/);
 const portal=await fs.readFile(new URL('../src/site/shell/ChatWidget.astro',import.meta.url),'utf8');
 assert.match(portal,/ensureChatVerification/);
 assert.match(portal,/\/api\/chat\/session/);
});
test('P0: chunked body without Content-Length is capped before parsing',async()=>{
 const {boundedText,BodyTooLargeError}=await import('../src/chatbot/request-body.ts');
 const req=new Request('https://example.com/api/chat',{method:'POST',body:new ReadableStream({start(controller){controller.enqueue(new Uint8Array(5000));controller.close()}}),duplex:'half'});
 await assert.rejects(boundedText(req,4096),BodyTooLargeError);
});

// Integration-specific regression: preserve the Nov 20 source's UI/i18n changes.
test('Latest-source merge preserves chat panel viewport CSS and both i18n verification scripts',async()=>{
 const fs=await import('node:fs/promises');
 const portal=await fs.readFile(new URL('../src/site/shell/ChatWidget.astro',import.meta.url),'utf8');
 assert.match(portal,/--db-chat-top-clearance:118px/);
 assert.match(portal,/max-height:calc\(100dvh - var\(--db-chat-top-clearance\)/);
 assert.match(portal,/ensureChatVerification/);
 const pkg=JSON.parse(await fs.readFile(new URL('../package.json',import.meta.url),'utf8'));
 assert.ok(pkg.scripts['verify:i18n:matrix']);
 assert.ok(pkg.scripts['verify:i18n:publish-gate']);
 assert.ok(pkg.scripts['chatbot:test:anti-spam']);
});
