import type {APIRoute} from 'astro';
import {env} from 'cloudflare:workers';
import {answerQuestion} from '../../chatbot/answer';
import {normalizeChatPageLocale} from '../../chatbot/multilingual';
import {checkRate} from '../../chatbot/rate-limit';
import {ANSWER_MODEL,EMBED_MODEL,hash,type Env} from '../../chatbot/shared';
import {acquireLease,budgetCap,edgeAllowed,enabled,logGuard,releaseLease,reserveCredits,type GuardEnv} from '../../chatbot/abuse-guard';
import {turnstileActive,validChatCookie,type TurnstileEnv} from '../../chatbot/turnstile-session';
import {boundedText,BodyTooLargeError} from '../../chatbot/request-body';
import {platformEnabled,platformDb,POLICY,type PlatformEnv} from '../../chatbot/platform/types';
import {beginTurn,validConversationKey,validRequestId,quickAnswer} from '../../chatbot/platform/store';
import {suspectedSecret,analyze} from '../../chatbot/platform/nlu';
import {faqSourceCurrent} from '../../chatbot/platform/faq-source';
import {processTurn} from '../../chatbot/platform/orchestrator';
export const prerender=false;
const reply=(value:any,status=200)=>new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff',...(status===429?{'retry-after':'60'}:{})}});
export const POST:APIRoute=async({request})=>{
 const origin=request.headers.get('origin');if(!origin||origin!==new URL(request.url).origin)return reply({error:'Invalid origin'},403);
 if(!/^application\/json\b/i.test(request.headers.get('content-type')||''))return reply({error:'JSON required'},415);
 if(Number(request.headers.get('content-length')||0)>4096)return reply({error:'Payload too large'},413);
 const e=env as unknown as Env&GuardEnv&TurnstileEnv&PlatformEnv;
 const platform=platformEnabled(e);
 const ip=request.headers.get('cf-connecting-ip')||'unknown';
 try{if(enabled(e)&&!await edgeAllowed(e,(await hash(ip)).slice(0,32)))return reply({error:'Too many requests'},429)}
 catch{return reply({error:'Chat security service unavailable'},503)}
 let data:any;
 try{const raw=await boundedText(request,4096);data=JSON.parse(raw)}
 catch(error){return error instanceof BodyTooLargeError?reply({error:'Payload too large'},413):reply({error:'Invalid JSON'},400)}
 const question=typeof data?.question==='string'?data.question.trim():'';if(!question||question.length>500)return reply({error:'Question length must be 1–500 characters'},400);
 const persist=platform&&data.storageConsent===POLICY;
 if(persist&&(!validConversationKey(data.conversationKey)||!validRequestId(data.requestId)))return reply({error:'Conversation consent and credentials required'},400);
 if(platform&&suspectedSecret(question))return reply({error:'Do not send credentials or secrets in chat'},400);
 const history=Array.isArray(data.history)?data.history.slice(-3).filter((x:any)=>(x?.role==='user'||x?.role==='assistant')&&typeof x.content==='string').map((x:any)=>({role:x.role,content:x.content.slice(0,500)})):[];
 let status='error',sources:any[]=[],score=0,accepted=false;
 let lease:string|null=null;
 try{
  // Signature check precedes all paid AI, Vectorize and D1 quota work.
  if(turnstileActive(e)&&!await validChatCookie(e,request))return reply({error:'Human verification required',code:'TURNSTILE_REQUIRED'},403);
  const cfg=await e.DB.prepare('SELECT * FROM chatbot_settings WHERE id=1').first();
  if(!cfg?.enabled||!cfg?.quality_gate_passed)return reply({error:'Chatbot is currently unavailable'},503);
  const deadline=Date.now()+150_000;
  lease=await acquireLease(e,(await hash(ip)).slice(0,32),'public');
  if(lease==='')return reply({error:'An AI request is already processing. Retry shortly.'},429);
  if(!await checkRate(e,ip,cfg)){await logGuard(e,'public','quota_denied');return reply({error:'Daily or short-term chat limit reached. Please try later.'},429);}
  if(!await reserveCredits(e,'public',1,budgetCap(e,'public'))){await logGuard(e,'public','budget_denied');return reply({error:'Daily AI budget reached'},429);}
  accepted=true;
  const graphConfig=e as Env&{CHATBOT_GRAPH_MODE?:string;CHATBOT_GRAPH_APPROVED?:string};
  const session=(request.headers.get('cookie')||'').split(';').map(v=>v.trim()).find(v=>v.startsWith('drbulja_chat_session='));
  const graphCohort=graphConfig.CHATBOT_GRAPH_APPROVED==='1'&&graphConfig.CHATBOT_GRAPH_MODE!=='off'&&turnstileActive(e)&&session?parseInt((await hash(session)).slice(0,8),16)%100:undefined;
  const scoped=Object.create(e) as Env;scoped.__chatbotDeadlineMs=deadline;
  const pageLocale=normalizeChatPageLocale(data.pageLocale);
  const remote=e as typeof e&{CHATBOT_PLATFORM_REMOTE?:string;CHATBOT_INTERNAL_SECRET?:string;CHATBOT_PLATFORM?:{fetch(request:Request):Promise<Response>}};
  if(remote.CHATBOT_PLATFORM_REMOTE==='1'){
   if(!remote.CHATBOT_PLATFORM||!remote.CHATBOT_INTERNAL_SECRET)throw Error('Platform binding missing');
   const r=await remote.CHATBOT_PLATFORM.fetch(new Request('https://chatbot.internal/v1/chat',{method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${remote.CHATBOT_INTERNAL_SECRET}`},body:JSON.stringify({...data,question,history,pageLocale,graphCohort})}));
   return reply(await r.json(),r.status);
  }
  let result;
  if(persist){
   const db=platformDb(e);
   const start=await beginTurn(db,data.conversationKey,data.requestId,question,pageLocale||'en');
   if(start.kind==='busy')return reply({error:'Conversation is processing. Retry shortly.'},429);
   if(start.kind==='conflict'||start.kind==='failed')return reply({error:'Request already used. Send a new message.'},409);
   if(start.kind==='replay')return reply({answer:start.answer.answer,sources:start.answer.sources,status:start.answer.status});
   if(start.kind!=='started')throw Error('Unknown conversation state');
   result=await processTurn(db,start.turn,question,pageLocale||'en',async(q,serverHistory,usage)=>{
    scoped.__chatbotUsage=u=>usage.push(u);
    return await answerQuestion(scoped,q,serverHistory,{graphCohort,pageLocale});
   },(url,binding)=>faqSourceCurrent(scoped,url,binding));
  }else{
   // The non-persistent path can serve a stateless, approved FAQ without storing content.
   const a=platform&&!history.length?analyze(question):null;
   result=a?.exactFaq&&e.CHATBOT_DB?await quickAnswer(e.CHATBOT_DB,question,pageLocale||'en',a.intent,(url,binding)=>faqSourceCurrent(scoped,url,binding)):null;
   if(!result)result=await answerQuestion(scoped,question,history,{graphCohort,pageLocale});
  }
  status=result.status;sources=result.sources;score=result.topScore;
  await logGuard(e,'public','answered');
  return reply({answer:result.answer,sources,status});
 }catch(err){console.error('[chatbot] answer failed',platform?(err instanceof Error?err.name:'UnknownError'):String(err));if(accepted)await logGuard(e,'public','generation_error');return reply({error:'Chat is temporarily unavailable. Please try again later.'},503)}
 finally{
  await releaseLease(e,lease);
  // Deliberately skip chatbot_logs for blocked requests to prevent log-write amplification.
  if(accepted&&!platform&&(e as any).CHATBOT_PLATFORM_REMOTE!=='1'){try{await e.DB.prepare('INSERT INTO chatbot_logs(id,question,status,source_urls,top_score,embedding_model,generation_model) VALUES(?,?,?,?,?,?,?)').bind(crypto.randomUUID(),question,status,JSON.stringify(sources.map(s=>s.url)),score,EMBED_MODEL,ANSWER_MODEL).run()}catch{}}
 }
};
