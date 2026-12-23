import { spawn } from 'node:child_process';
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { createHash } from 'node:crypto';

export const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
export const safeName = n => basename(n).replace(/[^\w.() -]/g, '_').slice(0, 128);
export const mediaMime = buffer => {
  if (buffer.subarray(0,3).equals(Buffer.from([0xff,0xd8,0xff]))) return ['image/jpeg','.jpg'];
  if (buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return ['image/png','.png'];
  if (buffer.subarray(0,6).toString() === 'GIF87a' || buffer.subarray(0,6).toString() === 'GIF89a') return ['image/gif','.gif'];
  if (buffer.subarray(0,4).toString() === 'RIFF' && buffer.subarray(8,12).toString() === 'WEBP') return ['image/webp','.webp'];
  return null;
};
export const safeTarget = origin => {
  const u = new URL(origin);
  if (u.origin !== origin.replace(/\/$/, '') || u.protocol !== 'http:' || !['localhost','127.0.0.1'].includes(u.hostname)) throw Error('Local importer only accepts http://localhost or http://127.0.0.1 (bare origin).');
  return u.origin;
};
export async function atomicWrite(path, data) {
  const temp = `${path}.tmp-${process.pid}`;
  // Caller creates the containing work directory.
  await writeFile(temp, data);
  await rename(temp,path);
}
export function unwrap(data) {
  for (let i=0; i<3; i++) {
    if (data && typeof data==='object' && !Array.isArray(data) && data.data && !Array.isArray(data.data) && typeof data.data==='object') data=data.data;
    else if (data && typeof data==='object' && data.item && !Array.isArray(data.item)) data=data.item;
    else break;
  }
  return data;
}
export function listResult(result, label) {
  if (Array.isArray(result)) return {items:result,cursor:null};
  let root=result;
  for(let d=0;d<3;d++) {
    if (Array.isArray(root?.data)) return {items:root.data,cursor:root.nextCursor||root.next_cursor||null};
    if(root?.data && typeof root.data==='object'&&!Array.isArray(root.data)) root=root.data;
    else break;
  }
  for(const k of ['items','entries','results','media','content','collections']) {
    if (Array.isArray(root?.[k])) return {items:root[k],cursor:root.nextCursor||root.next_cursor||root.pagination?.nextCursor||null};
  }
  throw Error(`${label}: unknown EmDash list response: ${JSON.stringify(Object.keys(root||{}))}`);
}
function cmdQuote(p) {return '"'+p.replaceAll('"','')+'"';}
export function cliCommand(args) {
  // All dynamic filenames in import come from sanitized Drive IDs and names;
  // the Windows command is deliberately quoted instead of shell-interpolating source data.
  if(process.platform==='win32') return {cmd:process.env.ComSpec||'cmd.exe',args:['/d','/s','/c',`pnpm.cmd exec emdash ${args.map(cmdQuote).join(' ')}`]};
  return {cmd:'pnpm',args:['exec','emdash',...args]};
}
export async function cli(args, origin, timeout=100000) {
  const argv=[...args,'--url',safeTarget(origin),'--json'];
  const {cmd,args:params}=cliCommand(argv);
  const outcome=await new Promise((resolve,reject)=>{
    const child=spawn(cmd,params,{cwd:process.cwd(),windowsHide:true,stdio:['ignore','pipe','pipe']});
    const buffers={stdout:'',stderr:''};
    const kill=setTimeout(()=>child.kill('SIGTERM'),timeout);
    child.stdout.on('data',d=>buffers.stdout+=d.toString());
    child.stderr.on('data',d=>buffers.stderr+=d.toString());
    child.on('error',reject);
    child.on('close',code=>{clearTimeout(kill);resolve({...buffers,code});});
  });
  if(outcome.code!==0) throw Error(`emdash ${args.slice(0,3).join(' ')} failed: ${(outcome.stderr||outcome.stdout).slice(-650)}`);
  let value;
  try{value=JSON.parse(outcome.stdout.replace(/^\uFEFF/,'').trim());}
  catch{throw Error(`EmDash CLI returned non-JSON for ${args.slice(0,3).join(' ')}: stdout=${JSON.stringify(outcome.stdout.slice(0,150))}`);}
  if(value?.error) throw Error(JSON.stringify(value.error));
  return value;
}

const allowedHosts = h => h === 'drive.google.com' || h==='drive.usercontent.google.com' || h==='docs.google.com' || h==='www.google.com' || h.endsWith('.googleusercontent.com');
async function fetchDriveOnce(originUrl, maxBytes) {
  let uri=originUrl;
  for(let n=0;n<8;n++) {
    const u=new URL(uri);
    if(u.protocol!=='https:'||!allowedHosts(u.hostname)) throw Error(`Drive redirect to an untrusted host: ${u.hostname}`);
    const resp=await fetch(uri,{redirect:'manual',headers:{'User-Agent':'Mozilla/5.0 (compatible; DrBuljaArchiveImport/1.0)'},signal:AbortSignal.timeout(60000)});
    if ([301,302,303,307,308].includes(resp.status)) {let location=resp.headers.get('location');if(!location) throw Error('Redirect without Location');uri=new URL(location,uri).href;continue;}
    if (!resp.ok) throw Error(`HTTP ${resp.status} from Google Drive`);
    if (Number(resp.headers.get('content-length')||0)>maxBytes) throw Error('Source exceeds file size limit');
    if(!resp.body)throw Error('Empty response stream');
    const chunks=[];let length=0;
    for await(const chunk of resp.body){length+=chunk.length;if(length>maxBytes)throw Error('Image exceeds import size limit');chunks.push(chunk);}
    return Buffer.concat(chunks);
  }
  throw Error('Too many Google Drive redirects');
}
export async function getDriveImage(item,maxBytes=16*1024*1024){
  const src = new URL(item.url);
  if (src.protocol!=='https:'||src.hostname!=='drive.google.com'||src.searchParams.get('id')!==item.drive_id) throw Error('Untrusted or mismatched Drive URL');
  const urls=[item.url,`https://drive.usercontent.google.com/download?id=${encodeURIComponent(item.drive_id)}&export=download&confirm=t`];
  let err;
  for(const url of urls){try{
    const bytes=await fetchDriveOnce(url,maxBytes);
    if(!mediaMime(bytes))throw Error('Response is HTML or an unsupported media type');
    if(item.source_sha256 && sha256(bytes)!==item.source_sha256)throw Error('Original source checksum mismatch');
    return bytes;
  }catch(e){err=e;}}
  throw err;
}
export function validateManifest(manifest) {
  if(manifest.version!==1||!Array.isArray(manifest.items)||manifest.items.length!==183)throw Error('Expected 183 archived images in version 1 manifest');
  const set=new Set();const idset=new Set();
  for(const m of manifest.items){
    if(!/^[\w-]{15,100}$/.test(m.drive_id)||set.has(m.url)||idset.has(m.drive_id))throw Error('Invalid/duplicate Drive ID or URL');
    const u=new URL(m.url);
    if(u.hostname!=='drive.google.com'||u.searchParams.get('id')!==m.drive_id||u.protocol!=='https:')throw Error('Invalid Drive URL');
    if(typeof m.filename!=='string'||m.filename.length>200)throw Error('Invalid filename');
    if(m.upload_png&&!m.filename.toLowerCase().endsWith('.svg'))throw Error('Only SVG may use local PNG fallback');
    set.add(m.url);idset.add(m.drive_id);
  }
  return manifest.items;
}
