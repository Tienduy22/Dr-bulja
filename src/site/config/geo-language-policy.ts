import registry from './locale-registry.json' with { type: 'json' };
import territoryLanguages from './country-language-map.json' with { type: 'json' };

/** Client policy only: never query EmDash or a geolocation API at request time. */
export type GeoLanguage = keyof typeof registry.metadata;
export const GEO_LANGUAGE_COOKIE = 'drb_preferred_language';
export const GEO_LANGUAGE_CHOICE_PARAM = 'site_lang';
export const GEO_DEFAULT_LANGUAGE = registry.defaultLocale as GeoLanguage;
const ENABLED_LANGUAGES = registry.locales as readonly string[];

export function isGeoLanguage(input: unknown): input is GeoLanguage {
  return typeof input === 'string' && ENABLED_LANGUAGES.includes(input);
}

/** Return a matching supported locale, not an unsupported regional variant. */
export function browserLanguage(language: string): GeoLanguage | null {
  const name = language.trim().replace(/_/g, '-').toLowerCase();
  if (!name || name === '*') return null;
  if (name === 'zh' || name.startsWith('zh-')) return isGeoLanguage('zh-CN') ? 'zh-CN' : null;
  const base = name.split('-', 1)[0];
  return isGeoLanguage(base) ? base : null;
}

/** Respect Accept-Language q-values; q=0 explicitly means unacceptable. */
export function firstSupportedBrowserLanguage(header: string | null | undefined): GeoLanguage | null {
  if (!header) return null;
  const requested = header.split(',').map((part, position) => {
    const segments = part.trim().split(';');
    const locale = browserLanguage(segments[0] ?? '');
    const rawQ = segments.slice(1).find(param => /^\s*q\s*=/i.test(param));
    const q = rawQ ? Number(rawQ.split('=')[1]?.trim()) : 1;
    return { locale, position, q: Number.isFinite(q) && q >= 0 && q <= 1 ? q : 0 };
  });
  requested.sort((a, b) => b.q - a.q || a.position - b.position);
  return requested.find(candidate => candidate.q > 0 && candidate.locale)?.locale ?? null;
}

export function normalizeCountry(country: string | null | undefined): string | null {
  const code = country?.trim().toUpperCase();
  return code && /^[A-Z]{2}$/.test(code) && !['XX', 'T1', 'ZZ'].includes(code) ? code : null;
}

/**
 * Unicode CLDR ranks supported languages by reported territorial population.
 * - One official (or de-facto official) candidate: use that language.
 * - Several official candidates: use the browser's supported preference when
 *   present, otherwise use the highest-population official language.
 * - No supported official candidate: use browser preference, then the largest
 *   CLDR-supported population estimate, then English.
 *
 * Browser language is a user-controlled signal; IP country is approximate.
 * The ranking cannot measure technical literacy or guarantee comprehension.
 */
export function chooseGeoLanguage(country: string | null | undefined, acceptLanguage?: string | null): GeoLanguage {
  const region = normalizeCountry(country);
  const row = region
    ? (territoryLanguages.countries as Record<string, {primary: string[]; ranked: string[]}>)[region]
    : undefined;
  const primary = (row?.primary ?? []).filter(isGeoLanguage);
  const ranked = (row?.ranked ?? []).filter(isGeoLanguage);
  const browser = firstSupportedBrowserLanguage(acceptLanguage);

  if (primary.length === 1) return primary[0];
  if (primary.length > 1) {
    if (browser && (primary.includes(browser) || ranked.includes(browser))) return browser;
    return primary[0];
  }
  return browser ?? ranked[0] ?? GEO_DEFAULT_LANGUAGE;
}

/** Guard against sending a visitor to an unpublished localized homepage.
 * Set GEO_PUBLISHED_HOME_LOCALES only after CMS and public-page review.
 * An absent/empty binding is deliberately English-only.
 */
export function isPublishedGeoHome(locale: GeoLanguage, publishedLocales: unknown): boolean {
  if (locale === GEO_DEFAULT_LANGUAGE) return true;
  if (typeof publishedLocales !== 'string') return false;
  const approved = publishedLocales.split(',').map(value => value.trim()).filter(isGeoLanguage);
  return approved.includes(locale);
}

/** Only the unprefixed homepage is an automatic geo landing page.
 * Deep links and original WordPress permalinks must not be geo-redirected.
 */
export function isGeoLandingPath(pathname: string): boolean {
  return pathname === '/';
}

export function isAutomatedClient(userAgent: string | null | undefined): boolean {
  return /(?:bot|crawler|spider|slurp|facebookexternalhit|twitterbot|linkedinbot|google-inspectiontool|headlesschrome|preview|lighthouse|pagespeed|curl|wget)/i.test(userAgent ?? '');
}

/** Adds an explicit choice to language-switcher links; SEO hreflang links stay clean. */
export function languageChoiceHref(href: string, locale: GeoLanguage): string {
  if (!isGeoLanguage(locale) || !href.startsWith('/') || href.startsWith('//')) return href;
  const target = new URL(href, 'https://locale-selection.invalid');
  target.searchParams.set(GEO_LANGUAGE_CHOICE_PARAM, locale);
  return `${target.pathname}${target.search}${target.hash}`;
}

export function destinationForLanguage(current: URL, locale: GeoLanguage): URL {
  const target = new URL(current);
  target.searchParams.delete(GEO_LANGUAGE_CHOICE_PARAM);
  if (target.pathname === '/' && locale !== GEO_DEFAULT_LANGUAGE) {
    target.pathname = `/${locale}/`;
  }
  return target;
}
