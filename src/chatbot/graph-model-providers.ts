/** Staging GPT-6 Luna benchmark provider only. No fallback or public model selection. */
import {graphTestEnv,reserveCredits,budgetCap,type GuardEnv} from './abuse-guard.ts';

export const NEW_MODELS={luna:'gpt-6-luna'} as const;
export const NEW_SETTINGS={luna:{maxOutputTokens:4096,reasoningEffort:'low',timeoutMs:90000}} as const;
export type NewModel=keyof typeof NEW_MODELS;
export type ProviderEnv=GuardEnv&{__benchmarkFetch?:typeof fetch};
type Prompt={system:string;user:string};

const count=(n:unknown)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0?n:null;
function identity(model:unknown){const prefix=NEW_MODELS.luna;if(typeof model!=='string'||!(model===prefix||new RegExp('^'+prefix.replace(/\./g,'\\.')+'-(?:\\d{3}|\\d{4}-\\d{2}-\\d{2})$').test(model)))throw Error('Luna model identity mismatch');return model;}

export function parseLuna(b:any){if(b?.status!=='completed')throw Error('Luna incomplete response');const parts=b.output?.flatMap((x:any)=>x.content??[])??[];if(parts.some((x:any)=>x.type==='refusal'))throw Error('Luna refused');const answer=String(b.output_text??parts.filter((x:any)=>x.type==='output_text').map((x:any)=>x.text??'').join('\n')).trim();if(!answer)throw Error('Luna empty answer');const u=b.usage;const inputTokens=count(u?.input_tokens),outputTokens=count(u?.output_tokens),reasoningTokens=count(u?.output_tokens_details?.reasoning_tokens);return {answer,inputTokens,outputTokens,reasoningTokens,visibleOutputTokens:outputTokens!==null&&reasoningTokens!==null&&outputTokens>=reasoningTokens?outputTokens-reasoningTokens:null,cachedInputTokens:count(u?.input_tokens_details?.cached_tokens),totalTokens:count(u?.total_tokens),finishReason:b.status,actualModel:identity(b.model)};}

export function requireNewKeys(e:ProviderEnv){if(!e.OPENAI_API_KEY?.trim())throw Error('OPENAI_API_KEY missing');}

export async function callNewModel(env:ProviderEnv,key:NewModel,p:Prompt){
 const e=graphTestEnv(env);if(key!=='luna')throw Error('Unsupported benchmark model');
 if(!await reserveCredits(e,'benchmark:openai',1,budgetCap(e,'benchmark:openai')))throw Error('Model budget denied');
 const apiKey=e.OPENAI_API_KEY?.trim();if(!apiKey)throw Error('OPENAI_API_KEY missing');const max=NEW_SETTINGS.luna.maxOutputTokens;
 if(!await reserveCredits(e,'openai',Math.ceil((p.system.length+p.user.length)/3)+max,budgetCap(e,'openai')))throw Error('OpenAI budget denied');
 const r=await (e.__benchmarkFetch??fetch)('https://api.openai.com/v1/responses',{method:'POST',headers:{Authorization:`Bearer ${apiKey}`,'content-type':'application/json'},signal:AbortSignal.timeout(NEW_SETTINGS.luna.timeoutMs),body:JSON.stringify({model:NEW_MODELS.luna,store:false,instructions:p.system,input:[{role:'user',content:p.user}],max_output_tokens:max,reasoning:{effort:NEW_SETTINGS.luna.reasoningEffort}})});
 if(!r.ok)throw Error(`Luna HTTP ${r.status}`);return parseLuna(await r.json());
}
