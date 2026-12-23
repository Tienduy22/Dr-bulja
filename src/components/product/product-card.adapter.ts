import type { MediaValue } from "emdash";
import { selectSquareEntryImage } from "@components/media";
import type { TermListItem } from "@components/content";
import type { ProductCardDataProps } from "./product-card";
import type { ProductAttribute } from "./product-meta";

export interface ProductCardSource {
	data: {
		title: string;
		excerpt?: string | null;
		featured_image?: MediaValue | string | null;
		content_html?: string | null;
		scientific_figures?: unknown;
	};
}

export interface ProductCardAdapterOptions {
	href: string;
	attributes?: readonly ProductAttribute[];
	types?: readonly TermListItem[];
	tags?: readonly TermListItem[];
}

/**
 * Pure adapter from the EmDash Product shape to the ProductCard presentation contract.
 * Query, request, cache, URL policy and Product field discovery remain caller-owned.
 */
export function toProductCardProps(
	product: ProductCardSource,
	{
		href,
		attributes = [],
		types = [],
		tags = [],
	}: ProductCardAdapterOptions,
): ProductCardDataProps {
	return {
		title: product.data.title,
		href,
		excerpt: product.data.excerpt,
		featuredImage: selectSquareEntryImage(product.data) as MediaValue | string | null | undefined,
		attributes,
		types,
		tags,
	};
}
