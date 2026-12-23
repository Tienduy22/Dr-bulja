import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const read = (name) => readFileSync(resolve(root,name), "utf8");
const registry = JSON.parse(read("src/site/config/locale-registry.json"));
const expected = ["en","fr","de","es","ja","ko","zh-CN"];
assert.deepEqual(registry.locales, expected, "Seven required locales and their order");
assert.equal(registry.defaultLocale,"en","Original English locale must remain default");
assert.deepEqual(Object.keys(registry.metadata).sort(),expected.toSorted(),"Every locale has metadata");
for(const locale of expected){
  const metadata=registry.metadata[locale];
  assert.ok(Intl.getCanonicalLocales(metadata.intl).length,`Valid Intl locale: ${locale}`);
  assert.ok(metadata.rssLanguage && metadata.name && metadata.direction,`Metadata complete: ${locale}`);
  assert.equal(existsSync(resolve(root,`src/pages/${locale}`)),false,`No duplicate route tree: ${locale}`);
}
assert.match(read("astro.config.mjs"),/siteLocaleRegistry\.locales/,"Astro must read the same locale registry");
assert.match(read("src/site/config/locale.ts"),/keyof typeof registry\.metadata/,"SiteLocale must derive from registry metadata");
assert.match(read("src/site/config/locale-navigation.ts"),/translation\.status !== "published"/,"Never link unpublished translations");
assert.match(read("src/site/config/locale-navigation.ts"),/collection === "pages" && publicRoute/,"Landing page switcher must use its actual public route");
assert.match(read("src/queries/page-presentation/page-presentation.ts"),/site_route/,"Localized Pages need stable CMS route identity");
assert.match(read("src/site/shell/ApprovedGlobalHeader.astro"),/aria-disabled="true"/,"Missing translations are not clickable");
const localeText=read("src/site/config/ui-translations.ts");
const fieldRegex = /^\s*(\w+): "([A-Za-z ]+)",\s*$/gm;
const keySpecs = Object.fromEntries([...localeText.matchAll(fieldRegex)].slice(0,13).map(match=>[match[1],match[2].split(" ")]));
assert.equal(Object.keys(keySpecs).length,13,"Complete UI translation field sets");
for(const locale of ["fr","de","es","ja","ko"]){
  const escaped = locale.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
  const block = localeText.match(new RegExp(`\\n ${escaped}: \\{([\\s\\S]*?)\\n \\},`))?.[1];
  assert.ok(block,`UI translation pack exists: ${locale}`);
  for(const [group,keys] of Object.entries(keySpecs)){
    const match=block.match(new RegExp(`^\\s*${group}: "([^"]*)",`,"m"));
    assert.ok(match,`${locale}: ${group} translated`);
    const values=match[1].split("|");
    assert.equal(values.length,keys.length,`${locale}: ${group} field count`);
    assert.ok(values.every(value=>value.trim()),`${locale}: ${group} has no blank translations`);
  }
}
const pilot=JSON.parse(read("docs/i18n/rf-amplifiers-drafts.json"));
assert.equal(pilot.entries.length,6,"Pilot contains six target locale drafts");
assert.deepEqual(pilot.entries.map(v=>v.locale),expected.slice(1));
assert.ok(pilot.entries.every(v=>v.status==="draft" && v.data.content.includes(pilot.source.figureKey)),"Source figure ID retained in each pilot draft");
console.log("PASS: Seven-locale registry, route ownership, publishing safety, UI dictionaries, and six offline pilot drafts");
