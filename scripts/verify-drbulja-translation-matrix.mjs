#!/usr/bin/env node
/**
 * Offline, read-only EmDash translation matrix validator.
 * Input is a JSON export of actual content_get detail records, not content_list
 * summaries. No implicit publication or translation is performed.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
const {defaultLocale, locales} = JSON.parse(readFileSync(resolve(root,'src/site/config/locale-registry.json'),'utf8'));
const placeholder = /(?:đang\s*tải|đang\s*tải|translation\s*(?:pending|in progress)|lorem ipsum)/giu;
const targetLocales = locales.filter(x => x !== defaultLocale);
const structureKeys = ['title','excerpt','description','content','body'];
function toText(v){if(typeof v === 'string') return v; if(Array.isArray(v)) return v.map(toText).join('\n');if(v && typeof v==='object')return Object.entries(v).filter(([k])=>!['scientific_figures','media','image','_key','_type','figureKey','source_image'].includes(k)).map(([,x])=>toText(x)).join('\n');return '';}
function normalizeDetail(raw){return raw?.item ?? raw;}
function occurrences(s,regexp){return [...s.matchAll(regexp)].length;}
function countFigureMarkers(s){return occurrences(s,/drbulja_figure|data-emdash-figure-key/giu);}
function countEquationMarkers(s){return occurrences(s,/drbulja_equation|drbulja-scientific-equation|\\\\\[/giu);}
export function verifyTranslationMatrix(input,{requireAllGroups=true}={}){
 const rows=(input?.records ?? input?.items ?? []).map(x=>({collection:x.collection??input.collection??'unknown',entry:normalizeDetail(x)}));
 const groups=new Map(), exceptions=[], issues=[], perLocale={};
 const addIssue=(collection,id,locale,code,detail)=>issues.push({collection,id,locale,code,...(detail ? {detail}: {})});
 for(const {collection,entry} of rows){
  const locale=entry?.locale; const id=entry?.id;
  if(!entry || !id || !locales.includes(locale)){addIssue(collection,id,locale,'INVALID_RECORD_OR_LOCALE');continue;}
  const group=entry.translationGroup;
  if(!group){addIssue(collection,id,locale,'MISSING_TRANSLATION_GROUP');continue;}
  const key=`${collection}:${group}`;
  if(!groups.has(key))groups.set(key,new Map());
  if(groups.get(key).has(locale))addIssue(collection,id,locale,'DUPLICATE_GROUP_LOCALE');
  groups.get(key).set(locale,entry);
  const counter=perLocale[locale]??={records:0,draft:0,published:0,placeholders:0};
  counter.records++;
  if(entry.status==='draft')counter.draft++;
  if(entry.status==='published')counter.published++;
  if(locale===defaultLocale)continue;
  const d=entry.data??{};
  for(const field of structureKeys){const value=toText(d[field]);if(value && placeholder.test(value)){addIssue(collection,id,locale,`PLACEHOLDER_${field.toUpperCase()}`,{count:occurrences(value,placeholder)});counter.placeholders++;}placeholder.lastIndex=0;}
  if(!toText(d.content??d.body).trim() && toText(d.content_html).trim())addIssue(collection,id,locale,'LEGACY_HTML_ONLY');
  if(!toText(d.title).trim())addIssue(collection,id,locale,'MISSING_TITLE');
  if(!toText(d.content??d.body).trim())addIssue(collection,id,locale,'MISSING_BODY');
  if(entry.status==='published' && !toText(d.content??d.body).trim())addIssue(collection,id,locale,'PUBLISHED_WITHOUT_TRANSLATED_BODY');
  if(!entry.seo?.title || !entry.seo?.description) addIssue(collection,id,locale,'SEO_MISSING');
 }
 for(const [key, siblings] of groups){
  const original=siblings.get(defaultLocale);
  const [collection]=key.split(':');
  if(!original){addIssue(collection,null,defaultLocale,'SOURCE_NOT_IN_SNAPSHOT',{group:key});continue;}
  const originalData=original.data??{};
  const originalFigures=countFigureMarkers(toText(originalData.content??originalData.body));
  const originalEquations=countEquationMarkers(toText(originalData.content??originalData.body));
  for(const locale of targetLocales){
    const sibling=siblings.get(locale);
    if(!sibling){if(requireAllGroups)addIssue(collection,null,locale,'MISSING_SIBLING',{group:key});continue;}
    const data=sibling.data??{};
    const sourceBody=toText(originalData.content??originalData.body).replace(/\s+/g,' ').trim();
    const targetBody=toText(data.content??data.body).replace(/\s+/g,' ').trim();
    if(sourceBody.length>100 && targetBody===sourceBody)addIssue(collection,sibling.id,locale,'BODY_EQUALS_SOURCE');
    if(originalFigures!==countFigureMarkers(toText(data.content??data.body)))addIssue(collection,sibling.id,locale,'FIGURE_MARKERS_DIFFER',{expected:originalFigures,actual:countFigureMarkers(toText(data.content??data.body))});
    if(originalEquations!==countEquationMarkers(toText(data.content??data.body)))addIssue(collection,sibling.id,locale,'EQUATION_MARKERS_DIFFER',{expected:originalEquations,actual:countEquationMarkers(toText(data.content??data.body))});
  }
 }
 return {defaultLocale,locales,sourceGroups:groups.size,inspected:rows.length,perLocale,issues,exceptions,passed:issues.length===0,verificationLevel:'Structural and SEO checks only. Does not certify translation fidelity, term accuracy, or scientific review.'};
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const file=process.argv[2];if(!file){console.error('Usage: node scripts/verify-drbulja-translation-matrix.mjs <content_get-export.json>');process.exit(2);}
 const report=verifyTranslationMatrix(JSON.parse(readFileSync(file,'utf8')));
 console.log(JSON.stringify(report,null,2));if(!report.passed)process.exitCode=1;
}
