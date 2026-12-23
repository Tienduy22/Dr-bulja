import type { MediaValue } from "emdash";

/** Static gallery topologies supported by the shared content gallery. */
export type ContentGalleryLayout = "grid" | "masonry" | "scroller";

/** Column count used by Grid and Masonry layouts. */
export type ContentGalleryColumns = 1 | 2 | 3 | 4 | 5 | 6;

/** Presentation-ready media item selected by the caller. */
export interface ContentGalleryItem {
	image?: MediaValue | string | null;
}
