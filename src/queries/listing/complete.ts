import { loadListing, type ListingOptions } from "./listing";
import { mergeCacheHints } from "../_shared/cache";

type CursorListingOptions = Omit<ListingOptions, "cursor" | "offset"> & {
  cursor?: string;
  offset?: never;
};

/**
 * Load the COMPLETE published collection for an approved, CMS-driven archive.
 * EmDash returns cursor windows. Never render a misleading partial archive
 * when a later window fails. Retain taxonomy associations and cache hints
 * across all windows (a search/filter on the approved UI can then see every item).
 *
 * Only call this from routes whose approved interface renders the whole list
 * or has its own client-side browsing controls.
 */
export async function loadCompleteListing<TCollection extends Parameters<typeof loadListing>[0]>(
  collection: TCollection,
  options: ListingOptions,
) {
  type Result = Awaited<ReturnType<typeof loadListing<TCollection>>>;
  type TermList = ReturnType<Result["getTerms"]>;
  const entries: Result["entries"] = [];
  const terms = new Map<string, TermList>();
  const hints: Array<Result["cacheHint"]> = [];
  const visited = new Set<string>();
  const seenEntryIds = new Set<string>();
  const { cursor: _callerCursor, offset: _callerOffset, ...baseOptions } = options;
  const listingQuery: CursorListingOptions = { ...baseOptions, limit: 100 };
  let cursor: string | undefined;
  let first: Result | undefined;
  let batches = 0;

  do {
    // The caller's cursor/limit MUST NOT control an approved archive.
    const batch = await loadListing(collection, {
      ...listingQuery, ...(cursor ? { cursor } : {}),
    });
    if (!first) first = batch;
    if (batch.error) return { ...batch, entries: [], getTerms: () => [] };
    hints.push(batch.cacheHint);
    for (const item of batch.entries) {
      const id = String(item.data.id);
      if (seenEntryIds.has(id)) continue;
      seenEntryIds.add(id);
      entries.push(item);
      for (const taxonomy of options.includeTerms ?? []) {
        terms.set(`${taxonomy}:${id}`, batch.getTerms(taxonomy, id));
      }
    }
    const next = batch.nextCursor || undefined;
    // Guard against backend cursor loops, rather than silently truncating.
    if (next && (next === cursor || visited.has(next))) {
      return { ...batch, entries: [], error: new Error("Repeated EmDash listing cursor"), getTerms: () => [] };
    }
    if (next) visited.add(next);
    cursor = next;
    batches++;
    if (cursor && batches >= 1000) {
      return { ...batch, entries: [], error: new Error("Exceeded safe EmDash pagination limit"), getTerms: () => [] };
    }
  } while (cursor);

  return {
    ...first!, entries, nextCursor: undefined,
    cacheHint: mergeCacheHints(...hints),
    getTerms: (taxonomy: string, entryId: string) => terms.get(`${taxonomy}:${entryId}`) ?? [],
  };
}
