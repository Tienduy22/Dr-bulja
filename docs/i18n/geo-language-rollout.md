# Dr Bulja — Geo-IP language redirect (Option A, rebased 2026-11-20)

## Source baseline and what changed

This patch is rebased onto the uploaded archive
`client-drbulja-redesign(20261120-090620).zip` (20 Nov 2026, 09:06:20 local).
It is **not** the previous patch applied wholesale. The latest chatbot v6 anti-spam,
Turnstile, Gemini gateway, rate limits, vectorize bindings, production/staging
variables, script entries and legacy permalink handling are preserved.

The 7 enabled website locales are `en`, `fr`, `de`, `es`, `ja`, `ko`, `zh-CN`.
English is at `/`, while translated homepages are `/fr/`, `/de/`, `/es/`,
`/ja/`, `/ko/`, `/zh-CN/`.

## How it works

- `GET /` from a human HTML browser is geo-selected via Cloudflare `request.cf.country`.
- Supported official language in the visitor's country is preferred; in multilingual
  countries the supported browser language can disambiguate. Where the country's
  native language is not supported, use `Accept-Language`, then the cached Unicode
  CLDR-derived territory ranking of available languages, then English.
- Automatic redirect is 302, never 301. Redirects and the English root response
  are non-cacheable. The code merges existing Vary header values.
- Explicit language URLs, legacy WordPress links, translated deep links, EmDash
  admin, static assets, APIs, sitemaps, feeds, search crawler requests,
  non-GET navigations and preview requests are not geo-redirected.
- Clicking a language-switcher link adds `site_lang=<locale>` so middleware sets
  `drb_preferred_language` (HttpOnly, SameSite=Lax, one-year cookie) and redirects
  to a clean URL. This also handles selecting English at `/` from a foreign IP.
- Canonical and hreflang links do not receive `site_lang`; only visible switcher
  anchors do.

## Live EmDash staging audit: 2026-11-20

A read-only MCP `content_list(collection="pages",locale=...)` query of the
connected `MCP-Drbulja-staging` instance returned a Published Home page for each
of the seven locales:

| Locale | Home slug | Status in connected staging |
| --- | --- | --- |
| en | home | published |
| fr | accueil | published |
| de | startseite | published |
| es | inicio | published |
| ja | home-ja | published |
| ko | home-ko | published |
| zh-CN | home-zh-cn | published |

This is **newer** than `docs/i18n/staging-audit-2026-11-20.md`, which reported
translated entries as Draft earlier that day. Both observations may reflect
successive publication changes; the current MCP result is what this staging
allowlist is based on. **Published does not prove that `/fr/` etc return HTTP 200
or that the translations are scientifically reviewed.** Existing source audit
reports translation-quality issues in other content, including Draft posts.
No CMS records were edited or published by this patch.

## Cloudflare environment policy

- `wrangler.jsonc` top-level `vars.GEO_PUBLISHED_HOME_LOCALES` = `en` (production
  kept safe; do not silently activate untranslated/unreviewed live routes).
- `wrangler.jsonc` `env.staging.vars.GEO_PUBLISHED_HOME_LOCALES` =
  `en,fr,de,es,ja,ko,zh-CN` because the connected staging CMS now reports
  each Home page Published. If even one of these localized pages does not return
  200 or contains unsuitable content, remove that locale from the staging list
  before deployment.
- The binding is a **deployment-time approval list**, not an automatic CMS
  status lookup on every request. Missing/unset binding defaults to `en` only.

## Apply to exactly the supplied source

Method 1: Extract the ZIP's `client-drbulja-redesign/` directory on top of
that same folder in the supplied source. This replaces **only** listed files
and adds new ones. Do not extract the previous patch, which would remove or
revert newer chatbot configuration.

Method 2 (for Git repositories): Use the accompanying `*.patch` via
`git apply --check ../drbulja-geo-language-20261120-rebased.patch` then
`git apply ../drbulja-geo-language-20261120-rebased.patch` from the project root,
provided the repo matches the uploaded archive exactly. A conflicting diff
means the local source has changed again; review rather than force applying.

## Local checks

```powershell
node --experimental-strip-types --test scripts/verify/test-geo-language.mjs
node scripts/verify-drbulja-i18n-source.mjs
node scripts/verify-i18n-topology.mjs
pnpm typecheck
pnpm build
```

`pnpm typecheck` and `pnpm build` require the project's expected Node/pnpm and
installed dependencies. This editing environment used Node 22 and did **not**
run an Astro build or an actual Cloudflare staging deploy.

## Before enabling the staging redirect on a public endpoint

1. Check each localized Home URL returns 200 with the intended locale, correct
   content, canonical, reciprocal hreflang and usable menu links.
2. Deploy to the staging Worker via your existing approved pipeline.
3. Simulate country request geolocation at the real Cloudflare edge (VPN/test
   harness): France -> 302 `/fr/`, Germany -> `/de/`, Mexico -> `/es/`,
   Japan -> `/ja/`, Korea -> `/ko/`, China -> `/zh-CN/`.
4. From a French IP select English in the Header (`/?site_lang=en`): it should
   set the cookie, return to `/`, and stay English on subsequent loads.
5. Verify old WordPress permalink rewrites and redirects, API/chatbot, Turnstile,
   RSS, sitemap and crawler fetches still work as before.
6. Inspect cache behavior (especially `/`); make sure Cloudflare cache rules
   do not override the response's private/no-store headers.
7. Only after staging review, separately update the top-level production
   allowlist and deploy with release approval.

Geo-IP identifies the *network's approximate country*, not a person's actual
language. The CLDR ranking is a proxy, not a guarantee that someone can read
scientific terminology. Manual language selection always overrides Geo-IP.
