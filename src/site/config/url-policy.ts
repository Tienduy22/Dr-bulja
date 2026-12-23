import { legacyHref } from "./legacy-permalinks";
import { getRelativeLocaleUrl } from "astro:i18n";
import { DEFAULT_SITE_LOCALE, SITE_LOCALES, type SiteLocale } from "./locale";

/**
 * URL policy của website — nơi duy nhất ánh xạ entry và term thành public URL.
 *
 * Module không query dữ liệu. Caller truyền locale đã resolve từ request; mọi
 * public href sau đó đi qua cùng một policy để default locale không có prefix
 * và non-default locale dùng prefix do Astro i18n cấu hình.
 */

export type RoutableCollection = "posts" | "pages" | "products" | "services";
export type RoutableTaxonomy = "category" | "tag" | "type";
export type ListableCollection = "posts" | "products" | "services";

const COLLECTION_BASE: Record<RoutableCollection, string> = {
  posts: "/posts",
  pages: "/pages",
  products: "/products",
  services: "/services",
};

const COLLECTION_INDEX: Record<ListableCollection, string> = {
  posts: "/posts",
  products: "/products",
  services: "/services",
};

const TAXONOMY_BASE: Record<RoutableTaxonomy, string> = {
  category: "/category",
  tag: "/tag",
  type: "/type",
};

const STRUCTURAL_PUBLIC_PATHS = new Set([
  "/",
  "/posts",
  "/products",
  "/services",
  "/search",
]);

export function isStructuralPublicPath(path: string): boolean {
  return STRUCTURAL_PUBLIC_PATHS.has(path);
}

export interface RoutableEntry {
  id: string;
  data: { slug?: string | null };
}

export interface RoutableTerm {
  slug: string;
  label: string;
}

export interface TermLink {
  label: string;
  href: string;
}

export function isRoutableCollection(
  value: string,
): value is RoutableCollection {
  return Object.prototype.hasOwnProperty.call(COLLECTION_BASE, value);
}

/**
 * Lấy slug public từ URL-facing `entry.id`.
 *
 * EmDash hiện trả `entry.id` như route identifier. Một số loader/version có
 * thể kèm locale segment (ví dụ `en/my-post`), nên chỉ lấy segment cuối thay
 * vì dựa vào `entry.data.slug`.
 */
export function entrySlug(entry: RoutableEntry): string {
  return entry.id.split("/").filter(Boolean).at(-1) || entry.id;
}

/** Localize một pathname nội bộ bằng chính Astro i18n config. */
export function localizePath(
  path: string,
  locale: SiteLocale = DEFAULT_SITE_LOCALE,
): string {
  const normalizedPath = path.replace(/^\/+/, "");
  return getRelativeLocaleUrl(locale, normalizedPath);
}

export function homeHref(locale: SiteLocale = DEFAULT_SITE_LOCALE): string {
  return getRelativeLocaleUrl(locale, "");
}

export function entryHref(
  collection: RoutableCollection,
  entry: RoutableEntry,
  locale: SiteLocale = DEFAULT_SITE_LOCALE,
): string {
  const oldPath = legacyHref(collection, entrySlug(entry));
  if (oldPath && locale === DEFAULT_SITE_LOCALE) return oldPath;
  return localizePath(
    `${COLLECTION_BASE[collection]}/${encodeURIComponent(entrySlug(entry))}`,
    locale,
  );
}

/** Build a public URL for a known translated slug without fabricating an entry. */
export function translationHref(
  collection: RoutableCollection,
  slug: string,
  locale: SiteLocale = DEFAULT_SITE_LOCALE,
): string {
  const original = locale === DEFAULT_SITE_LOCALE ? legacyHref(collection, slug) : undefined;
  if (original) return original;
  return localizePath(
    `${COLLECTION_BASE[collection]}/${encodeURIComponent(slug)}`,
    locale,
  );
}

export function collectionIndexHref(
  collection: ListableCollection,
  locale: SiteLocale = DEFAULT_SITE_LOCALE,
): string {
  return localizePath(COLLECTION_INDEX[collection], locale);
}

export function termHref(
  taxonomy: RoutableTaxonomy,
  term: Pick<RoutableTerm, "slug">,
  locale: SiteLocale = DEFAULT_SITE_LOCALE,
): string {
  // Canonical public archives mirror the CMS navigation paths for post categories.
  if (taxonomy === "category" && ["researches","patents","workshops","tutorials","solutions"].includes(term.slug)) {
    return localizePath(`/${term.slug}`, locale);
  }
  return localizePath(`${TAXONOMY_BASE[taxonomy]}/${encodeURIComponent(term.slug)}`, locale);
}

export function toTermLinks(
  taxonomy: RoutableTaxonomy,
  terms: readonly RoutableTerm[],
  locale: SiteLocale = DEFAULT_SITE_LOCALE,
): TermLink[] {
  return terms.map((term) => ({
    label: term.label,
    href: termHref(taxonomy, term, locale),
  }));
}

/**
 * Localize URL nội bộ do CMS/menu/widget trả về.
 * External URL, hash/query-only URL, EmDash internal routes và URL đã có locale
 * prefix được giữ nguyên.
 */
export function localizePublicHref(
  href: string,
  locale: SiteLocale = DEFAULT_SITE_LOCALE,
): string {
  if (!href || href.startsWith("#") || href.startsWith("?")) return href;
  if (/^[a-z][a-z\d+.-]*:/i.test(href) || href.startsWith("//")) return href;
  if (!href.startsWith("/") || href.startsWith("/_emdash/")) return href;
  if (/^\/(?:api|_astro|drb-approved|assets|_image)(?:\/|$)/.test(href)) return href;

  const match = href.match(/^([^?#]*)([?#].*)?$/);
  const pathname = match?.[1] || href;
  const suffix = match?.[2] || "";
  const firstSegment = pathname.split("/").filter(Boolean)[0];

  // Custom/editor links may intentionally point to another locale.
  if (
    firstSegment &&
    (SITE_LOCALES as readonly string[]).includes(firstSegment)
  ) {
    return href;
  }

  return `${localizePath(pathname, locale)}${suffix}`;
}

/** Href cho kết quả search. Search trả slug riêng; không giả lập ContentEntry. */
export function searchResultHref(
  result: {
    collection?: string | null;
    slug?: string | null;
    id: string;
  },
  locale: SiteLocale = DEFAULT_SITE_LOCALE,
): string | null {
  if (
    !result.collection ||
    !isRoutableCollection(result.collection) ||
    !result.slug
  ) {
    return null;
  }

  const oldPath = legacyHref(result.collection, result.slug);
  if (oldPath && locale === DEFAULT_SITE_LOCALE) return oldPath;
  return localizePath(
    `${COLLECTION_BASE[result.collection]}/${encodeURIComponent(result.slug)}`,
    locale,
  );
}

/** Route map cho EmDash LiveSearch theo locale của request. */
export function liveSearchRouteMapFor(
  locale: SiteLocale = DEFAULT_SITE_LOCALE,
): Record<RoutableCollection, string> {
  return {
    posts: localizePath(`${COLLECTION_BASE.posts}/:slug`, locale),
    pages: localizePath(`${COLLECTION_BASE.pages}/:slug`, locale),
    products: localizePath(`${COLLECTION_BASE.products}/:slug`, locale),
    services: localizePath(`${COLLECTION_BASE.services}/:slug`, locale),
  };
}

/** URL tuyệt đối cho RSS/canonical khi caller có origin/site URL. */
export function absoluteUrl(path: string, siteUrl: string | URL): string {
  return new URL(path, siteUrl).toString();
}
