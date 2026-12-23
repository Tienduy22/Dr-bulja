/** Question obligations describe the USER's request, never external facts. */
export type SimpleIntent='mechanism'|'comparison'|'list'|'role'|'count'|'specification'|'overview';
export type Obligation={id:string;need:string;kind?:SimpleIntent;required?:boolean};
export type SimplePlan={intent:SimpleIntent;obligations:Obligation[]};
export function planSimpleAnswer(question:string):SimplePlan{
 const q=question.trim();const lower=q.toLowerCase();
 const intent:SimpleIntent=/\b(?:how many|number of|count of)\b/.test(lower)?'count'
  :/\b(?:compare|difference|tradeoffs?|versus|\bvs\b)\b/.test(lower)?'comparison'
  :/\b(?:how |why |mechanism|approach|operate|work|shape|steer|reduce|extract)\b/.test(lower)?'mechanism'
  :/\b(?:which|what types|what services|available|list of)\b/.test(lower)?'list'
  :/\b(?:who is|what role|professional background|responsibilit|career|study|thesis)\b/.test(lower)?'role'
  :/\b(?:what frequency|up to what|substrate parameters|specifications|dimension)\b/.test(lower)?'specification':'overview';
 const obligations:Obligation[]=[{id:'main',need:q,kind:intent,required:true}];
 // A second interrogative clause has an independently checkable obligation.
 // A list of nouns (e.g. 'size and thickness') does not automatically prove
 // that the source lacks facts if the generator chooses one noun.
 const independent=q.match(/\band\s+((?:what|how|why|when|where|which)\b[^?]*)/i);
 if(independent&&!['count','list'].includes(intent)){
  obligations.push({id:'secondary',need:independent[1].trim(),kind:/^why\b/i.test(independent[1])?'mechanism':intent,required:true});
 }else if(/\band\s+(?:his|her|its|their|the)\s+(?:main\s+)?responsibilit/i.test(q)&&intent==='role'){
  obligations.push({id:'secondary',need:'main responsibilities',kind:'role',required:true});
 }
 return {intent,obligations};
}
