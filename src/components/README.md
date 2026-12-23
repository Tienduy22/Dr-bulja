# Components

`components/` contains reusable **semantic presentation** for the canonical Platform. Components know what they render; they do not own request/data loading.

The current default site's use of these components is reference coverage, not a visual standard for client delivery.

## Rules

- Do not call EmDash query APIs from IntelCloud components.
- Receive data through props.
- Preserve inline-edit attributes/metadata passed by callers.
- Import neutral geometry through `@structure` rather than reimplementing common layout algorithms inside semantic components.
- Application semantic domains do not import other application semantic domains.
- Application domains may use foundation domains (`content`, `media`) and `@structure`.
- Use public EmDash UI primitives/types when they genuinely belong to presentation/integration; do not wrap them 1:1 merely to hide EmDash.
- Public cross-owner imports go through `@components/<domain>`.
- Each domain `index.ts` is a re-export manifest. The index is the source of truth for current public symbols.

## Current domain roles

| Domain | Role |
| --- | --- |
| `content` | Cross-domain content presentation/behavior such as Prose, TOC, gallery, header, terms, tabs/accordion/carousel, WidgetArea integration |
| `media` | Shared media presentation/helpers such as Avatar, Lightbox, media URL compatibility handling |
| `navigation` | Breadcrumb/navigation semantics |
| `page` | Page Blocks integration and Page block renderers |
| `post` | Post card/meta/comments semantics and pure adapters/helpers |
| `product` | Product card/meta semantics and pure adapters |
| `taxonomy` | Shared taxonomy presentation semantics |

`content` and `media` are the current foundation domains. The others are application semantic domains.

## Pure adapters and helpers

A helper/adapter may live next to its semantic component when it transforms already-loaded data into presentation props.

It must not:

- query;
- read Astro request/runtime state;
- own route status/cache behavior;
- own site URL/locale policy independently.

Examples include Post/Product card adapters and reading-time calculation.

## Component vs site composition

Use `components/` for semantic capability that is reusable independently of one page's art direction.

Keep page-level composition in `site/compositions/` when the code mainly decides how multiple semantic capabilities are arranged for a site/page class.

Do not promote a section into `components/` merely because it exists on the reference homepage/archive/detail design.

## CSS

Component-local CSS may own the component's semantic presentation.

Use shared tokens from `styles/tokens.css`. Promote a new token only when it represents reusable vocabulary; do not move one reference-site styling choice into shared tokens solely to make it easier to copy.

## Public API changes

When adding/removing a public component/helper/type:

1. update the domain `index.ts`;
2. preserve dependency rules;
3. update callers;
4. run architecture/type/build checks;
5. update a contract/ADR only if the public semantics or architecture changed.
