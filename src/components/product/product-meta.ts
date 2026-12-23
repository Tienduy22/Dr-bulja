import type { HTMLAttributes } from "astro/types";

/** Product metadata sections that ProductMeta can render in caller-defined order. */
export type ProductMetaSection = "attributes" | "types" | "tags";

/** Presentation density owned by ProductMeta, not by page topology. */
export type ProductMetaVariant = "default" | "compact";

/**
 * Presentation-ready Product fact.
 * Price, availability, SKU, material or other facts can use this contract until
 * a richer domain-specific semantic contract is demonstrated by real content.
 */
export interface ProductAttribute {
	label: string;
	values?: readonly string[] | null;
	/** Inline-edit attributes of the source field, spread onto `<dd>`. */
	edit?: HTMLAttributes<"dd">;
}
