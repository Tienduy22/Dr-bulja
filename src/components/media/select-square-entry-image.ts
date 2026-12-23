/**
 * Select a near-square scientific image from within the same EmDash entry.
 * Never select generic Resources navigation art or repeated feature icons.
 * Dimension attributes originate from the migrated WordPress content and are
 * used only to rank candidates; the image object itself comes from EmDash.
 */
export function selectSquareEntryImage(entry: {
  featured_image?: unknown;
  content_html?: unknown;
  scientific_figures?: unknown;
}): unknown {
  const fallback = entry.featured_image;
  const html = typeof entry.content_html === "string" ? entry.content_html : "";
  const figures = Array.isArray(entry.scientific_figures) ? entry.scientific_figures : [];
  // Some published locale translations have original scientific figures but no
  // featured_image. Use an image FROM THAT ENTRY, never a borrowed stock photo.
  const firstScientificFigure = figures.find((figure) =>
    figure && typeof figure === "object" && (figure as { image?: unknown }).image
  ) as { image?: unknown } | undefined;
  if (!html || !figures.length) return fallback ?? firstScientificFigure?.image;

  const figureByKey = new Map<string, unknown>();
  for (const figure of figures) {
    if (figure && typeof figure === "object") {
      const f = figure as { key?: unknown; image?: unknown };
      if (typeof f.key === "string" && f.image) figureByKey.set(f.key, f.image);
    }
  }

  // The page's Resources cards / Main features icons are shared navigation
  // images, not images depicting the entry's technical subject.
  const contentOnly = html
    .replace(/<div\b[^>]*class=["'][^"']*\bresources\b[^"']*["'][^>]*>[\s\S]*?<\/div>/gi, "")
    .replace(/<div\b[^>]*class=["'][^"']*\bmain-features\b[^"']*["'][^>]*>[\s\S]*?<h2[^>]*>[\s\S]*?<\/h2>/gi, "<div>");
  const imageTags = contentOnly.match(/<img\b[^>]*>/gi) ?? [];
  const candidates: Array<{ image: unknown; score: number }> = [];
  for (const tag of imageTags) {
    const key = tag.match(/\bdata-emdash-figure-key=["']([^"']+)["']/i)?.[1];
    const width = Number(tag.match(/\bwidth=["'](\d+)["']/i)?.[1]);
    const height = Number(tag.match(/\bheight=["'](\d+)["']/i)?.[1]);
    if (!key || !figureByKey.has(key) || !width || !height) continue;
    if (width < 240 || height < 240) continue;
    if (/\b(?:resources|researches|workshops|patents|design-icon)\b/i.test(tag)) continue;
    const ratio = width / height;
    if (ratio < 0.85 || ratio > 1.15) continue;
    candidates.push({ image: figureByKey.get(key), score: Math.abs(Math.log(ratio)) });
  }
  candidates.sort((a, b) => a.score - b.score);
  return candidates[0]?.image ?? fallback ?? firstScientificFigure?.image;
}
