import type {GraphEnv,GraphMode} from './graph-types.ts';
export function configuredMode(env:GraphEnv):GraphMode{return env.CHATBOT_GRAPH_MODE==='enrich'||env.CHATBOT_GRAPH_MODE==='expand'?env.CHATBOT_GRAPH_MODE:'off'}
// Cohort is a hash of an already verified session, never a client-selected mode.
export function publicGraphMode(env:GraphEnv,cohort?:number):GraphMode{
 const mode=configuredMode(env),percent=Number(env.CHATBOT_GRAPH_CANARY_PERCENT??'0');
 if(env.CHATBOT_GRAPH_APPROVED!=='1'||env.CHATBOT_SPAM_GUARD_ENABLED!=='1'||env.TURNSTILE_ENABLED!=='1'||env.CHATBOT_RAG_ARCHITECTURE!=='structured_vector_v2')return 'off';
 if(!Number.isInteger(percent)||percent<1||percent>100||cohort===undefined||!Number.isInteger(cohort)||cohort<0||cohort>=percent)return 'off';
 return mode;
}
export function graphEligible(question:string){
 // Exact enumeration, negatives, device comparisons and measurements remain V5.
 if(/\b(?:how many|count|total number|list all|every|all published|not|never|no evidence|compare|versus|vs\.?|difference|insertion loss|return loss)\b/i.test(question))return false;
 return /\b(?:which|what|find|list|identify)\b/i.test(question)&&/\b(?:research|papers?|publications?|studies|products?|technolog(?:y|ies)|materials?)\b/i.test(question)&&/\b(?:related|linked|connected|used|uses|using|study|studies|studied|research(?:ed)?|shared|associated|same)\b/i.test(question);
}
