/**
 * Align EmDash collection sitemap URLs with the canonical legacy permalink map.
 * Only rewrite <url><loc> and xhtml:link/@href; image URLs, dates and indexes
 * must be left untouched. This function never queries CMS or changes routing.
 */
export type LegacyPathLookup = (pathname: string) => string | undefined;

const decodeXml = (text: string): string => text.replace(/&(?:amp|quot|apos|lt|gt|#\d+|#x[0-9a-f]+);/gi, (entity) => {
  const named: Record<string, string> = { '&amp;': '&', '&quot;': '"', '&apos;': "'", '&lt;': '<', '&gt;': '>' };
  const lowered = entity.toLowerCase();
  if (lowered in named) return named[lowered];
  const point = lowered.startsWith('&#x') ? Number.parseInt(lowered.slice(3, -1), 16) : Number.parseInt(lowered.slice(2, -1), 10);
  return point > 0 && point <= 0x10ffff && !(point >= 0xd800 && point <= 0xdfff) ? String.fromCodePoint(point) : entity;
});
const encodeXml = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

export function rewriteLegacySitemapUrl(rawValue: string, lookup: LegacyPathLookup): string {
  const decoded = decodeXml(rawValue);
  let url: URL;
  try { url = new URL(decoded); } catch { return rawValue; }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return rawValue;
  // A URL with an encoded path, a locale prefix or a collection without a
  // corresponding mapping is left unchanged; the lookup is authoritative.
  const oldPath = lookup(url.pathname);
  if (!oldPath || !oldPath.startsWith('/') || oldPath.startsWith('//')) return rawValue;
  url.pathname = oldPath;
  return encodeXml(url.toString());
}

export function rewriteLegacySitemapXml(xml: string, lookup: LegacyPathLookup): string {
  // Preserve sitemap index, unrelated XML and non-URL markup verbatim.
  if (!/<urlset\b/i.test(xml)) return xml;
  return xml.replace(/<url\b[^>]*>[\s\S]*?<\/url>/gi, (urlBlock) => {
    let updated = urlBlock.replace(/(<loc\s*>)([^<]*)(<\/loc\s*>)/gi, (_full, open: string, value: string, close: string) =>
      `${open}${rewriteLegacySitemapUrl(value, lookup)}${close}`);
    updated = updated.replace(/(<xhtml:link\b[^>]*?\bhref\s*=\s*)(["'])([^"']*)(\2)/gi, (_full, prefix: string, quote: string, value: string) =>
      `${prefix}${quote}${rewriteLegacySitemapUrl(value, lookup)}${quote}`);
    return updated;
  });
}

/** Restrict rewriting to standard EmDash collection sitemap endpoints. */
export function isLegacyCollectionSitemap(pathname: string): boolean {
  return /^\/sitemap-(?:posts|pages|products|services)\.xml$/i.test(pathname);
}
