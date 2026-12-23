import {
	access,
	constants as fsConstants,
	readFile,
	readdir,
} from "node:fs/promises";
import {
	dirname,
	extname,
	isAbsolute,
	join,
	relative,
	resolve,
	sep,
} from "node:path";
import { fileURLToPath } from "node:url";

import {
	componentFoundationDomains,
	contentRoutePattern,
	expectedAliases,
	legacyAliases,
	legacySourceRoots,
	queryPrivateDirectories,
	verificationExceptions,
} from "./platform-architecture.config.mjs";
import {
	analyzeImportsAst,
	analyzeImportsLegacy,
	getParsedImport,
	importHasRuntimeBinding,
} from "./import-analysis.mjs";
import {
	createVerificationReport,
	parseVerifierArgs,
} from "./verification-report.mjs";

const cli = parseVerifierArgs();
const defaultRepoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = cli.root ? resolve(cli.root) : defaultRepoRoot;
const srcRoot = join(repoRoot, "src");
const strictImports = process.argv.includes("--strict-imports");
const importParserArg = process.argv.find((arg) => arg.startsWith("--import-parser="));
const importParser = importParserArg?.slice("--import-parser=".length) || "ast";
if (!new Set(["legacy", "ast"]).has(importParser)) {
	console.error(`Unsupported import parser: ${importParser}. Use legacy or ast.`);
	process.exit(2);
}
const report = createVerificationReport({
	verifier: "platform-architecture",
	repoRoot,
	json: cli.json,
	exceptions: verificationExceptions,
	options: { strictImports, importParser },
});
const codeExtensions = [".astro", ".ts", ".tsx", ".js", ".jsx", ".mjs"];
const resolveExtensions = ["", ".ts", ".tsx", ".astro", ".js", ".jsx", ".mjs", ".json"];

const toPosix = (value) => value.split(sep).join("/");
const rel = (value) => toPosix(relative(repoRoot, value));
const normalizedFoundationDomains = new Set(componentFoundationDomains);
const normalizedQueryPrivate = new Set(queryPrivateDirectories);

function fail(ruleId, message, meta = {}) {
	report.error(ruleId, message, meta);
}

function warn(ruleId, message, meta = {}) {
	report.warn(ruleId, message, meta);
}

async function exists(path) {
	try {
		await access(path, fsConstants.F_OK);
		return true;
	} catch {
		return false;
	}
}

async function read(path) {
	return readFile(path, "utf8");
}

async function walk(dir, extensions = null) {
	if (!(await exists(dir))) return [];

	const output = [];
	for (const entry of await readdir(dir, { withFileTypes: true })) {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) {
			output.push(...(await walk(path, extensions)));
		} else if (
			!extensions ||
			extensions.some((extension) => path.endsWith(extension))
		) {
			output.push(path);
		}
	}
	return output;
}

function isInside(path, root) {
	if (!path || !root) return false;
	const value = resolve(path);
	const base = resolve(root);
	return value === base || value.startsWith(`${base}${sep}`);
}

function isInternalFile(path) {
	const name = path.split(sep).at(-1) ?? "";
	return name === "index.ts" || name === "README.md";
}

function findReExportTargets(source) {
	const targets = new Set();
	const patterns = [
		/\bexport\s+(?:type\s+)?\{[\s\S]*?\}\s+from\s+(["'])([^"']+)\1\s*;?/g,
		/\bexport\s+\*\s+from\s+(["'])([^"']+)\1\s*;?/g,
	];

	for (const pattern of patterns) {
		let match;
		while ((match = pattern.exec(source))) targets.add(match[2]);
	}

	return targets;
}

function indexContainsImplementation(source) {
	const withoutComments = source
		.replace(/\/\*[\s\S]*?\*\//g, "")
		.replace(/^\s*\/\/.*$/gm, "");

	return (
		/^\s*(?:export\s+)?(?:async\s+)?function\s+/m.test(withoutComments) ||
		/^\s*(?:export\s+)?class\s+/m.test(withoutComments) ||
		/^\s*(?:export\s+)?(?:const|let|var)\s+/m.test(withoutComments) ||
		/^\s*(?:export\s+)?interface\s+/m.test(withoutComments) ||
		/^\s*export\s+type\s+[A-Za-z_$][\w$]*\s*=/m.test(withoutComments)
	);
}

async function resolveModulePath(baseDir, specifier) {
	const base = resolve(baseDir, specifier);

	for (const extension of resolveExtensions) {
		const candidate = `${base}${extension}`;
		if (await exists(candidate)) return resolve(candidate);
	}

	for (const extension of resolveExtensions.slice(1)) {
		const candidate = join(base, `index${extension}`);
		if (await exists(candidate)) return resolve(candidate);
	}

	return null;
}

function layerForFile(path) {
	if (!path) return null;
	const rootMap = [
		["pages", join(srcRoot, "pages")],
		["layouts", join(srcRoot, "layouts")],
		["structure", join(srcRoot, "structure")],
		["components", join(srcRoot, "components")],
		["queries", join(srcRoot, "queries")],
		["site", join(srcRoot, "site")],
		["styles", join(srcRoot, "styles")],
	];

	for (const [layer, root] of rootMap) {
		if (isInside(path, root)) return layer;
	}
	return "src-root";
}

function componentDomainForFile(path) {
	const root = join(srcRoot, "components");
	if (!isInside(path, root)) return null;
	const sub = toPosix(relative(root, path));
	const first = sub.split("/")[0];
	return first && first !== "." ? first : null;
}

function queryCapabilityForFile(path) {
	const root = join(srcRoot, "queries");
	if (!isInside(path, root)) return null;
	const sub = toPosix(relative(root, path));
	const first = sub.split("/")[0];
	if (!first || first === "." || normalizedQueryPrivate.has(first)) return null;
	return first;
}

function publicAliasForTarget(path) {
	if (!path) return null;

	const structureRoot = join(srcRoot, "structure");
	if (isInside(path, structureRoot)) return "@structure";

	const componentDomain = componentDomainForFile(path);
	if (componentDomain) return `@components/${componentDomain}`;

	const queryCapability = queryCapabilityForFile(path);
	if (queryCapability) return `@queries/${queryCapability}`;

	return null;
}

function isSamePublicOwner(importer, target) {
	const a = publicAliasForTarget(importer);
	const b = publicAliasForTarget(target);
	return Boolean(a && b && a === b);
}

async function resolveAliasTarget(specifier) {
	if (specifier === "@structure") {
		return join(srcRoot, "structure/index.ts");
	}

	if (specifier.startsWith("@components/")) {
		const rest = specifier.slice("@components/".length);
		if (!rest || rest.includes("/")) return null;
		return join(srcRoot, `components/${rest}/index.ts`);
	}

	if (specifier.startsWith("@queries/")) {
		const rest = specifier.slice("@queries/".length);
		if (!rest || rest.includes("/")) return null;
		return join(srcRoot, `queries/${rest}/index.ts`);
	}

	if (specifier.startsWith("@layouts/")) {
		const rest = specifier.slice("@layouts/".length);
		return resolveModulePath(join(srcRoot, "layouts"), `./${rest}`);
	}

	if (specifier.startsWith("@site/")) {
		const rest = specifier.slice("@site/".length);
		return resolveModulePath(join(srcRoot, "site"), `./${rest}`);
	}

	return null;
}

async function resolveImportTarget(importer, specifier) {
	if (specifier.startsWith(".")) {
		return resolveModulePath(dirname(importer), specifier);
	}
	if (specifier.startsWith("@")) {
		return resolveAliasTarget(specifier);
	}
	return null;
}

function reportImportConvention(message, meta = {}) {
	if (strictImports) fail("ARCH-PUBLIC-003", message, meta);
	else warn("ARCH-PUBLIC-003", message, meta);
}

const PRESENTATION_SAFE_EMDASH_IMPORTS = new Set(["sanitizeHref"]);

function isEmDashQueryRuntimeImport(item) {
	if (item.specifier !== "emdash") return false;
	if (!importHasRuntimeBinding(item)) return false;

	const parsed = getParsedImport(item);
	if (parsed.defaultLocal || parsed.namespaceLocal) return true;

	const runtimeNamed = parsed.named
		.filter((member) => !parsed.typeOnly && !member.typeOnly)
		.map((member) => member.imported);

	return runtimeNamed.some((name) => !PRESENTATION_SAFE_EMDASH_IMPORTS.has(name));
}

function dependencyAllowed(importer, target, item) {
	if (!target) return true;

	const importerLayer = layerForFile(importer);
	const targetLayer = layerForFile(target);

	if (importerLayer === "structure") {
		return targetLayer === "structure" || targetLayer === "src-root";
	}

	if (importerLayer === "components") {
		if (["queries", "site", "layouts", "pages"].includes(targetLayer)) return false;

		if (targetLayer === "components") {
			const importerDomain = componentDomainForFile(importer);
			const targetDomain = componentDomainForFile(target);
			if (!importerDomain || !targetDomain || importerDomain === targetDomain) return true;

			if (normalizedFoundationDomains.has(targetDomain)) return true;
			return false;
		}

		return true;
	}

	if (importerLayer === "site") {
		return !["queries", "layouts", "pages"].includes(targetLayer);
	}

	if (importerLayer === "queries") {
		return !["components", "structure", "site", "layouts", "pages"].includes(targetLayer);
	}

	if (importerLayer === "layouts") {
		return targetLayer !== "pages";
	}

	return true;
}

async function verifyManifest(indexPath, root, extensions, recursive = false) {
	if (!(await exists(indexPath))) {
		fail("ARCH-MANIFEST-001", "Missing public manifest", { file: indexPath });
		return;
	}

	const source = await read(indexPath);
	if (indexContainsImplementation(source)) {
		fail("ARCH-MANIFEST-002", "Public manifest must be re-export only; implementation belongs in sibling files", { file: indexPath });
	}

	const reExports = findReExportTargets(source);
	const files = recursive
		? await walk(root, extensions)
		: (await readdir(root, { withFileTypes: true }))
				.filter((entry) => entry.isFile())
				.map((entry) => join(root, entry.name))
				.filter((path) => extensions.some((extension) => path.endsWith(extension)));

	for (const file of files) {
		if (resolve(file) === resolve(indexPath) || isInternalFile(file)) continue;
		const expected = `./${toPosix(relative(root, file)).replace(/\.(astro|tsx?|jsx?|mjs)$/, "")}`;
		if (!reExports.has(expected) && !reExports.has(`${expected}${extname(file)}`)) {
			fail("ARCH-MANIFEST-003", `Public manifest does not expose ${rel(file)}`, { file: indexPath });
		}
	}
}

async function verifyPublicManifests() {
	await verifyManifest(
		join(srcRoot, "structure/index.ts"),
		join(srcRoot, "structure"),
		[".astro", ".ts"],
		false,
	);

	const componentsRoot = join(srcRoot, "components");
	if (await exists(componentsRoot)) {
		for (const entry of await readdir(componentsRoot, { withFileTypes: true })) {
			if (!entry.isDirectory()) continue;
			const root = join(componentsRoot, entry.name);
			await verifyManifest(join(root, "index.ts"), root, [".astro", ".ts"], false);
		}
	}

	const queriesRoot = join(srcRoot, "queries");
	if (await exists(queriesRoot)) {
		for (const entry of await readdir(queriesRoot, { withFileTypes: true })) {
			if (!entry.isDirectory() || normalizedQueryPrivate.has(entry.name)) continue;
			const root = join(queriesRoot, entry.name);
			await verifyManifest(join(root, "index.ts"), root, [".ts"], false);
		}
	}
}

async function verifyOneImport(importer, item, queryGraph) {
	const importerLayer = layerForFile(importer);

	if (importerLayer === "structure" && item.specifier.startsWith("emdash")) {
		fail("ARCH-LAYER-001", `Structure primitive must not import EmDash (${item.specifier})`, { file: importer, line: item.line });
	}

	if (importerLayer === "components" && isEmDashQueryRuntimeImport(item)) {
		fail(
			"ARCH-LAYER-002",
			'Component must not runtime-import "emdash"; use type imports or UI entry points only',
			{ file: importer, line: item.line },
		);
	}

	if (importerLayer === "site" && isEmDashQueryRuntimeImport(item)) {
		fail("ARCH-LAYER-003", "Site code must not query the EmDash runtime API", { file: importer, line: item.line });
	}

	if (
		item.specifier === "@components" ||
		item.specifier.startsWith("@features") ||
		item.specifier === "@orchestration" ||
		item.specifier.startsWith("@utils/")
	) {
		fail("ARCH-ALIAS-001", `Uses legacy architecture alias "${item.specifier}"`, { file: importer, line: item.line });
	}

	if (item.specifier.startsWith("@components/")) {
		const rest = item.specifier.slice("@components/".length);
		if (!rest || rest.includes("/")) {
			fail("ARCH-PUBLIC-001", `Deep-imports component implementation via "${item.specifier}"`, { file: importer, line: item.line });
		}
	}

	if (item.specifier.startsWith("@queries/")) {
		const rest = item.specifier.slice("@queries/".length);
		if (!rest || rest.includes("/")) {
			fail("ARCH-PUBLIC-002", `Deep-imports query implementation via "${item.specifier}"`, { file: importer, line: item.line });
		}
	}

	const target = await resolveImportTarget(importer, item.specifier);

	if (!dependencyAllowed(importer, target, item)) {
		fail("ARCH-LAYER-004", `Must not import ${layerForFile(target)}/ (${item.specifier})`, { file: importer, line: item.line });
	}

	if (target && item.specifier.startsWith(".")) {
		const publicAlias = publicAliasForTarget(target);
		if (publicAlias && !isSamePublicOwner(importer, target)) {
			reportImportConvention(
				`Deep-imports ${rel(target)}; use ${publicAlias}`,
				{ file: importer, line: item.line },
			);
		}

		if (
			isInside(target, join(srcRoot, "queries/_shared")) &&
			!isInside(importer, join(srcRoot, "queries"))
		) {
			fail("ARCH-QUERY-001", "Must not import private queries/_shared", { file: importer, line: item.line });
		}
	}

	if (importerLayer === "queries") {
		const fromCapability = queryCapabilityForFile(importer);
		const toCapability = queryCapabilityForFile(target);

		if (
			fromCapability &&
			toCapability &&
			fromCapability !== toCapability
		) {
			if (item.specifier.startsWith(".")) {
				fail(
					"ARCH-QUERY-002",
					`Must import query capability ${toCapability} through @queries/${toCapability}`,
					{ file: importer, line: item.line },
				);
			}
			queryGraph.get(fromCapability)?.add(toCapability);
		}
	}

	if (item.specifier === "@structure" || /^@(?:components|queries)\/[^/]+$/.test(item.specifier)) {
		if (item.sideEffect) {
			fail("ARCH-PUBLIC-004", `Must not side-effect import public Platform API "${item.specifier}"`, { file: importer, line: item.line });
		} else {
			const parsed = getParsedImport(item);
			if (parsed.defaultLocal || parsed.namespaceLocal) {
				fail("ARCH-PUBLIC-005", `Must use named imports from "${item.specifier}"`, { file: importer, line: item.line });
			}
		}
	}
}

function detectCycles(graph) {
	const state = new Map();
	const stack = [];

	function visit(node) {
		const current = state.get(node) ?? 0;
		if (current === 1) {
			const start = stack.indexOf(node);
			const cycle = [...stack.slice(start), node].join(" -> ");
			fail("ARCH-QUERY-003", `Queries capability cycle detected: ${cycle}`);
			return;
		}
		if (current === 2) return;

		state.set(node, 1);
		stack.push(node);
		for (const next of graph.get(node) ?? []) visit(next);
		stack.pop();
		state.set(node, 2);
	}

	for (const node of graph.keys()) visit(node);
}

async function verifyDependenciesAndImports() {
	const files = await walk(srcRoot, codeExtensions);
	const queryGraph = new Map();

	const queriesRoot = join(srcRoot, "queries");
	if (await exists(queriesRoot)) {
		for (const entry of await readdir(queriesRoot, { withFileTypes: true })) {
			if (entry.isDirectory() && !normalizedQueryPrivate.has(entry.name)) {
				queryGraph.set(entry.name, new Set());
			}
		}
	}

	for (const path of files) {
		const source = await read(path);
		const analysis =
			importParser === "ast"
				? await analyzeImportsAst(source, path)
				: analyzeImportsLegacy(source);

		for (const parserError of analysis.errors) {
			fail(
				importParser === "ast" ? "ARCH-PARSER-002" : "ARCH-PARSER-001",
				parserError.message,
				{ file: path, line: parserError.line ?? undefined },
			);
		}

		for (const item of analysis.staticImports) {
			await verifyOneImport(path, item, queryGraph);
		}

		for (const item of analysis.dynamicImports) {
			const target = await resolveImportTarget(path, item.specifier);
			const synthetic = {
				specifier: item.specifier,
				sideEffect: true,
				typeOnly: false,
				clause: null,
			};

			if (!dependencyAllowed(path, target, synthetic)) {
				fail("ARCH-DYNAMIC-001", `Must not dynamically import ${layerForFile(target)}/ (${item.specifier})`, { file: path, line: item.line });
			}

			if (
				item.specifier === "@structure" ||
				item.specifier.startsWith("@components/") ||
				item.specifier.startsWith("@queries/")
			) {
				fail("ARCH-DYNAMIC-002", `Must use static named import for public Platform API "${item.specifier}"`, { file: path, line: item.line });
			}
		}

		const urlPolicyPath = join(srcRoot, "site/config/url-policy.ts");
		if (resolve(path) !== resolve(urlPolicyPath) && contentRoutePattern.test(source)) {
			fail(
				"ARCH-URL-001",
				"Hardcodes a public content route; resolve href through @site/config/url-policy",
				{ file: path },
			);
		}

		if (
			layerForFile(path) === "pages" &&
			/Astro\.redirect\(\s*["'`]\/404["'`]/.test(source)
		) {
			fail(
				"ARCH-HTTP-001",
				"Redirects missing content to /404 (302); return a 404 response at the original URL",
				{ file: path },
			);
		}

		if (
			source.includes("/_emdash/api/media/file/") &&
			resolve(path) !== resolve(join(srcRoot, "components/media/media-url.ts"))
		) {
			warn(
				"ARCH-UPSTREAM-001",
				"Contains an internal /_emdash/ URL outside components/media/media-url.ts",
				{ file: path },
			);
		}

		if (path.endsWith(".adapter.ts") && /\bAstro\b/.test(source)) {
			fail("ARCH-ADAPTER-001", "Adapter must stay pure and must not access Astro", { file: path });
		}
	}

	detectCycles(queryGraph);
}

async function verifyPreservationContracts() {
	for (const root of legacySourceRoots) {
		const path = join(repoRoot, root);
		if (await exists(path)) fail("ARCH-LEGACY-001", `${root} must not exist in the current architecture`, { file: path });
	}

	const required = [
		"src/site/shell/shell-contract.ts",
		"src/components/content/Prose.astro",
		"src/components/content/Toc.astro",
		"src/components/page/PageBlocks.astro",
	];

	for (const file of required) {
		if (!(await exists(join(repoRoot, file)))) {
			fail("ARCH-PRESERVE-001", `${file} is required by the current Platform contract`, { file: join(repoRoot, file) });
		}
	}

	const forbidden = [
		"src/layouts/shell-contract.ts",
		"src/site/sections",
		"src/components/PostCard.astro",
		"src/components/TagList.astro",
		"src/components/media/MediaFrame.astro",
		"src/components/page/blocks",
		"src/components/page/PageHeader.astro",
		"src/components/page/_HeroBlock.astro",
		"src/components/page/_FeatureGridBlock.astro",
		"src/components/page/_MediaTextBlock.astro",
		"src/components/page/_StatsBlock.astro",
		"src/components/page/_FaqBlock.astro",
		"src/components/page/_CtaBlock.astro",
		"src/components/navigation/_NavigationItem.astro",
		"src/components/post/PostListing.astro",
		"src/components/post/PostHeader.astro",
		"src/components/post/PostHero.astro",
		"src/components/post/PostContent.astro",
		"src/components/post/PostToc.astro",
		"src/components/product/ProductListing.astro",
		"src/components/product/ProductHeader.astro",
		"src/components/product/ProductHero.astro",
		"src/components/product/ProductContent.astro",
		"src/components/product/ProductGallery.astro",
	];

	for (const file of forbidden) {
		if (await exists(join(repoRoot, file))) {
			fail("ARCH-PRESERVE-002", `${file} must not exist in the current Platform contract`, { file: join(repoRoot, file) });
		}
	}
}

function stripJsonComments(source) {
	let output = "";
	let inString = false;
	let quote = "";
	let escaped = false;
	let lineComment = false;
	let blockComment = false;

	for (let index = 0; index < source.length; index += 1) {
		const char = source[index];
		const next = source[index + 1];

		if (lineComment) {
			if (char === "\n") {
				lineComment = false;
				output += char;
			}
			continue;
		}

		if (blockComment) {
			if (char === "*" && next === "/") {
				blockComment = false;
				index += 1;
			} else if (char === "\n") {
				output += "\n";
			}
			continue;
		}

		if (inString) {
			output += char;
			if (escaped) {
				escaped = false;
			} else if (char === "\\") {
				escaped = true;
			} else if (char === quote) {
				inString = false;
			}
			continue;
		}

		if (char === '"' || char === "'") {
			inString = true;
			quote = char;
			output += char;
			continue;
		}

		if (char === "/" && next === "/") {
			lineComment = true;
			index += 1;
			continue;
		}

		if (char === "/" && next === "*") {
			blockComment = true;
			index += 1;
			continue;
		}

		output += char;
	}

	return output;
}

function parseJsonc(source) {
	return JSON.parse(stripJsonComments(source));
}

async function verifyAliases() {
	const tsconfig = join(repoRoot, "tsconfig.json");
	if (!(await exists(tsconfig))) {
		fail("ARCH-TSCONFIG-001", "tsconfig.json is missing", { file: tsconfig });
		return;
	}

	let config;
	try {
		config = parseJsonc(await read(tsconfig));
	} catch (error) {
		fail(
			"ARCH-TSCONFIG-001",
			`tsconfig.json cannot be parsed: ${
				error instanceof Error ? error.message : String(error)
			}`,
			{ file: tsconfig },
		);
		return;
	}

	const compilerOptions = config.compilerOptions ?? {};
	const paths = compilerOptions.paths ?? {};

	if (Object.prototype.hasOwnProperty.call(compilerOptions, "baseUrl")) {
		fail("ARCH-TSCONFIG-002", "tsconfig.json must not define compilerOptions.baseUrl", { file: tsconfig });
	}

	for (const [alias, expectedTargets] of Object.entries(expectedAliases)) {
		const actual = paths[alias];
		if (!Array.isArray(actual)) {
			fail("ARCH-TSCONFIG-003", `tsconfig.json is missing path alias ${alias}`, { file: tsconfig });
			continue;
		}

		if (
			actual.length !== expectedTargets.length ||
			actual.some((value, index) => value !== expectedTargets[index])
		) {
			fail(
				"ARCH-TSCONFIG-003",
				`tsconfig.json path alias ${alias} must target ${JSON.stringify(expectedTargets)}, got ${JSON.stringify(actual)}`,
				{ file: tsconfig },
			);
		}
	}

	for (const alias of Object.keys(paths)) {
		if (Object.prototype.hasOwnProperty.call(expectedAliases, alias)) continue;
		if (
			legacyAliases.includes(alias) ||
			alias.startsWith("@features/") ||
			alias.startsWith("@orchestration") ||
			alias.startsWith("@utils/")
		) {
			fail("ARCH-TSCONFIG-004", `tsconfig.json contains legacy architecture alias ${alias}`, { file: tsconfig });
		}
	}
}

async function verifyArchitectureConfig() {
	for (const domain of componentFoundationDomains) {
		const path = join(srcRoot, `components/${domain}`);
		if (!(await exists(path))) {
			fail("ARCH-CONFIG-001", `Foundation component domain does not exist: components/${domain}`, { file: path });
		}
	}
}

await verifyArchitectureConfig();
await verifyPublicManifests();
await verifyDependenciesAndImports();
await verifyPreservationContracts();
await verifyAliases();

report.finish({
	passMessage:
		`Platform architecture verification PASS` +
		`${strictImports ? " (strict imports)" : ""}` +
		`${importParser === "ast" ? " (AST imports)" : ""}`,
	extra: { strictImports, importParser },
});
