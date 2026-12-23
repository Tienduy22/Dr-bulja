import type { CacheHint } from "emdash";

/**
 * Gộp nhiều cacheHint thành một: hợp các tag, giữ lastModified mới nhất.
 * Cùng ngữ nghĩa với việc gọi `Astro.cache.set()` nhiều lần trên Astro 7.3.
 */
export function mergeCacheHints(
  ...hints: ReadonlyArray<CacheHint | null | undefined>
): CacheHint {
  const tags = new Set<string>();
  let lastModified: Date | undefined;

  for (const hint of hints) {
    if (!hint) continue;

    for (const tag of hint.tags ?? []) tags.add(tag);

    if (
      hint.lastModified &&
      (!lastModified || hint.lastModified > lastModified)
    ) {
      lastModified = hint.lastModified;
    }
  }

  return {
    ...(tags.size > 0 ? { tags: [...tags] } : {}),
    ...(lastModified ? { lastModified } : {}),
  };
}
