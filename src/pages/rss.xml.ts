import type { APIRoute } from "astro";
import { getEmDashCollection } from "emdash";

import { loadSiteIdentity } from "@queries/site-identity";
import { getRssLanguage, resolveSiteLocale } from "@site/config/locale";
import { getSiteMessages } from "@site/config/messages";
import {
	absoluteUrl,
	entryHref,
	homeHref,
	localizePublicHref,
} from "@site/config/url-policy";

export const GET: APIRoute = async ({ site, url, currentLocale }) => {
	const locale = resolveSiteLocale(currentLocale);
	const messages = getSiteMessages(locale);
	const siteUrl = site?.toString() || url.origin;
	const { identity } = await loadSiteIdentity();
	const { siteTitle, siteTagline } = identity;

	const { entries: posts, error } = await getEmDashCollection("posts", {
		locale,
		orderBy: { published_at: "desc" },
		limit: 20,
	});

	if (error) {
		console.error(`[rss:${locale}] Failed to load posts:`, error);
		return new Response("Unable to build RSS feed", { status: 500 });
	}

	const items = posts
		.map((post) => {
			if (!post.data.publishedAt) return null;
			const pubDate = post.data.publishedAt.toUTCString();
			const postUrl = absoluteUrl(entryHref("posts", post, locale), siteUrl);
			const title = escapeXml(post.data.title || messages.common.untitled);
			const description = escapeXml(post.data.excerpt || "");

			return `    <item>
      <title>${title}</title>
      <link>${postUrl}</link>
      <guid isPermaLink="true">${postUrl}</guid>
      <pubDate>${pubDate}</pubDate>
      <description>${description}</description>
    </item>`;
		})
		.filter(Boolean)
		.join("\n");

	const feedHref = localizePublicHref("/rss.xml", locale);
	const channelHref = homeHref(locale);
	const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(siteTitle)}</title>
    <description>${escapeXml(siteTagline)}</description>
    <link>${absoluteUrl(channelHref, siteUrl)}</link>
    <atom:link href="${absoluteUrl(feedHref, siteUrl)}" rel="self" type="application/rss+xml"/>
    <language>${getRssLanguage(locale)}</language>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
${items}
  </channel>
</rss>`;

	return new Response(rss, {
		headers: {
			"Content-Type": "application/rss+xml; charset=utf-8",
			"Cache-Control": "public, max-age=3600",
		},
	});
};

const XML_ESCAPE_PATTERNS = [
	[/&/g, "&amp;"],
	[/</g, "&lt;"],
	[/>/g, "&gt;"],
	[/"/g, "&quot;"],
	[/'/g, "&apos;"],
] as const;

function escapeXml(str: string): string {
	let result = str;
	for (const [pattern, replacement] of XML_ESCAPE_PATTERNS) {
		result = result.replace(pattern, replacement);
	}
	return result;
}
