import {hash,type Db} from '../shared.ts';
import {POLICY,TENANT,RETENTION_DAYS,type DialogueState,type Answer,type Usage,type HistoryMessage,type Channel,type InboundMessage} from './types.ts';
import {normalizeFaq} from './nlu.ts';
import type {FAQSourceBinding} from './faq-source.ts';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const validRequestId=(v:unknown):v is string=>typeof v==='string'&&uuid.test(v);
export const validConversationKey=(v:unknown):v is string=>typeof v==='string'&&v.length===73&&v.split('.').length===2&&v.split('.').every(p=>uuid.test(p));
export type Turn={id:string;conversationId:string;status:string;state:DialogueState;history:HistoryMessage[];tenantId?:string};
export type Start={kind:'started';turn:Turn}|{kind:'replay';answer:Answer}|{kind:'busy'|'conflict'|'failed'};
const parse=<T>(s:unknown,fallback:T):T=>{try{return JSON.parse(String(s)) as T}catch{return fallback}};
export async function beginTurn(db:Db,key:string,requestId:string,question:string,locale:string,tenantId=TENANT):Promise<Start>{
 if(!validConversationKey(key)||!validRequestId(requestId))throw Error('Invalid conversation credentials');
 const owner=await hash(`${tenantId}:website:${key}`),cid=`web:${owner}`,customer=`anon:${owner}`;
 return beginInternal(db,{tenantId,owner,cid,customer,channel:'website',account:'drbulja',requestId,question,locale});
}
/** Server-only boundary. Call ONLY after provider signature and account/tenant mapping are verified. */
export async function beginVerifiedChannelTurn(db:Db,m:InboundMessage):Promise<Start>{
 if(!m.tenantId||!['messenger','zalo','whatsapp'].includes(m.channel)||m.consentPolicy!==POLICY||!m.content.trim()||m.content.length>500||![m.accountId,m.externalUserId,m.externalConversationId,m.externalMessageId].every(v=>typeof v==='string'&&v.length>0&&v.length<=250))throw Error('Invalid verified channel envelope');
 const owner=await hash(JSON.stringify([m.tenantId,m.channel,m.accountId,m.externalUserId]));
 const thread=await hash(JSON.stringify([owner,m.externalConversationId]));
 const customer=`anon:${owner}`,cid=`channel:${thread}`,requestId=await hash(m.externalMessageId);
 return beginInternal(db,{tenantId:m.tenantId,owner,cid,customer,channel:m.channel,account:m.accountId,requestId,question:m.content.trim(),locale:m.locale});
}
async function beginInternal(db:Db,input:{tenantId:string;owner:string;cid:string;customer:string;channel:Channel;account:string;requestId:string;question:string;locale:string}):Promise<Start>{
 const {tenantId,owner,cid,customer,channel,account,requestId,question,locale}=input;
 const qhash=await hash(question),id=crypto.randomUUID();
 // External user ID is represented by a channel-scoped hash; no cross-channel auto-merge.
 await db.batch([
  db.prepare('INSERT OR IGNORE INTO customers(id,tenant_id) VALUES(?,?)').bind(customer,tenantId),
  db.prepare('INSERT OR IGNORE INTO customer_identities(tenant_id,customer_id,channel,account_id,external_id) VALUES(?,?,?,?,?)').bind(tenantId,customer,channel,account,owner),
  db.prepare('INSERT OR IGNORE INTO conversations(id,tenant_id,customer_id,channel,locale) VALUES(?,?,?,?,?)').bind(cid,tenantId,customer,channel,locale),
  db.prepare('INSERT OR IGNORE INTO consents(conversation_id,policy_version) VALUES(?,?)').bind(cid,POLICY),
  db.prepare("UPDATE turns SET status='failed',completed_at=CURRENT_TIMESTAMP WHERE conversation_id=? AND status='pending' AND created_at<datetime('now','-3 minutes')").bind(cid),
 ]);
 const result=await db.batch([
  db.prepare("INSERT OR IGNORE INTO turns(id,conversation_id,request_id,question_hash,status) VALUES(?,?,?,?,'pending')").bind(id,cid,requestId,qhash),
  db.prepare("INSERT INTO messages(id,conversation_id,turn_id,role,content) SELECT ?,?,id,'user',? FROM turns WHERE id=? AND status='pending'").bind(crypto.randomUUID(),cid,question,id),
 ]);
 if(Number(result[0]?.meta?.changes)!==1){
  const prior=await db.prepare('SELECT id,question_hash,status,result_status FROM turns WHERE conversation_id=? AND request_id=?').bind(cid,requestId).first();
  if(!prior)return {kind:'busy'};
  if(prior.question_hash!==qhash)return {kind:'conflict'};
  if(prior.status==='failed')return {kind:'failed'};
  if(prior.status!=='complete')return {kind:'busy'};
  const msg=await db.prepare("SELECT content,sources_json FROM messages WHERE turn_id=? AND role='assistant'").bind(prior.id).first();
  return msg?{kind:'replay',answer:{answer:String(msg.content),sources:parse(msg.sources_json,[]),status:String(prior.result_status),topScore:0}}:{kind:'failed'};
 }
 const conversation=await db.prepare('SELECT state,status FROM conversations WHERE id=? AND tenant_id=?').bind(cid,tenantId).first();
 // Only completed turns are authoritative. Never trust client-supplied assistant messages.
 const history=await db.prepare("SELECT m.role,m.content FROM messages m JOIN turns t ON t.id=m.turn_id WHERE m.conversation_id=? AND t.status='complete' AND m.role IN ('user','assistant') ORDER BY t.rowid DESC,CASE m.role WHEN 'assistant' THEN 0 ELSE 1 END LIMIT 8").bind(cid).all();
 return {kind:'started',turn:{id,tenantId,conversationId:cid,status:String(conversation?.status??'bot_active'),state:parse(conversation?.state,{}),history:(history.results??[]).reverse().map((m:any)=>({role:m.role,content:String(m.content).slice(0,2000)}))}};
}
export async function quickAnswer(db:Db,question:string,locale:string,intent:string,validateSource?:(url:string,binding:FAQSourceBinding)=>Promise<boolean>,tenantId=TENANT):Promise<Answer|null>{
 const q=normalizeFaq(question);
 const row=await db.prepare("SELECT f.answer,f.source_url,f.source_title,f.source_collection,f.source_entry_id,f.source_revision_id,f.source_content_hash FROM faq_aliases a JOIN faq_entries f ON f.id=a.faq_id AND f.tenant_id=a.tenant_id AND f.locale=a.locale WHERE a.tenant_id=? AND a.locale=? AND a.normalized_question=? AND f.intent=? AND f.status='published' AND (f.expires_at IS NULL OR f.expires_at>CURRENT_TIMESTAMP)").bind(tenantId,locale,q,intent).first();
 if(!row||typeof row.answer!=='string'||!row.answer.trim())return null;
 if(row.source_url){
  if(!String(row.source_url).startsWith('/')||String(row.source_url).startsWith('//')||!validateSource||!row.source_collection||!row.source_entry_id||!row.source_content_hash)return null;
  if(!await validateSource(row.source_url,{collection:row.source_collection,entryId:row.source_entry_id,revisionId:row.source_revision_id??'',contentHash:row.source_content_hash}))return null;
 }
 return {answer:row.answer,sources:row.source_url?[{title:String(row.source_title??'Website source'),url:String(row.source_url)}]:[],status:'answered',topScore:0};
}
export async function finishTurn(db:Db,turn:Turn,answer:Answer,state:DialogueState,route:string,usage:Usage[],latency:number,handoff?:string){
 const pending="EXISTS(SELECT 1 FROM turns WHERE id=? AND status='pending')";
 const stmts=[
  db.prepare(`INSERT INTO messages(id,conversation_id,turn_id,role,content,sources_json) SELECT ?,?,?,'assistant',?,? WHERE ${pending}`).bind(crypto.randomUUID(),turn.conversationId,turn.id,answer.answer,JSON.stringify(answer.sources),turn.id),
  ...usage.map(u=>db.prepare(`INSERT INTO ai_usage(id,turn_id,model,input_tokens,output_tokens,cached_tokens,reasoning_tokens,provider_response_id,latency_ms) SELECT ?,?,?,?,?,?,?,?,? WHERE ${pending}`).bind(crypto.randomUUID(),turn.id,u.model,u.inputTokens,u.outputTokens,u.cachedTokens,u.reasoningTokens,u.responseId,u.latencyMs,turn.id)),
  db.prepare(`UPDATE conversations SET state=?,updated_at=CURRENT_TIMESTAMP,status=CASE WHEN ? IS NOT NULL AND status='bot_active' THEN 'waiting_agent' ELSE status END WHERE id=? AND ${pending}`).bind(JSON.stringify(state),handoff??null,turn.conversationId,turn.id),
  db.prepare(`INSERT INTO customer_events(id,tenant_id,conversation_id,kind,data_json) SELECT ?,?,?,'turn_completed',? WHERE ${pending}`).bind(crypto.randomUUID(),turn.tenantId??TENANT,turn.conversationId,JSON.stringify({intent:state.intent,route,status:answer.status}),turn.id),
 ];
 if(handoff&&turn.status==='bot_active')stmts.push(
  db.prepare(`INSERT INTO handoff_events(id,conversation_id,reason) SELECT ?,?,? WHERE ${pending}`).bind(crypto.randomUUID(),turn.conversationId,handoff,turn.id),
  db.prepare(`INSERT INTO integration_outbox(id,tenant_id,conversation_id,event_type) SELECT ?,?,?,'handoff_requested' WHERE ${pending}`).bind(crypto.randomUUID(),turn.tenantId??TENANT,turn.conversationId,turn.id));
 if(['custom_design_request','commercial_inquiry'].some(x=>state.intent===x||state.activeIntents?.includes(x)))stmts.push(db.prepare(`INSERT INTO integration_outbox(id,tenant_id,conversation_id,event_type) SELECT ?,?,?,'lead_candidate' WHERE ${pending} AND EXISTS(SELECT 1 FROM crm_export_permissions WHERE conversation_id=?)`).bind(crypto.randomUUID(),turn.tenantId??TENANT,turn.conversationId,turn.id,turn.conversationId));
 stmts.push(db.prepare("UPDATE turns SET status='complete',intent=?,route=?,result_status=?,latency_ms=?,completed_at=CURRENT_TIMESTAMP WHERE id=? AND status='pending'").bind(state.intent??'fallback',route,answer.status,latency,turn.id));
 const result=await db.batch(stmts);if(Number(result.at(-1)?.meta?.changes)!==1)throw Error('Conversation turn expired or superseded');
}
export async function failTurn(db:Db,id:string,usage:Usage[]=[]){
 await db.batch([...usage.map(u=>db.prepare("INSERT INTO ai_usage(id,turn_id,model,input_tokens,output_tokens,cached_tokens,reasoning_tokens,provider_response_id,latency_ms) SELECT ?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM turns WHERE id=? AND status='pending')").bind(crypto.randomUUID(),id,u.model,u.inputTokens,u.outputTokens,u.cachedTokens,u.reasoningTokens,u.responseId,u.latencyMs,id)),db.prepare("UPDATE turns SET status='failed',completed_at=CURRENT_TIMESTAMP WHERE id=? AND status='pending'").bind(id)]);
}
export async function prunePlatform(db:Db){
 await db.batch([db.prepare("UPDATE turns SET status='failed',completed_at=CURRENT_TIMESTAMP WHERE status='pending' AND created_at<datetime('now','-3 minutes')"),db.prepare(`DELETE FROM conversations WHERE id IN (SELECT id FROM conversations WHERE updated_at<datetime('now','-${RETENTION_DAYS} days') AND NOT EXISTS(SELECT 1 FROM turns WHERE conversation_id=conversations.id AND status='pending') LIMIT 200)`),db.prepare('DELETE FROM customers WHERE NOT EXISTS(SELECT 1 FROM conversations WHERE customer_id=customers.id)')]);
}
