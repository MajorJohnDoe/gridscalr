# ADR 0020: Strict SVG sanitizer, shared vector rendering and SVG tools

- Status: Accepted; Phase 2C foundation implemented for [#583](https://github.com/MajorJohnDoe/gridscalr/issues/583) on epic [#572](https://github.com/MajorJohnDoe/gridscalr/issues/572); closed editor-metadata compatibility amended for [#592](https://github.com/MajorJohnDoe/gridscalr/issues/592); elliptical-arc conversion amended for [#596](https://github.com/MajorJohnDoe/gridscalr/issues/596); standard SVG 1.1 DOCTYPE, `xml:space` and root viewport compatibility amended for [#597](https://github.com/MajorJohnDoe/gridscalr/issues/597); harmless default/hint style properties amended for [#598](https://github.com/MajorJohnDoe/gridscalr/issues/598); unit-suffixed `stroke-width` and CSS percentage `rgb()`/`rgba()` channels amended for [#599](https://github.com/MajorJohnDoe/gridscalr/issues/599); bounded miter-limit/dash-offset, `paint-order` and `clip-rule` hints amended for [#600](https://github.com/MajorJohnDoe/gridscalr/issues/600); local `clipPath` support, schema 32 clip data and shared vector clipping amended for [#601](https://github.com/MajorJohnDoe/gridscalr/issues/601); schema 33 raw SVG fallback storage exception amended (ADR 0021, [#612](https://github.com/MajorJohnDoe/gridscalr/issues/612)); explicit per-file raw SVG fallback UX amended (ADR 0021, [#615](https://github.com/MajorJohnDoe/gridscalr/issues/615))
- Date: 2026-12-17 (editor metadata amendment 2026-12-18; arc conversion amendment 2026-12-18; DOCTYPE and viewport amendment 2026-12-18; default/hint style amendment 2026-12-18; stroke-width and percentage RGB channel amendment 2026-12-18; stroke hint grammar amendment 2026-12-18; clipPath and schema 32 amendment 2026-12-18)
- Deciders: GridScalr maintainer
- Supersedes: none
- Related: [0013](0013-module-first-foundation.md), [0018](0018-tool-chest-schema-30.md), [0019](0019-tool-chest-resources-schema-31.md), backlog [#602](https://github.com/MajorJohnDoe/gridscalr/issues/602) (`<mask>` and other deferred SVG constructs)

## Context

Phase 2A ([ADR 0019](0019-tool-chest-resources-schema-31.md), issue #577) fixed
the schema 31 SVG contract: `Project.assets` and local `ContentResource` records
carry normalized `SvgArtwork` primitives and a lowercase SHA-256 of the canonical
sorted-key JSON, and the `svg` tool payload references an asset by `assetHash`
and `assetKind: "svg"`. `src/model/svgArtwork.ts` and
`src/model/svgArtworkValidation.ts` define and validate the primitive model, but
no untrusted `.svg` file is parsed by the app yet and no renderer consumes the
primitives.

Phase 2C adds the sanitizer boundary and the shared renderer. An SVG file is
untrusted input that can request network access, execute script or exhaust
resources if handed to a browser or DOM parser. GridScalr must never hand raw
markup to an HTML/SVG engine, never store or render it, and must render the same
sanitized artwork as true vector geometry on the canvas, in PNG composition and
in PDF export. This ADR records the parser, allowlist, normalization, limits,
error model, renderer pipeline and module map **before** production code, as
ADR 0013 requires. Schema 31 carried the original primitive artwork; the
Phase 6 amendment for [#601](https://github.com/MajorJohnDoe/gridscalr/issues/601)
extends persisted `SvgArtwork` with optional local `clipPath` data under schema
32 and renders clipping identically on canvas, PNG composition, thumbnails,
ghost preview and true-vector PDF. `<mask>` stays rejected and is deferred to
backlog [#602](https://github.com/MajorJohnDoe/gridscalr/issues/602).

## Decision

### 1. Strict XML parsing, never a browser parser

`src/model/svgXml.ts` is a small, pure, strict XML tokenizer/parser written for
this purpose. It does not use `DOMParser`, `innerHTML`, an HTML parser, a network
API or a third-party XML library, so it behaves identically in WebView2, the
browser fallback, Node and Vitest, and never resolves an external entity.

It accepts:

- one root element preceded by an optional UTF-8 BOM, an optional XML
  declaration (`<?xml version="1.0" ...?>`), an optional exact standard SVG 1.1
  PUBLIC DOCTYPE
  (`<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">`,
  tolerating whitespace and single/double quote spelling) and
  whitespace/comments;
- comments `<!-- ... -->` (ignored; `--` inside is malformed);
- standard start/end/self-closing tags with quoted attributes and XML name
  syntax, and namespace declarations (`xmlns`, `xmlns:prefix`);
- only the five predefined XML entities (`&amp;`, `&lt;`, `&gt;`, `&quot;`,
  `&apos;`) in attribute values and ignored text.

The standard DOCTYPE is matched literally as inert metadata. Its DTD is never
fetched, parsed, expanded or resolved, no network API is involved, and no CSP
or capability changes.

It always rejects, with a specific error code:

- every other `<!DOCTYPE ...>` (wrong public or system id, `SYSTEM`-only,
  internal subset `[...]`, lowercase or malformed spelling, duplicate or
  non-leading placement), `<!ENTITY ...>` and every other `<!...>` declaration
  (XXE and billion-laughs are impossible because no DTD or custom entity is ever
  read);
- CDATA sections, processing instructions other than the leading XML
  declaration (in particular `<?xml-stylesheet ...?>`), unknown or numeric entity
  references, raw `&` not forming a known entity, mismatched or unclosed tags,
  duplicate attributes, trailing content after the root and non-whitespace text
  outside ignored elements;
- a tree deeper than 64 levels or with more than 20,000 XML nodes while parsing,
  before any sanitizer walk (the artwork limits below are stricter);
- invalid UTF-8 bytes at the intake boundary (`TextDecoder(..., { fatal: true })`).

The parser returns a small element/text tree; it never executes, fetches,
decodes a URL or interprets markup.

### 2. Element, attribute and namespace allowlist

The root must be `svg` with no namespace or the SVG namespace
(`http://www.w3.org/2000/svg`), optionally prefixed when that prefix is bound to
the SVG namespace. `xmlns`/`xmlns:*` declarations are parsed as namespace maps
and are never rendered; prefixed attributes are rejected as `namespaceForbidden`
except for the closed editor allowlist described below (`xlink`, `xml`,
unknown and unbound prefixes remain rejected, and `xlink:href` still reports
`externalReferenceForbidden`). `href`, `src` and every attribute whose local
name starts with `on` (case-insensitive) are rejected anywhere in the document,
including inside ignored subtrees.

Allowed SVG elements:

| Element | Handling |
| --- | --- |
| `svg` | Root only; provides `viewBox` (or numeric/absolute-unit `width`/`height`), ignored validated `x`/`y`, `version`, `zoomAndPan`, `preserveAspectRatio`, inherited presentation/`style` attributes and an optional root `transform`. Nested `svg` is rejected. |
| `g` | Group primitive with `id`, `transform`, `xml:space`, `display`/`clip-path` no-ops and inherited presentation/`style` attributes. |
| `rect`, `circle`, `ellipse`, `line`, `polyline`, `polygon`, `path` | Shape primitives with their geometry attributes plus `id`, `transform`, `xml:space`, `display`/`clip-path` no-ops and presentation/`style` attributes. |
| `title`, `desc` | Ignored (text content only; nested markup is rejected). |
| `metadata` | Ignored subtree: well-formed XML content is parsed and skipped, while forbidden tags and attributes are still rejected. |
| `sodipodi:namedview` | Ignored Inkscape/Sodipodi editor metadata subtree only when its prefix is bound to the canonical or old Sodipodi namespace. Every descendant is recursively scanned for forbidden elements and attributes; its children are never emitted as primitives. |
| `inkscape:perspective` | Ignored Inkscape editor metadata subtree only when its prefix is bound to the Inkscape namespace, scanned recursively like `namedview`; its children are never emitted. |
| `defs` | Ignored when it is empty, when every element child is a scanned ignored editor metadata element (for example `<inkscape:perspective>`), or when its element children are scanned ignored editor metadata plus local `<clipPath>` definitions; any other child remains rejected after the full forbidden-content scan. |
| `clipPath` | Allowed only as a direct child of `defs`. Requires a unique local `id`, accepts `clipPathUnits` omitted or `userSpaceOnUse`, closed safe clip shapes/groups/transforms and inherited `clip-rule`, resolves to at most one geometry shape (multiple shapes reject `multipleClipShapes`) and is flattened deterministically in document order into normalized clip data. `objectBoundingBox`/unknown units, forbidden or unknown children and duplicate/missing ids reject. |

Harmless editor metadata is accepted only through a closed allowlist:

- namespace declarations are inert and never emitted;
- `xml:space` with the harmless values `default` or `preserve` is ignored on
  the root and allowed SVG elements; other values reject with
  `invalidAttribute`, while `xml:base` and other `xml:*` attributes keep
  `namespaceForbidden`;
- prefixed attributes whose prefix is bound to Inkscape
  (`http://www.inkscape.org/namespaces/inkscape`, with or without a trailing
  slash) or Sodipodi
  (`http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd` or the old
  `http://inkscape.sourceforge.net/DTD/sodipodi-0.dtd`) are ignored on the
  root and allowed SVG elements (for example `inkscape:version`,
  `sodipodi:docname`, `inkscape:label`) only after the full dangerous-name
  scan; `on*`, `href`, `src` and unsafe `style` values still reject with their
  specific codes;
- `<sodipodi:namedview>` in the canonical or old Sodipodi namespace is ignored
  as a whole subtree after every descendant is recursively scanned for
  forbidden elements/attributes (`script`, `foreignObject`, `image`, `text`,
  `style`, `href`/`src`, `on*`, unsafe CSS values and forbidden constructs);
- `<inkscape:perspective>` in the Inkscape namespace is ignored as a scanned
  subtree, including inside `defs`;
- empty `<defs>` and `<defs>` whose only element children are ignored editor
  metadata (`inkscape:perspective`) are ignored after the dangerous-attribute
  scan.

Non-empty `defs` with other children, gradients/filters/scripts inside ignored or editor elements,
unknown or evil namespaces, unbound prefixes, `xml:*` such as `xml:base` and
foreign rendering elements remain rejected with their existing specific codes.

Local `<clipPath>` definitions are parsed only after the global
forbidden-content scan and only inside `<defs>`; a `clipPath` elsewhere rejects
`clipPathOutsideDefs`. Each definition requires a non-empty `id` and rejects
duplicate raw ids (`duplicateClipPathId`); its attributes are limited to `id`,
`clipPathUnits`, `transform`, the closed presentation/`style` allowlist and
inline safe `style` declarations, `xml:space` and the closed editor metadata
attributes. `clipPathUnits` is omitted or exactly `userSpaceOnUse`;
`objectBoundingBox` and unknown values reject `unsupportedClipPathUnits`.
Allowed clip children are closed safe shapes (`path`, `rect`, `circle`,
`ellipse`, `polygon`, `polyline`, `line`), `g` groups, ignored `title`/`desc`/
`metadata` and scanned editor metadata; `<text>`, `<use>`, gradients, filters,
`<mask>`, `<style>`, `<script>`, external references, unknown elements and any
child markup under a shape reject with the existing specific codes or
`unsupportedElement`. A clipPath may contain at most one geometry shape
(including through nested groups); multiple shapes reject `multipleClipShapes`. Clip shapes parse geometry and transforms with the same
strict rules and shared element, depth and path-point budgets as artwork.
`clip-rule` is inherited from the root, `clipPath`, clip group and clip shape
(attribute or `style`) and retained on the normalized clip definition. A
`clipPath` may resolve to at most one geometry shape (nested groups around that
single shape are allowed); a definition with more than one shape rejects
`multipleClipShapes` rather than silently approximating SVG union semantics for
overlapping `evenodd` or opposite-winding `nonzero` children. `clip-path`
references inside a clipPath subtree are rejected as nested references
(`clipPathReferenceForbidden`) or cycles (`cyclicClipPath`), never traversed.
The single clip shape and its group transforms are baked into the flattened
clip commands, and the clip definition itself counts as an emitted element in
the shared budget. Clip collection is bounded by the shared element budget
before any cycle traversal, and cycle detection is iterative so an untrusted
file with thousands of chained definitions returns a structured limit error
rather than overflowing the call stack.

No other element is emitted. Forbidden constructs are rejected with their own
specific codes rather than a generic one:

- `script` — scripts;
- `foreignObject` — foreign/HTML content;
- `image` — raster/remote images;
- `text`, `tspan`, `textPath`, `tref` — text (unsupported in v1);
- `linearGradient`, `radialGradient`, `meshGradient`, `pattern` — gradients and
  paint servers;
- `filter` and every `fe*` primitive — filters;
- `mask` — masks (deferred to backlog [#602](https://github.com/MajorJohnDoe/gridscalr/issues/602)); `clipPath` is accepted only as a local definition inside `defs` and rejects outside `defs`;
- `animate`, `animateTransform`, `animateMotion`, `animateColor`, `set`,
  `discard`, `mpath` — animation/SMIL;
- `style` — embedded CSS (use presets or a safe `style` attribute);
- `font`, `font-face`, `font-face-src`, `font-face-uri`, `glyph`,
  `missing-glyph`, `hkern`, `vkern` — fonts;
- non-empty `use`, `a`, `symbol`, `defs` with non-clip/editor content, `switch`,
  `view`, `marker`, `solidColor`, `hatch` and every other safe-but-unsupported
  or unknown element — rejected by name. Nothing is silently dropped,
  rasterized or guessed; empty `defs` and editor-only `defs` (scanned
  `<inkscape:perspective>`) are the only compatibility exceptions above.

Presentation attributes and safe `style` declarations are limited to:
`fill`, `stroke`, `stroke-width`, `opacity`, `fill-opacity`, `stroke-opacity`,
`fill-rule`, `stroke-linecap`, `stroke-linejoin`, `stroke-dasharray`, `color`,
`enable-background`, `display`, `clip-path`, `overflow`, `visibility`,
`shape-rendering`, `text-rendering`, `image-rendering`, `marker`,
`marker-start`, `marker-mid`, `marker-end`, `vector-effect`,
`stroke-miterlimit`, `stroke-dashoffset`, the inert font/text properties
(`font-style`, `font-variant`, `font-weight`, `font-stretch`, `font-size`,
`font-family`, `letter-spacing`, `word-spacing`, `text-anchor`, `text-align`,
`line-height`, `writing-mode`, `baseline-shift`, `font-variant-ligatures`,
`font-variant-caps`, `font-variant-numeric`, `font-variant-east-asian`,
`font-variant-position`, `font-variant-alternates`, `font-variant-emoji`), the
Inkscape editor properties `-inkscape-stroke` and
`-inkscape-font-specification` (style declarations only in practice because an
XML attribute name cannot start with `-`), and the `transform` attribute (not
CSS `transform`).
`style` is split on `;` into `property: value` after rejecting CSS comments,
backslash escapes, `@`, `!important`, control characters and `expression(`,
`javascript:`, `vbscript:` or `data:`. Every raw declaration is validated
before cascade overwrite, so a later declaration cannot hide a `url()`,
expression, escape or malformed value; any `url(` (with optional whitespace)
rejects `cssUrlForbidden` except an exact validated local
`clip-path: url(#id)` in a rendered allowed context, and ignored metadata/editor
style attributes reject every `url()` including local clip-path URLs. Only the
listed properties are accepted; unknown properties are rejected with
the property name. `fill` and `stroke` accept `none`, `currentColor`, the 16
basic CSS colour names, `transparent`, `#rgb`, `#rrggbb` (optionally
`#rgba`/`#rrggbbaa`, folded into the corresponding opacity) and
`rgb()`/`rgba()`. `rgb()`/`rgba()` accept either three integer channels 0–255
or three CSS Color 3 percentage channels 0–100 % (fractional, converted to
8-bit by deterministic rounding and clamped to 0–255), keeping the comma/space
channel separators and comma/slash alpha forms (alpha numeric 0–1 or
percentage 0–100 %). Mixed integer/percentage channels, out-of-range values and
other/mixed syntax are rejected, as are `hsl()`, references and external fonts.
Colours are canonicalized to `none`, `currentColor` or lowercase `#rrggbb`;
alpha is folded into `fill-opacity`/`stroke-opacity`. `stroke-width` accepts
finite non-negative unitless, `px` (user units) and absolute CSS lengths (`mm`,
`cm`, `pt`, `pc`, `in`) converted at 96 DPI to user units by the shared
`svgUnits.ts` helper and bounded by `SVG_COORDINATE_LIMIT`; percentages,
relative units (`em`/`ex`), negative, non-finite, malformed and over-limit
values reject with `invalidAttribute`. The opacity values stay finite unitless
0–1 values. Percentages and physical units remain rejected for every other
numeric style value except root viewport `width`/`height` as below.

`display` is validated in both the presentation attribute and `style`
declaration: `inline` is a harmless default no-op; `none` skips that element
and its subtree after the global forbidden-content scan, so hidden content is
still scanned and can never smuggle forbidden content; any other value rejects
with `invalidAttribute` and unsafe CSS keeps its specific CSS code. `display`
is never persisted in `SvgStyle`. `clip-path` accepts `none` as a validated
no-op or one exact local fragment reference `url(#id)` (no inner whitespace,
quotes, escapes or control characters) in the presentation attribute or `style`
declaration; external or non-local URLs reject `externalReferenceForbidden`,
malformed URLs/values reject `invalidClipPath` or `invalidAttribute`, and an id
with no matching `clipPath` definition in `defs` rejects `unknownClipPath`. The
URL check for an exact local `clip-path: url(#id)` is the sole `url()` exception
in rendered style scanning; every other property, every malformed/non-local URL
and every ignored metadata/editor style keeps `cssUrlForbidden`. References
resolve to a normalized clip id stored on the root or primitive schema 32 clip
fields; no `clip-path` string is ever stored in `SvgStyle`.

`enable-background` is a validated no-op: only `accumulate`, `new`, or `new`
followed by exactly four bounded finite numbers is accepted (case-insensitive
keyword). It is never stored or rendered; malformed values reject with
`invalidAttribute` and unsafe values keep their specific CSS rejection code.
`color` accepts only a concrete colour from the same closed safe grammar
(basic CSS colour names, `#rgb`/`#rrggbb` with optional alpha, or `rgb()`/`rgba()`);
`none`, `transparent`, `currentColor` and malformed values reject with
`invalidPaint`, while unsafe values keep their specific CSS code. `color` is not
persisted in `SvgStyle`: the sanitizer walk carries the effective inherited
`color` from root to group to shape and resolves an explicit
`fill`/`stroke: currentColor` declaration to that concrete colour (folding any
colour alpha into `fill-opacity`/`stroke-opacity`). When no `color` is
specified, `currentColor` keeps the renderer's existing item-colour fallback;
an omitted fill is never rewritten to `color` and resolves to black at render
time (its SVG-spec default). `enable-background` never renders, and `color`
only affects `currentColor`.

The closed inert default/hint properties in `src/model/svgInertStyle.ts` are
validated in both the presentation attribute and `style` form and then ignored
without ever persisting into `SvgStyle`: `overflow` accepts only `visible`;
`visibility` only `visible`; `shape-rendering` accepts the closed SVG keyword
set `auto`, `optimizeSpeed`, `crispEdges` and `geometricPrecision`;
`text-rendering` accepts `auto`, `optimizeSpeed`, `optimizeLegibility` and
`geometricPrecision`; `image-rendering` accepts `auto`, `optimizeSpeed` and
`optimizeQuality`; `-inkscape-stroke` accepts only `none`; `marker`,
`marker-start`, `marker-mid`, `marker-end` and `vector-effect` accept only
`none` (a `url(...)` marker keeps its `cssUrlForbidden` rejection);
`stroke-miterlimit` accepts a finite positive bounded unitless number
(`0 < value <= SVG_COORDINATE_LIMIT`, default `4`, including observed
`1`/`2.613`/`3.4`/`4`/`7.6`/`10`/`10.43299961`/`22.926`), while zero, negative,
unit-suffixed, non-finite, over-limit and malformed values reject with
`invalidAttribute`; `stroke-dashoffset` accepts a finite unitless bounded number
(`|value| <= SVG_COORDINATE_LIMIT`, including `0`, nonzero and negative, for
example observed `7`/`20`/`72`/`22.272`), while units, percentages, non-finite,
out-of-range and malformed values reject with `invalidAttribute`;
`paint-order` accepts `normal` or one to three unique case-insensitive keywords
from `fill`, `stroke` and `markers` in any whitespace-separated order, bounded
to 64 characters, while duplicate, unknown, over-long and malformed values
reject with `invalidAttribute`; and `clip-rule` accepts only `nonzero` or
`evenodd` (case-insensitive). These hints are never persisted except that
`clip-rule` is retained on shapes inside a `clipPath`: the exact defaults
(`stroke-miterlimit:4`, `stroke-dashoffset:0`, `paint-order:normal`,
`clip-rule:nonzero`) are exact no-ops, non-default
`stroke-miterlimit`/`stroke-dashoffset` and `paint-order` values are validated
and ignored rather than rendered differently, and `clip-rule` on ordinary
shapes is an inert hint. The shared renderer keeps its existing deterministic
miter join, dash offset and fill-then-stroke paint order, and applies retained
clip rules as vector `nonzero`/`evenodd` clipping. The observed font/text declarations `font-style`,
`font-variant`, `font-weight`, `font-stretch`, `font-size`, `font-family`,
`letter-spacing`, `word-spacing`, `text-anchor`, `text-align`, `line-height`,
`writing-mode`, `baseline-shift`, the closed `font-variant-*` longhands
(`font-variant-ligatures`, `font-variant-caps`, `font-variant-numeric`,
`font-variant-east-asian`, `font-variant-position`,
`font-variant-alternates`, `font-variant-emoji`) and
`-inkscape-font-specification` are validated against bounded closed
keyword/number/length/font-family grammars and ignored because no `<text>`
primitive is emitted and `<text>` remains rejected with `textForbidden`.
Unknown properties still reject with `unsupportedStyleProperty`; malformed or
non-allowed values reject with `invalidAttribute`; and the existing unsafe-CSS
scan (comments, backslash escapes, control characters, `@`, `!`, `url(`,
`expression(`, `javascript:`, `vbscript:`, `data:`) keeps its specific codes.

`viewBox` (or root `width`/`height`) establishes the positive finite viewBox
within the schema bounds (`SVG_VIEWBOX_LIMIT`, coordinate limit). Root `x`/`y`
are validated finite lengths and ignored (standalone outer SVG; viewBox maps
to the item rectangle). Root `version` accepts `1.0`, `1.1`, `1.2` and `1` as
metadata and ignores it; malformed or unknown values reject. `zoomAndPan`
accepts `magnify` and `disable` as a validated no-op; other values reject.
`preserveAspectRatio` accepts only `none` and the default `xMidYMid meet`
(whitespace-normalized, equivalent to omitted) because GridScalr maps the
viewBox to the item rectangle; other values reject. When root `viewBox` exists,
optional `width`/`height` accept unitless, `px`, percentage and absolute CSS
units (`mm`, `cm`, `pt`, `pc`, `in`) as inert dimensions after
finite/positive/bound validation. Without `viewBox`, unitless/`px`/absolute
width and height convert to px at 96 DPI for the derived viewBox (via the
shared pure `svgUnits.ts`: 1 in = 96 px, 1 cm = 96/2.54 px, 1 mm = 96/25.4 px,
1 pt = 96/72 px, 1 pc = 96/6 px), while percentages and relative units reject
with `invalidViewBox`.

`transform` supports the SVG transform list grammar with `matrix`, `translate`,
`scale`, `rotate` (about a point too), `skewX` and `skewY`, composed in list
order into one affine `[a, b, c, d, e, f]`. Any other function or non-finite
value is rejected.

Path data supports absolute and relative `M/m`, `L/l`, `H/h`, `V/v`, `Q/q`, `T/t`,
`C/c`, `S/s`, `A/a` and `Z/z`, normalized to the schema's absolute `M`, `L`, `Q`,
`C`, `Z` commands (smooth curves expand to their reflected control point,
`H`/`V` to `L`, implicit `L` after `M`). Elliptical arcs (`A`/`a`) use the
standard SVG endpoint-to-center parameterization and are converted to absolute
cubic Bézier `C` segments of at most 90 degrees (at most four segments per arc;
each emitted cubic contributes three path points). Negative radii take their
absolute value, radii too small for the endpoints are scaled up per the SVG
specification, a zero `rx` or `ry` becomes a line `L` segment, coincident
endpoints omit the arc, and the flags tolerate optional separators and packed
flag sequences while still requiring a single `0` or `1`. Malformed flags or
arguments reject with `invalidPath`, derived geometry outside the schema
coordinate bound with `invalidPath`/`range`, and `SVG_MAX_PATH_POINTS` applies to
the emitted cubic points. The conversion is a bounded standard approximation,
not a new schema command. Polygon/polyline points use the same finite number
lexer.

### 3. Normalization, IDs, canonical output and content hash

Sanitizer output is deterministic:

- elements are emitted in document order with fixed key order;
- colours and keywords are canonicalized (including percentage `rgb()`/`rgba()`
  channels to 8-bit lowercase hex); numbers are normalized (`-0` to `0`) and
  unit-suffixed `stroke-width` lengths are stored as converted user units;
  optional empty styles and trailing optional fields are omitted;
- `title`, `desc`, `metadata`, `sodipodi:namedview`, `<inkscape:perspective>`,
  editor-only `defs`, `display:none` subtrees, ignored editor attributes,
  `xml:space`, `display` and `clip-path="none"` no-ops, every inert
  default/hint style property (including bounded `stroke-miterlimit`/
  `stroke-dashoffset`, `paint-order`, ordinary-shape `clip-rule`, the
  font/text declarations and `-inkscape-*` style extensions), comments, the XML
  prolog, the standard DOCTYPE and namespace declarations are removed;
  `enable-background` is dropped and `color` is resolved into explicit
  `currentColor` paints before storage rather than persisted. `clip-path`
  local references are resolved and emitted as optional `clipPath` ids on the
  root/primitive plus a `clips` array in definition document order; the single
  clip shape is flattened to one command path with baked internal/group
  transforms and retained `clipRule`.
- root presentation attributes are merged as inherited defaults onto top-level
  primitives and a root `transform` is composed onto each top-level primitive's
  transform, so no synthetic wrapper changes the element count;
- IDs are normalized to the schema pattern `[A-Za-z][A-Za-z0-9_-]{0,63}`: valid
  unique IDs are kept, otherwise invalid characters are replaced with `_`,
  a leading non-letter gets an `id` prefix, length is bounded to 64 and a
  deterministic `-2`, `-3`, … suffix resolves collisions in document order.
  Local clip references are resolved against raw IDs before ID normalization,
  and duplicate `clipPath` ids are rejected rather than suffixed, so rewriting
  an ID cannot break clip geometry or paint; no other internal reference
  (`href`, `use`, gradients) is accepted;
- element count counts every emitted primitive (`g` and shapes/path), every
  normalized clip definition and excludes the root and ignored elements; depth
  starts at 1 for top-level primitives and increments for group children, with
  clip shape/group depth checked against the same limit before flattening; path
  points count every command point (M/L 1, Q 2, C 3, Z 0), every
  polyline/polygon point and every normalized clip command point, matching
  `measureSvgElements` in `src/model/svgArtwork.ts`;
- the canonical JSON is `canonicalJson(artwork)` from `src/model/assets.ts`;
  its lowercase SHA-256 is the content hash and its UTF-8 byte length is the
  resource `byteSize`. `SvgArtwork` from the sanitizer must pass
  `validateSvgArtwork()`; the sanitizer checks this before returning.

### 4. Limits and rejection model

Limits are the schema 31 limits in `src/model/svgArtwork.ts` (applied across primitives and clip definitions):

| Limit | Value |
| --- | --- |
| Raw `.svg` bytes | 2 MiB (`SVG_MAX_BYTES`), checked before parsing |
| Canonical `SvgArtwork` JSON | 2 MiB, checked before returning |
| Emitted elements | 4,000 |
| Nesting depth | 32 (top-level primitive = 1) |
| Path points (paths, polylines, polygons) | 100,000 total |

The sanitizer returns a discriminated result: `{ ok: true, artwork }` or
`{ ok: false, code, detail? }`. `code` is a stable lowercase technical code
(`tooLarge`, `invalidEncoding`, `malformedXml`, `doctypeForbidden`,
`entityForbidden`, `processingInstructionForbidden`, `cdataForbidden`,
`scriptForbidden`, `eventAttributeForbidden`, `foreignObjectForbidden`,
`externalReferenceForbidden`, `imageForbidden`, `cssUrlForbidden`,
`cssImportForbidden`, `cssForbidden`, `styleElementForbidden`, `fontForbidden`,
`animationForbidden`, `textForbidden`, `gradientForbidden`, `filterForbidden`,
`maskForbidden`, `unsupportedElement`, `unsupportedAttribute`,
`unsupportedStyleProperty`, `unsupportedPathCommand`, `unsupportedTransform`,
`invalidAttribute`, `invalidPaint`, `invalidPath`, `invalidPoints`,
`invalidViewBox`, `elementLimit`, `depthLimit`, `pathPointLimit`,
`canonicalTooLarge`, `emptyArtwork`, `noRootSvg`, `namespaceForbidden`,
`clipPathOutsideDefs`, `duplicateClipPathId`, `unsupportedClipPathUnits`,
`invalidClipPath`, `unknownClipPath`, `cyclicClipPath`,
`clipPathReferenceForbidden`, `multipleClipShapes`).
`detail` carries only a technical element/attribute/property name or path
command, never markup or a file path. The feature layer maps codes to localized
English/Swedish messages through `t()`, so rejection copy is always specific and
translated. A rejected file produces no resource, tool or asset.

### 5. Shared vector scene and rendering

`src/model/svgScene.ts` is the single rendering vocabulary for canvas and PDF.
`buildSvgScene(artwork, { defaultColor, opacity })` validates the artwork and
walks it once, producing ordered **leaves** in document/layer order. Each leaf
contains:

- the local viewBox-space path commands (shapes are converted in the shared
  model: rect/polygon/polyline to lines, circles/ellipses and rounded rect
  corners to four cubic Béziers per curve using the standard
  `0.5522847498` constant);
- an affine matrix mapping viewBox coordinates to the destination (the
  viewBox-to-item-rectangle map composed with inherited element transforms);
- the effective fill and stroke paints, fill rule, stroke width, caps, joins,
  dash array and cumulative opacity/fill/stroke alpha;
- `clips`: destination-space clip path command lists and fill rules resolved
  from the root and every ancestor/own `clipPath` reference. A clip reference
  at an element is transformed by that element's accumulated user-space matrix
  (including its own transform), so nested clips intersect in destination
  space; empty, missing or non-finite clip data skips the subtree/leaf and
  draws nothing rather than unclipped or black content.

Style rules are identical in both renderers:

- `fill`, `stroke`, `stroke-width`, `fill-opacity`, `stroke-opacity`,
  `fill-rule`, `stroke-linecap`, `stroke-linejoin`, `stroke-dasharray` inherit
  from ancestor groups and are overridden by a child; defaults are
  `fill = black (#000000)` matching SVG's initial fill, `stroke = none`,
  `stroke-width = 1`, `fill-rule = nonzero`, `linecap = butt`,
  `linejoin = miter`, opacities `1`;
- `opacity` multiplies down the tree (group opacity is applied as a cumulative
  alpha rather than isolated group compositing; deterministic and identical on
  canvas and PDF);
- `currentColor` resolves to the item's resolved layer/item colour; an omitted
  fill resolves to black (`#000000`) and never inherits `currentColor`; an
  explicit authored fill, including black, is honored as written; an omitted
  stroke draws nothing; invalid/missing artwork resolves to no scene and draws
  nothing. The safe SVG-text/data-URL fallback serializer writes the root
  `fill="#000000"` and `color="<item colour>"` so omitted fills and explicit
  `currentColor` match the shared scene;
- `viewBox` is scaled to the item rectangle defined by the image item's two
  points (matching image placement/resize); item rotation, item opacity, layer
  opacity, layer order, hidden/locked layer rules and background/annotation
  passes follow the existing image-item rules. SVG items are placed only in
  `image.mode = "annotation"` on draw layers.

`src/canvas/items/svgArtwork.ts` draws the leaves with `ctx.transform(matrix)`,
path commands, `fill`/`stroke`, dash and per-leaf alpha. When a leaf has clips it
wraps the leaf in a balanced `ctx.save()`/`ctx.restore()`, traces every
destination-space clip path, calls `ctx.clip()` with `nonzero` or `evenodd`
before applying the leaf matrix, then fills/strokes; clipping therefore matches
the true vector clip in PDF and PNG composition. It branches from the existing
image item renderer (`src/canvas/items/images.ts`), so canvas, selection,
hit-testing and PNG composition reuse the same path.

`src/pdf/export/items/svgArtwork.ts` draws the same leaves as true PDF vector
geometry with raw pdf-lib page operators: `q`/`Q`, clip path path operators
followed by `W` (nonzero) or `W*` (evenodd) and `n`, the leaf `cm` matrix,
`rg`/`RG`, `w`, `J`, `j`, `d`, `m`/`l`/`c`/`h`, `f`/`f*`/`S`/`B`/`B*`, and a
page `ExtGState` carrying `ca`/`CA` for fill and stroke opacity. Clipping is
true vector geometry intersected with nested q/Q balance; it never embeds an
image, rasterizes a supported element or turns an invalid clip into unclipped
or black content. The existing `embedImages` step continues to skip SVG assets,
and an invalid/missing SVG asset produces no PDF drawing rather than a
placeholder image or black fill. Canvas PNG composition uses the same canvas
renderer.

The ghost preview for an armed SVG tool is a `toolChestSvg` draft rendered by
`src/canvas/draftRenderer.ts` from the same shared scene (including clips;
neutral dashed outline when the artwork is unavailable), with the same
rotation and opacity as the placed item.

### 6. Thumbnails

`src/features/toolChest/io/svgThumbnails.ts` generates a thumbnail **from the
sanitized `SvgArtwork`**, using the shared scene on a 96 px canvas and storing
the resulting PNG data URL in the existing evictable 32 MiB thumbnail cache,
keyed by content hash, with a small in-memory session cache. Generation is lazy
(`void` promise after the tile renders its placeholder) and never blocks panel
opening. If a 2D canvas is unavailable, the fallback is an SVG data URL emitted
by `src/model/svgMarkup.ts` solely from the normalized primitives and clip
definitions (escaped, allowlisted serialization with `<defs><clipPath>` plus
`clip-path="url(#id)"` — never the source markup and never an `<img src>` of
the source file). Resource lookup keeps the Phase 2B
split: project tiles read `project.assets` only and never read or clone the
local resource layer; local tiles use the read-only local snapshot index and
clone only the matched record.

### 7. Placed-item and tool representation (schema 32 clip extension)

An SVG tool is `type: "svg"`, `mode: "copy"`, with payload
`{ assetHash, assetKind: "svg", widthPt, heightPt, opacity?, rotation? }`.
There is no `imageMode` and no background SVG mode in this phase. Default size
is the viewBox size at the existing 96 DPI convention (`0.75 pt` per viewBox
unit), clamped to `0.5 … 1,000,000 pt`; rotation/opacity use the existing
image-tool clamping.

Placing an SVG tool creates an ordinary image item
(`kind: "image"`, `image.mode: "annotation"`) whose `image.assetId` references a
project asset with `kind: "svg"`, `mime: "image/svg+xml"`, `sha256` = canonical
hash, `data: ""` and `svg: SvgArtwork`. The item and a newly needed project asset
are written in the same store mutation (one undo step); an existing project asset
with the same hash is reused. A local tool's placement copies the normalized
artwork into the project asset in that same mutation. No new `ItemKind` and no
schema bump are needed.

Entry paths are “Add SVG tool…” in the set menu/header picker, dropping `.svg`
files on a set (batch results with per-file reasons and sanitized previews; one
project undo step or one local write; source files are read once and never
modified or referenced), and saving a placed SVG item as a tool through the
existing selection save dialog. Intake dedups by content hash against project
assets or local resources and uses the existing exchange v2 and package flows
(no raw markup is written; only normalized artwork and tool references persist).
Editing a placed SVG never mutates the tool, updating a tool never changes
placed items, and there are no live links or automatic updates. View-only
sessions refuse arming/placement and project writes; hidden or locked target
layers refuse placement as for any image item. Schema 32 adds optional
`clips`, root/primitive `clipPath` ids and `clipRule` to persisted `SvgArtwork`;
the canonical content hash and resource byte size cover clip data, and the
deterministic 31 → 32 migration adds nothing while counting and removing clip
fields from pre-32 files. Local/exchange/package resources carry the same
validated artwork, and the project doctor reports invalid, duplicate or
dangling clip data rather than dropping or remapping it.

Undo snapshots omit both raster `data` payloads and SVG `svg` artwork, and the
history runtime map restores them on undo/redo. Schema 33 `rawSvg` data URLs
are omitted from history snapshots the same way and restored from the runtime
payload map; rawSvg assets never restore or read normalized artwork. Large SVG
sets therefore keep a small history snapshot and resource payloads are measured
separately in the performance test.

### 8. Security and CSP invariant

Raw SVG markup is never stored as normalized artwork in the project, local
library, exchange file, package, undo snapshot or DOM; it is never passed to
`innerHTML`, `DOMParser`, `<img src>` of a source file, `eval` or a URL loader.
Schema 33 adds the explicit exception from ADR
[0021](0021-raw-svg-fallback-renderer.md): a content-addressed `kind: "rawSvg"`
asset/resource may store bounded opaque raw SVG bytes in the existing base64
data channel for the native Rust renderer. The frontend keeps those bytes
opaque, never parses, renders or inserts them into DOM/WebView, and never mixes
them with normalized `svg` artwork; the strict sanitizer remains the first step
for every picked or dropped `.svg`, and only a sanitizer-rejected file exposes
the explicit per-file confirmation before raw source bytes are stored for the
native renderer and raster pipeline (ADR 0021 Phase 4). Accepted SVG files keep
the normalized vector path unchanged, and the browser fallback disables the raw
action with a visible desktop-only explanation. Only the closed harmless
Inkscape/Sodipodi metadata attributes/elements, `sodipodi:namedview`,
`<inkscape:perspective>`, empty or editor-only `defs`, local `<defs><clipPath>`
definitions and local `clip-path="url(#id)"`/`none` references, `xml:space`,
`display:inline`/`none` and the closed validated inert default/hint style
properties (`overflow:visible`, `visibility:visible`, safe rendering hints,
`none` markers/effects/stroke extension, bounded inert
`stroke-miterlimit`/`stroke-dashoffset`, `paint-order` keyword permutations,
ordinary-shape `clip-rule` keywords, and inert font/text declarations) are
tolerated, and only after the full forbidden-content scans; they never become
primitives or render unintended content (a `display:none` subtree is omitted),
no ignored property is persisted or rendered, and they provide no namespace
passthrough or general `defs` support. Local clip definitions are closed to
safe shapes/groups/transforms, never reference external resources, and are
normalized into bounded vector clip data rather than raw markup. Font elements and `<text>` stay rejected, so font/text styling
has no rendering effect. The exact standard SVG 1.1 PUBLIC DOCTYPE is matched literally as
inert metadata: its DTD is never fetched, parsed or expanded, and no other
`DOCTYPE`, internal subset or custom entity survives. No script, event
attribute, `foreignObject`, external reference, image, CSS URL/import, font,
animation or custom entity survives sanitization, and unsupported elements
fail with a specific reason. The sanitizer and renderers make no network
requests, do not add any CSP source, capability or Tauri command, and keep the
existing `security/policy.json` CSP unchanged. The rejected matrix is pinned by
unit tests with synthetic realistic SVG files (XML prolog, DOCTYPE variants,
metadata, `style`, display/clip-path, namespace/mixed-case/whitespace
obfuscation), and `check:security` and `test:csp` remain green.

### 9. Module map (recorded before code)

```text
src/model/svgXml.ts                    strict XML tokenizer/parser with bounded tree and standard SVG 1.1 DOCTYPE allowlist
src/model/svgPaint.ts                  paint parser/canonicalizer (basic/hex/rgb with integer or percentage channels) and colour-to-RGBA
src/model/svgNumbers.ts                strict finite number scanner shared by path/transform/style
src/model/svgArc.ts                    elliptical-arc parameterization and cubic Bézier conversion
src/model/svgUnits.ts                  absolute CSS length parsing/conversion at 96 DPI shared by root viewBox and stroke-width, and root viewBox parsing
src/model/svgPath.ts                   path/points grammar normalized to schema commands
src/model/svgTransform.ts              affine matrices and strict transform-list parser
src/model/svgGeometry.ts               primitive-to-path conversion shared by all renderers
src/model/svgStyle.ts                  presentation/style allowlist, stroke-width unit conversion, local clip-path/none, no-op enable-background/display, color context/currentColor resolution, unsafe CSS scan
src/model/svgInertStyle.ts             closed harmless default/hint property validators (safe keywords, bounded miter-limit/dash-offset numbers, paint-order/clip-rule keywords, bounded lengths/font families), never persisted (clip-rule retained only on clip shapes)
src/model/svgSanitizeRules.ts          forbidden elements, closed editor/metadata/defs allowlist, xml:space, IDs, ignored scans, root/attribute classification
src/model/svgSanitizeRoot.ts           root version/aspect/zoom/offset metadata validation
src/model/svgSanitizeClip.ts           defs/clipPath grammar, units/cycle/reference checks, clip child allowlist and deterministic flattening
src/model/svgSanitizeShapes.ts         geometry attribute parsing and primitive construction
src/model/svgSanitize.ts               allowlist walk with inherited color context, display:none skip, ignored editor/defs elements, root metadata/units/limits, deterministic SvgArtwork
src/model/svgClip.ts                   local clip-path parser, affine clip command transform and scene clip geometry helper
src/model/svgClipValidation.ts         schema 32 clip definition and reference validation
src/model/svgArtwork.ts                schema 32 normalized primitives/clip definitions, limits, safe paint/id and measurement
src/model/svgArtworkValidation.ts      strict schema 32 artwork and clip validation called by the doctor and parser
src/model/svgScene.ts                  shared scene: inheritance, transforms, defaults, leaves and destination-space clip paths
src/model/svgMarkup.ts                 safe serialization of normalized artwork and clipPath defs for fallback thumbnails
src/io/projectFile/schema32.ts         deterministic 31 -> 32 migration (adds nothing, strips pre-32 clip fields)
src/io/projectFile/svgArtwork.ts       bounded stored artwork/clip normalization preserving invalid references for the doctor
src/features/toolChest/
  model/svgTool.ts                     SVG tool payload/resource ref/default size/from item
  model/svgPlacement.ts                armed SVG defaults/overrides and placed item plan
  io/svgToolIntake.ts                  raw-byte guard, UTF-8 decode, sanitize, canonical resource
  io/svgThumbnails.ts                  sanitized scene thumbnail render and evictable cache
  svgResources.ts                      home-scoped SVG resource lookup and missing check
  svgTools.ts                          batch add, save/update selected SVG across homes
  svgRejection.ts                      localized specific SVG rejection reasons
  placingSvg.ts                        armed resource snapshot, placement plan, asset registration and ghost draft
  svgOverrides.ts                      session-only SVG rotation/opacity/size overrides
  ui/svgToolDialog.ts                  picker/results dialog with per-file reasons and previews
  ui/svgPreview.ts                     safe DOM preview built from normalized primitives
  ui/svgOverridesBar.ts                temporary SVG override controls
  ui/imageDrop.ts                      extended `.svg` drop routing (no new drop module)
src/canvas/items/svgArtwork.ts         canvas/PNG vector adapter over the shared scene
src/canvas/svgGhostDraft.ts            SVG tool ghost preview from the shared scene
src/pdf/export/items/svgArtwork.ts     PDF true-vector adapter over the shared scene
src/styles/toolChestSvg.css            SVG result/preview styles
src/i18n/locales/en.json, sv.json      localized labels, rejection reasons and help keys
```

The existing Phase 2A asset/validation, exchange v2, package and storage modules
are reused without schema changes; only thin wiring is added to `placing.ts`,
`overrides.ts`, `ui/saveDialog.ts`, `ui/panel.ts`, `ui/views.ts`, `ui/menus.ts`,
`ui/thumbnails.ts`, `ui/tiles.ts`, `canvas/items/images.ts`,
`canvas/draftRenderer.ts`, `pdf/export/items/dispatch.ts` and the snapshot
history. `App.ts` and `CanvasView.ts` receive no new business logic.

## Consequences

- Real-world Inkscape/Wikimedia SVGs whose only unsupported constructs are
  the standard SVG 1.1 PUBLIC DOCTYPE, harmless editor metadata (including the
  old Sodipodi URI and editor-only `<defs>` with `<inkscape:perspective>`),
  `xml:space`, root viewport metadata/units, `display:inline`/`none`, local
  `<defs><clipPath>` definitions with local `clip-path="url(#id)"`/`none`
  references, `enable-background` and safe `color`/`currentColor` values import
  without weakening the security boundary.
- Elliptical-arc path data imports as bounded cubic Bézier segments instead of
  being rejected, with no schema or renderer change.
- Harmless default and hint style properties observed in real-world editor
  exports (`overflow:visible`, `visibility:visible`, rendering hints,
  `-inkscape-stroke:none`, `marker*:none`, `vector-effect:none`, bounded
  positive `stroke-miterlimit`, bounded unitless `stroke-dashoffset`,
  `paint-order` keyword permutations, `clip-rule` keywords, and inert
  font/text declarations) validate without changing other normalized artwork;
  ordinary-shape `clip-rule` disappears, while a clip shape's retained rule is
  normalized on its clip definition. Non-default `stroke-miterlimit`/`stroke-dashoffset` values and
  `paint-order` are a documented deterministic approximation: they are
  validated and ignored, and the shared renderer keeps its existing miter
  join, dash offset and fill-then-stroke paint order; `clip-rule` is retained
  on clip shapes inside a `clipPath` and rendered as vector `nonzero`/`evenodd`
  clipping, and stays an ignored inert hint on ordinary shapes. Out-of-range,
  unit-suffixed (on these numbers), malformed, duplicate/unknown keyword,
  unknown-property and unsafe CSS values stay explicitly rejected, and
  font/text declarations never weaken the `<text>` rejection boundary.
- Physical root `width`/`height` with a `viewBox` are ignored safely, and
  without a `viewBox` they derive the viewBox deterministically at 96 DPI
  through the shared `svgUnits.ts` helper; hidden `display:none` subtrees are
  omitted only after the full forbidden-content scan.
- Unit-suffixed `stroke-width` values (`px` and absolute CSS units at 96 DPI)
  and CSS Color 3 percentage `rgb()`/`rgba()` channels normalize to the same
  canonical user-unit numbers and 8-bit lowercase hex as their unitless or
  integer equivalents; percentages/relative units on `stroke-width`, mixed or
  out-of-range channel forms and all other unknown paint syntax remain
  rejected with no renderer or schema change.
- Unsupported but safe SVG constructs are refused with a precise reason instead
  of being approximated or rasterized; users can simplify the file or use a
  supported shape/group subset.
- Local `<clipPath>` definitions and local `clip-path="url(#id)"` references
  import as deterministic schema 32 clip data, with `userSpaceOnUse`/default
  units, closed safe clip shapes/groups/transforms, inherited `clip-rule`,
  duplicate/cyclic/nested/external/unknown reference rejection and the shared
  element/depth/path-point/canonical byte limits; missing, empty or invalid
  clip data draws nothing. A clipPath resolves to at most one geometry shape
  (multiple shapes reject `multipleClipShapes`) and `<mask>` stays rejected and
  deferred to backlog [#602](https://github.com/MajorJohnDoe/gridscalr/issues/602).
- Canvas, PNG composition, thumbnails, ghost preview and PDF export share one
  leaf pipeline and clip geometry, so vector output, style inheritance, clips,
  order and opacity match and PDF stays true vector (`W`/`W* n` with `q`/`Q`).
- Schema 32 (additive on schema 31) carries normalized SVG tools with
  content-addressed dedup, no raw markup and no new CSP or Tauri surface; its
  deterministic 31 → 32 migration adds nothing and invalid/duplicate/dangling
  clip data is reported by the doctor, never silently dropped or remapped.
- Schema 33 (additive on schema 32, ADR 0021) adds only the explicit opaque
  `rawSvg` content-addressed asset/resource kind for the explicit native
  renderer fallback, created only per file after sanitizer rejection and
  confirmation; normalized SVG tools, sanitizer output and vector rendering are
  unchanged, its deterministic 32 → 33 migration adds nothing, and raw SVG
  markup never reaches the WebView, DOM or a browser SVG engine.
- Large SVG sets keep resource artwork out of undo snapshots; thumbnails are
  regenerated lazily from sanitized data.

## Alternatives rejected

- **Using `DOMParser` or an `<img>`/`<iframe>` sandbox to sanitize**: rejected;
  performance, entity and mutation-XSS differences across WebView/browser
  engines, and raw markup would still reach a parser we do not own.
- **Rasterizing unsupported SVG elements**: rejected; silently changing vector
  artwork to a bitmap or guessing a gradient/filter loses fidelity and hides
  what was rejected.
- **Adding a new `ItemKind` or schema field for SVG items**: rejected; the
  schema 31/32 image asset + annotation image item already represent it safely.
- **Embedding PDF images or form XObjects from raw SVG**: rejected; PDF must
  emit true vector operators from the normalized scene.
- **Allowing general `url()`, local `use`, gradients or `<mask>` in the clip
  phase**: rejected; only closed local `<defs><clipPath>` definitions and exact
  local `url(#id)` references are accepted, while other `url()`, `use`,
  gradients and masks stay explicitly rejected.
- **Allowing arbitrary editor namespaces, rendering metadata or general
  non-empty `defs`**: rejected; only the closed Inkscape/Sodipodi metadata
  allowlist (including editor-only `defs` whose only element children are
  `<inkscape:perspective>`) is ignored after scanning and it is never rendered
  or stored.
- **Persisting inert stroke/font hints or leaving `clipPath` support outside
  the schema**: rejected for clipPath. Schema 32 persists only resolved local
  clip ids, normalized clip commands and clip rules; `stroke-miterlimit`,
  `stroke-dashoffset`, `paint-order` and ordinary-shape `clip-rule` stay
  validated inert hints with the deterministic approximation above. Mask,
  `objectBoundingBox` units and multiple geometry shapes inside one clipPath
  remain explicit rejections rather than guessed approximations.
