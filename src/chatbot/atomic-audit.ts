/** Strict post-synthesis audit: citation association comes only from verified claim IDs.
 * Semantic entailment is performed independently by the orchestration verifier. */
import type {LedgerEntry} from './evidence-ledger.ts';
import type {ScientificDraft} from './grounded-synthesis.ts';
import {groundedFragmentIssues} from './grounded-final.ts';
const numbers=(s:string)=>[...s.matchAll(/-?\d+(?:\.\d+)?/g)].map(m=>m[0].replace(/^0+(?=\d)/,''));
const normalizedWords=(s:string)=>(s.toLowerCase().match(/[a-z0-9]+/g)??[]).filter(w=>w.length>2);
/** Detect genuinely extractive prose without rejecting a scientific paraphrase
 * merely because it necessarily preserves domain terms, quantities and units. */
function sourceCopy(text:string,support:string){
 const a=normalizedWords(text),b=normalizedWords(support);if(a.length<10||b.length<10)return false;
 const left=a.join(' '),right=b.join(' ');if(left===right)return true;
 // Ten consecutive source words is long enough to identify pasted prose while
 // allowing shorter technical names and fixed terminology to remain intact.
 for(let i=0;i<=a.length-10;i++)if(right.includes(a.slice(i,i+10).join(' ')))return true;
 // Catch near-verbatim copies containing a few insertions/deletions. Bound the
 // comparison because model sentences and ledger quotations are intentionally short.
 const x=a.slice(0,160),y=b.slice(0,240);let previous=new Uint16Array(y.length+1);
 for(const word of x){const current=new Uint16Array(y.length+1);for(let j=1;j<=y.length;j++)current[j]=word===y[j-1]?previous[j-1]+1:Math.max(previous[j],current[j-1]);previous=current;}
 return x.length>=14&&previous[y.length]/x.length>=.9;
}
export function atomicDraftIssues(draft:ScientificDraft,ledger:LedgerEntry[]):string[]{
 const byId=new Map(ledger.map(c=>[c.id,c]));const issues:string[]=[];
 for(let i=0;i<draft.sentences.length;i++){
  const sentence=draft.sentences[i];const claims=sentence.claimIds.map(id=>byId.get(id));
  if(claims.some(c=>!c||c.review!=='accepted')){issues.push(`sentence_${i}:unverified_claim`);continue;}
  const supported=claims.map(c=>`${c!.claim} ${c!.quote}`).join(' ');
  const numbersInSupport=new Set(numbers(supported));
  if(numbers(sentence.text).some(n=>!numbersInSupport.has(n)))issues.push(`sentence_${i}:number_not_supported`);
  if(groundedFragmentIssues(sentence.text).length)issues.push(`sentence_${i}:fragment`);
  if(/\b(?:trust us|our services?|contact us|look no further|we pride ourselves)\b/i.test(sentence.text))issues.push(`sentence_${i}:marketing`);
  if(claims.some(c=>c&&sourceCopy(sentence.text,c.quote)))issues.push(`sentence_${i}:source_copy`);
 }
 return issues;
}
