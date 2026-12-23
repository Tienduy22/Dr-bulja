import { readPublishedCmsArticle } from './cms-article';
import { topPageCandidates, type AnalyticsEnv, type AnalyticsQueryOptions } from './analytics';
import { rewriteForChannel, type OpenAIEnv } from './openai';
import { rewriteTestWithWorkersAI, type WorkersAIEnv } from './workers-ai';
import { publishSocial,uploadFacebookTestPhoto,publishFacebookTestPhotoPost,LinkedInImagePreparationError,type PublishEnv } from './publish';
import { bangkokDay,dedupeKey,mondayOf,previousWeek,scheduledUtc,safeError,todayRange } from './rules.mjs';

export type Env = AnalyticsEnv & OpenAIEnv & WorkersAIEnv & PublishEnv & {
 DB:D1Database;
 EMDASH_SITE_URL?:string;
 AUTOPOST_SITE_ORIGIN?:string;
};
const uid=()=>crypto.randomUUID();
const now=()=>new Date().toISOString();
function siteOrigin(env:Env) {
 const raw=env.AUTOPOST_SITE_ORIGIN||env.EMDASH_SITE_URL;
 if(!raw)throw Error('AUTOPOST_SITE_ORIGIN required');
 const url=new URL(raw); if(!['https:','http:'].includes(url.protocol)) throw Error('Invalid site origin');
 if(url.username||url.password)throw Error('Invalid site origin');
 return url.origin;
}
/** Fetches only the currently published EmDash revision from D1; never self-fetches. */
export async function readArticle(env:Env,path:string){
 return readPublishedCmsArticle(env,path,siteOrigin(env));
}
/** Only reachable, usable public articles can become AutoPost sources.
 * Analytics may contain stale paths or pages later unpublished in EmDash.
 * Checking candidates before writing any draft prevents a 404 top hit from
 * aborting a run or generating a partial selection.
 */
export async function selectReadableArticles(env:Env,start:string,end:string,options:AnalyticsQueryOptions={}){
 const candidates=await topPageCandidates(env,start,end,30,options);
 const readable:Array<{source:{path:string;views:number};article:Awaited<ReturnType<typeof readArticle>>}>=[];
 const skipped:string[]=[];
 for(const source of candidates){
  try {
   const article=await readArticle(env,source.path);
   readable.push({source,article});
   if(readable.length===2)break;
  }catch(error){
   // Only skip known unusable article responses. Do not hide auth, network,
   // quota or worker failures under a misleading "not enough URLs" error.
   const message=safeError(error);
   if(!/^(CMS article unavailable:|CMS published content missing:)/.test(message))throw error;
   skipped.push(`${source.path}: ${message}`);
  }
 }
 if(readable.length<2){
  const sample=skipped.slice(0,3).join('; ');
  throw Error(`Only ${readable.length} published CMS article(s) among ${candidates.length} Analytics candidate(s); need 2. ${sample ? 'Skipped: '+sample : 'Check live published article URLs and Analytics.'}`);
 }
 return readable;
}

export async function settings(env:Env){
 const row=await env.DB.prepare('SELECT enabled,linkedin_enabled,facebook_enabled,require_approval,linkedin_day1,linkedin_day2,facebook_day1,facebook_day2,publish_hour,updated_at FROM autopost_settings WHERE id=1').first<any>();
 if(!row)throw Error('AutoPost tables missing. Apply scripts/sql/2026-11-09-autopost.sql to D1');
 return row;
}
export async function state(env:Env){
 const config=await settings(env);
 const [jobs,posts,logs]=await Promise.all([
  env.DB.prepare('SELECT * FROM autopost_jobs ORDER BY week_start DESC LIMIT 24').all(),
  env.DB.prepare('SELECT p.*, c.page_views, c.rank AS selection_rank FROM autopost_posts p JOIN autopost_candidates c ON c.id=p.candidate_id ORDER BY p.scheduled_at DESC LIMIT 100').all(),
  env.DB.prepare('SELECT * FROM autopost_publish_logs ORDER BY created_at DESC LIMIT 70').all(),
 ]);
 const [testRuns,testDrafts]=await Promise.all([
  env.DB.prepare('SELECT * FROM autopost_test_runs ORDER BY day DESC LIMIT 12').all(),
  env.DB.prepare("SELECT d.*, f.status AS facebook_test_status, f.provider_post_id AS facebook_test_post_id, f.provider_url AS facebook_test_url, f.error AS facebook_test_error, f.approved_content AS facebook_test_approved_content, f.image_url AS facebook_test_image_url, f.facebook_photo_id AS facebook_test_photo_id, l.status AS linkedin_test_status, l.provider_post_id AS linkedin_test_post_id, l.provider_url AS linkedin_test_url, l.error AS linkedin_test_error, l.approved_content AS linkedin_test_approved_content, l.image_url AS linkedin_test_image_url, l.linkedin_image_urn AS linkedin_test_image_urn FROM autopost_test_drafts d LEFT JOIN autopost_test_facebook_publications f ON f.draft_id=d.id LEFT JOIN autopost_test_linkedin_publications l ON l.draft_id=d.id WHERE d.channel IN ('facebook','linkedin') ORDER BY d.day DESC,d.rank ASC,d.channel ASC LIMIT 80").all(),
 ]);
 return {config,jobs:jobs.results,posts:posts.results,logs:logs.results,testRuns:testRuns.results,testDrafts:testDrafts.results,credentials:{analytics:!!(env.CF_ANALYTICS_TOKEN&&env.CF_ACCOUNT_ID&&env.CF_WEB_ANALYTICS_SITE_TAG&&env.CF_ANALYTICS_HOST),openai:!!env.OPENAI_API_KEY,workersAI:typeof env.AI?.run==='function',linkedin:!!(env.LINKEDIN_ACCESS_TOKEN&&env.LINKEDIN_ORGANIZATION_ID),facebook:!!(env.FACEBOOK_PAGE_ACCESS_TOKEN&&env.FACEBOOK_PAGE_ID)},timezone:'Asia/Bangkok'};
}
export async function updateSettings(env:Env,data:any){
 const enabled=data?.enabled===true?1:0;const linkedin=data?.linkedin_enabled===true?1:0;const facebook=data?.facebook_enabled===true?1:0;const approval=data?.require_approval===false||data?.require_approval===0?0:1;
 const days=['linkedin_day1','linkedin_day2','facebook_day1','facebook_day2'].map(k=>Number(data?.[k]));
 const hour=Number(data?.publish_hour);
 if(days.some(d=>!Number.isInteger(d)||d<1||d>7)||!Number.isInteger(hour)||hour<7||hour>22)throw Error('Invalid schedule. Choose weekdays 1–7 and a publishing hour 7–22 Bangkok time.');
 if(days[0]===days[1]||days[2]===days[3])throw Error('Each channel requires two different publishing weekdays.');
 await env.DB.prepare('UPDATE autopost_settings SET enabled=?,linkedin_enabled=?,facebook_enabled=?,require_approval=?,linkedin_day1=?,linkedin_day2=?,facebook_day1=?,facebook_day2=?,publish_hour=?,updated_at=? WHERE id=1').bind(enabled,linkedin,facebook,approval,...days,hour,now()).run();
 return settings(env);
}
export async function selectWeek(env:Env, today=bangkokDay(), retryFailed=false){
 const {start,end,week}=previousWeek(today);
 const config=await settings(env);
 const id=`autopost-${week}`;
 const inserted=await env.DB.prepare("INSERT OR IGNORE INTO autopost_jobs(id,week_start,week_end,status,created_at,updated_at) VALUES (?,?,?,'selecting',?,?)").bind(id,start,end,now(),now()).run();
 if((inserted.meta?.changes||0)===0){
  const existing=await env.DB.prepare('SELECT * FROM autopost_jobs WHERE id=?').bind(id).first<any>();
  if(existing?.status==='ready')return {alreadyProcessed:true,week};
  if(existing?.status==='selecting')return {alreadyProcessing:true,week};
  if(existing?.status!=='failed'||!retryFailed)throw Error('Weekly selection failed previously; inspect logs before retrying');
  const claim=await env.DB.prepare("UPDATE autopost_jobs SET status='selecting',error=NULL,updated_at=? WHERE id=? AND status='failed'").bind(now(),id).run();
  if((claim.meta?.changes||0)!==1)return {alreadyProcessing:true,week};
 }
 try{
  const selectedArticles=await selectReadableArticles(env,start,end);
  const selected=selectedArticles.map(({source})=>source);
  for(let position=0;position<selectedArticles.length;position++){
   const {source,article}=selectedArticles[position];
   const candidateId=`${id}-candidate-${position+1}`;
   await env.DB.prepare('INSERT OR IGNORE INTO autopost_candidates(id,job_id,source_path,source_url,page_views,rank) VALUES (?,?,?,?,?,?)').bind(candidateId,id,source.path,article.url,source.views,position+1).run();
   for(const channel of ['linkedin','facebook'] as const){
    const key=dedupeKey(week,source.path,channel);
    const existingPost=await env.DB.prepare('SELECT id FROM autopost_posts WHERE dedupe_key=?').bind(key).first();
    if(existingPost)continue;
    const content=await rewriteForChannel(env,channel,article);
    const day=Number(config[`${channel}_day${position+1}`]);
    const schedule=scheduledUtc(week,channel,position,Number(config.publish_hour),day);
    const postId=uid();
    await env.DB.prepare("INSERT INTO autopost_posts(id,job_id,candidate_id,source_url,source_title,channel,ai_content,prompt_version,scheduled_at,status,dedupe_key) VALUES(?,?,?,?,?,?,?,?,?,?,?)")
      .bind(postId,id,candidateId,article.url,article.title,channel,content,'autopost-v1',schedule,config.require_approval?'draft':'scheduled',key).run();
   }
  }
  await env.DB.prepare("UPDATE autopost_jobs SET status='ready',selected_count=2,error=NULL,updated_at=? WHERE id=?").bind(now(),id).run();
  return {week,selected};
 }catch(error){
  await env.DB.prepare("UPDATE autopost_jobs SET status='failed',error=?,updated_at=? WHERE id=?").bind(safeError(error),now(),id).run();throw error;
 }
}
/** TEST ONLY: Workers AI-generated drafts; never write autopost_posts and never call publishSocial or approve.
 * Test data is held in separate D1 tables that the production scheduler never reads.
 * A single job per Bangkok calendar day prevents accidental repeated API charges.
 */
export async function testToday(env:Env,date=bangkokDay()){
 const {start,end}=todayRange(date);
 const runId=`today-${start}`;
 const inserted=await env.DB.prepare(
  "INSERT OR IGNORE INTO autopost_test_runs(id,day,status,created_at,updated_at) VALUES (?,?,'processing',?,?)"
 ).bind(runId,start,now(),now()).run();
 if((inserted.meta?.changes||0)===0){
  const existing=await env.DB.prepare('SELECT status FROM autopost_test_runs WHERE id=?').bind(runId).first<any>();
  if(existing?.status==='processing')return {alreadyProcessing:true,day:start};
  // A Facebook-only run may already be ready. Claim it and backfill ONLY the
  // missing LinkedIn drafts using the same original source URLs/ranks.
  const missing=await env.DB.prepare("SELECT COUNT(*) AS count FROM autopost_test_drafts WHERE run_id=? AND channel='linkedin'").bind(runId).first<{count:number}>();
  if(existing?.status==='ready' && Number(missing?.count)===2)return {alreadyProcessed:true,day:start};
  const claimed=await env.DB.prepare(
   "UPDATE autopost_test_runs SET status='processing',error=NULL,updated_at=? WHERE id=? AND status IN ('failed','ready')"
  ).bind(now(),runId).run();
  if((claimed.meta?.changes||0)!==1)return {alreadyProcessing:true,day:start};
 }
 try{
  const facebookRows=(await env.DB.prepare("SELECT rank,source_path,source_url,source_title,page_views FROM autopost_test_drafts WHERE run_id=? AND channel='facebook' ORDER BY rank ASC").bind(runId).all<any>()).results;
  const selectedArticles=facebookRows.length===2
   ? await Promise.all(facebookRows.map(async source=>({source:{path:source.source_path,views:source.page_views},article:await readArticle(env,source.source_path)})))
   : await selectReadableArticles(env,start,end,{liveToday:true});
  if(selectedArticles.length!==2)throw Error('Test Today requires exactly two readable source articles');
  const selected=selectedArticles.map(({source})=>source);
  for(let i=0;i<selectedArticles.length;i++){
   const {source,article}=selectedArticles[i];
   for(const channel of ['facebook','linkedin'] as const){
    const id=`${runId}-${channel}-${i+1}`;
    const present=await env.DB.prepare('SELECT id FROM autopost_test_drafts WHERE id=?').bind(id).first();
    if(present)continue;
    const content=await rewriteTestWithWorkersAI(env,channel,article);
    await env.DB.prepare(
     'INSERT OR IGNORE INTO autopost_test_drafts(id,run_id,day,rank,source_path,source_url,source_title,page_views,channel,ai_content,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)'
    ).bind(id,runId,start,i+1,source.path,article.url,article.title,source.views,channel,content,now()).run();
   }
  }
  await env.DB.prepare("UPDATE autopost_test_runs SET status='ready',selected_count=2,error=NULL,updated_at=? WHERE id=?")
   .bind(now(),runId).run();
  return {day:start,selected,drafts:4,testOnly:true,channels:['facebook','linkedin']};
 }catch(error){
  await env.DB.prepare("UPDATE autopost_test_runs SET status='failed',error=?,updated_at=? WHERE id=?")
   .bind(safeError(error),now(),runId).run();
  throw error;
 }
}

/** LinkedIn Test Today publication is isolated from Facebook and weekly Cron.
 * Never retry after a potentially successful external POST.
 */
export async function approveLinkedInTest(env:Env,id:string,content:string){
 if(!content?.trim()||content.length>2800)throw Error('LinkedIn content must be 1–2800 characters');
 const draft=await env.DB.prepare("SELECT d.id,d.source_path FROM autopost_test_drafts d JOIN autopost_test_runs r ON r.id=d.run_id WHERE d.id=? AND d.channel='linkedin' AND r.status='ready'").bind(id).first<{id:string;source_path:string}>();
 if(!draft)throw Error('Ready LinkedIn test draft not found');
 const article=await readArticle(env,draft.source_path);
 if(!article.featuredImageUrl)throw Error('Published source article has no featured image. Add one in EmDash before approval.');
 const timestamp=now();
 await env.DB.prepare("INSERT OR IGNORE INTO autopost_test_linkedin_publications(draft_id,status,approved_content,approved_at,updated_at,image_url) VALUES (?,'approved',?,?,?,?)").bind(id,content.trim(),timestamp,timestamp,article.featuredImageUrl).run();
 const updated=await env.DB.prepare("UPDATE autopost_test_linkedin_publications SET approved_content=?,approved_at=?,updated_at=?,image_url=? WHERE draft_id=? AND status='approved'").bind(content.trim(),timestamp,timestamp,article.featuredImageUrl,id).run();
 if((updated.meta?.changes||0)!==1)throw Error('This LinkedIn draft is already publishing or published; cannot reapprove');
 return {ok:true,status:'approved'};
}
export async function publishLinkedInTest(env:Env,id:string,confirmation:string){
 if(confirmation!=='PUBLISH_LINKEDIN_TEST')throw Error('Explicit LinkedIn publication confirmation required');
 if(!env.LINKEDIN_ACCESS_TOKEN||!/^[0-9]+$/.test(env.LINKEDIN_ORGANIZATION_ID||''))throw Error('LinkedIn Organization credentials missing from Worker');
 const row=await env.DB.prepare("SELECT p.status,p.approved_content,p.image_url,d.source_title FROM autopost_test_linkedin_publications p JOIN autopost_test_drafts d ON d.id=p.draft_id WHERE p.draft_id=? AND d.channel='linkedin'").bind(id).first<{status:string;approved_content:string;image_url:string|null;source_title:string}>();
 if(!row||row.status!=='approved')throw Error('Only approved LinkedIn test drafts may be published once');
 if(!row.image_url)throw Error('Approved LinkedIn featured image missing; reapprove the draft');
 const claimed=await env.DB.prepare("UPDATE autopost_test_linkedin_publications SET status='publishing',updated_at=? WHERE draft_id=? AND status='approved'").bind(now(),id).run();
 if((claimed.meta?.changes||0)!==1)throw Error('LinkedIn publication already claimed');
 try{
  const result=await publishSocial(env,'linkedin',row.approved_content,{imageUrl:row.image_url,altText:row.source_title,siteOrigin:siteOrigin(env)});
  // LinkedIn post IDs are URNs such as urn:li:share:..., not page URLs.
  const url=/^urn:li:(?:share|ugcPost):[0-9]+$/.test(result.id)
   ? `https://www.linkedin.com/feed/update/${encodeURIComponent(result.id)}/`
   : null;
  await env.DB.prepare("UPDATE autopost_test_linkedin_publications SET status='published',provider_post_id=?,provider_url=?,linkedin_image_urn=?,published_at=?,updated_at=? WHERE draft_id=? AND status='publishing'").bind(result.id,url,result.imageUrn,now(),now(),id).run();
  return {ok:true,status:'published',id:result.id,url};
 }catch(error){
  if(error instanceof LinkedInImagePreparationError){
   // Images could not be prepared, so POST /rest/posts was never called.
   // The approved content remains safe to retry after fixing media storage.
   await env.DB.prepare("UPDATE autopost_test_linkedin_publications SET status='approved',error=?,updated_at=? WHERE draft_id=? AND status='publishing'").bind(safeError(error),now(),id).run();
   throw Error(`LinkedIn image preparation failed; post was NOT created. ${safeError(error)}`);
  }
  await env.DB.prepare("UPDATE autopost_test_linkedin_publications SET status='unknown',error=?,updated_at=? WHERE draft_id=? AND status='publishing'").bind(safeError(error),now(),id).run();
  throw Error(`LinkedIn outcome uncertain; inspect Company Page before any retry. ${safeError(error)}`);
 }
}

/** Separate manual Facebook-only test approval. Does NOT alter scheduled posts or Cron.
 * The publication row is unique per draft and never automatically retried.
 */
export async function approveFacebookTest(env:Env,id:string,content:string){
 if(!content?.trim()||content.length>2800)throw Error('Facebook content must be 1–2800 characters');
 const draft=await env.DB.prepare("SELECT d.id,d.source_path FROM autopost_test_drafts d JOIN autopost_test_runs r ON r.id=d.run_id WHERE d.id=? AND d.channel='facebook' AND r.status='ready'").bind(id).first<{id:string;source_path:string}>();
 if(!draft)throw Error('Ready Facebook test draft not found');
 const article=await readArticle(env,draft.source_path);
 if(!article.featuredImageUrl)throw Error('Published source article has no featured image. Add an image in EmDash before approval.');
 const timestamp=now();
 await env.DB.prepare("INSERT OR IGNORE INTO autopost_test_facebook_publications(draft_id,status,approved_content,approved_at,updated_at,image_url) VALUES (?,'approved',?,?,?,?)").bind(id,content.trim(),timestamp,timestamp,article.featuredImageUrl).run();
 const updated=await env.DB.prepare("UPDATE autopost_test_facebook_publications SET approved_content=?,approved_at=?,updated_at=?,image_url=? WHERE draft_id=? AND status='approved'").bind(content.trim(),timestamp,timestamp,article.featuredImageUrl,id).run();
 if((updated.meta?.changes||0)!==1)throw Error('This Facebook draft has already been sent or is awaiting manual verification; cannot reapprove');
 return {ok:true,status:'approved'};
}
export async function publishFacebookTest(env:Env,id:string,confirmation:string){
 if(confirmation!=='PUBLISH_FACEBOOK_TEST')throw Error('Explicit publication confirmation required');
 if(!env.FACEBOOK_PAGE_ACCESS_TOKEN||!/^[0-9]+$/.test(env.FACEBOOK_PAGE_ID||''))throw Error('Facebook Page credentials missing from Worker');
 const draft=await env.DB.prepare("SELECT p.status,p.approved_content,p.image_url FROM autopost_test_facebook_publications p JOIN autopost_test_drafts d ON d.id=p.draft_id WHERE p.draft_id=? AND d.channel='facebook'").bind(id).first<any>();
 if(!draft||draft.status!=='approved')throw Error('Only an approved Facebook test draft can be published once');
 if(!draft.image_url)throw Error('No approved featured image; reapprove draft after adding an image in EmDash');
 const claimed=await env.DB.prepare("UPDATE autopost_test_facebook_publications SET status='publishing',updated_at=? WHERE draft_id=? AND status='approved'").bind(now(),id).run();
 if((claimed.meta?.changes||0)!==1)throw Error('Already claimed: do not publish twice');
 try{
  const photoId=await uploadFacebookTestPhoto(env,draft.image_url);
  await env.DB.prepare("UPDATE autopost_test_facebook_publications SET facebook_photo_id=?,updated_at=? WHERE draft_id=? AND status='publishing'").bind(photoId,now(),id).run();
  const result=await publishFacebookTestPhotoPost(env,draft.approved_content,photoId);
  await env.DB.prepare("UPDATE autopost_test_facebook_publications SET status='published',provider_post_id=?,provider_url=?,published_at=?,updated_at=? WHERE draft_id=? AND status='publishing'").bind(result.id,result.url,now(),now(),id).run();
  return {ok:true,status:'published',url:result.url,id:result.id};
 }catch(error){
  // Remote may have published even if the HTTP request timed out. Never auto-retry.
  await env.DB.prepare("UPDATE autopost_test_facebook_publications SET status='unknown',error=?,updated_at=? WHERE draft_id=? AND status='publishing'").bind(safeError(error),now(),id).run();
  throw Error(`Facebook outcome uncertain; inspect Page manually before any new test. ${safeError(error)}`);
 }
}

export async function approve(env:Env,id:string,content?:string){
 const post=await env.DB.prepare('SELECT status FROM autopost_posts WHERE id=?').bind(id).first<any>();
 if(!post||!['draft','failed','scheduled'].includes(post.status))throw Error('Cannot approve this post state');
 if(content!==undefined&&(!content.trim()||content.length>2800))throw Error('Invalid post content length');
 await env.DB.prepare("UPDATE autopost_posts SET status='scheduled',approval_at=?,ai_content=COALESCE(?,ai_content),last_error=NULL,updated_at=? WHERE id=?").bind(now(),content??null,now(),id).run();
 return {ok:true};
}
export async function cancelPost(env:Env,id:string){
 const result=await env.DB.prepare("UPDATE autopost_posts SET status='cancelled',updated_at=? WHERE id=? AND status IN ('draft','scheduled','failed')").bind(now(),id).run();
 return {ok:(result.meta?.changes||0)>0};
}
export async function publishDue(env:Env,limit=4){
 const config=await settings(env);if(!config.enabled)return {disabled:true};
 const posts=(await env.DB.prepare("SELECT * FROM autopost_posts WHERE status='scheduled' AND scheduled_at<=? ORDER BY scheduled_at ASC LIMIT ?").bind(now(),limit).all<any>()).results;
 let published=0,failed=0;
 for(const post of posts){
  if(!(post.channel==='linkedin'?config.linkedin_enabled:config.facebook_enabled))continue;
  if(config.require_approval&&!post.approval_at)continue;
  const lockAt=now();
  const locked=await env.DB.prepare("UPDATE autopost_posts SET status='publishing',lock_at=?,updated_at=? WHERE id=? AND status='scheduled'").bind(lockAt,lockAt,post.id).run();
  if((locked.meta?.changes||0)!==1)continue;
  try{
   const media=post.channel==='linkedin'?await (async()=>{
    const article=await readArticle(env,new URL(post.source_url).pathname);
    if(!article.featuredImageUrl)throw Error('Scheduled LinkedIn article has no published featured image');
    return {imageUrl:article.featuredImageUrl,altText:article.title,siteOrigin:siteOrigin(env)};
   })():undefined;
   const result=await publishSocial(env,post.channel,post.ai_content,media);
   await env.DB.prepare("UPDATE autopost_posts SET status='published',provider_post_id=?,provider_url=?,published_at=?,lock_at=NULL,updated_at=? WHERE id=? AND status='publishing'").bind(result.id,result.url,now(),now(),post.id).run();
   await env.DB.prepare('INSERT INTO autopost_publish_logs(id,post_id,channel,event,provider_post_id) VALUES (?,?,?,?,?)').bind(uid(),post.id,post.channel,'published',result.id).run();published++;
  }catch(error){
   // A network timeout may have published remotely; never auto-retry ambiguous failure.
   const reason=safeError(error);
   await env.DB.prepare("UPDATE autopost_posts SET status='unknown',last_error=?,retry_count=retry_count+1,lock_at=NULL,updated_at=? WHERE id=?").bind(reason,now(),post.id).run();
   await env.DB.prepare('INSERT INTO autopost_publish_logs(id,post_id,channel,event,error) VALUES (?,?,?,?,?)').bind(uid(),post.id,post.channel,'unknown_verify_manually',reason).run();failed++;
  }
 }
 return {published,needsManualVerification:failed};
}
export async function cronTick(env:Env,date=new Date()){
 const today=bangkokDay(date);const weekday=new Date(`${today}T00:00:00Z`).getUTCDay();
 const out:any={day:today};
 const config=await settings(env);
 if(!config.enabled)return {disabled:true};
 if(weekday===1){
  const current=await env.DB.prepare('SELECT status FROM autopost_jobs WHERE id=?').bind(`autopost-${mondayOf(today)}`).first<any>();
  if(!current)out.selection=await selectWeek(env,today);
 }
 out.publish=await publishDue(env);return out;
}
