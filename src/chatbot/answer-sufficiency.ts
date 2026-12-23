/** Minimal answer-sufficiency guard; avoids turning citation-valid scraps into answers.
 * This is an intent/coverage check, NOT an entailment or factuality verifier. */
export type SufficiencyIssue='orphaned_discourse_fragment'|'missing_design_considerations'|'missing_beam_shaping_mechanism'|'missing_causal_explanation';
const stripMarkers=(s:string)=>s.replace(/\[(?:\d+(?:\s*,\s*\d+)*)\]/g,'').replace(/\s+/g,' ').trim();
const designConcepts=[
 /\b(?:bandwidth|frequency|resonan(?:ce|t)|operating band)\b/i,
 /\b(?:gain|directivity|radiation|polarization|pattern|beamwidth)\b/i,
 /\b(?:efficiency|loss(?:es)?|quality factor|\bQ.factor\b)\b/i,
 /\b(?:match(?:ing|ed)?|impedance|feed(?:ing)?|return loss|VSWR)\b/i,
 /\b(?:dimension|size|length|height|weight|profile|geometry|patch)\b/i,
 /\b(?:substrate|permittivity|dielectric|material|thickness)\b/i,
 /\b(?:power handling|bias|tuning|coupling|topology|tradeoffs?|phase shift|figure.of.merit|\bFoM\b)\b/i,
];
export function answerSufficiencyIssues(question:string,answer:string,evidence:ReadonlyArray<{text:string}>=[]):SufficiencyIssue[]{
 const issues=new Set<SufficiencyIssue>();const a=stripMarkers(answer);const q=question.trim();
 const evidenceText=evidence.map(e=>e.text).join(" ");const richEvidence=designConcepts.filter(re=>re.test(evidenceText)).length>=3;
 if(/^(?:Additionally|Moreover|Furthermore|Also|However|Therefore|In addition|As a result)\b[,:]?/i.test(a))issues.add('orphaned_discourse_fragment');
 if(richEvidence&&/\b(?:considerations?|parameters?|design factors?|tradeoffs?)\b/i.test(q)){
  const concepts=designConcepts.filter(re=>re.test(a)).length;
  // Generic statements that 'optimizing is challenging' cannot answer a factors question.
  if(concepts<2)issues.add('missing_design_considerations');
 }
 if(evidenceText.length>350&&/\b(?:how|what)\b/i.test(q)&&/\b(?:shape|steer|direct|form)\b.{0,65}\b(?:beam|radiation)\b|\b(?:beam|radiation)\b.{0,65}\b(?:shape|steer|direct|form)\b/i.test(q)){
  if(!/\b(?:phase|refract(?:ion|s|ed|ing)?|focus(?:es|ed|ing)?|index gradient|dielectric gradient|wavefront|aperture|path length|constructive interference)\b/i.test(a)){
   issues.add('missing_beam_shaping_mechanism');
  }
 }
 // 'How does X reduce Y?' needs a mechanism or intervention, not an empty praise statement.
 if(evidenceText.length>350&&/^\s*how\b/i.test(q)&&/\b(?:reduc(?:e|ed|ing)|mitigat(?:e|ed|ing)|suppress|prevent)\b/i.test(q)){
  if(!/\b(?:by|through|via|because|coating|applying|deposition|coupling|filament|field|mechanism|intervention)\b/i.test(a))issues.add('missing_causal_explanation');
 }
 return [...issues];
}
