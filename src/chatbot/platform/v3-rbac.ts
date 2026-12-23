import {hash,type Db} from '../shared.ts';
export type Role='tenant_admin'|'agent'|'analyst';
const ops:Record<Role,Set<string>>={tenant_admin:new Set(['ingest','retire','relation','cache','cacheStarter','cachePreview','cacheApprove','cacheList','cacheRetire','cacheAnalytics','cacheSuggestions','configure','modelRoute','analytics','agentReply','closeValidity','mirrorCms','attachmentGet','attachmentList','crmEvents','overview','inboxList','detail','control','syncStatus','indexStatus','syncNow','indexNow','reindex','faqPublish','faqRetire','queueTemplate','queueMedia','nluReview','nluCalibration','auditList']),agent:new Set(['agentReply','attachmentGet','attachmentList','inboxList','detail','control','queueTemplate','queueMedia']),analyst:new Set(['analytics','cacheAnalytics','cacheSuggestions'])};
export function rolePermits(role:Role,op:string){return Boolean(ops[role]?.has(op));}
export async function authorizeTenant(db:Db,header:string|null,tenant:string,operation:string){
 const token=header?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];if(!token)return false;
 const row=await db.prepare('SELECT role FROM platform_admin_keys WHERE tenant_id=? AND token_hash=? AND revoked_at IS NULL').bind(tenant,await hash(token)).first();return Boolean(row&&ops[row.role as Role]?.has(operation));
}
export async function issueKey(db:Db,tenant:string,role:Role){if(!Object.hasOwn(ops,role))throw Error('Invalid role');const token=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join(''),id=crypto.randomUUID();await db.prepare('INSERT INTO platform_admin_keys(id,tenant_id,token_hash,role) VALUES(?,?,?,?)').bind(id,tenant,await hash(token),role).run();return {id,token,role};}
export async function revokeKey(db:Db,tenant:string,id:string){await db.prepare('UPDATE platform_admin_keys SET revoked_at=CURRENT_TIMESTAMP WHERE tenant_id=? AND id=?').bind(tenant,id).run();return {ok:true};}
