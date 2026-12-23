import {TENANT,platformDb,platformEnabled,type PlatformEnv} from './types.ts';
import {normalizeFaq,intents,analyzeLocale} from './nlu.ts';
import type {Db} from '../shared.ts';
import type {FAQSourceBinding} from './faq-source.ts';
export async function platformOverview(env:PlatformEnv,tenant=TENANT){
 if(!env.CHATBOT_DB)return {configured:false,enabled:platformEnabled(env)};
 const db=platformDb(env);
 const [conversations,intentStats,metrics,faq]=await Promise.all([
  db.prepare('SELECT id,channel,locale,status,created_at,updated_at FROM conversations WHERE tenant_id=? ORDER BY updated_at DESC LIMIT 50').bind(tenant).all(),
  db.prepare("SELECT t.intent,COUNT(*) AS count FROM turns t JOIN conversations c ON c.id=t.conversation_id WHERE c.tenant_id=? AND t.status='complete' GROUP BY t.intent ORDER BY count DESC").bind(tenant).all(),
  db.prepare("SELECT t.route,COUNT(*) AS count,AVG(t.latency_ms) AS avg_latency_ms FROM turns t JOIN conversations c ON c.id=t.conversation_id WHERE c.tenant_id=? AND t.status='complete' GROUP BY t.route").bind(tenant).all(),
  db.prepare('SELECT f.id,f.locale,f.intent,f.answer,f.source_url,f.status,f.version,f.expires_at FROM faq_entries f WHERE tenant_id=? ORDER BY updated_at DESC LIMIT 100').bind(tenant).all(),
 ]);
 const usage=await db.prepare('SELECT u.model,COUNT(*) AS calls,SUM(u.input_tokens) AS input_tokens,SUM(u.output_tokens) AS output_tokens,SUM(u.cached_tokens) AS cached_tokens,SUM(u.reasoning_tokens) AS reasoning_tokens,SUM(CASE WHEN u.input_tokens IS NULL OR u.output_tokens IS NULL THEN 1 ELSE 0 END) AS incomplete_calls,SUM(u.estimated_cost_usd) AS estimated_cost_usd_known,SUM(CASE WHEN u.estimated_cost_usd IS NULL THEN 1 ELSE 0 END) AS unpriced_calls FROM ai_usage_estimates u JOIN turns t ON t.id=u.turn_id JOIN conversations c ON c.id=t.conversation_id WHERE c.tenant_id=? GROUP BY u.model').bind(tenant).all();
 let customerAnalytics=null;try{customerAnalytics=await (await import('./v2-analytics.ts')).analytics(db,tenant)}catch{/* V1 only */}
 return {customerAnalytics,configured:true,enabled:platformEnabled(env),conversations:conversations.results,intentStats:intentStats.results,metrics:metrics.results,usage:usage.results,faq:faq.results};
}
export async function conversationDetail(db:Db,id:string,tenant=TENANT){
 const conversation=await db.prepare('SELECT id,locale,status,state,created_at,updated_at FROM conversations WHERE tenant_id=? AND id=?').bind(tenant,id).first();if(!conversation)throw Error('Unknown conversation');
 const rows=await db.prepare("SELECT m.role,m.content,m.sources_json,m.created_at,t.request_id,t.status,t.intent,t.route FROM messages m JOIN turns t ON t.id=m.turn_id WHERE m.conversation_id=? ORDER BY t.rowid DESC,CASE m.role WHEN 'assistant' THEN 0 ELSE 1 END LIMIT 100").bind(id).all();
 const messages=(rows.results??[]).reverse();
 try{const a=await db.prepare('SELECT content,created_at FROM agent_replies WHERE conversation_id=? ORDER BY created_at LIMIT 100').bind(id).all();messages.push(...(a.results??[]).map((m:any)=>({...m,role:'human',status:'complete'})));messages.sort((a:any,b:any)=>String(a.created_at).localeCompare(String(b.created_at)));}catch{/* V1 migration */}
 const turnMetrics=(await db.prepare("SELECT t.request_id,t.route,t.intent,t.status,t.result_status,t.latency_ms,COUNT(u.id) AS calls,COALESCE(SUM(u.input_tokens),0) AS input_tokens,COALESCE(SUM(u.output_tokens),0) AS output_tokens,COALESCE(SUM(CASE WHEN u.id IS NOT NULL AND (u.input_tokens IS NULL OR u.output_tokens IS NULL) THEN 1 ELSE 0 END),0) AS incomplete_usage FROM turns t LEFT JOIN ai_usage u ON u.turn_id=t.id WHERE t.conversation_id=? GROUP BY t.id ORDER BY t.rowid DESC LIMIT 50").bind(id).all()).results??[];
 return {conversation,messages,turnMetrics};
}
export async function controlConversation(db:Db,id:string,action:'resume'|'resolve'|'delete',tenant=TENANT){
 const row=await db.prepare('SELECT customer_id FROM conversations WHERE tenant_id=? AND id=?').bind(tenant,id).first();if(!row)throw Error('Unknown conversation');
 const noPending="NOT EXISTS(SELECT 1 FROM turns WHERE conversation_id=? AND status='pending')";
 const result=action==='delete'?(await db.batch([db.prepare(`DELETE FROM conversations WHERE tenant_id=? AND id=? AND ${noPending}`).bind(tenant,id,id),db.prepare('DELETE FROM customers WHERE tenant_id=? AND id=? AND NOT EXISTS(SELECT 1 FROM conversations WHERE customer_id=customers.id)').bind(tenant,row.customer_id)]))[0]:await db.prepare(`UPDATE conversations SET status=?,state=CASE WHEN ?='bot_active' THEN json_set(state,'$.fallbackCount',0) ELSE state END,updated_at=CURRENT_TIMESTAMP WHERE tenant_id=? AND id=? AND ${noPending}`).bind(action==='resume'?'bot_active':'resolved',action==='resume'?'bot_active':'resolved',tenant,id,id).run();
 if(Number(result.meta?.changes)!==1)throw Error('Conversation busy or no longer exists');return {ok:true};
}
export async function publishFaq(db:Db,v:{question:string;intent:string;answer:string;sourceUrl:string;sourceTitle:string;locale:string;expiresAt:string},binding:FAQSourceBinding){
 const a=analyzeLocale(v.question,v.locale);if(!['en','fr','de','es','ja','ko','zh-cn'].includes(v.locale)||!a.exactFaq||a.intent!==v.intent)throw Error('FAQ release requires an exact question matching its intent without technical slots');
 const q=normalizeFaq(v.question);if(!binding?.collection||!binding.entryId||!binding.contentHash||!q||!intents.includes(v.intent as any)||!/^\/[A-Za-z0-9][A-Za-z0-9/_-]*\/?$/.test(v.sourceUrl)||!v.answer.trim())throw Error('Invalid reviewed FAQ');
 const date=new Date(v.expiresAt);if(!Number.isFinite(+date)||+date<=Date.now()||+date>Date.now()+31*86400000)throw Error('Expiry must be within 31 days');
 const expiry=date.toISOString().slice(0,19).replace('T',' '),id=crypto.randomUUID();
 await db.batch([
  db.prepare("INSERT INTO faq_entries(id,tenant_id,locale,intent,answer,source_url,source_title,status,expires_at,source_collection,source_entry_id,source_revision_id,source_content_hash) VALUES(?,?,?,?,?,?,?,'published',?,?,?,?,?)").bind(id,TENANT,v.locale,v.intent,v.answer,v.sourceUrl,v.sourceTitle,expiry,binding.collection,binding.entryId,binding.revisionId,binding.contentHash),
  db.prepare('INSERT INTO faq_aliases(tenant_id,locale,normalized_question,faq_id) VALUES(?,?,?,?) ON CONFLICT(tenant_id,locale,normalized_question) DO UPDATE SET faq_id=excluded.faq_id').bind(TENANT,v.locale,q,id),
 ]);return {ok:true,id};
}
export async function retireFaq(db:Db,id:string){await db.prepare("UPDATE faq_entries SET status='retired',updated_at=CURRENT_TIMESTAMP WHERE tenant_id=? AND id=?").bind(TENANT,id).run();return {ok:true};}
