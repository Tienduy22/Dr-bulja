import { getTaxonomyTermsWithCacheHint, getTerm } from "emdash";
import type { CacheHint, TaxonomyTerm } from "emdash";

export interface LoadTermOptions {
  locale?: string;
}

export interface TermResult {
  term: TaxonomyTerm | null;
  cacheHint: CacheHint;
  error?: Error;
}

/**
 * Shared orchestration for taxonomy archive routes (category, tag, type).
 * The term lookup and taxonomy cache tag always use the same locale.
 */
export async function loadTerm(
  taxonomy: string,
  slug: string | null | undefined,
  options: LoadTermOptions = {},
): Promise<TermResult> {
  if (!slug) return { term: null, cacheHint: {} };

  const localeOptions = options.locale ? { locale: options.locale } : {};

  try {
    const [term, termList] = await Promise.all([
      getTerm(taxonomy, slug, {
        includeCounts: false,
        ...localeOptions,
      }),
      getTaxonomyTermsWithCacheHint(taxonomy, {
        includeCounts: false,
        ...localeOptions,
      }),
    ]);

    return { term, cacheHint: termList.cacheHint };
  } catch (cause) {
    const error =
      cause instanceof Error
        ? cause
        : new Error(`Failed to load ${taxonomy} term`, { cause });

    return { term: null, cacheHint: {}, error };
  }
}
