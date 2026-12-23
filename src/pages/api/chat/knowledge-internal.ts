import type {APIRoute} from 'astro';
import {env} from 'cloudflare:workers';
import {answerQuestion} from '../../../chatbot/answer';
import {faqSourceCurrent,resolveFaqSource} from '../../../chatbot/platform/faq-source';
import {boundedText} from '../../../chatbot/request-body';
import {hash,type Env} from '../../../chatbot/shared';
import {loadCmsPublished} from '../../../chatbot/cms-query';
import {SUBJECTS} from '../../../chatbot/question-router';
import {exportCmsPage} from "../../../chatbot/platform/v3-cms-export";
import {liveSources} from '../../../chatbot/graph-source';
import type {Usage} from '../../../chatbot/platform/types';
export const prerender=false;
const reply=(v:unknown,status=200)=>Response.json(v,{status,headers:{'cache-control':'no-store'}});
export const POST:APIRoute=async({request})=>{
 const e=env as unknown as Env&{CHATBOT_INTERNAL_SECRET?:string;CHATBOT_PLATFORM_REMOTE?:string;EMDASH_SITE_URL?:string};
 if(e.CHATBOT_PLATFORM_REMOTE!=='1'||!e.CHATBOT_INTERNAL_SECRET||e.CHATBOT_INTERNAL_SECRET.length<32||await hash(request.headers.get('authorization')??'')!==await hash(`Bearer ${e.CHATBOT_INTERNAL_SECRET}`))return reply({error:'Not found'},404);
 try{const d=JSON.parse(await boundedText(request,24000));if(d.op==='exportPage'){const page=await exportCmsPage(e,d.collection,d.cursor);if(page.nextCursor===null){page.taxonomy=[];for(const subject of Object.values(SUBJECTS))if(subject.collection===d.collection&&'taxonomy' in subject){const entries=await loadCmsPublished(e,subject);page.taxonomy.push({taxonomy:subject.taxonomy,term:subject.term,entryIds:entries.map(x=>x.id)});}}return reply(page);}if(d.op==='faq')return reply({current:await faqSourceCurrent(e,d.url,d.binding)});
 if(d.op==='snapshot'){const b=await resolveFaqSource(e,d.url);if(!b)return reply({error:'Not current'},404);const source=(await liveSources(e,[{collection:b.collection,entry_id:b.entryId}])).get(`doc:${b.collection}:${b.entryId}`);if(!source||source.content_hash!==b.contentHash||source.revision_id!==b.revisionId)return reply({error:'Stale'},409);return reply({document:{externalId:source.id,title:source.title,url:new URL(d.url,e.EMDASH_SITE_URL??"https://drbulja.com").href,text:source.text}});}
 if(d.op!=='answer'||typeof d.question!=='string'||!d.question.trim()||d.question.length>4000||!Array.isArray(d.history)||d.history.length>8)return reply({error:'Invalid request'},400);
 const cfg=await e.DB.prepare('SELECT enabled,quality_gate_passed FROM chatbot_settings WHERE id=1').first();if(!cfg?.enabled||!cfg.quality_gate_passed)return reply({error:'Knowledge gate closed'},503);
 const scoped=Object.create(e) as Env,usage:Usage[]=[];scoped.__chatbotDeadlineMs=Date.now()+135000;scoped.__chatbotUsage=u=>usage.push(u);
 // Only trusted platform route enables the existing hybrid candidate path, if configured.
 const h=d.history.filter((m:any)=>['user','assistant'].includes(m.role)&&typeof m.content==='string').map((m:any)=>({role:m.role,content:m.content.slice(0,2000)}));
 const a=await answerQuestion(scoped,d.question,h,{pageLocale:d.locale,graphCohort:Number.isInteger(d.cohort)&&d.cohort>=0&&d.cohort<100?d.cohort:undefined});return reply({answer:{answer:a.answer,sources:a.sources,status:a.status,topScore:a.topScore},usage});
 }catch(error){console.error('[knowledge-internal] request failed',{errorType:error instanceof Error?error.name:'unknown'});return reply({error:'Knowledge service unavailable'},503)}
};
