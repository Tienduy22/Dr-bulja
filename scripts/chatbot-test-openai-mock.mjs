/** Offline OpenAI Responses transport for chatbot regression tests; never reaches network. */
export function openaiTestReply(reply){
 return new Response(JSON.stringify({status:'completed',output:[{type:'message',content:[{type:'output_text',text:typeof reply==='string'?reply:JSON.stringify(reply)}]}]}),{status:200,headers:{'content-type':'application/json'}});
}
export function openaiTestEnv(replies=[]){
 let count=0;
 return {OPENAI_API_KEY:'unit-test',__chatbotOpenAIFetch:async()=>openaiTestReply(replies[count++]),get calls(){return count}};
}
