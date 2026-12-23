import { getEmDashCollection } from "emdash";

type Query = NonNullable<Parameters<typeof getEmDashCollection>[1]>;
type CursorQuery = Omit<Query, "cursor" | "offset"> & { offset?: never };
type Collection = Parameters<typeof getEmDashCollection>[0];

export interface NumberedPage {
  number: number;
  href: string;
  current: boolean;
}

/** Build real page URLs from the CMS cursor chain. Never guess a total count. */
export async function loadNumberedPagination(
  collection: Collection,
  query: CursorQuery,
  requestedCursor: string | undefined,
  href: (cursor?: string) => string,
  firstResult?: { nextCursor?: string | null; error?: unknown },
): Promise<NumberedPage[]> {
  const cursors: (string | undefined)[] = [undefined];
  const visited = new Set<string>();
  let currentCursor: string | undefined;
  let nextCursor: string | null | undefined;

  // One collection query per page is needed because EmDash returns cursor,
  // not totalPages or offset. Skip re-fetching first page when available.
  for (let index = 0; index < 1000; index++) {
    if (index === 0 && firstResult && !requestedCursor) {
      if (firstResult.error) throw firstResult.error;
      nextCursor = firstResult.nextCursor;
    } else {
      const result = await getEmDashCollection(collection, {
        ...query,
        ...(currentCursor ? { cursor: currentCursor } : {}),
      });
      if (result.error) throw result.error;
      nextCursor = result.nextCursor;
    }
    if (!nextCursor) break;
    if (visited.has(nextCursor)) throw new Error("Repeated cursor detected in pagination");
    visited.add(nextCursor);
    cursors.push(nextCursor);
    currentCursor = nextCursor;
    if (index === 999) throw new Error("Pagination exceeded 1000 pages; cannot determine final page safely");
  }

  const currentIndex = requestedCursor ? cursors.indexOf(requestedCursor) : 0;
  if (currentIndex === -1) throw new Error("Invalid or outdated pagination cursor");
  return cursors.map((cursor, index) => ({
    number: index + 1,
    href: href(cursor),
    current: index === currentIndex,
  }));
}
