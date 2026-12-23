/**
 * Validation against the original source content in the Dr Bulja seed.
 * Run: node --experimental-strip-types scripts/verify-patent-filing-years.mjs
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parsePatentSource, createPatentRegistry } from "../src/site/config/patent-registry.ts";

const seed = JSON.parse(readFileSync(new URL("../seed/seed.json", import.meta.url), "utf8"));
const posts = seed.content.posts.filter((entry) => entry.taxonomies?.category?.includes("patents"));
const records = posts.map((post) => ({
  slug: post.slug,
  title: post.data.title,
  featuredImage: post.data.featured_image,
  ...parsePatentSource(post.data.title, post.data.content_html),
}));
const unique = createPatentRegistry(records);
const byYear = Object.fromEntries([...new Set(unique.map((entry) => entry.filedYear))]
  .sort((a, b) => b.localeCompare(a))
  .map((year) => [year, unique.filter((item) => item.filedYear === year).length]));

assert.equal(posts.length, 33, "expected 33 WordPress patent article records");
assert.equal(records.filter((entry) => !entry.filedDate).length, 0, "each original Patent must include a Filed date");
assert.equal(unique.length, 24, "archive must consolidate 9 duplicate patent records");
assert.deepEqual(byYear, {
  "2021": 4, "2020": 5, "2019": 3, "2018": 5, "2017": 1,
  "2015": 1, "2014": 1, "2013": 1, "2012": 3,
});
assert(!byYear["2023"], "2023 is a WordPress posting year, not a patent filing year");
assert(unique.some((entry) => entry.slug === "controllable-radio-frequency-switching-and-or-splitting-device" && entry.filedDate === "2021-10-21"));
assert(unique.some((entry) => entry.slug === "radio-communications" && entry.filedDate === "2021-09-27"));
assert.deepEqual(unique.map((entry) => entry.filedDate), [...unique.map((entry) => entry.filedDate)].sort().reverse(), "filing date order must be newest first");
console.log("PASS: 33 WordPress records -> 24 unique patent dossiers; filing years", JSON.stringify(byYear));
