/** Scientific claim provenance checks. This is a conservative contradiction checker,
 * NOT a general language-model verifier. It never creates scientific statements. */
export type ScientificIssue='goal_presented_as_achieved'|'optical_property_as_rf_beam_mechanism'|'unsupported_technical_performance';
type Evidence={n:string;text:string;title?:string;url?:string};
const cite=/\[(\d+)\]/g;
const comparativePerformance=/\b(?:enhanc(?:e|es|ed|ing)|improv(?:e|es|ed|ing)|minimiz(?:e|es|ed|ing)|reduc(?:e|es|ed|ing)|increas(?:e|es|ed|ing))\b.{0,95}\b(?:directivity|signal loss(?:es)?|efficiency|gain|signal strength|coverage)\b|\b(?:superior|increased)\b.{0,55}\b(?:coverage|signal strength|directivity|efficiency)\b/i;
import {splitTechnicalSentences} from './technical-repair.ts';
const split=splitTechnicalSentences;
function citedEvidence(sentence:string,evidence:ReadonlyArray<Evidence>){
 const ids=new Set([...sentence.matchAll(cite)].map(m=>m[1]));
 return evidence.filter(e=>ids.has(e.n));
}
function technicalContext(t:string){return /\b(?:filter|resonator|antenna|lens|reflectarray|phase|microstrip|waveguide|rf|microwave|beam)\b/i.test(t);}
/** Detect only explicit conflicts. No inference from a merely absent numeric measurement. */
export function scientificClaimIssues(answer:string,evidence:ReadonlyArray<Evidence>):ScientificIssue[]{
 const issues=new Set<ScientificIssue>();
 for(const sentence of split(answer)){
  const supporting=citedEvidence(sentence,evidence);
  if(!supporting.length)continue;
  const source=supporting.map(e=>e.text.replace(/\s+/g,' ')).join(' ');
  if(/\b(?:achiev(?:es|ed|ing)|reach(?:es|ed|ing)|meet(?:s|ing)?|satisf(?:ies|ied|ying)|attain(?:ed|s|ing))\b.{0,95}\b(?:desired|target|required|specified)\b.{0,45}\b(?:unloaded\s+)?Q(?:[- ]factor)?\b/i.test(sentence) && !/\b(?:not|unable|cannot|failed|fails|did not|does not)\b.{0,100}\b(?:achiev|reach|meet|attain)\w*/i.test(sentence)
   &&/\b(?:unable|cannot|could not|failed|fails|does not|did not|not able)\b.{0,110}\b(?:reach|achieve|meet|attain)\b.{0,75}\b(?:desired|target|required|specified)\b.{0,45}\b(?:unloaded\s+)?Q(?:[- ]factor)?\b/i.test(source)){
   issues.add('goal_presented_as_achieved');
  }
  // An optical color-change claim cannot itself explain RF phase steering.
  if(/\b(?:optical|colour|color|chromic)\b.{0,130}\b(?:steer|shape|direct|control|form|enabl(?:e|es|ing))\b.{0,90}\b(?:rf|microwave|radio|beam|radiation|direction|polarization|frequency response)\b/i.test(sentence)
     && !/\b(?:experimental|measured)\b.{0,220}\b(?:phase|beam|steering)\b/i.test(source)){
   issues.add('optical_property_as_rf_beam_mechanism');
  }
  // Commercial qualitative superiority without explicit comparative measurement is
  // not a scientifically verified improvement. Only reject a definitive claim.
  if(technicalContext(sentence)&&( /\b(?:guarantees?|proven to|demonstrably|always)\b.{0,90}\b(?:higher|lower|better|improved|reduced|increased|efficiency|gain|losses|directivity)\b/i.test(sentence) || (comparativePerformance.test(sentence) && supporting.every(e=>/\b(?:service|design)\b/i.test(e.title??'') || /\/services\//.test(e.url??''))))
     && !/\b(?:measur(?:ed|ements?)|experimentally|compar(?:ed|ison)|test results)\b/i.test(source)){
   issues.add('unsupported_technical_performance');
  }
 }
 return [...issues];
}
/** Non-blocking provenance hints make explicit which type of source supports a claim. */
export function evidenceProvenance(text:string):Array<'measured'|'simulated'|'theoretical'|'specification'|'marketing'>{
 const types:Array<'measured'|'simulated'|'theoretical'|'specification'|'marketing'>=[];
 if(/\b(?:measured|measurements|experimentally|fabricated and tested|test results)\b/i.test(text))types.push('measured');
 if(/\b(?:simulated|simulation|simulations|computed|full-wave simulations)\b/i.test(text))types.push('simulated');
 if(/\b(?:theoretical|theoretically|predicted|fundamental limits)\b/i.test(text))types.push('theoretical');
 if(/\b(?:specifications|main features|datasheet|passband|maximum settings)\b/i.test(text))types.push('specification');
 if(/\b(?:contact us|customer requirements|our service|trust us|unmatched|unrivaled|tailored excellence)\b/i.test(text))types.push('marketing');
 return types;
}
