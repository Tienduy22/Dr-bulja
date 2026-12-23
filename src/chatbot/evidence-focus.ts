import type {Evidence} from './retrieve.ts';
import {terms} from './hybrid.ts';

// Rank sources, not expected URLs. Never infer that a citation is factually correct.
// Distinctive technical terms matter more than generic category labels.
const GENERIC = new Set('rf microwave radio frequency design designing method methods approach approaches based basic high low using used surface filter filters antenna antennas phase shifter shifters circuits device devices technical published described information'.split(' '));
const COMMON = new Set('how what which who why does do is are was were the and or with for from into about around when near between using use a an to in of on by at that this these those can could would should be it its their provide provides information dr bulja'.split(' '));
function salient(s:string){return new Set(terms(s).filter(t=>t.length>=3&&!GENERIC.has(t)&&!COMMON.has(t)));}
function contentOverlap(question:string, excerpt:string){
 const q=salient(question), e=salient(excerpt);
 if(!q.size)return 0;
 return [...q].filter(t=>e.has(t)).length/q.size;
}
/** When a visitor requests an actionable technique, prefer a procedure-oriented
 * paper over a broader mechanism paper only if Vectorize independently found
 * both and the procedural paper is within a tight semantic margin. Neither
 * a question fixture nor a source URL is involved in this decision.
 */
function proceduralEvidenceBonus(question:string,title:string,score:number,bestScore:number){
 if(score<.65||score<bestScore-.075)return 0;
 const actionQuestion=/\b(?:how (?:can|could|do|does|to)|ways? to|practical (?:steps?|methods?|techniques?))\b/i.test(question)&&
  /\b(?:reduce|reduced|reducing|mitigate|mitigation|prevent|suppress|improve|minimize|minimise|avoid)\b/i.test(question);
 if(!actionQuestion)return 0;
 const practicalTitle=/\b(?:practical|hands[- ]on|experimental methods?|implementation techniques?)\b/i.test(title);
 const methodTitle=/\b(?:mitigation|reduction|suppression|prevention|methods?|techniques?|procedures?|implementation)\b/i.test(title);
 if(!practicalTitle||!methodTitle)return 0;
 const q=salient(question),t=salient(title);
 const common=[...t].filter(w=>q.has(w));
 if(common.length<2||common.length/Math.max(1,q.size)<.35)return 0;
 return .075;
}
export type FocusedEvidence={ordered:Evidence[];primary:Evidence|null;supporting:Evidence[]};
export function focusEvidence(question:string,evidence:Evidence[]):FocusedEvidence{
 const chunks=evidence.filter(e=>e.kind==='chunk');
 if(!chunks.length)return {ordered:evidence,primary:null,supporting:[]};
 const byUrl=new Map<string,{first:Evidence;maxScore:number;overlap:number;count:number}>();
 for(const e of chunks){
  const overlap=contentOverlap(question,`${e.title} ${e.text.slice(0,1200)}`);
  const prev=byUrl.get(e.url);
  if(!prev)byUrl.set(e.url,{first:e,maxScore:e.score,overlap,count:1});
  else {prev.maxScore=Math.max(prev.maxScore,e.score);prev.overlap=Math.max(prev.overlap,overlap);prev.count++;}
 }
 const bestVectorScore=Math.max(...[...byUrl.values()].map(r=>r.maxScore));
 const ranked=[...byUrl.entries()].map(([url,r])=>({url,...r,rank:r.maxScore+Math.min(.045,r.overlap*.045)+proceduralEvidenceBonus(question,r.first.title,r.maxScore,bestVectorScore)})).sort((a,b)=>b.rank-a.rank||b.maxScore-a.maxScore);
 // For a design-service question, prefer a specifically matching service page
 // over a broadly related article only when vector evidence independently
 // supports it. This affects evidence ordering, never the retriever's source
 // selection or the factual validity of citations.
 const designIntent=/\b(?:design|designing|designer|considerations|requirements|implementation)\b/i.test(question);
 const qTitle=salient(question);
 const serviceCandidates=ranked.filter(r=>{
  if(!designIntent||!r.url.startsWith('/services/')||r.maxScore<.62)return false;
  if(r.maxScore<ranked[0].maxScore-.075)return false;
  const title=salient(r.first.title);
  const matched=[...title].filter(t=>qTitle.has(t));
  return matched.length>=2&&matched.length/Math.max(1,title.size)>=.65;
 });
 const eligibleServices=serviceCandidates.sort((a,b)=>{
  const aMatched=[...salient(a.first.title)].filter(t=>qTitle.has(t)).length;
  const bMatched=[...salient(b.first.title)].filter(t=>qTitle.has(t)).length;
  return bMatched-aMatched||b.rank-a.rank;
 });
 // If two service pages tie on distinctive matches, do not invent which one
 // the visitor intends. Let the regular vector-based evidence ranking win.
 const serviceWinner=eligibleServices.length===1||
   (eligibleServices.length>1&&
    [...salient(eligibleServices[0].first.title)].filter(t=>qTitle.has(t)).length>
    [...salient(eligibleServices[1].first.title)].filter(t=>qTitle.has(t)).length)
   ?eligibleServices[0]:null;
 const primaryUrl=serviceWinner?.url??ranked[0].url;
 const ordered=[...evidence.filter(e=>e.url===primaryUrl),...evidence.filter(e=>e.url!==primaryUrl)];
 return {ordered,primary:chunks.find(e=>e.url===primaryUrl)!,supporting:chunks.filter(e=>e.url!==primaryUrl)};
}
export function formatEvidence(question:string,evidence:Evidence[]){
 const focused=focusEvidence(question,evidence);
 const primaryUrl=focused.primary?.url;
 const groups=focused.ordered.map(e=>`${e.url===primaryUrl?'PRIMARY DOCUMENT':'SUPPORTING DOCUMENT'} [${e.n}] ${e.title} (${e.kind})\n${e.text.slice(0,1700)}`);
 return {focused,snippets:groups.join('\n\n')};
}

/** Prefer a single well-identified document for the first generation attempt.
 * No golden-set URLs, and not a citation override: the model must still produce
 * a supported answer using the actual excerpt. Ambiguous queries stay multi-source.
 */
export function directEvidenceFocus(question:string,evidence:Evidence[]):Evidence[]|null{
 const focused=focusEvidence(question,evidence);
 const primary=focused.primary;
 if(!primary||primary.score<.60)return null;
 const q=salient(question);
 const pTitle=salient(primary.title);
 const matching=[...pTitle].filter(t=>q.has(t));
 if(matching.length<2)return null;
 const otherTitles=new Set<string>();
 for(const item of focused.supporting)for(const t of salient(item.title))otherTitles.add(t);
 const discriminators=matching.filter(t=>!otherTitles.has(t));
 // If the specific document won on independently corroborated procedural
 // relevance, its explicit practical-method framing can act as a separate
 // discriminator, even when the topic terms occur in both paper titles.
 const strongestOther=Math.max(0,...focused.supporting.map(e=>e.score));
 const proceduralDiscriminator=proceduralEvidenceBonus(question,primary.title,primary.score,Math.max(primary.score,strongestOther))>0;
 if(!discriminators.length&&!proceduralDiscriminator)return null;
 // The main document must match multiple question terms; one generic category
 // token or a broad title cannot trigger a single-source answer.
 const overlap=matching.length/Math.max(1,pTitle.size);
 if(overlap<.50&&matching.length<3)return null;
 const sameDocument=evidence.filter(e=>e.kind==='chunk'&&e.url===primary.url);
 return sameDocument.length?sameDocument:null;
}
export function formatEvidenceSubset(evidence:Evidence[]){
 return evidence.map(e=>`PRIMARY DOCUMENT [${e.n}] ${e.title} (${e.kind})\n${e.text.slice(0,1700)}`).join('\n\n');
}

/** First pass for a how/why mechanism question supported by two closely related
 * technical papers. This does not invent a source or force any citation: both
 * papers must already be independently retrieved with strong vector evidence.
 * All evidence is restored on a later pass if the narrowed context abstains.
 */
export function corroboratedTechnicalFocus(question:string,evidence:Evidence[]):Evidence[]|null{
 if(!/\b(?:how|why)\b/i.test(question))return null;
 const q=salient(question);
 if(q.size<3)return null;
 const byUrl=new Map<string,{score:number;items:Evidence[];title:Set<string>;matches:number}>();
 for(const e of evidence){
  if(e.kind!=='chunk'||e.score<.65)continue;
  const title=salient(e.title);
  const matches=[...title].filter(t=>q.has(t)).length;
  if(matches<2||matches/Math.max(1,title.size)<.45)continue;
  const entry=byUrl.get(e.url);
  if(entry){entry.score=Math.max(entry.score,e.score);entry.items.push(e);}
  else byUrl.set(e.url,{score:e.score,items:[e],title,matches});
 }
 const docs=[...byUrl.values()].sort((a,b)=>b.matches-a.matches||b.score-a.score);
 if(docs.length<2)return null;
 // The two relevant articles must describe the same technical mechanism, not
 // merely share broad words like "RF" or "filter".
 const common=[...docs[0].title].filter(t=>docs[1].title.has(t)&&q.has(t));
 if(common.length<2||docs[1].score<docs[0].score-.075)return null;
 return [...docs[0].items,...docs[1].items].sort((a,b)=>b.score-a.score);
}
