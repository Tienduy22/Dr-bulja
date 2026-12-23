import {hash,type Env} from './shared.ts';

/**
 * D1 exact admission counter. Never increment a global bucket if a visitor
 * bucket is exhausted.  The conditional UPDATE is ONE SQLite statement, so
 * concurrent requests cannot separately pass the global/day checks.
 * Edge rate-limit binding remains only an approximate early filter.
 */
export async function checkRate(env:Env,ip:string,limits:any,namespace='public'){
 const saltCandidate=crypto.randomUUID()+crypto.randomUUID();
 await env.DB.prepare('INSERT OR IGNORE INTO chatbot_secret(id,salt) VALUES(1,?)').bind(saltCandidate).run();
 const secret=await env.DB.prepare('SELECT salt FROM chatbot_secret WHERE id=1').first();
 if(!secret?.salt)throw Error('Chatbot rate-limit salt unavailable');
 const now=Date.now(),day=new Date(now).toISOString().slice(0,10),ten=Math.floor(now/600000);
 const visitor=(await hash(`${secret.salt}:${day}:${ip||'unknown'}`)).slice(0,32);
 const prefix=namespace==='public'?'':`${namespace.replace(/[^a-z0-9_-]/gi,'_')}:`;
 const buckets=[
  {name:`${prefix}v10:${ten}:${visitor}`,limit:limits.per_visitor_per_10min,until:new Date((ten+1)*600000).toISOString()},
  {name:`${prefix}vd:${day}:${visitor}`,limit:limits.per_visitor_per_day,until:day+'T23:59:59.999Z'},
  {name:`${prefix}global:${day}`,limit:limits.global_per_day,until:day+'T23:59:59.999Z'},
 ];
 const maxes=buckets.map(b=>Number(b.limit));
 if(maxes.some(n=>!Number.isInteger(n)||n<1))throw Error('Invalid chatbot quota configuration');
 // Initialize empty buckets without charging usage. Existing rows are unchanged.
 await env.DB.batch(buckets.map(b=>env.DB.prepare(
  'INSERT OR IGNORE INTO chatbot_rate(bucket,count,expires_at) VALUES(?,0,?)'
 ).bind(b.name,b.until)));
 const names=buckets.map(b=>b.name);
 const updated=await env.DB.prepare(`UPDATE chatbot_rate SET count=count+1
  WHERE bucket IN (?,?,?) AND (
   SELECT COUNT(*) FROM chatbot_rate
   WHERE (bucket=? AND count<?) OR (bucket=? AND count<?) OR (bucket=? AND count<?)
  )=3 RETURNING bucket`).bind(...names,names[0],maxes[0],names[1],maxes[1],names[2],maxes[2]).all();
 return (updated?.results??[]).length===3;
}
