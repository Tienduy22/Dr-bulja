/** Conservative answer repair. A citation is necessary but is NOT scientific verification.
 * Repairs never invent facts, source IDs or URLs. If segmentation or relevance is uncertain,
 * decline to salvage and allow the existing retry/fallback path to decide. */
import {answerQualityIssues} from './quality-guard.ts';
import {extractiveEvidenceRecovery} from './extractive-recovery.ts';

type EvidenceLike={n:string;text:string;title:string;url:string};
export type RepairResult={answer:string;reason:'preserved_cited_sentences'|'verbatim_measured_comparison'|'verbatim_intervention';removed:number};
const marker=/\[(\d+)\]/g;
const prohibited=/\b(?:NO_EVIDENCE|PRIMARY DOCUMENT|SUPPORTING DOCUMENT)\b/i;
const sales=/\b(?:unmatched|unrivaled|superior performance|superior design|perfect balance|exceptional broadband capabilities|seamless integration|tailored excellence|enhanced signal strength|without sacrificing performance|cost-effective|novel)\b/i;

/** Split only at a true end-of-sentence boundary. Decimal points and Fig. 1 do
 * not qualify; a marker after a period remains attached to its original sentence.
 * If a sentence cannot be separated confidently, it stays whole. */
export function splitTechnicalSentences(value:string):string[]{
 const s=value.replace(/\s+/g,' ').trim();if(!s)return [];
 const parts:string[]=[];let start=0;
 for(let i=0;i<s.length;i++){
  if(!/[.!?]/.test(s[i]))continue;
  if(s[i]==='.'&&/\d/.test(s[i-1]||'')&&/\d/.test(s[i+1]||''))continue;
  const before=s.slice(start,i+1);
  if(/\b(?:Fig|Figs|Dr|Prof|Mr|Mrs|Ms|e\.g|i\.e|vs|et al)\.$/i.test(before))continue;
  let end=i+1;
  // Include trailing markers and adjacent closing quotation marks.
  while(true){
   const m=s.slice(end).match(/^(?:\s*\[\d+(?:\s*,\s*\d+)*\]|[”"'])/);
   if(!m)break;end+=m[0].length;
  }
  const tail=s.slice(end);
  if(!/^\s+(?:[A-Z“]|\d+(?:\.\d+)?\s*(?:mm|GHz|MHz|dB)\b|\d+\s*,\s*(?:which|that)\b)/.test(tail) && !/^\s*$/.test(tail))continue;
  const segment=s.slice(start,end).trim();if(segment)parts.push(segment);
  while(end<s.length&&/\s/.test(s[end]))end++;
  start=end;i=end-1;
 }
 const last=s.slice(start).trim();if(last)parts.push(last);
 return parts;
}
function citations(value:string){return [...new Set([...value.matchAll(marker)].map(m=>m[1]))];}
/** Reject fragments created by an unsafe split, or present in the model response.
 * Do not try to reconstruct a missing decimal prefix or a missing subject. */
export function malformedTechnicalFragment(value:string):boolean{
 const s=value.replace(/\[\d+(?:\s*,\s*\d+)*\]/g,'').trim();
 if(!s||s.length<22)return true;
 if(/^(?:\d+(?:\.\d+)?\s*(?:mm|GHz|MHz|dB|°|%)\b|\d+\s*,\s*(?:which|that)\b|\d+\s*[.!?]|(?:Fig|Figure)\s*\.?\s*\d*\b)/i.test(s))return true;
 if(/\b(?:Fig|Figs|Figure|e\.g|i\.e|Dr|Prof)\.$/i.test(s))return true;
 if(/\b(?:and|or|but|with|by|from|to|of|in|the|a|an)\s*[.!?]?$/i.test(s))return true;
 // A dangling figure label and naked numeric tail are not standalone statements.
 if(/^[\d\s.,:;%°-]+$/.test(s))return true;
 return false;
}
const excludeWords=new Set('what how can does do is are a an the of in on for to with by from and or be it its their this that about when which at using used design designing considerations key approaches apply basic radio rf microwave circuit antenna filter filters'.split(' '));
function words(v:string){return new Set((v.toLowerCase().match(/[a-z][a-z\d-]{2,}/g)||[]).filter(x=>!excludeWords.has(x)));}
function topicRelevant(question:string,answer:string):boolean{
 const q=words(question);const a=words(answer);
 if(!q.size)return true;
 return [...q].some(w=>a.has(w)) || [...q].some(w=>w.endsWith('s')&&a.has(w.slice(0,-1)));
}
function measuredComparison(question:string,answer:string,evidence:ReadonlyArray<EvidenceLike>):RepairResult|null{
 if(!/\b(?:compar(?:e|ison)|tradeoffs?|series\s+(?:vs\.?|and|versus)\s+parallel|parallel\s+(?:vs\.?|and|versus)\s+series)\b/i.test(question))return null;
 if(!/\b(?:phase|shifter|reflection|rtps)\b/i.test(question))return null;
 for(const e of evidence){
  if(!/^\d+$/.test(e.n)||!e.url||!e.text)continue;
  const normalized=e.text.replace(/\s+/g,' ');
  const found=normalized.match(/(?:The measurements indicate|Measured results (?:show|indicate)|Measurements (?:show|indicate))[^.!?]{65,620}[.!?]/i);
  if(!found)continue;
  const sentence=found[0];
  if(!/\bparallel\b/i.test(sentence)||!/\bseries\b/i.test(sentence))continue;
  if([...sentence.matchAll(/\b\d+(?:\.\d+)?\s*(?:°|deg(?:rees?)?\/?dB|o\b)/gi)].length<2)continue;
  if(prohibited.test(sentence)||sales.test(sentence)||malformedTechnicalFragment(sentence))continue;
  const phaseValues=[...sentence.matchAll(/(?:phase shift up to|variation of phase up to)\s*(\d+(?:\.\d+)?)\s*(?:°|o\b|degrees?)/gi)].map(x=>x[1]);
  if(phaseValues.length>=2&&phaseValues.every(n=>new RegExp(`\\b${n}\\s*(?:°|o\\b|degrees?)`,'i').test(answer)))return null;
  const extracted=`The cited study reports: “${sentence}” [${e.n}]`;
  if(answerQualityIssues(extracted,[e]).length)continue;
  return {answer:extracted,reason:'verbatim_measured_comparison',removed:0};
 }
 return null;
}
function interventionRecovery(question:string,answer:string,evidence:ReadonlyArray<EvidenceLike>):RepairResult|null{
 // Only supplement a question about reducing/mitigating something when the
 // original lacks the intervention documented by an experimental finding.
 if(!/\b(?:how|method|technique|approach)\b/i.test(question)||!/\b(?:reduc|mitigat|prevent|suppress|improv)/i.test(question))return null;
 const recovery=extractiveEvidenceRecovery(question,evidence);
 if(!recovery)return null;
 const quote=recovery.answer;
 const original=words(answer);const quoted=words(quote);
 const distinctive=[...quoted].filter(w=>!excludeWords.has(w)&&w.length>5&&!/^(?:source|states|reported|resulted|reduction|improved|approximately)$/.test(w));
 // Only choose the quote if the original omitted virtually all of its core terms.
 if(distinctive.filter(w=>original.has(w)).length>1)return null;
 if(!topicRelevant(question,quote)||answerQualityIssues(quote,evidence).length)return null;
 return {answer:quote,reason:'verbatim_intervention',removed:0};
}
/** Called only with a sanitizeAnswer result. Never adds a citation that wasn't in evidence. */
export function repairTechnicalAnswer(question:string,answer:string,evidence:ReadonlyArray<EvidenceLike>):RepairResult|null{
 const measured=measuredComparison(question,answer,evidence);if(measured)return measured;
 const intervention=interventionRecovery(question,answer,evidence);if(intervention)return intervention;
 if(prohibited.test(answer))return null;
 const parts=splitTechnicalSentences(answer);
 // When malformed input is present, do not launder its remaining scraps into PASS.
 if(parts.some(malformedTechnicalFragment))return null;
 const allowed=new Set(evidence.map(e=>e.n));const keep:string[]=[];let removed=0;
 for(const sentence of parts){
  const ids=citations(sentence);const cited=evidence.filter(e=>ids.includes(e.n));
  if(!ids.length||cited.length!==ids.length||ids.some(n=>!allowed.has(n))||sales.test(sentence)||answerQualityIssues(sentence,cited).length){removed++;continue;}
  keep.push(sentence);
 }
 if(!removed||!keep.length)return null;
 const repaired=keep.join(' ');const content=repaired.replace(/\[\d+\]/g,'').trim();
 if(content.length<55||!topicRelevant(question,content)||splitTechnicalSentences(repaired).some(malformedTechnicalFragment)||answerQualityIssues(repaired,evidence).length)return null;
 return {answer:repaired,reason:'preserved_cited_sentences',removed};
}
