import {requestTimeout,type Env} from '../shared.ts';
import {enabled,reserveCredits,budgetCap,type GuardEnv} from '../abuse-guard.ts';
export const providers=['openai','gemini','anthropic','openrouter','deepseek'] as const;
export type ModelProvider=typeof providers[number];
export type GenerationPayload={messages:{role:string;content:string}[];max_tokens?:number;temperature?:number;jsonSchema?:{name:string;schema:object}};
export type MultiEnv=Env&{CHATBOT_MODEL_PROVIDER?:ModelProvider;CHATBOT_ANSWER_MODEL?:string;GEMINI_API_KEY?:string;ANTHROPIC_API_KEY?:string;OPENROUTER_API_KEY?:string;DEEPSEEK_API_KEY?:string;__chatbotProviderFetch?:typeof fetch;CHATBOT_ALLOWED_PROVIDERS?:string;CHATBOT_REQUIRED_PROVIDER?:ModelProvider};
export function validModel(provider:ModelProvider,model:string){return typeof model==='string'&&model.length<=(provider==='openai'?81:120)&&(provider==='openrouter'?/^[\w.-]+\/[\w.:-]+$/:/^[a-z0-9][a-z0-9._-]{1,119}$/i).test(model);}
export function providerAllowed(env:MultiEnv,provider:ModelProvider){return provider==='openai'||(env.CHATBOT_ALLOWED_PROVIDERS??'').split(',').map(x=>x.trim()).includes(provider);}
export class ProviderDiagnosticError extends Error {
 readonly diagnostic:string;
 constructor(diagnostic:string){super(diagnostic);this.diagnostic=diagnostic;}
}
const count=(n:unknown)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0?n:null;
// Only expose fixed diagnostic categories. Never return provider messages, request data, or credentials.
async function geminiErrorSuffix(res:Response):Promise<string>{
 let body:unknown;try{body=await res.json();}catch{return '_non_json_error';}
 const e=(body as {error?:{status?:unknown;message?:unknown;details?:unknown}}|null)?.error;
 if(!e||typeof e!=='object')return '_unknown_error_body';
 const status=typeof e.status==='string'?e.status:'';
 const message=typeof e.message==='string'?e.message.slice(0,4096):'';
 const reasons=Array.isArray(e.details)?e.details.slice(0,20).map(x=>x&&typeof x==='object'?(x as {reason?:unknown}).reason:undefined):[];
 if(res.status===400){
  if(reasons.includes('API_KEY_INVALID')||/api key (?:not valid|is invalid|expired)/i.test(message))return '_api_key_invalid';
  if(/user location is not supported|(?:location|region|country).{0,80}(?:not supported|unsupported)/i.test(message))return '_location_unsupported';
  if(/free tier.{0,100}(?:not available|unavailable|not supported)|(?:enable|set up|activate) billing/i.test(message))return '_free_tier_or_billing';
  if(status==='INVALID_ARGUMENT'){
   if(/response[_ ]?json[_ ]?schema|response[_ ]?schema|json schema|schema.{0,80}(?:invalid|unsupported|not supported|too complex)/i.test(message))return '_invalid_argument_schema';
   if(/thinking[_ ]?(?:config|level|budget)/i.test(message))return '_invalid_argument_thinking';
   if(/max[_ ]?output[_ ]?tokens/i.test(message))return '_invalid_argument_output_tokens';
  }
 }
 return ['RESOURCE_EXHAUSTED','INVALID_ARGUMENT','FAILED_PRECONDITION','PERMISSION_DENIED','UNAUTHENTICATED','NOT_FOUND','UNAVAILABLE','INTERNAL','DEADLINE_EXCEEDED','OUT_OF_RANGE','UNIMPLEMENTED','ABORTED','UNKNOWN','CANCELLED','ALREADY_EXISTS','DATA_LOSS'].includes(status)?'_'+status.toLowerCase():'_unknown_error_body';
}
/** Explicit provider only. No silent transfer to another AI vendor on failure. */
export async function runOtherProvider(env:MultiEnv,payload:GenerationPayload):Promise<{response:string}>{
 const provider=env.CHATBOT_MODEL_PROVIDER,model=env.CHATBOT_ANSWER_MODEL??'';if(!provider||provider==='openai'||!providers.includes(provider)||!providerAllowed(env,provider)||!validModel(provider,model))throw new ProviderDiagnosticError('generation_provider_not_permitted');
 const key=({gemini:env.GEMINI_API_KEY,anthropic:env.ANTHROPIC_API_KEY,openrouter:env.OPENROUTER_API_KEY,deepseek:env.DEEPSEEK_API_KEY})[provider];if(!key?.trim())throw new ProviderDiagnosticError(`missing_${provider}_key`);
 const sys=payload.messages.filter(x=>['system','developer'].includes(x.role)).map(x=>x.content).join('\n\n')+(payload.jsonSchema?'\nReturn valid JSON matching this schema: '+JSON.stringify(payload.jsonSchema.schema):'');
 const messages=payload.messages.filter(x=>!['system','developer'].includes(x.role)).map(x=>({role:x.role==='assistant'?'assistant':'user',content:x.content}));if(!messages.length)throw new ProviderDiagnosticError(`${provider}_missing_user_data`);
 const gemini38=provider==='gemini'&&model==='gemini-3.8-flash';
 const max=Math.max(512,Math.min(6400,Math.round(payload.max_tokens??1000)+(gemini38?2048:0)));const guard=env as GuardEnv;if(enabled(guard)&&!await reserveCredits(guard,'openai',Math.ceil((sys.length+JSON.stringify(messages).length)/3)+max,budgetCap(guard,'openai')))throw new ProviderDiagnosticError('shared_generation_budget_denied');
 let url:string,body:unknown,headers:Record<string,string>={'content-type':'application/json'};
 if(provider==='gemini'){url=`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;headers['x-goog-api-key']=key;body={systemInstruction:{parts:[{text:sys}]},contents:messages.map(x=>({role:x.role==='assistant'?'model':'user',parts:[{text:x.content}]})),generationConfig:{maxOutputTokens:max,...(payload.jsonSchema?{responseMimeType:'application/json',responseJsonSchema:payload.jsonSchema.schema}:{}),...(gemini38?{thinkingConfig:{thinkingLevel:['low','medium','high'].includes(env.CHATBOT_OPENAI_REASONING_EFFORT??'')?env.CHATBOT_OPENAI_REASONING_EFFORT!.toUpperCase():'LOW'}}:{})}};}
 else if(provider==='anthropic'){url='https://api.anthropic.com/v1/messages';headers['x-api-key']=key;headers['anthropic-version']='2023-06-01';body={model,system:sys,messages,max_tokens:max};}
 else{url=provider==='openrouter'?'https://openrouter.ai/api/v1/chat/completions':'https://api.deepseek.com/chat/completions';headers.authorization=`Bearer ${key}`;body={model,messages:[{role:'system',content:sys},...messages],max_tokens:max,stream:false,...(payload.jsonSchema?{response_format:{type:'json_object'}}:{}),...(provider==='openrouter'?{provider:{allow_fallbacks:false,data_collection:'deny'}}:{})};}
 // Older Workers compatibility dates do not support redirect:'error'.
 // Manual redirects prevent forwarding API credentials; reject 3xx below.
 const started=Date.now();let res:Response;try{const send=env.__chatbotProviderFetch??fetch;res=await send(url,{method:'POST',headers,body:JSON.stringify(body),redirect:'manual',signal:AbortSignal.timeout(requestTimeout(env,45000))});}catch(error){throw new ProviderDiagnosticError(`${provider}_${error instanceof Error&&(error.name==='TimeoutError'||error.name==='AbortError'||error.message==='Chatbot request deadline exceeded')?'timeout':'transport_error'}`);}if(res.status>=300&&res.status<400)throw new ProviderDiagnosticError(`${provider}_redirect_blocked`);if(!res.ok){const suffix=provider==='gemini'?await geminiErrorSuffix(res):'';throw new ProviderDiagnosticError(`${provider}_http_${res.status}${suffix}`);}
 let b:any;try{b=await res.json();}catch{throw new ProviderDiagnosticError(`${provider}_response_parse_error`);}if(!b||typeof b!=='object')throw new ProviderDiagnosticError(`${provider}_response_parse_error`);let text='',input:number|null=null,output:number|null=null,cached:number|null=null,reasoning:number|null=null,actual:string=model,finish=false;
 if(provider==='gemini'){const c=b.candidates?.[0];text=(c?.content?.parts??[]).filter((p:any)=>!p.thought&&typeof p.text==='string').map((p:any)=>p.text).join('\n');finish=c?.finishReason==='STOP';const u=b.usageMetadata;input=count(u?.promptTokenCount);const visible=count(u?.candidatesTokenCount);reasoning=count(u?.thoughtsTokenCount);output=visible===null?null:visible+(reasoning??0);cached=count(u?.cachedContentTokenCount);actual=b.modelVersion??model;}
 else if(provider==='anthropic'){text=(b.content??[]).filter((p:any)=>p.type==='text').map((p:any)=>p.text).join('\n');finish=b.stop_reason==='end_turn'||b.stop_reason==='stop_sequence';const u=b.usage;const base=count(u?.input_tokens);cached=count(u?.cache_read_input_tokens);input=base===null?null:base+(cached??0)+(count(u?.cache_creation_input_tokens)??0);output=count(u?.output_tokens);actual=b.model??model;}
 else{const c=b.choices?.[0];text=typeof c?.message?.content==='string'?c.message.content:'';finish=c?.finish_reason==='stop'&&!c?.message?.refusal;const u=b.usage;input=count(u?.prompt_tokens);output=count(u?.completion_tokens);cached=count(u?.prompt_tokens_details?.cached_tokens??u?.prompt_cache_hit_tokens);reasoning=count(u?.completion_tokens_details?.reasoning_tokens);actual=b.model??model;}
 env.__chatbotUsage?.({model:`${provider}:${actual}`,inputTokens:input,outputTokens:output,cachedTokens:cached,reasoningTokens:reasoning,responseId:typeof b.responseId==='string'&&provider==='gemini'?b.responseId:typeof b.id==='string'?b.id:null,latencyMs:Date.now()-started});
 if(!finish||!text.trim())throw new ProviderDiagnosticError(`${provider}_incomplete_or_empty`);if(payload.jsonSchema){try{JSON.parse(text)}catch{throw new ProviderDiagnosticError(`${provider}_invalid_json`)}}return {response:text.trim()};
}
