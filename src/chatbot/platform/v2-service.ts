import {CacheAdminError,previewCache,publishCache,listCache,removeCache,publicCacheDrafts} from './v6-cache-admin.ts';
import {cacheAnalytics,cacheSuggestions} from './v6-cache-analytics.ts';
import type {ConsultationTrace} from './v5-consultation.ts';
import {indexProgress,requestReindex,queueIndex} from './v5-index-pipeline.ts';
import {queueMedia,uploadAgentFile,websiteFile} from './v4-outbound-media.ts';
import {adminActor,actorPermits,auditAdmin,member,type Actor} from './v4-admin-auth.ts';
import {recordReview,reportReviews} from './v4-nlu-review.ts';
import {generateIntentParts} from './v4-intents.ts';
import {collectIntents} from './v3-memory.ts';
import {queueTemplate} from './v3-templates.ts';
import {crmEvents} from './v3-crm.ts';
import {platformOverview,conversationDetail,controlConversation,publishFaq,retireFaq} from './admin.ts';
import {setZaloCredentials} from './v3-channel-credentials.ts';
import {websiteAttachment,attachmentList,attachmentDownload,storeAttachment,type AttachmentBucket} from './v3-attachments.ts';
import {authorizeTenant,issueKey,revokeKey} from './v3-rbac.ts';
import {temporalQuery,temporalClarification} from './v3-temporal.ts';
import {scientificMirrorAnswer} from './v3-scientific.ts';
import {mirrorSourceCurrent} from './v3-cms-sync.ts';
import {providers,validModel,providerAllowed,type MultiEnv,type ModelProvider} from './v3-models.ts';
import {reserveCredits,budgetCap,type GuardEnv} from '../abuse-guard.ts';
import {hash,embed,type Db,type Env} from '../shared.ts';
import {boundedText} from '../request-body.ts';
import {beginTurn,validConversationKey,validRequestId,quickAnswer,beginVerifiedChannelTurn,finishTurn,failTurn} from './store.ts';
import {processTurn} from './orchestrator.ts';
import {analyzeLocale,intents,suspectedSecret} from './nlu.ts';
import {localAnswer,ingestDocument,retireDocument,reviewRelation,closeValidity} from './v2-knowledge.ts';
import {findCache,cacheEligible,type BotConfig,type AnswerKV} from './v2-cache.ts';
import {websiteInbox,forgetWebsite,feedback,agentReply,crmPermission} from './v2-dialogue.ts';
import {analytics} from './v2-analytics.ts';
import {POLICY,type Answer,type Usage,type HistoryMessage,type InboundMessage} from './types.ts';
import type {FAQSourceBinding} from './faq-source.ts';
export type ServiceEnv={CHATBOT_DB:Db;CMS_KNOWLEDGE?:{fetch(request:Request):Promise<Response>};CHATBOT_INTERNAL_SECRET?:string;PLATFORM_ADMIN_SECRET?:string;WEBSITE_TENANT?:string;AI:Env['AI'];CHATBOT_VECTORS:Env['CHATBOT_VECTORS'];OPENAI_API_KEY?:string;EVENT_QUEUE?:{send(body:unknown):Promise<void>};CHATBOT_SPAM_GUARD_ENABLED?:string;ANSWER_CACHE?:AnswerKV;ATTACHMENTS?:AttachmentBucket;[key:string]:unknown};
export const json=(v:unknown,status=200)=>Response.json(v,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
export async function authorized(request:Request,secret:unknown){return typeof secret==='string'&&secret.length>=32&&await hash(request.headers.get('authorization')??'')===await hash(`Bearer ${secret}`);}
export async function config(env:ServiceEnv,tenant:string):Promise<BotConfig>{const c=await env.CHATBOT_DB.prepare('SELECT * FROM bot_configs WHERE tenant_id=? AND enabled=1').bind(tenant).first();if(!c)throw Error('Bot unavailable');return c;}
function localEnv(env:ServiceEnv):Env{return {...env,DB:env.CHATBOT_DB,__chatbotDeadlineMs:Date.now()+130000,CHATBOT_SPAM_GUARD_ENABLED:'1'} as Env;}
async function cms(env:ServiceEnv,payload:unknown){if(!env.CMS_KNOWLEDGE||!env.CHATBOT_INTERNAL_SECRET)throw Error('CMS connector unavailable');const res=await env.CMS_KNOWLEDGE.fetch(new Request('https://cms.internal/api/chat/knowledge-internal',{method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${env.CHATBOT_INTERNAL_SECRET}`},body:JSON.stringify(payload)}));if(!res.ok)throw Error('CMS knowledge request failed');return await res.json() as any;}
export function engine(env:ServiceEnv,c:BotConfig,locale:string,cohort?:number){
 const gen=async(q:string,h:HistoryMessage[],usage:Usage[]):Promise<Answer>=>{const temporal=temporalQuery(q);if(temporal.kind==='clarify')return temporalClarification;
 const route=await env.CHATBOT_DB.prepare('SELECT provider,model,reasoning_effort FROM model_routes WHERE tenant_id=? AND intent=?').bind(c.tenant_id,analyzeLocale(q,locale).intent).first();const selected=route?{...c,...route}:c;
 if(c.knowledge_mode==='cms'&&env.CHATBOT_SCIENTIFIC_MIRROR==='1')return scientificMirrorAnswer(localEnv(env),selected,q,h,locale,usage,env.CHATBOT_SCIENTIFIC_ENGINE==='consultation_v5');
 if(c.knowledge_mode==='cms'&&temporal.kind==='current'){if(c.tenant_id!=='drbulja')throw Error('CMS connector not configured for tenant');const r=await cms(env,{op:'answer',question:q,history:h,locale,cohort});if(!r.answer||typeof r.answer.answer!=='string'||!Array.isArray(r.answer.sources))throw Error('Invalid CMS answer');if(Array.isArray(r.usage))usage.push(...r.usage);return r.answer;}return localAnswer(localEnv(env),selected,q,h,usage);};
 const check=async(url:string,binding:FAQSourceBinding)=>c.knowledge_mode==='cms'&&(env.CHATBOT_SCIENTIFIC_MIRROR==='1'?await mirrorSourceCurrent(env.CHATBOT_DB,c.tenant_id,url,binding):(await cms(env,{op:'faq',url,binding})).current===true);
 return {gen,check,options:{config:c,embedding:(q:string)=>embed(localEnv(env),q),cacheKV:env.ANSWER_CACHE}};
}
const normalizedLocale=(v:unknown)=>typeof v==='string'&&['en','fr','de','es','ja','ko','zh-cn'].includes(v.toLowerCase())?v.toLowerCase():'en';
export async function website(env:ServiceEnv,request:Request){
 if(!await authorized(request,env.CHATBOT_INTERNAL_SECRET))return json({error:'Not found'},404);
 const tenant=env.WEBSITE_TENANT??'drbulja',db=env.CHATBOT_DB;const p=new URL(request.url).pathname;
 if(p==='/v1/attachment'){if(!env.ATTACHMENTS||env.CHATBOT_ATTACHMENTS_ENABLED!=='1')return json({error:'Attachments disabled'},503);return json(await websiteAttachment(db,env.ATTACHMENTS,tenant,request));}
 const d=JSON.parse(await boundedText(request,20000));
 if(p==='/v1/file')return websiteFile(env,tenant,d.conversationKey,d.id);
 if(p==='/v1/inbox')return json(await websiteInbox(db,tenant,d.conversationKey));
 if(p==='/v1/forget')return json(await forgetWebsite(db,tenant,d.conversationKey));
 if(p==='/v1/crm-consent'){if(typeof d.granted!=='boolean')return json({error:'Invalid consent'},400);return json(await crmPermission(db,tenant,d.conversationKey,d.granted));}
 if(p==='/v1/feedback')return json(await feedback(db,tenant,d.conversationKey,d.rating));
 const q=typeof d.question==='string'?d.question.trim():'';if(!q||q.length>500||suspectedSecret(q))return json({error:'Invalid question or suspected secret'},400);
 const locale=normalizedLocale(d.pageLocale),c=await config(env,tenant),cohort=Number.isInteger(d.graphCohort)&&d.graphCohort>=0&&d.graphCohort<100?d.graphCohort:undefined,{gen,check,options}=engine(env,c,locale,cohort);
 if(d.storageConsent===POLICY){if(!validConversationKey(d.conversationKey)||!validRequestId(d.requestId))return json({error:'Invalid conversation credentials'},400);
 const s=await beginTurn(db,d.conversationKey,d.requestId,q,locale,tenant);if(s.kind==='replay')return json(s.answer);if(s.kind!=='started')return json({error:s.kind},s.kind==='busy'?429:409);
 if(d.attribution&&typeof d.attribution==='object'){const clean=(v:unknown)=>typeof v==='string'&&!suspectedSecret(v)&&/^[\w .-]{1,100}$/.test(v)?v:null;try{await db.prepare('INSERT OR IGNORE INTO attribution(conversation_id,source,medium,campaign) VALUES(?,?,?,?)').bind(s.turn.conversationId,clean(d.attribution.source),clean(d.attribution.medium),clean(d.attribution.campaign)).run()}catch{/* optional metadata */}}
 const a=await processTurn(db,s.turn,q,locale,gen,check,options);return json(a);}
 const history:HistoryMessage[]=Array.isArray(d.history)?d.history.filter((m:any)=>m&&['user','assistant'].includes(m.role)&&typeof m.content==='string'&&!suspectedSecret(m.content)).slice(-3).map((m:any)=>({role:m.role,content:m.content.slice(0,500)})):[];
 const a=analyzeLocale(q,locale);if(!history.length&&!a.followup&&collectIntents(q,locale).length===1){if(a.exactFaq){const f=await quickAnswer(db,q,locale,a.intent,check,tenant);if(f)return json(f);}const cached=await findCache(db,c,q,locale,0,()=>embed(localEnv(env),q),check,env.ANSWER_CACHE);if(cached)return json(cached.answer);}
 // Stateless chats do not persist contents or use shared personalized cache.
 const multi=await generateIntentParts(q,locale,history,[],gen);return json(multi??await gen(q,history,[]));
}
export async function processInbound(env:ServiceEnv,m:InboundMessage){
 const c=await config(env,m.tenantId),{gen,check,options}=engine(env,c,m.locale,parseInt((await hash(JSON.stringify([m.tenantId,m.accountId,m.externalUserId]))).slice(0,8),16)%100),db=env.CHATBOT_DB;
 const guard=localEnv(env) as GuardEnv;if(!await reserveCredits(guard,'public',1,budgetCap(guard,'public')))throw Error('Daily channel budget reached');
 if(suspectedSecret(m.content))throw Error('Secret detected');const s=await beginVerifiedChannelTurn(db,m);
 const owner=await hash(JSON.stringify([m.tenantId,m.channel,m.accountId,m.externalUserId]));const cid=`channel:${await hash(JSON.stringify([owner,m.externalConversationId]))}`;
 if(s.kind==='started'){await db.prepare('INSERT INTO channel_destinations(conversation_id,account_id,recipient) VALUES(?,?,?) ON CONFLICT(conversation_id) DO UPDATE SET recipient=excluded.recipient').bind(cid,m.accountId,m.externalUserId).run();if(m.media){let a:Answer;try{if(!env.ATTACHMENTS||env.CHATBOT_ATTACHMENTS_ENABLED!=='1')throw Error('Media disabled');const {downloadInboundMedia}=await import('./v2-channels.ts');const bytes=await downloadInboundMedia(env,m);const permitted=await db.prepare("SELECT 1 FROM channel_permissions WHERE tenant_id=? AND channel=? AND account_id=? AND external_id=? AND granted_at>datetime('now','-30 days')").bind(m.tenantId,m.channel,m.accountId,owner).first();if(!permitted)throw Error('Consent revoked');await storeAttachment(db,env.ATTACHMENTS,m.tenantId,cid,bytes);a={answer:'Your attachment has been stored for human review. Do not send confidential files. A human advisor may not be immediately available.',sources:[],status:'waiting_agent',topScore:0};}catch{a={answer:'I could not accept this attachment. Please contact a human advisor through an approved secure channel.',sources:[],status:'waiting_agent',topScore:0};}await finishTurn(db,s.turn,a,{...s.turn.state,intent:'human_handoff'},'attachment_handoff',[],0,'attachment_review');return {answer:a,conversationId:cid};}const a=await processTurn(db,s.turn,m.content,m.locale,gen,check,options);return {answer:a,conversationId:cid};}
 if(s.kind==='replay')return {answer:s.answer,conversationId:cid};throw Error(`Inbound turn ${s.kind}`);
}
export async function admin(env:ServiceEnv,request:Request){
 const root=await authorized(request,env.PLATFORM_ADMIN_SECRET);
 const d=JSON.parse(await boundedText(request,180000)),db=env.CHATBOT_DB;const tenant=String(d.tenant??'');if(!/^[a-z0-9_-]{1,64}$/.test(tenant))return json({error:'Invalid tenant'},400);
 const actor=await adminActor(env,request,tenant,root);if(!actor||!actorPermits(actor,d.op)){await auditAdmin(db,tenant,actor?.id??'anonymous',d.op,'denied');return json({error:'Not found'},404);}
 // Record an attempt before a side effect. A crash leaves a visible attempt without success.
 await auditAdmin(db,tenant,actor.id,d.op,'attempt');
 try{const response=await adminOperation(env,d,tenant,actor);await auditAdmin(db,tenant,actor.id,d.op,response.ok?'success':'rejected');return response;}catch(e){await auditAdmin(db,tenant,actor.id,d.op,'failed');throw e;}
}
async function adminOperation(env:ServiceEnv,d:any,tenant:string,actor:Actor){const db=env.CHATBOT_DB,root=actor.role==='root';
 if(root&&['addMember','revokeMember'].includes(d.op))return json(await member(env,tenant,d));
 if(d.op==='auditList')return json((await db.prepare('SELECT actor,operation,outcome,created_at FROM platform_admin_audit WHERE tenant_id=? ORDER BY created_at DESC LIMIT 100').bind(tenant).all()).results??[]);
 if(root&&d.op==='benchmarkConsultation'){if(env.CHATBOT_BENCHMARK_ENABLED!=='1'||tenant!=='drbulja'||typeof d.question!=='string'||!d.question.trim()||d.question.length>1200||suspectedSecret(d.question))return json({error:'Benchmark disabled or invalid public question'},400);
  const h:HistoryMessage[]=d.history??[];const locale=d.locale??'en';if(!Array.isArray(h)||h.length>2||h.some((m:any)=>!m||!['user','assistant'].includes(m.role)||typeof m.content!=='string'||!m.content.trim()||m.content.length>6000||suspectedSecret(m.content))||(h.length!==0&&(h.length!==2||h[0].role!=='user'||h[1].role!=='assistant'))||!['en','vi'].includes(locale))return json({error:'Invalid public benchmark history or locale'},400);
  const c=await config(env,tenant);const provider=c.provider??'openai';if(d.expectedProvider!==undefined&&(!providers.includes(d.expectedProvider)||d.expectedProvider!==provider)||d.expectedModel!==undefined&&d.expectedModel!==c.model||env.CHATBOT_REQUIRED_PROVIDER&&env.CHATBOT_REQUIRED_PROVIDER!==provider)return json({error:'Benchmark provider/model mismatch',provider,model:c.model},409);if(!providerAllowed(localEnv(env) as MultiEnv,provider))return json({error:'Benchmark provider not permitted',provider,model:c.model},409);const measure=async(candidate:boolean)=>{const usage:Usage[]=[];const trace:ConsultationTrace={};const start=Date.now();try{return {result:{answer:await scientificMirrorAnswer(localEnv(env),c,d.question,h,locale,usage,candidate,candidate&&d.trace===true?trace:undefined),usage},elapsedMs:Date.now()-start,...(candidate&&d.trace===true?{trace}:{})};}catch{return {error:'generation failed',elapsedMs:Date.now()-start};}};const mirror=d.candidateOnly===true?null:await measure(false);const candidate=await measure(true);return json({knowledgeRevision:c.knowledge_revision,provider,model:c.model,reasoning:c.reasoning_effort,mirror,candidate});}
 if(root&&d.op==='benchmarkParity'){if(env.CHATBOT_BENCHMARK_ENABLED!=='1'||tenant!=='drbulja'||typeof d.question!=='string'||!d.question.trim()||d.question.length>500||suspectedSecret(d.question))return json({error:'Benchmark disabled or invalid public question'},400);const c=await config(env,tenant);const measure=async(fn:()=>Promise<unknown>)=>{const start=Date.now();try{return {result:await fn(),elapsedMs:Date.now()-start};}catch{return {error:'generation failed',elapsedMs:Date.now()-start};}};const legacy=await measure(()=>cms(env,{op:'answer',question:d.question,history:[],locale:'en',cohort:0}));const usage:Usage[]=[];const mirror=await measure(async()=>({answer:await scientificMirrorAnswer(localEnv(env),c,d.question,[],'en',usage),usage}));return json({knowledgeRevision:c.knowledge_revision,mirrorModel:c.model,mirrorReasoning:c.reasoning_effort,legacy,mirror});}
 if(d.op==='nluReview')return json(await recordReview(db,tenant,d));
 if(d.op==='nluCalibration')return json(await reportReviews(db,tenant));
 if(root&&d.op==='issueKey')return json(await issueKey(db,tenant,d.role));
 if(root&&d.op==='revokeKey')return json(await revokeKey(db,tenant,d.id));
 if(root&&d.op==='zaloCredentials'){const {cfg}=await import('./v2-channels.ts');const channel=cfg(env,'zalo');if(channel.tenantId!==tenant||channel.accountId!==d.accountId)throw Error('Zalo account mismatch');return json(await setZaloCredentials(db,env.CHANNEL_CREDENTIALS_KEY,tenant,d.accountId,d.credentials));}
 if(d.op==='createTenant'){if(tenant==='drbulja')throw Error('Reserved tenant');if(typeof d.name!=='string'||!d.name.trim()||d.name.length>100)throw Error('Invalid name');await db.batch([db.prepare('INSERT INTO tenants VALUES(?,?)').bind(tenant,d.name),db.prepare('INSERT INTO bot_configs(tenant_id,enabled) VALUES(?,1)').bind(tenant)]);return json({ok:true});}
 const c=await config(env,tenant);
 if(['cacheStarter','cachePreview','cacheApprove','cacheList','cacheRetire','cacheAnalytics','cacheSuggestions'].includes(d.op)){
  try{const check=engine(env,c,'en').check;
   if(d.op==='cacheStarter')return json(publicCacheDrafts(c));
   if(d.op==='cachePreview')return json(await previewCache(db,c,d,check));
   if(d.op==='cacheApprove')return json(await publishCache(db,c,d,check,q=>embed(localEnv(env),q)));
   if(d.op==='cacheList')return json(await listCache(db,c));
   if(d.op==='cacheRetire')return json(await removeCache(db,c,d));
   if(d.op==='cacheAnalytics')return json(await cacheAnalytics(db,c));
   if(d.op==='cacheSuggestions')return json(await cacheSuggestions(db,c));
  }catch(e){if(e instanceof CacheAdminError)return json({error:e.message},e.status);throw e;}
 }
 if(d.op==='ingest'){if(c.knowledge_mode!=='local')throw Error('Use CMS publication for Dr Bulja');const r=await ingestDocument(db,tenant,d.document);return json(r);}
 if(d.op==='mirrorCms'){if(c.knowledge_mode!=='cms'||tenant!=='drbulja'||d.reviewed!==true||typeof d.validFrom!=='string')throw Error('Review and validity required');const source=await cms(env,{op:'snapshot',url:d.url});return json(await ingestDocument(db,tenant,{...source.document,validFrom:d.validFrom,validTo:d.validTo}));}
 if(d.op==='closeValidity'){if(d.reviewed!==true)throw Error('Review required');return json(await closeValidity(db,tenant,d.id,d.validTo));}
 if(d.op==='retire'){await retireDocument(db,tenant,d.externalId);return json({ok:true});}
 if(d.op==='relation'){if(d.reviewed!==true)throw Error('Review required');return json({id:await reviewRelation(db,tenant,d.relation)});}
 if(d.op==='cache'){if(c.knowledge_mode!=='local'||d.reviewed!==true||typeof d.question!=='string'||!cacheEligible(d.question)||typeof d.answer!=='string'||!d.answer.trim()||d.answer.length>2000||suspectedSecret(d.answer))throw Error('Not eligible');const locale=normalizedLocale(d.locale);const {normalizeFaq,analyze}=await import('./nlu.ts');const vec=d.semantic===true?JSON.stringify(await embed(localEnv(env),d.question)):null;await db.prepare("INSERT INTO approved_cache(id,tenant_id,locale,intent,question,normalized_question,answer,knowledge_revision,policy_version,embedding_json,expires_at) VALUES(?,?,?,?,?,?,?,?,?,?,datetime('now','+7 days')) ON CONFLICT(tenant_id,locale,intent,normalized_question,knowledge_revision,policy_version) DO UPDATE SET answer=excluded.answer,embedding_json=excluded.embedding_json,expires_at=excluded.expires_at").bind(crypto.randomUUID(),tenant,locale,analyze(d.question).intent,d.question,normalizeFaq(d.question),d.answer,c.knowledge_revision,c.policy_version,vec).run();return json({ok:true});}
 if(d.op==='configure'||d.op==='modelRoute'){const provider:ModelProvider=d.provider??'openai';if((c.knowledge_mode==='cms'&&env.CHATBOT_SCIENTIFIC_MIRROR!=='1')||!providers.includes(provider)||!providerAllowed(localEnv(env) as MultiEnv,provider)||!['none','low','medium','high'].includes(d.reasoningEffort)||!validModel(provider,d.model)||(provider!=='openai'&&!(provider==='gemini'&&d.model==='gemini-3.8-flash')&&d.reasoningEffort!=='none'))throw Error('Invalid or disallowed model configuration');
  if(d.op==='modelRoute'){if(!intents.includes(d.intent))throw Error('Invalid intent');await db.batch([db.prepare('INSERT INTO model_routes(tenant_id,intent,provider,model,reasoning_effort) VALUES(?,?,?,?,?) ON CONFLICT(tenant_id,intent) DO UPDATE SET provider=excluded.provider,model=excluded.model,reasoning_effort=excluded.reasoning_effort').bind(tenant,d.intent,provider,d.model,d.reasoningEffort),db.prepare('UPDATE bot_configs SET policy_version=? WHERE tenant_id=?').bind(crypto.randomUUID(),tenant),db.prepare('DELETE FROM approved_cache WHERE tenant_id=?').bind(tenant)]);}
  else await db.batch([db.prepare('UPDATE bot_configs SET provider=?,model=?,reasoning_effort=?,policy_version=? WHERE tenant_id=?').bind(provider,d.model,d.reasoningEffort,crypto.randomUUID(),tenant),db.prepare('DELETE FROM approved_cache WHERE tenant_id=?').bind(tenant)]);return json({ok:true});}
 if(d.op==='attachmentList')return json(await attachmentList(db,tenant,d.conversationId));
 if(d.op==='attachmentGet'){if(!env.ATTACHMENTS)return json({error:'Unavailable'},503);return attachmentDownload(db,env.ATTACHMENTS,tenant,d.id);}
 if(d.op==='queueMedia')return json(await queueMedia(env,tenant,d.conversationId,d.attachmentId,d.requestId));
 if(d.op==='queueTemplate')return json(await queueTemplate(env,tenant,d.conversationId,d.template,d.requestId));
 if(d.op==='agentReply')return json(await agentReply(db,tenant,d.conversationId,d.content,d.requestId));
 if(d.op==='overview')return json(await platformOverview({CHATBOT_DB:db,CHATBOT_PLATFORM_ENABLED:'1'},tenant));
 if(d.op==='inboxList')return json((await db.prepare('SELECT id,locale,status,channel,updated_at FROM conversations WHERE tenant_id=? ORDER BY updated_at DESC LIMIT 50').bind(tenant).all()).results??[]);
 if(d.op==='detail')return json(await conversationDetail(db,d.conversationId,tenant));
 if(d.op==='control'){if(!['resume','resolve','delete'].includes(d.action)||d.action==='delete'&&!root&&!actorPermits(actor,'overview'))throw Error('Disallowed action');return json(await controlConversation(db,d.conversationId,d.action,tenant));}
 if(d.op==='indexStatus')return json(await indexProgress(db,tenant));
 if(d.op==='syncNow'){if(tenant!=='drbulja'||c.knowledge_mode!=='cms'||env.CHATBOT_CMS_SYNC!=='1'||!env.EVENT_QUEUE)return json({error:'CMS sync unavailable'},503);await env.EVENT_QUEUE.send({kind:'cms-sync'});return json({queued:true},202);}
 if(d.op==='indexNow'){if(!env.EVENT_QUEUE)return json({error:'Index queue unavailable'},503);await queueIndex(env,tenant);return json({queued:true},202);}
 if(d.op==='reindex'){if(d.confirmed!==true||!env.EVENT_QUEUE)return json({error:'Confirmation and queue required'},400);await requestReindex(db,tenant);await queueIndex(env,tenant);return json({queued:true},202);}
 if(d.op==='syncStatus')return json(await db.prepare('SELECT collection_index,cursor,last_complete_at,published_epoch FROM cms_sync_state WHERE tenant_id=?').bind(tenant).first());
 if(d.op==='faqPublish'){if(tenant!=='drbulja'||d.reviewed!==true||!await engine(env,c,d.value?.locale??'en').check(d.value?.sourceUrl,d.binding))throw Error('FAQ source not current');return json(await publishFaq(db,d.value,d.binding));}
 if(d.op==='faqRetire'){if(tenant!=='drbulja')throw Error('Use approved cache for local bots');return json(await retireFaq(db,d.id));}
 if(d.op==='crmEvents')return json(await crmEvents(env,tenant));
 if(d.op==='analytics')return json(await analytics(db,tenant));
 return json({error:'Unknown operation'},400);
}

export async function adminUpload(env:ServiceEnv,request:Request){const db=env.CHATBOT_DB,tenant=request.headers.get('x-tenant')??'',cid=request.headers.get('x-conversation-id')??'';if(!/^[a-z0-9_-]{1,64}$/.test(tenant)||!env.ATTACHMENTS||env.CHATBOT_ATTACHMENTS_ENABLED!=='1')return json({error:'Unavailable'},404);const actor=await adminActor(env,request,tenant,await authorized(request,env.PLATFORM_ADMIN_SECRET));if(!actor||!actorPermits(actor,'queueMedia'))return json({error:'Not found'},404);await auditAdmin(db,tenant,actor.id,'uploadMedia','attempt');try{const result=await uploadAgentFile(db,env.ATTACHMENTS,tenant,cid,request);await auditAdmin(db,tenant,actor.id,'uploadMedia','success');return json(result);}catch(e){await auditAdmin(db,tenant,actor.id,'uploadMedia','failed');throw e;}}
