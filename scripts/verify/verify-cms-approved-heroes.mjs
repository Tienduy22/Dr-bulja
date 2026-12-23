import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const pages = ["Homepage","Patents","Products","Researches","Services","Solutions","Tutorials","Workshops"];
const css = readFileSync(new URL("../../public/drb-approved/gold-hero.css",import.meta.url),"utf8");
for (const name of pages) {
 const code=readFileSync(new URL(`../../src/site/compositions/Approved${name}.astro`,import.meta.url),"utf8");
 assert.match(code,/resolveMediaUrl\(heroImage\)/,`${name} must resolve the CMS hero`);
 assert.match(code,/style=\{cmsHeroStyle\}/,`${name} must pass the URL to the CSS layer`);
 const slug=name==="Homepage"?"home":name.toLowerCase();
 assert.ok(css.includes(`/drb-approved/hero/${slug}-hero.png`),`${name} fallback must be present`);
}
assert.equal((css.match(/background-image:var\(--drb-hero-image,/g)||[]).length,8);
console.log("PASS: all eight approved heroes resolve their CMS media with local fallback");
