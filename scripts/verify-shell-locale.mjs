import localeRegistry from "../src/site/config/locale-registry.json" with { type: "json" };
const DEFAULT_LOCALES = localeRegistry.locales;

function parseArgs(argv) {
	const options = {
		baseUrl:
			process.env.INTELCLOUD_SHELL_BASE_URL ||
			process.env.INTELCLOUD_I18N_BASE_URL ||
			"http://localhost:4321",
		defaultLocale: localeRegistry.defaultLocale,
		locales: [...DEFAULT_LOCALES],
		path: "/posts",
		timeoutMs: 30_000,
		requireMenus: false,
	};

	for (let index = 0; index < argv.length; index += 1) {
		const value = argv[index];
		if (value === "--require-menus") {
			options.requireMenus = true;
			continue;
		}
		if (value.startsWith("--base-url=")) {
			options.baseUrl = value.slice("--base-url=".length);
			continue;
		}
		if (value === "--base-url" && argv[index + 1]) {
			options.baseUrl = argv[++index];
			continue;
		}
		if (value.startsWith("--path=")) {
			options.path = value.slice("--path=".length);
			continue;
		}
		if (value === "--path" && argv[index + 1]) {
			options.path = argv[++index];
			continue;
		}
		if (value.startsWith("--locales=")) {
			options.locales = value
				.slice("--locales=".length)
				.split(",")
				.map((item) => item.trim())
				.filter(Boolean);
			continue;
		}
		if (value.startsWith("--default-locale=")) {
			options.defaultLocale = value.slice("--default-locale=".length);
			continue;
		}
		if (value.startsWith("--timeout=")) {
			options.timeoutMs = Number(value.slice("--timeout=".length));
		}
	}

	if (!options.path.startsWith("/")) options.path = `/${options.path}`;
	if (!options.locales.includes(options.defaultLocale)) {
		throw new Error("--default-locale must be present in --locales");
	}
	if (!Number.isFinite(options.timeoutMs) || options.timeoutMs <= 0) {
		throw new Error("--timeout must be a positive number");
	}
	const base = new URL(options.baseUrl);
	if (!/^https?:$/.test(base.protocol)) {
		throw new Error("--base-url must use http or https");
	}
	options.baseUrl = base.toString().replace(/\/$/, "");
	return options;
}

function localePath(path, locale, defaultLocale) {
	const normalized = path === "/" ? "/" : `/${path.split("/").filter(Boolean).join("/")}`;
	if (locale === defaultLocale) return normalized;
	return normalized === "/" ? `/${locale}` : `/${locale}${normalized}`;
}

function attr(tag, name) {
	const pattern = new RegExp(`${name}=(?:"([^"]*)"|'([^']*)')`, "i");
	const match = tag.match(pattern);
	return match?.[1] ?? match?.[2] ?? null;
}

function shellFragment(html, tagName) {
	const match = html.match(new RegExp(`<${tagName}\\b[\\s\\S]*?<\\/${tagName}>`, "i"));
	return match?.[0] ?? "";
}

function shellLinks(html) {
	const fragments = [shellFragment(html, "header"), shellFragment(html, "footer")];
	const links = new Set();
	for (const fragment of fragments) {
		for (const match of fragment.matchAll(/<a\b[^>]*>/gi)) {
			const href = attr(match[0], "href");
			if (!href || !href.startsWith("/")) continue;
			if (href.startsWith("//") || href.startsWith("/_astro/")) continue;
			if (href.startsWith("/_emdash/")) continue;
			links.add(href);
		}
	}
	return [...links];
}

async function fetchWithTimeout(url, timeoutMs) {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), timeoutMs);
	try {
		return await fetch(url, {
			redirect: "manual",
			signal: controller.signal,
			headers: {
				"user-agent": "intelcloud-shell-locale-check/1",
				"cache-control": "no-cache",
				pragma: "no-cache",
			},
		});
	} finally {
		clearTimeout(timer);
	}
}

async function main() {
	const options = parseArgs(process.argv.slice(2));
	let failures = 0;
	let checkedLinks = 0;

	for (const locale of options.locales) {
		const path = localePath(options.path, locale, options.defaultLocale);
		const url = `${options.baseUrl}${path}`;
		const response = await fetchWithTimeout(url, options.timeoutMs);
		const html = await response.text();

		if (response.status !== 200) {
			console.error(`FAIL  ${locale}  ${path} returned ${response.status}`);
			failures += 1;
			continue;
		}

		const header = shellFragment(html, "header");
		const footer = shellFragment(html, "footer");
		const primaryState = attr(header.match(/<header\b[^>]*>/i)?.[0] ?? "", "data-primary-menu-state");
		const footerState = attr(footer.match(/<footer\b[^>]*>/i)?.[0] ?? "", "data-footer-menu-state");

		if (options.requireMenus && (primaryState !== "exact" || footerState !== "exact")) {
			console.error(
				`FAIL  ${locale}  exact menus required; primary=${primaryState ?? "unknown"}, footer=${footerState ?? "unknown"}`,
			);
			failures += 1;
		} else {
			console.log(
				`PASS  ${locale}  shell primary=${primaryState ?? "unknown"} footer=${footerState ?? "unknown"}`,
			);
		}

		for (const href of shellLinks(html)) {
			checkedLinks += 1;
			const linkUrl = new URL(href, `${options.baseUrl}/`).toString();
			const linked = await fetchWithTimeout(linkUrl, options.timeoutMs);
			if (linked.status >= 400) {
				console.error(`FAIL  ${locale}  shell link ${href} returned ${linked.status}`);
				failures += 1;
			}
		}
	}

	if (failures > 0) {
		console.error(`\nShell locale verification FAILED (${failures} issue(s), ${checkedLinks} links checked)`);
		process.exitCode = 1;
		return;
	}

	console.log(`\nShell locale verification PASS (${checkedLinks} links checked)`);
}

main().catch((error) => {
	console.error(`Shell locale verification FAILED: ${error.message}`);
	process.exitCode = 1;
});
