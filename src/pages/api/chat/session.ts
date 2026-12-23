import type {APIRoute} from 'astro';
import {env} from 'cloudflare:workers';
import {issueChatCookie,turnstileActive,validChatCookie,verifyTurnstile,type TurnstileEnv} from '../../../chatbot/turnstile-session';
import {edgeAllowed,logGuard,type GuardEnv,enabled} from '../../../chatbot/abuse-guard';
import {hash} from '../../../chatbot/shared';
import {boundedText,BodyTooLargeError} from '../../../chatbot/request-body';
export const prerender=false;
const json=(obj:unknown,status=200,headers:Record<string,string>={})=>new Response(JSON.stringify(obj),{status,headers:{'content-type':'application/json','cache-control':'no-store',...headers}});
export const GET:APIRoute=async({request})=>{
 const e=env as unknown as TurnstileEnv;
 if(!turnstileActive(e))return json({verified:true,disabled:true});
 try{return await validChatCookie(e,request)?json({verified:true}):json({verified:false},401)}
 catch{return json({verified:false},503)}
};
export const POST:APIRoute=async({request})=>{
 const origin=request.headers.get('origin');if(!origin||origin!==new URL(request.url).origin)return json({error:'Invalid origin'},403);
 const e=env as unknown as TurnstileEnv&GuardEnv;
 if(!turnstileActive(e))return json({ok:true,disabled:true});
 // Fail closed on server configuration errors; never bypass verification.
 if(!e.TURNSTILE_SECRET_KEY||!e.TURNSTILE_SESSION_SECRET)return json({error:'Chat verification is not configured'},503);
 if(!/^application\/json\b/i.test(request.headers.get('content-type')||''))return json({error:'JSON required'},415);
 if(Number(request.headers.get('content-length')||0)>2600)return json({error:'Payload too large'},413);
 const ip=request.headers.get('cf-connecting-ip')||'unknown';
 try{
  if(enabled(e)&&!await edgeAllowed(e,(await hash(ip)).slice(0,32)))return json({error:'Too many verification requests'},429);
  let raw:string;try{raw=await boundedText(request,2600)}catch(error){return error instanceof BodyTooLargeError?json({error:'Payload too large'},413):json({error:'Invalid request body'},400)}
  let token:string;try{const body=JSON.parse(raw);token=typeof body?.token==='string'?body.token:''}catch{return json({error:'Invalid JSON'},400)}
  if(!await verifyTurnstile(e,request,token)){
   await logGuard(e,'public','turnstile_denied');return json({error:'Verification failed. Please retry'},403);
  }
  return json({ok:true},200,{'Set-Cookie':await issueChatCookie(e,request)});
 }catch(error){console.error('[chatbot][turnstile] unavailable',String(error));return json({error:'Chat verification unavailable'},503)}
};
