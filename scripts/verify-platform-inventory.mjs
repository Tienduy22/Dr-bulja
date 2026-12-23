import fs from "node:fs";
import path from "node:path";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { verificationExceptions } from "./platform-architecture.config.mjs";
import { createVerificationReport, parseVerifierArgs } from "./verification-report.mjs";

const cli = parseVerifierArgs();
const defaultRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const root = cli.root ? resolve(cli.root) : defaultRoot;
const report = createVerificationReport({
	verifier: "platform-inventory",
	repoRoot: root,
	json: cli.json,
	exceptions: verificationExceptions,
});

function assert(condition, message, meta = {}) {
	if (!condition) {
		report.error(meta.ruleId ?? "INV-CONTRACT-001", message, {
			file: meta.file,
			line: meta.line,
			hint: meta.hint,
			doc: meta.doc,
		});
	}
}

function read(rel) {
	const p = path.join(root, rel);
	return fs.existsSync(p) ? fs.readFileSync(p, "utf8") : "";
}

function walk(dir) {
	if (!fs.existsSync(dir)) return [];
	return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		const p = path.join(dir, entry.name);
		return entry.isDirectory() ? walk(p) : [p];
	});
}

const structurePrimitiveNames = [
	"Breakout",
	"Cluster",
	"Columns",
	"Container",
	"Grid",
	"Masonry",
	"Mosaic",
	"MosaicItem",
	"Overlay",
	"Rail",
	"Scroller",
	"Section",
	"Split",
	"Stack",
	"Sticky",
];

const structureRequired = [
	"src/structure/README.md",
	"src/structure/index.ts",
	...structurePrimitiveNames.map((name) => `src/structure/${name}.astro`),
];

const componentRequired = [
	"src/components/README.md",
	"src/components/content/index.ts",
	"src/components/content/Accordion.astro",
	"src/components/content/Carousel.astro",
	"src/components/content/ContentGallery.astro",
	"src/components/content/ContentHeader.astro",
	"src/components/content/Prose.astro",
	"src/components/content/Tabs.astro",
	"src/components/content/TermList.astro",
	"src/components/content/Toc.astro",
	"src/components/content/WidgetAreaBlock.astro",
	"src/components/media/index.ts",
	"src/components/media/Avatar.astro",
	"src/components/media/Lightbox.astro",
	"src/components/navigation/index.ts",
	"src/components/navigation/Breadcrumbs.astro",
	"src/components/navigation/Navigation.astro",
	"src/components/navigation/NavigationItem.astro",
	"src/components/page/index.ts",
	"src/components/page/PageBlocks.astro",
	"src/components/page/HeroBlock.astro",
	"src/components/page/FeatureGridBlock.astro",
	"src/components/page/MediaTextBlock.astro",
	"src/components/page/StatsBlock.astro",
	"src/components/page/FaqBlock.astro",
	"src/components/page/CtaBlock.astro",
	"src/components/post/index.ts",
	"src/components/post/PostCard.astro",
	"src/components/post/PostComments.astro",
	"src/components/post/PostMeta.astro",
	"src/components/product/index.ts",
	"src/components/product/ProductCard.astro",
	"src/components/product/ProductMeta.astro",
	"src/components/taxonomy/index.ts",
	"src/components/taxonomy/TaxonomyHeader.astro",
];

for (const rel of [...structureRequired, ...componentRequired]) {
	assert(
		fs.existsSync(path.join(root, rel)),
		`Missing canonical Platform inventory file: ${rel}`,
		{ ruleId: "INV-FILE-001", file: path.join(root, rel) },
	);
}

const structureFiles = walk(path.join(root, "src/structure")).filter((p) =>
	p.endsWith(".astro"),
);

const actualStructureNames = structureFiles
	.map((file) => path.basename(file, ".astro"))
	.sort();
const expectedStructureNames = [...structurePrimitiveNames].sort();

assert(
	JSON.stringify(actualStructureNames) === JSON.stringify(expectedStructureNames),
	`Canonical Platform structure grammar must match: ${expectedStructureNames.join(", ")}`,
	{ ruleId: "INV-STRUCTURE-SET-001", file: path.join(root, "src/structure") },
);

const componentFiles = walk(path.join(root, "src/components")).filter((p) =>
	p.endsWith(".astro"),
);

const forbiddenCalls = [
	"getEmDashEntry",
	"getEmDashCollection",
	"getTermsForEntries",
	"getTaxonomyTermsWithCacheHint",
	"getTerm(",
	"getSiteSettings(",
	"getSiteSettingsWithCacheHint(",
	"getMenu(",
	"getMenuWithCacheHint(",
];

for (const file of [...structureFiles, ...componentFiles]) {
	const source = fs.readFileSync(file, "utf8");
	const rel = path.relative(root, file).replaceAll("\\", "/");

	for (const call of forbiddenCalls) {
		assert(
			!source.includes(call),
			`${rel} contains direct data/query call: ${call}`,
			{ ruleId: "INV-PRESENTATION-001", file },
		);
	}

	if (rel.startsWith("src/structure/")) {
		assert(
			!/(?:from|import\s*\()\s*["']emdash(?:\/|["'])/.test(source),
			`${rel} must not import EmDash`,
			{ ruleId: "INV-STRUCTURE-001", file },
		);
	}
}

for (const file of structureFiles) {
	const source = fs.readFileSync(file, "utf8");
	const rel = path.relative(root, file).replaceAll("\\", "/");

	assert(
		!/\bmargin-(?:top|bottom|block)(?:-start|-end)?\s*:/.test(source),
		`${rel} must not own external block margin`,
		{ ruleId: "INV-STRUCTURE-001", file },
	);
}

const container = read("src/structure/Container.astro");
assert(container.includes("--container-gutter"), "Container must use the semantic gutter hook.");

const breakout = read("src/structure/Breakout.astro");
assert(breakout.includes("--wide-width"), "Breakout must use the shared width vocabulary.");

const columns = read("src/structure/Columns.astro");
assert(columns.includes("column-count"), "Columns must own continuous-flow fragmentation with CSS columns.");

const grid = read("src/structure/Grid.astro");
assert(grid.includes("display: grid"), "Grid must preserve grid topology.");
assert(grid.includes("--_grid-columns"), "Grid must preserve parent-controlled column topology.");

const split = read("src/structure/Split.astro");
assert(split.includes("--split-start") && split.includes("--split-end"), "Split must project its two-region ratio into layout columns.");

const rail = read("src/structure/Rail.astro");
for (const marker of [
	"container-name: layout-rail",
	'grid-template-areas: "rail main"',
	'grid-template-areas: "main rail"',
]) {
	assert(rail.includes(marker), `Rail missing topology contract: ${marker}`);
}

const mosaic = read("src/structure/Mosaic.astro");
assert(mosaic.includes("repeat(12"), "Mosaic must preserve the 12-track topology.");

const masonry = read("src/structure/Masonry.astro");
assert(masonry.includes("column-count"), "Masonry must keep a broadly compatible waterfall fallback.");
assert(masonry.includes("@supports (display: grid-lanes)"), "Masonry must keep its progressive enhancement gate.");
assert(!masonry.includes("margin-block-end"), "Masonry must not create external block margin for children.");

const overlay = read("src/structure/Overlay.astro");
assert(overlay.includes("grid-area: 1 / 1"), "Overlay must preserve same-frame layering.");

const sticky = read("src/structure/Sticky.astro");
assert(sticky.includes("--sticky-offset"), "Sticky must preserve a neutral offset hook.");
assert(sticky.includes("@container layout-rail"), "Sticky must follow Rail collapse behavior.");

const scroller = read("src/structure/Scroller.astro");
assert(!/tabindex\s*=/.test(scroller), "Scroller must not force tabindex.");

const tokens = read("src/styles/tokens.css");
for (const marker of [
	"--container-gutter",
	"--layout-gap-sm",
	"--layout-gap-md",
	"--layout-gap-lg",
	"--section-space-sm",
	"--section-space-md",
	"--section-space-lg",
	"--section-space-xl",
	"--rail-width-sm",
	"--rail-width-md",
	"--rail-width-lg",
	"--shadow-md",
]) {
	assert(tokens.includes(marker), `tokens.css thiếu platform token: ${marker}`);
}
for (const legacy of ["--gutter-width", "--meta-col-width", "--site-gutter", "--site-section-space"]) {
	assert(!tokens.includes(legacy), `tokens.css còn token/alias đã retire: ${legacy}`);
}

const prose = read("src/components/content/Prose.astro");
assert(prose.includes("PortableText"), "Prose phải giữ PortableText compatibility.");
assert(prose.includes("scale"), "Prose phải giữ typography scale contract.");

const toc = read("src/components/content/Toc.astro");
for (const marker of ["data-toc", "data-target", "data-heading-selector", "astro:before-swap", "astro:page-load"]) {
	assert(toc.includes(marker), `Toc thiếu lifecycle/DOM contract: ${marker}`);
}

const widget = read("src/components/content/WidgetAreaBlock.astro");
assert(widget.includes("<WidgetArea"), "WidgetAreaBlock phải render WidgetArea của EmDash.");

const postCard = read("src/components/post/PostCard.astro");
assert(postCard.includes("PostMeta"), "PostCard phải compose PostMeta thay vì tự tạo metadata renderer song song.");

const productCard = read("src/components/product/ProductCard.astro");
assert(productCard.includes("ProductMeta"), "ProductCard phải compose ProductMeta thay vì tự tạo metadata renderer song song.");

const retired = [
	"src/components/media/MediaFrame.astro",
	"src/components/page/PageHeader.astro",
	"src/components/page/blocks",
	"src/components/post/PostHeader.astro",
	"src/components/post/PostHero.astro",
	"src/components/post/PostContent.astro",
	"src/components/post/PostToc.astro",
	"src/components/product/ProductHeader.astro",
	"src/components/product/ProductHero.astro",
	"src/components/product/ProductContent.astro",
	"src/components/product/ProductGallery.astro",
];
for (const rel of retired) {
	assert(
		!fs.existsSync(path.join(root, rel)),
		`Retired canonical presentation path must stay absent: ${rel}`,
		{ ruleId: "INV-LEGACY-001", file: path.join(root, rel) },
	);
}

const packageJson = read("package.json");
if (packageJson) {
	const pkg = JSON.parse(packageJson);
	assert(
		pkg.scripts?.["verify:inventory"] === "node scripts/verify-platform-inventory.mjs",
		"package.json must register verify:inventory as node scripts/verify-platform-inventory.mjs",
		{ ruleId: "INV-PACKAGE-001", file: path.join(root, "package.json") },
	);
}

report.finish({
	passMessage: "Platform inventory verification PASS",
	extra: {
		structurePrimitives: structureFiles.length,
		semanticComponents: componentFiles.length,
	},
});
