/** Public cross-domain content presentation and behavior API. */
export { default as Accordion } from "./Accordion.astro";
export { default as Carousel } from "./Carousel.astro";
export { default as ContentGallery } from "./ContentGallery.astro";
export { default as ContentHeader } from "./ContentHeader.astro";
export { default as Prose } from "./Prose.astro";
export { default as ReadingFrame } from "./ReadingFrame.astro";
export { default as Tabs } from "./Tabs.astro";
export { default as TermList } from "./TermList.astro";
export { default as Toc } from "./Toc.astro";
export { default as WidgetAreaBlock } from "./WidgetAreaBlock.astro";

export type {
	ContentGalleryColumns,
	ContentGalleryItem,
	ContentGalleryLayout,
} from "./content-gallery";
export type { TermListItem } from "./term-list";

export type { ScientificFigureItem } from "./scientific-html";
