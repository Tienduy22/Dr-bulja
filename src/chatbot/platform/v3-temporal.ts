/** Interpret point-in-time queries without inventing a date for ambiguous periods. UTC calendar. */
export type TemporalQuery={kind:'current'}|{kind:'point';date:string}|{kind:'clarify'};
export function temporalQuery(q:string,now=new Date()):TemporalQuery{
 const t=q.normalize('NFKC').toLowerCase();const marker=/(?:\bas of\b|\bon\s+(?:\d{4}-|january|february|march|april|may|june|july|august|september|october|november|december)\b|\bon\s+\d{4}-|\bat the end of\b|\b(?:last year|last month|yesterday|today|aujourd'hui|heute|hoy)\b|\bin\s+(?:19|20)\d{2}\b|\bbetween\s+(?:19|20)\d{2}|\b(?:before|after|during|since)\s+(?:19|20)\d{2}|\bau\s+\d{4}|\ben\s+\d{4}|\bim jahr\b|\bstand vom\b|\bal\s+\d{4}-|(?:\d{4}年(?:当時|の仕様|の時点|の規格|のデータ|的规格|时))|\b(?:hier|gestern|ayer)\b|(?:時点|截至|截至于|기준|년 당시|昨日|昨天|어제|今日|今天|오늘))/i;
 if(!marker.test(t))return {kind:'current'};
 const dates=[...new Set(t.match(/\b\d{4}-\d{2}-\d{2}\b/g)??[])];
 const iso=(d:Date)=>d.toISOString().slice(0,10);
 if(dates.length>1)return {kind:'clarify'};
 if(dates.length===1&&/\b(?:as of|on|au|al|stand vom)\s+\d{4}-|(?:時点|截至|기준)/i.test(t)){const d=new Date(dates[0]);if(Number.isFinite(+d)&&iso(d)===dates[0])return {kind:'point',date:dates[0]};return {kind:'clarify'};}
 const end=t.match(/\bat the end of ((?:19|20)\d{2})\b/);if(end)return {kind:'point',date:`${end[1]}-12-31`};
 if(/\b(?:yesterday|hier|gestern|ayer)\b|昨日|昨天|어제/.test(t)&&!dates.length){const d=new Date(now);d.setUTCDate(d.getUTCDate()-1);return {kind:'point',date:iso(d)};}
 if(/\b(?:today|aujourd'hui|heute|hoy)\b|今日|今天|오늘/.test(t)&&!dates.length)return {kind:'current'};
 const english=t.match(/\b(?:as of|on)\s+(january|february|march|april|may|june|july|august|september|october|november|december)\s+(\d{1,2}),?\s+(\d{4})\b/);
 if(english){const month=['january','february','march','april','may','june','july','august','september','october','november','december'].indexOf(english[1]);const d=new Date(Date.UTC(+english[3],month,+english[2]));if(d.getUTCDate()===+english[2]&&d.getUTCMonth()===month)return {kind:'point',date:iso(d)};}
 return {kind:'clarify'};
}
export const temporalClarification={answer:'Which exact date should I use (YYYY-MM-DD)? A historical period may contain more than one revision.',sources:[],status:'partial',topScore:0};
