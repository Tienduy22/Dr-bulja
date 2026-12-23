/** Deterministic, conservative claim-level checks. These are warning/retry triggers,
 * not a general-purpose scientific fact checker. Never synthesize citations. */
export type QualityIssue = 'promotional_language'|'unsupported_measurement_cause'|'internal_prompt_label'|'missing_measurement_unit'|'theory_as_measured'|'incomplete_experimental_comparison'|'inline_no_evidence';
type Snippet={n:string;text:string};
const marketing=/\b(?:unmatched\s+(?:directivity|performance|precision|quality|bandwidth)|unrivaled|world[- ]class|best[- ]in[- ]class|seamless integration|enhanced signal strength|unparalleled|guaranteed superior|perfect balance|tailored excellence|superior design|superior performance|exceptional broadband capabilities|unrivaled radiation pattern integrity)\b/i;
const equipment=/\b(?:low[- ]?pim\s+)?(?:\d+\/\d+\s+)?(?:cable\s+)?(?:launchers?|probes?|chucks?|test fixtures?|connectors?|measurement cables?|test setups?)\b/i;
const improvement=/\b(?:reduc(?:e|ed|tion)|improv(?:e|ed|ement)|decreas(?:e|ed)|mitigat(?:e|ed|ion)|achiev(?:e|ed)|result(?:s|ed)?\s+in)\b/i;
const delta=/\b(?:\d+(?:\.\d+)?\s*(?:dB|%|degrees?|°))\b/i;
const setupCaption=/\b(?:fig\.?\s*\d+|figure\s*\d+|test setup|measurement setup|pictured|attached)\b/i;
const brackets=/\[(\d+)\]/g;
function causeSnippet(sentence:string):string|null{
 const forward=sentence.match(/\b(?:by using|by employing|due to|because of|as a result of|through|using)\s+(.+?)(?=\s+(?:result(?:s|ed)?\s+in|reduc(?:es|ed|tion)|achiev(?:es|ed)|improv(?:es|ed))\b|\s*\[\d+\]|[.;]|$)/i);
 if(forward&&equipment.test(forward[1]))return forward[1];
 // Reverse-order language: "a reduction ... was achieved using the launchers"
 const reverse=sentence.match(/\b(?:reduc(?:tion|ed)|improv(?:ement|ed)|mitigat(?:ion|ed)|achiev(?:ed|ement))\b.{0,160}?\b(?:by using|using|through|due to|because of)\s+([^.;\[]+)/i);
 return reverse&&equipment.test(reverse[1])?reverse[1]:null;
}
function explicitEquipmentCausation(text:string,cause:string):boolean{
 const match=equipment.exec(cause);if(!match)return false;
 const noun=match[0].toLowerCase().replace(/s$/,'').replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 const n=new RegExp(`\\b${noun}s?\\b`,'i');
 return text.split(/\n|(?<=[.!?])\s+/).some(part=>{
  const s=part.trim();
  if(setupCaption.test(s)&&!improvement.test(s))return false;
  if(!improvement.test(s)||!n.test(s))return false;
  // Mere co-occurrence in a figure caption or long paragraph is not causal evidence.
  return new RegExp(`(?:by using|through|due to|because of|using)\\s+[^.!?]{0,90}?${noun}s?\\b|${noun}s?\\b[^.!?]{0,90}?(?:resulted in|reduced|achieved|improved)`,'i').test(s);
 });
}
/** Evaluate each answer sentence against the *cited* evidence, not uncited passages. */
export function answerQualityIssues(answer:string,evidence:ReadonlyArray<Snippet>):QualityIssue[]{
 const issues=new Set<QualityIssue>();
 if(marketing.test(answer))issues.add('promotional_language');
 if(/\bNO_EVIDENCE\b/i.test(answer))issues.add('inline_no_evidence');
 if(/\b(?:PRIMARY DOCUMENT|SUPPORTING DOCUMENT)\s*\[?\d+\]?/i.test(answer))issues.add('internal_prompt_label');
 const sentences=answer.match(/[^.!?]+[.!?]?/g)??[];
 for(const sentence of sentences){
  const cited=[...sentence.matchAll(brackets)].map(m=>m[1]);
  const texts=evidence.filter(e=>cited.includes(e.n)).map(e=>e.text);
  const band=sentence.match(/\bbandwidths?\s+(?:of\s+)?(?:is\s+)?(?:up to|around|about|approximately|is|=)\s*(\d+(?:\.\d+)?)([^\w%°]|$)/i);
  if(band){const tail=sentence.slice((band.index??0)+band[0].length-1).trimStart();if(!/^(?:%|MHz|GHz|kHz|Hz|octaves?|dB|degrees?|°)\b/i.test(tail)&&!tail.startsWith('%')&&!tail.startsWith('°'))issues.add('missing_measurement_unit');}
  // For a comparative RTPS answer, theoretical 360-degree feasibility must not
  // replace actual measured performance when a cited research passage gives it.
  // Numbers are extracted from the evidence, never embedded as expected answers.
  if(/\b(?:series|parallel)\b/i.test(sentence)&&/(?:360\s*(?:°|degrees?)|full\s+phase\s+shift)/i.test(sentence)){
   const research=texts.filter(t=>/\b(?:series|parallel)\b/i.test(t)&&/\b(?:measurements?\s+indicate|measured\s+(?:phase|results?)|measured\s+and\s+compared)\b/i.test(t));
   if(research.length){
    const measuredNumbers=[...new Set(research.flatMap(t=>{
     // Restrict extraction to the measured-results phrase to avoid taking
     // theoretical 360-degree limits or unrelated citation numbers as measurements.
     const m=t.match(/(?:measurements?\s+indicate|measured\s+(?:phase|results?)|measured\s+and\s+compared)[\s\S]{0,500}/i);
     return m?[...m[0].matchAll(/\b(\d{2,3})\s*(?:°|degrees?\b|o\b)/gi)].map(x=>x[1]):[];
    }))];
    if(measuredNumbers.length>=2&&!measuredNumbers.some(n=>new RegExp(`\\b${n}\\s*(?:°|degrees?\\b|o\\b)`, 'i').test(answer)))issues.add('incomplete_experimental_comparison');
   }
  }
  // If an experimental paper explicitly distinguishes measured vs theoretical values,
  // don't present theoretical phase shift above 360° as the observed test result.
  if(/\b(?:measur(?:ed|ements?)|experiment(?:al|ally)|fabricat(?:ed|ion))\b/i.test(sentence)&&/\b(?:over|above|greater than|more than)\s*360\s*(?:°|degrees?)\b/i.test(sentence)&&texts.some(t=>/measur(?:ed|ements?)\b/i.test(t)&&/(?:measurements?\s+indicate|measured\s+(?:phase|results?))[\s\S]{0,450}\b\d{2,3}\s*(?:°|o\b|degrees?)/i.test(t)))issues.add('theory_as_measured');
  if(!improvement.test(sentence)||!delta.test(sentence))continue;
  const cause=causeSnippet(sentence);
  if(cause&&!texts.some(t=>explicitEquipmentCausation(t,cause)))issues.add('unsupported_measurement_cause');
 }
 return [...issues];
}
