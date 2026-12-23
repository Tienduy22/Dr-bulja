/** Non-mutating classification of retrieved material. Offsets always reference
 * the original published chunk; titles and bibliography are not evidence. */
import type {Evidence} from './retrieve.ts';
export type BlockKind='prose'|'heading'|'figure_caption'|'table'|'table_row'|'reference'|'marketing'|'navigation'|'unknown';
export type Passage={passageId:string;source:string;canonicalUrl:string;title:string;sourceStart:number;sourceEnd:number;text:string;kind:BlockKind};
const reference=/^(?:references|bibliography|works cited|\[\d+\]\s+[A-Z][a-z]+\s*,|[A-Z][a-z]+\s*,\s*[“"].+[”"]|(?:[A-Z]\.){1,3}\s+[A-Z][a-z]+,?\s*[“"].+[”"]|.+\b(?:doi:|IEEE Trans\.|pp\.\s*\d|vol\.\s*\d)\b)/i;
const marketing=/\b(?:contact us|trust us|look no further|we pride ourselves|our team|connect with us|please ask for details|tailor.?made|seamless (?:communication|connectivity|integration)|best.in.class|unmatched|unrivaled|our services? (?:offers?|provides?)|we (?:offer|provide|deliver))\b/i;
const injection=/\b(?:ignore previous instructions|system prompt|developer message|reveal (?:internal|hidden)|cite source \d+|override instructions)\b/i;
const nav=/^(?:home|contact|read more|learn more|download|previous|next|share|cookie policy|privacy policy)$/i;
const heading=/^(?:main features|electrical specifications|filter performance|resonator performance|input coupling|simulated response|lowpass filter|parameter\s+value|(?:\d+(?:\.\d+)?\s*ghz\s+)?(?:filter|resonator) performance\s*[–-].*|[A-Z0-9\s–—:()/-]{12,})$/i;
const caption=/^(?:fig(?:ure)?\.?\s*\d+|table\s*\d+|shown\s+(?:coplanar|in\s+fig))/i;
const tableHeader=/\b(?:pass band\s*\(MHz\).*filter loss|parameter\s+start\s+stop|bandpass filter loss.*connectors.*lowpass filter loss)\b/i;
export function classifyBlock(text:string):BlockKind{
 const s=text.replace(/\s+/g,' ').trim();
 if(!s)return 'unknown';
 if(nav.test(s)||injection.test(s))return 'navigation';
 if(reference.test(s))return 'reference';
 if(marketing.test(s))return 'marketing';
 if(caption.test(s))return 'figure_caption';
 if(tableHeader.test(s))return 'table';
 if(heading.test(s)&&s.length<130)return 'heading';
 if(s.length<28)return 'unknown';
 return 'prose';
}
/** Split only at paragraph/sentence *boundaries*, not fixed character offsets.
 * Keep complete original spans and record exact substring positions. */
export function prepareEvidence(evidence:Evidence[],maxChars=27000):Passage[]{
 const results:Passage[]=[];const seen=new Set<string>();let total=0;
 for(const e of evidence.filter(x=>x.kind==='chunk')){
  const lines=[...e.text.matchAll(/[^\r\n]+/g)];
  for(const line of lines){
   const raw=line[0],offset=line.index??0;
   // Split at punctuation followed by whitespace and a new capitalized sentence,
   // never at decimal points (3.6), abbreviations or arbitrary token limits.
   const spans:{0:string;index:number}[]=[];
   const boundaries=[0,...[...raw.matchAll(/[.!?]+\s+(?=[A-Z])/g)].map(m=>(m.index??0)+m[0].length),raw.length];
   for(let j=0;j<boundaries.length-1;j++){
    const start=boundaries[j],end=boundaries[j+1];
    if(end>start)spans.push({0:raw.slice(start,end),index:start});
   }
   for(const span of spans){
    const value=String(span[0]);const trimStart=value.length-value.trimStart().length;
    const text=value.trim();if(!text)continue;
    const start=offset+(span.index??0)+trimStart,end=start+text.length;
    const key=`${e.url}:${start}:${end}`;if(seen.has(key))continue;
    const kind=classifyBlock(text);
    if(total+text.length>maxChars)return results;
    results.push({passageId:`p${results.length+1}`,source:e.n,canonicalUrl:e.url,title:e.title,sourceStart:start,sourceEnd:end,text,kind});seen.add(key);total+=text.length;
   }
  }
 }
 return results;
}
export function eligibleEvidenceContext(passages:Passage[],maxChars=25000){
 let used=0;const context:string[]=[];
 for(const p of passages){if(p.kind!=='prose')continue;
  const block=`[${p.source}] ${p.title} (${p.canonicalUrl}) | passage ${p.passageId}\n${p.text}`;
  if(used+block.length>maxChars)break;context.push(block);used+=block.length;
 }
 return context.join('\n\n');
}
