/** Public Post semantic and integration presentation API. */
export { default as PostCard } from "./PostCard.astro";
export { default as PostComments } from "./PostComments.astro";
export { default as PostMeta } from "./PostMeta.astro";

export { toPostCardProps } from "./post-card.adapter";
export { getReadingTime } from "./reading-time";

export type {
	PostCardAuthor,
	PostCardDataProps,
	PostCardHeadingLevel,
	PostCardVariant,
} from "./post-card";
export type {
	PostCardAdapterOptions,
	PostCardSource,
} from "./post-card.adapter";
export type {
	PostMetaAuthor,
	PostMetaField,
	PostMetaVariant,
	PostPublishedValue,
} from "./post-meta";
