export type NavigationOrientation = "horizontal" | "vertical";

/** Presentation-ready navigation tree item. Route matching remains caller-owned. */
export interface NavigationItemData {
	label: string;
	url: string;
	target?: string | null;
	current?: boolean;
	children?: readonly NavigationItemData[] | null;
}

/** Presentation-ready breadcrumb item. The current page normally omits href. */
export interface BreadcrumbItemData {
	label: string;
	href?: string | null;
}

/** Presentation-ready locale destination. Locale semantics remain caller-owned. */
export interface LocaleLinkData {
	locale: string;
	label: string;
	href: string;
	current?: boolean;
}
