import { getEmDashEntry, getTranslations } from "emdash";
import type { SiteLocale } from "@site/config/locale";

/**
 * Curated CMS fields intentionally store the stable original English slug.
 * Resolve that source entry to its actual published sibling instead of asking
 * EmDash to look up an English slug inside another locale (which can fallback).
 * A missing/draft translation is never silently replaced with English.
 */
export async function loadPublishedTranslatedReference(
  collection: "posts" | "products",
  sourceSlug: string,
  locale: SiteLocale,
) {
  const source = await getEmDashEntry(collection, sourceSlug, { locale: "en" });
  if (source.error || !source.entry) {
    return { entry: null, cacheHints: [source.cacheHint], error: source.error };
  }
  if (locale === "en") {
    return { entry: source.entry, cacheHints: [source.cacheHint], error: null };
  }
  const group = await getTranslations(collection, source.entry.data.id);
  if (group.error) {
    return { entry: null, cacheHints: [source.cacheHint], error: group.error };
  }
  const sibling = group.translations.find(
    (candidate) => candidate.locale === locale && candidate.status === "published" && candidate.slug,
  );
  if (!sibling?.slug) {
    return { entry: null, cacheHints: [source.cacheHint], error: null };
  }
  const translated = await getEmDashEntry(collection, sibling.slug, { locale });
  return {
    entry: translated.fallbackLocale ? null : translated.entry,
    cacheHints: [source.cacheHint, translated.cacheHint],
    error: translated.error,
  };
}
