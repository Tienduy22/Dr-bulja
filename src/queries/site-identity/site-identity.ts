import { getSiteSettingsWithCacheHint } from "emdash";

/** Resolved media reference from getSiteSettingsWithCacheHint(). */
export interface MediaReference {
	mediaId: string;
	alt?: string;
	url?: string;
}

export interface SiteIdentitySettings {
	title?: string;
	tagline?: string;
	logo?: MediaReference;
	favicon?: MediaReference;
}

export interface SiteIdentity {
	siteTitle: string;
	siteTagline: string;
	siteLogo: MediaReference | null;
}

const DEFAULT_SITE_TITLE = "My Site";
const DEFAULT_SITE_TAGLINE = "Content and updates.";

function resolveSiteIdentity(settings?: SiteIdentitySettings): SiteIdentity {
	return {
		siteTitle: settings?.title ?? DEFAULT_SITE_TITLE,
		siteTagline: settings?.tagline ?? DEFAULT_SITE_TAGLINE,
		siteLogo: settings?.logo?.url ? settings.logo : null,
	};
}

/**
 * Shared site-identity query capability.
 *
 * Owns reading site settings together with fallback normalization and returns
 * the cache hint so each caller can attach the same settings dependency to its
 * own response cache.
 */
export async function loadSiteIdentity() {
	const { data, cacheHint } = await getSiteSettingsWithCacheHint();

	return {
		identity: resolveSiteIdentity(data),
		cacheHint,
	};
}
