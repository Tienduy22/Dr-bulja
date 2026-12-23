import localeRegistry from "../src/site/config/locale-registry.json" with { type: "json" };
import fs from "node:fs";
import path from "node:path";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  createVerificationReport,
  parseVerifierArgs,
} from "./verification-report.mjs";

const cli = parseVerifierArgs();
const defaultRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const root = cli.root ? resolve(cli.root) : defaultRoot;

const report = createVerificationReport({
  verifier: "platform-i18n-topology",
  repoRoot: root,
  json: cli.json,
});

const requiredPublicRouteOwners = [
  "src/pages/index.astro",
  "src/pages/posts/index.astro",
  "src/pages/posts/[slug].astro",
  "src/pages/pages/[slug].astro",
  "src/pages/products/index.astro",
  "src/pages/products/[slug].astro",
  "src/pages/category/[slug].astro",
  "src/pages/tag/[slug].astro",
  "src/pages/type/[slug].astro",
  "src/pages/search.astro",
  "src/pages/rss.xml.ts",
  "src/site/config/locale.ts",
  "src/site/config/locale-navigation.ts",
  "src/site/config/url-policy.ts",
  "src/components/navigation/LanguageSwitcher.astro",
];

for (const rel of requiredPublicRouteOwners) {
  if (!fs.existsSync(path.join(root, rel))) {
    report.error(
      "I18N-TOPOLOGY-001",
      `Missing canonical locale-aware route/navigation owner: ${rel}`,
      { file: rel },
    );
  }
}

// Locale routes are injected from the shared project registry;
// physical locale trees would reintroduce duplicate route implementations.
for (const locale of localeRegistry.locales.filter(code => code !== localeRegistry.defaultLocale)) {
  const rel = `src/pages/${locale}`;
  if (fs.existsSync(path.join(root, rel))) {
    report.error(
      "I18N-TOPOLOGY-002",
      `Physical locale route tree must stay absent: ${rel}. Localized public routes are generated from the shared root route implementation.`,
      { file: rel },
    );
  }
}

report.finish({
  passMessage: "Platform i18n topology verification PASS",
  extra: {
    defaultLocale: localeRegistry.defaultLocale,
    injectedLocales: localeRegistry.locales.filter(code => code !== localeRegistry.defaultLocale),
    sharedRouteOwners: requiredPublicRouteOwners.length,
  },
});
