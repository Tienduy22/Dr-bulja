import type {Env} from './shared.ts';
import type {Evidence} from './retrieve.ts';

/** Expand only verified, already selected documents; never use document URLs as SQL selectors.
 * A chunk search discovers documents, but does not define the complete evidence context.
 * Expansion is bounded and preserves original publication/locale constraints.
 */
export async function documentGroundedEvidence(env:Env, question:string, selected:Evidence[], maxDocs=3, maxChunks=8,facets:string[]=[]):Promise<Evidence[]> {
 const seed=selected.filter(e=>e.kind==='chunk'&&e.url&&e.title);
 if(!seed.length)return selected;
 const tokens=new Set((question.toLowerCase().match(/[a-z][a-z0-9]{2,}/g)||[]).filter(x=>!new Set(['what','does','how','can','are','the','and','with','for','from','into','this','that','about','using','near','around','between']).has(x)));
 const unique=[...new Map(seed.map(e=>[e.url,{url:e.url,score:e.score,title:e.title}])).values()].sort((a,b)=>b.score-a.score).slice(0,maxDocs);
 const expansions:{e:Evidence;rank:number;doc:number;facetScores:number[]}[]=[];
 for(let d=0;d<unique.length;d++){
  const doc=unique[d];
  // URL is an *exact* indexed lookup, not a guessed entry path. Verify CMS status.
  let rows:any[]=[];
  try {rows=(await env.DB.prepare("SELECT id,collection,entry_id,title,url,text FROM chatbot_chunks WHERE status='active' AND url=? ORDER BY id LIMIT 24").bind(doc.url).all()).results||[];}catch{continue;}
  // If more than one CMS entry shares a URL, do not conflate them.
  const ids=new Set(rows.filter(r=>seed.some(e=>e.url===doc.url&&e.text===String(r.text||''))).map(r=>`${r.collection}:${r.entry_id}`));
  if(ids.size!==1)continue;
  const identity=[...ids][0];
  for(const row of rows){
   if(`${row.collection}:${row.entry_id}`!==identity)continue;
   if(!['posts','pages','products','services'].includes(String(row.collection))||String(row.url)!==doc.url)continue;
   let published=false;
   try {published=Boolean(await env.DB.prepare(`SELECT id FROM ec_${row.collection} WHERE id=? AND status='published' AND locale='en' AND deleted_at IS NULL`).bind(row.entry_id).first());}catch{}
   if(!published)continue;
   const body=String(row.text||'');if(body.length<24)continue;
   const found=new Set(body.toLowerCase().match(/[a-z][a-z0-9]{2,}/g)||[]);
   const lexical=[...tokens].filter(t=>found.has(t)).length/Math.max(1,tokens.size);
   // Prefer highly relevant sections, but always preserve top selected chunk(s).
   const isSeed=seed.some(s=>s.url===doc.url&&s.text===body);
   const facetScores=facets.map(f=>{
    const fw=new Set((f.toLowerCase().match(/[a-z][a-z0-9]{2,}/g)||[]).filter(t=>!['what','how','the','and','for','with','from','using','explain','describe'].includes(t)));
    return [...fw].filter(t=>found.has(t)).length/Math.max(1,fw.size);
   });
   expansions.push({e:{n:'',title:String(row.title),url:doc.url,text:body,score:doc.score,kind:'chunk'},rank:lexical+(isSeed?1:0)+doc.score*.1,doc:d,facetScores});
  }
 }
 if(!expansions.length)return selected;
 const seen=new Set<string>();const ranked=expansions.sort((a,b)=>b.rank-a.rank);
 const out:Evidence[]=[];
 // Include at least one passage for every already-selected document.
 for(let d=0;d<unique.length;d++){
  const item=ranked.find(x=>x.doc===d&&!seen.has(x.e.text));
  if(item){seen.add(item.e.text);out.push(item.e);}
 }
 // Include the strongest passage per requirement before filling the remaining
 // budget. This prevents one long document's repeated intro from dominating.
 for(let f=0;f<facets.length;f++){
  if(out.length>=maxChunks)break;
  const item=expansions.filter(x=>!seen.has(x.e.text)&&x.facetScores[f]>=.12).sort((a,b)=>b.facetScores[f]-a.facetScores[f]||b.rank-a.rank)[0];
  if(item){seen.add(item.e.text);out.push(item.e);}
 }
 for(const item of ranked){if(out.length>=maxChunks)break;if(seen.has(item.e.text))continue;seen.add(item.e.text);out.push(item.e);}
 if(!out.length)return selected;
 // Catalog citations may be used only for non-detailed inquiries; keep their original evidence.
 return [...out.map((e,i)=>({...e,n:String(i+1)})),...selected.filter(e=>e.kind==='catalog')];
}
