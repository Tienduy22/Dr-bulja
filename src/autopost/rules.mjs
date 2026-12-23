/** Pure, deterministic rules; deliberately independent of Cloudflare and EmDash. */
export const TZ = 'Asia/Bangkok';
export const CHANNELS = ['linkedin','facebook'];
export const WEEKDAYS = { linkedin: [2,5], facebook: [3,6] }; // ISO: Tue/Fri and Wed/Sat
export function bangkokDay(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year:'numeric',month:'2-digit',day:'2-digit' }).formatToParts(date);
  const p = Object.fromEntries(parts.map(v=>[v.type,v.value]));
  return `${p.year}-${p.month}-${p.day}`;
}
export function isoWeekday(ymd) {return ((new Date(`${ymd}T00:00:00Z`).getUTCDay()+6)%7)+1;}
export function addDays(ymd, days) {const d=new Date(`${ymd}T00:00:00Z`); d.setUTCDate(d.getUTCDate()+days); return d.toISOString().slice(0,10);}
export function mondayOf(ymd) {return addDays(ymd,1-isoWeekday(ymd));}
export function previousWeek(ymd) {const start=addDays(mondayOf(ymd),-7);return { start, end:addDays(start,7), week:mondayOf(ymd) };}
export function scheduledUtc(weekMonday, channel, position, hh=9, dayOverride=null) {
  const isoDay=dayOverride??WEEKDAYS[channel]?.[position]; if (!isoDay) throw new Error('Invalid publishing slot');
  // Asia/Bangkok is UTC+7 year round. Use UTC stamp to avoid server timezone drift.
  const d=addDays(weekMonday,isoDay-1);
  return `${d}T${String(hh-7).padStart(2,'0')}:00:00.000Z`;
}
export function canonicalPath(value) {
  let parsed; try { parsed=new URL(String(value),'https://example.invalid'); } catch {return null;}
  let path=parsed.pathname.replace(/\/{2,}/g,'/');
  try {path=decodeURIComponent(path);} catch{return null;}
  if (/\/(_emdash|api|admin|cdn-cgi)\//i.test(path)||path==='/'||/[<>"']/g.test(path)) return null;
  // Dr Bulja serves scientific articles at the site root (/<article-slug>/),
  // not just under /posts/<slug>/. Keep list pages and CMS routes excluded.
  const nestedArticle = /^\/(posts|researches|patents|tutorials|solutions|workshops)\/[^/]+\/?$/i.test(path);
  const rootArticle = /^\/[a-z0-9][a-z0-9_-]*\/?$/i.test(path);
  const nonArticleRoots = new Set([
    'about','contact','researches','patents','posts','products','services',
    'tutorials','solutions','workshops','search','tags','tag','categories',
    'category','privacy-policy','privacy','terms','sitemap.xml','robots.txt',
    'favicon.ico','feed','rss','login','admin','api','_emdash',
  ]);
  if (!nestedArticle && (!rootArticle || nonArticleRoots.has(path.split('/')[1]?.toLowerCase()))) return null;
  return path.endsWith('/')?path:`${path}/`;
}
export function rankEligiblePages(records) {
  const byPath=new Map();
  for (const row of records) {
    const path=canonicalPath(row.path);
    if(!path)continue;
    const views=Number(row.views);
    if(!Number.isFinite(views)||views<=0) continue;
    byPath.set(path,(byPath.get(path)||0)+views);
  }
  return [...byPath.entries()].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).map(([path,views])=>({path,views}));
}
export function chooseTopTwo(records) {return rankEligiblePages(records).slice(0,2);}
export function dedupeKey(week,path,channel) {return `${week}|${channel}|${path}`;}
export function isPublishDue(post, nowIso) {return post.status==='scheduled' && post.scheduled_at<=nowIso;}
export function safeError(err) {return String(err instanceof Error?err.message:err).slice(0,380).replace(/(?:Bearer\s+)[^\s]+/gi,'Bearer [redacted]');}

/** Date range for a same-day test in Asia/Bangkok (UTC+07:00). No clock supplied by browser. */
export function todayRange(ymd=bangkokDay()) {
 if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd) || Number.isNaN(Date.parse(`${ymd}T00:00:00Z`))) throw Error('Invalid test date');
 return {start:ymd,end:addDays(ymd,1)};
}
