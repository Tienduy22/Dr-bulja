import { getEmDashCollection } from "emdash";
import type { NumberedPage } from "./index";

type Query = NonNullable<Parameters<typeof getEmDashCollection>[1]>;
type CursorQuery = Omit<Query, "cursor" | "offset"> & { offset?: never };

/** Exact count using the already-resolved cursor chain. A final-page query is
 * required because EmDash does not expose an offset or a total-count field. */
export async function loadTotalFromPagination(
  collection: Parameters<typeof getEmDashCollection>[0],
  query: CursorQuery,
  pages: readonly NumberedPage[],
  currentPageLength: number,
): Promise<number> {
  if (pages.length === 0) return 0;
  const limit = typeof query.limit === "number" ? query.limit : 20;
  const last = pages[pages.length - 1];
  if (last.current) return (pages.length - 1) * limit + currentPageLength;
  const href = new URL(last.href, "https://local.invalid");
  const cursor = href.searchParams.get("cursor") || undefined;
  const result = await getEmDashCollection(collection, { ...query, ...(cursor ? { cursor } : {}) });
  if (result.error) throw result.error;
  return (pages.length - 1) * limit + result.entries.length;
}
