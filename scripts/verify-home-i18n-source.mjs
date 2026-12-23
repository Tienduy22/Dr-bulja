#!/usr/bin/env node
// No network, database, or node_modules required. Regression guard for the
// approved homepage's seven locale packs and locale-aware curated references.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
const root=fileURLToPath(new URL('..',import.meta.url));
const read=name=>readFileSync(resolve(root,name),'utf8');
const locales=JSON.parse(read('src/site/config/locale-registry.json')).locales;
const source=read('src/site/config/approved-home-copy.ts');
const html=read('src/site/compositions/ApprovedHomepage.astro');
const page=read('src/pages/index.astro');
const helper=read('src/queries/page-presentation/translated-reference.ts');
const client=read('public/drb-approved/assets/pages/homepage/site.js');
const groups=Object.fromEntries([...source.matchAll(/^  (\w+): "([\w ]+)",$/gm)].map(m=>[m[1],m[2].split(' ')]));
assert.equal(Object.keys(groups).length,7,'Every homepage section has a locale contract');
const objects=[...source.matchAll(/^ (en|fr|de|es|ja|ko|"zh-CN"): \{\n([\s\S]*?)^ \},/gm)];
assert.deepEqual(objects.map(m=>m[1].replaceAll('"','')),locales,'Every supported locale is present in order');
const contract=new Set(Object.values(groups).flat());
assert.equal(contract.size,81,'The homepage vocabulary has no accidental key collisions');
for(const match of objects){
 const locale=match[1].replaceAll('"','');
 const blocks=Object.fromEntries([...match[2].matchAll(/^  (\w+): `([^`]*)`,?$/gm)].map(m=>[m[1],m[2]]));
 assert.deepEqual(Object.keys(blocks),Object.keys(groups),`${locale}: all sections translated`);
 for(const [group,keys] of Object.entries(groups)){
  const values=blocks[group].split('|');
  assert.equal(values.length,keys.length,`${locale}.${group}: ${keys.length} labels`);
  assert.ok(values.every(v=>v.trim()),`${locale}.${group}: nonempty text`);
 }
}
for(const key of contract){
 assert.ok(html.includes(`copy.${key}`)||client.includes(`'${key}'`),`Homepage localization key used: ${key}`);
}
for(const name of ['THE PERSONAL SCIENTIFIC JOURNAL OF','02 / THE CAPABILITY','Our <em>Research','03 / RF &amp; MICROWAVE PRODUCTS','No matching featured content. Try RF, filter or patent.']){
 assert.ok(!html.includes(name),`Approved markup must not hardcode English: ${name}`);
}
assert.match(html,/editorial\.home_hero_kicker/);
assert.match(html,/editorial\.home_hero_about_cta/);
assert.match(html,/editorial\.home_articles_cta/);
assert.match(html,/data-device-eyebrow=\{copy\.deviceEyebrow\}/);
assert.match(client,/localized\('searchEmpty'/);
assert.match(client,/localized\('productPrefix'/);
assert.match(page,/loadPublishedTranslatedReference\(spec\.collection, spec\.slug, locale\)/);
assert.match(helper,/candidate\.locale === locale && candidate\.status === "published" && candidate\.slug/);
assert.match(helper,/translated\.fallbackLocale \? null : translated\.entry/);
console.log(`PASS: ${locales.length} locales × ${contract.size} localized homepage fields; CMS labels and published translated reference resolution.`);
