#!/usr/bin/env node
/** Offline release gate for staging snapshots: NEVER changes or publishes CMS data. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const placeholder = /(?:đang\s*tải|đang\s*tải|translation\s*(?:pending|in progress)|lorem ipsum)/iu;
const sourceText = data => typeof data?.content === 'string' ? data.content : JSON.stringify(data?.content ?? data?.body ?? '');
export function scientificMarkers(text) {
  return [...text.matchAll(/"(?:figureKey|latex)":"([^"\\]*(?:\\.[^"\\]*)*)"/g)].map(m => ({ kind: m[0].startsWith('"figureKey') ? 'figureKey' : 'latex', value: m[1] }));
}
export function measurements(text) {
  // Copy scientific numbers and units, treating commas as decimal separators only inside a number.
  // Deliberately conservative: mismatches are a review gate, not an auto-correction suggestion.
  return [...text.matchAll(/(?<![\p{L}\p{N}])(-?\d+(?:[.,]\d+)?)\s*(GHz|MHz|kHz|Hz|dBm|dB|mm|cm|mW|W|pF|nF|μm|µm|Ω)(?![\p{L}])/giu)]
    .map(m => `${m[1].replace(',', '.')} ${m[2].toLowerCase().replace('µ','μ')}`);
}
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
export function evaluatePublishGate(original, draft) {
  const reasons=[];
  const src = sourceText(original?.data), dst = sourceText(draft?.data);
  if (!original || original.locale !== 'en') reasons.push('MISSING_ENGLISH_SOURCE');
  if (!draft || draft.locale === 'en' || draft.status !== 'draft') reasons.push('NOT_TRANSLATED_DRAFT');
  if (!draft?.data?.title?.trim?.() || !draft?.data?.excerpt?.trim?.()) reasons.push('MISSING_TITLE_OR_EXCERPT');
  if (!dst.trim() && src.trim()) reasons.push('MISSING_BODY');
  if (placeholder.test(JSON.stringify(draft?.data ?? {}))) reasons.push('PLACEHOLDER');
  if (!draft?.seo?.title || !draft?.seo?.description) reasons.push('MISSING_SEO');
  if (src && src === dst) reasons.push('UNTRANSLATED_BODY');
  if (!same(scientificMarkers(src), scientificMarkers(dst))) reasons.push('SCIENTIFIC_FIGURE_OR_EQUATION_CHANGED');
  if (!same(measurements(src), measurements(dst))) reasons.push('SCIENTIFIC_MEASUREMENTS_DIFFER');
  return { id:draft?.id, locale:draft?.locale, eligible:reasons.length===0, reasons,
    sourceMeasurements:measurements(src), translatedMeasurements:measurements(dst) };
}
if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const file=process.argv[2]; if (!file) {console.error('Usage: node scripts/verify-drbulja-publish-gate.mjs <release-snapshot.json>');process.exit(2);}
  const input=JSON.parse(readFileSync(file,'utf8'));
  const results=(input.pairs??[]).map(({source,target})=>evaluatePublishGate(source,target));
  console.log(JSON.stringify({checked:results.length,eligible:results.filter(x=>x.eligible).length,blocked:results.filter(x=>!x.eligible).length,results},null,2));
  if(results.some(x=>!x.eligible)) process.exitCode=1;
}
