# Queries

`queries/` contains **promoted shared I/O knowledge**. It is not a mandatory service layer around EmDash.

Keep request-specific or one-off reads in the route until reuse or meaningful upstream coupling justifies promotion.

## Public capability shape

A public capability uses:

```text
queries/<capability>/
├── index.ts        # re-export manifest only
└── <implementation>.ts
```

Import public capabilities through `@queries/<capability>`.

Do not deep-import another capability's implementation.

`queries/_shared/` is private to the query layer and has no public alias.

## Current capabilities

- `listing`: collection listing plus optional taxonomy enrichment/cache-hint aggregation.
- `term`: taxonomy term loading/archive data support.
- `site-identity`: site settings normalized into shared identity data.

Read each capability's source/`index.ts` for the live API rather than treating this README as a symbol manifest.

## Promotion criteria

Promote route I/O into `queries/` when at least one is true:

- multiple real callers need the same I/O knowledge;
- the capability centralizes non-trivial EmDash coupling/cache behavior;
- a stable semantic query contract exists beyond a 1:1 API rename.

Do not create a query capability only to reduce route line count.

## Dependency rules

Query code may depend on:

- EmDash query APIs/types needed for I/O;
- `queries/_shared/`;
- other public query capabilities through `@queries/<capability>`.

Query code must not depend on:

- `site/`;
- `components/`;
- `structure/`;
- `layouts/`;
- `pages/`.

Avoid capability cycles.

## Data/cache/error behavior

A query capability returns data/errors/cache metadata needed by the caller. It does not decide the final HTTP response.

The route/layout caller owns:

- required vs optional classification;
- 404 vs 500 behavior;
- final response cache application;
- URL/locale preparation;
- page composition.

Do not swallow upstream failure inside a shared query helper unless that graceful-degradation behavior is itself an explicit part of the query contract.
