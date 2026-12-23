/** Static regression guard for the approved pagination design (no network/deps). */
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const seed = JSON.parse(read("seed/seed.json"));
const categoryCounts = new Map();
for (const post of seed.content.posts) {
  for (const category of post.taxonomies?.category ?? []) {
    categoryCounts.set(category, (categoryCounts.get(category) ?? 0) + 1);
  }
}
for (const [category, expected] of Object.entries({
  researches: 59, patents: 33, workshops: 6, tutorials: 4, solutions: 3,
})) {
  assert.equal(categoryCounts.get(category), expected, `${category} seed count changed; review expected archive`);
}
assert.equal(seed.content.services.length, 11);
assert.equal(seed.content.products.length, 7);
const pageRoute = read("src/pages/[section].astro");
const productsRoute = read("src/pages/products/index.astro");
const postsRoute = read("src/pages/posts/index.astro");
for (const [name, source] of Object.entries({ pageRoute, productsRoute, postsRoute })) {
  assert.match(source, /loadCompleteListing\(/, `${name} must load all data`);
  assert.doesNotMatch(source, /loadNumberedPagination|loadTotalFromPagination|NumberedPagination/, `${name} uses old pagination`);
  assert.doesNotMatch(source, /Astro\.url\.searchParams\.get\(["']cursor["']\)/, `${name} uses the old cursor`);
}
for (const name of ["Homepage", "Researches", "Patents", "Products", "Workshops", "Tutorials", "Solutions", "Services"]) {
  const component = read(`src/site/compositions/Approved${name}.astro`);
  assert.doesNotMatch(component, /NumberedPagination|drb-page-nav/, `Approved${name} still contains old controls`);
}
const research = read("src/site/compositions/ApprovedResearches.astro");
const researchJs = read("public/drb-approved/assets/pages/researches/site.js");
assert.match(research, /id="pageButtons"/);
assert.match(researchJs, /pageSize=9/);
const patents = read("src/site/compositions/ApprovedPatents.astro");
const patentJs = read("public/drb-approved/assets/pages/patents/site.js");
assert.match(patents, /id="show-more"/);
assert.match(patentJs, /state\.limit\+=8/);
for (const pathname of ["category/[slug]", "tag/[slug]", "type/[slug]"]) {
  const source = read(`src/pages/${pathname}.astro`);
  assert.match(source, /loadCompleteListing\(/);
  assert.doesNotMatch(source, /loadNumberedPagination/);
}
assert.doesNotMatch(read("src/site/compositions/TaxonomyArchive.astro"), /NumberedPagination/);
console.log("PASS: approved UI controls, complete listing routes, CMS seed inventory and no legacy pagination widgets");
