export const EMBED_MODEL = '@cf/baai/bge-m3';
export const ANSWER_MODEL = 'gpt-4o-mini';
export type Db = { prepare(sql: string): any; batch(statements: any[]): Promise<any[]> };
export type Env = { __chatbotUsage?: (usage: import("./platform/types.ts").Usage)=>void;  __chatbotDeadlineMs?:number; OPENAI_API_KEY?:string; CHATBOT_OPENAI_REASONING_EFFORT?:string; DB:Db; AI:{run(model:string,input:any):Promise<any>};CHATBOT_VECTORS:{upsert(vectors:any[]):Promise<any>;query(vector:number[],opts?:any):Promise<any>;deleteByIds(ids:string[]):Promise<any>;getByIds?(ids:string[]):Promise<any>;describe?():Promise<any>} };
export type Chunk = {id:string;collection:string;entry_id:string;slug:string;title:string;url:string;heading:string;text:string;content_hash:string;status?:string};
export function safeUrl(path:string) {try {const u=new URL(path,'https://drbulja.com');return u.protocol==='https:' && (u.hostname==='drbulja.com'||u.hostname.endsWith('.tienduy.workers.dev'))?u.pathname:'/' }catch{return '/'} }
export async function hash(text:string){ const bytes=new TextEncoder().encode(text);const digest=await crypto.subtle.digest('SHA-256',bytes);return Array.from(new Uint8Array(digest)).map(x=>x.toString(16).padStart(2,'0')).join('');}
export function assertRequestTime(env:Env){if(env.__chatbotDeadlineMs!==undefined&&Date.now()>=env.__chatbotDeadlineMs)throw Error('Chatbot request deadline exceeded');}
export function requestTimeout(env:Env,maximum:number){assertRequestTime(env);return env.__chatbotDeadlineMs===undefined?maximum:Math.max(1,Math.min(maximum,env.__chatbotDeadlineMs-Date.now()));}
export async function embed(env:Env,text:string):Promise<number[]>{assertRequestTime(env);const result=await env.AI.run(EMBED_MODEL,{text:[text]});assertRequestTime(env);const values=result?.data?.[0] ?? result?.data ?? result?.result?.data?.[0];if(!Array.isArray(values)||values.length!==1024||!values.every((n:unknown)=>typeof n==='number'&&Number.isFinite(n)))throw Error('Unexpected bge-m3 embedding shape/dimensions');return values;}
export const allRows=async(db:Db,sql:string,args:any[]=[])=> (await db.prepare(sql).bind(...args).all()).results as any[];
