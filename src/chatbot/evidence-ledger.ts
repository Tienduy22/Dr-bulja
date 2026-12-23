/** Claim-level provenance ledger for the document RAG pipeline.
 * The ledger is diagnostics, never independent scientific evidence.
 * Source offsets refer to the exact selected chunk, not a generated paraphrase.
 */
import type {Evidence} from './retrieve.ts';
import {verifyClaim,type Kind} from './evidence-first.ts';
export type LedgerClaim={facet:string;text:string;quote:string;source:string;kind:Kind};
export type LedgerEntry={id:string;facet:string;source:string;url:string;quoteStart:number;quoteEnd:number;kind:Kind;claim:string;quote:string;provenance:'anchored';review:'accepted'|'rejected';reason?:string};
const normalized=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim();
/** Locate a source span. Exact match is preferred; normalized-offset recovery is
 * omitted deliberately because offsets must never falsely imply exact provenance. */
export function sourceSpan(quote:string,body:string):{start:number;end:number}|null{
 const exact=body.indexOf(quote);
 if(exact>=0)return {start:exact,end:exact+quote.length};
 // verifyClaim allows whitespace-normalized quotes; retain a conservative
 // offset only if the entire quote can be reconstructed from contiguous words.
 const tokens=quote.trim().split(/\s+/).filter(Boolean);
 if(!tokens.length)return null;
 const pattern=tokens.map(t=>t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('\\s+');
 try{const match=new RegExp(pattern).exec(body);return match?{start:match.index,end:match.index+match[0].length}:null;}catch{return null;}
}
export function buildEvidenceLedger(claims:LedgerClaim[],evidence:Evidence[],rejectedReasons:ReadonlyMap<string,string>=new Map()):LedgerEntry[]{
 return claims.flatMap((c,index)=>{
  const source=evidence.find(x=>x.n===c.source);if(!source)return [];
  const span=sourceSpan(c.quote,source.text);if(!span)return [];
  const failure=verifyClaim(c,evidence)||rejectedReasons.get(`${c.source}:${normalized(c.text)}`);
  return [{id:`e${index+1}`,facet:c.facet,source:c.source,url:source.url,quoteStart:span.start,quoteEnd:span.end,kind:c.kind,claim:c.text,quote:c.quote,provenance:'anchored' as const,review:failure?'rejected' as const:'accepted' as const,...(failure?{reason:failure}:{})}];
 });
}
