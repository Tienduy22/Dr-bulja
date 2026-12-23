import type { LocaleLinkData } from "@components/navigation";
import { SITE_LOCALES, isSiteLocale, type SiteLocale } from "./locale";
import {
  isRoutableCollection,
  isStructuralPublicPath,
  localizePath,
  translationHref,
  type RoutableCollection,
} from "./url-policy";

interface TranslationSummary {
  locale: string;
  slug: string | null;
  status: string;
}

function normalizePathname(pathname: string): string {
  if (!pathname || pathname === "/") return "/";
  return `/${pathname.split("/").filter(Boolean).join("/")}`;
}

/** Remove the configured locale prefix while keeping the application route. */
export function unlocalizePathname(pathname: string): string {
  const segments = pathname.split("/").filter(Boolean);
  const first = segments[0];

  if (first && (SITE_LOCALES as readonly string[]).includes(first)) {
    segments.shift();
  }

  return normalizePathname(`/${segments.join("/")}`);
}

/**
 * Locale links for route shapes whose path is identical in every locale.
 * Detail routes and taxonomy routes are deliberately excluded because their
 * translated slugs can differ.
 */
export function structuralLocaleLinks(
  url: URL,
  currentLocale: SiteLocale,
  labels: Record<SiteLocale, string>,
): LocaleLinkData[] {
  const path = unlocalizePathname(url.pathname);
  if (!isStructuralPublicPath(path)) return [];

  return SITE_LOCALES.map((locale) => ({
    locale,
    label: labels[locale],
    href: `${localizePath(path, locale)}${url.search}`,
    current: locale === currentLocale,
  }));
}

/**
 * Locale links for EmDash content translations. Only published translations
 * with a real slug are public destinations; draft/scheduled siblings are not
 * exposed by the switcher.
 */
export function contentTranslationLocaleLinks(
  collection: string,
  translations: readonly TranslationSummary[],
  currentLocale: SiteLocale,
  labels: Record<SiteLocale, string>,
  publicRoute?: string,
): LocaleLinkData[] {
  if (!isRoutableCollection(collection)) return [];

  const byLocale = new Map<SiteLocale, string>();

  for (const translation of translations) {
    if (
      translation.status !== "published" ||
      !translation.slug ||
      !isSiteLocale(translation.locale) ||
      !SITE_LOCALES.includes(translation.locale)
    ) {
      continue;
    }

    byLocale.set(
      translation.locale,
      collection === "pages" && publicRoute
        ? localizePath(publicRoute, translation.locale)
        : translationHref(
            collection as RoutableCollection,
            translation.slug,
            translation.locale,
          ),
    );
  }

  return SITE_LOCALES.flatMap((locale) => {
    const href = byLocale.get(locale);
    if (!href) return [];

    return [
      {
        locale,
        label: labels[locale],
        href,
        current: locale === currentLocale,
      } satisfies LocaleLinkData,
    ];
  });
}
