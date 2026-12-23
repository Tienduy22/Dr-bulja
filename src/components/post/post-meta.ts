/** Canonical Post metadata fields that PostMeta can render. */
export type PostMetaField =
	| "authors"
	| "published"
	| "readingTime"
	| "categories"
	| "tags";

/** Presentation density owned by PostMeta, not by page topology. */
export type PostMetaVariant = "default" | "compact";

/** Presentation-ready Post author used by PostMeta. */
export interface PostMetaAuthor {
	displayName: string;
	avatarMediaId?: string | null;
	roleLabel?: string | null;
}

/** Presentation-ready publication date supplied by the caller. */
export interface PostPublishedValue {
	label: string;
	datetime: string;
}
