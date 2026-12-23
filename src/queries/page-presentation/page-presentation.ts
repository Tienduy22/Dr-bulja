import { getEmDashCollection, getEmDashEntry } from "emdash";
import type { SiteLocale } from "@site/config/locale";
import { mergeCacheHints } from "../_shared/cache";
import { readPageFields } from "@site/config/page-blocks";

function normalizeRoute(route: string): string {
  return `/${route.split("/").filter(Boolean).join("/")}`.replace(/^\/$/, "/");
}

/**
 * A landing page has a stable `site_route`, but its public slug differs per
 * locale (home, accueil, startseite, inicio, ...). Resolve the locale-specific
 * record FIRST. Looking up the English slug in another locale can return a
 * fallback record or an incomplete result, silently removing CMS block text.
 *
 * A list entry and a detail entry are both valid EmDash content entries. We
 * prefer a detail fetched using the database ULID; if a loader only exposes
 * the complete block payload in its listing, retain that published entry.
 */
export async function loadPagePresentation(slug: string, locale: SiteLocale) {
  const route = normalizeRoute(slug === "home" ? "/" : `/${slug}/`);
  const pages = await getEmDashCollection("pages", { locale, status: "published", limit: 100 });
  if (pages.error) {
    return { page: null, pageError: pages.error, pageCacheHint: pages.cacheHint, heroImage: null };
  }

  const matchedBySiteRoute = pages.entries.find((entry) => {
    const fields = readPageFields(entry.data);
    return typeof fields.site_route === "string" && normalizeRoute(fields.site_route) === route;
  });
  // The Services overview is a migrated WordPress Page. Its translated
  // slugs differ, but every published sibling retains legacy_route=/services/.
  // Only use the legacy identity for this overview when site_route is absent;
  // explicit site_route remains authoritative for all other landing pages.
  const matched = matchedBySiteRoute ?? (slug === "services"
    ? pages.entries.find((entry) => {
        const fields = readPageFields(entry.data);
        const hasSiteRoute = typeof fields.site_route === "string" && fields.site_route.trim() !== "";
        return !hasSiteRoute && typeof fields.legacy_route === "string" &&
          normalizeRoute(fields.legacy_route) === route;
      })
    : undefined);

  if (matched) {
    const detail = await getEmDashEntry("pages", matched.data.id, { locale });
    const listFields = readPageFields(matched.data);
    const detailFields = detail.entry ? readPageFields(detail.entry.data) : {};
    const blockCount = (fields: Record<string, unknown>) =>
      Array.isArray(fields.layout) ? fields.layout.length : 0;
    const completeDetail = detail.entry && !detail.fallbackLocale &&
      (blockCount(detailFields) > 0 || blockCount(listFields) === 0);
    const page = completeDetail && detail.entry ? detail.entry : matched;
    const fields = readPageFields(page.data);
    const cacheHint = mergeCacheHints(pages.cacheHint, detail.cacheHint);
    // Do not render arrows and empty headings if the CMS block layout has not
    // loaded. This is a data-contract failure, not a language translation.
    if (slug === "home" && (!fields.home_hero_about_cta || !fields.home_hero_contact_cta || !fields.home_hero_kicker)) {
      return {
        page: null,
        pageError: new Error(`[home:${locale}] Published Page has no usable home_hero CMS blocks`),
        pageCacheHint: cacheHint,
        heroImage: null,
      };
    }
    return { page, pageError: null, pageCacheHint: cacheHint, heroImage: fields.hero_background ?? null };
  }

  // Retain the direct lookup for older pages without a stable route identity.
  // Never use an English homepage slug in another locale.
  if (slug === "home") {
    return { page: null, pageError: null, pageCacheHint: pages.cacheHint, heroImage: null };
  }
  const direct = await getEmDashEntry("pages", slug, { locale });
  const page = !direct.fallbackLocale && direct.entry ? direct.entry : null;
  const fields = readPageFields(page?.data);
  return {
    page,
    pageError: direct.error,
    pageCacheHint: mergeCacheHints(pages.cacheHint, direct.cacheHint),
    heroImage: fields.hero_background ?? null,
  };
}
