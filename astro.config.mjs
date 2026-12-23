import siteLocaleRegistry from "./src/site/config/locale-registry.json" with { type: "json" };
import cloudflare from "@astrojs/cloudflare";
import react from "@astrojs/react";
import { d1, r2, sandbox } from "@emdash-cms/cloudflare";
import { defineConfig } from "astro/config";
import emdash from "emdash/astro";
import drbuljaSciencePT from "@drbulja/science-pt";
import drbuljaAutoPost from "@drbulja/autopost";
import drbuljaAnalytics from "@drbulja/analytics";
import drbuljaChatbot from "@drbulja/chatbot";

const siteI18n = {
  defaultLocale: siteLocaleRegistry.defaultLocale,
  locales: siteLocaleRegistry.locales,
  routing: { prefixDefaultLocale: false },
};

const localizedPublicRouteRegistry = [
  { pattern: "", entrypoint: "./src/pages/index.astro" },
  { pattern: "posts", entrypoint: "./src/pages/posts/index.astro" },
  { pattern: "posts/[slug]", entrypoint: "./src/pages/posts/[slug].astro" },
  { pattern: "pages/[slug]", entrypoint: "./src/pages/pages/[slug].astro" },
  { pattern: "products", entrypoint: "./src/pages/products/index.astro" },
  {
    pattern: "products/[slug]",
    entrypoint: "./src/pages/products/[slug].astro",
  },
  {
    pattern: "category/[slug]",
    entrypoint: "./src/pages/category/[slug].astro",
  },
  { pattern: "tag/[slug]", entrypoint: "./src/pages/tag/[slug].astro" },
  { pattern: "type/[slug]", entrypoint: "./src/pages/type/[slug].astro" },
  { pattern: "[section]", entrypoint: "./src/pages/[section].astro" },
  { pattern: "services/[slug]", entrypoint: "./src/pages/services/[slug].astro" },
  { pattern: "search", entrypoint: "./src/pages/search.astro" },
  { pattern: "rss.xml", entrypoint: "./src/pages/rss.xml.ts" },
];

function localizedPublicRoutes({ defaultLocale, locales }) {
  return {
    name: "intelcloud-localized-public-routes",

    hooks: {
      "astro:config:setup": ({ injectRoute, logger }) => {
        if (!locales.every((locale) => typeof locale === "string")) {
          throw new Error(
            "IntelCloud localized public routes currently require string locale codes.",
          );
        }

        const localizedLocales = locales.filter(
          (locale) => locale !== defaultLocale,
        );

        for (const locale of localizedLocales) {
          for (const route of localizedPublicRouteRegistry) {
            const pattern = route.pattern
              ? `/${locale}/${route.pattern}`
              : `/${locale}`;

            injectRoute({
              pattern,
              entrypoint: new URL(route.entrypoint, import.meta.url),
              prerender: false,
            });
          }

          logger.info(
            `Injected ${localizedPublicRouteRegistry.length} public routes for "${locale}"`,
          );
        }
      },
    },
  };
}

export default defineConfig({
  output: "server",
  adapter: cloudflare(),
  i18n: siteI18n,
  image: {
    layout: "constrained",
    responsiveStyles: true,
  },
  integrations: [
    react(),
    localizedPublicRoutes(siteI18n),
    emdash({
      // Isolate the local read-your-writes bookmark from other EmDash projects
      // served on localhost. A bookmark minted by another D1 database is invalid.
      database: d1({
        binding: "DB",
        session: "auto",
        bookmarkCookie: "__drbulja_d1_bookmark",
      }),
      storage: r2({ binding: "MEDIA" }),
      sandboxRunner: sandbox(),
      marketplace: "https://marketplace.emdashcms.com",
      plugins: [drbuljaSciencePT(), drbuljaAutoPost(), drbuljaAnalytics(), drbuljaChatbot()],
    }),
  ],
  devToolbar: { enabled: false },
});
