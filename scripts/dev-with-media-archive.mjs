#!/usr/bin/env node
/** `pnpm dev`: launch Astro and, after Admin setup, import 183 orphan media. */
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
const root=resolve(fileURLToPath(new URL('../',import.meta.url)));
const argv=process.argv.slice(2);
const windows=process.platform==='win32';
const astro=spawn(windows?'pnpm.cmd':'pnpm',['exec','astro','dev',...argv],{cwd:root,stdio:['inherit','pipe','pipe'],shell:windows});
let importer=null,stopped=false,seen='';
function startImporter(origin){
  if(importer||stopped)return;
  if(process.env.EMDASH_ARCHIVE_MEDIA_URL && process.env.EMDASH_ARCHIVE_MEDIA_URL.replace(/\/$/,'')!==origin){
    console.error(`[archive-media] Astro is on ${origin}, but EMDASH_ARCHIVE_MEDIA_URL is ${process.env.EMDASH_ARCHIVE_MEDIA_URL}; refusing to upload to a different local target.`);
    return;
  }
  importer=spawn(process.execPath,[resolve(root,'scripts/import-media-archive.mjs'),'--wait-for-setup','--url',origin],{cwd:root,stdio:'inherit',windowsHide:true});
  importer.on('error',e=>console.error('[archive-media] Importer process could not start:',e.message));
  importer.on('exit',code=>{if(code && !stopped)console.error(`[archive-media] Import incomplete, exit ${code}. Retry with pnpm media:archive:import -- --url ${origin}`);});
}
function forward(stream,dest){
  stream.on('data',chunk=>{
    dest.write(chunk);
    seen=(seen+chunk.toString()).replace(/\x1B\[[0-9;]*[A-Za-z]/g,'').slice(-16000);
    const match=seen.match(/\bLocal\s*:?\s*(?:[›➜→]\s*)?(https?:\/\/(?:localhost|127\.0\.0\.1):\d+)/i);
    if(match) startImporter(new URL(match[1]).origin);
  });
}
forward(astro.stdout,process.stdout);
forward(astro.stderr,process.stderr);
function stop(signal){if(stopped)return;stopped=true;if(astro.exitCode===null)astro.kill(signal);if(importer&&importer.exitCode===null)importer.kill(signal);}
process.on('SIGINT',()=>stop('SIGINT'));
process.on('SIGTERM',()=>stop('SIGTERM'));
astro.on('error',e=>{console.error('Astro process could not start:',e.message);stop('SIGTERM');process.exitCode=1;});
astro.on('exit',(code,signal)=>{stop('SIGTERM');process.exitCode=code??(signal?130:1);});
