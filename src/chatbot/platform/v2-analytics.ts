import type {Db} from '../shared.ts';
/** Descriptive aggregates, never infer identity or marketing eligibility. */
export async function analytics(db:Db,tenant:string){
 const [summary,routes,campaigns,delivery]=await Promise.all([
 db.prepare(`SELECT COUNT(*) conversations,COUNT(DISTINCT c.customer_id) customers,SUM(CASE WHEN c.status IN ('waiting_agent','human_active') THEN 1 ELSE 0 END) awaiting_human,AVG(f.rating) csat,COUNT(f.rating) ratings,SUM(CASE WHEN EXISTS(SELECT 1 FROM turns t WHERE t.conversation_id=c.id AND t.intent IN ('custom_design_request','commercial_inquiry') AND t.status='complete') THEN 1 ELSE 0 END) lead_candidates FROM conversations c LEFT JOIN conversation_feedback f ON f.conversation_id=c.id WHERE c.tenant_id=?`).bind(tenant).first(),
 db.prepare("SELECT t.intent,t.route,COUNT(*) turns,AVG(t.latency_ms) latency_ms FROM turns t JOIN conversations c ON c.id=t.conversation_id WHERE c.tenant_id=? AND t.status='complete' GROUP BY t.intent,t.route").bind(tenant).all(),
 db.prepare("SELECT a.source,a.medium,a.campaign,COUNT(*) conversations FROM attribution a JOIN conversations c ON c.id=a.conversation_id WHERE c.tenant_id=? GROUP BY a.source,a.medium,a.campaign ORDER BY conversations DESC LIMIT 100").bind(tenant).all(),
 db.prepare("SELECT j.status,COUNT(*) count FROM delivery_jobs j JOIN conversations c ON c.id=j.conversation_id WHERE c.tenant_id=? GROUP BY j.status").bind(tenant).all()
 ]);return {summary,routes:routes.results??[],campaigns:campaigns.results??[],delivery:delivery.results??[]};
}
