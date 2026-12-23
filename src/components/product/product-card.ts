import type { MediaValue } from "emdash";
import type { TermListItem } from "@components/content";
import type { ProductAttribute } from "./product-meta";

export type ProductCardHeadingLevel = 2 | 3 | 4;

/** Presentation-ready Product card contract owned by the component domain. */
export interface ProductCardDataProps {
	title: string;
	href: string;
	excerpt?: string | null;
	featuredImage?: MediaValue | string | null;
	attributes?: readonly ProductAttribute[];
	types?: readonly TermListItem[];
	tags?: readonly TermListItem[];
}
