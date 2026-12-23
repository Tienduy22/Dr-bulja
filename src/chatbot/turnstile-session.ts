/** One-time Turnstile Siteverify, followed by short-lived signed HttpOnly cookie.
 * Session is bound to IP + User-Agent, no DB row or long-term tracking cookie.
 */
import type {Env} from './shared.ts';
export type TurnstileEnv=Env & {
 TURNSTILE_ENABLED?:string; TURNSTILE_SECRET_KEY?:string; TURNSTILE_SESSION_SECRET?:string;
 __turnstileFetch?:typeof fetch;
};
const encoder=new TextEncoder();
const decode=(value:string)=>Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')),x=>x.charCodeAt(0));
const encode=(bytes:Uint8Array)=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
export const turnstileActive=(env:TurnstileEnv)=>env.TURNSTILE_ENABLED==='1';
const cookieName='drbulja_chat_session';
async function signingKey(env:TurnstileEnv){
 const secret=env.TURNSTILE_SESSION_SECRET;
 if(!secret||secret.length<32)throw Error('TURNSTILE_SESSION_SECRET must contain >=32 characters');
 return crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
}
function identity(request:Request){return `${request.headers.get('cf-connecting-ip')||'unknown'}|${(request.headers.get('user-agent')||'').slice(0,250)}`;}
export async function issueChatCookie(env:TurnstileEnv,request:Request){
 const expire=Math.floor(Date.now()/1000)+900;
 const payload=`${expire}.${crypto.randomUUID()}`;
 const key=await signingKey(env);
 const sig=await crypto.subtle.sign('HMAC',key,encoder.encode(`${payload}|${identity(request)}`));
 return `${cookieName}=${payload}.${encode(new Uint8Array(sig))}; Max-Age=900; Path=/api/chat; HttpOnly; Secure; SameSite=Strict`;
}
export async function validChatCookie(env:TurnstileEnv,request:Request){
 if(!turnstileActive(env))return true;
 const found=(request.headers.get('cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='));
 if(!found)return false;
 const value=found.slice(cookieName.length+1);
 const match=value.match(/^(\d{10})\.([0-9a-f-]{36})\.([A-Za-z0-9_-]{43})$/i);
 if(!match)return false;
 const exp=Number(match[1]);if(exp<Math.floor(Date.now()/1000)||exp>Date.now()/1000+901)return false;
 const payload=`${match[1]}.${match[2]}`;
 try{
  const signature=decode(match[3]);
  const key=await signingKey(env);
  return await crypto.subtle.verify('HMAC',key,signature,encoder.encode(`${payload}|${identity(request)}`));
 }catch{return false;}
}
export async function verifyTurnstile(env:TurnstileEnv,request:Request,token:string){
 if(!turnstileActive(env))return true;
 if(!env.TURNSTILE_SECRET_KEY)throw Error('TURNSTILE_SECRET_KEY missing');
 if(!token||token.length>2048)return false;
 const params=new URLSearchParams({secret:env.TURNSTILE_SECRET_KEY,response:token,idempotency_key:crypto.randomUUID()});
 const ip=request.headers.get('cf-connecting-ip');if(ip)params.set('remoteip',ip);
 const r=await (env.__turnstileFetch??fetch)('https://challenges.cloudflare.com/turnstile/v0/siteverify',{
  method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:params.toString(),signal:AbortSignal.timeout(12000),
 });
 if(!r.ok)return false;
 const value=await r.json() as {success?:boolean;hostname?:string;action?:string};
 const expectedHost=new URL(request.url).hostname;
 return value.success===true&&value.hostname===expectedHost&&value.action==='drbulja-chat';
}
