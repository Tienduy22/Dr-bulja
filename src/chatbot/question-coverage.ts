/** Deterministic *question coverage* checks, separate from factual entailment.
 * These checks never make a claim true; they only identify missing answer facets.
 * They intentionally avoid case IDs, source URLs and benchmark-specific rules.
 */
const norm=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim();
const words=(s:string):string[]=>norm(s).match(/[a-z][a-z0-9-]*/g)||[];
const ignores=new Set('what how does do can could would should are is the of for an a in on at with by using to from near around their they its this that and or vs versus between which compared compare tradeoffs tradeoff approaches approach role'.split(' '));
const content=(s:string)=>words(s).filter(w=>w.length>2&&!ignores.has(w));
function overlap(a:string,b:string){const hay=new Set(content(b));const token=content(a);return token.length?token.filter(w=>hay.has(w)).length/token.length:0;}
export type CoverageCheck={missing:string[];comparisonSubjects:string[];methodQuestion:boolean;met:boolean};
export function assessQuestionCoverage(question:string,claims:string[]):CoverageCheck{
 const q=norm(question),answer=norm(claims.join(' '));
 const missing:string[]=[];
 const compare=/\b(?:tradeoffs?|differences?|comparison|compare|versus|\bvs\b)\b/.test(q);
 const match=q.match(/\bbetween\s+(.{2,65}?)\s+and\s+(.{2,65}?)(?:\s+for\s+|\s+in\s+|\s+of\s+|\?|$)/);
 const comparisonSubjects:string[]=[];
 if(compare&&match){
  const sides=[match[1],match[2]];
  for(const side of sides){
   // Prefer the specific distinguishing noun/adjective over shared domain terms.
   const tokens=content(side).filter(t=>!['type','circuit','circuits','architecture','architectures','configuration','configurations','reflection','reflective','phase','shifter','shifters','resonant'].includes(t));
   const unique=tokens.filter(t=>!content(sides[1-sides.indexOf(side)]).includes(t));
   const anchor=unique.length?unique[0]:tokens[0];
   if(anchor){comparisonSubjects.push(anchor);if(!words(answer).includes(anchor))missing.push(`comparison_subject:${anchor}`);}
  }
 }
 // Method/implementation questions cannot be answered solely by performance numbers.
 const methodQuestion=/^(?:how|what approaches|what is the approach|what method|what technique)\b/.test(q);
 if(methodQuestion&&claims.length){
  const factual=answer.replace(/\[[^\]]+\]/g,'');
  const explanatory=/\b(?:use|uses|using|by|through|via|based on|employ|transform|map|convert|extract|separat|coupl|connect|arrang|place|coat|integrat|fabricat|construct|design|implement|configur|leverag|enable|involv|consist|compris|form|made|split|switch|conductor.loaded|multilayer(?:ed)?|substrate.integrated|reduc|alter|modify|adjust|position)\w*\b/.test(factual);
  if(!explanatory)missing.push('method_or_construction_missing');
 }
 // A short claim that only supplies a metric is insufficient when asked for a method.
 if(methodQuestion&&claims.length&&/\b(?:accuracy|efficiency|insertion loss|figure.of.merit|fo[m]?|phase shift)\b/.test(answer)&&!/(?:by|through|using|via|based on|from|because|with|mapping|transform)/.test(answer)){
  if(!missing.includes('method_or_construction_missing'))missing.push('method_or_construction_missing');
 }
 return {missing:[...new Set(missing)],comparisonSubjects,methodQuestion,met:missing.length===0};
}

/** Evidence-conditioned comparison completeness. Unlike mere name checking, the
 * answer must include documented measurements for both named alternatives when
 * the retrieved passage actually presents an explicit measured comparison.
 * Does not invent missing values or require numerical details for qualitative studies.
 */
export function assessMeasuredComparison(question:string,claims:string[],sources:string[]):string[]{
 const q=norm(question);
 if(!/\b(?:compare|comparison|tradeoffs?|differences?|versus|vs)\b/.test(q))return [];
 const match=q.match(/\bbetween\s+(\w+)\s+and\s+(\w+)\b/);
 if(!match)return [];
 const subjects=[match[1],match[2]];
 const corpus=sources.join(' ').replace(/\s+/g,' ').toLowerCase();
 const answer=claims.join(' ').toLowerCase();
 // Only enforce a quantitative contrast when a *single* passage explicitly
 // reports numerical results for both variants. Avoid collecting random values
 // from unrelated designs or separate papers.
 const observed=sources.some(s=>{
  const text=s.replace(/\s+/g,' ').toLowerCase();
  return subjects.every(subject=>{
   const idx=text.search(new RegExp(`\\b${subject}\\b`));
   if(idx<0)return false;
   const window=text.slice(idx,idx+260).split(new RegExp(`\\b${subjects.find(x=>x!==subject)}\\b`))[0];
   return /\b\d+(?:\.\d+)?\s*(?:°|o\b|deg\/db|degrees?|db)/i.test(window);
  });
 });
 if(!observed)return [];
 return subjects.filter(subject=>{
  const idx=answer.search(new RegExp(`\\b${subject}\\b`));
  if(idx<0)return true;
  const window=answer.slice(idx,idx+170).split(new RegExp(`\\b${subjects.find(x=>x!==subject)}\\b`))[0];
  return !/\b\d+(?:\.\d+)?\s*(?:°|o\b|deg\/db|degrees?|db)/i.test(window);
 }).map(subject=>`missing_measured_comparison:${subject}`);
}
