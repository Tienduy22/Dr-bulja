import rows from './legacy-routes.generated.json' with { type: 'json' };

type Collection = 'posts' | 'products' | 'services' | 'pages';
export interface LegacyEntry { collection: Collection; slug: string; legacyPath: string }
const entries = rows as LegacyEntry[];

/** Case-preserving path; ignore trailing slash and query string for matching. */
export function normalizeLegacyPath(path: string): string {
  const clean = path.split(/[?#]/, 1)[0]?.replace(/\/+$/, '') || '/';
  return clean.startsWith('/') ? clean : `/${clean}`;
}
const routeKey = (path: string) => normalizeLegacyPath(path).toLowerCase();
const fromOld = new Map<string, LegacyEntry>();
const fromModern = new Map<string, LegacyEntry>();
const fromCollectionSlug = new Map<string, LegacyEntry>();
for (const entry of entries) {
  fromOld.set(routeKey(entry.legacyPath), entry);
  fromModern.set(routeKey(`/${entry.collection}/${entry.slug}`), entry);
  fromCollectionSlug.set(`${entry.collection}:${entry.slug}`, entry);
}
export const findLegacyByPath = (path: string): LegacyEntry | undefined => fromOld.get(routeKey(path));
export const findLegacyByModernPath = (path: string): LegacyEntry | undefined => fromModern.get(routeKey(path));
export const findLegacyByEntry = (collection: string, slug: string): LegacyEntry | undefined => fromCollectionSlug.get(`${collection}:${slug}`);
export const legacyHref = (collection: string, slug: string): string | undefined => findLegacyByEntry(collection, slug)?.legacyPath;
export function internalEntryPath(entry: LegacyEntry): string { return `/${entry.collection}/${encodeURIComponent(entry.slug)}/`; }
