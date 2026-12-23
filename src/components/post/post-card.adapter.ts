import type { ContentBylineCredit, MediaValue } from "emdash";
import type { TermListItem } from "@components/content";
import type {
	PostCardAuthor,
	PostCardDataProps,
} from "./post-card";


export interface PostCardSource {
	data: {
		title: string;
		excerpt?: string | null;
		featured_image?: MediaValue | string | null;
		publishedAt?: Date | null;
		published_original?: string | null;
		content_html?: string | null;
		bylines?: ContentBylineCredit[] | null;
	};
}

export interface PostCardAdapterOptions {
	href: string;
	categories?: readonly TermListItem[];
	tags?: readonly TermListItem[];
	formatDate: (date: Date | null | undefined) => string;
}

/**
 * Pure adapter from the EmDash Post shape to the PostCard presentation contract.
 * Query, request, cache and URL policy remain caller-owned.
 */
export function toPostCardProps(
	post: PostCardSource,
	{
		href,
		categories = [],
		tags = [],
		formatDate,
	}: PostCardAdapterOptions,
): PostCardDataProps {
	const original=post.data.published_original;
	const date = original && /^\d{4}-\d{2}-\d{2} /.test(original)
		? new Date(original.replace(" ", "T")+"Z")
		: post.data.publishedAt;
	const label = formatDate(date);
	const authors: PostCardAuthor[] = (post.data.bylines ?? []).map((credit) => ({
		displayName: credit.byline.displayName,
		avatarMediaId: credit.byline.avatarMediaId,
		roleLabel: credit.roleLabel,
	}));

	return {
		title: post.data.title,
		href,
		excerpt: post.data.excerpt,
		featuredImage: post.data.featured_image,
		published:
			date && label
				? {
						label,
						datetime: date.toISOString(),
					}
				: undefined,
		readingTime: (() => {
			const text = (post.data.content_html ?? "").replace(/<[^>]*>/g, " ").trim();
			return text ? Math.max(1, Math.ceil(text.split(/\s+/).length / 200)) : undefined;
		})(),
		categories,
		tags,
		authors,
	};
}
