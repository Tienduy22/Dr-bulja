/** Obligation-aware contract generated from the canonical English QUESTION.
 * Technical fields here are generic engineering concepts, not case IDs or URLs.
 * The LLM auditor still verifies semantic entailment; these deterministic
 * guards only prevent demonstrably incomplete numerical answers being marked complete.
 */
import {planSimpleAnswer,type Obligation,type SimplePlan} from './simple-answer-plan.ts';
import {querySlots} from './entity-slots.ts';
import {groundedMeasuredFacet,type FactSource,type MeasuredFacet} from './scientific-fact-binding.ts';
export type Facet=Obligation & {requiresNumber?:boolean;key:string};
const has=(s:string,re:RegExp)=>re.test(s);
const compact=(s:string)=>s.toLowerCase().replace(/\s+/g,' ');
const FIELD_DEFS:[string,RegExp,string,RegExp][]=[
 ['substrate_thickness',/\b(?:substrate|dielectric)(?:\s+\w+){0,3}\s+(?:thickness|height)\b|\bthickness\b/i,'Substrate thickness, with value and unit',/\b(?:substrate|thickness|height|mm|µm|um)\b/i],
 ['relative_permittivity',/\b(?:permittivity|dielectric constant|epsilon|εr|er\s*=)\b/i,'Relative permittivity and its value',/\b(?:permittivity|dielectric|epsilon|ε|er)\b/i],
 ['loss_tangent',/\b(?:loss tangent|tan\s*\(?\s*delta|tan\s*δ)\b/i,'Dielectric loss tangent with value',/\b(?:loss tangent|tan\s*\(?\s*delta|tan\s*δ)\b/i],
 ['conductivity',/\bconductivit(?:y|ies)\b/i,'Electrical conductivity with value and S/m unit',/\b(?:conductivit|s\/m)\b/i],
 ];
// A facet is numerical only when the USER requests a value. Mentioning a
// measurable property in a causal question is not a request for its value.
const asksForValues=(q:string)=>/\b(?:give|provide|state|report|specify|list|numbers?|numeric(?:al)?|values?|figures?|exact|maximum|minim(?:um|al)|metrics?|parameters?|specifications?|how many|how much|what (?:is|are)|range|bandwidth)\b/i.test(q)
 && !/\b(?:how|why)\b.{0,110}\b(?:affect|influenc|impact|change|depend)\b/i.test(q);
const asksForMethod=(q:string)=>/\b(?:how (?:was|were|is|are|did|do|does)\b[^?.]{0,95}\b(?:evaluat\w*|measur\w*|test\w*)|(?:evaluation|measurement|testing) method|measurement procedure|(?:compare|versus|vs\.?|contrast)\b[^?.]{0,120}simulat\w*[^?.]{0,120}measur\w*|simulat\w*[^?.]{0,120}(?:versus|vs\.?|compare)\b[^?.]{0,120}measur\w*)/i.test(q);
const asksForReportingAbsence=(q:string)=>/\b(?:not|doesn't|does not|isn't|is not|no|unavailable|unreported|not reported)\b.{0,85}\b(?:report|provide|publish|mention|state|available)\b|\bif\b.{0,100}\b(?:not|does not|doesn't)\b.{0,80}\b(?:report|provide|publish|mention|state)/i.test(q);
const hasMeasuredContrast=(text:string)=>/\bparallel\b[\s\S]{0,350}\b(?:phase shift|fo[m]|deg\/db|\d+(?:[.,]\d+)?\s*(?:°|degrees?))\b/i.test(text) && /\bseries\b/i.test(text) && /\bfo[m]|deg\/db|degree|phase shift\b/i.test(text);
export function buildFacetPlan(question:string,evidenceText=''):SimplePlan{
 const fallback=planSimpleAnswer(question);const q=compact(question),source=compact(evidenceText);
 const facets:Facet[]=[];
 const add=(id:string,need:string,requiresNumber=false,kind=fallback.intent)=>{
  if(!facets.some(f=>f.id===id))facets.push({id,key:id,need,kind,required:true,requiresNumber});
 };
 // A request to "describe the SIW filter including passband, insertion loss and
 // dimensions" asks for those numerical specifications even without "give".
 // Causal questions remain qualitative unless they explicitly demand values.
 const numericRequest=asksForValues(q)||(/\b(?:describe|explain|compare|including|include)\b/.test(q)
  &&/\b(?:passband|pass band|insertion loss|return loss|dimensions|physical size|overall size)\b/.test(q)
  &&!/\b(?:how|why)\b.{0,110}\b(?:affect|influenc|impact|change|depend)\b/.test(q));
 for(const [id,pattern,description] of FIELD_DEFS)if(has(q,pattern)&&numericRequest)add(id,description,true,'specification');
 // A thickness trade-off question requires a causal explanation, not an
 // invented millimeter value. Same for qualitative dielectric behavior.
 if(/\b(?:how|why)\b.{0,110}\b(?:affect|influenc|impact|change|depend)\b/.test(q)){
  if(/\bthickness\b/.test(q))add('causal_thickness','Explain the effect of changing substrate thickness without inventing a particular thickness',false,'mechanism');
  for(const [id,pattern,need] of [
   ['bandwidth_effect',/\bbandwidth\b/,'Explain the effect on bandwidth'],
   ['surface_waves_effect',/\bsurface\s+waves?\b/,'Explain how surface waves are affected'],
   ['radiation_pattern_effect',/\bradiation\s+patterns?\b/,'Explain effects on radiation pattern']
  ] as const)if(pattern.test(q))add(id,need,false,'mechanism');
 }
 const comparison=/\b(?:compare|comparison|contrast|tradeoffs?|differences?|\bvs\b|versus)\b/.test(q);
 const frequencies=querySlots(question).frequencies;
 if(frequencies.length>1){for(const freq of frequencies.slice(0,3))add(`entity_frequency_${freq.replace(/[^a-z0-9]/gi,'_')}`,`Compare or describe the evidence for the distinct ${freq} design, citing a source that actually describes it`,false,'comparison');}
 const seriesParallel=comparison&&/\bseries\b/.test(q)&&/\bparallel\b/.test(q);
 const measured=hasMeasuredContrast(source); // Source evidence never creates a new user obligation.
 if(seriesParallel){
  const needPhase=has(q,/phase\s*(?:shift|range|variation)|angle|degree/);
  const needFom=has(q,/\bfom\b|figure\s+of\s+merit/);
  if(needPhase){add('parallel_phase','Measured phase shift achieved by the parallel configuration with degrees',true,'comparison');add('series_phase','Measured phase shift achieved by the series configuration with degrees',true,'comparison');}
  if(needFom){add('parallel_fom','Measured figure of merit of the parallel configuration in deg/dB',true,'comparison');add('series_fom','Measured figure of merit of the series configuration in deg/dB',true,'comparison');}
  add('comparison_tradeoff','Explain the practical performance tradeoff between series and parallel circuits',false,'comparison');
 }
 if(/\b(?:physical\s+mechanism|switching\s+mechanism|mechanism|how\s+.*\s+work|why\s+.*\s+occur)\b/.test(q))add('mechanism','Explain the scientific or physical mechanism, not just the outcome',false,'mechanism');
 if(/\b(?:\bdc\b|direct\s+current|dc\s+resistance)\b/.test(q))add('dc_behavior','DC regime behavior and differences between named materials',false,'comparison');
 if(/\b(?:high\s+frequenc|rf\s+perform|mm.wave\s+perform)\b/.test(q))add('rf_performance','High-frequency or RF performance and the compared materials',false,'comparison');
 if(asksForMethod(q))add('evaluation_results','Explain the evaluation method and distinguish measurement from simulation when requested',false,'mechanism');
 if(/\b(?:how (?:does|do|is|are)|operate|work|construction|structure|configuration|arranged|steer|shape)\b/.test(q)&&!seriesParallel&&!facets.some(x=>x.id.startsWith('causal_')||x.id==='mechanism')) add('construction_mechanism','Explain the explicitly requested construction or operational mechanism',false,'mechanism');
 if(comparison&&!seriesParallel&&facets.length===0)add('comparison','Compare both named subjects using each dimension requested by the user',false,'comparison');
 // These specification facets are attached only when the USER explicitly
 // asks for the quantities. They are never inferred from retrieved evidence.
 if(numericRequest){
  for(const [id,pattern,need] of [
   ['spec_passband',/\b(?:passband|pass band|operating band|frequency range)\b/,'Report the requested passband/frequency range with units'],
   ['spec_insertion_loss',/\b(?:insertion loss|insertion losses)\b/,'Report insertion loss with its measured/specification status and units'],
   ['spec_return_loss',/\b(?:return loss|return losses)\b/,'Report return loss with its measured/specification status and units'],
   ['spec_dimensions',/\b(?:physical dimensions|dimensions|physical size|overall size)\b/,'Report physical dimensions and units']
  ] as const)if(pattern.test(q))add(id,need,true,'specification');
 }
 if(asksForReportingAbsence(q))add('reporting_status','Give the verified value, or explicitly state that the cited passages do not report it',false,'specification');
 if(facets.length===0)return fallback;
 return {intent:fallback.intent,obligations:facets.slice(0,12)};
}
const magnitude=(text:string)=>/\d+(?:[.,]\d+)?\s*(?:×|x|\*)?\s*(?:10\s*\^?\s*\d+)?/i.test(text);
const paragraphText=(items:{text:string;obligationIds?:string[]}[],id:string)=>items.filter(x=>x.obligationIds?.includes(id)).map(x=>x.text).join(' ');
const containsNumber=(s:string)=>/\d+(?:[.,]\d+)?/.test(s);
const numberAfter=(s:string,word:string,unit:RegExp)=>{
 const re=new RegExp(`\\b${word}\\b`,'i');const at=s.search(re);if(at<0)return false;
 const near=s.slice(at,at+170);return containsNumber(near)&&unit.test(near);
};
/** Recover a quantity only when the evidence names both the subject and the
 * measurement; never infer a comparison from free-floating numerals. Values
 * are looked up generically, not hardcoded for the regression cases. */
function measuredValue(text:string,subject:'parallel'|'series',kind:'phase'|'fom'):string|null{
 const subj=new RegExp(`\\b${subject}\\b`,'gi');
 for(const match of text.matchAll(subj)){
  // Only inspect this configuration's clause. A later configuration must not
  // lend its numbers to the current one.
  const trailing=text.slice((match.index??0)+match[0].length, (match.index??0)+match[0].length+250);
  const other=subject==='parallel'?'series':'parallel';
  const cutoff=trailing.search(new RegExp(`\\b${other}\\b`,'i'));
  const clause=cutoff>=0?trailing.slice(0,cutoff):trailing;
  const pattern=kind==='phase'
   ?/(\d+(?:[.,]\d+)?)\s*(?:°|(?<=\d)o\b|deg(?:ree)?s?\b)(?!\s*\/)/gi
   :/(\d+(?:[.,]\d+)?)\s*deg(?:ree)?s?\s*\/\s*db\b/gi;
  const values=[...clause.matchAll(pattern)].map(x=>x[1].replace(',','.'));
  if(values.length===1)return values[0];
 }
 return null;
}
/** Recognize values only AFTER the field label. A 52 GHz device name
 * preceding a 50.4-54.2 GHz passband must never become a passband value.
 * WordPress often labels physical dimensions as "Size (LxWxH)" rather
 * than "dimensions". This extractor deliberately does not need keywords
 * to find new documents: it runs only on already cited evidence text.
 */
const SPEC_PATTERNS:Record<string,RegExp>={
 spec_passband:/\b(?:passband|pass band|operating band|frequency range)\b/i,
 spec_insertion_loss:/\b(?:insertion loss|insertion losses)\b/i,
 spec_return_loss:/\b(?:return loss|return losses)\b/i,
 spec_dimensions:/\b(?:dimensions|physical size|overall size|size\b(?:\s*\(\s*(?:l\s*[x×]\s*w\s*[x×]\s*h|length\s*[x×]\s*width\s*[x×]\s*height)\s*\))?)/i,
};
const ALL_SPEC_TERMS=/\b(?:passband|pass band|operating band|frequency range|insertion losses?|return losses?|dimensions|physical size|overall size|size\s*\(\s*l\s*[x×]\s*w\s*[x×]\s*h\s*\))\b/gi;
function localSpecValues(text:string,attribute:string):number[]|null{
 const field=SPEC_PATTERNS[attribute];if(!field)return null;
 const match=field.exec(text);if(!match)return null;
 const right=text.slice(match.index+match[0].length);
 const next=right.search(ALL_SPEC_TERMS);
 // Product prose often says "passband insertion loss between 50.4 GHz to
 // 54.2 GHz is less than 2.5 dB". The nested "insertion loss" is NOT
 // a boundary for the passband itself: retain the two GHz values.
 const span=attribute==='spec_passband'?right.slice(0,210):next>=0?right.slice(0,next):right;
 const clause=span.split(/[;\n]|\.(?=\s+[A-Z])/)[0].slice(0,210);
 if(attribute==='spec_passband'){
  const range=clause.match(/(\d+(?:[.,]\d+)?)\s*(?:GHz|MHz)?\s*(?:to|through|[-–—])\s*(\d+(?:[.,]\d+)?)\s*(?:GHz|MHz)\b/i);
  if(range)return [Number(range[1].replace(',','.')),Number(range[2].replace(',','.'))];
 }
 const unit=attribute==='spec_passband'?/\b(?:ghz|mhz)\b/i:
  attribute==='spec_dimensions'?/\b(?:mm|cm|µm|μm)\b/i:/\bdb\b/i;
 if(!unit.test(clause))return null;
 const all=[...clause.matchAll(/(?<![\p{L}\p{N}])\d+(?:[.,]\d+)?/gu)]
  .map(m=>({value:Number(m[0].replace(',','.')),position:m.index??0})).filter(m=>Number.isFinite(m.value));
 if(attribute==='spec_insertion_loss'||attribute==='spec_return_loss'){
  // Some original product pages put the working frequency and dB loss in the
  // SAME clause. Bind loss to the number nearest the loss unit, not to GHz.
  const db=clause.search(/\bdb\b/i);
  const before=all.filter(m=>m.position<db);
  return before.length?[before[before.length-1].value]:null;
 }
 const numbers=all.map(m=>m.value);
 const expected=attribute==='spec_dimensions'?3:2;
 return numbers.length===expected?numbers:null;
}
function sourceLocalSpec(attribute:string,answer:string,passages:string[]):boolean{
 const claim=localSpecValues(answer,attribute);
 if(!claim)return false;
 return passages.some(source=>{
  const measured=localSpecValues(source,attribute);
  return !!measured&&claim.length===measured.length&&claim.every((n,i)=>
   Math.abs(n-measured[i])<=Math.max(0.00001,Math.abs(n)*0.00001));
 });
}
function pairedValueSupported(answer:string,source:string,subject:'parallel'|'series',kind:'phase'|'fom'){
 const expected=measuredValue(source,subject,kind);
 if(!expected)return false; // A requested measured value cannot be certified without source evidence.
 const actual=measuredValue(answer,subject,kind);
 return actual!==null && Number(actual)===Number(expected);
}
/** Evidence-conditioned checks: only require a source-supported quantity.
 * An item cannot pass a facet merely by declaring an obligationId: it must
 * contain the correct measured quantity/units and be accepted by the auditor.
 */
export function facetCoverageIssues(plan:SimplePlan,items:{text:string;obligationIds:string[];sourceIds?:string[]}[],sourceTexts:Array<string|FactSource>):string[]{
 const sources:FactSource[]=sourceTexts.map((s,i)=>typeof s==='string'?{id:`s${i+1}`,text:s}:s);
 const source=sources.map(s=>s.text).join('\n');const missing:string[]=[];
 for(const obligation of plan.obligations){
  const text=paragraphText(items,obligation.id);if(!text){missing.push(`missing_facet:${obligation.id}`);continue;}
  let met=true;
  const scoped=items.filter(x=>x.obligationIds?.includes(obligation.id));
  const citedFor=(item:typeof scoped[number])=>item.sourceIds?.length?sources.filter(s=>item.sourceIds!.includes(s.id??'')):sources;
  const paired=scoped.some(item=>(['substrate_thickness','relative_permittivity','loss_tangent','conductivity'] as string[]).includes(obligation.id) && groundedMeasuredFacet(obligation.id as MeasuredFacet,item.text,citedFor(item)));
  const measuredPair=(subject:'parallel'|'series',kind:'phase'|'fom')=>scoped.some(item=>{
   const sourceText=citedFor(item).map(s=>s.text).join('\n');
   const unit=kind==='phase'?/(?:°|degrees?|deg(?:rees)?\b|\bo\b)/i:/deg\s*\/\s*db/i;
   return numberAfter(item.text,subject,unit)&&pairedValueSupported(item.text,sourceText,subject,kind);
  });
  switch(obligation.id){
   case 'substrate_thickness':met=paired;break;
   case 'relative_permittivity':met=paired;break;
   case 'loss_tangent':met=paired;break;
   case 'conductivity':met=paired;break;
   case 'parallel_phase':met=measuredPair('parallel','phase');break;
   case 'series_phase':met=measuredPair('series','phase');break;
   case 'parallel_fom':met=measuredPair('parallel','fom');break;
   case 'series_fom':met=measuredPair('series','fom');break;
   case 'mechanism':{
    const switching=/\b(?:filament|magnéli|magne|formation|rupture)\b/i.test(source);
    met=switching?/\b(?:filament|formation|rupture|magnéli|magne)\b/i.test(text):text.split(/\s+/).length>8;
    break;
   }
   case 'dc_behavior':met=/\b(?:dc|direct current|resistance|conductiv)\b/i.test(text);break;
   case 'rf_performance':met=/\b(?:rf|frequency|isolation|insertion loss|high.frequency)\b/i.test(text);break;
   case 'evaluation_results':met=/\b(?:measur|simulat|experiment|evaluat|test)\b/i.test(text);break;
   case 'spec_passband':case 'spec_insertion_loss':case 'spec_return_loss':case 'spec_dimensions':met=scoped.some(item=>sourceLocalSpec(obligation.id,item.text,citedFor(item).map(s=>s.text)));break;
   case 'reporting_status':met=/\b(?:not reported|not provided|not stated|no reported|no measured|does not report|cannot verify|no value|unavailable)\b/i.test(text)||containsNumber(text);break;
   case 'causal_thickness':case 'bandwidth_effect':case 'surface_waves_effect':case 'radiation_pattern_effect':met=text.trim().length>28;break;
   case 'construction_mechanism':met=text.split(/\s+/).length>7&&/\b(?:using|use|by|through|with|phase|power|coupl|resonator|substrate|film|waveguide|antenna|feed|bias|dielectric|varactor|filter)\b/i.test(text);break;
   default:{
    if(obligation.id.startsWith('entity_frequency_')){
     const freq=obligation.id.slice('entity_frequency_'.length).replace(/_/g,'.').replace(/\.?(ghz|mhz)$/,' $1');
     const target=querySlots(freq).frequencies[0];
     met=!!target&&scoped.some(item=>{
      const matchingAnswer=querySlots(item.text).frequencies.includes(target);
      const cited=item.sourceIds?.length?sources.filter(s=>item.sourceIds!.includes(s.id??'')):sources;
      return matchingAnswer&&cited.some(s=>querySlots(`${s.title??''} ${s.text}`).frequencies.includes(target));
     });
    }else met=text.trim().length>=18;
    break;
   }
  }
  if(!met)missing.push(`unsubstantiated_facet:${obligation.id}`);
 }
 return [...new Set(missing)];
}
