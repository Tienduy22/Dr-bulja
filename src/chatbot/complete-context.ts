/** Bounded, citation-preserving context from published retrieval/lookup evidence.
 * Do not discard a WHOLE scientific paragraph because it happens to mention
 * 'Fig. 1', a caption or a marketing line somewhere within the paragraph.
 */
import type {Evidence} from './retrieve.ts';
import {classifyBlock} from './evidence-preparation.ts';
export type ContextSource={id:string;n:string;title:string;url:string;score:number;text:string};
const injection=/\b(?:ignore (?:all |the )?previous instructions|you are now|system prompt|developer message|reveal (?:your|the) (?:secret|prompt)|override (?:your|the) instructions)\b/i;
const navigation=/^(?:resources|contact|connect with us today.*|read more|download here|original scientific source image|original source image|main features|electrical specifications|fig(?:ure)?\.?\s*\d+\s*[:.]?\s*[^.;]{0,110}|original personal portrait profile.*)$/i;
const noise=/\b(?:trust us to|connect with us today|look no further|unmatched|unrivaled|tailored excellence)\b/i;
function capped(s:string,space:number){
 if(s.length<=space)return s;
 const cut=s.slice(0,space);const boundary=Math.max(cut.lastIndexOf('. '),cut.lastIndexOf('; '),cut.lastIndexOf('\n'));
 // Never pass along a dangling measurement / scientific symbol.
 return (boundary>space*.55?cut.slice(0,boundary+1):'').trim();
}
export function cleanEvidenceText(raw:string,maxChars=4200):string{
 const kept:string[]=[];const seen=new Set<string>();let used=0;
 for(const line of raw.replace(/\r\n?/g,'\n')
  // WXR/PDF scientific copy splits exponents across lines (e.g. 4x10 / 7 / S/m).
  // Restore only explicit adjacent fragments; never infer absent measurements.
  .replace(/(\d+(?:\.\d+)?)\s*[x×]\s*10\s*\n\s*(\d{1,2})\s*\n\s*(S\/m|m\/s|Hz)\b/gi,'$1×10^$2 $3')
  .split(/\n+/).map(x=>x.replace(/\s+/g,' ').trim()).filter(Boolean)){
  const shortMeasurement=/\b(?:S[1-9][1-9]|GHz|MHz|dB|dBm|mm|Q\s*[=><]|\u03a9|\u00b5m)\b/i.test(line);
  if(injection.test(line)||navigation.test(line)||(line.length<14&&!shortMeasurement))continue;
  // The classifier is useful on short standalone blocks, NOT on entire prose
  // containing one caption, marketing phrase, table or references inline.
  if(line.length<140&&['reference','figure_caption','navigation','heading'].includes(classifyBlock(line)))continue;
  if(line.length<160&&noise.test(line))continue;
  const value=line.replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
  const key=value.toLowerCase();if(seen.has(key))continue;
  const available=maxChars-used;
  if(available<40)break;
  const part=capped(value,available);
  if(part.length<14&&!shortMeasurement)break;
  kept.push(part);seen.add(key);used+=part.length+1;
 }
 return kept.join('\n');
}
export function buildCompleteContext(evidence:Evidence[],maxChars=19000):ContextSource[]{
 const result:ContextSource[]=[];const seen=new Set<string>();let used=0;
 for(const e of evidence){
  if(e.kind!=='chunk'||!e.url.startsWith('/')||e.url.startsWith('//')||e.url==='/contact/')continue;
  const cleaned=cleanEvidenceText(e.text,4200);
  const key=`${e.url}:${cleaned.toLowerCase()}`;
  if(!cleaned||seen.has(key))continue;
  if(used+cleaned.length>maxChars)break;
  seen.add(key);used+=cleaned.length;
  result.push({id:`s${result.length+1}`,n:e.n,title:e.title,url:e.url,score:e.score,text:cleaned});
 }
 return result;
}
