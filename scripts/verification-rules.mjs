export const verificationRules = Object.freeze({
  "VERIFY-CONFIG-001": {
    title: "Verification configuration must be valid",
    doc: "docs/contracts/verification.md",
    hint: "Fix the verifier configuration or exception metadata before changing source code.",
  },
  "ARCH-PARSER-001": {
    title: "Static imports must be parsed safely",
    doc: "docs/contracts/dependency-and-public-api.md",
    hint: "Use ordinary static import syntax, or update the parser deliberately instead of allowing an import to be skipped.",
  },
  "ARCH-PARSER-002": {
    title: "AST import analysis must parse source safely",
    doc: "docs/contracts/dependency-and-public-api.md",
    hint: "Fix invalid source or update the AST import adapter deliberately. Do not silently skip imports.",
  },
  "ARCH-PARSER-003": {
    title: "Legacy and AST import analysis must agree during migration",
    doc: "docs/contracts/verification.md",
    hint: "Inspect the reported file and parser outputs. Resolve the parser mismatch before making AST analysis authoritative.",
  },
  "ARCH-MANIFEST-001": {
    title: "Public API manifests must exist",
    doc: "docs/contracts/dependency-and-public-api.md",
    hint: "Restore the owner index.ts manifest or move the implementation to the correct owner.",
  },
  "ARCH-MANIFEST-002": {
    title: "Public API manifests are re-export only",
    doc: "docs/contracts/dependency-and-public-api.md",
    hint: "Move implementation into sibling files and keep index.ts limited to re-exports.",
  },
  "ARCH-MANIFEST-003": {
    title: "Public files must be exposed by their owner manifest",
    doc: "docs/contracts/dependency-and-public-api.md",
    hint: "Export the public file from its owner index.ts, or make the file private by placing it in an explicitly private owner.",
  },
  "ARCH-LAYER-001": {
    title: "Structure is independent from EmDash",
    doc: "docs/contracts/dependency-and-public-api.md",
    hint: "Remove the EmDash dependency from structure/. Move CMS-aware behavior to a higher layer.",
  },
  "ARCH-LAYER-002": {
    title: "Components do not import the EmDash query runtime",
    doc: "docs/contracts/data-flow.md",
    hint: "Move I/O to pages/, layouts/, or queries/. Components may receive prepared data through props.",
  },
  "ARCH-LAYER-003": {
    title: "Site presentation does not import the EmDash query runtime",
    doc: "docs/contracts/data-flow.md",
    hint: "Move I/O to pages/, layouts/, or queries/ and pass prepared data into site presentation.",
  },
  "ARCH-LAYER-004": {
    title: "Layer dependency direction must be preserved",
    doc: "docs/contracts/dependency-and-public-api.md",
    hint: "Move the dependency to an allowed owner or invert the data flow through props/public APIs.",
  },
  "ARCH-ALIAS-001": {
    title: "Legacy architecture aliases are forbidden",
    doc: "docs/contracts/dependency-and-public-api.md",
    hint: "Use the current public aliases: @structure, @components/<domain>, @queries/<capability>, @layouts/*, or @site/*.",
  },
  "ARCH-PUBLIC-001": {
    title: "Component implementations are imported through public APIs",
    doc: "docs/contracts/dependency-and-public-api.md",
    hint: "Import from @components/<domain> rather than a component implementation path.",
  },
  "ARCH-PUBLIC-002": {
    title: "Query implementations are imported through public APIs",
    doc: "docs/contracts/dependency-and-public-api.md",
    hint: "Import from @queries/<capability> rather than a query implementation path.",
  },
  "ARCH-PUBLIC-003": {
    title: "Cross-owner relative deep imports are discouraged",
    doc: "docs/contracts/dependency-and-public-api.md",
    hint: "Use the target owner's public alias. Strict import mode upgrades this notice to an error.",
  },
  "ARCH-PUBLIC-004": {
    title: "Platform public APIs cannot be side-effect imported",
    doc: "docs/contracts/dependency-and-public-api.md",
    hint: "Use explicit named imports from the public API.",
  },
  "ARCH-PUBLIC-005": {
    title: "Platform public APIs use named imports",
    doc: "docs/contracts/dependency-and-public-api.md",
    hint: "Replace default or namespace imports with named imports from the public API.",
  },
  "ARCH-QUERY-001": {
    title: "queries/_shared is private to the query layer",
    doc: "docs/contracts/data-flow.md",
    hint: "Expose reusable I/O through a query capability public API instead of importing queries/_shared outside queries/.",
  },
  "ARCH-QUERY-002": {
    title: "Cross-capability query dependencies use public APIs",
    doc: "docs/contracts/dependency-and-public-api.md",
    hint: "Import the other query capability through @queries/<capability>.",
  },
  "ARCH-QUERY-003": {
    title: "Query capabilities must not form dependency cycles",
    doc: "docs/contracts/dependency-and-public-api.md",
    hint: "Break the cycle by moving shared private mechanics to queries/_shared or by changing capability ownership.",
  },
  "ARCH-DYNAMIC-001": {
    title: "Dynamic imports must preserve layer direction",
    doc: "docs/contracts/dependency-and-public-api.md",
    hint: "Do not use dynamic import to bypass a forbidden dependency direction.",
  },
  "ARCH-DYNAMIC-002": {
    title: "Platform public APIs use static named imports",
    doc: "docs/contracts/dependency-and-public-api.md",
    hint: "Use a static named import for Platform public APIs so dependencies remain inspectable.",
  },
  "ARCH-URL-001": {
    title: "Public content URLs are owned by URL policy",
    doc: "docs/contracts/data-flow.md",
    hint: "Resolve content and taxonomy hrefs through @site/config/url-policy.",
  },
  "ARCH-HTTP-001": {
    title: "Missing content returns 404 at the original URL",
    doc: "docs/contracts/data-flow.md",
    hint: "Return a 404 response from the route instead of redirecting to /404.",
  },
  "ARCH-UPSTREAM-001": {
    title: "Internal EmDash media URLs stay behind the media adapter",
    doc: "docs/contracts/dependency-and-public-api.md",
    hint: "Route internal media URL knowledge through components/media/media-url.ts.",
  },
  "ARCH-ADAPTER-001": {
    title: "Adapters remain pure",
    doc: "docs/contracts/data-flow.md",
    hint: "Pass route/runtime context into the adapter as data rather than reading Astro globals inside the adapter.",
  },
  "ARCH-LEGACY-001": {
    title: "Retired source roots stay retired",
    doc: "docs/architecture/current-architecture.md",
    hint: "Use the current responsibility-based owners instead of recreating a retired root layer.",
  },
  "ARCH-PRESERVE-001": {
    title: "Required architecture contract files must exist",
    doc: "docs/architecture/current-architecture.md",
    hint: "Restore the required contract owner or update the architecture decision and verifier together.",
  },
  "ARCH-PRESERVE-002": {
    title: "Retired architecture paths must not return",
    doc: "docs/architecture/current-architecture.md",
    hint: "Use the current owner instead of reintroducing a retired path or duplicate semantic owner.",
  },
  "ARCH-TSCONFIG-001": {
    title: "tsconfig must be readable",
    doc: "docs/contracts/dependency-and-public-api.md",
    hint: "Restore a valid tsconfig.json before running architecture verification.",
  },
  "ARCH-TSCONFIG-002": {
    title: "tsconfig must not define baseUrl",
    doc: "docs/contracts/dependency-and-public-api.md",
    hint: "Remove compilerOptions.baseUrl and use explicit paths aliases only.",
  },
  "ARCH-TSCONFIG-003": {
    title: "Required path aliases must match the architecture contract",
    doc: "docs/contracts/dependency-and-public-api.md",
    hint: "Restore the canonical alias target in tsconfig.json.",
  },
  "ARCH-TSCONFIG-004": {
    title: "Legacy path aliases stay retired",
    doc: "docs/contracts/dependency-and-public-api.md",
    hint: "Remove the legacy alias and migrate imports to the current public API.",
  },
  "ARCH-CONFIG-001": {
    title: "Foundation component domains must exist",
    doc: "docs/contracts/dependency-and-public-api.md",
    hint: "Restore the configured foundation domain or change the architecture contract deliberately.",
  },
  "STRUCT-PARSE-001": {
    title: "Structure contract source must be parseable",
    doc: "docs/contracts/structure-grammar.md",
    hint: "Fix the Astro/TypeScript source before changing the contract verifier. Do not bypass structure analysis.",
  },
  "STRUCT-API-001": {
    title: "Structure public prop API preserves the canonical grammar",
    doc: "docs/contracts/structure-grammar.md",
    hint: "Restore the documented prop/default contract or deliberately update the structure grammar and verifier together.",
  },
  "STRUCT-ATTR-001": {
    title: "Structure primitives forward public HTML attributes",
    doc: "docs/contracts/structure-grammar.md",
    hint: "Keep the rest binding from Astro.props and forward it to the primitive's public rendered element.",
  },
  "INV-CONTRACT-001": {
    title: "Canonical Platform implementation contract must remain intact",
    doc: "docs/contracts/verification.md",
    hint: "Restore the canonical behavior, or update the owning contract and Platform inventory verifier together if the reference implementation intentionally changes.",
  },
  "INV-FILE-001": {
    title: "Canonical Platform inventory files must exist",
    doc: "docs/contracts/verification.md",
    hint: "Restore the canonical Platform file. Client repositories should not run the Platform inventory gate.",
  },
  "INV-STRUCTURE-SET-001": {
    title: "Canonical Platform structure inventory is exact",
    doc: "docs/contracts/structure-grammar.md",
    hint: "Restore the canonical primitive set or update the Platform grammar decision and inventory together.",
  },
  "INV-PRESENTATION-001": {
    title: "Canonical presentation stays query-free",
    doc: "docs/contracts/data-flow.md",
    hint: "Move direct query calls out of structure/components and pass prepared data through props.",
  },
  "INV-STRUCTURE-001": {
    title: "Canonical structure implementation preserves its current contract",
    doc: "docs/contracts/structure-grammar.md",
    hint: "Restore the structure contract or deliberately update its owning contract and inventory verifier.",
  },
  "INV-TOKEN-001": {
    title: "Canonical presentation tokens preserve the current vocabulary",
    doc: "docs/contracts/structure-grammar.md",
    hint: "Restore the current token contract or update the owning contract and verifier together.",
  },
  "INV-COMPONENT-001": {
    title: "Canonical semantic components preserve current integration contracts",
    doc: "docs/contracts/verification.md",
    hint: "Restore the canonical integration behavior or update the owning contract and inventory verifier together.",
  },
  "INV-LEGACY-001": {
    title: "Retired canonical presentation paths stay retired",
    doc: "docs/contracts/verification.md",
    hint: "Remove the retired path instead of reintroducing an older presentation owner.",
  },
  "INV-PACKAGE-001": {
    title: "Package scripts expose the canonical inventory verifier",
    doc: "docs/contracts/verification.md",
    hint: "Register verify:inventory in package.json using the canonical command.",
  },
  "SMOKE-CONFIG-001": {
    title: "Runtime smoke configuration must be valid",
    doc: "docs/contracts/verification.md",
    hint: "Use a known smoke case or fix the smoke verifier configuration.",
  },
  "SMOKE-CONNECTION-001": {
    title: "Runtime smoke target must be reachable",
    doc: "docs/contracts/verification.md",
    hint: "Start the local server or pass the correct --base-url before running runtime smoke verification.",
  },
  "SMOKE-FIXTURE-001": {
    title: "Runtime smoke fixtures must match the canonical seed",
    doc: "docs/contracts/verification.md",
    hint: "Update the smoke case and seed together when the canonical regression fixture changes.",
  },
  "SMOKE-HTTP-001": {
    title: "Public routes must return the expected HTTP status",
    doc: "docs/contracts/data-flow.md",
    hint: "Inspect route data, publication state, and 404/500 handling. Do not weaken the expected status just to make the smoke check pass.",
  },
  "SMOKE-HTTP-002": {
    title: "Public routes must not use unexpected redirects",
    doc: "docs/contracts/data-flow.md",
    hint: "Return the intended status at the original URL unless the route contract explicitly defines a redirect.",
  },
  "SMOKE-HEADER-001": {
    title: "Runtime responses must expose the expected content type",
    doc: "docs/contracts/verification.md",
    hint: "Fix the route response headers or the smoke expectation if the public contract intentionally changed.",
  },
  "SMOKE-CONTENT-001": {
    title: "Runtime responses must contain required content markers",
    doc: "docs/contracts/verification.md",
    hint: "Check that the canonical seed is loaded and that the route renders the expected public content.",
  },
  "SMOKE-CONTENT-002": {
    title: "Runtime responses must not expose forbidden content markers",
    doc: "docs/contracts/verification.md",
    hint: "Check publication filtering, search/RSS visibility, and route behavior for draft or hidden content.",
  },
  "I18N-TOPOLOGY-001": {
    title: "Canonical locale-aware route owners must exist",
    doc: "docs/contracts/verification.md",
    hint: "Restore the shared root route/navigation owner or deliberately update the locale topology contract and verifier together.",
  },
  "I18N-TOPOLOGY-002": {
    title: "Localized public routes share one route implementation",
    doc: "docs/contracts/verification.md",
    hint: "Remove physical src/pages/en or src/pages/zh copies. Generate prefixed locale routes from the shared root route implementation.",
  },
  "I18N-RUNTIME-001": {
    title: "Localized runtime routes must be reachable with the expected status",
    doc: "docs/contracts/verification.md",
    hint: "Check injected locale routing, deployment state, bindings, and route publication behavior.",
  },
  "I18N-RUNTIME-002": {
    title: "Localized documents expose the request locale",
    doc: "docs/contracts/verification.md",
    hint: "Propagate Astro.currentLocale through the Platform shell and render the correct html lang attribute.",
  },
  "I18N-RUNTIME-003": {
    title: "Structural language navigation preserves route identity",
    doc: "docs/contracts/verification.md",
    hint: "Generate structural locale links through locale navigation and URL policy rather than hardcoded prefixes.",
  },
  "I18N-RUNTIME-004": {
    title: "Localized search navigation preserves query state",
    doc: "docs/contracts/verification.md",
    hint: "Keep the search query when generating language-switcher destinations.",
  },
  "I18N-RUNTIME-005": {
    title: "Content language navigation uses real translation siblings",
    doc: "docs/contracts/verification.md",
    hint: "Resolve published translation siblings through EmDash translation identity; never derive translated detail URLs by reusing or translating a slug.",
  },
  "I18N-RUNTIME-006": {
    title: "Localized content is self-canonical",
    doc: "docs/contracts/verification.md",
    hint: "Ensure each localized public content URL canonicalizes to itself rather than another language version.",
  },
  "I18N-RUNTIME-007": {
    title: "Published translation siblings expose a consistent hreflang graph",
    doc: "docs/contracts/verification.md",
    hint: "Keep EmDash content identity and published translation status available to EmDashHead so reciprocal hreflang links remain correct.",
  },
  "I18N-RUNTIME-008": {
    title: "Localized RSS exposes the configured language",
    doc: "docs/contracts/verification.md",
    hint: "Resolve RSS language from the request locale rather than a fixed default-locale constant.",
  },
  "ADV-CHANGED-001": {
    title: "Changed-file advisory scope should come from Git",
    doc: "docs/contracts/verification.md",
    hint: "Run the advisory command inside the repository with a valid Git HEAD. Full advisory scanning remains safe as a fallback.",
  },
  "ADV-LISTING-001": {
    title: "Collection listings should bound work intentionally",
    doc: "docs/contracts/verification.md",
    hint: "Add an explicit limit when the caller only needs a bounded result set, or keep the full listing intentionally when the route truly needs it.",
  },
  "ADV-ROUTE-SIZE-001": {
    title: "Large routes deserve a reuse review",
    doc: "docs/architecture/current-architecture.md",
    hint: "Do not split a route only to reduce line count. Promote repeated I/O to queries/ or page-level presentation to site/compositions/ only when a real shared owner exists.",
  },
  "SELFTEST-001": {
    title: "Verifier self-test case must fail for the expected rule",
    doc: "docs/contracts/verification.md",
    hint: "Inspect the fixture, rule ID, or verifier behavior before trusting the modified gate.",
  },
});

export function getVerificationRule(ruleId) {
  return verificationRules[ruleId] ?? null;
}
