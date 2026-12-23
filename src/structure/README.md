# Structure layout grammar

`structure/` is the neutral geometry/topology layer of the Platform. It does not know about Posts, Products, Pages, routes, Content Model fields, branding, or client business domains.

Import only through `@structure`.

```ts
import {
  Container,
  Section,
  Breakout,
  Stack,
  Cluster,
  Columns,
  Grid,
  Split,
  Rail,
  Mosaic,
  MosaicItem,
  Masonry,
  Overlay,
  Sticky,
  Scroller,
} from "@structure";
```

## Invariants

- No queries or request state.
- No EmDash imports.
- No imports from other `src/` layers.
- No business/content semantics in primitive names or props.
- No branding/copy.
- Parent compositions decide external spacing between major regions.
- Add a primitive only for a distinct layout algorithm, not for a named section/preset.
- The reference site's current primitive combinations are examples, not client design standards.

## Selection order

Reason from **frame → flow → topology → spatial behavior**.

| Layer | Primitive | Use when |
| --- | --- | --- |
| Frame | `Container` | Bound width and horizontal gutters |
| Frame | `Section` | Provide block-axis spacing for a region |
| Frame | `Breakout` | Let one child widen beyond a narrower flow |
| Flow | `Stack` | Siblings flow vertically |
| Flow | `Cluster` | Siblings flow horizontally and may wrap |
| Flow | `Columns` | One continuous flow fragments through columns |
| Topology | `Grid` | Independent items use uniform row/column tracks |
| Topology | `Split` | Exactly two peer regions divide space by ratio |
| Topology | `Rail` | Flexible main region plus bounded side region |
| Topology | `Mosaic` + `MosaicItem` | Author controls asymmetric track occupancy |
| Topology | `Masonry` | Independent variable-height items pack automatically |
| Topology | `Overlay` | Multiple children share the same frame/layers |
| Behavior | `Sticky` | A region follows sticky viewport behavior |
| Behavior | `Scroller` | Items remain one row and overflow horizontally |

## Decision rules

- Use `Grid` for equal-role items on uniform tracks.
- Use `Masonry` when equal-role items have varying natural height and should auto-pack.
- Use `Mosaic` when the composition intentionally assigns different spans.
- Use `Split` for two peers; use `Rail` when one side is bounded/intrinsic.
- Use `Columns` only for a continuous reading/content flow, not card collections.
- Use `Breakout` to widen one child without changing source flow; it is not an overlap/free-positioning primitive.
- Use `Overlay` for same-frame layering; do not turn it into a coordinate engine.
- Use `Scroller` instead of adding `nowrap` behavior to `Cluster`.
- `Sticky` is a behavior modifier, commonly nested inside another topology.

## Public primitives

### `Container`

Bounds content width and keeps side gutters.

| Prop | Values | Default |
| --- | --- | --- |
| `width` | `content \| wide \| full` | `wide` |

Primary CSS hooks: `--container-gutter`, `--content-width`, `--wide-width`.

### `Section`

Adds block-axis spacing for a major region. It is not a replacement for `Stack`.

| Prop | Values | Default |
| --- | --- | --- |
| `as` | `section \| div` | `section` |
| `space` | `none \| sm \| md \| lg \| xl` | `md` |

Primary CSS hooks include `--section-space-start` and `--section-space-end`.

### `Breakout`

Widens one child while preserving DOM order and vertical flow.

| Prop | Values | Default |
| --- | --- | --- |
| `width` | `wide \| full` | `wide` |

Use with a narrower parent flow, for example:

```astro
<Container width="content">
  <Stack>
    <p>...</p>
    <Breakout width="wide"><figure>...</figure></Breakout>
    <p>...</p>
  </Stack>
</Container>
```

### `Stack`

Vertical sibling flow.

| Prop | Values | Default |
| --- | --- | --- |
| `as` | `div \| ul \| ol` | `div` |
| `gap` | `none \| sm \| md \| lg` | `md` |
| `align` | `stretch \| start \| center \| end` | `stretch` |

### `Cluster`

Horizontal flow with wrapping.

| Prop | Values | Default |
| --- | --- | --- |
| `as` | `div \| ul \| ol` | `div` |
| `gap` | `none \| sm \| md \| lg` | `sm` |
| `align` | `start \| center \| end \| baseline \| stretch` | `center` |
| `justify` | `start \| center \| end \| between` | `start` |

### `Columns`

Fragments one continuous flow through multiple columns. Reading order is down the current column then into the next column.

| Prop | Values | Default |
| --- | --- | --- |
| `as` | `div \| ul \| ol` | `div` |
| `columns` | `1..4` | `2` |
| `gap` | `none \| sm \| md \| lg` | `md` |

Current container behavior: `4 → 3` at `68rem`, `3–4 → 2` at `54rem`, `2–4 → 1` at `36rem`.

Do not use for independent Post/Product/card collections.

### `Grid`

Uniform independent-item grid. Direct children do not have a span API.

| Prop | Values | Default |
| --- | --- | --- |
| `as` | `div \| ul \| ol` | `div` |
| `columns` | `1..6` | `3` |
| `gap` | `none \| sm \| md \| lg` | `md` |
| `align` | `start \| center \| end \| stretch` | `stretch` |

Current container behavior: `4–6 → 3` at `68rem`, `3–6 → 2` at `54rem`, `2–6 → 1` at `36rem`.

### `Split`

Two peer regions. `ratio` is a `start:end` weight, not a design preset.

| Prop | Values | Default |
| --- | --- | --- |
| `ratio` | positive finite `x:y` | `1:1` |
| `gap` | `none \| sm \| md \| lg` | `lg` |
| `align` | `start \| center \| end \| stretch` | `stretch` |
| `collapse` | `stack \| none` | `stack` |

Slots: `start`, `end`. Missing one slot collapses to one column. `collapse="stack"` becomes one column at container `68.75rem`.

### `Rail`

Flexible main region plus bounded rail. DOM order keeps main before rail; `side` changes wide-layout visual placement.

| Prop | Values | Default |
| --- | --- | --- |
| `side` | `start \| end` | `end` |
| `width` | `sm \| md \| lg` | `md` |
| `gap` | `none \| sm \| md \| lg` | `lg` |
| `align` | `start \| center \| end \| stretch` | `stretch` |
| `collapse` | `stack \| none` | `stack` |

Default slot = main; named slot = `rail`. Widths are approximately `12rem`, `16rem`, `20rem` and can be overridden with `--rail-width`.

### `Mosaic` + `MosaicItem`

Asymmetric author-directed layout on a 12-track canvas.

`Mosaic`:

| Prop | Values | Default |
| --- | --- | --- |
| `as` | `div \| ul \| ol` | `div` |
| `gap` | `none \| sm \| md \| lg` | `md` |

`MosaicItem`:

| Prop | Values | Default |
| --- | --- | --- |
| `as` | `div \| li` | `div` |
| `span` | `1..12` | `12` |
| `spanNarrow` | `1..12` | `12` |
| `spanCompact` | `1..12` | `12` |

`spanNarrow` applies at `64rem`; `spanCompact` at `42rem`.

Do not add offset/start-column/row-span APIs without repeated evidence.

### `Masonry`

Auto-packs independent equal-role items with varying natural heights.

| Prop | Values | Default |
| --- | --- | --- |
| `as` | `div \| ul \| ol` | `div` |
| `columns` | `1..6` | `3` |
| `gap` | `none \| sm \| md \| lg` | `md` |

Current responsive column behavior follows the same broad breakpoints as `Grid`.

The public contract is independent of the internal CSS packing technique.

### `Overlay`

Places direct children in the same frame. Source order is the default layer order; composition/site CSS may control z-index/alignment/decoration.

No structure-specific props beyond normal HTML attributes.

Do not add arbitrary x/y/rotate/scale positioning to make it a free-form layout engine.

### `Sticky`

Adds sticky positioning behavior without content semantics.

No structure-specific props beyond normal HTML attributes. Default offset is `var(--sticky-offset, var(--spacing-8))`.

Current implementation becomes static in collapsed `Rail`/`Split` contexts around the platform collapse threshold.

### `Scroller`

Keeps items on one row and scrolls horizontally instead of wrapping.

| Prop | Values | Default |
| --- | --- | --- |
| `as` | `div \| ul \| ol` | `div` |
| `gap` | `none \| sm \| md \| lg` | `sm` |
| `snap` | `none \| start` | `start` |

Item width is controlled by the caller/site with `--scroller-item-width` rather than a domain preset.

## Composition recipes

Recipes are examples, not new components:

| Need | Typical composition |
| --- | --- |
| Standard region | `Section → Container` |
| Reading column | `Section → Container(content) → Stack` |
| Wide figure inside reading flow | `Stack(..., Breakout(...), ...)` |
| Two-part hero/text-media | `Section → Container → Split` |
| Main + sidebar/TOC | `Rail(main, rail)`; optionally `Sticky(rail)` |
| Uniform collection | `Grid(items)` |
| Variable-height gallery/cards | `Masonry(items)` |
| Bento/featured occupancy | `Mosaic(MosaicItem...)` |
| Metadata/actions/tags | `Cluster(items)` |
| Same-frame media/content | `Overlay(...)` |
| Horizontal discovery | `Scroller(items)` |

A site may use different compositions or site-specific CSS when art direction requires it. Do not promote a reference recipe into `structure/` unless a distinct reusable algorithm appears.

## Changing the grammar

When changing a primitive API/behavior:

1. update the implementation;
2. update `src/structure/index.ts` when exports change;
3. update this README and `docs/contracts/structure-grammar.md` when the contract changes;
4. update callers;
5. update `verify:structure` when a machine-provable public/default contract intentionally changes;
6. update `verify:inventory` when the canonical primitive inventory changes;
7. run `pnpm verify:structure`, `pnpm verify:architecture:strict`, and relevant type/build checks;
8. finish with `pnpm verify:platform:strict` before merge/release.

Do not add verifier checks for private helper names or incidental CSS/source strings when the public contract can be proved more directly.
