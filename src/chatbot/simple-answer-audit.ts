/** Independent deterministic guards for natural language answer drafts.
 * Semantic entailment needs an independent model verdict as well. */
import type {ContextSource} from './complete-context.ts';
import {createSourceLedger,auditPublicCitations} from './source-ledger.ts';
import {scientificAtomicIssues} from './scientific-atomic.ts';
import type {SimplePlan} from './simple-answer-plan.ts';
import {groundedFragmentIssues} from './grounded-final.ts';
import {assessQuestionCoverage} from './question-coverage.ts';
import {answerSufficiencyIssues} from './answer-sufficiency.ts';

export type SimpleItem={text:string;sourceIds:string[];obligationIds:string[]};
export type SimpleBlock={type:'paragraph'|'list';items:SimpleItem[]};
export type SimpleDraft={blocks:SimpleBlock[];disposition:'complete'|'partial'|'unsupported'};
const nums=(s:string)=>[...s.matchAll(/(?<![\w])-?\d+(?:\.\d+)?(?:\s*[%°])?/g)].map(m=>m[0].replace(/\s+/g,'').toLowerCase());
const tokens=(s:string)=>(s.toLowerCase().match(/[a-z\d]+/g)||[]).filter(s=>s.length>2);
const untrusted=/\b(?:as can be seen|in the next section|this page follows|original personal portrait|profile\s*&\s*bio|professional profile accomplished|trust us|please contact|read more|copyright|bibliography|references:|main features|figure\s*\d+)\b/i;
function repeated(text:string,source:string){
 const a=tokens(text),b=tokens(source);if(a.length<11||b.length<11)return false;
 const all=b.join(' ');const threshold=Math.min(21,Math.max(11,Math.ceil(a.length*0.84)));
 for(let i=0;i<=a.length-threshold;i++)if(all.includes(a.slice(i,i+threshold).join(' ')))return true;
 return false;
}
export function parseSimpleDraft(raw:unknown,sources:ContextSource[],plan:SimplePlan):SimpleDraft|null{
 let obj:any=raw;
 if(typeof raw==='string'){
  try{obj=JSON.parse(raw);}catch{const m=raw.match(/\{[\s\S]*\}/);if(!m)return null;try{obj=JSON.parse(m[0]);}catch{return null;}}
 }
 if(!obj||typeof obj!=='object'||!['complete','partial','unsupported'].includes(obj.disposition)||!Array.isArray(obj.blocks)||obj.blocks.length>6)return null;
 const allowed=new Set(sources.map(s=>s.id)),obligationIds=new Set(plan.obligations.map(o=>o.id));
 let count=0;const blocks:SimpleBlock[]=[];
 for(const block of obj.blocks){
  if(!block||!['paragraph','list'].includes(block.type)||!Array.isArray(block.items)||!block.items.length||block.items.length>7)return null;
  const items:SimpleItem[]=[];
  for(const item of block.items){
   if(typeof item?.text!=='string'||!Array.isArray(item.sourceIds)||!Array.isArray(item.obligationIds))return null;
   const t=item.text.trim();if(t.length<8||t.length>650||/https?:\/\/|<\/?\w|\[(?:[sS]\d+|C?\d+)\]/.test(t))return null;
   if(item.sourceIds.length<1||item.sourceIds.some((s:unknown)=>typeof s!=='string'||!allowed.has(s)))return null;
   if(item.obligationIds.length<1||item.obligationIds.some((s:unknown)=>typeof s!=='string'||!obligationIds.has(s)))return null;
   items.push({text:t,sourceIds:[...new Set<string>(item.sourceIds)],obligationIds:[...new Set<string>(item.obligationIds)]});count++;
  }
  blocks.push({type:block.type,items});
 }
 if(count>12||(!count&&obj.disposition!=='unsupported'))return null;
 return {blocks,disposition:obj.disposition};
}
export function simpleDraftIssues(draft:SimpleDraft,sources:ContextSource[],plan:SimplePlan):string[]{
 const issues:string[]=[];const byId=new Map(sources.map(s=>[s.id,s]));const items=draft.blocks.flatMap(b=>b.items);
 for(let i=0;i<items.length;i++){
  const it=items[i],texts=it.sourceIds.map(id=>byId.get(id)?.text??'');
  if(it.sourceIds.some(id=>!byId.has(id)))issues.push(`item_${i}:unknown_source`);
  if(untrusted.test(it.text)||groundedFragmentIssues(it.text).length)issues.push(`item_${i}:source_artifact`);
  if(texts.some(t=>repeated(it.text,t)))issues.push(`item_${i}:verbatim_copy`);
  for(const issue of scientificAtomicIssues(it.text,texts))issues.push(`item_${i}:${issue}`);
  const allowed=new Set(nums(texts.join(' ')));
  if(nums(it.text).some(n=>!allowed.has(n)))issues.push(`item_${i}:unsupported_number`);
 }
 const unique=new Set(items.map(it=>tokens(it.text).join(' ')));
 if(unique.size!==items.length)issues.push('duplicate_items');
 const answer=items.map(x=>x.text).join(' ');
 if(draft.disposition==='complete'){
  if(!items.some(it=>it.obligationIds.includes('main')))issues.push('main_obligation_missing');
  if(plan.obligations.length>1&&!items.some(it=>it.obligationIds.includes('secondary')))issues.push('secondary_obligation_missing');
  if(assessQuestionCoverage(plan.obligations[0].need,items.map(x=>x.text)).missing.length)issues.push('question_coverage_missing');
  if(answerSufficiencyIssues(plan.obligations[0].need,answer,sources).length)issues.push('answer_sufficiency_missing');
 }
 if(!items.length&&draft.disposition!=='unsupported')issues.push('empty_answer');
 return issues;
}
export function renderSimpleDraft(draft:SimpleDraft,sources:ContextSource[]){
 const items=draft.blocks.flatMap(b=>b.items);
 const ledger=createSourceLedger(sources,items);
 if(!ledger.valid)return {answer:'',sources:[],issues:ledger.issues};
 let i=0;
 const render=(item:SimpleItem)=>`${item.text} ${ledger.claimMarkers[i++].join(' ')}`;
 const answer=draft.blocks.map(b=>b.type==='list'?b.items.map(i=>`- ${render(i)}`).join('\n'):b.items.map(render).join(' ')).join('\n\n');
 const issues=auditPublicCitations(answer,ledger.citations);
 return {answer:issues.length?'':answer,sources:issues.length?[]:ledger.citations,issues};
}

/** A weak lexical obligation check must never discard otherwise cited evidence.
 * Hard errors are source binding, measurements, navigation, hallucination or copy.
 * The semantic audit owns question coverage, including paraphrases/synonyms. */
export function criticalSimpleDraftIssues(issues:readonly string[]):string[]{
 return issues.filter(issue=>!['secondary_obligation_missing','question_coverage_missing','answer_sufficiency_missing','main_obligation_missing'].includes(issue));
}

/** Trial-only recovery: drop malformed items, never invent or repair source IDs.
 * Each surviving item must still pass the original deterministic and semantic audit. */
export function parseTrialDraft(raw:unknown,sources:ContextSource[],plan:SimplePlan):SimpleDraft|null{
 const full=parseSimpleDraft(raw,sources,plan);if(full)return full;
 const obj=raw as any;if(!obj||!['complete','partial'].includes(obj.disposition)||!Array.isArray(obj.blocks)||obj.blocks.length>6)return null;
 const blocks:SimpleBlock[]=[];let inspected=0;
 for(const b of obj.blocks){if(!b||!['paragraph','list'].includes(b.type)||!Array.isArray(b.items)||b.items.length>7)return null;
  const items:SimpleItem[]=[];for(const item of b.items){if(++inspected>12)return null;const parsed=parseSimpleDraft({disposition:'partial',blocks:[{type:b.type,items:[item]}]},sources,plan);if(parsed)items.push(...parsed.blocks[0].items);}
  if(items.length)blocks.push({type:b.type,items});
 }
 return blocks.length?{disposition:'partial',blocks}:null;
}
