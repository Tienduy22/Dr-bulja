import type {LedgerEntry} from './evidence-ledger.ts';
import type {Evidence} from './retrieve.ts';
import {sanitizeAnswer} from './validate.ts';
export type ScientificSentence={text:string;claimIds:string[]};
export type ScientificBlock={kind:'paragraph'|'list';items:ScientificSentence[]};
export type ScientificDraft={blocks:ScientificBlock[];sentences:ScientificSentence[]};
export function parseScientificDraft(raw:unknown,allowed:Set<string>):ScientificDraft|null{
 const obj=typeof raw==='string'?(()=>{try{return JSON.parse(raw);}catch{return null;}})():raw;
 if(!obj||typeof obj!=='object')return null;
 const rawBlocks=Array.isArray((obj as any).blocks)?(obj as any).blocks:Array.isArray((obj as any).sentences)?[{kind:'paragraph',items:(obj as any).sentences}]:null;
 if(!rawBlocks||!rawBlocks.length||rawBlocks.length>5)return null;
 const blocks:ScientificBlock[]=[];const sentences:ScientificSentence[]=[];
 for(const block of rawBlocks){
  if(!block||!['paragraph','list'].includes(block.kind)||!Array.isArray(block.items)||!block.items.length||block.items.length>6)return null;
  const items:ScientificSentence[]=[];
  for(const value of block.items){
  if(!value||typeof value.text!=='string'||typeof value.claimIds!=='object'||!Array.isArray(value.claimIds)||!value.claimIds.length)return null;
  const text=value.text.trim();if(text.length<25||text.length>520||/\[\d+\]|https?:\/\//.test(text))return null;
  if(value.claimIds.some((id:unknown)=>typeof id!=='string'||!allowed.has(id)))return null;
   const sentence={text,claimIds:[...new Set<string>(value.claimIds)]};items.push(sentence);sentences.push(sentence);
  }
  blocks.push({kind:block.kind,items});
 }
 if(sentences.length>8)return null;return {blocks,sentences};
}
export function renderScientificDraft(draft:ScientificDraft,ledger:LedgerEntry[],evidence:Evidence[]){
 const byId=new Map(ledger.map(c=>[c.id,c]));
 const firstByUrl=new Map<string,string>();for(const e of evidence){if(!firstByUrl.has(e.url))firstByUrl.set(e.url,e.n);}
 const renderSentence=(s:ScientificSentence)=>{
  const claims=s.claimIds.map(id=>byId.get(id)).filter((x):x is LedgerEntry=>!!x&&x.review==='accepted');
  if(claims.length!==s.claimIds.length)return null;
  const citations=[...new Set(claims.map(c=>firstByUrl.get(c.url)).filter((x):x is string=>!!x))];
  if(!citations.length)return null;
  return `${s.text.replace(/[.\s]+$/,'')}. ${citations.map(n=>`[${n}]`).join(' ')}`;
 };
 const rendered:string[]=[];
 for(const block of draft.blocks){const lines=block.items.map(renderSentence);if(lines.some(x=>x===null))return null;rendered.push(block.kind==='list'?lines.map(x=>`- ${x}`).join('\n'):lines.join(' '));}
 return sanitizeAnswer(rendered.join('\n\n'),evidence);
}
