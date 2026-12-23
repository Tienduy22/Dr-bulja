import React, {useCallback,useEffect,useMemo,useState} from 'react';
import './analytics.css';
type Metric={name:string;views:number};
type Row={date:string;views:number;visits:number};
type Page={path:string;views:number};
type Report={meta:{from:string;to:string;host:string;generatedAt:string;warning:string;vitalsWarning?:string};summary:{views:number;visits:number;prevViews:number;prevVisits:number;pageCount:number;topCountry:string|null};series:Row[];pages:Page[];referrers:Metric[];sources:Metric[];countries:Metric[];devices:Metric[];browsers:Metric[];systems:Metric[];vitals:{available:boolean;lcp:number|null;inp:number|null;cls:number|null;reason?:string}};
const fmt=(value:number)=>new Intl.NumberFormat('en-US').format(Math.round(value));
const pct=(now:number,prev:number)=>prev===0?'—':`${now>=prev?'+':''}${(((now-prev)/prev)*100).toFixed(1)}%`;
const today=()=>new Date().toISOString().slice(0,10);
function shift(date:string,days:number){const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10);}
function LineChart({data}: {data:Row[]}){
 const [hover,setHover]=useState<number|null>(null);
 const W=900,H=260,left=44,top=20,right=14,bottom=34;
 const max=Math.max(1,...data.map(d=>d.views));
 const x=(i:number)=>left+(data.length<=1?0:i/(data.length-1))*(W-left-right);
 const y=(value:number)=>H-bottom-value/max*(H-top-bottom);
 const points=data.map((d,i)=>`${x(i)},${y(d.views)}`).join(' ');
 return <div className="da-chart-wrap" role="img" aria-label="Page views line chart">
  <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true" preserveAspectRatio="none">
   {[0,.25,.5,.75,1].map(t=><g key={t}><line x1={left} x2={W-right} y1={y(max*t)} y2={y(max*t)} stroke="var(--da-line)" strokeDasharray="3 5"/><text x={left-9} y={y(max*t)+4} textAnchor="end" fill="var(--da-muted)" fontSize="12">{fmt(max*t)}</text></g>)}
   {points&&<><polygon points={`${left},${H-bottom} ${points} ${x(data.length-1)},${H-bottom}`} fill="var(--da-fill)"/><polyline points={points} fill="none" stroke="var(--da-accent)" strokeWidth="2.75" strokeLinejoin="round" strokeLinecap="round"/></>}
   {data.map((d,i)=><rect key={i} x={x(i)-(W-left-right)/(Math.max(1,data.length))/2} y={top} width={(W-left-right)/(Math.max(1,data.length))} height={H-top-bottom} fill="transparent" onMouseEnter={()=>setHover(i)} onMouseLeave={()=>setHover(null)}/>) }
   {hover!==null&&data[hover]&&<><line x1={x(hover)} x2={x(hover)} y1={top} y2={H-bottom} stroke="var(--da-accent)" strokeDasharray="4 4"/><circle cx={x(hover)} cy={y(data[hover].views)} r="5" fill="var(--da-accent)" stroke="white" strokeWidth="2"/></>}
   <text x={left} y={H-8} fill="var(--da-muted)" fontSize="12">{data[0]?.date??''}</text><text x={W-right} y={H-8} textAnchor="end" fill="var(--da-muted)" fontSize="12">{data.at(-1)?.date??''}</text>
  </svg>
  {hover!==null&&data[hover]&&<div className="da-graph-tooltip">{data[hover].date} · {fmt(data[hover].views)} views · {fmt(data[hover].visits)} visits</div>}
 </div>;
}
function Bars({items,limit=8}:{items:Metric[];limit?:number}){
 const data=items.slice(0,limit),max=Math.max(1,...data.map(x=>x.views));
 return data.length?<div className="da-bars">{data.map(x=><div className="da-bar-row" key={x.name} title={`${x.name}: ${fmt(x.views)} views`}><div className="da-bar-top"><span>{x.name}</span><strong>{fmt(x.views)}</strong></div><div className="da-bar-track"><div className="da-bar-fill" style={{width:`${x.views/max*100}%`}}/></div></div>)}</div>:<Empty/>;
}
function Donut({items}:{items:Metric[]}){
 const total=items.reduce((s,x)=>s+x.views,0),data=items.slice(0,6);
 if(!total)return <Empty/>;
 let start=0;const colors=['#2563eb','#14b8a6','#f59e0b','#8b5cf6','#ec4899','#64748b'];
 const segments=data.map((d,i)=>{const end=start+d.views/total*100;const seg=`${colors[i]} ${start}% ${end}%`;start=end;return seg;});
 if(start<100)segments.push(`#cbd5e1 ${start}% 100%`);
 return <div className="da-donut-row"><div className="da-donut" style={{background:`conic-gradient(${segments.join(',')})`}}><div className="da-donut-hole"><strong>{fmt(total)}</strong><small>views</small></div></div><div className="da-legend">{data.map((x,i)=><div key={x.name}><i style={{background:colors[i]}}/><span>{x.name}</span><b>{Math.round(x.views/total*100)}%</b></div>)}</div></div>;
}
function Empty(){return <div className="da-empty">No data available for the selected period.</div>}
function Panel({title,subtitle,children,extra}:{title:string;subtitle?:string;children:React.ReactNode;extra?:React.ReactNode}){return <section className="da-panel"><div className="da-panel-heading"><div><h2>{title}</h2>{subtitle&&<p>{subtitle}</p>}</div>{extra}</div>{children}</section>}
function MetricCard({name,value,change,description}:{name:string;value:string;change?:string;description?:string}){return <div className="da-stat"><div className="da-stat-name">{name}</div><strong>{value}</strong><div className="da-stat-foot">{change&&<span className={change.startsWith('-')?'da-down':'da-up'}>{change}</span>}{description||'vs previous period'}</div></div>}
function csvDownload(rows:(string|number)[][],filename:string){const csv=rows.map(r=>r.map(x=>`"${String(x).replace(/"/g,'""')}"`).join(',')).join('\r\n');const blob=new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=filename;a.click();URL.revokeObjectURL(url);}
export function OverviewPage(){
 const [period,setPeriod]=useState('30'),[from,setFrom]=useState(shift(today(),-29)),[to,setTo]=useState(today());
 const [report,setReport]=useState<Report|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[search,setSearch]=useState(''),[sort,setSort]=useState<'views'|'path'>('views'),[count,setCount]=useState(15);
 const load=useCallback(async()=>{
  setBusy(true);setError('');
  try{const params=new URLSearchParams({from,to});const response=await fetch('/_emdash/api/plugins/drbulja-analytics/dashboard?'+params,{credentials:'same-origin',headers:{'X-EmDash-Request':'1'}});const result=await response.json();
  if(!response.ok||result.success===false)throw Error(typeof result.error==='string'?result.error:(result.error?.message||`HTTP ${response.status}`));
  const data=result.data??result;if(!data?.series||!data?.summary)throw Error('Analytics API response missing report data');setReport(data);
  }catch(e){setError(e instanceof Error?e.message:String(e));}finally{setBusy(false);}
 },[from,to]);
 useEffect(()=>{void load()},[load]);
 const selectPeriod=(value:string)=>{setPeriod(value);if(value!=='custom'){setTo(today());setFrom(shift(today(),1-Number(value)))}};
 const pages=useMemo(()=>{const rows=(report?.pages||[]).filter(p=>p.path.toLowerCase().includes(search.toLowerCase()));return rows.sort((a,b)=>sort==='views'?b.views-a.views:a.path.localeCompare(b.path));},[report,search,sort]);
 return <main className="da-main">
  <header className="da-head"><div><div className="da-eyebrow">DR BULJA / INSIGHTS</div><h1>Website Analytics</h1><p>Audience and research-content performance, powered by Cloudflare Web Analytics.</p></div><button type="button" className="da-btn" onClick={()=>void load()} disabled={busy}>{busy?'Refreshing…':'↻ Refresh data'}</button></header>
  <div className="da-filter"><div className="da-presets" aria-label="Date range">{['1','7','30','90','custom'].map(v=><button type="button" className={period===v?'active':''} onClick={()=>selectPeriod(v)} key={v}>{v==='1'?'Today':v==='custom'?'Custom':`Last ${v} days`}</button>)}</div><div className="da-dates"><label>From <input aria-label="Start date" type="date" value={from} max={to} onChange={e=>{setPeriod('custom');setFrom(e.target.value)}}/></label><label>To <input aria-label="End date" type="date" value={to} min={from} max={today()} onChange={e=>{setPeriod('custom');setTo(e.target.value)}}/></label></div></div>
  {error&&<div className="da-error" role="alert"><strong>Unable to load Cloudflare Analytics.</strong><p>{error}</p><button className="da-btn" onClick={()=>void load()}>Retry</button></div>}
  {!report&&busy&&<div className="da-loading">Loading real Cloudflare analytics data…</div>}
  {report&&<>
   <div className="da-meta"><span>● {report.meta.host}</span><span>{report.meta.from} – {report.meta.to}</span><span>Updated {new Date(report.meta.generatedAt).toLocaleString('en-GB')}</span></div>
   <div className="da-stats"><MetricCard name="Page views" value={fmt(report.summary.views)} change={pct(report.summary.views,report.summary.prevViews)}/><MetricCard name="Visits" value={fmt(report.summary.visits)} change={pct(report.summary.visits,report.summary.prevVisits)}/><MetricCard name="Tracked pages" value={fmt(report.summary.pageCount)} description="In top returned path groups"/><MetricCard name="Leading country" value={report.summary.topCountry||'—'} description="By page views"/></div>
   <Panel title="Traffic overview" subtitle="Daily page views and visits · Cloudflare RUM" extra={<span className="da-chip">{report.series.length} days</span>}><LineChart data={report.series}/><div className="da-inline-note"><span className="da-dot"/>Page views <span className="da-dot da-dot-teal"/>Visits are available in the hover tooltip</div></Panel>
   <Panel title="Top performing content" subtitle="Most-read research pages and URLs" extra={<button className="da-btn da-btn-small" onClick={()=>csvDownload([['Path','Views'],...pages.map(x=>[x.path,x.views])],`drbulja-pages-${from}-${to}.csv`)}>↓ Export CSV</button>}><div className="da-tabletools"><input aria-label="Search pages" placeholder="Search article path…" value={search} onChange={e=>{setSearch(e.target.value);setCount(15)}}/><select value={sort} aria-label="Sort articles" onChange={e=>setSort(e.target.value as 'views'|'path')}><option value="views">Most views</option><option value="path">Path A–Z</option></select></div><div className="da-table-scroll"><table><thead><tr><th>Page / Research URL</th><th>Views</th><th></th></tr></thead><tbody>{pages.slice(0,count).map((p,i)=><tr key={p.path}><td><span className="da-row-id">{i+1}.</span> <span className="da-path">{p.path}</span></td><td className="da-num">{fmt(p.views)}</td><td><a href={`https://${report.meta.host}${p.path.startsWith('/')?p.path:'/'+p.path}`} target="_blank" rel="noopener noreferrer" aria-label="Open research article">↗</a></td></tr>)}</tbody></table>{!pages.length&&<Empty/>}</div>{pages.length>count&&<button className="da-more" onClick={()=>setCount(c=>c+15)}>Show more ({pages.length-count} remaining)</button>}</Panel>
   <div className="da-grid"><Panel title="Traffic sources" subtitle="Estimated acquisition categories based on referrer host"><Donut items={report.sources}/></Panel><Panel title="Devices" subtitle="Distribution of page views by device"><Donut items={report.devices}/></Panel></div>
   <div className="da-grid"><Panel title="Countries" subtitle="Where readers access the website"><Bars items={report.countries}/></Panel><Panel title="Top referrers" subtitle="External domains and direct traffic"><Bars items={report.referrers}/></Panel></div>
   <div className="da-grid"><Panel title="Browsers" subtitle="Browsers used by visitors"><Bars items={report.browsers}/></Panel><Panel title="Operating systems" subtitle="Platform distribution"><Bars items={report.systems}/></Panel></div>
   <Panel title="Core Web Vitals" subtitle="Field performance at the 75th percentile (p75)"><div className="da-vitals"><MetricCard name="Largest Contentful Paint" value={report.vitals.lcp===null?'N/A':`${Math.round(report.vitals.lcp)} ms`} description="LCP · p75"/><MetricCard name="Interaction to Next Paint" value={report.vitals.inp===null?'N/A':`${Math.round(report.vitals.inp)} ms`} description="INP · p75"/><MetricCard name="Cumulative Layout Shift" value={report.vitals.cls===null?'N/A':String(report.vitals.cls.toFixed(3))} description="CLS · p75"/></div>{!report.vitals.available&&<div className="da-note">Core Web Vitals are not available with the current API response. Traffic statistics remain operational. {report.vitals.reason&&<span title={report.vitals.reason}>View diagnostics in Worker logs or API response.</span>}</div>}</Panel>
   <footer className="da-footer">Cloudflare RUM · {report.meta.warning} Dashboard data is read-only and does not affect AutoPost or the public website.</footer>
  </>}
 </main>;
}
export const pages={'/overview':OverviewPage};
