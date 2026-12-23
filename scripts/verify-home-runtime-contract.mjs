#!/usr/bin/env node
// Offline sanity check for the exact regressions found in the French screenshot:
// missing CMS block CTA, missing media when featured_image is null, and an
// initially empty <img> that cannot be updated by the homepage client script.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readPageFields} from '../src/site/config/page-blocks.ts';
import {resolveMediaUrl} from '../src/components/media/media-url.ts';
import {selectSquareEntryImage} from '../src/components/media/select-square-entry-image.ts';

const sample = {
  title: 'Accueil', locale:'fr', site_route:'/',
  layout:[{_type:'home_hero',home_hero_kicker:'LE JOURNAL SCIENTIFIQUE PERSONNEL DE',home_hero_about_cta:'Explorer les recherches',home_hero_contact_cta:'À propos du Dr Bulja'}]
};
for (const variant of [
  sample,
  {...sample,layout:JSON.stringify(sample.layout)},
  {...sample,layout:{blocks:sample.layout}},
  {...sample,layout:[{_type:'home_hero',fields:sample.layout[0]}]},
  JSON.stringify(sample),
]) {
  const read=readPageFields(variant);
  assert.equal(read.home_hero_about_cta,'Explorer les recherches');
  assert.equal(read.home_hero_contact_cta,'À propos du Dr Bulja');
  assert.equal(read.home_hero_kicker,'LE JOURNAL SCIENTIFIQUE PERSONNEL DE');
}
const key='01M7HTZKB0NRWJ5CFARR8RJPGP.png';
const media={id:'01M7HTZKKG4YE420AWPJY7VJ63',meta:{storageKey:key}};
assert.equal(resolveMediaUrl(media),`/_emdash/api/media/file/${key}`);
assert.equal(resolveMediaUrl({$media:{url:`/_emdash/api/media/file/${key}`}}),`/_emdash/api/media/file/${key}`);
assert.equal(resolveMediaUrl('/dr-bulja-portrait.png'),'/dr-bulja-portrait.png');
const figure={id:'published-fr-figure',meta:{storageKey:'correct-fr-figure.png'}};
assert.equal(selectSquareEntryImage({featured_image:null,scientific_figures:[{key:'a',image:figure}]}),figure);
const page=readFileSync(new URL('../src/queries/page-presentation/page-presentation.ts',import.meta.url),'utf8');
assert.match(page,/getEmDashCollection\("pages", \{ locale, status: "published"/);
assert.match(page,/getEmDashEntry\("pages", matched\.data\.id, \{ locale \}\)/);
assert.match(page,/home_hero_about_cta/);
const html=readFileSync(new URL('../src/site/compositions/ApprovedHomepage.astro',import.meta.url),'utf8');
assert.match(html,/<img id="story-image"/);
assert.match(html,/<img id="device-image"/);
const client=readFileSync(new URL('../public/drb-approved/assets/pages/homepage/site.js',import.meta.url),'utf8');
assert.match(client,/if \(!url\) \{[\s\S]*?classList\.add\('image-unavailable'\)/);
console.log('PASS: homepage localized CMS block contract, locale-aware lookup, real EmDash image URLs, and image-slot recovery.');
