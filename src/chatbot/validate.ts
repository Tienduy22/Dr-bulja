import type {Evidence} from './retrieve.ts';
export function sanitizeAnswer(text:string,evidence:Evidence[]){
 const clean=text.replace(/https?:\/\/\S+/gi,'').replace(/<[^>]+>/g,'').trim();const allow=new Set(evidence.map(e=>e.n));
 const cited=Array.from(clean.matchAll(/\[(C?\d+)\]/g)).map(m=>m[1]);
 if(!cited.length||cited.some(n=>!allow.has(n)))return null;
 const used=[...new Set(cited)];return {answer:clean,sources:used.map(n=>{const e=evidence.find(x=>x.n===n)!;return {n,title:e.title,url:e.url}})};
}
