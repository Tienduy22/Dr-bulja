import {graphPathHints} from './graph-claims.ts';
import {VOCABULARY} from './graph-ontology.ts';
import type {GraphRetrieval} from './graph-types.ts';
import type {ContextSource} from './complete-context.ts';
import type {SimpleDraft,SimpleItem} from './simple-answer-audit.ts';
const norm=(s:string)=>s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
/** Only the explicitly requested anchor and topic; no additional causal or
 * commercial claims. Both endpoints must have exact quote-bearing context. */
export function explicitRelationDraft(question:string,r:GraphRetrieval,sources:ContextSource[]):SimpleDraft|null{
 const m=question.match(/^Which other publications or products are related to (.+?) through the use or study of (.+?)\??$/i);if(!m)return null;
 const node=VOCABULARY.find(x=>norm(x.label)===norm(m[2])||x.aliases.some(a=>norm(a)===norm(m[2])));if(!node)return null;
 const target=`entity:${node.key}`,byId=new Map(sources.map(s=>[s.id,s])),items:SimpleItem[]=[],seen=new Set<string>();
 const phrase=(p:string)=>p==='STUDIES'?'studies':p==='USES_TECHNOLOGY'||p==='USES_MATERIAL'?'uses':null;
 for(const path of graphPathHints(r,sources)){
  const rel=path.relations.filter(x=>x.object===target&&phrase(x.predicate));if(rel.length!==2||rel[0].subject===rel[1].subject)continue;
  const anchor=rel.find(x=>x.sourceIds.some(id=>norm(byId.get(id)?.title??'')===norm(m[1])));if(!anchor)continue;
  const other=rel.find(x=>x!==anchor)!;const a=anchor.sourceIds.map(id=>byId.get(id)).find(s=>s&&norm(s.title)===norm(m[1])),b=other.sourceIds.map(id=>byId.get(id)).find(s=>s&&norm(s.title)!==norm(m[1]));
  if(!a||!b||a.url===b.url||seen.has(norm(b.title)))continue;seen.add(norm(b.title));
  // Metadata titles come from the published, hash-checked graph source; don't
  // interpret a number inside a title as a measured claim.
  const title=b.title.replace(/[\[\]<>\r\n]/g,' ').trim();
  items.push({text:`${title} — this record ${phrase(other.predicate)} ${node.label}; the anchor record ${phrase(anchor.predicate)} the same topic.`,sourceIds:[a.id,b.id],obligationIds:['main']});if(items.length===5)break;
 }
 return items.length?{disposition:'partial',blocks:[{type:'list',items}]}:null;
}
