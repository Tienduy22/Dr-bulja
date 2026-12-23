import {intentParts} from './v4-intents.ts';
import {analyzeLocale,suspectedSecret,type Intent} from './nlu.ts';
import type {DialogueState,HistoryMessage} from './types.ts';
/** Deliberately extractive: no generated memory facts, no whole transcript in prompts. */
export function collectIntents(question:string,locale:string):Intent[]{
 const main=analyzeLocale(question,locale).intent;const result=new Set<Intent>([main]);
 // Only independent clauses; never split numeric ranges or technical compound terms.
 for(const part of intentParts(question,locale)){
  const a=analyzeLocale(part,locale).intent;if(a!=='fallback'&&part.trim().length>=5)result.add(a);
 }
 return [...result].filter(x=>x!=='fallback'||result.size===1).slice(0,4);
}
export function updateMemory(prior:DialogueState,state:DialogueState,q:string,locale:string,followup:boolean):DialogueState{
 const activeIntents=collectIntents(q,locale);
 // Retain only verified customer-provided slot values; replace changed slots, reset topic on new request.
 const summary=Object.entries(state.slots??{}).map(([k,v])=>`${k}: ${v.join(', ')}`).join('; ').slice(0,700);
 return {...state,activeIntents:followup?[...new Set([...(prior.activeIntents??[]),...activeIntents])].slice(0,4):activeIntents,summary:!suspectedSecret(summary)?summary:'',turnCount:(prior.turnCount??0)+1,missingSlots:activeIntents.includes('custom_design_request')?['frequency','power','temperature','dimensions'].filter(k=>!(state.slots??{})[k]?.length):[]};
}
export function memoryHistory(history:HistoryMessage[],state:DialogueState,followup:boolean):HistoryMessage[]{
 if(!followup)return [];
 // The structured summary is supplied separately as customer data by contextualQuestion.
 return history.slice(-4).map(m=>({...m,content:m.content.slice(0,900)}));
}

/** Split only explicit, independently phrased technical/commercial questions; never bypass privacy/handoff. */
export function independentCommercialQuestion(q:string,locale:string):string|null{
 if(locale!=='en')return null;const intents=collectIntents(q,locale);if(!intents.includes('commercial_inquiry')||intents.includes('privacy_inquiry')||intents.includes('human_handoff')||/\b(?:confidential|proprietary|nda|secret|password|access token)\b/i.test(q))return null;
 const parts=q.split(/;|\n|(?<=\?)\s+|,?\s+and\s+(?:also\s+)?(?=how\b|what\b|can\b|could\b|would\b|please\b)/i).map(x=>x.trim()).filter(Boolean);if(parts.length<2||parts.length>4)return null;
 const commercial=parts.filter(p=>analyzeLocale(p,locale).intent==='commercial_inquiry'),other=parts.filter(p=>['technical_question','custom_design_request','product_lookup','product_comparison','research_inquiry','technical_calculation'].includes(analyzeLocale(p,locale).intent));
 if(commercial.length!==1||other.length!==1||parts.length!==2)return null;return other[0];
}
