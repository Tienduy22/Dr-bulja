import {generateIntentParts} from './v4-intents.ts';
import {collectIntents,updateMemory,memoryHistory,independentCommercialQuestion} from './v3-memory.ts';
import {analyzeLocale,nextState,contextualQuestion} from './nlu.ts';
import {quickAnswer,finishTurn,failTurn,type Turn} from './store.ts';
import type {Answer,Usage,HistoryMessage} from './types.ts';
import type {FAQSourceBinding} from './faq-source.ts';
import {calculateRF,renderRF} from '../rf-calculator.ts';
import type {Db} from '../shared.ts';
import type {BotConfig,AnswerKV} from './v2-cache.ts';
import {findCache} from './v2-cache.ts';
const handoffText='Your request for human assistance has been recorded. A live agent is not guaranteed to be available. Please use the Contact page for direct assistance; do not send confidential specifications here.';
const waitingText='This conversation is awaiting human review. Please use the Contact page for direct assistance. Start a new chat for unrelated questions.';
const contact=[{title:'Contact',url:'/contact/'}];
export async function processTurn(db:Db,turn:Turn,question:string,locale:string,generate:(q:string,history:HistoryMessage[],usage:Usage[])=>Promise<Answer>,validateFaqSource?:(url:string,binding:FAQSourceBinding)=>Promise<boolean>,options?:{config:BotConfig;embedding?:(q:string)=>Promise<number[]>;cacheKV?:AnswerKV}):Promise<Answer>{
 const started=Date.now(),usage:Usage[]=[];
 const local=options?.config.knowledge_mode==='local';const handoffNotice=local?'Your request for human assistance has been recorded. An advisor may not be immediately available. Do not share confidential details here.':handoffText;const waitNotice=local?'This conversation is awaiting human review. Start a new chat for unrelated questions.':waitingText;const contactSources=local?[]:contact;
 try{
  const a=analyzeLocale(question,locale),state=updateMemory(turn.state,nextState(turn.state,a),question,locale,a.followup);let route='rag',handoff:string|undefined;
  let result:Answer|null=null;
  if(turn.status!=='bot_active') {route='handoff_wait';result={answer:waitNotice,sources:contactSources,status:'waiting_agent',topScore:0};}
  else if(a.intent==='human_handoff'||collectIntents(question,locale).includes('human_handoff')){route='handoff';handoff='explicit_request';result={answer:handoffNotice,sources:contactSources,status:'waiting_agent',topScore:0};}
  else if(a.exactFaq&&!a.followup&&!turn.history.length&&collectIntents(question,locale).length===1){result=await quickAnswer(db,question,locale,a.intent,validateFaqSource,turn.tenantId);if(result)route='faq_exact';}
  if(!result&&options&&!a.followup&&collectIntents(question,locale).length===1){const hit=await findCache(db,options.config,question,locale,turn.history.length,options.embedding?()=>options.embedding!(question):undefined,validateFaqSource,options.cacheKV);if(hit){result=hit.answer;route=hit.route;}}
  if(!result&&locale==='en'&&!a.followup&&a.intent==='technical_calculation'&&/^(?:calculate|compute)\b/i.test(question)&&!/[?;]|\b(?:and|compare|recommend|why|explain|choose|would|could|should|thermal|trade.off)\b/i.test(question)){const calc=calculateRF(question);if(calc){route='calculator';result={answer:renderRF(calc),sources:[],status:'answered',topScore:0};}}
  if(!result&&!a.followup){const multi=await generateIntentParts(question,locale,memoryHistory(turn.history,state,a.followup),usage,generate);if(multi){result=multi;route='rag_multi_intent';}}
  if(!result){const technical=independentCommercialQuestion(question,locale);if(technical){const part=await generate(contextualQuestion(technical,a,state,locale),memoryHistory(turn.history,state,a.followup),usage);result={...part,answer:part.answer+'\n\nFor commercial terms, please request written confirmation from the company. The chatbot cannot commit to a price, contract or delivery schedule.',status:part.status==='answered'?'partial':part.status};route='rag_multi_intent';}else result=await generate(contextualQuestion(question,a,state,locale),memoryHistory(turn.history,state,a.followup),usage);}

  if(result.status==='no_match'){
   state.fallbackCount=(turn.state.fallbackCount??0)+1;
   if(state.fallbackCount>=2&&turn.status==='bot_active'){handoff='repeated_no_match';route='rag_handoff';result={...result,answer:`${result.answer}\n\n${handoffNotice}`,sources:[...result.sources,...(result.sources.some(s=>s.url==='/contact/')?[]:contactSources)],status:'waiting_agent'};}
  }else if(result.status==='answered'||result.status==='partial'){state.fallbackCount=0;}
  // Do not turn arbitrary model-mentioned codes into a verified recommendation.
  // A product reference is only a hint to be re-verified by retrieval on the next turn.
  if(result.status==='answered'||result.status==='partial')state.lastProducts=[...new Set(result.answer.match(/\bA\d{2}SNV\d+\b/gi)??[])].slice(0,5);
  await finishTurn(db,turn,result,state,route,usage,Date.now()-started,handoff);return result;
 }catch(error){try{await failTurn(db,turn.id,usage)}catch{/* pending lease expires */}throw error;}
}
