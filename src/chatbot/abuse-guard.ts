/** Protective admission, budget and privacy-preserving security telemetry.
 * All cross-colo hard ceilings use D1 atomic SQL; RateLimit binding is a
 * best-effort prefilter and must never be treated as financial accounting.
 */
import type {Env} from './shared.ts';
const GRAPH_TEST_SCOPE: unique symbol=Symbol("admin-staging-graph-test");
export type GuardEnv=Env & {
 EMDASH_SITE_URL?:string; CHATBOT_STAGING_GRAPH_UNLIMITED?:string; [GRAPH_TEST_SCOPE]?:true;
 CHATBOT_SPAM_GUARD_ENABLED?:string; CHATBOT_EDGE_RATE?:{limit(input:{key:string}):Promise<{success:boolean}>};
 CHATBOT_PUBLIC_CONCURRENCY?:string; CHATBOT_PUBLIC_PER_IP_CONCURRENCY?:string;
 CHATBOT_PUBLIC_DAILY_CREDITS?:string; CHATBOT_ADMIN_DAILY_CREDITS?:string;
 CHATBOT_GRAPH_INDEX_DAILY_CREDITS?:string;
 CHATBOT_GRAPH_TRIAL_DAILY_PAIRS?:string;
 CHATBOT_GRAPH_VALIDATE_DAILY_CREDITS?:string; CHATBOT_GRAPH_VALIDATE_AI_DAILY_CREDITS?:string;
 CHATBOT_BENCHMARK_DAILY_RUNS?:string; CHATBOT_BENCHMARK_COOLDOWN_MINUTES?:string;
 CHATBOT_OPENAI_DAILY_CREDITS?:string; CHATBOT_BENCHMARK_MODEL_DAILY_CREDITS?:string;
};
export const enabled=(env:GuardEnv)=>env.CHATBOT_SPAM_GUARD_ENABLED==='1';
// Only server-side, authenticated Graph Trial code may create this scope. A raw
// Worker env (public, cron, ordinary benchmarks) never receives the symbol.
export const graphTestEnabled=(env:GuardEnv)=>enabled(env)&&env.CHATBOT_STAGING_GRAPH_UNLIMITED==='1'&&env.EMDASH_SITE_URL?.replace(/\/$/,'')==='https://drbulja-v2-staging.tienduy.workers.dev';
export const graphTestActive=(env:GuardEnv)=>graphTestEnabled(env)&&env[GRAPH_TEST_SCOPE]===true;
export function graphTestEnv<T extends GuardEnv>(env:T):T{
 if(!graphTestEnabled(env)||graphTestActive(env))return env;
 const scoped=Object.create(env) as T;scoped[GRAPH_TEST_SCOPE]=true;return scoped;
}
const testScopes=['benchmark-runs','graph_trial_pairs','benchmark:openai','benchmark:workers','benchmark:gemini','graph_trial_preflight','graph_index','graph_validate','graph_validate_ai','openai'] as const;
const isTestScope=(scope:string)=>testScopes.some(x=>x===scope);
const meterScope=(env:GuardEnv,scope:string)=>graphTestActive(env)&&isTestScope(scope)?'graph_test:'+scope:scope;
// No practical daily limit in explicitly enabled staging trial mode; retain
// a safe integer ceiling for SQLite accounting instead of binding Infinity.
const testCap=(env:GuardEnv,scope:string,limit:number)=>graphTestActive(env)&&isTestScope(scope)?Number.MAX_SAFE_INTEGER:limit;

export const GUARD_SCHEMA=[
 `CREATE TABLE IF NOT EXISTS chatbot_guard_leases (
 id TEXT PRIMARY KEY, actor TEXT NOT NULL, channel TEXT NOT NULL,
 expires_at TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
 `CREATE INDEX IF NOT EXISTS idx_chatbot_guard_lease_expiry ON chatbot_guard_leases(expires_at)`,
 `CREATE TABLE IF NOT EXISTS chatbot_guard_budgets (
 day TEXT NOT NULL, scope TEXT NOT NULL, credits INTEGER NOT NULL DEFAULT 0,
 requests INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(day,scope))`,
 `CREATE TABLE IF NOT EXISTS chatbot_guard_events (
 day TEXT NOT NULL, channel TEXT NOT NULL, outcome TEXT NOT NULL,
 count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(day,channel,outcome))`,
];
const schemas=new WeakMap<object,Promise<void>>();
/** Each isolate can memoize, but other isolates use idempotent CREATE. */
export async function ensureGuardSchema(db:Env['DB']){
 // Don't hold a rejected cached promise across invocations.
 let current=schemas.get(db);
 if(!current){current=(async()=>{for(const q of GUARD_SCHEMA)await db.prepare(q).run()})().catch(e=>{schemas.delete(db);throw e});schemas.set(db,current);}
 await current;
}
function positive(input:string|undefined,fallback:number){const n=Number(input);return Number.isInteger(n)&&n>0?n:fallback;}
const utcDay=()=>new Date().toISOString().slice(0,10);
export async function logGuard(env:GuardEnv,channel:string,outcome:string){
 if(!enabled(env)||!env.DB)return;
 try{
  await ensureGuardSchema(env.DB);
  await env.DB.prepare(`INSERT INTO chatbot_guard_events(day,channel,outcome,count)
   VALUES(?,?,?,1) ON CONFLICT(day,channel,outcome) DO UPDATE SET count=count+1`)
   .bind(utcDay(),channel.slice(0,32),outcome.slice(0,48)).run();
 }catch(e){console.warn('[chatbot][guard] event unavailable',String(e));}
}
/** Atomic daily allowance, used for request/token-equivalent and AI-call budgets.
 * Credits are intentionally conservative reservations, not invoiced tokens.
 */
export async function reserveCredits(env:GuardEnv,scope:string,credits:number,limit:number):Promise<boolean>{
 if(!enabled(env))return true;
 await ensureGuardSchema(env.DB);
 limit=testCap(env,scope,limit);scope=meterScope(env,scope);
 if(!Number.isSafeInteger(credits)||credits<1)throw Error('Invalid guard credits');
 // Both the first reservation and subsequent upserts obey the cap.
 const row=await env.DB.prepare(`INSERT INTO chatbot_guard_budgets(day,scope,credits,requests)
 SELECT ?,?,?,1 WHERE ? <= ?
 ON CONFLICT(day,scope) DO UPDATE SET
 credits=credits+excluded.credits,requests=requests+1
 WHERE credits + excluded.credits <= ? RETURNING credits`).bind(utcDay(),scope,credits,credits,limit,limit).all();
 return (row?.results??[]).length===1;
}
export function budgetCap(env:GuardEnv,scope:string){
 if(graphTestActive(env)&&isTestScope(scope))return Number.MAX_SAFE_INTEGER;
 if(scope==='public')return positive(env.CHATBOT_PUBLIC_DAILY_CREDITS,300);
 if(scope==='admin')return positive(env.CHATBOT_ADMIN_DAILY_CREDITS,60);
 if(scope==='graph_trial_pairs')return Math.min(150,positive(env.CHATBOT_GRAPH_TRIAL_DAILY_PAIRS,30));
 if(scope==='graph_trial_preflight')return 60;
 if(scope==='graph_index')return Math.min(10000,positive(env.CHATBOT_GRAPH_INDEX_DAILY_CREDITS,1000));
 if(scope==='graph_validate')return Math.min(2000,positive(env.CHATBOT_GRAPH_VALIDATE_DAILY_CREDITS,500));
 if(scope==='graph_validate_ai')return Math.min(500,positive(env.CHATBOT_GRAPH_VALIDATE_AI_DAILY_CREDITS,250));
 if(scope==='openai')return positive(env.CHATBOT_OPENAI_DAILY_CREDITS,900000);
 if(scope.startsWith('benchmark:'))return positive(env.CHATBOT_BENCHMARK_MODEL_DAILY_CREDITS,80);
 return 100;
}
/** Read-only current UTC allowances; these are reservations, not billed usage. */
export async function graphTrialBudgetState(env:GuardEnv){
 await ensureGuardSchema(env.DB);
 const day=utcDay();
 const rows=(await env.DB.prepare('SELECT scope,credits FROM chatbot_guard_budgets WHERE day=?').bind(day).all()).results??[];
 const normal=['graph_trial_pairs','benchmark:openai','graph_trial_preflight','openai'];
 const unlimited=graphTestEnabled(env);
 const read=(scope:string,limit:number,uncapped=false)=>{const used=Number(rows.find((r:{scope?:string;credits?:number})=>r.scope===scope)?.credits??0);return {scope,used,limit,remaining:Math.max(0,limit-used),unlimited:uncapped};};
 const scopes=normal.map(scope=>read(scope,budgetCap(env,scope)));
 if(unlimited)for(const scope of testScopes)scopes.push(read('graph_test:'+scope,Number.MAX_SAFE_INTEGER,true));
 return {day,unlimited,resetAt:new Date(Date.parse(day+'T00:00:00Z')+86400000).toISOString(),scopes};
}
/** Reserve both trial pair and shared model credits in one atomic SQLite statement.
 * A denied second allowance cannot consume the first one. */
export async function reserveGraphTrialPair(env:GuardEnv){
 if(!enabled(env))return 'guard_disabled';
 await ensureGuardSchema(env.DB);
 const day=utcDay(),pair=budgetCap(env,'graph_trial_pairs'),model=budgetCap(env,'benchmark:openai');
 const pairScope=meterScope(env,'graph_trial_pairs'),modelScope=meterScope(env,'benchmark:openai');
 const result=await env.DB.prepare(`WITH allowance(scope,amount,cap) AS (VALUES (?,1,?),(?,2,?))
 INSERT INTO chatbot_guard_budgets(day,scope,credits,requests)
 SELECT ?,scope,amount,1 FROM allowance
 WHERE NOT EXISTS (SELECT 1 FROM allowance a LEFT JOIN chatbot_guard_budgets b ON b.day=? AND b.scope=a.scope WHERE COALESCE(b.credits,0)+a.amount>a.cap)
 ON CONFLICT(day,scope) DO UPDATE SET credits=credits+excluded.credits,requests=requests+1 RETURNING scope`).bind(pairScope,pair,modelScope,model,day,day).all();
 if((result.results??[]).length===2)return null;
 if(graphTestActive(env))return 'graph_test_accounting_denied';
 const state=await graphTrialBudgetState(env);
 if(state.scopes.find(r=>r.scope==='graph_trial_pairs')!.remaining<1)return 'graph_trial_pairs_budget_denied';
 if(state.scopes.find(r=>r.scope==='benchmark:openai')!.remaining<2)return 'benchmark_openai_budget_denied';
 return 'graph_trial_budget_denied';
}
/** Rate binding limits calls at the local colo; input key is a hash, no raw IP. */
export async function edgeAllowed(env:GuardEnv,actorKey:string){
 if(!enabled(env))return true;
 if(!env.CHATBOT_EDGE_RATE)throw Error('CHATBOT_EDGE_RATE binding is missing');
 return (await env.CHATBOT_EDGE_RATE.limit({key:'public:'+actorKey})).success;
}
/** D1 global and per-IP concurrency gate in one conditional INSERT statement. */
export async function acquireLease(env:GuardEnv,actor:string,channel='public',limits?:{global:number;perActor:number}){
 if(!enabled(env))return null;
 await ensureGuardSchema(env.DB);
 const globalMax=limits?.global??positive(env.CHATBOT_PUBLIC_CONCURRENCY,4);
 const perActorMax=limits?.perActor??positive(env.CHATBOT_PUBLIC_PER_IP_CONCURRENCY,1);
 const id=crypto.randomUUID();
 await env.DB.prepare('DELETE FROM chatbot_guard_leases WHERE expires_at<CURRENT_TIMESTAMP').run();
 const result=await env.DB.prepare(`INSERT INTO chatbot_guard_leases(id,actor,channel,expires_at)
 SELECT ?,?,?,datetime('now','+3 minutes')
 WHERE (SELECT COUNT(*) FROM chatbot_guard_leases WHERE channel=? AND expires_at>CURRENT_TIMESTAMP)<?
 AND (SELECT COUNT(*) FROM chatbot_guard_leases WHERE channel=? AND actor=? AND expires_at>CURRENT_TIMESTAMP)<?
 RETURNING id`).bind(id,actor,channel,channel,globalMax,channel,actor,perActorMax).all();
 return result?.results?.length===1?id:'';
}
export async function releaseLease(env:GuardEnv,id:string|null){
 if(!id)return;
 try{await env.DB.prepare('DELETE FROM chatbot_guard_leases WHERE id=?').bind(id).run()}
 catch(e){console.warn('[chatbot][guard] lease release failed',String(e));}
}
export async function guardReport(env:GuardEnv){
 await ensureGuardSchema(env.DB);
 const [events,budgets,leases]=await Promise.all([
  env.DB.prepare("SELECT day,channel,outcome,count FROM chatbot_guard_events WHERE day>=date('now','-6 days') ORDER BY day DESC,channel,outcome LIMIT 250").all(),
  env.DB.prepare("SELECT day,scope,credits,requests FROM chatbot_guard_budgets WHERE day>=date('now','-6 days') ORDER BY day DESC,scope LIMIT 150").all(),
  env.DB.prepare('SELECT channel,COUNT(*) AS active FROM chatbot_guard_leases WHERE expires_at>CURRENT_TIMESTAMP GROUP BY channel').all(),
 ]);
 return {events:events.results??[],budgets:budgets.results??[],leases:leases.results??[],config:{
  enabled:enabled(env),public_concurrency:positive(env.CHATBOT_PUBLIC_CONCURRENCY,4),
  public_daily:budgetCap(env,'public'),admin_daily:budgetCap(env,'admin'),
  graph_index_daily:budgetCap(env,'graph_index'),graph_trial_pairs_daily:budgetCap(env,'graph_trial_pairs'),openai_daily_credits:budgetCap(env,'openai'),benchmark_model_daily:budgetCap(env,'benchmark:openai'),
  benchmark_cooldown_minutes:positive(env.CHATBOT_BENCHMARK_COOLDOWN_MINUTES,60),
  benchmark_daily_runs:positive(env.CHATBOT_BENCHMARK_DAILY_RUNS,2),
 }};
}
export async function cleanupGuard(env:GuardEnv){
 if(!enabled(env))return;
 await ensureGuardSchema(env.DB);
 await env.DB.batch([
  env.DB.prepare('DELETE FROM chatbot_guard_leases WHERE expires_at<CURRENT_TIMESTAMP'),
  env.DB.prepare("DELETE FROM chatbot_guard_events WHERE day<date('now','-14 days')"),
  env.DB.prepare("DELETE FROM chatbot_guard_budgets WHERE day<date('now','-14 days')"),
 ]);
}
