/** Rebuild the permalink manifest after updating seed/seed.json. No network calls. */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const root = process.cwd();
const seed = JSON.parse(readFileSync(resolve(root, 'seed/seed.json'), 'utf8'));
const rows = [];
for (const collection of ['posts', 'products', 'services', 'pages']) {
  for (const item of seed.content?.[collection] ?? []) {
    const path = item.data?.legacy_route;
    if (!path || typeof path !== 'string') continue;
    if (!/^\/(?!\/)[^?#]*\/$/.test(path)) throw new Error(`Invalid legacy path: ${path}`);
    rows.push({ collection, slug: item.slug, legacyPath: path });
  }
}
const keys = new Set();
for (const row of rows) {
  const key = row.legacyPath.replace(/\/+$/, '').toLowerCase();
  if (keys.has(key)) throw new Error(`Duplicate legacy route: ${row.legacyPath}`);
  keys.add(key);
}
const out = resolve(root, 'src/site/config/legacy-routes.generated.json');
writeFileSync(out, JSON.stringify(rows, null, 2) + '\n');
console.log(`Generated ${rows.length} legacy URLs in ${out}`);
