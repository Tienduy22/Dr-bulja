import type {Db} from '../shared.ts';
/** Invalidate immediately, fence an in-flight scan; reconcile with a fresh complete snapshot. */
export async function markCmsDirty(db:Db,tenant:string){
 await db.batch([db.prepare('INSERT OR IGNORE INTO cms_sync_state(tenant_id) VALUES(?)').bind(tenant),db.prepare("UPDATE cms_sync_state SET dirty=1,epoch='',cursor='',collection_index=0,lease_token=NULL,lease_until=NULL WHERE tenant_id=?").bind(tenant),db.prepare('UPDATE bot_configs SET knowledge_revision=? WHERE tenant_id=?').bind(crypto.randomUUID(),tenant),db.prepare('DELETE FROM approved_cache WHERE tenant_id=?').bind(tenant)]);
}
