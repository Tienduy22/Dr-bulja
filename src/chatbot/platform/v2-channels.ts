import {mediaDescriptor,downloadMedia,type ChannelMedia} from './v3-channel-media.ts';
import {getZaloAccess,refreshZalo} from './v3-channel-credentials.ts';
import {hash} from '../shared.ts';
import {boundedText} from '../request-body.ts';
import {json,type ServiceEnv} from './v2-service.ts';
import {POLICY,type Channel,type InboundMessage} from './types.ts';
import {suspectedSecret} from './nlu.ts';
export type Provider='messenger'|'whatsapp'|'zalo';
export type ChannelConfig={tenantId:string;accountId:string;token:string;appSecret:string;verifyToken?:string;appId?:string;graphVersion?:string;oaSecret?:string};
export function cfg(env:ServiceEnv,p:Provider):ChannelConfig{const raw=env[`${p.toUpperCase()}_CONFIG`];if(typeof raw!=='string')throw Error('Channel disabled');const c=JSON.parse(raw);if(!c.tenantId||!c.accountId||!c.token||!c.appSecret)throw Error('Invalid channel config');return c;}
const hex=(b:ArrayBuffer)=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
export async function hmac(secret:string,body:string){const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);return hex(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(body)));}
const equal=async(a:string,b:string)=>await hash(a)===await hash(b);
export async function parseWebhook(p:Provider,c:ChannelConfig,request:Request,raw:string):Promise<InboundMessage[]>{
 const b=JSON.parse(raw);const result:InboundMessage[]=[];
 const add=(sender:unknown,id:unknown,content:unknown,account:unknown,media?:ChannelMedia)=>{if(account!==c.accountId||typeof sender!=='string'||typeof id!=='string'||typeof content!=='string'||!content.trim()||content.length>500||suspectedSecret(content))return;result.push({tenantId:c.tenantId,channel:p,accountId:c.accountId,externalUserId:sender,externalConversationId:sender,externalMessageId:id,content:content.trim(),locale:'en',consentPolicy:POLICY,...(media?{media}:{})});};
 if(p==='zalo'){
  const stamp=String(b.timestamp??'');if(!c.appId||String(b.app_id)!==c.appId||!/^\d{13}$/.test(stamp)||Math.abs(Date.now()-Number(stamp))>300000)throw Error('Invalid Zalo timestamp');
  const signature=request.headers.get('X-ZEvent-Signature')??'';const expected=await hash(c.appId+raw+stamp+(c.oaSecret??c.appSecret));if(!await equal(signature.replace(/^mac\s*=\s*/i,''),expected))throw Error('Invalid signature');
  if(b.event_name==='user_send_text')add(b.sender?.id,b.message?.msg_id,b.message?.text,b.recipient?.id);else if(['user_send_image','user_send_file'].includes(b.event_name))for(const [i,item] of (b.message?.attachments??[]).slice(0,5).entries()){const media=mediaDescriptor(p,item);if(media&&typeof b.message?.msg_id==='string')add(b.sender?.id,`${b.message.msg_id}:media:${i}`,'Attachment for human review',b.recipient?.id,media);}return result;
 }
 if(!await equal(request.headers.get('x-hub-signature-256')??'',`sha256=${await hmac(c.appSecret,raw)}`))throw Error('Invalid signature');
 if(p==='messenger'&&b.object==='page')for(const e of b.entry??[])for(const m of e.messaging??[])if(!m.message?.is_echo&&m.recipient?.id===c.accountId){add(m.sender?.id,m.message?.mid,m.message?.text,e.id);for(const [i,item] of (m.message?.attachments??[]).slice(0,5).entries()){const media=mediaDescriptor(p,item);if(media&&typeof m.message?.mid==='string')add(m.sender?.id,`${m.message.mid}:media:${i}`,'Attachment for human review',e.id,media);}}
 if(p==='whatsapp'&&b.object==='whatsapp_business_account')for(const e of b.entry??[])for(const ch of e.changes??[])if(ch.field==='messages')for(const m of ch.value?.messages??[]){if(m.type==='text')add(m.from,m.id,m.text?.body,ch.value?.metadata?.phone_number_id);else{const media=mediaDescriptor(p,m);if(media)add(m.from,m.id,'Attachment for human review',ch.value?.metadata?.phone_number_id,media);}}
 return result;
}
export async function sendText(p:Provider,c:ChannelConfig,recipient:string,text:string,fetcher=fetch){
 const version=c.graphVersion;if(p!=='zalo'&&(!version||!/^v\d+\.\d+$/.test(version)))throw Error('Set Meta Graph API version');
 if(p==='zalo'&&text.length>500)text=text.slice(0,470)+'… Please contact our team.';else if(p==='messenger'&&text.length>1900)text=text.slice(0,1870)+'… Please contact our team.';else if(text.length>4000)text=text.slice(0,3970)+'… Please contact our team.';
 const url=p==='zalo'?'https://openapi.zalo.me/v3.0/oa/message/cs':`https://graph.facebook.com/${version}/${encodeURIComponent(c.accountId)}/messages`;
 const body=p==='zalo'?{recipient:{user_id:recipient},message:{text}}:p==='messenger'?{recipient:{id:recipient},messaging_type:'RESPONSE',message:{text}}:{messaging_product:'whatsapp',to:recipient,type:'text',text:{body:text}};
 const headers:Record<string,string>={'content-type':'application/json',...(p==='zalo'?{access_token:c.token}:{authorization:`Bearer ${c.token}`})};
 const r=await fetcher(url,{method:'POST',headers,body:JSON.stringify(body),signal:AbortSignal.timeout(20000),redirect:'error'});if(!r.ok)throw Error(`Delivery HTTP ${r.status}`);if(p==='zalo'){const v=await r.json() as any;if(v.error!==0)throw Error('Zalo rejected delivery');}return true;
}
export async function webhook(env:ServiceEnv,p:Provider,request:Request){
 let c:ChannelConfig;try{c=cfg(env,p)}catch{return json({error:'Not configured'},503)}
 if(request.method==='GET'&&p!=='zalo'){const s=new URL(request.url).searchParams;if(s.get('hub.mode')==='subscribe'&&c.verifyToken&&await equal(s.get('hub.verify_token')??'',c.verifyToken))return new Response(s.get('hub.challenge')??'');return json({error:'Forbidden'},403);}
 if(request.method!=='POST')return json({error:'Method'},405);
 if(!env.EVENT_QUEUE)return json({error:'Queue unavailable'},503);
 let messages:InboundMessage[];try{messages=await parseWebhook(p,c,request,await boundedText(request,100000))}catch{return json({error:'Invalid webhook'},403)}
 for(const m of messages){const db=env.CHATBOT_DB,id=await hash(JSON.stringify([m.tenantId,p,m.accountId,m.externalMessageId]));const identity=await hash(JSON.stringify([m.tenantId,p,m.accountId,m.externalUserId]));
  const consent=await db.prepare('SELECT granted_at FROM channel_permissions WHERE tenant_id=? AND channel=? AND account_id=? AND external_id=? AND granted_at>datetime(\'now\',\'-30 days\')').bind(m.tenantId,p,m.accountId,identity).first();
  if(['/forget','/agree','/crm-agree','/crm-stop','/template-agree','/template-stop'].includes(m.content)||!consent){const claim=await db.prepare('INSERT OR IGNORE INTO channel_command_events(id) VALUES(?)').bind(id).run();if(Number(claim.meta?.changes)!==1)continue;}
  if(m.content==='/template-agree'||m.content==='/template-stop'){if(!consent||p!=='whatsapp')continue;const customer=`anon:${identity}`;if(m.content==='/template-agree')await db.prepare("INSERT INTO channel_template_permissions(conversation_id) SELECT id FROM conversations WHERE tenant_id=? AND customer_id=? AND channel='whatsapp' ON CONFLICT(conversation_id) DO UPDATE SET granted_at=CURRENT_TIMESTAMP").bind(m.tenantId,customer).run();else await db.prepare('DELETE FROM channel_template_permissions WHERE conversation_id IN (SELECT id FROM conversations WHERE tenant_id=? AND customer_id=?)').bind(m.tenantId,customer).run();continue;}
  if(m.content==='/crm-agree' ||m.content==='/crm-stop'){if(!consent)continue;const customer=`anon:${identity}`;if(m.content==='/crm-agree')await db.prepare('INSERT OR IGNORE INTO crm_export_permissions(conversation_id) SELECT id FROM conversations WHERE tenant_id=? AND customer_id=?').bind(m.tenantId,customer).run();else await db.batch([db.prepare('DELETE FROM crm_export_permissions WHERE conversation_id IN (SELECT id FROM conversations WHERE tenant_id=? AND customer_id=?)').bind(m.tenantId,customer),db.prepare('DELETE FROM crm_inbound_events WHERE tenant_id=? AND conversation_id IN (SELECT id FROM conversations WHERE tenant_id=? AND customer_id=?)').bind(m.tenantId,m.tenantId,customer)]);continue;}
  if(m.content==='/forget'){const owner=identity;await db.batch([db.prepare('DELETE FROM channel_permissions WHERE tenant_id=? AND channel=? AND account_id=? AND external_id=?').bind(m.tenantId,p,m.accountId,owner),db.prepare('DELETE FROM customers WHERE tenant_id=? AND id=?').bind(m.tenantId,`anon:${owner}`),db.prepare('DELETE FROM inbound_events WHERE tenant_id=? AND channel=? AND account_id=? AND recipient=?').bind(m.tenantId,p,m.accountId,m.externalUserId)]);continue;}
  if(m.content==='/agree'){await db.prepare('INSERT INTO channel_permissions(tenant_id,channel,account_id,external_id) VALUES(?,?,?,?) ON CONFLICT(tenant_id,channel,account_id,external_id) DO UPDATE SET granted_at=CURRENT_TIMESTAMP').bind(m.tenantId,p,m.accountId,identity).run();continue;}
  if(!consent){await sendText(p,await activeConfig(env,p),m.externalUserId,'This AI chat can store messages for 30 days and sends questions to an AI provider. Do not share confidential details. Reply /agree to opt in or /forget to remove stored data. After starting a chat, /crm-agree separately permits minimal CRM event metadata; /crm-stop revokes it.'+(p==='whatsapp'?' /template-agree separately permits approved template messages; /template-stop revokes it.':''));continue;}
  await db.prepare('INSERT OR IGNORE INTO inbound_events(id,tenant_id,channel,account_id,recipient,payload) VALUES(?,?,?,?,?,?)').bind(id,m.tenantId,p,m.accountId,m.externalUserId,JSON.stringify(m)).run();await env.EVENT_QUEUE.send({kind:'inbound',id});
 }
 return json({ok:true});
}
export async function deliver(env:ServiceEnv,p:Provider,account:string,tenant:string,recipient:string,text:string){const c=await activeConfig(env,p);if(c.accountId!==account||c.tenantId!==tenant)throw Error('Delivery scope mismatch');return sendText(p,c,recipient,text);}

export async function activeConfig(env:ServiceEnv,p:Provider){const c=cfg(env,p);if(p==='zalo'&&env.CHANNEL_CREDENTIALS_KEY){const token=await getZaloAccess(env.CHATBOT_DB,env.CHANNEL_CREDENTIALS_KEY,c.tenantId,c.accountId);if(token)c.token=token;}return c;}
export async function downloadInboundMedia(env:ServiceEnv,m:InboundMessage){if(!m.media||m.channel==='website')throw Error('No provider media');const c=await activeConfig(env,m.channel);if(c.accountId!==m.accountId||c.tenantId!==m.tenantId)throw Error('Media account mismatch');return downloadMedia(m.channel,c,m.media);}
export async function refreshConfiguredZalo(env:ServiceEnv){if(!env.ZALO_CONFIG||!env.CHANNEL_CREDENTIALS_KEY)return {status:'disabled'};return refreshZalo(env.CHATBOT_DB,env.CHANNEL_CREDENTIALS_KEY,cfg(env,'zalo'));}
