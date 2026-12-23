/**
 * Interleave published entries from all collections before applying the
 * per-tick embedding budget. Repeated cron ticks skip unchanged active
 * entries, so smaller collections cannot starve behind large post archives.
 * Keep deterministic source order within each collection.
 */
export function interleaveCollections<T extends {collection:string}>(entries:readonly T[]):T[]{
 const order=['posts','pages','products','services'];
 const buckets=new Map<string,T[]>();
 for(const entry of entries){
  if(!buckets.has(entry.collection))buckets.set(entry.collection,[]);
  buckets.get(entry.collection)!.push(entry);
 }
 const names=[...order.filter(name=>buckets.has(name)),...Array.from(buckets.keys()).filter(name=>!order.includes(name)).sort()];
 const output:T[]=[];
 for(let i=0;output.length<entries.length;i++){
  for(const name of names){const entry=buckets.get(name)?.[i];if(entry!==undefined)output.push(entry)}
 }
 return output;
}
