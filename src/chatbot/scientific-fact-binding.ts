/** Deterministic source-to-claim binding for measurable scientific attributes.
 * It is deliberately conservative: an unparseable or ambiguous source value
 * never becomes a fabricated expected value. It prevents a correct-looking
 * number from another field or another cited passage satisfying this facet.
 */
export type FactSource={id?:string;title?:string;text:string};
export type MeasuredFacet='substrate_thickness'|'relative_permittivity'|'loss_tangent'|'conductivity';
export type BoundFact={attribute:MeasuredFacet;value:number;unit:string;segment:string};
const FIELDS:Record<MeasuredFacet,RegExp>={
 substrate_thickness:/\b(?:substrate\s+(?:thickness|height)|(?:thickness|height)\s+(?:of\s+(?:the\s+)?)?substrate|thickness|height)\b/i,
 relative_permittivity:/\b(?:relative\s+permittivity|permittivity|dielectric\s+constant|epsilon(?:[_\s]*r)?|er)\b|ε\s*[rᵣ]/i,
 loss_tangent:/\b(?:loss\s+tangent|tan\s*\(?\s*delta\s*\)?)\b|tan\s*δ/i,
 conductivity:/\bconductivit(?:y|ies)\b|\bσ\b/i,
};
const numeric=/([+-]?\d+(?:[.,]\d+)?(?:\s*[x×*]\s*10\s*\^?\s*[+-]?\d+|[eE][+-]?\d+)?)(?:\s*)(S\s*\/\s*m|μm|µm|um|mm|cm|nm|m\b)?/gi;
const normalize=(s:string)=>s.normalize('NFKC').replace(/10([⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+)/g,(_,exp)=>'10^'+[...exp].map(x=>({'⁻':'-','⁰':'0','¹':'1','²':'2','³':'3','⁴':'4','⁵':'5','⁶':'6','⁷':'7','⁸':'8','⁹':'9'} as Record<string,string>)[x]||x).join(''));
function amount(value:string):number|null{
 const compact=normalize(value).replace(/\s+/g,'').replace(',','.');
 const m=compact.match(/^([+-]?\d+(?:\.\d+)?)(?:[x×*]10\^?([+-]?\d+))?$/i);
 const result=m?Number(m[1])*(m[2]?Math.pow(10,Number(m[2])):1):Number(compact);
 return Number.isFinite(result)?result:null;
}
const toUnit=(u:string)=>u.toLowerCase().replace(/\s+/g,'').replace('μ','µ');
const multiplier:Record<string,number>={'mm':.001,'cm':.01,'m':1,'µm':.000001,'um':.000001,'nm':.000000001,'s/m':1};
function compatibleUnit(field:MeasuredFacet,unit:string):boolean{
 return field==='substrate_thickness'?['mm','cm','m','µm','um','nm'].includes(unit):field==='conductivity'?unit==='s/m':unit==='';
}
function segments(raw:string):string[]{
 // Do not split a decimal comma; separate field labels before numerical association.
 return normalize(raw)
  .replace(/\s+(?:and|with)\s+(?=(?:the\s+|a\s+)?(?:substrate\s+(?:thickness|height)|relative\s+permittivity|dielectric\s+constant|loss\s+tangent|conductivity|tan\s*δ|er\s*=|ε))/gi,'; ')
  .split(/;|\n+|,(?!\d)|\.(?=\s+[A-Z])/).map(s=>s.trim()).filter(Boolean);
}
/** Extracts field-bound measurements; it never uses unrelated numbers from the same article. */
export function extractMeasuredFacts(text:string,attribute:MeasuredFacet):BoundFact[]{
 const result:BoundFact[]=[];
 for(const segment of segments(text)){
  if(!FIELDS[attribute].test(segment))continue;
  // A clause mentioning multiple attributes without clear delimiters is
  // ambiguous: do not associate every number to every attribute.
  if((Object.keys(FIELDS) as MeasuredFacet[]).some(k=>k!==attribute&&FIELDS[k].test(segment)))continue;
  const candidates=[...segment.matchAll(numeric)].map(m=>({value:amount(m[1]),unit:toUnit(m[2]||''),start:m.index??0}));
  const accepted=candidates.filter(x=>x.value!==null&&compatibleUnit(attribute,x.unit));
  // A source sentence may contain title-frequency numbers. If the attribute
  // has a well-formed unique measurement, accept exactly that measurement.
  if(accepted.length!==1)continue;
  const fact=accepted[0];
  result.push({attribute,value:fact.value!,unit:fact.unit,segment});
 }
 return result;
}
function equivalents(a:BoundFact,b:BoundFact){
 if(a.attribute!==b.attribute)return false;
 const aFactor=multiplier[a.unit]??1,bFactor=multiplier[b.unit]??1;
 const aa=a.value*aFactor,bb=b.value*bFactor;
 return Math.abs(aa-bb)<=Math.max(1e-12,Math.abs(aa)*1e-5);
}
/** The required claim must carry an attribute-value pair explicitly present
 * in one of its OWN cited passages, not just somewhere in all retrieved text.
 */
export function groundedMeasuredFacet(attribute:MeasuredFacet,answer:string,sources:FactSource[]):boolean{
 const answerFacts=extractMeasuredFacts(answer,attribute);
 if(answerFacts.length!==1||!sources.length)return false;
 const expected=sources.flatMap(s=>extractMeasuredFacts(s.text,attribute));
 // A source with several values for one attribute needs subject-level binding
 // beyond this deterministic extractor; do not claim it fully verified.
 if(!expected.length)return false;
 // Identical facts repeated in adjacent cited chunks are not ambiguous.
 if(expected.some(f=>!equivalents(f,expected[0])))return false;
 return equivalents(answerFacts[0],expected[0]);
}
