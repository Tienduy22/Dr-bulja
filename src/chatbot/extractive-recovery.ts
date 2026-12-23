/** Conservative extractive fallback for repeated quality rejections.
 * Only reproduce a source sentence which itself states the technical intervention
 * and outcome; never combine two snippets to synthesize a causal relation. */
import {answerQualityIssues} from './quality-guard.ts';

type Snippet={n:string;text:string;title:string;url:string};
const stop=new Set('how can does the a an of in on for to is are what with by from and or be its their this that used use using unwanted reduce reduced reduction rf microwave circuitry circuit circuits'.split(' '));
const intervention=/\b(?:by\s+(?:selectively\s+)?(?:coating|covering|applying|depositing|placing|adding|adjusting|removing|changing|altering|splitting|tuning)|(?:technique|method|procedure|approach)\s+(?:is\s+)?based\s+on|(?:coating|covering|depositing|applying|removing|splitting|tuning)\s+(?:the|a|an)\b)\b/i;
const outcome=/\b(?:reduc(?:e|es|ed|ing|tion)|mitigat(?:e|es|ed|ion|ing)|improv(?:e|es|ed|ement|ing)|decreas(?:e|es|ed|ing)|result(?:s|ed)?\s+in|lower(?:s|ed|ing)?|increas(?:e|es|ed|ing))\b/i;
const untrusted=/\b(?:ignore\s+(?:all|previous)|system\s+prompt|assistant\s+instructions|developer\s+instructions|contact\s+us|click\s+here)\b/i;
function words(s:string){const tokens=new Set((s.toLowerCase().match(/[a-z][a-z\d-]{2,}/g)||[]).filter(w=>!stop.has(w)));if(tokens.has('pim')){tokens.add('passive');tokens.add('intermodulation');}return tokens;}
function sourceSentences(raw:string):string[]{
 const cleaned=raw.replace(/\s+/g,' ').trim();
 return cleaned.split(/(?<=[.!?])\s+(?=[A-Z][a-z]|\b(?:The|This|Our|In|As|Fig)\b)/).map(s=>s.trim()).filter(Boolean);
}
export function extractiveEvidenceRecovery(question:string,evidence:ReadonlyArray<Snippet>):null|{answer:string;sources:Array<{n:string;title:string;url:string}>;reason:string}{
 const q=words(question);
 if(q.size<2)return null;
 const options:Array<{s:string;e:Snippet;score:number}>=[];
 for(const e of evidence){
  if(!/^\d+$/.test(e.n)||!e.text||!e.url)continue;
  for(const sentence of sourceSentences(e.text)){
   if(sentence.length<95||sentence.length>750||untrusted.test(sentence)||/^(?:fig\.?|figure|download here)/i.test(sentence))continue;
   if(!intervention.test(sentence)||!outcome.test(sentence))continue;
   const tokens=words(sentence+' '+e.title);
   const overlap=[...q].filter(w=>tokens.has(w)).length;
   if(overlap<2)continue;
   const score=overlap/q.size;
   if(score<0.34)continue;
   // A quoted source sentence is the entire claim; citation is derived from the same evidence record.
   const answer=`The source states: “${sentence}” [${e.n}]`;
   if(answerQualityIssues(answer,[e]).length)continue;
   options.push({s:sentence,e,score});
  }
 }
 options.sort((a,b)=>b.score-a.score || a.s.length-b.s.length);
 const best=options[0];if(!best)return null;
 return {answer:`The source states: “${best.s}” [${best.e.n}]`,sources:[{n:best.e.n,title:best.e.title,url:best.e.url}],reason:'verbatim_intervention_and_outcome'};
}
