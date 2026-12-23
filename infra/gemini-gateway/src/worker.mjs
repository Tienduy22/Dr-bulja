/**
 * Internal Cloudflare Service Binding Gemini gateway.
 * Must be deployed with workers_dev:false and no public routes.
 * Placement is a best-effort latency hint, not a promise about egress region.
 */
const MODEL = 'gemini-3.1-flash-lite';
const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;
const MAX_REQUEST_CHARS = 36_000;
const MAX_SYSTEM_CHARS = 6_000;
const MAX_USER_CHARS = 30_000;
const headers = {'content-type':'application/json; charset=utf-8', 'cache-control':'no-store'};

function json(value, status=200) { return new Response(JSON.stringify(value),{status,headers}); }
function statusInfo(request) {
  return {
    colo: String(request.cf?.colo ?? 'unknown').slice(0,8),
    placement: String(request.headers.get('cf-placement') ?? 'not_reported').slice(0,40),
  };
}
function sanitizedMessage(value,key) {
  return String(value??'Gemini request failed').split(key).join('[redacted]')
    .replace(/Bearer\s+\S+/gi,'[redacted]')
    .replace(/(key|token|authorization)\s*[:=]\s*[^\s,;]+/gi,'$1=[redacted]')
    .replace(/AIza[\w-]{15,}/g,'[redacted]').slice(0,220);
}
async function callGoogle(env,system,user) {
  const key=String(env.GEMINI_API_KEY??'').trim();
  if(!key) return {ok:false,status:503,error:{code:'MISSING_KEY',message:'Gateway GEMINI_API_KEY is not configured'}};
  let response;
  try {
    response = await (env.__gatewayFetch ?? fetch)(ENDPOINT,{
      method:'POST',headers:{'content-type':'application/json','x-goog-api-key':key},
      signal:AbortSignal.timeout(40_000),
      body:JSON.stringify({
        systemInstruction:{parts:[{text:system}]},
        contents:[{role:'user',parts:[{text:user}]}],
        generationConfig:{maxOutputTokens:4096,thinkingConfig:{thinkingLevel:'MINIMAL'}},
      }),
    });
  }catch(error){
    return {ok:false,status:502,error:{code:'UPSTREAM_NETWORK_ERROR',message:error?.name==='TimeoutError'?'Gemini upstream timeout':'Gemini upstream request failed'}};
  }
  let payload;
  try {payload=await response.json();}catch{payload={};}
  if(!response.ok){
    return {ok:false,status:502,error:{
      status:response.status,
      code:/^[A-Z][A-Z_0-9]{0,49}$/.test(String(payload?.error?.status??''))?String(payload.error.status):'UPSTREAM_ERROR',
      message:sanitizedMessage(payload?.error?.message??`Gemini HTTP ${response.status}`,key),
    }};
  }
  const candidate=payload.candidates?.[0];
  const text=String((candidate?.content?.parts??[])
    .filter(x=>x?.thought!==true).map(x=>x?.text??'').join('\n')).trim();
  if(!text)return {ok:false,status:502,error:{code:'EMPTY_RESPONSE',message:payload.promptFeedback?.blockReason?'Gemini blocked content':'Gemini returned an empty answer'}};
  return {ok:true,status:200,result:{text,
    inputTokens:Number(payload.usageMetadata?.promptTokenCount)||null,
    outputTokens:Number(payload.usageMetadata?.candidatesTokenCount)||null,
  }};
}

export default {
  async fetch(request,env) {
    const url=new URL(request.url);
    const diag=statusInfo(request);
    if(url.pathname==='/health'&&request.method==='GET')
      return json({ok:true,model:MODEL,placement:diag,note:'Health does not test Google API availability'});
    if(url.pathname==='/probe'&&request.method==='POST') {
      // Probe contains no website evidence, only a fixed innocuous prompt.
      const test=await callGoogle(env,'Respond with exactly OK.','Reply with OK');
      return json({ok:test.ok,model:MODEL,placement:diag,...(test.ok?{result:'generation_succeeded'}:{error:test.error})});
    }
    if(url.pathname!=='/generate'||request.method!=='POST')
      return json({error:{code:'NOT_FOUND',message:'Not found'}},404);
    const length=Number(request.headers.get('content-length')??0);
    if(length>MAX_REQUEST_CHARS)return json({error:{code:'PAYLOAD_TOO_LARGE',message:'Request too large'}},413);
    let input;
    try {
      const raw=await request.text();
      if(raw.length>MAX_REQUEST_CHARS)return json({error:{code:'PAYLOAD_TOO_LARGE',message:'Request too large'}},413);
      input=JSON.parse(raw);
    }catch{return json({error:{code:'INVALID_JSON',message:'Invalid request'}},400);}
    if(typeof input?.system!=='string'||typeof input?.user!=='string'||
       input.system.length>MAX_SYSTEM_CHARS||input.user.length>MAX_USER_CHARS||
       !input.system||!input.user)
      return json({error:{code:'INVALID_PROMPT',message:'Prompt shape or size invalid'}},400);
    const output=await callGoogle(env,input.system,input.user);
    return json({...(output.ok ? output.result : {error:output.error}), placement:diag},output.status);
  },
};
