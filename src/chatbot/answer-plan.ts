/** Obligations are requirements, never external scientific assertions. */
export type AnswerIntent='mechanism'|'design_process'|'comparison'|'specifications'|'measurement'|'overview';
export type AnswerObligation={id:string;intent:AnswerIntent;need:string;required:boolean;supportingClaimIds:string[];coverage:'supported'|'partial'|'unsupported'|'uncertain'};
export type BasicFacet={id:string;need:string};
export function questionIntent(question:string):AnswerIntent{
 if(/\b(?:how does|mechanism|why|shape (?:its|the)|steer|focus|refract)\b/i.test(question))return 'mechanism';
 if(/\b(?:tradeoffs?|versus|vs\.?|compare|difference)\b/i.test(question))return 'comparison';
 if(/\b(?:designing|design considerations|design factors|approach|implement|constructed|configuration)\b/i.test(question))return 'design_process';
 if(/\b(?:measured|characteriz|experiment|temperature)\b/i.test(question))return 'measurement';
 if(/\b(?:frequency|parameters|specifications|dimensions)\b/i.test(question))return 'specifications';
 return 'overview';
}
export function questionObligations(question:string,facets:BasicFacet[]):AnswerObligation[]{
 const intent=questionIntent(question);
 // The actual question is always an essential obligation; LLM decompositions
 // are advisory, and cannot falsely assert that absent details were requested.
 return [{id:'question',intent,need:question,required:true,supportingClaimIds:[],coverage:'unsupported'},
  ...facets.slice(0,4).filter(f=>f.need.toLowerCase()!==question.toLowerCase()).map(f=>({id:f.id,intent,need:f.need,required:false,supportingClaimIds:[],coverage:'unsupported' as const}))];
}
