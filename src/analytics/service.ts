/** Cloudflare RUM dashboard. Read only; does not alter AutoPost's query strategy. */
export type AnalyticsEnv={CF_ANALYTICS_TOKEN?:string;CF_ACCOUNT_ID?:string;CF_WEB_ANALYTICS_SITE_TAG?:string;CF_ANALYTICS_HOST?:string};
export type DashboardFilters={from?:string;to?:string;host?:string};
type Row={count?:number;sum?:{visits?:number};dimensions?:Record<string,string|null>};
const GRAPHQL='https://api.cloudflare.com/client/v4/graphql';
const ISO_DATE=/^\d{4}-\d{2}-\d{2}$/;
const QUERY=`query WebDashboard($account: String!, $siteTag: String!, $start: Date!, $end: Date!, $host: String!) {
 viewer { accounts(filter: {accountTag: $account}) {
  totals: rumPageloadEventsAdaptiveGroups(limit: 1, filter:{siteTag:$siteTag,requestHost:$host,date_geq:$start,date_leq:$end}) {count sum{visits}}
  daily: rumPageloadEventsAdaptiveGroups(limit: 110,orderBy:[date_ASC],filter:{siteTag:$siteTag,requestHost:$host,date_geq:$start,date_leq:$end}) {count sum{visits} dimensions{date requestHost}}
  pages: rumPageloadEventsAdaptiveGroups(limit: 300,orderBy:[count_DESC],filter:{siteTag:$siteTag,requestHost:$host,date_geq:$start,date_leq:$end}) {count dimensions{requestHost requestPath}}
  sources: rumPageloadEventsAdaptiveGroups(limit: 100,orderBy:[count_DESC],filter:{siteTag:$siteTag,requestHost:$host,date_geq:$start,date_leq:$end}) {count dimensions{requestHost refererHost}}
  countries: rumPageloadEventsAdaptiveGroups(limit: 100,orderBy:[count_DESC],filter:{siteTag:$siteTag,requestHost:$host,date_geq:$start,date_leq:$end}) {count dimensions{requestHost countryName}}
  devices: rumPageloadEventsAdaptiveGroups(limit: 50,orderBy:[count_DESC],filter:{siteTag:$siteTag,requestHost:$host,date_geq:$start,date_leq:$end}) {count dimensions{requestHost deviceType}}
  browsers: rumPageloadEventsAdaptiveGroups(limit: 60,orderBy:[count_DESC],filter:{siteTag:$siteTag,requestHost:$host,date_geq:$start,date_leq:$end}) {count dimensions{requestHost userAgentBrowser}}
  systems: rumPageloadEventsAdaptiveGroups(limit: 60,orderBy:[count_DESC],filter:{siteTag:$siteTag,requestHost:$host,date_geq:$start,date_leq:$end}) {count dimensions{requestHost userAgentOS}}
 } }
}`;
// RUM Web Vitals schema differs across Cloudflare accounts. Isolated request
// ensures an unavailable vitals field does not prevent the traffic dashboard.
const VITALS_QUERY=`query WebVitals($account: String!, $siteTag: String!, $start: Date!, $end: Date!, $host: String!) {
 viewer { accounts(filter:{accountTag:$account}) {
  vitals:rumWebVitalsEventsAdaptiveGroups(limit:1,filter:{siteTag:$siteTag,requestHost:$host,date_geq:$start,date_leq:$end}) {
   count quantiles{largestContentfulPaintP75 interactionToNextPaintP75 cumulativeLayoutShiftP75}
  }
 } }
}`;
function dateValid(value:string){return ISO_DATE.test(value)&&!Number.isNaN(Date.parse(value+'T00:00:00Z'))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;}
function dateShift(ymd:string,days:number){const x=new Date(ymd+'T00:00:00Z');x.setUTCDate(x.getUTCDate()+days);return x.toISOString().slice(0,10);}
function normalizeHost(raw:string){let s=raw.trim().toLowerCase();try{if(s.includes('://'))s=new URL(s).hostname;}catch{}return s.replace(/\.$/,'').replace(/:\d+$/,'');}
function asNumber(x:unknown){const n=Number(x);return Number.isFinite(n)&&n>=0?n:0;}
function shortError(e:unknown){return (e instanceof Error?e.message:String(e)).slice(0,260);}
async function graph(env:AnalyticsEnv,query:string,variables:Record<string,string>){
 const response=await fetch(GRAPHQL,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${env.CF_ANALYTICS_TOKEN}`},body:JSON.stringify({query,variables})});
 if(!response.ok)throw Error(`Cloudflare GraphQL HTTP ${response.status}`);
 const data=await response.json() as any;
 if(data.errors?.length)throw Error(`GraphQL: ${data.errors.map((x:any)=>x.message).join('; ').slice(0,240)}`);
 const acct=data.data?.viewer?.accounts?.[0];if(!acct)throw Error('Analytics account not found or inaccessible');return acct;
}
function list(data:any,key:string,host:string):Row[]{const arr=data[key];return Array.isArray(arr)?arr.filter((r:Row)=>normalizeHost(String(r.dimensions?.requestHost||''))===host):[];}
function group(rows:Row[],dimension:string,limit=15){
 const m=new Map<string,number>();for(const r of rows){const label=String(r.dimensions?.[dimension]||'(unknown)').trim()||'(unknown)';m.set(label,(m.get(label)||0)+asNumber(r.count));}
 return [...m].map(([name,views])=>({name,views})).sort((a,b)=>b.views-a.views).slice(0,limit);
}
function deviceType(x:string){const v=x.toLowerCase();return v.includes('mobile')?'Mobile':v.includes('tablet')?'Tablet':v.includes('desktop')?'Desktop':x;}
function trafficType(host:string,referer:string){
 if(!referer||referer==='(unknown)'||referer==='(none)')return 'Direct / Unknown';
 if(normalizeHost(referer)===host)return 'Internal';
 if(/(^|\.)(google|bing|yahoo|duckduckgo|baidu|yandex)\./i.test(referer))return 'Search';
 if(/(^|\.)(facebook|instagram|linkedin|twitter|x|t\.co|reddit|pinterest)\./i.test(referer))return 'Social';
 return 'Referral';
}
export async function getDashboardReport(env:AnalyticsEnv,filters:DashboardFilters={}){
 if(!env.CF_ANALYTICS_TOKEN||!env.CF_ACCOUNT_ID||!env.CF_WEB_ANALYTICS_SITE_TAG||!env.CF_ANALYTICS_HOST)throw Error('Missing Cloudflare Analytics token, account ID, site tag or host');
 const today=new Date().toISOString().slice(0,10);
 const from=filters.from||dateShift(today,-29),to=filters.to||today;
 if(!dateValid(from)||!dateValid(to)||from>to)throw new Response('Invalid date range',{status:400});
 const days=(Date.parse(to+'T00:00:00Z')-Date.parse(from+'T00:00:00Z'))/86400000+1;
 if(days>90||Date.parse(to+'T00:00:00Z')>Date.now()+86400000)throw new Response('Allowed range is 1-90 days up to today',{status:400});
 const host=normalizeHost(filters.host||env.CF_ANALYTICS_HOST);
 // Only configured production host; never permit arbitrary cross-site access.
 if(host!==normalizeHost(env.CF_ANALYTICS_HOST))throw new Response('Hostname is not configured for this dashboard',{status:400});
 const vars={account:env.CF_ACCOUNT_ID,siteTag:env.CF_WEB_ANALYTICS_SITE_TAG,start:from,end:to,host};
 const [current,previous]=await Promise.all([
  graph(env,QUERY,vars),
  graph(env,QUERY,{...vars,start:dateShift(from,-days),end:dateShift(from,-1)}),
 ]);
 // Do not use account-wide `totals` when the siteTag covers multiple hostnames.
 // For this reason totals are derived by summing daily host groups; capped at 90 rows.
 const allDaily=list(current,'daily',host);
 const views=asNumber(current.totals?.[0]?.count),prevViews=asNumber(previous.totals?.[0]?.count);
 const visits=asNumber(current.totals?.[0]?.sum?.visits),prevVisits=asNumber(previous.totals?.[0]?.sum?.visits);
 const byDay=new Map<string,{date:string;views:number;visits:number}>();
 for(const row of allDaily){const date=String(row.dimensions?.date||'');if(!dateValid(date))continue;const v=byDay.get(date)||{date,views:0,visits:0};v.views+=asNumber(row.count);v.visits+=asNumber(row.sum?.visits);byDay.set(date,v);}
 const series=Array.from({length:days},(_,i)=>byDay.get(dateShift(from,i))||{date:dateShift(from,i),views:0,visits:0});
 const pagesRows=list(current,'pages',host);
 const pagesMap=new Map<string,number>();for(const r of pagesRows){const path=String(r.dimensions?.requestPath||'');if(!path)continue;pagesMap.set(path,(pagesMap.get(path)||0)+asNumber(r.count));}
 const pages=[...pagesMap].map(([path,views])=>({path,views})).sort((a,b)=>b.views-a.views).slice(0,200);
 const referrers=group(list(current,'sources',host),'refererHost',50);
 const categoryMap=new Map<string,number>();for(const r of referrers){const label=trafficType(host,r.name);categoryMap.set(label,(categoryMap.get(label)||0)+r.views);}
 const devices=group(list(current,'devices',host),'deviceType',30);
 const deviceMap=new Map<string,number>();for(const x of devices){const key=deviceType(x.name);deviceMap.set(key,(deviceMap.get(key)||0)+x.views);}
 let vitals:any={available:false,reason:'Cloudflare Web Vitals data unavailable for the configured site',lcp:null,inp:null,cls:null};
 try{const r=await graph(env,VITALS_QUERY,vars);const v=r.vitals?.[0];if(v?.quantiles){const q=v.quantiles;vitals={available:true,reason:null,lcp:q.largestContentfulPaintP75>=0?q.largestContentfulPaintP75/1000:null,inp:q.interactionToNextPaintP75>=0?q.interactionToNextPaintP75/1000:null,cls:q.cumulativeLayoutShiftP75>=0?q.cumulativeLayoutShiftP75:null};}}catch(e){vitals.reason=shortError(e);}
 return {
  meta:{from,to,days,host,siteTag:env.CF_WEB_ANALYTICS_SITE_TAG,generatedAt:new Date().toISOString(),sampled:true,warning:'Cloudflare RUM uses adaptive sampling. Breakdown lists are limited to top returned groups; counts are estimates.',vitalsWarning:vitals.reason},
  summary:{views,visits,prevViews,prevVisits,pageCount:pagesMap.size,topCountry:group(list(current,'countries',host),'countryName',1)[0]?.name||null},
  series,pages,referrers:referrers.slice(0,20),sources:[...categoryMap].map(([name,views])=>({name,views})),
  countries:group(list(current,'countries',host),'countryName',20),devices:[...deviceMap].map(([name,views])=>({name,views})),
  browsers:group(list(current,'browsers',host),'userAgentBrowser',15),systems:group(list(current,'systems',host),'userAgentOS',15),vitals,
 };
}
