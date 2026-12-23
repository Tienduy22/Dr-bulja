/** Public Product semantic presentation API. */
export { default as ProductCard } from "./ProductCard.astro";
export { default as ProductMeta } from "./ProductMeta.astro";

export { toProductCardProps } from "./product-card.adapter";

export type {
	ProductCardDataProps,
	ProductCardHeadingLevel,
} from "./product-card";
export type {
	ProductCardAdapterOptions,
	ProductCardSource,
} from "./product-card.adapter";
export type {
	ProductAttribute,
	ProductMetaSection,
	ProductMetaVariant,
} from "./product-meta";
