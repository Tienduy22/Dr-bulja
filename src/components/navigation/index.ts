/** Public navigation presentation API. */
export { default as Breadcrumbs } from "./Breadcrumbs.astro";
export { default as LanguageSwitcher } from "./LanguageSwitcher.astro";
export { default as Navigation } from "./Navigation.astro";
export { default as NavigationItem } from "./NavigationItem.astro";

export type {
	BreadcrumbItemData,
	LocaleLinkData,
	NavigationItemData,
	NavigationOrientation,
} from "./navigation-types";
