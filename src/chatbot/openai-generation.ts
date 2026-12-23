import {runOtherProvider,ProviderDiagnosticError,providers,type MultiEnv} from './platform/v3-models.ts';
/** Chatbot answer generation and auditing, backed by OpenAI Responses API.
 * The separate BGE-M3 embedding path intentionally continues to use Workers AI.
 */
import {ANSWER_MODEL,assertRequestTime,requestTimeout,type Env} from './shared.ts';
import {reserveCredits,budgetCap,enabled,logGuard,type GuardEnv} from './abuse-guard.ts';

type ChatMessage={role:string;content:string};
type GenerationPayload={messages:ChatMessage[];max_tokens?:number;temperature?:number;jsonSchema?:{name:string;schema:object}};
type OpenAITextPart={type?:string;text?:string;refusal?:string};
type OpenAIResponse={
 status?:string;output_text?:string;
 output?:Array<{type?:string;content?:OpenAITextPart[]}>;
 incomplete_details?:{reason?:string};
 model?:string;id?:string;usage?:{input_tokens?:number;output_tokens?:number;input_tokens_details?:{cached_tokens?:number};output_tokens_details?:{reasoning_tokens?:number}};
};

const API_URL='https://api.openai.com/v1/responses';
// Only fixed status/code labels are exposed. Never forward the provider error message.
const SAFE_PROVIDER_CODES=new Set(['insufficient_quota','rate_limit_exceeded','invalid_api_key','model_not_found','invalid_json_schema','context_length_exceeded','invalid_request_error','server_error','billing_hard_limit_reached','unsupported_parameter','invalid_value']);
class OpenAIHttpError extends Error{
 readonly status:number; readonly providerCode:string|null;
 constructor(status:number,providerCode:string|null){super(`Chatbot OpenAI request failed: HTTP ${status}`);this.status=status;this.providerCode=providerCode;}
}
export function answerModelDiagnostic(error:unknown):string{
 if(error instanceof ProviderDiagnosticError)return error.diagnostic;
 if(error instanceof OpenAIHttpError)return `openai_http_${error.status}${error.providerCode&&SAFE_PROVIDER_CODES.has(error.providerCode)?'_'+error.providerCode:''}`;
 if(error instanceof Error){
  if(error.message==='Chatbot OpenAI daily token-equivalent budget reached')return 'shared_openai_budget_denied';
  if(error.name==='TimeoutError'||error.name==='AbortError'||error.message==='Chatbot request deadline exceeded')return 'openai_timeout';
  if(error.message==='Chatbot OpenAI API key not configured (OPENAI_API_KEY)')return 'missing_openai_key';
  if(error.message==='Invalid AI Gateway configuration')return 'invalid_gateway_configuration';
  if(error.message==='Chatbot OpenAI model declined the request')return 'openai_refusal';
  if(error.message==='Chatbot OpenAI returned no text')return 'openai_empty_response';
  if(error.message.startsWith('Chatbot OpenAI response incomplete:'))return 'openai_incomplete';
  if(error.message.startsWith('Chatbot OpenAI response failed:'))return 'openai_failed_response';
  if(error instanceof SyntaxError)return 'openai_response_parse_error';
  if(error instanceof TypeError)return 'openai_transport_or_runtime_error';
 }
 return 'generation_runtime_error';
}
// GPT-4o mini supports the Responses API and strict JSON schema outputs.
// It is not a reasoning-effort model: omit `reasoning` from the request.

/** Single transport for every chatbot generation / semantic-audit call.
 * The optional fetch override is only used by local unit tests.
 */
export async function runAnswerModel(
 env:Env & {__chatbotOpenAIFetch?:typeof fetch},
 payload:GenerationPayload,
):Promise<{response:string}>{
 const routed=env as MultiEnv;const provider=routed.CHATBOT_MODEL_PROVIDER??'openai';
 // A deployment may explicitly lock generation to one provider. Never silently fall back.
 if(!providers.includes(provider)||routed.CHATBOT_REQUIRED_PROVIDER&&routed.CHATBOT_REQUIRED_PROVIDER!==provider)throw new ProviderDiagnosticError('generation_provider_mismatch');
 if(provider!=='openai'){try{assertRequestTime(env);return await runOtherProvider(routed,payload);}catch(error){if(error instanceof ProviderDiagnosticError)throw error;throw new ProviderDiagnosticError(`${provider}_${error instanceof Error&&(error.name==='TimeoutError'||error.name==='AbortError'||error.message==='Chatbot request deadline exceeded')?'timeout':'runtime_error'}`);}}
 assertRequestTime(env);
 const key=env.OPENAI_API_KEY?.trim();
 if(!key)throw new Error('Chatbot OpenAI API key not configured (OPENAI_API_KEY)');
 const messages=payload.messages??[];
 const instructions=messages.filter(m=>m.role==='system'||m.role==='developer').map(m=>m.content).join('\n\n');
 const input=messages.filter(m=>m.role!=='system'&&m.role!=='developer').map(m=>({role:m.role==='assistant'?'assistant':'user',content:String(m.content??'')}));
 if(!input.length)throw new Error('Chatbot generation requires a user message');
 // Keep sufficient output budget for JSON audits and final answers.
 const requested=Number(payload.max_tokens)||1000;
 const outputLimit=Math.max(512,Math.min(6400,Math.round(requested)));
 const configured=(env as Env&{CHATBOT_ANSWER_MODEL?:string}).CHATBOT_ANSWER_MODEL;
 const model=configured&&/^[a-z0-9][a-z0-9._-]{1,80}$/i.test(configured)?configured:ANSWER_MODEL;
 const effort=env.CHATBOT_OPENAI_REASONING_EFFORT;
 const body={
  model,
  ...(model!==ANSWER_MODEL&&effort&&['low','medium','high'].includes(effort)?{reasoning:{effort}}:{}),
  store:false,
  instructions,
  input,
  max_output_tokens:outputLimit,
  ...(payload.jsonSchema?{text:{format:{type:'json_schema',name:payload.jsonSchema.name,schema:payload.jsonSchema.schema,strict:true}}}:{}),
 };
 // Conservative daily preauthorization for each OpenAI generation/audit call.
 // The estimate includes prompt characters and full configured output budget;
 // usage is a reserved ceiling, not a claim about billed tokens.
 const guard=env as GuardEnv;
 const credits=Math.ceil((instructions.length+JSON.stringify(input).length)/3)+outputLimit;
 if(enabled(guard)&&!await reserveCredits(guard,'openai',credits,budgetCap(guard,'openai'))){
  await logGuard(guard,'openai','budget_denied');
  throw new Error('Chatbot OpenAI daily token-equivalent budget reached');
 }
 const send=env.__chatbotOpenAIFetch??fetch;
 const started=Date.now();
 const gateway=env as Env&{CHATBOT_AI_GATEWAY_ACCOUNT?:string;CHATBOT_AI_GATEWAY_ID?:string;CHATBOT_AI_GATEWAY_TOKEN?:string};
 const account=gateway.CHATBOT_AI_GATEWAY_ACCOUNT, gatewayId=gateway.CHATBOT_AI_GATEWAY_ID;
 let endpoint=API_URL;const headers:Record<string,string>={'Content-Type':'application/json',Authorization:`Bearer ${key}`};
 if(account||gatewayId){
  if(!account||!gatewayId||!/^[a-f0-9]{32}$/i.test(account)||!/^[a-z0-9_-]{1,64}$/i.test(gatewayId))throw Error('Invalid AI Gateway configuration');
  endpoint=`https://gateway.ai.cloudflare.com/v1/${account}/${gatewayId}/openai/responses`;
  // No AI-generated conversation or audit payload is eligible for shared response cache.
  headers['cf-aig-skip-cache']='true';headers['cf-aig-collect-log-payload']='false';headers['cf-aig-max-attempts']='1';
  if(gateway.CHATBOT_AI_GATEWAY_TOKEN)headers['cf-aig-authorization']=`Bearer ${gateway.CHATBOT_AI_GATEWAY_TOKEN}`;
 }
 const response=await send(endpoint,{
  method:'POST',
  headers,
  body:JSON.stringify(body),
  signal:AbortSignal.timeout(requestTimeout(env,45000)),
 });
 if(!response.ok){
  // Do not log the API key, request body, or untrusted error response text.
  let code:string|null=null;
  try{const body=await response.json() as {error?:{code?:unknown;type?:unknown}};for(const v of [body?.error?.code,body?.error?.type])if(typeof v==='string'&&SAFE_PROVIDER_CODES.has(v)){code=v;break;}}catch{/* Non-JSON error responses still preserve HTTP status. */}
  throw new OpenAIHttpError(response.status,code);
 }
 const json=await response.json() as OpenAIResponse;
 const count=(n:unknown)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0?n:null;
 env.__chatbotUsage?.({model:json.model??model,inputTokens:count(json.usage?.input_tokens),outputTokens:count(json.usage?.output_tokens),cachedTokens:count(json.usage?.input_tokens_details?.cached_tokens),reasoningTokens:count(json.usage?.output_tokens_details?.reasoning_tokens),responseId:json.id??null,latencyMs:Date.now()-started});
 assertRequestTime(env);
 // The response model is observable without logging prompts or private data.
 console.info("[Chatbot AI]",{configuredModel:model,actualModel:json.model??"unknown",responseId:json.id??"unknown",requestId:response.headers.get("x-request-id")});
 if(json.status&&json.status!=='completed'){
  throw new Error(`Chatbot OpenAI response ${json.status}: ${json.incomplete_details?.reason??'not completed'}`);
 }
 const parts=json.output?.flatMap(item=>item.content??[])??[];
 if(parts.some(item=>item.type==='refusal'||item.refusal))throw new Error('Chatbot OpenAI model declined the request');
 const text=(typeof json.output_text==='string'&&json.output_text.trim()
  ?json.output_text
  :parts.filter(item=>item.type==='output_text').map(item=>item.text??'').join('\n')).trim();
 if(!text)throw new Error('Chatbot OpenAI returned no text');
 return {response:text};
}
