/** Numeric equivalence is a preliminary filter, NOT proof of entailment.
 * The independent reviewer must still verify attribute, product, sign, bounds and provenance. */
const units:Record<string,[string,number]>={ghz:['frequency',1e9],mhz:['frequency',1e6],khz:['frequency',1e3],hz:['frequency',1],w:['power',1],mw:['power',.001],uw:['power',.000001],mm:['length',.001],cm:['length',.01],m:['length',1],db:['db',1],dbm:['dbm',1],dbi:['dbi',1], '°c':['temperature',1], '°':['angle',1], '%':['percent',1], 'ω':['impedance',1]};
const unitPattern='GHz|MHz|kHz|Hz|dBm|dBi|dB|mW|[µμu]W|W|mm(?:[²³])?|cm|m|°\\s*C|°|%|Ω';
const numeric=new RegExp(`(?<![\\p{L}\\p{N}.])([+−-]?\\d+(?:,\\d{3})*(?:\\.\\d+)?)(?:\\s*(${unitPattern})(?![\\p{L}\\p{N}]))?`,'giu');
// Only strip consecutive, explicit enumerators (at least three), never isolated numerical values.
export function stripListOrdinals(text:string){const matches=[...text.matchAll(/(?:^|[\s:;])\(([1-9]\d?)\)(?=\s+\p{L})/gu)];if(matches.length<3||matches.some((m,i)=>Number(m[1])!==i+1))return text;return text.replace(/(^|[\s:;])\(([1-9]\d?)\)(?=\s+\p{L})/gu,'$1');}
export function numericAtoms(text:string):{value:number;unit:string;key:string}[]{
 const normalized=stripListOrdinals(text).replace(/&lt;/gi,'<').replace(/&gt;/gi,'>').replace(/&minus;/gi,'−').replace(/(\d)\s*[–—]\s*(?=\d)/g,'$1 to ').replace(/(?<![\d])([–−+−-])\s+(?=\d)/g,(_m,sign:string)=>sign==='–'?'−':sign).replace(/(\d)\s*-\s*(?=\d)/g,'$1 to ').replace(/(\d)\.\s+(\d+)(?=\s*(?:GHz|MHz|kHz|Hz|dB|mm|W)\b)/gi,'$1.$2').replace(/\b(\d+)\s*o\s*C\b/gi,'$1 °C').replace(/\b(\d+)\s*o\b/g,'$1 °');
 return [...normalized.matchAll(numeric)].filter(m=>m[2]||!/[\p{L}\p{N}]/u.test(normalized.slice((m.index??0)+m[0].length,(m.index??0)+m[0].length+1))).map(m=>{const value=Number(m[1].replace(/,/g,'').replace('−','-'));const unit=(m[2]??'').toLowerCase().replace(/\s/g,'').replace(/[µμ]/g,'u');const [dimension,factor]=m[2]==='MW'?['power',1e6]:m[2]==='mHz'?['frequency',.001]:units[unit]??[unit||'bare',1];return {value,unit,key:`${dimension}:${Number((value*factor).toPrecision(12))}`};});
}
// Allow the question's numbers only in explicitly scoped comparisons/limitations,
// never as blanket evidence for product ratings. The reviewer still verifies the distinction.
function scopedQuestionClause(s:string){return /\b(?:requested|stated operating conditions|requirements?|targets?|claimed|supplier|customer[- ]supplied|your (?:frequency|band|operating conditions|exact|tighter|stated|requested|application))\b/i.test(s)||/\b(?:not (?:at|a quantified|a demonstrated|a \d|an? [\w-]+ (?:measurement|specification)|measurements?|evidence|proof|a measured|directly comparable|demonstrated|established|[+−-]?\d)|does not|do not|no supplied|no evidence|neither|cannot|can't|rather than)\b/i.test(s);}
const sentences=(s:string)=>s.split(/(?<=[.!?;])\s+(?=[A-Z0-9])|\n+/).filter(Boolean);
export function unsupportedNumbers(text:string,sources:string[],question='',kind='fact',calculation=''):string[]{
 const source=sources.flatMap(numericAtoms),q=numericAtoms(question+' '+(kind==='advice'||kind==='limitation'?calculation:''));const keys=new Set(source.map(a=>a.key));const bare=new Set(source.filter(a=>!a.unit).map(a=>a.value));const qkeys=new Set(q.map(a=>a.key));const qb=new Set(q.filter(a=>!a.unit).map(a=>a.value));
 const missing:string[]=[];for(const clause of sentences(text)){for(const a of numericAtoms(clause)){
 // Table rows and dimensions sometimes place units only after the last value.
 // Bare-number fallback is preliminary only; review MUST validate the actual unit and attribute.
 const sourceMatch=keys.has(a.key)||(a.unit?bare.has(a.value):source.some(b=>b.value===a.value));
 const inputMatch=(kind==='advice'||kind==='limitation'||scopedQuestionClause(clause))&&(qkeys.has(a.key)||(a.unit?qb.has(a.value):q.some(b=>b.value===a.value)));
 if(!sourceMatch&&!inputMatch)missing.push(a.key);
 }}return [...new Set(missing)];
}
/** Only remove citation artifacts which can be grounded in actual passage IDs.
 * Explicit sourceIds remain authoritative; no fabricated URL or arbitrary citation is accepted. */
export function sanitizeSectionText(text:string,ids:string[],known:Set<string>):{text:string;ids:string[]}|null{
 const resolved=new Set(ids);let invalid=false;
 if(/\]\s*\(|https?:\/\/|\bwww\.|<\/?[a-z]/i.test(text))return null;
 const result=text.replace(/\[([^\]\r\n]+)\]/g,(_all,raw:string)=>{
  const value=raw.trim();if(/^\d+(?:\s*[,;]\s*\d+)*$/.test(value)){const markers=value.split(/\s*[,;]\s*/);if(markers.some(id=>!known.has(id)||(ids.length>0&&!ids.includes(id))))invalid=true;else for(const id of markers)resolved.add(id);return '';}
  if(/^source\s*:/i.test(value)){if(!ids.length)invalid=true;return '';}
  // A plain prose aside is not a citation. Preserve its meaning for review.
  if(/^[\p{L}][\p{L}\p{N}\s.,;:'’–—%°+-]*$/u.test(value)&&!/^s\d+$/i.test(value))return '('+value+')';
  invalid=true;return '';
 }).replace(/[ \t]+([.,;])/g,'$1').trim();
 return invalid||!result?null:{text:result,ids:[...resolved]};
}
/** Deduplicate only literal normalized containment within the same document;
 * never discard different measurements merely because their embeddings are close. */
export const normalizePassage=(s:string)=>s.replace(/\s+/g,' ').trim();
export function containedPassage(a:string,b:string){const x=normalizePassage(a),y=normalizePassage(b);return x.length>=80&&y.includes(x);}
