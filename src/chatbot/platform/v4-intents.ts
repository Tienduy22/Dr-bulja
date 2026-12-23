import {analyzeLocale,suspectedSecret,type Intent} from './nlu.ts';
import type {Answer,HistoryMessage,Usage} from './types.ts';
const splitters:Record<string,RegExp>={en:/[;\n]|(?<=[?])\s+|,?\s+and\s+(?:also\s+)?(?=how\b|what\b|can\b|could\b|would\b|please\b|request\b|give\b|compare\b|tell\b)/i,fr:/[;\n]|(?<=[?])\s+|,?\s+et\s+(?=quel|comment|pouvez|combien|donnez)/i,de:/[;\n]|(?<=[?])\s+|,?\s+und\s+(?=wie|was|können|welch|bitte)/i,es:/[;\n]|(?<=[?])\s+|,?\s+y\s+(?=qué|cómo|cuánto|puede|por favor)/i,ja:/[;；\n]|(?<=[？?。])\s*|また、|それから、/,ko:/[;；\n]|(?<=[?？])\s*|그리고\s+/, 'zh-cn':/[;；\n]|(?<=[？?。])\s*|另外[，,]?|此外[，,]?/};
export function intentParts(q:string,locale:string){const a=q.split(splitters[locale]??splitters.en).map(x=>x.trim()).filter(Boolean);return a.length>1&&a.length<=4?a:[q];}
export function planIntents(q:string,locale:string):{intent:Intent;question:string}[]{
 const all=intentParts(q,locale).map(question=>({question,intent:analyzeLocale(question,locale).intent}));
 // Ambiguous fragments and follow-up references must retain their shared context.
 if(all.length<2||all.some(x=>x.intent==='fallback'||analyzeLocale(x.question,locale).followup||/^(?:it|its|that|this|they|them|also|and|其|它|それ|그것)\b/i.test(x.question))||new Set(all.map(x=>x.intent)).size<2)return [{question:q,intent:analyzeLocale(q,locale).intent}];
 return all;
}
const notices:Record<string,string>={en:'For commercial terms, please request written confirmation from the company. The chatbot cannot commit to a price, contract or delivery schedule.',fr:'Pour les conditions commerciales, demandez une confirmation écrite. Le chatbot ne peut pas garantir un prix, un contrat ou un délai.',de:'Bitte lassen Sie sich Geschäftsbedingungen schriftlich bestätigen. Der Chatbot kann keine Preise, Verträge oder Liefertermine zusagen.',es:'Solicite confirmación escrita de las condiciones comerciales. El chatbot no puede comprometer precios, contratos ni plazos.',ja:'商業条件は書面でご確認ください。チャットボットは価格、契約、納期を確約できません。',ko:'상업 조건은 서면으로 확인해 주세요. 챗봇은 가격, 계약 또는 납기일을 확약할 수 없습니다.', 'zh-cn':'商业条款请向公司索取书面确认。聊天机器人无法承诺价格、合同或交付时间。'};
/** Execute independent informational intents only; never split privacy or handoff into executable actions. */
export async function generateIntentParts(q:string,locale:string,history:HistoryMessage[],usage:Usage[],generate:(q:string,h:HistoryMessage[],u:Usage[])=>Promise<Answer>):Promise<Answer|null>{
 const parts=planIntents(q,locale);if(parts.length<2||suspectedSecret(q)||parts.some(p=>['privacy_inquiry','human_handoff'].includes(p.intent)))return null;
 const responses:Answer[]=[];const deadline=Date.now()+65000;
 for(const part of parts){if(part.intent==='commercial_inquiry'){responses.push({answer:notices[locale]??notices.en,sources:[],status:'partial',topScore:0});continue;}
  if(Date.now()>deadline){responses.push({answer:'An additional part could not be checked within this request. Please ask it separately.',sources:[],status:'partial',topScore:0});break;}
  responses.push(await generate(part.question,history,usage));}
 const sources:Answer['sources']=[],answers:string[]=[];
 for(const r of responses){const ids=new Map<string,string>();for(const [i,s] of r.sources.entries()){const n=String(sources.length+1);ids.set(s.n??String(i+1),n);sources.push({...s,n});}answers.push(r.answer.replace(/\[(\d+)\]/g,(_m,n)=>ids.has(n)?`[${ids.get(n)}]`:"[unverified reference]"));}
 const status=responses.every(r=>r.status==='answered')?'answered':responses.every(r=>r.status==='no_match')?'no_match':responses.every(r=>r.status==='generation_failed')?'generation_failed':'partial';
 return {answer:answers.join('\n\n'),sources,status,topScore:Math.max(0,...responses.map(r=>r.topScore))};
}
