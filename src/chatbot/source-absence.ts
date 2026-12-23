/** Safe, source-scoped negative answer for a question which explicitly allows
 * 'the cited sources do not report it'. Never assert a site-wide absence from
 * partial Vectorize retrieval, and never invent a measurement. */
import type {ContextSource} from './complete-context.ts';
import {querySlots} from './entity-slots.ts';

const explicitAbsence=/\b(?:or\s+(?:clearly\s+)?(?:explain|state|say)\s+if|if\s+(?:the\s+)?(?:website|site|source|publication|article|study|page)\s+(?:does\s+not|doesn't|fails\s+to)|whether\s+(?:the\s+)?(?:website|site|source|publication|article|study|page)\s+(?:reports?|provides?|states?))\b/i;
const attributes:[RegExp,RegExp,string][]=[
 [/\bradiation\s+efficiency\b/i,/\bradiation\s+efficiency\b[^\n.;]{0,120}?\d+(?:[.,]\d+)?\s*%/i,'experimentally measured radiation-efficiency percentage'],
 [/\binsertion\s+loss\b/i,/\binsertion\s+loss\b[^\n.;]{0,120}?\d+(?:[.,]\d+)?\s*dB/i,'insertion-loss measurement'],
 [/\breturn\s+loss\b/i,/\breturn\s+loss\b[^\n.;]{0,120}?\d+(?:[.,]\d+)?\s*dB/i,'return-loss measurement'],
];
export function scopedAbsenceAnswer(question:string,sources:ContextSource[]):{text:string;sourceId:string}|null{
 if(!explicitAbsence.test(question)||sources.length===0)return null;
 const attribute=attributes.find(([match])=>match.test(question));if(!attribute)return null;
 const [,hasValue,name]=attribute;
 const queryFrequencies=querySlots(question).frequencies;
 const named=sources.find(source=>queryFrequencies.length===0||queryFrequencies.every(f=>querySlots(`${source.title} ${source.text.slice(0,120)}`).frequencies.includes(f)));
 if(!named)return null;
 // Do not claim absence if ANY supplied relevant passage contains a value.
 const matching=sources.filter(source=>source.url===named.url);
 if(matching.some(source=>hasValue.test(source.text)))return null;
 const safeTitle=named.title.replace(/[\[\]()\r\n]/g,' ').replace(/\s+/g,' ').trim().slice(0,100);
 return {sourceId:named.id,text:`The retrieved ${safeTitle} passage does not report an ${name}. I cannot provide an exact value from the cited excerpt; this does not establish that no such result exists elsewhere.`};
}
