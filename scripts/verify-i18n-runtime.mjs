import localeRegistry from "../src/site/config/locale-registry.json" with { type: "json" };
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { createVerificationReport } from "./verification-report.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const DEFAULT_LOCALES = localeRegistry.locales;
const DEFAULT_RSS_LANGUAGE = Object.fromEntries(Object.entries(localeRegistry.metadata).map(([key, value]) => [key, value.rssLanguage]));

function parseArgs(argv) {
  const options = {
    baseUrl:
      process.env.INTELCLOUD_I18N_BASE_URL ||
      process.env.INTELCLOUD_SMOKE_BASE_URL ||
      "http://localhost:4321",
    defaultLocale: localeRegistry.defaultLocale,
    locales: [...DEFAULT_LOCALES],
    contentPath:
      process.env.INTELCLOUD_I18N_CONTENT_PATH ||
      "/posts/rf-amplifiers",
    timeoutMs: 30_000,
    requireTranslations: false,
    json: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index];

    if (value === "--json") {
      options.json = true;
      continue;
    }
    if (value === "--require-translations") {
      options.requireTranslations = true;
      continue;
    }
    if (value.startsWith("--base-url=")) {
      options.baseUrl = value.slice("--base-url=".length);
      continue;
    }
    if (value === "--base-url" && argv[index + 1]) {
      options.baseUrl = argv[index + 1];
      index += 1;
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
    if (value === "--locales" && argv[index + 1]) {
      options.locales = argv[index + 1]
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);
      index += 1;
      continue;
    }
    if (value.startsWith("--default-locale=")) {
      options.defaultLocale = value.slice("--default-locale=".length);
      continue;
    }
    if (value === "--default-locale" && argv[index + 1]) {
      options.defaultLocale = argv[index + 1];
      index += 1;
      continue;
    }
    if (value.startsWith("--content-path=")) {
      options.contentPath = value.slice("--content-path=".length);
      continue;
    }
    if (value === "--content-path" && argv[index + 1]) {
      options.contentPath = argv[index + 1];
      index += 1;
      continue;
    }
    if (value.startsWith("--timeout=")) {
      options.timeoutMs = Number(value.slice("--timeout=".length));
      continue;
    }
    if (value === "--timeout" && argv[index + 1]) {
      options.timeoutMs = Number(argv[index + 1]);
      index += 1;
    }
  }

  if (!options.locales.length) {
    throw new Error("--locales must contain at least one locale");
  }
  if (!options.locales.includes(options.defaultLocale)) {
    throw new Error("--default-locale must also be present in --locales");
  }
  if (!Number.isFinite(options.timeoutMs) || options.timeoutMs <= 0) {
    throw new Error("--timeout must be a positive number of milliseconds");
  }

  const parsed = new URL(options.baseUrl);
  if (!/^https?:$/.test(parsed.protocol)) {
    throw new Error("--base-url must use http or https");
  }
  options.baseUrl = parsed.toString().replace(/\/$/, "");

  if (!options.contentPath.startsWith("/")) {
    options.contentPath = `/${options.contentPath}`;
  }

  return options;
}

function normalizePathname(pathname) {
  if (!pathname || pathname === "/") return "/";
  const normalized = `/${pathname.split("/").filter(Boolean).join("/")}`;
  return normalized || "/";
}

function localePath(pathname, locale, defaultLocale) {
  const normalized = normalizePathname(pathname);
  if (locale === defaultLocale) return normalized;
  if (normalized === "/") return `/${locale}`;
  return `/${locale}${normalized}`;
}

function urlsMatch(a, b, baseUrl) {
  const left = new URL(a, `${baseUrl}/`);
  const right = new URL(b, `${baseUrl}/`);
  return (
    left.origin === right.origin &&
    normalizePathname(left.pathname) === normalizePathname(right.pathname) &&
    left.search === right.search
  );
}

function parseAttributes(tag) {
  const attrs = new Map();
  const pattern = /([:\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let match;
  while ((match = pattern.exec(tag)) !== null) {
    attrs.set(match[1].toLowerCase(), match[2] ?? match[3] ?? "");
  }
  return attrs;
}

function tagAttributes(html, tagName) {
  const pattern = new RegExp(`<${tagName}\\b[^>]*>`, "gi");
  return [...html.matchAll(pattern)].map((match) => parseAttributes(match[0]));
}

function languageAnchors(html) {
  const map = new Map();
  for (const attrs of tagAttributes(html, "a")) {
    const locale = attrs.get("hreflang");
    const href = attrs.get("href");
    if (locale && href) map.set(locale, href);
  }
  return map;
}

function alternateLinks(html) {
  const map = new Map();
  for (const attrs of tagAttributes(html, "link")) {
    const rel = (attrs.get("rel") ?? "").toLowerCase().split(/\s+/);
    const locale = attrs.get("hreflang");
    const href = attrs.get("href");
    if (rel.includes("alternate") && locale && href) {
      map.set(locale, href);
    }
  }
  return map;
}

function canonicalHref(html) {
  for (const attrs of tagAttributes(html, "link")) {
    const rel = (attrs.get("rel") ?? "").toLowerCase().split(/\s+/);
    const href = attrs.get("href");
    if (rel.includes("canonical") && href) return href;
  }
  return null;
}

function documentLang(html) {
  const match = html.match(/<html\b[^>]*\blang=(?:"([^"]+)"|'([^']+)')/i);
  return match?.[1] ?? match?.[2] ?? null;
}

async function fetchWithTimeout(url, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      redirect: "manual",
      signal: controller.signal,
      headers: {
        "user-agent": "intelcloud-i18n-smoke/1",
        "cache-control": "no-cache",
        pragma: "no-cache",
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

async function request(pathOrUrl, options, report, caseId) {
  const url = new URL(pathOrUrl, `${options.baseUrl}/`).toString();
  try {
    const response = await fetchWithTimeout(url, options.timeoutMs);
    const body = await response.text();
    return { url, response, body };
  } catch (error) {
    report.error(
      "I18N-RUNTIME-001",
      `${caseId}: request failed for ${url}: ${
        error.name === "AbortError" ? "request timed out" : error.message
      }`,
    );
    return null;
  }
}

function expectStatus(result, expected, report, caseId) {
  if (!result) return false;
  if (result.response.status !== expected) {
    report.error(
      "I18N-RUNTIME-001",
      `${caseId}: ${result.url} returned ${result.response.status}; expected ${expected}`,
    );
    return false;
  }
  return true;
}

function expectDocumentLang(result, locale, report, caseId) {
  if (!result) return false;
  const actual = documentLang(result.body);
  if (actual !== locale) {
    report.error(
      "I18N-RUNTIME-002",
      `${caseId}: ${result.url} renders <html lang=${JSON.stringify(
        actual,
      )}>; expected ${JSON.stringify(locale)}`,
    );
    return false;
  }
  return true;
}

function expectStructuralSwitcher(result, basePath, options, report, caseId) {
  if (!result) return false;
  const anchors = languageAnchors(result.body);
  let passed = true;

  for (const locale of options.locales) {
    const href = anchors.get(locale);
    const expected = localePath(basePath, locale, options.defaultLocale);
    if (!href || !urlsMatch(href, expected, options.baseUrl)) {
      report.error(
        "I18N-RUNTIME-003",
        `${caseId}: language switcher is missing ${locale} -> ${expected}`,
      );
      passed = false;
    }
  }

  return passed;
}

function expectSearchSwitcher(result, query, options, report, caseId) {
  if (!result) return false;
  const anchors = languageAnchors(result.body);
  let passed = true;

  for (const locale of options.locales) {
    const href = anchors.get(locale);
    if (!href) {
      report.error(
        "I18N-RUNTIME-004",
        `${caseId}: search language switcher is missing locale ${locale}`,
      );
      passed = false;
      continue;
    }

    const actual = new URL(href, `${options.baseUrl}/`);
    const expectedPath = localePath("/search", locale, options.defaultLocale);
    if (
      normalizePathname(actual.pathname) !== normalizePathname(expectedPath) ||
      actual.searchParams.get("q") !== query
    ) {
      report.error(
        "I18N-RUNTIME-004",
        `${caseId}: search locale ${locale} does not preserve route/query state; got ${actual.pathname}${actual.search}`,
      );
      passed = false;
    }
  }

  return passed;
}

let options;
try {
  options = parseArgs(process.argv.slice(2));
} catch (error) {
  console.error(`Invalid i18n runtime verifier arguments: ${error.message}`);
  process.exit(1);
}

const report = createVerificationReport({
  verifier: "platform-i18n-runtime",
  repoRoot,
  json: options.json,
  options,
});

const results = [];

function record(id, locale, path, passed, extra = {}) {
  results.push({ id, locale, path, passed, ...extra });
}

for (const basePath of ["/", "/posts", "/products"]) {
  for (const locale of options.locales) {
    const path = localePath(basePath, locale, options.defaultLocale);
    const caseId = `structural:${locale}:${basePath}`;
    const result = await request(path, options, report, caseId);
    const statusOk = expectStatus(result, 200, report, caseId);
    const langOk = statusOk
      ? expectDocumentLang(result, locale, report, caseId)
      : false;
    const switcherOk = statusOk
      ? expectStructuralSwitcher(result, basePath, options, report, caseId)
      : false;
    record(caseId, locale, path, statusOk && langOk && switcherOk);
  }
}

for (const locale of options.locales) {
  const query = "EmDash";
  const path = `${localePath("/search", locale, options.defaultLocale)}?q=${encodeURIComponent(
    query,
  )}`;
  const caseId = `search:${locale}`;
  const result = await request(path, options, report, caseId);
  const statusOk = expectStatus(result, 200, report, caseId);
  const langOk = statusOk
    ? expectDocumentLang(result, locale, report, caseId)
    : false;
  const switcherOk = statusOk
    ? expectSearchSwitcher(result, query, options, report, caseId)
    : false;
  record(caseId, locale, path, statusOk && langOk && switcherOk);
}

for (const locale of options.locales) {
  const path = localePath("/rss.xml", locale, options.defaultLocale);
  const caseId = `rss:${locale}`;
  const result = await request(path, options, report, caseId);
  let passed = expectStatus(result, 200, report, caseId);

  if (passed) {
    const expectedLanguage = DEFAULT_RSS_LANGUAGE[locale];
    if (expectedLanguage && !result.body.includes(`<language>${expectedLanguage}</language>`)) {
      report.error(
        "I18N-RUNTIME-008",
        `${caseId}: RSS language does not contain ${expectedLanguage}`,
      );
      passed = false;
    }
  }

  record(caseId, locale, path, passed);
}

const defaultContent = await request(
  options.contentPath,
  options,
  report,
  "translation-graph:source",
);

let translationGraphChecked = false;

if (expectStatus(defaultContent, 200, report, "translation-graph:source")) {
  const sourceAlternates = alternateLinks(defaultContent.body);
  const missingLocales = options.locales.filter(
    (locale) => !sourceAlternates.has(locale),
  );

  if (missingLocales.length > 0) {
    if (options.requireTranslations) {
      report.error(
        "I18N-RUNTIME-005",
        `Translation graph for ${options.contentPath} is missing published locale(s): ${missingLocales.join(
          ", ",
        )}`,
      );
    } else if (!options.json) {
      console.log(
        `SKIP  translation graph: ${options.contentPath} does not expose all configured locales (${missingLocales.join(
          ", ",
        )})`,
      );
    }
  } else {
    translationGraphChecked = true;

    if (!sourceAlternates.has("x-default")) {
      report.error(
        "I18N-RUNTIME-007",
        `Translation graph for ${options.contentPath} is missing hreflang=x-default`,
      );
    }

    for (const locale of options.locales) {
      const href = sourceAlternates.get(locale);
      const caseId = `translation:${locale}`;
      const result = await request(href, options, report, caseId);
      let passed = expectStatus(result, 200, report, caseId);

      if (passed) {
        passed = expectDocumentLang(result, locale, report, caseId) && passed;

        const canonical = canonicalHref(result.body);
        if (!canonical || !urlsMatch(canonical, result.url, options.baseUrl)) {
          report.error(
            "I18N-RUNTIME-006",
            `${caseId}: canonical ${JSON.stringify(
              canonical,
            )} does not identify the fetched localized URL ${result.url}`,
          );
          passed = false;
        }

        const alternates = alternateLinks(result.body);
        for (const targetLocale of options.locales) {
          const expectedHref = sourceAlternates.get(targetLocale);
          const actualHref = alternates.get(targetLocale);
          if (
            !actualHref ||
            !urlsMatch(actualHref, expectedHref, options.baseUrl)
          ) {
            report.error(
              "I18N-RUNTIME-007",
              `${caseId}: hreflang ${targetLocale} does not point to the translation sibling discovered from the source page`,
            );
            passed = false;
          }
        }

        if (!alternates.has("x-default")) {
          report.error(
            "I18N-RUNTIME-007",
            `${caseId}: translated page is missing hreflang=x-default`,
          );
          passed = false;
        }

        const switcher = languageAnchors(result.body);
        for (const targetLocale of options.locales) {
          const expectedHref = sourceAlternates.get(targetLocale);
          const actualHref = switcher.get(targetLocale);
          if (
            !actualHref ||
            !urlsMatch(actualHref, expectedHref, options.baseUrl)
          ) {
            report.error(
              "I18N-RUNTIME-005",
              `${caseId}: language switcher does not use the real ${targetLocale} translation sibling URL`,
            );
            passed = false;
          }
        }
      }

      record(caseId, locale, new URL(href).pathname, passed);
    }
  }
}

if (!options.json) {
  for (const result of results) {
    const state = result.passed ? "PASS" : "FAIL";
    console.log(
      `${state.padEnd(4)}  ${(result.locale ?? "-").padEnd(3)}  ${result.id.padEnd(
        34,
      )} ${result.path}`,
    );
  }
}

report.finish({
  passMessage: `Platform i18n runtime verification PASS (${results.filter((item) => item.passed).length}/${results.length} executed cases${translationGraphChecked ? ", translation graph checked" : ""})`,
  extra: {
    cases: results,
    translationGraphChecked,
  },
});
