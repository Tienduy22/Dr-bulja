/** Final answer hygiene for the document-grounded pipeline.
 * This module NEVER creates a scientific claim or adds a citation. It only
 * rejects ungrammatical / non-answer fragments before they reach the visitor.
 */
export type GroundedFinalIssue =
 | 'bibliography_fragment' | 'incomplete_clause' | 'raw_table_fragment'
 | 'promotional_fragment' | 'answer_too_thin' | 'insufficient_design_coverage';
const bibliography = /(?:\bdoi\s*:\s*10\.\d{4,9}|\b(?:issn|isbn)\s*[:\d]|\b(?:vol\.|pp\.)\s*\d|\bet\s+al\.?\b.{0,100}\b(?:journal|transactions|conference|proceedings)\b|^\s*(?:references|bibliography)\s*:)/i;
const dangling = /(?:\b(?:such as|including|for example|for instance|ranging from|from|between|and|or|with|by|of|to|the|a|an|is|are|was|were|approximately|about|up to|greater than|less than)\s*|[,;:–—-]\s*)$/i;
const heading = /^(?:electrical specifications|main features|parameter\s+value|passband insertion loss|passband return loss|low.side rejection|filter specification table)\b/i;
const promotion = /\b(?:contact us|connect with us|our services? (?:offer|provide)|world.class|unmatched|unrivaled|tailor.made|exceptional broadband|look no further)\b/i;
const stripCitation=(s:string)=>s.replace(/\[(?:\d+(?:\s*,\s*\d+)*)\]/g,'').replace(/\s+/g,' ').trim();
export function groundedFragmentIssues(text:string):GroundedFinalIssue[]{
 const s=stripCitation(text);const issues=new Set<GroundedFinalIssue>();
 if(bibliography.test(s))issues.add('bibliography_fragment');
 if(heading.test(s)||/\b(?:parameter\s+start|parameter\s+stop|original source image)\b/i.test(s))issues.add('raw_table_fragment');
 if(promotion.test(s))issues.add('promotional_fragment');
 if(dangling.test(s)||/\b(?:from|between|to|at|of)\s*-?\s*\d+(?:\.\d+)?\s*$/i.test(s)||/\b(?:such as|including|for example)\s+[\w-]{0,12}$/i.test(s))issues.add('incomplete_clause');
 return [...issues];
}
export function groundedAnswerIssues(question:string,answer:string,evidence:ReadonlyArray<{text:string}>):GroundedFinalIssue[]{
 const issues=new Set<GroundedFinalIssue>();
 const body=stripCitation(answer).replace(/Some requested aspects are not established by the cited material\.?/gi,'').trim();
 if(!body||body.split(/\s+/).length<8)issues.add('answer_too_thin');
 // Only demand multiple *grounded* concepts if the available evidence actually
 // contains several. Do not force generic engineering knowledge into an answer.
 const concepts=[/\b(?:frequency|bandwidth|passband|resonance)\b/i,/\b(?:substrate|dielectric|material|ceramic)\b/i,/\b(?:geometry|dimension|size|thickness|length|patch)\b/i,/\b(?:feed|impedance|matching|coupling)\b/i,/\b(?:loss|efficiency|gain|radiation|polarization)\b/i,/\b(?:topology|fabrication|simulation|tuning|measurement|power handling)\b/i];
 if(/\b(?:design considerations|design factors|design process|what (?:is|does|are) included|what does .*design include)\b/i.test(question)){
  const source=evidence.map(e=>e.text).join(' ');
  const available=concepts.filter(p=>p.test(source)).length;
  const answered=concepts.filter(p=>p.test(body)).length;
  if(available>=3&&answered<2)issues.add('insufficient_design_coverage');
 }
 return [...issues];
}
