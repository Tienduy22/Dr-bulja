/**
 * Resolve an EmDash media-like value to a URL usable by presentation.
 *
 * Compatibility boundary: `/_emdash/api/media/file/` is EmDash-specific knowledge.
 * Keep this route isolated here and re-verify it whenever the EmDash Compatibility Set changes.
 * The helper stays pure: no query and no Astro dependency. When `origin` is omitted,
 * internal media references remain relative so components can render them.
 */
export function resolveMediaUrl(
	image: unknown,
	origin = "",
): string | undefined {
	if (typeof image === "string") {
        if (image.startsWith("/") && !image.startsWith("//")) return origin ? `${origin}${image}` : image;
        if (/^https?:\/\//i.test(image)) return image;
        return undefined;
    }
    if (!image || typeof image !== "object") return undefined;

	const value = image as Record<string, unknown>;
    // Seed/portable export wrappers and media library values are both supported.
    if (value.$media && typeof value.$media === "object") {
        return resolveMediaUrl(value.$media, origin);
    }

	const directUrl =
		(typeof value.src === "string" && value.src) ||
		(typeof value.url === "string" && value.url) ||
		undefined;

	if (directUrl) {
		if (directUrl.startsWith("http")) return directUrl;
		return origin ? `${origin}${directUrl}` : directUrl;
	}

	const meta = value.meta as Record<string, unknown> | undefined;
	const storageKey =
		(typeof meta?.storageKey === "string" ? meta.storageKey : undefined) ??
		(typeof value.id === "string" ? value.id : undefined);

	if (!storageKey) return undefined;

	const path = `/_emdash/api/media/file/${storageKey}`;
	return origin ? `${origin}${path}` : path;
}
