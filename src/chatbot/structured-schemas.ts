/** OpenAI Responses API JSON Schema: static, strict, no untrusted user strings in schema. */
export const synthesisSchema={
 type:'object',additionalProperties:false,required:['disposition','blocks'],
 properties:{
  disposition:{type:'string',enum:['complete','partial','unsupported']},
  blocks:{type:'array',items:{type:'object',additionalProperties:false,required:['type','items'],properties:{
   type:{type:'string',enum:['paragraph','list']},
   items:{type:'array',items:{type:'object',additionalProperties:false,required:['text','sourceIds','obligationIds'],properties:{
    text:{type:'string'},sourceIds:{type:'array',items:{type:'string'}},obligationIds:{type:'array',items:{type:'string'}}
   }}}
  }}}
 }
} as const;
export const auditSchema={
 type:'object',additionalProperties:false,required:['supported','covered','accepted','issues'],properties:{
  supported:{type:'boolean'},covered:{type:'boolean'},accepted:{type:'array',items:{type:'integer'}},issues:{type:'array',items:{type:'string'}}
 }
} as const;

/** Trial schema narrows references to machine-generated IDs, not source or user text. */
export function trialSynthesisSchema(sourceIds:string[],obligationIds:string[]){
 const ids=(values:string[])=>[...new Set(values)].filter(x=>/^[a-z][a-z0-9_]{0,90}$/i.test(x));
 const sources=ids(sourceIds),obligations=ids(obligationIds);
 if(!sources.length||!obligations.length)return synthesisSchema;
 const block=synthesisSchema.properties.blocks.items;
 const item=block.properties.items.items;
 const constrainedItem={...item,properties:{...item.properties,sourceIds:{type:'array',items:{type:'string',enum:sources}},obligationIds:{type:'array',items:{type:'string',enum:obligations}}}};
 const constrainedBlock={...block,properties:{...block.properties,items:{...block.properties.items,items:constrainedItem}}};
 return {...synthesisSchema,properties:{...synthesisSchema.properties,blocks:{...synthesisSchema.properties.blocks,items:constrainedBlock}}};
}
