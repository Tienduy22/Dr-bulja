import { rankEligiblePages } from './rules.mjs';
export type AnalyticsEnv={ CF_ANALYTICS_TOKEN?:string; CF_ACCOUNT_ID?:string; CF_WEB_ANALYTICS_SITE_TAG?:string; CF_ANALYTICS_HOST?:string };
// Match the GraphQL query which was verified manually against Dr Bulja Web Analytics.
// Restrict response size so adaptive queries do not request unneeded groups.
const QUERY=`query ($account: String!, $start: Time!, $end: Time!, $siteTag: String!) {
 viewer { accounts(filter: {accountTag:$account}) {
  pages: rumPageloadEventsAdaptiveGroups(limit:100,orderBy:[count_DESC],filter:{siteTag:$siteTag,datetime_geq:$start,datetime_lt:$end}) {
    count dimensions {requestPath requestHost}
  }
 } }
}`;
export type AnalyticsDiagnostic = {
 start:string; endExclusive:string; startUtc:string; endUtc:string;
 configuredHost:string; graphQlRows:number; hostMatches:number; eligiblePaths:number;
 candidateCount:number; totalMatchedViews:number;
 distinctHosts:string[]; samplePaths:{path:string;views:number}[];
 candidates:{path:string;views:number}[];
};
function utcBoundary(day:string){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(`${day}T00:00:00Z`)))throw Error('Invalid analytics day');
 return new Date(Date.parse(`${day}T00:00:00Z`)-7*3600_000).toISOString();
}
function normalizeHost(value:unknown){
 let host=String(value??'').trim().toLowerCase();
 try{if(host.includes('://')) host=new URL(host).host;}catch{/* preserve raw value for diagnostics */}
 return host.replace(/\.$/,'').replace(/:443$/,'').replace(/:80$/,'');
}
function safePaths(rows:any[]){return rows.slice(0,6).map(r=>({path:String(r?.dimensions?.requestPath??'').slice(0,160),views:Number(r?.count)||0}));}

// Cloudflare RUM uses adaptive sampling. For low-volume sites, a single
// 24-hour query may return a few expanded samples (e.g. 3 rows × 10 views)
// and omit article paths entirely. Re-query shorter non-overlapping windows
// instead of modifying the content URL rules or fabricating view counts.
// The same window partitioning applies to the scheduled weekly selection.
function windowsBetween(startIso:string,endIso:string,hours:number){
 const from=Date.parse(startIso), to=Date.parse(endIso), step=hours*3600_000;
 const windows:Array<[string,string]>=[];
 for(let t=from;t<to;t+=step)windows.push([new Date(t).toISOString(),new Date(Math.min(t+step,to)).toISOString()]);
 return windows;
}
function mergeGroups(groups:any[][]){
 const merged=new Map<string,{count:number;dimensions:{requestPath:string;requestHost:string}}>();
 for(const group of groups)for(const item of group){
  const requestPath=String(item?.dimensions?.requestPath??'');
  const requestHost=normalizeHost(item?.dimensions?.requestHost);
  if(!requestPath||!requestHost)continue;
  const count=Number(item?.count)||0;
  const key=`${requestHost}\n${requestPath}`;
  const existing=merged.get(key);
  if(existing)existing.count+=count;
  else merged.set(key,{count,dimensions:{requestHost,requestPath}});
 }
 return [...merged.values()].sort((a,b)=>b.count-a.count||a.dimensions.requestPath.localeCompare(b.dimensions.requestPath));
}
export type AnalyticsQueryOptions = { liveToday?:boolean; nowMs?:number };
export async function diagnoseAnalytics(env:AnalyticsEnv,start:string,endExclusive:string,maxCandidates=30,options:AnalyticsQueryOptions={}):Promise<AnalyticsDiagnostic & {queryStrategy:string;queryRequests:number;sampleWarning:string|null}>{
 if(!env.CF_ANALYTICS_TOKEN||!env.CF_ACCOUNT_ID||!env.CF_WEB_ANALYTICS_SITE_TAG||!env.CF_ANALYTICS_HOST)throw Error('Cloudflare Analytics token, account, site tag and hostname are required');
 const startUtc=utcBoundary(start);
 // Live Today must never query time that has not happened yet.
 // Production weekly selection deliberately keeps its fixed historical range.
 const requestedEndMs=Date.parse(utcBoundary(endExclusive));
 const todayEndMs=options.liveToday ? Math.min(requestedEndMs,options.nowMs??Date.now()) : requestedEndMs;
 const endUtc=new Date(Math.max(Date.parse(startUtc),todayEndMs)).toISOString();
 const configuredHost=normalizeHost(env.CF_ANALYTICS_HOST);
 let queryRequests=0;
 async function query(from:string,to:string){
  queryRequests++;
  const response=await fetch('https://api.cloudflare.com/client/v4/graphql',{
   method:'POST',headers:{Authorization:`Bearer ${env.CF_ANALYTICS_TOKEN}`,'Content-Type':'application/json'},
   body:JSON.stringify({query:QUERY,variables:{account:env.CF_ACCOUNT_ID,start:from,end:to,siteTag:env.CF_WEB_ANALYTICS_SITE_TAG}})
  });
  if(!response.ok)throw Error(`Cloudflare Analytics HTTP ${response.status}`);
  const json=await response.json() as any;
  if(json.errors?.length)throw Error(`Cloudflare Analytics GraphQL: ${String(json.errors[0]?.message||'unknown error').slice(0,220)}`);
  const rows=json.data?.viewer?.accounts?.[0]?.pages;
  if(!Array.isArray(rows))throw Error('Cloudflare Analytics returned no page groups (check account ID and site tag)');
  return rows;
 }
 async function partitioned(hours:number){
  const windows=windowsBetween(startUtc,endUtc,hours);
  // Limit concurrency to avoid bursts or Cloudflare query rate limits.
  const parts:any[][]=[];
  for(let i=0;i<windows.length;i+=3){
   const batch=await Promise.all(windows.slice(i,i+3).map(([a,b])=>query(a,b)));
   parts.push(...batch);
  }
  return mergeGroups(parts);
 }
 let queryStrategy='full-range';
 let rows:any[]=[];
 let matched:any[]=[];
 let ranked:{path:string;views:number}[]=[];
 const update=(incoming:any[])=>{
  rows=incoming;
  matched=rows.filter((r:any)=>normalizeHost(r?.dimensions?.requestHost)===configuredHost);
  ranked=rankEligiblePages(matched.map((r:any)=>({path:r?.dimensions?.requestPath,views:r?.count})));
 };
 // A live day can be only a few minutes old. Querying future hours is
 // unnecessary, and Cloudflare's adaptive dataset can omit low-volume paths.
 if(Date.parse(endUtc)>Date.parse(startUtc)){
  update(await query(startUtc,endUtc));
  if(ranked.length<2){
   if(options.liveToday){
    // Query 1-hour completed/partial windows first; preserve full day coverage.
    update(await partitioned(1));
    queryStrategy='1h-windows';
    if(ranked.length<2){
     // Use verified 15-minute windows for the recent part of today.
     // Older hours remain on the 1-hour resolution, limiting API requests.
     const cutoffMs=Math.max(Date.parse(startUtc),Date.parse(endUtc)-6*3600_000);
     const cutoff=new Date(cutoffMs).toISOString();
     const prior=windowsBetween(startUtc,cutoff,1);
     const recent=windowsBetween(cutoff,endUtc,0.25);
     const windows=[...prior,...recent];
     const parts:any[][]=[];
     for(let i=0;i<windows.length;i+=3){
      const batch=await Promise.all(windows.slice(i,i+3).map(([a,b])=>query(a,b)));
      parts.push(...batch);
     }
     update(mergeGroups(parts));
     queryStrategy='15m-recent-windows';
    }
   }else{
    // Keep existing historical/weekly strategy exactly as before.
    const durationHours=(Date.parse(endUtc)-Date.parse(startUtc))/3600_000;
    const coarseHours=durationHours>24?24:6;
    update(await partitioned(coarseHours));
    queryStrategy=`${coarseHours}h-windows`;
    if(ranked.length<2){
     const fineHours=durationHours>24?6:1;
     update(await partitioned(fineHours));
     queryStrategy=`${fineHours}h-windows`;
    }
   }
  }
 }
 const distinctHosts=[...new Set(rows.map((r:any)=>normalizeHost(r?.dimensions?.requestHost)).filter(Boolean))].slice(0,8);
 const candidates=ranked.slice(0,Math.min(100,Math.max(2,maxCandidates)));
 const diagnostics={start,endExclusive,startUtc,endUtc,configuredHost,graphQlRows:rows.length,hostMatches:matched.length,
  eligiblePaths:ranked.length,candidateCount:candidates.length,totalMatchedViews:matched.reduce((s:number,r:any)=>s+(Number(r?.count)||0),0),
  distinctHosts,samplePaths:safePaths(matched),candidates,queryStrategy,queryRequests,
  sampleWarning:queryStrategy==='full-range'?null:'Cloudflare RUM can sample low-volume paths. Shorter, non-overlapping windows were used; counts may still be estimates.'};
 console.info('[drbulja-autopost] analytics diagnostics',JSON.stringify({start,endExclusive,queryStrategy,queryRequests,graphQlRows:diagnostics.graphQlRows,hostMatches:diagnostics.hostMatches,eligiblePaths:diagnostics.eligiblePaths,candidateCount:diagnostics.candidateCount}));
 return diagnostics;
}
export async function topPageCandidates(env:AnalyticsEnv,start:string,endExclusive:string,maxCandidates=30,options:AnalyticsQueryOptions={}){
 const result=await diagnoseAnalytics(env,start,endExclusive,maxCandidates,options);
 if(!result.candidates.length){
  throw Error(`Analytics found 0 eligible articles: GraphQL rows=${result.graphQlRows}; hostname matches=${result.hostMatches}; eligible paths=${result.eligiblePaths}; configured host=${result.configuredHost}; returned hosts=${result.distinctHosts.join(',')||'(none)'}; window=${result.startUtc}..${result.endUtc}`);
 }
 return result.candidates;
}
export async function topPages(env:AnalyticsEnv,start:string,endExclusive:string){return (await topPageCandidates(env,start,endExclusive,2)).slice(0,2);}
