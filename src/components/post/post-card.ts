import type { MediaValue } from "emdash";
import type { TermListItem } from "@components/content";
import type {
	PostMetaAuthor,
	PostPublishedValue,
} from "./post-meta";

export type PostCardVariant = "vertical" | "compact";
export type PostCardHeadingLevel = 2 | 3 | 4;

/** Kept as the Card-facing alias for the shared Post metadata author contract. */
export type PostCardAuthor = PostMetaAuthor;

/** Presentation-ready Post card contract owned by the component domain. */
export interface PostCardDataProps {
	title: string;
	href: string;
	excerpt?: string | null;
	featuredImage?: MediaValue | string | null;
	published?: PostPublishedValue;
	readingTime?: number;
	categories?: readonly TermListItem[];
	tags?: readonly TermListItem[];
	authors?: readonly PostMetaAuthor[];
}
