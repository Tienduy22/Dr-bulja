# Site

`site/` is the Platform's **expected-divergence surface** for site-level policy and page presentation.

It is not a generic container for every client-only file. Technical responsibilities still stay with their technical owners.

## Current owners

```text
site/
├── config/          URL, locale, Platform messages, language navigation
├── shell/           header/footer, localized widgets, local shell props contract
└── compositions/    page-level presentation separated from route lifecycle
```

Do not create a generic `site/extensions/`, `site/views/`, or `site/sections/` bucket by default.

## Config

`config/` owns site policy that should not be duplicated across components/routes.

Current owners include:

- `locale.ts`: supported/enabled locale metadata, default locale, Intl/RSS/date policy;
- `url-policy.ts`: public content/taxonomy/structural URL construction;
- `messages.ts`: Platform-owned UI vocabulary for every supported Platform locale;
- `locale-navigation.ts`: language-switcher policy built on URL/translation identity.

`config/` does not query CMS data. Request owners pass real translation/query data into its pure helpers.

Do not add public route literals to locale-navigation/components when `url-policy.ts` already owns that route family.

## Locale policy

The site uses one shared root route implementation. Non-default locale routes are generated from the registry in `astro.config.mjs`; `site/` must not assume physical `src/pages/<locale>/` copies exist.

Request-aware code resolves locale from `Astro.currentLocale`. Platform-owned copy uses `messages.ts`; CMS-authored titles, taxonomy/menu labels, and site-specific marketing copy remain translation data, not Platform messages.

Content-detail locale navigation uses real published translation siblings/slugs. Structural routes may reuse route identity. Do not synthesize translated detail URLs by reusing the current slug.

## Shell

`shell/` owns site header/footer presentation, `LocalizedWidgetArea.astro`, and `shell-contract.ts`.

`Base.astro` prepares/passes shell data; the shell does not import back into `layouts/`, `pages/`, or `queries/`.

Public menu behavior is strict-locale. The shell may display no `primary`/`footer` items when the requested locale has no exact menu row; it must not present a fallback-language menu as localized navigation.

Footer widget presentation is intentionally conservative because upstream widget areas are site-wide:

- default-locale content widgets may render;
- exact-locale menu widgets may render;
- unsupported component widgets stay omitted until they have a locale-aware contract.

Current header/footer visual design is reference implementation only.

## Compositions

`compositions/` owns page-level presentation after request/data preparation.

A composition may:

- arrange semantic components;
- select/use structure primitives;
- own page-class art direction and local CSS;
- accept prepared links/data/edit metadata/messages through props.

A composition must not:

- query EmDash directly;
- decide request status/cache behavior;
- duplicate site URL/locale policy;
- hard-code Platform-owned language labels that belong in `messages.ts`;
- become a source of architectural rules merely because the reference site uses it.

## Reference site is non-normative

The current Home/Page/Post/Product/Taxonomy compositions and shell exist to exercise the canonical Platform. Their:

- copy;
- section order;
- layout hierarchy;
- chosen primitive combinations;
- header/footer arrangement;
- visual treatment;

are not templates that client sites must copy.

Client delivery may replace or substantially rewrite compositions and shell presentation while preserving data/dependency/locale contracts.

## What does not belong here

- Client-only route request logic → `pages/`.
- Shared/promoted I/O knowledge → `queries/`.
- Reusable semantic presentation proven beyond one site → `components/`.
- Neutral geometry algorithm → `structure/`.
- Project history/runbooks → Project Knowledge/phase notes, not `src/site/`.

Use responsibility, not provenance, to place code.
