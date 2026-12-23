/** Deterministic, conservative checks for a numeric RF claim's nearby S-parameter.
 * These are independent of the model audit and operate on the source chunks
 * CITED BY THAT CLAIM, not on a union of unrelated documents.
 */
const normalize=(s:string)=>s.replace(/\bS\s*[_ ]?\s*([1-9])\s*([1-9])\b/gi,(_m,a,b)=>`S${a}${b}`)
 .replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/\s+/g,' ').trim();
const sf=/\bS[1-9][1-9]\b/gi;
/** Only rejects explicitly attributed S-parameter names absent from nearby measurement text.
 * A mention of an S-parameter without a value is left to independent semantic audit.
 */
export function scientificAtomicIssues(statement:string,passages:string[]):string[]{
 const claim=normalize(statement),sources=passages.map(normalize),issues:string[]=[];
 const symbols=[...new Set([...claim.matchAll(sf)].map(m=>m[0].toUpperCase()))];
 const attached=[...claim.matchAll(/(?:\b\d+(?:\.\d+)?\s*(?:dB|GHz|MHz|dBm)\b[^.!?]{0,75}\b(?:for|of|at)\s+|\b(?:for|of|at)\s+)(S[1-9][1-9])\b/gi)].map(m=>m[1].toUpperCase());
 for(const sym of symbols){
  if(!sources.some(src=>new RegExp(`\\b${sym}\\b`,'i').test(src)))issues.push(`unsupported_s_parameter:${sym}`);
 }
 for(const sym of attached){
  const num=claim.match(/\b\d+(?:\.\d+)?\s*(?:dB|GHz|MHz|dBm)\b/i)?.[0];
  if(!num)continue;
  const val=num.replace(/\s+/g,'\\s*').replace('.', '\\.');
  const observed=sources.some(src=>{
   const nearby=new RegExp(`(?:${val}[^.!?;]{0,90}\\b${sym}\\b|\\b${sym}\\b[^.!?;]{0,90}${val})`,'i');
   return nearby.test(src);
  });
  if(!observed)issues.push(`unsupported_s_parameter_measurement:${sym}`);
 }
 // A source truncated at 'S' or 'S ' cannot justify filling in S11/S21/S31.
 if(attached.length&&sources.every(s=>!/[Ss][1-9][1-9]/.test(s)))issues.push('truncated_s_parameter');
 return [...new Set(issues)];
}
