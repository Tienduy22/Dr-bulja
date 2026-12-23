import { defineMiddleware } from 'astro:middleware';
import { env } from 'cloudflare:workers';
import { findLegacyByModernPath, findLegacyByPath, internalEntryPath, normalizeLegacyPath } from './site/config/legacy-permalinks';
import { isLegacyCollectionSitemap, rewriteLegacySitemapXml } from './site/config/sitemap-legacy';
import {
  GEO_DEFAULT_LANGUAGE,
  GEO_LANGUAGE_CHOICE_PARAM,
  GEO_LANGUAGE_COOKIE,
  chooseGeoLanguage,
  destinationForLanguage,
  isAutomatedClient,
  isGeoLandingPath,
  isGeoLanguage,
  isPublishedGeoHome,
} from './site/config/geo-language-policy';

/** Existing public routes always take precedence over legacy entries. */
const reserved = new Set([
  '/', '/posts', '/products', '/services', '/search', '/about', '/contact',
  '/researches', '/patents', '/workshops', '/tutorials', '/solutions',
  '/rss.xml', '/robots.txt', '/sitemap.xml', '/favicon.ico', '/analytics-dashboard',
]);
const reservedPrefixes = ['/api/', '/_emdash/', '/_astro/', '/category/', '/tag/', '/type/'];
const isReserved = (path: string) => reserved.has(path.toLowerCase()) || reservedPrefixes.some(prefix => path.toLowerCase().startsWith(prefix));

/** No personalized redirects may be stored in a shared CDN/browser cache. */
function noStoreHeaders(): Headers {
  return new Headers({
    'Cache-Control': 'private, no-store, max-age=0',
    'Vary': 'Cookie, Accept-Language, User-Agent',
  });
}

function localeCookie(locale: string, https: boolean): string {
  return `${GEO_LANGUAGE_COOKIE}=${encodeURIComponent(locale)}; Path=/; Max-Age=31536000; SameSite=Lax; HttpOnly${https ? '; Secure' : ''}`;
}

function temporaryRedirect(url: URL, selectedLanguage?: string): Response {
  const headers = noStoreHeaders();
  headers.set('Location', `${url.pathname}${url.search}${url.hash}`);
  if (selectedLanguage) headers.set('Set-Cookie', localeCookie(selectedLanguage, url.protocol === 'https:'));
  return new Response(null, { status: 302, headers });
}

function isHtmlNavigation(request: Request): boolean {
  const accept = request.headers.get('Accept');
  return !accept || accept.toLowerCase().includes('text/html');
}

function canChangeSiteLanguage(pathname: string): boolean {
  // Must not affect EmDash admin, APIs, feeds, sitemaps, static assets,
  // the image pipeline, or hidden/internal endpoints.
  if (pathname.startsWith('/_') || pathname.startsWith('/api/') || pathname.includes('/.')) return false;
  if (/\.(?:xml|json|txt|js|css|png|jpe?g|webp|svg|ico|pdf|woff2?|map)$/i.test(pathname)) return false;
  return true;
}

export const onRequest = defineMiddleware(async (context, next) => {
  const method = context.request.method;
  if (method !== 'GET' && method !== 'HEAD') return next();
  const current = normalizeLegacyPath(context.url.pathname);
  // Keep the target route's own internal render. originPathname persists across rewrites.
  const origin = normalizeLegacyPath(context.originPathname);
  if (current !== origin) return next();

  // An explicit language switch is a user action. It must take priority over
  // country detection, including when switching back to English at `/`.
  // Process only HTML GET navigation; query-based choice also works without JS.
  if (method === 'GET' && isHtmlNavigation(context.request) && canChangeSiteLanguage(current)) {
    const explicit = context.url.searchParams.get(GEO_LANGUAGE_CHOICE_PARAM);
    if (isGeoLanguage(explicit)) {
      return temporaryRedirect(destinationForLanguage(context.url, explicit), explicit);
    }
  }

  // Automatic geolocation applies ONLY on the canonical homepage, never on
  // WordPress content URLs, CMS endpoints or non-default locale routes.
  // Search crawlers must be able to fetch `/` as stable English HTML.
  if (method === 'GET' && isGeoLandingPath(current) &&
      isHtmlNavigation(context.request) &&
      !isAutomatedClient(context.request.headers.get('User-Agent')) &&
      ![...context.url.searchParams.keys()].some(key => /^(?:preview|draft|_emdash|__)/i.test(key))) {
    const stored = context.cookies.get(GEO_LANGUAGE_COOKIE)?.value;
    const country = (context.request as Request & { cf?: { country?: string } }).cf?.country;
    const choice = isGeoLanguage(stored)
      ? stored
      : chooseGeoLanguage(country, context.request.headers.get('Accept-Language'));
    // Automatic redirect is gated by a deployment allowlist for homepages
    // verified as Published. Staging and production are configured separately.
    // An absent/malformed binding fails safe to English-only.
    const approvedHomeLocales = (env as unknown as { GEO_PUBLISHED_HOME_LOCALES?: unknown }).GEO_PUBLISHED_HOME_LOCALES;
    if (choice !== GEO_DEFAULT_LANGUAGE && isPublishedGeoHome(choice, approvedHomeLocales)) {
      return temporaryRedirect(destinationForLanguage(context.url, choice));
    }
    // The root page must never be reused from a shared cache across IPs.
    const response = await next();
    const headers = new Headers(response.headers);
    const privacy = noStoreHeaders();
    headers.set('Cache-Control', privacy.get('Cache-Control')!);
    // Keep upstream Vary directives such as Accept-Encoding when present.
    for (const token of (privacy.get('Vary') ?? '').split(',').map(value => value.trim()).filter(Boolean)) {
      const existing = headers.get('Vary');
      if (existing === '*') break;
      if (!(existing ?? '').split(',').some(value => value.trim().toLowerCase() === token.toLowerCase())) {
        headers.set('Vary', existing ? `${existing}, ${token}` : token);
      }
    }
    return new Response([204, 304].includes(response.status) ? null : response.body, {
      status: response.status, statusText: response.statusText, headers,
    });
  }

  // EmDash 1.1.0 generates collection sitemap locs from CMS urlPattern,
  // bypassing entryHref()/legacyHref(). Rewrite only the emitted URLs that
  // correspond to a known WordPress permalink; leave all other XML intact.
  if (isLegacyCollectionSitemap(current)) {
    const response = await next();
    if (response.status !== 200 || !response.headers.get('content-type')?.includes('xml')) return response;
    const original = await response.text();
    const mapped = rewriteLegacySitemapXml(original, (path) => findLegacyByModernPath(path)?.legacyPath);
    if (mapped === original) return new Response(original, response);
    const headers = new Headers(response.headers);
    // The body changes; stale validators and byte lengths must not survive.
    for (const header of ['content-length', 'etag', 'content-md5', 'content-encoding']) headers.delete(header);
    return new Response(mapped, { status: response.status, statusText: response.statusText, headers });
  }
  if (!isReserved(current)) {
    const old = findLegacyByPath(current);
    if (old && normalizeLegacyPath(old.legacyPath).toLowerCase() === current.toLowerCase()
      && normalizeLegacyPath(internalEntryPath(old)).toLowerCase() !== current.toLowerCase()) {
      const target = new URL(internalEntryPath(old), context.url);
      // Keep query parameters such as ?preview; URL remains unchanged in the browser.
      target.search = context.url.search;
      return context.rewrite(target);
    }
  }
  const modern = findLegacyByModernPath(current);
  if (modern && normalizeLegacyPath(modern.legacyPath).toLowerCase() !== current.toLowerCase()) {
    const to = new URL(modern.legacyPath, context.url);
    // Do not forward tracking/search params to canonical permalink.
    return context.redirect(to.pathname, 301);
  }
  return next();
});
