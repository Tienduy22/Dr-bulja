#!/usr/bin/env node
/** Read-only translation quality audit. Not a linguistic/scientific certification. */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const registry = JSON.parse(readFileSync(resolve(root, 'src/site/config/locale-registry.json'), 'utf8'));
const placeholder = /(?:đang\s*tải|đang\s*tải|loading\s*\.{0,3}|translation\s*(?:pending|in progress)|lorem ipsum)/iu;
const targetLocales = new Set(registry.locales.filter(locale => locale !== registry.defaultLocale));
const text = value => {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(text).join(' ');
  if (value && typeof value === 'object') return Object.entries(value)
    .filter(([key]) => !['scientific_figures','media','featured_image','source_image','_key','_type','_id','figureKey'].includes(key))
    .map(([,v])=>text(v)).join(' ');
  return '';
};
const bodyText = data => text(data.content ?? data.body ?? data.content_html ?? '');
const normalized = value => String(value ?? '').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().toLocaleLowerCase();
export function audit(snapshot) {
  const batches = Array.isArray(snapshot) ? snapshot : snapshot.snapshots ?? [snapshot];
  const issues = [], warnings = [], counts = {}, groups = new Map(), originals = new Map(), targetEntries = [];
  for (const batch of batches) {
    if (!Array.isArray(batch.items)) throw new Error('Each snapshot requires an items array');
    const collection = batch.collection ?? 'unknown';
    // A content_list response can expose an older live revision while content_get
    // exposes the current draft revision. Prefer explicitly fetched details, and
    // report divergence separately instead of overwriting a valid draft.
    const details = new Map((batch.detailItems ?? []).map(result => {
      const item = result?.item ?? result;
      return [item.id, item];
    }));
    for (const listItem of batch.items) {
      const entry = details.get(listItem.id) ?? listItem;
      if (entry !== listItem) {
        const oldTitle = String(listItem.data?.title ?? '');
        const currentTitle = String(entry.data?.title ?? '');
        if (oldTitle !== currentTitle) warnings.push({collection,id:entry.id,locale:entry.locale ?? batch.locale,code:'LIST_DETAIL_TITLE_DIVERGENCE',listTitle:oldTitle,detailTitle:currentTitle});
      }
      const locale = entry.locale ?? batch.locale;
      if (!registry.locales.includes(locale)) { issues.push({collection,id:entry.id,locale,code:'INVALID_LOCALE'}); continue; }
      const data = entry.data ?? {};
      const key = `${collection}:${locale}`;
      counts[key] ??= {total:0,published:0,draft:0,flagged:0};
      counts[key].total++;
      if (entry.status === 'published') counts[key].published++;
      if (entry.status === 'draft') counts[key].draft++;
      const codes = [];
      if (!String(data.title ?? '').trim()) codes.push('MISSING_TITLE');
      for (const field of ['title','excerpt','description','seo_title','seo_description']) {
        if (typeof data[field] === 'string' && placeholder.test(data[field])) codes.push(`PLACEHOLDER_${field.toUpperCase()}`);
      }
      if (targetLocales.has(locale)) {
        if (!bodyText(data).trim()) codes.push('MISSING_TRANSLATED_BODY');
        if (data.content !== undefined && !text(data.content).trim()) codes.push('EMPTY_PRIMARY_CONTENT');
        if (placeholder.test(text(data.content ?? data.body ?? ''))) codes.push('PLACEHOLDER_BODY');
        // Legacy WordPress HTML can legitimately remain English as provenance; never
        // consider it evidence that a localized Portable Text body is translated.
        if (!text(data.content ?? data.body ?? '').trim() && text(data.content_html ?? '').trim()) codes.push('LEGACY_HTML_ONLY');
        targetEntries.push({collection,entry,locale,codes,data});
      } else if (entry.translationGroup) originals.set(`${collection}:${entry.translationGroup}`, entry);
      if (entry.translationGroup) {
        const groupKey = `${collection}:${entry.translationGroup}:${locale}`;
        if (groups.has(groupKey) && groups.get(groupKey) !== entry.id) codes.push('DUPLICATE_TRANSLATION_GROUP_LOCALE');
        groups.set(groupKey,entry.id);
      }
      if (entry.status === 'published' && targetLocales.has(locale) && codes.length) codes.push('PUBLISHED_UNREVIEWED');
      if (codes.length) {counts[key].flagged++;issues.push({collection,locale,id:entry.id,slug:entry.slug,status:entry.status,codes:[...new Set(codes)]});}
    }
  }
  for (const {collection,entry,locale,codes,data} of targetEntries) {
    const source = originals.get(`${collection}:${entry.translationGroup}`);
    if (!source) continue;
    if (normalized(data.title) && normalized(data.title)===normalized(source.data?.title)) codes.push('TITLE_EQUALS_SOURCE_REVIEW');
    const destBody = normalized(text(data.content ?? data.body ?? ''));
    const originalBody = normalized(text(source.data?.content ?? source.data?.body ?? source.data?.content_html ?? ''));
    if (destBody.length>100 && originalBody.length>100 && destBody===originalBody) codes.push('BODY_EQUALS_SOURCE');
    if (!codes.length) continue;
    let found = issues.find(x=>x.id===entry.id && x.collection===collection && x.locale===locale);
    if (found) found.codes=[...new Set(codes)];
    else {counts[`${collection}:${locale}`].flagged++;issues.push({collection,locale,id:entry.id,slug:entry.slug,status:entry.status,codes:[...new Set(codes)]});}
  }
  return {defaultLocale:registry.defaultLocale,locales:registry.locales,counts,issues,warnings,passed:issues.length===0,qualityNotice:'Automated structural checks only; human review of all scientific translations is required.'};
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const filename=process.argv[2];
  if (!filename) {console.error('Usage: node scripts/audit-drbulja-translations.mjs <snapshot.json>');process.exit(2);}
  const result=audit(JSON.parse(readFileSync(filename,'utf8')));
  console.log(JSON.stringify(result,null,2));
  if (!result.passed) process.exitCode=1;
}
