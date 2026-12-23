/** Read a PUBLISHED About page live from CMS for named-career questions.
 * Do not fall back to a static/seed biography or model world knowledge. */
import {loadPublished} from './extract.ts';
import type {Env} from './shared.ts';
import type {Evidence,Retrieval} from './retrieve.ts';
import type {QuestionRoute} from './question-router.ts';

const needles:Record<string,RegExp>={
 'ArqKos':/\barqkos\b/ig,
 'Nokia Bell Laboratories':/\bnokia\b|\bbell laboratories\b/ig,
 'Tyndall National Institute':/\btyndall\b/ig,
 'University of Essex':/\bessex\b|\bph\.?d\.?\s+thesis\b/ig,
 'Dr. Senad Bulja':/\bsenad bulja\b|\bprofessional\b|\bph\.?d\b/ig,
};
function excerptAt(text:string,index:number,back=350,forward=1450){
 let start=Math.max(0,index-back),end=Math.min(text.length,index+forward);
 const prev=text.lastIndexOf('\n',start);if(prev>=start-100)start=prev+1;
 const next=text.indexOf('\n',end);if(next>=0&&next<end+100)end=next;
 return text.slice(start,end).trim();
}
export async function lookupPublishedProfile(env:Env,route:Extract<QuestionRoute,{kind:'about_lookup'}>,question=''):Promise<Retrieval|null>{
 const pages=await loadPublished(env.DB,'pages');
 const page=pages.find(e=>e.slug==='about');if(!page)return null;
 const text=String(page.text||'');const pattern=needles[route.entity];if(!pattern)return null;
 const locations=[...text.matchAll(pattern)].map(m=>m.index??0);
 if(!locations.length)return null;
 const terms=[...new Set((question.toLowerCase().match(/[a-z]{5,}/g)??[]).filter(x=>!['about','bulja','there','their','which','where','would','could'].includes(x)))];
 const scored=locations.map(index=>{
  const value=excerptAt(text,index);
  const overlap=terms.filter(t=>value.toLowerCase().includes(t)).length;
  const detail=/\b(?:job title|responsible for|responsibilities|principal scientist|senior research scientist|thesis|ph\.?d)\b/i.test(value)?2:0;
  return {index,value,score:overlap+detail};
 }).sort((a,b)=>b.score-a.score||a.index-b.index);
 const selected:typeof scored=[];
 for(const candidate of scored){
  if(selected.some(x=>Math.abs(x.index-candidate.index)<450))continue;
  selected.push(candidate);if(selected.length>=6)break;
 }
 const texts=[...new Set(selected.sort((a,b)=>a.index-b.index).map(x=>x.value).filter(x=>x.length>45))];
 if(!texts.length)return null;
 const evidence:Evidence[]=texts.map((snippet,i)=>({n:String(i+1),title:page.title||'About',url:'/about/',score:1,kind:'chunk',text:snippet}));
 return {evidence,topScore:1,threshold:0,matchedChunks:evidence.length,matchedCatalog:0,requiresChunks:true,retrievalMode:'exact_title'};
}
