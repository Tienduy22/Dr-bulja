import {hash} from '../shared.ts';
import {boundedText} from '../request-body.ts';
import {hmac} from './v2-channels.ts';
import {json,type ServiceEnv} from './v2-service.ts';
export type CRMConfig={url:string;token:string;inboundSecret?:string};
export function crmConfig(env:ServiceEnv,tenant:string):CRMConfig|null{
 const raw=typeof env.CRM_CONFIGS==='string'?JSON.parse(env.CRM_CONFIGS):null;
 const c=raw&&Object.hasOwn(raw,tenant)?raw[tenant]:tenant===(env.CRM_TENANT??'drbulja')&&typeof env.CRM_WEBHOOK_URL==='string'?{url:env.CRM_WEBHOOK_URL,token:env.CRM_WEBHOOK_TOKEN}:null;
 if(!c)return null;const u=new URL(c.url);if(u.protocol!=='https:'||u.username||u.password||typeof c.token!=='string'||!c.token)throw Error('Invalid CRM config');return c;
}
/** Generic CRM relay contract. No raw conversations, no automated outbound customer messages. */
export async function crmWebhook(env:ServiceEnv,tenant:string,request:Request){
 if(request.method!=='POST')return json({error:'Method'},405);const c=crmConfig(env,tenant);if(!c?.inboundSecret||c.inboundSecret.length<32)return json({error:'Not found'},404);
 const stamp=request.headers.get('x-crm-timestamp')??'',signature=request.headers.get('x-crm-signature')??'';
 if(!/^\d{13}$/.test(stamp)||Math.abs(Date.now()-Number(stamp))>300000)return json({error:'Invalid timestamp'},403);
 const raw=await boundedText(request,10000);if(await hash(signature)!==await hash(await hmac(c.inboundSecret,`${stamp}.${raw}`)))return json({error:'Invalid signature'},403);
 const p=JSON.parse(raw);if(typeof p.eventId!=='string'||!/^[\w:.-]{1,150}$/.test(p.eventId)||typeof p.conversationId!=='string'||typeof p.externalRef!=='string'||!/^[\w:.-]{1,150}$/.test(p.externalRef)||!['new','qualified','contacted','won','lost','closed'].includes(p.stage))return json({error:'Invalid event'},400);
 const db=env.CHATBOT_DB,id=await hash(JSON.stringify([tenant,p.eventId]));
 const r=await db.prepare('INSERT OR IGNORE INTO crm_inbound_events(id,tenant_id,conversation_id,external_ref,stage) SELECT ?,c.tenant_id,c.id,?,? FROM conversations c JOIN crm_export_permissions s ON s.conversation_id=c.id WHERE c.id=? AND c.tenant_id=?').bind(id,p.externalRef,p.stage,p.conversationId,tenant).run();
 if(!r.meta?.changes&&!await db.prepare('SELECT 1 FROM crm_inbound_events e JOIN crm_export_permissions s ON s.conversation_id=e.conversation_id WHERE e.id=? AND e.tenant_id=? AND e.conversation_id=? AND e.external_ref=? AND e.stage=?').bind(id,tenant,p.conversationId,p.externalRef,p.stage).first())return json({error:'Unknown conversation, no permission or event conflict'},409);
 return json({ok:true});
}
export async function crmEvents(env:ServiceEnv,tenant:string){return (await env.CHATBOT_DB.prepare('SELECT e.conversation_id,e.external_ref,e.stage,e.created_at FROM crm_inbound_events e JOIN crm_export_permissions p ON p.conversation_id=e.conversation_id WHERE e.tenant_id=? ORDER BY e.created_at DESC LIMIT 100').bind(tenant).all()).results??[];}
