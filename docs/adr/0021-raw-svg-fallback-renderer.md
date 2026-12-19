# ADR 0021: Raw SVG fallback via a trusted native renderer

- Status: Accepted; Phase 0 spike and decision for [#611](https://github.com/MajorJohnDoe/gridscalr/issues/611) on epic [#610](https://github.com/MajorJohnDoe/gridscalr/issues/610); schema 33 storage Phase 1 implemented for [#612](https://github.com/MajorJohnDoe/gridscalr/issues/612); the native command, guards and release build Phase 2 implemented for [#613](https://github.com/MajorJohnDoe/gridscalr/issues/613); the raster cache/canvas/PDF pipeline Phase 3 implemented for [#614](https://github.com/MajorJohnDoe/gridscalr/issues/614); the explicit fallback UX Phase 4 implemented for [#615](https://github.com/MajorJohnDoe/gridscalr/issues/615)
- Date: 2026-12-18
- Deciders: GridScalr maintainer
- Supersedes: none
- Related: [0001](0001-feature-modules.md), [0010](0010-project-file-integrity.md), [0013](0013-module-first-foundation.md), [0018](0018-tool-chest-schema-30.md), [0019](0019-tool-chest-resources-schema-31.md), [0020](0020-svg-sanitizer-and-rendering.md), backlog [#602](https://github.com/MajorJohnDoe/gridscalr/issues/602) and [#604](https://github.com/MajorJohnDoe/gridscalr/issues/604) (unchanged, separate scope)

## Context

The strict sanitizer and shared vector renderer of
[ADR 0020](0020-svg-sanitizer-and-rendering.md) are deliberately closed. On
`main` (`d57a9b3549cd0e6c826649175847c78e8da38be4`) the 501-file Wikimedia
compatibility corpus shows **482 accepted (96.2 %), 19 rejected**, and all 482
accepted files build a finite, non-empty vector scene. The 19 rejected files
need constructs outside the vector model: `<use>` (6), `<text>` (5), gradients
(2), `<mask>` (2), a non-empty `<defs>` with an unused path (2), `<style>` with
CDATA (1) and `stop-color` (1).

The maintainer approved an explicit, per-file raw fallback on 2026-12-18. A
supported SVG keeps the existing normalized vector path unchanged. A rejected
SVG may be stored as its **raw source** only after explicit user confirmation and
must be rendered only by a bounded, trusted **native Rust rasterizer** at the
requested quantized pixel size for preview, display, zoom and export. Raw markup
is never handed to the WebView, a DOM API, an `<img>`/`<object>`/`<iframe>`, CSS,
`DOMParser`, `innerHTML` or any browser SVG engine. The fallback result is
always raster, including in PDF, and is documented as such.

This ADR records the renderer choice, license and build evidence, security
gate, limits, font and embedded-image policy, concrete schema 33 naming/fields,
cache/zoom/PDF strategy, error and browser-fallback behavior, and the API and
module map for Phases 1–4. No production code, schema, dependency, command or
UI is changed by Phase 0.

## Decision

### 1. Renderer, crate graph, license, size and toolchain

#### Chosen crate and features

GridScalr uses **`resvg` 0.51.0** with `default-features = false` and exactly:

```toml
resvg = { version = "0.51.0", default-features = false, features = ["fontdb", "raster-images"] }
```

`resvg` re-exports the matching `usvg` 0.51.0 parser and `tiny-skia` 0.12.0
rasterizer, so the application adds one direct rendering dependency. The
Phase 2 guards and paint pre-pass also declare `svgtypes = "0.16.2"`,
`simplecss = "0.2.2"` and `imagesize = "0.15.0"` directly because
resvg/usvg do not re-export them; all three arrive with the renderer graph.
`fontdb` enables `text` and `usvg/fontdb`; `raster-images` enables
PNG/JPEG/GIF/WebP decoding in `resvg`. GridScalr's own image resolver admits
only PNG and JPEG data URLs, so GIF/WebP are compiled but never reached.
Explicitly **not** enabled:

- `svgz` — `.svgz` gzip input is rejected instead of decompressed;
- `system-fonts` and `memmap-fonts` — no system font scan, no fontconfig, no
  memory-mapped files.

`usvg`'s `text` feature transitively enables `usvg/writer` (so `xmlwriter` and
`base64` are in the lock graph); GridScalr never calls the writer or
re-serializes SVG, so those crates are compiled but unreachable.

The deterministic render path is:

1. `usvg::roxmltree::Document::parse_with_options(text, { allow_dtd: true,
   nodes_limit: 50_000, entity_resolver: None })` after GridScalr's own
   byte/prolog gate (§2);
2. `usvg::Tree::from_xmltree(&document, &options, &resolvers)` with
   `resources_dir: None`, `dpi: 96.0`, `font_family: "Liberation Sans"`,
   `max_depth: 64`, `style_sheet: None` and custom image/font resolvers;
3. GridScalr resolved-tree guard (§2), then `tiny_skia::Pixmap::new(out_w,
   out_h)`, `resvg::render(&tree, Transform::from_scale(w/iw, h/ih),
   &mut pixmap.as_mut())` and `pixmap.encode_png()`. Output is sRGB RGBA8 PNG
   with transparency preserved (no white background); there is no opaque
   output format.

The renderer is pure Rust, has no C library, build script or `-sys`/links crate,
never opens a filesystem path during parse/render, and has no network client in
the graph. `resvg` and `usvg` declare `#![forbid(unsafe_code)]`. `tiny-skia`
contains audited SIMD `unsafe`; it is pinned and covered by the dependency gate.

#### Alternatives considered

| Candidate | Evidence (crates.io, 2026-12-18) | Decision |
| --- | --- | --- |
| `resvg` + `usvg` + `tiny-skia` | resvg 0.51.0, 52.5M downloads, Apache-2.0 OR MIT, MSRV 1.89.0, pure Rust; usvg 0.51.0, 56.3M downloads, same license/MSRV; tiny-skia 0.12.0, 94.2M downloads, BSD-3-Clause | **Chosen**: maintained static SVG parser/renderer, explicit resolver API, pure Rust, permissive licenses |
| `librsvg` crate / `rsvg-convert` | 2.63.5, 211k downloads, LGPL-2.1-or-later, MSRV 1.92.0; links Cairo/Pango and uses system/fontconfig fonts; C dependency per platform | Rejected: copyleft shared library, C build/runtime dependency, system-font variability, MSRV 1.92 |
| Browser/WebView SVG engine (`DOMParser`, `<img>`, `<iframe>`, Canvas SVG image) | No native crate; engine and CSP differ across WebView2/WebKitGTK/WKWebView, scripts/entities/external loads are engine-defined | Rejected: violates the epic invariant and violates the strict boundary; never used even as a fallback |
| `usvg` + a hand-written rasterizer or `tiny-skia` alone | `usvg` produces only a tree; `tiny-skia` has no SVG parser | Rejected: no benefit over using `resvg`, which is the maintained renderer over the same crates |
| Older `resvg` 0.46/0.47 | 0.47.0 is from 2026-02-09, MSRV 1.87.0 | Rejected: ten months older than 0.51.0; accepting Rust 1.89.0 is a minor, corrected prerequisite (CI already uses `stable`) |
| `resvg` with default features | Default enables `svgz`, `text`, `system-fonts`, `memmap-fonts` and `raster-images` | Rejected: gzip bombs, system font scanning and memmap are outside the boundary |

#### Measured crate graph, build impact, audit and size

Measured on the development Linux container (rustc 1.99.1, cargo 1.99.1,
`cargo-audit` 0.23.0, 2026-12-18) with an isolated probe crate using the exact
feature set above:

- **Lock graph:** the isolated probe has 75 crates.io packages (76 including
  the probe). Of those, 33 crate names already exist in the app's
  455-package `src-tauri/Cargo.lock` (23 exact versions plus 10 resolved to
  newer versions in the fresh probe lock), so adding `resvg` to the current
  manifest resolves **497** lock entries versus 455 (**+42**, not +52; only
  `smallvec` changed version 1.16.3 → 1.16.6). `svgtypes`, `simplecss` and
  `imagesize` arrive with the renderer graph rather than being promoted from
  the pre-existing app lock. No crate has a `links` key, `-sys` suffix or C
  build dependency; Windows, macOS and Linux build from the same pure-Rust
  code, and fontconfig is not linked.
- **Audit:** `cargo audit` scanned the 76-package lock against the RustSec
  database (1,662 advisories) and exited 0 with **0 vulnerabilities and 0
  warnings**. No allowlist entry is needed. The advisory gate remains the
  source of truth on every future bump.
- **MSRV:** `resvg`/`usvg` 0.51.0 and `filtra` 0.1.1 require Rust **1.89.0**.
  Phase 2 raises `src-tauri/Cargo.toml` `rust-version` from `1.87.0` to
  `1.89.0` and the README build prerequisite to Rust 1.89.0 or newer in the
  same change. CI uses `stable`, currently 1.99.1.
- **Release binary impact:** built with the app release shape
  (`opt-level = "s"`, `lto = true`, `codegen-units = 1`, `strip = true`, panic
  mode as noted) a minimal probe is **284,264 bytes** without the renderer;
  `resvg` without text/raster is 1,433,488 bytes; with `fontdb` only
  2,550,368 bytes; with `fontdb` + `raster-images` 3,052,608 bytes; with the
  four bundled OFL font files **4,730,576 bytes** with `panic = "abort"` and
  **4,853,856 bytes** with `panic = "unwind"`. Phase 2 switches the release
  profile to unwind so renderer panics become catchable structured errors
  (§2), adding 123,280 bytes to the full probe; the chosen production-probe
  delta over the baseline is **+4,569,592 bytes (+4.36 MiB)**, of which
  1,649,980 bytes is embedded font data, 123,280 bytes is unwind tables and
  the rest is renderer code/data. A fresh release compile took about 33 s on
  the container (11.7 s text-off, 27.5 s text-only).
- **Licenses:** every one of the 75 packages uses a permissive license:
  Apache-2.0/MIT (resvg, usvg, filtra, kurbo, simplecss, svgtypes, png, flate2,
  read-fonts, skrifa and others), MIT (fontdb, harfrust, imagesize, rgb,
  strict-num, xmlwriter and others), BSD-2-Clause (`arrayref`), BSD-3-Clause
  (`tiny-skia`, `tiny-skia-path`), 0BSD/MIT/Apache (`adler2`), Zlib/Apache/MIT
  (`bytemuck`, `tinyvec`, `zune-jpeg`), Zlib (`foldhash`, `slotmap`,
  `zlib-rs`), Unlicense/MIT (`byteorder-lite`, `memchr`), and Unicode-3.0
  (`unicode-ident`, `yoke`/`zerofrom`). No GPL, LGPL, AGPL or MPL crate is in
  the Rust graph.
- **Third-party obligations (Phase 2):** update `THIRD_PARTY_NOTICES.md` with
  `resvg` 0.51.0 and `usvg` 0.51.0 (Apache-2.0 OR MIT), `tiny-skia` 0.12.0
  (BSD-3-Clause, preserving its copyright notice), `fontdb` 0.24.0 (MIT),
  `harfrust` 0.16.2 (MIT) and `skrifa`/direct font-layout crates, plus the
  bundled font entry below. Rust crate dependencies continue to be listed as
  permissive per `src-tauri/Cargo.lock`. No new npm package is added.

#### Bundled font and third-party font policy

The native renderer bundles **unmodified Liberation Sans 2.1.5** faces
`LiberationSans-Regular.ttf`, `-Bold.ttf`, `-Italic.ttf` and `-BoldItalic.ttf`
from the upstream `liberation-fonts` 2.1.5 release
(`https://github.com/liberationfonts/liberation-fonts/releases/tag/2.1.5`,
release asset `liberation-fonts-ttf-2.1.5.tar.gz`,
`https://github.com/liberationfonts/liberation-fonts/files/7261482/liberation-fonts-ttf-2.1.5.tar.gz`,
published 2021-09-30) under `src-tauri/assets/fonts/`, together with the
upstream `LICENSE` file. That release is **SIL Open Font License 1.1**
(Red Hat/Google copyright, Reserved Font Names Arimo/Tinos/Cousine/Liberation;
unmodified redistribution is permitted with the license notice). Recorded
SHA-256 of the exact vendored files:

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| `LiberationSans-Regular.ttf` | 410,712 | `76d04c18ea243f426b7de1f3ad208e927008f961dc5945e5aad352d0dfde8ee8` |
| `LiberationSans-Bold.ttf` | 414,456 | `788abee4c806d660e8aee46689dd8540cd4bb98da03dcc9d171ce3efd99a9173` |
| `LiberationSans-Italic.ttf` | 415,816 | `e5bae5c4cde31f22142753855f4f8fb86da6ff39955ed3c0a11248b0d16948b0` |
| `LiberationSans-BoldItalic.ttf` | 408,996 | `698da70fc191cc5f33ad4d6d3fe830fe4624b898ea2e3169955928b7c491f1ee` |
| `LICENSE` (OFL-1.1) | 4,414 | `93fed46019c38bbe566b479d22148e2e8a1e85ada614accb0211c37b2c61c19b` |

The four files are embedded with `include_bytes!` at compile time; the Rust
job in CI does not run `npm ci`, so the bytes must live under `src-tauri/`, not
be read from `node_modules`. The existing `pdfjs-dist` standard-font copies are
Liberation Sans **1.07.4**, whose shipped `LICENSE_LIBERATION` is GNU GPL v2
with a document-embedding exception, not OFL; the current
`THIRD_PARTY_NOTICES.md` row mislabels them. Phase 2 must correct that row to
name the shipped pdfjs-dist version/license and list the separately vendored
OFL-1.1 2.1.5 files for the native renderer, including the OFL text with the
distribution. This keeps the new native binary free of GPL font obligations
while the existing PDF-export path is unchanged.

Font policy for the native renderer:

- one process-wide `fontdb::Database` built once from the four embedded faces
  via `load_font_data`; `serif`, `sans-serif`, `monospace`, `cursive` and
  `fantasy` all map to `"Liberation Sans"`; `Options::font_family` is the same;
- never call `load_system_fonts`, `load_fonts_dir`, `load_font_file`, enable
  `fontconfig`, or accept a font path; SVG `font-family` names other than
  Liberation Sans resolve to the bundled family, never to the host OS;
- `@font-face`, `font-face-uri` and external font references are ignored (and
  external `url()` is rejected by the guard). Missing code points remain
  unmapped (`GlyphId(0)` in usvg 0.51 `FontdbResolver`) and the renderer
  deterministically outlines the bundled face's glyph-0 `.notdef` outline — a
  visible outlined box, not silently omitted — with no external font lookup or
  download and no panic. A probe with Liberation Sans 2.1.5 at 100×100 rendered
  432 opaque pixels for `A`, 712 for `A中` and 280 for `中` alone (the `.notdef`
  outline); Phase 2 tests assert that behavior and per-build pixel determinism,
  not omission. The four faces cover Regular/Bold/Italic/BoldItalic;
- rendering text bytes/family is deterministic for a given app build on one
  platform/CPU; cross-platform, CPU SIMD and renderer/font version changes are
  not promised identical glyph pixels (the whole raster pipeline carries the
  same non-promise in §5), and `Cargo.lock` plus `RAW_SVG_RENDERER_VERSION`
  pin the reviewed build inputs.

#### Fallback path if the renderer fails

There is no alternative renderer. If the native renderer rejects or fails a
file at intake, no asset, tool or local resource is created and the localized
specific reason is shown. If a stored raw SVG later fails to render, exceeds
the timeout or cannot be decoded, the canvas keeps any lower preview/underlay
or draws a neutral dashed outline (never black and never a browser SVG engine);
PDF/PNG export fails with a localized error naming the affected item instead of
omitting it or producing black. The raw bytes remain the source of truth, so a
fixed app build can re-render the same asset. If a future dependency upgrade
fails the security, license, audit or benchmark threshold, the app pins the
last reviewed version or disables the raw fallback feature in a release; it
never weakens the boundary by routing raw markup to WebView.

### 2. Trust boundary, input gate and security controls

#### Trust boundary and storage channel

Raw SVG bytes never enter the WebView DOM or any browser parser: they are never
passed to `DOMParser`, `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `<img>`,
`<object>`, `<iframe>`, CSS `url(...)`, a blob URL of the raw markup, `eval`,
`new Function` or a canvas SVG image. In the frontend they exist only as an
opaque base64 string in the existing content channel so project JSON,
IndexedDB, exchange, packages and undo bookkeeping can move them. JS model and
IO code may validate the data-URL channel and base64-decode/hash raw bytes for
content addressing, storage/exchange verification and doctor field checks, but
only Rust parses or converts raw SVG markup: the command receives that opaque
string, decodes and hashes it again, and hands the bytes only to
roxmltree/usvg/resvg (or the Phase 2 paint pre-pass). The renderer is reached
only through the native Tauri command:

- project asset / local resource `data` is the exact data URL
  `data:image/svg+xml;base64,<base64 of the raw source bytes>`; `sha256` is the
  lowercase 64-hex SHA-256 of the decoded raw bytes; `byteSize` is the decoded
  byte length; `name` is the trimmed file name (≤ 260 chars); `width`/`height`
  are the positive rounded intrinsic CSS-pixel dimensions (1…1,000,000) supplied
  by the trusted Rust `svg_inspect_raw` command, never guessed by the WebView;
- the command accepts the data URL and expected hash, **never a filesystem
  path**, and reads no project or drawing file; `resources_dir: None` means no
  base directory exists to resolve SVG relative paths against. A render
  request also carries `default_color`, the resolved item/layer colour
  (`#rrggbb`) supplied by the caller for omitted or invalid SVG paints (§ step
  6 below); it is not stored in the project and is applied only by the
  Rust-side paint pre-pass;
- the image resolver replaces usvg's default path-opening string resolver:
  `resolve_string` records an external reference and returns `None`, so
  `<image href="file:///…">`, `<image href="relative.png">`, `<image
  href="https://…">` and `<feImage href="…">` cannot read a file or make a
  request. External references on other resource-bearing elements (`use`,
  `pattern`, gradients, `filter`, `mask`, `clipPath`) and external CSS
  `url(...)`/`@import` are rejected by the pre-parse guard. `data:` image URLs
  are allowed only for PNG/JPEG (§ below);
- the dependency graph contains no HTTP/TLS client, no Tauri filesystem
  command call and no process launch; `fontdb` is compiled without `fs` and
  `fontconfig`, and fonts are embedded bytes only;
- no CSP source, capability, permission or `security/policy.json` entry
  changes. `img-src 'self' data: blob:` already covers decoded PNG blobs and
  canvas drawing; raw SVG data is never used as an image source. No cloud,
  network or telemetry behavior is added.

#### Ordered input gate (`svg_raw_guard.rs`, Phase 2)

Every `svg_inspect_raw` and `svg_render_raw` call runs the same ordered gate
before any usvg conversion and any raster allocation. Errors are structured
`CommandError { code, detail }`; `detail` is a short technical token/number
(limit, element or primitive name), never SVG markup or a path.

1. **Channel and size.** Require the exact prefix
   `data:image/svg+xml;base64,`; reject a data string longer than
   `RAW_SVG_DATA_URL_MAX_CHARS = 2,796,230` before decoding; decode standard
   base64; reject empty/zero-byte input `svgInvalidData` and more than
   `2,097,152` raw bytes `svgTooLarge`. Verify the lowercase 64-hex `sha256`
   argument against the decoded bytes before parse. This prevents a caller
   from rendering bytes different from the stored content address.
2. **Encoding/format.** Reject gzip magic `1f 8b` (SVGZ feature is off) and
   invalid UTF-8. `svg_inspect_raw`/`svg_render_raw` accept raw `.svg` UTF-8
   only.
3. **Prolog/DTD/entity gate.** Deterministically scan the prolog before XML
   parsing: allow an optional UTF-8 BOM, one optional leading XML declaration,
   whitespace/comments, and either no DOCTYPE or the exact standard SVG 1.1
   PUBLIC DOCTYPE literal (`-//W3C//DTD SVG 1.1//EN`,
   `http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd`, no internal subset),
   matched as inert metadata. Reject every other `<!DOCTYPE`, any internal
   subset `[`, and **any `<!ENTITY` declaration anywhere** with
   `svgDoctypeForbidden`/`svgEntityForbidden`; reject non-leading processing
   instructions (for example `<?xml-stylesheet?>`) as `svgInvalidData`.
   This gate is mandatory evidence-based security: without it a 201,461-byte
   SVG with nested internal `<!ENTITY>` references was OOM-killed (exit 137)
   inside roxmltree; with it no DTD or custom entity is ever expanded or
   fetched.
4. **XML parse.** `roxmltree` parses with `allow_dtd: true` only after step 3
   has ensured no internal subset/entity exists, `nodes_limit: 50_000` and
   `entity_resolver: None`. Malformed XML, wrong root, missing SVG root or
   unknown entities map to `svgInvalidData`. Physical nesting depth > 64
   rejects `svgDepthLimit`.
5. **Physical document scan.** Walk the parsed document before usvg conversion:
   - reject any `<script>` element and any attribute whose local name starts
     with `on` (case-insensitive) → `svgScriptForbidden`;
   - reject `<foreignObject>` → `svgForeignObjectForbidden`;
   - for resource-bearing elements (`image`, `feImage`, `use`, `pattern`,
     `linearGradient`, `radialGradient`, `filter`, `mask`, `clipPath`), allow
     `href`/`xlink:href` only as a local `#fragment`, except that `<image>`
     requires an exact `data:image/png;base64,` or `data:image/jpeg;base64,`
     data URL and `<feImage>` image sources are rejected (`svgImageRejected`,
     detail `feImage`); any scheme, path, URL, `image/svg+xml`, GIF/WebP data
     URL, whitespace or malformed spelling rejects `svgExternalReference` or
     `svgImageRejected`. `<a href>` is an inert author link and is ignored,
     not navigated;
   - embedded raster data URLs are accepted only on inline `<image>` elements
     outside reusable effect/definition containers: at most 8 physical
     `<image>` elements; reject a data image inside `defs`, `symbol`, `mask`,
     `clipPath`, `pattern`, `marker` or `filter`, and reject any document that
     combines a data image with a `<use>` element (`svgImageRejected`, detail
     `imageContext`/`imageUse`). This prevents usvg from base64-decoding and
     resvg from decoding the same image an unbounded number of times during
     conversion and render (a 1024-use 32×32 image probe took 6.85 s at 4096
     and is rejected before conversion);
   - scan every presentation/style attribute value (by local name across the
     unprefixed, SVG, XLink and XML namespaces usvg copies) and every `<style>`
     element text for CSS `url(...)`: all direct text children of one `<style>`
     element are concatenated exactly as usvg does before the scan, so XML
     comments cannot split `url`/`@import` tokens. Only an exact local
     `url(#id)` is allowed; any other `url(...)`, an `@import`, backslash
     escape or scheme is rejected with `svgExternalReference`. `CDATA` inside
     `<style>` is allowed (needed by real-world SVG files); comments/text
     outside markup are otherwise ignored;
   - count physical SVG filter primitives (`feBlend`, `feColorMatrix`,
     `feComponentTransfer`, `feComposite`, `feConvolveMatrix`,
     `feDiffuseLighting`, `feDisplacementMap`, `feDistantLight`, `feDropShadow`,
     `feFlood`, `feFuncA/B/G/R`, `feGaussianBlur`, `feImage`, `feMerge`,
     `feMergeNode`, `feMorphology`, `feOffset`, `fePointLight`,
     `feSpecularLighting`, `feSpotLight`, `feTile`, `feTurbulence`) and reject
     more than **8** (`svgComplexityLimit`); reject every `feTurbulence`
     primitive (`svgComplexityLimit`, detail `feTurbulence`, measured up to
     8.87 s at 4096), reject every `feImage` image source, and reject any
     `feConvolveMatrix` whose `order` is not two integers in 1..=3 in any
     unprefixed/SVG/XLink/XML spelling usvg copies (a missing `order` keeps
     SVG's default 3×3; malformed/out-of-range rejects `svgComplexityLimit`,
     detail `feConvolveMatrix`);
   - reject definitions inside `<pattern>` roots (`filter`, `mask`, nested
     `pattern`, data `image`) and any `<pattern>` element nested inside another
     `<pattern>` (`svgComplexityLimit`, detail `pattern`); pattern roots may
     contain shapes, paths, groups, text, gradients and clip paths, and the
     resolved guard rejects pattern paint inside a pattern root as a nested
     pattern;
   - bound local `href`/`xlink:href` chains on `linearGradient`,
     `radialGradient`, `pattern` and `filter` definitions before conversion:
     every chain is at most **16** edges deep (`RAW_SVG_MAX_HREF_CHAIN_DEPTH`),
     the sum of chain depths across all definitions is at most **4,096**
     (`RAW_SVG_MAX_HREF_TRAVERSALS`), and local cycles or duplicate
     chain-definition IDs reject `svgComplexityLimit`, detail `href`. usvg
     walks `href_iter` per converted definition (including attribute resolution
     through the chain), so unbounded chains scale quadratically; the cap keeps
     the measured worst-allowed 4,095-depth-sum fixture (30 depth-16 chains and
     one depth-5 chain, 516 gradients all referenced) at 1.21 ms guard + 0.75 ms
     paint and 332 ms full render at 4096 px (8.7/31.4/92.4 ms at 256/1024/2048)
     while ordinary one-hop gradient/pattern/filter chains remain accepted.
6. **Paint default pre-pass (`svg_raw_paint.rs`).** Before usvg parses,
   validate and rewrite the raw XML text entirely in Rust using roxmltree byte
   ranges plus `svgtypes` and `simplecss` (both arrive with the renderer graph;
   direct declarations add no packages). `svg_render_raw` applies the request
   `default_color`; `svg_inspect_raw` runs the same pre-pass with the fixed
   valid colour `#000000` only to enforce the same declaration validity and
   4 MiB rewritten-XML cap before discarding the rewritten text:
   - require `default_color` exactly `#rrggbb` (case-insensitive, normalized
     lowercase); anything else rejects `svgInvalidColor`;
   - when a matching presentation attribute is absent, insert a standard
     presentation default: `fill="<default>"` and `color="<default>"` on the
     root `<svg>`; `stop-color="<default>"` on `<stop>`; `flood-color="<default>"`
     on `<feFlood>`/`<feDropShadow>`; `lighting-color="<default>"` on
     `feDiffuseLighting`/`feSpecularLighting`. Presence is counted by local name
     across the unprefixed/SVG/XLink/XML namespaces usvg copies, so a namespaced
     root `fill`/`color` also shadows the injected default; explicit root
     presentation attributes stay untouched. A root `style` attribute or
     internal `<style>` rule still overrides the injected presentation default,
     and authored child/group values override inheritance. Omitted `fill` and
     `currentColor` with no authored `color` therefore inherit the item/layer
     default instead of black;
   - validate every `fill` (as `svgtypes::Paint`), `color`, `stop-color`,
     `flood-color` and `lighting-color` value in presentation attributes, in
     `style` attribute declarations (both unprefixed and namespaced local-name
     `style` attributes usvg reads, preserving `!important` and declaration
     order) and in `<style>` stylesheet declarations; replace any unparseable
     value with `default_color` in place. Declaration edits are driven by
     simplecss's own public parsers — `DeclarationTokenizer` for `style`
     attribute lists and `StyleSheet::parse` for `<style>` blocks — and replace
     the parsed value byte range, so comments between a colon and its value and
     comments containing value text are preserved while the real value token is
     rewritten. At-rule skipping, quoting and brace handling follow simplecss
     exactly, including parser-recovered declarations after an unterminated
     at-rule quote (`@foo "x;.a{fill:bad}"`); the rewritten declaration stream
     is re-parsed and any invalid target value that could not be rewritten is
     rejected with structured `svgRenderFailed`/`paint` rather than left to
     usvg's black fallback. Presentation attributes are matched by local name in
     every unprefixed/SVG/XLink/XML namespace usvg consumes. Explicit valid
     authored paints — including `#000`, `none`, `currentColor` with authored
     colour, exact `currentColor` and `inherit` where usvg accepts them
     (`inherit` for `fill`, `color`, `stop-color` and `flood-color`, not
     `lighting-color`), gradients and patterns — are preserved. A valid local
     `url(#id)` fill with a missing target is not rewritten and still renders
     transparent; external `url()`/`@import` were rejected in step 5;
   - the rewritten XML is bounded to `RAW_SVG_MAX_REWRITTEN_BYTES = 4 MiB`
     (otherwise `svgTooLarge`, detail `rewritten`) and is passed to usvg as
     text only; it never becomes DOM or browser-visible markup.
     `svg_inspect_raw` runs the same rewrite/length check with `#000000` and
     discards the result, so an SVG that would expand past 4 MiB during render
     is also rejected at intake. A probe with usvg 0.51 verified
     that root-injected `fill`/`color` defaults make omitted/currentColor
     render the default colour while explicit root, child, `style` attribute
     and `<style>`-tag `#000` stays black, missing local `url(#id)` stays
     transparent, and gradients stay authored; replacing an invalid fill/style
     value with the default renders the default. A stylesheet-only approach
     was rejected because simplecss rule order overrides explicit root
     presentation attributes.
7. **usvg conversion.** `roxmltree` document (from the rewritten text for
   `svg_render_raw`; `svg_inspect_raw` converts the original validated text
   after exercising the paint pre-pass) → `usvg::Tree::from_xmltree` with
   `Options { resources_dir: None, dpi: 96.0, font_family: "Liberation Sans",
   font_size: 12.0, languages: ["en"], shape_rendering: ..., text_rendering:
   ..., image_rendering: ..., default_size: 100×100, style_sheet: None,
   max_depth: 64 }` and the custom `Resolvers`:
   - font = the bundled Liberation Sans `FontdbResolver` (no system fonts);
   - `ImageHrefResolver::resolve_string` returns `None` and records an external
     reference flag (defense in depth for `<image>`/`<feImage>`);
   - `resolve_data` accepts only `image/png`, `image/jpeg`/`image/jpg`; rejects
     `image/svg+xml`, `image/gif`, `image/webp`, `text/plain` and unknown MIME
     with `svgImageRejected`; validates the decoded image header with
     `imagesize` before handing it to usvg and rejects a side > 4000 px or more
     than 16,000,000 pixels (`svgImageRejected`, matching the existing image
     ingest limits), and rejects a ninth call or cumulative declared pixels
     over 16,000,000. The 2 MiB input cap also bounds total data URL bytes.
   - usvg's own expansion cap of 1,000,001 elements is retained; its
     `NodesLimitReached`/depth/convert errors map to `svgNodeLimit` or
     `svgInvalidData`. A flagged external image reference maps to
     `svgExternalReference`, a rejected data image to `svgImageRejected`.
8. **Resolved tree guard (`svg_raw_limits.rs`).** After conversion and before
   any pixmap allocation, walk the resolved tree with an explicit stack using
   the public usvg 0.51 API (`Tree::root()`, `Group::children()`,
   `should_isolate()`, `layer_bounding_box()`, `abs_layer_bounding_box()`,
   `filters()`, `mask()`, `clip_path()`, `Path::fill()/stroke()`,
   `Paint::Pattern`, `Pattern::rect()/transform()`, `Filter::id()`,
   `Image::size()`, and mask/clip/pattern roots) at the requested output scale
   (for `svg_inspect_raw`, at a maximum 4096 px fit of the intrinsic aspect so
   intake rejects assets that could never render at a supported size):
   - resolved node count ≤ 50,000 (`svgNodeLimit`, including `use` expansion;
     usvg's 1,000,001-element hard cap still applies during conversion);
   - embedded image occurrences ≤ 8 and Σ(`image.size().width` ×
     `image.size().height`) over occurrences ≤ 16,000,000 (`svgImageRejected`);
     because step 5 forbids images in cloneable containers and with `<use>`,
     conversion cannot decode an image an unbounded number of times; resolver
     calls are also bounded by count and cumulative pixels;
   - resolved filter work units = Σ over resolved filtered groups of Σ applied
     filter primitive counts (physical filter id→primitive-count map, or 1 for
     a CSS filter function/unmatched filter) ≤ 8 (`svgComplexityLimit`);
   - for every isolated group (`should_isolate()`, including filters, opacity,
     clip, mask, blend and isolate groups), compute its layer pixel area from
     `abs_layer_bounding_box()` at the output scale. A filtered group's layer
     is not clipped to the viewport (resvg clamps it only to 5× canvas), so its
     unclipped pixel area must be ≤ 2 × output pixels and its full area counts
     toward the isolation budget; a non-filter isolated group's layer area is
     the intersection of its layer rectangle with the output box. Isolation
     nesting depth ≤ 8 and the sum of isolated layer pixel work over all
     rendered groups — including repeated `mask`, `clip-path` and pattern
     subroot applications — ≤ 4 × output pixels (`svgComplexityLimit`). This
     rejects the 300-byte huge-filter-bbox (28,800² layer, 5.6 GB), far-shape
     (1,920,000² layer), huge-region and 32-level opacity cases before
     rendering, while allowing every 19-corpus and accepted-synthetic document
     (maximum isolation work ≈ 2× output pixels: masks-clips 32.8 Mpix and
     Ambox 26.2 Mpix at 4096);
   - for every pattern fill/stroke occurrence (and inside pattern/mask/clip
     subroots, counted per application), compute the tile pixel size as
     `round(rect.width × sx) × round(rect.height × sy)` from the accumulated
     path/group transform pre-concatenated with `pattern.transform()` at output
     scale; reject nested pattern paint; require each tile area ≤ output pixels
     and the sum of pattern tile pixels over all occurrences ≤ output pixels
     (`svgComplexityLimit`, detail `pattern`). This rejects the 500–10,000-unit
     pattern tiles that peaked at 3.97 GB or an allocation failure while
     allowing small patterns (a 1,000-shape 16×16 pattern is ≈16.4 Mpix at
     4096);
   - intrinsic size checks in step 9.
9. **Intrinsic size.** Read `tree.size()` (CSS px at 96 DPI; width/height units
   convert per SVG). When width/height are absent and the document has
   content, usvg 0.51 restores the computed content bounds (for example 10×10)
   instead of retaining the `default_size` option; an empty document keeps the
   deterministic 100×100 default. Require finite, positive width and height
   each ≤
   1,000,000 (`svgInvalidSize`), and return them rounded to positive integers
   (1…1,000,000) from `svg_inspect_raw`. Width/height 0, negative or over the
   cap reject; huge viewBox values render correctly to the target box.
10. **Render and PNG cap.** For `svg_render_raw`, require
    `target_width`/`target_height` each in `1…=4096`; compute fit scale
    `min(target_w / iw, target_h / ih)`, output dimensions
    `round(iw * scale)`/`round(ih * scale)` (preserving SVG aspect ratio, at
    least 1 px), and require both ≤ 4096 and
    `out_w * out_h ≤ 16,777,216` (`svgOutputTooLarge`). Allocate the
    `tiny_skia::Pixmap`, render and encode PNG; if the PNG is larger than
    32 MiB (`33,554,432` bytes) return `svgOutputTooLarge` without returning
    partial bytes. Allocation/encode failure returns `svgRenderFailed`.
    `svg_inspect_raw` stops after step 9 and returns `{ width, height,
    renderer }`; it never allocates a pixmap.

#### Limits (initial Phase 2 values)

Constants live in `src/model/rawSvg.ts` (shared with schema and frontend) and
are mirrored in `src-tauri/src/svg_raw_guard.rs`, `svg_raw_limits.rs` and
`svg_raster.rs`; a Phase 2 TS test pins both sides against drift, following the
existing Rust/frontend limit tests.

| Limit | Value | Constant |
| --- | ---: | --- |
| Raw SVG source bytes | 2 MiB (`2,097,152`) | `RAW_SVG_MAX_BYTES` (same as `SVG_MAX_BYTES`) |
| Base64 data URL characters | 2,796,230 | `RAW_SVG_DATA_URL_MAX_CHARS` |
| Paint-rewritten XML bytes | 4 MiB (`4,194,304`) | `RAW_SVG_MAX_REWRITTEN_BYTES` |
| XML nodes (`nodes_limit`) | 50,000 | `RAW_SVG_MAX_XML_NODES` |
| Nesting depth | 64 | `RAW_SVG_MAX_DEPTH` |
| Resolved usvg tree nodes | 50,000 | `RAW_SVG_MAX_RESOLVED_NODES` |
| Filter primitive elements / resolved filter work units | 8 / 8 | `RAW_SVG_MAX_FILTER_PRIMITIVES`, `RAW_SVG_MAX_FILTER_WORK_UNITS` |
| `feTurbulence` | Rejected | guard (detail `feTurbulence`) |
| `feConvolveMatrix` order (each axis) | 1…3 (default 3×3), all usvg attribute namespaces | `RAW_SVG_MAX_CONVOLVE_ORDER` |
| Paint-server `href` chain depth (gradients/patterns/filters) | ≤ 16 | `RAW_SVG_MAX_HREF_CHAIN_DEPTH` |
| Total paint-server `href` chain depth sum | ≤ 4,096 | `RAW_SVG_MAX_HREF_TRAVERSALS` |
| Single filter layer area | ≤ 2 × output pixels | `RAW_SVG_MAX_FILTER_LAYER_FACTOR` |
| Isolation nesting depth | ≤ 8 | `RAW_SVG_MAX_ISOLATION_DEPTH` |
| Total isolated layer work | ≤ 4 × output pixels | `RAW_SVG_MAX_ISOLATED_LAYER_FACTOR` |
| Pattern tile / total pattern work | ≤ 1 × / ≤ 1 × output pixels; no nested pattern paint | guard (detail `pattern`) |
| Intrinsic width/height | 1…1,000,000 CSS px | `RAW_SVG_MAX_INTRINSIC_SIDE` |
| Embedded image data URL | PNG or JPEG only; side ≤ 4000 px, ≤ 16,000,000 px per image, ≤ 16,000,000 px aggregate | `RAW_SVG_MAX_EMBEDDED_IMAGE_SIDE`, `RAW_SVG_MAX_EMBEDDED_IMAGE_PIXELS` |
| Embedded image nodes / contexts | ≤ 8 inline `<image>`; no data image in `defs`/`symbol`/`mask`/`clipPath`/`pattern`/`marker`/`filter`, with `<use>`, or on `feImage` | `RAW_SVG_MAX_IMAGE_NODES` |
| Output target box | 1…4096 each side | `RAW_SVG_MAX_SIDE` |
| Output pixels | 16,777,216 (4096²) | `RAW_SVG_MAX_PIXELS` |
| Output PNG bytes | 32 MiB (`33,554,432`) | `RAW_SVG_MAX_PNG_BYTES` |
| Render buckets (longest side) | 256, 512, 1024, 2048, 4096 | `RAW_SVG_BUCKETS` |
| Preview / thumbnail bucket | 256 px / 96 px derived | `RAW_SVG_PREVIEW_BUCKET`, `RAW_SVG_THUMBNAIL_SIDE` |
| Default paint colour | `#rrggbb` request argument (item/layer resolved colour) | `RAW_SVG_DEFAULT_COLOR_PATTERN` |
| Raster cache budget | 128 MiB decoded RGBA, LRU | `RAW_SVG_RASTER_CACHE_BYTES` |
| Export DPI cap | 300 DPI | `RAW_SVG_EXPORT_DPI` |
| Controller timeout | 15,000 ms | `RAW_SVG_RENDER_TIMEOUT_MS` |
| Renderer version | `resvg-0.51.0-liberation-2.1.5-1` | `RAW_SVG_RENDERER_VERSION` |

Existing budgets are unchanged: project 256 MB, local resource store 256 MiB,
per-set 64 MiB, thumbnail cache 32 MiB, `.gridscalr-tools` v2 128 MiB, package
warning 100 MiB total / 50 MiB per selected local set. Raw SVG `byteSize` is
decoded raw bytes; base64 in JSON is about 1.333× that, so the 2 MiB per-file
cap and existing budgets still bound payloads.

#### Rejection/ignore behavior for SVG constructs

| Construct | Raw fallback behavior |
| --- | --- |
| Shapes, paths, transforms, groups, nested `svg`, markers, local `use`/`symbol`, gradients, patterns within tile/work caps, multi-shape `clipPath`, `mask`, `objectBoundingBox` units, allowed filters within work/layer caps, `text`/`tspan`/`textPath` | Rendered by usvg/resvg within the limits |
| `<script>`, `on*` event attributes | **Rejected** `svgScriptForbidden`; never executed |
| `<foreignObject>` | **Rejected** `svgForeignObjectForbidden`; HTML content never parsed or executed |
| External resource references: non-local `href`/`xlink:href` on `image`, `feImage`, `use`, gradients/patterns/filters/masks/clipPaths; any non-local CSS `url(...)` or `@import` | **Rejected** `svgExternalReference`; resolver also returns `None` and never opens a file or network |
| `<image>` data URL | PNG/JPEG only within 4000 px/16 MP and ≤8 nodes/16 MP aggregate → rendered; SVG/GIF/WebP/plain/invalid/oversized, inside `defs`/`symbol`/`mask`/`clipPath`/`pattern`/`marker`/`filter`, or combined with `<use>` → **rejected** `svgImageRejected`. External string → `svgExternalReference` |
| `<feImage>` image source | **Rejected** `svgImageRejected` (detail `feImage`); `<image>` is the only embedded image element |
| DOCTYPE other than exact standard SVG 1.1 PUBLIC without internal subset; `<!ENTITY>`/internal subset | **Rejected** `svgDoctypeForbidden`/`svgEntityForbidden`; standard DOCTYPE is inert and never fetched |
| SVGZ/gzip, invalid UTF-8, malformed XML, non-SVG root, invalid/over-cap size, paint-rewritten XML > 4 MiB | **Rejected** `svgInvalidData`/`svgInvalidSize`/`svgTooLarge` |
| Depth > 64; XML nodes > 50k; usvg expansion > 1M; resolved nodes > 50k | **Rejected** `svgDepthLimit`/`svgNodeLimit`; never rendered |
| `feTurbulence`; `feConvolveMatrix` order > 3 per axis (in any usvg-copied attribute namespace); more than 8 filter primitives/work units; filter layer > 2× output pixels; isolation depth > 8 or total isolated layer work > 4× output pixels | **Rejected** `svgComplexityLimit` before allocation |
| Pattern tile or total pattern work > output pixels; nested pattern paint; definitions inside a pattern root | **Rejected** `svgComplexityLimit` before allocation |
| Local gradient/radialGradient/pattern/filter `href` chain deeper than 16, total chain depth sum > 4,096, local cycle, or duplicate chain-definition ID | **Rejected** `svgComplexityLimit` (detail `href`) before conversion |
| Target box out of range, > 4096 side, > 16 MP, or PNG > 32 MiB | **Rejected** `svgOutputTooLarge` |
| `<text>`/fonts | Rendered with bundled Liberation Sans 2.1.5; arbitrary `font-family` names and generic families fall back to it; `@font-face`/external fonts ignored/rejected by URL guard; missing code points deterministically render the bundled glyph-0 `.notdef` outline (no external lookup/download, never omitted) |
| `<style>`/classes/selectors (safe CSS subset) | Minimal simplecss selectors/classes/IDs apply; CDATA allowed; external `url()`/`@import` rejected by guard; local `url(#id)` resolves to local paint servers; invalid paint declarations rewritten to the default colour |
| Animations/SMIL (`animate*`, `set`, `discard`) | Inert: never run, no timeline; static attributes render |
| `<a>`, `<view>`, `<cursor>`, `<metadata>`, `<title>`, `<desc>`, unknown/foreign elements, invalid attributes | Ignored/inert, never executed or fetched; `<a href>` is not navigated |
| Invalid/missing paint | Omitted or invalid `fill`/`color` (and `stop-color`/`flood-color`/`lighting-color` defaults) resolve to the request `default_color`, the resolved item/layer colour, whether written unprefixed or in an SVG/XLink/XML namespace or local-name `style` attribute; explicit authored paints — including `#000`, `none`, `currentColor` with authored colour, exact `currentColor`/`inherit` where usvg accepts them, gradients and patterns — are honoured; a valid local `url(#id)` whose target is missing renders transparent; invalid `stroke` draws no stroke (never black). No GridScalr colour value or raw SVG fallback renders or exports as black unless the SVG author explicitly authored black |

#### Structured error codes (`CommandError.code`)

New codes map to localized `error.svg*` keys in `en.json`/`sv.json` and
`src/io/platformError.ts` in Phase 2; `detail` is technical and path/markup-free:

| Code | Meaning |
| --- | --- |
| `svgTooLarge` | Data URL/decoded raw bytes exceed 2 MiB, data string exceeds the character cap, or paint-rewritten XML exceeds 4 MiB (detail `rewritten`) |
| `svgInvalidData` | Empty input, bad channel/base64, non-UTF-8, gzip/SVGZ, malformed XML, wrong root, invalid processing instruction, unsupported format |
| `svgHashMismatch` | Decoded raw bytes SHA-256 differs from the supplied `sha256` |
| `svgDoctypeForbidden` | DOCTYPE other than the exact standard SVG 1.1 PUBLIC declaration |
| `svgEntityForbidden` | Any `<!ENTITY` declaration or internal DTD subset |
| `svgScriptForbidden` | `<script>` or an `on*` event attribute |
| `svgForeignObjectForbidden` | `<foreignObject>` |
| `svgExternalReference` | External `href`/`url(...)`/`@import` or resolver external-image hit |
| `svgImageRejected` | Embedded non-PNG/JPEG, invalid or over-cap data image; image in a cloneable container or with `<use>`; any `<feImage>` image source; >8 image nodes or >16 MP aggregate |
| `svgDepthLimit` | Physical nesting over 64 |
| `svgNodeLimit` | XML node limit, usvg expansion limit or resolved node limit exceeded (including recursive/explosive `use`) |
| `svgComplexityLimit` | Filter primitive/work-unit/`feTurbulence`/`feConvolveMatrix` order/filter layer cap, isolation depth/total layer work cap, pattern tile/work/nesting cap, or paint-server `href` chain depth/traversal/cycle cap exceeded |
| `svgInvalidSize` | Non-finite/zero/negative/over-1,000,000 intrinsic width or height |
| `svgInvalidColor` | Render request `default_color` is not an exact `#rrggbb` hex colour |
| `svgOutputTooLarge` | Target box outside 1…4096, output > 16 MP, or PNG > 32 MiB |
| `svgRenderFailed` | Allocation, render or PNG encode failed; panic conversion in debug and release |
| `svgRenderTimeout` | Controller-side 15 s timeout starting when a request acquires the render slot and is dispatched; queued requests wait without a separate timeout and late responses are discarded, never a Rust code |

#### Heavy-render, timeout, memory and panic policy

Rust rendering is synchronous inside `tauri::async_runtime::spawn_blocking`;
there is no preemptive kill in-process. The policy is:

- all render work is serialized by a process-wide `std::sync::Mutex<()>`
  acquired inside the blocking task (single-flight; the UI thread and IPC stay
  responsive). The frontend coalesces identical cache keys and releases stale
  colour/target display intents so old display jobs are cancelled or ignored
  rather than accumulating, but distinct items, buckets and durable exports
  can still form a FIFO queue behind the single active render;
- pre-render guards compute and reject before any pixmap allocation: XML
  nodes/depth and resolved nodes bound tree size; filter work units, rejected
  `feTurbulence`/`feImage` and 3×3 `feConvolveMatrix` order bound filter
  operations; each filter group's layer area (≤ 2× output pixels), isolation
  nesting depth (≤ 8) and total isolated layer work (≤ 4× output pixels) bound
  resvg's unclipped filter-layer and isolation allocations; pattern tile and
  total pattern work (each ≤ output pixels) bound resvg's pattern pixmaps;
  image node count (≤ 8) and aggregate pixels (≤ 16 MP) bound image decoding;
  and input/output/PNG caps bound bytes. The probe showed why these are
  required: a 300-byte filter-huge-bbox SVG allocated 5.6 GB at 4096, a
  10,000-unit pattern failed a 640 GB allocation, and a 1024-use 32×32 image
  took 6.85 s; all are rejected before rendering;
- the frontend controller waits at most **15 s** per request once that request
  starts rendering (the single-flight render slot is acquired and the IPC call
  is issued), then stops waiting, discards the late result, keeps the
  preview/underlay and surfaces localized `svgRenderTimeout` with retry. A
  request waiting in the queue has no separate queue timeout: it starts its own
  15 s window only when its render begins, so several distinct queued requests
  can take up to N × 15 s in the worst case while the UI thread stays
  responsive and coalesced duplicates share one job. On canvas a
  heavy/errored item shows a neutral dashed outline/status, never black;
  intake uses `svg_inspect_raw` (which runs the same guards and paint-rewrite
  cap at the maximum 4096 px fit and never allocates a pixmap) and rejects
  before storing; PDF/PNG export fails explicitly naming affected items when a
  required raster cannot be produced;
- measured production-profile worst cases (including combined near-cap probes):
  guard-allowed inputs took ≤ 5.48 s total and ≤ 499 MB peak RSS at 4096,
  ≤ 1.43 s/134 MB at 2048, ≤ 0.43 s/84 MB at 1024 and ≤ 0.16 s/76 MB at 256
  on the development container; 19 corpus files at 4096 ≤ 1.93 s and
  211 MB; accepted synthetic files at 4096 ≤ 3.74 s and 229 MB. The 15 s
  per-dispatched-request timeout and the single-flight holding bound therefore
  have about 2.7× headroom over the measured worst allowed request at 4096;
  the structural guards, not a timeout, reject the heavier cases, while
  distinct queued renders wait sequentially for their turn. With single-flight and the
  128 MiB cache the expected addition stays within the 2 GB desktop
  working-set budget;
- panic resistance: GridScalr code handles every fallible upstream call
  (`Result`/`Option`) without `unwrap`/`expect` on input-derived values, and
  Phase 2 changes `src-tauri/Cargo.toml` `[profile.release]` from
  `panic = "abort"` to `panic = "unwind"` (measured +123,280 bytes on the full
  probe) so the blocking task wraps the guard, paint pre-pass, parse, resolved
  guard, render and PNG encode in `std::panic::catch_unwind(AssertUnwindSafe(
  …))` and maps both a caught panic and a `spawn_blocking` `JoinError` to
  structured `svgRenderFailed` (detail `"panic"` / task failure) in release
  too. No renderer panic aborts the process; tests prove a panicking closure
  behind the shared guard returns `svgRenderFailed` while the process
  continues, and assert the release profile no longer sets `panic = "abort"`.
  `#![forbid(unsafe_code)]` covers resvg and usvg only; tiny-skia's SIMD and
  the image decoders contain `unsafe` code, which is covered by the advisory
  gate, synthetic mutation/fuzz tests and pinned lockfile rather than that
  attribute. A separate worker process with OS kill/memory caps was considered
  and rejected for Phases 2–4 (cross-platform job-object/rlimit complexity,
  packaged self-spawn/antivirus behavior, Tauri command simplicity); revisit
  only if an input-triggered hang beyond the bounded policy is observed.

### 3. Benchmark evidence

Method: temporary crate and scripts under `/tmp/opencode/raw-svg-phase0-bench`
(outside git; never committed). The 19 rejected Wikimedia study files were read
from the gitignored local corpus; synthetic fixtures were generated by script.
Every number below is from the **production release shape** Phase 2 will use:
`opt-level = "s"`, `lto = true`, `codegen-units = 1`, `panic = "unwind"`
(strip affects size only), rustc 1.99.1, Linux container, fresh process per
case. Parse, render and PNG encode times exclude process start, peak memory is
Linux `VmHWM`, output bytes are PNG bytes, and fonts are Liberation Sans 2.1.5.
Synthetic fixtures cover text, text-heavy, gradients/patterns, masks/clips,
filters, filter-heavy (five non-turbulence primitives), 1024 `use` references,
a 1.14 MiB/20,000-element document, a 702 KiB/80,000-segment path, a 1.86 MiB
embedded 800×600 noisy PNG, 28 nested groups and a 1,000,000-unit viewBox;
additional guard-stress fixtures are listed below.

#### 19 rejected corpus files (production profile)

| Target longest side | p50 total | max total | max PNG | max peak RSS |
| ---: | ---: | ---: | ---: | ---: |
| 256 px | 7.4 ms | 18.6 ms | 33 KiB | 6.6 MiB |
| 1024 px | 59.5 ms | 151.4 ms | 174 KiB | 15.7 MiB |
| 2048 px | 206.3 ms | 509.8 ms | 410 KiB | 54.7 MiB |
| 4096 px | 794.1 ms | 1,926.5 ms | 997 KiB | 210.7 MiB |

At 4096 px the slowest were `Ambox_current_red_Asia_Australia.svg` (1,245.1 ms
render + 680.7 ms encode = 1,926.5 ms; 997 KiB; 131 MiB),
`Biohazard_symbol.svg` (808.3 + 727.6 = 1,536.0 ms; 188 KiB; 144 MiB),
`Radiation_warning_symbol.svg` (637.7 + 607.0 = 1,244.9 ms; 139 KiB; 211 MiB,
the mask layer accounts for the peak), `Biohazard_Symbol_Specification.svg`
(1,008.5 ms) and `Radiation_warning_symbol_specifications.svg` (960.3 ms).
Only `ADR_3`, `ADR_4.3`, `Balance_by_David`, `Biohazard_Symbol_Specification`
and `Question_book-new` contain text; text rendered with the bundled font, and
the missing-glyph probe below describes its `.notdef` behavior.

#### Synthetic heavy files at 4096 px (production profile)

| File | Input | Parse | Render | Encode | Total | PNG | Peak RSS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| text.svg | 3.8 KiB | 3.7 ms | 56.5 ms | 367.1 ms | 427.4 ms | 501 KiB | 92.6 MiB |
| text-heavy.svg (150 text nodes) | 18 KiB | 11.6 ms | 119.9 ms | 392.9 ms | 524.4 ms | 830 KiB | 138.1 MiB |
| gradients-patterns.svg | 1.1 KiB | 0.1 ms | 507.0 ms | 1,091.8 ms | 1,598.9 ms | 2,164 KiB | 135.2 MiB |
| masks-clips.svg | 0.8 KiB | 0.1 ms | 1,138.5 ms | 763.8 ms | 1,902.4 ms | 203 KiB | 196.6 MiB |
| filters.svg | 0.8 KiB | 0.1 ms | 313.4 ms | 646.7 ms | 960.2 ms | 423 KiB | 138.2 MiB |
| filter-heavy.svg (5 primitives) | 1.0 KiB | 0.1 ms | 368.8 ms | 511.8 ms | 880.8 ms | 111 KiB | 228.8 MiB |
| use-many.svg (1024 uses) | 43 KiB | 5.6 ms | 140.7 ms | 601.1 ms | 747.4 ms | 295 KiB | 133.3 MiB |
| large-path.svg (80k segments) | 702 KiB | 7.0 ms | 87.2 ms | 729.5 ms | 823.7 ms | 222 KiB | 132.6 MiB |
| many-elements.svg (20,000 rects) | 1.14 MiB | 27.2 ms | 664.5 ms | 458.4 ms | 1,150.0 ms | 114 KiB | 139.1 MiB |
| embedded-png.svg (800×600 noise) | 1.86 MiB | 5.6 ms | 1,037.2 ms | 2,697.9 ms | 3,740.6 ms | 9,324 KiB | 123.3 MiB |
| deep-groups.svg (28 levels) | 1.5 KiB | 0.1 ms | 25.5 ms | 474.1 ms | 499.7 ms | 97 KiB | 131.3 MiB |
| huge-viewbox.svg (1,000,000 units) | 0.3 KiB | 1.1 ms | 25.3 ms | 554.3 ms | 580.6 ms | 113 KiB | 133.3 MiB |
| use-chain.svg (20 levels doubling) | 1.8 KiB | — | — | — | rejected `NodesLimitReached` | — | — |

Synthetic cases at 256/1024/2048 px had max totals of 156.9 ms / 371.6 ms /
1,105.0 ms (PNG max 69 KiB / 1,063 KiB / 3,127 KiB; peak RSS max 15.1 / 19.2 /
59.6 MiB). `use-chain` was rejected by usvg's element expansion cap; a
26-level `use-bomb` (2 KiB input) rejected in 109.6 ms with 79.4 MB peak, which
the resolved-node guard also stops before render. A 200-level group document
rejected in 0.1 ms with `max_depth` 64. A 201,461-byte internal-entity
amplification document killed an unguarded probe by OOM (exit 137); the
mandatory `<!ENTITY` pre-rejection prevents it. A 870-byte billion-laughs
document was rejected by roxmltree in 0.23 ms; XXE resolved to
`UnknownEntityReference`; the standard SVG 1.1 DOCTYPE worked inertly.

#### Guard and worst-allowed evidence (production profile)

- **Filters:** a single full-viewport `feTurbulence` with `numOctaves="999"`
  (filtra clamps to 24 octaves) took 8.87 s total (3.78 s render + 5.08 s
  encode, 17.5 MiB PNG, 187 MB peak) at 4096; a 3-octave one took 3.14 s. All
  `feTurbulence` primitives are rejected instead. An 8×5×5 `feConvolveMatrix`
  chain took 3.31 s versus 2.31 s for 8×3×3, so order is capped at 3×3; the
  total filter work cap is 8 primitives/CSS filter functions. A 300-byte SVG
  with a filter on huge or far-off geometry allocated **5.6–5.7 GB** peak RSS
  at 4096 (layer boxes 28,800² or 1,920,000² px) and a huge filter-region
  variant allocated 4.87 GB; the filter layer cap of 2 × output pixels rejects
  them before allocation. A full-viewport filter with the default 120 %
  region (24.2 Mpix = 1.44 × output) is accepted: one full blur took 0.88 s /
  311 MB and eight full drop shadows 1.58 s / 403 MB.
- **Isolation:** 32 nested full-canvas `opacity="0.99"` groups took 9.61 s at
  4096 (199 MB peak); 4 nested opacity groups took 1.46 s and 16 nested masks
  2.34 s at 2048 with about 70 MB. The guard caps isolation nesting at 8 and
  summed isolated layer work at 4 × output pixels; the 19 corpus maximum is
  about 2 × (Ambox 26.2 Mpix; masks-clips 32.8 Mpix at 4096).
- **Patterns:** a 500-unit pattern tile at 4096 (4,000² px) took 0.65 s /
  131 MB; 1,000 units (8,000²) 310 MB; 2,000 units (16,000²) 1.04 GB; 4,000
  units (32,000²) 3.97 GB; 10,000 units failed a 640 GB allocation. A 10-unit
  pattern under a `scale(100)` group was likewise 8,000² because the tile uses
  the accumulated transform; `patternTransform="scale(100)"` produced the same
  8,000² tile. The guard computes tile pixels from the resolved path
  transform pre-concatenated with `pattern.transform()` and requires each tile
  and total pattern work ≤ output pixels; a 1,000-shape 16×16 pattern is
  ≈16.4 Mpix at 4096 and stays allowed (0.80 s / 131 MB).
- **Embedded images:** a 1,024-`use` 32×32 image fixture took 6.85 s at 4096
  because resvg re-decodes per resolved image node and usvg re-decodes data
  URLs during expansion; data images in cloneable containers or with `<use>`
  are rejected before conversion. A single 4000×4000 (16 Mpix) image is
  allowed and took 2.04 s / 131 MB; eight 1414×1414 images (16 Mpix total)
  took 0.56 s / 139 MB. The aggregate cap is 8 image nodes and 16,000,000
  decoded source pixels.
- **Near-cap allowed combinations at 4096** (all structural guards
  simultaneously near their caps, input under 2 MiB): 16 Mpix image +
  20,000 rects + 8×3×3 convolve + 16 Mpix pattern tile = **5.33 s / 354 MB**
  (at 2048/1024/256: 1.43 s / 110 MB, 0.43 s / 83 MB, 0.13 s / 75 MB); the
  same with 8 drop shadows instead = 3.74 s / **499 MB** (2048/1024/256:
  1.01 s / 134 MB, 0.32 s / 84 MB, 0.12 s / 75 MB); an 800×600 noisy embedded
  image + 8×3×3 convolve = **5.48 s** / 277 MB (2048/1024/256: 1.24 s / 74 MB,
  0.35 s / 23 MB, 0.04 s / 8 MB). Across all guard-allowed probes the measured
  worst is therefore **5.48 s total and 499 MB peak RSS at 4096**, 1.43 s /
  134 MB at 2048, 0.43 s / 84 MB at 1024 and 0.16 s / 76 MB at 256 — within
  the 15 s per-dispatched-request timeout and single-flight holding bound with
  about 2.7× headroom on the development container.

Cache/preview conclusion: the 256 px preview is fast enough to render on first
display (corpus max 18.6 ms; synthetic max 156.9 ms at 256; PNG ≤ 69 KiB) and
the 256/1024/2048 ladder serves as underlay + sharp display within interactive
latency; 4096 px is viable for high zoom and PDF export for real files (corpus
max 1.93 s, PNG ≤ 1 MiB) while pathological filters, layers, patterns and image
cloning are rejected by the pre-render guards. Same-build determinism was
verified by repeated fresh processes at 512 px: `text.svg`, `filters.svg` and
`embedded-png.svg` produced identical pixel hashes and identical PNG byte
counts across runs.

To reproduce Phase 0, the temporary crate is a standalone `resvg` project with
the feature set above; its scripts/artifacts are deliberately outside git and
no corpus SVG is committed. Phase 2 adds committed synthetic Rust fixtures in
code only, not external SVG files.

### 4. Schema 33: raw SVG asset/resource storage (Phase 1, [#612](https://github.com/MajorJohnDoe/gridscalr/issues/612))

Schema 33 is **additive on schema 32**: `SCHEMA_VERSION` becomes 33; the
deterministic 32 → 33 migration adds no content (no asset, tool or field) and
preserves every existing ID, page, layer, item, document, asset, template,
set, tool and `dynamicText` record in meaning. Older builds refuse schema 33
with `projectFile.newerVersion`. Schema 33 adds one **asset/resource kind
value**, not a new top-level array or a second storage channel.

#### Exact shapes

```ts
// src/model/assets.ts
type AssetKind = "png" | "jpeg" | "svg" | "rawSvg";
type AssetMime = "image/png" | "image/jpeg" | "image/svg+xml";

// rawSvg <-> image/svg+xml; image/svg+xml without an explicit kind still
// infers the legacy normalized kind "svg". assetKindMatchesMime accepts both
// "svg" and "rawSvg" for image/svg+xml; new resources always carry kind.

interface ImageAsset {              // Project.assets[assetId], schema 5 shape + schema 33 rules
  id: string;
  name: string;                      // trimmed, 1..260 chars, default "Artwork.svg"
  kind: "rawSvg";                    // new value; distinct from normalized "svg"
  mime: "image/svg+xml";
  sha256: string;                    // lowercase 64-hex SHA-256 of decoded RAW source bytes
  width: number;                     // positive integer 1..1_000_000 CSS px, trusted Rust intake
  height: number;                    // positive integer 1..1_000_000 CSS px, trusted Rust intake
  byteSize: number;                  // decoded raw byte length, 1..2_097_152
  data: string;                      // exact "data:image/svg+xml;base64,<base64 of raw source bytes>"
  // svg is ABSENT for rawSvg; normalized svg assets keep kind "svg", svg
  // artwork and data: "", never this kind.
}

interface ContentResource {          // local library, exchange v2, package assets
  sha256: string;
  kind: "rawSvg";
  mime: "image/svg+xml";
  name: string;
  width: number;                     // positive integer 1..1_000_000
  height: number;
  byteSize: number;                  // raw byte length
  data: string;                      // exact raw SVG data URL
  // svg absent
}
```

- **Hash and bytes:** SHA-256 covers the decoded raw SVG bytes, not the
  canonical `SvgArtwork`, not the base64 text and not any raster derivative.
  `byteSize` is the decoded raw length. `data` is the only raw storage channel
  (existing base64 data-URL field); no second field, filesystem reference or
  sidecar is introduced. Raw bytes are opaque data in JS/project storage: JS
  may base64-decode and hash them for content addressing and field validation,
  but never parses or renders the markup; only Rust parses and renders it.
- **Intrinsic size:** `width`/`height` are the rounded intrinsic CSS-pixel
  dimensions from `svg_inspect_raw` (usvg tree size at 96 DPI, 1…1,000,000);
  intake never trusts SVG markup in the WebView for these numbers. Default
  placed size is `0.75 pt` per CSS pixel clamped by the existing image-tool
  bounds (`IMAGE_TOOL_MIN_SIZE_PT`…`IMAGE_TOOL_MAX_SIZE_PT`), matching the
  96 DPI convention in `src/model/images.ts`.
- **Separation from normalized `svg`:** normalized assets keep `kind: "svg"`,
  `svg: SvgArtwork`, `data: ""` and their canonical JSON hash; `rawSvg` has
  `data` and no `svg`. Normalization strips a stray `svg` property from
  rawSvg with `repairedRawSvgAsset`; a normalized `svg` record carrying raw
  data is cleared with existing `repairedSvgAssetData` and never keeps raw
  markup. No implicit conversion between the two exists. The project-file
  serializer and validator are explicitly updated for this split in the Phase
  1 contract below; the state snapshot serializer (`src/state/snapshot.ts`) and
  the project-file serializer (`src/io/projectFile/serialize.ts`) are separate
  modules.
- **Tool payload:** no new `ToolType`. Existing `type: "svg"`, `mode: "copy"`
  accepts `payload.assetKind: "rawSvg"` with `assetHash` (raw hash),
  `widthPt`/`heightPt` and optional `opacity`/`rotation`; `assetKind` remains the
  discriminant between normalized `"svg"` and `"rawSvg"` resources. An
  `image`-type tool remains PNG/JPEG only; a `selection` tool item's
  `assetKind?: AssetKind` may be `"rawSvg"`. Validation updates the `svg`
  allowed-kind list to `["svg", "rawSvg"]` and requires the referenced
  `project.assets`/local resource to have the matching kind (a normalized svg
  asset referenced as rawSvg or vice versa reports `invalidToolResourceRef`;
  a missing hash reports `missingToolResource`; invalid references are
  preserved, never remapped or dropped).
- **Placed item:** placing a rawSvg tool creates an ordinary image item
  (`kind: "image"`, `image.mode: "annotation"`, `image.assetId` → project
  rawSvg asset). It is annotation-only like normalized SVG tools; there is no
  background mode and no new `ItemKind`. The item and any new project asset
  are written in one store mutation (one undo step); a local tool copy copies
  the resource into the project in that mutation; hidden/locked layer rules,
  layer opacity/order, rotation and item opacity follow the existing image
  item rules.
- **Exchange/package/local library:** `.gridscalr-tools` stays **format
  version 2** (no version bump): a `wireToolsAsset` for `rawSvg` carries
  `data` (the normalized `svg` branch stays `svg`), parsing
  `parseContentResource` decodes/hashes raw bytes and enforces decoded
  `byteSize` equality, and verification computes SHA-256 over decoded bytes.
  Old builds fail closed on the unknown kind (their strict parser returns
  null for the file/tool) rather than ignoring it. Packages embed rawSvg
  assets once in the project `assets` map; selected local sets remain v2
  files; existing 128 MiB/20 MB/20 MiB exchange caps, 100 MiB/50 MiB package
  warnings and 256 MB project cap are unchanged. The IndexedDB
  `gridscalr-toolchest` database stays version 1; its `assets` store keeps one
  record per `sha256` with `data`; local store 256 MiB/set 64 MiB budgets count
  `byteSize` (raw bytes) and refuse over-budget writes with the existing
  deterministic codes, never truncating. Dedup, GC and copy semantics are
  unchanged because they key on the content hash.
- **Project-file serialization and validation (Phase 1 fix):**
  `src/io/projectFile/serialize.ts` `sanitizeSvgAssets()` currently clears
  `data` for every asset with `mime === "image/svg+xml"`, which would erase
  rawSvg bytes on save; Phase 1 changes it to clear data only when
  `asset.kind !== "rawSvg"` (normalized/legacy SVG). RawSvg `data` is
  preserved verbatim in `serializeProject` and therefore in normal save, Save
  a copy, backups, conflict comparison and packages. `src/model/integrity.ts`
  `validateAsset()` currently raises `invalidSvgAssetData` for any SVG-mime
  asset with non-empty `data`, rejecting every valid rawSvg asset before save;
  Phase 1 splits the branch: normalized/legacy SVG (`kind !== "rawSvg"`) keeps
  requiring `data === ""` and `invalidSvgAssetData`; `kind: "rawSvg"` (with
  mime `image/svg+xml`) accepts non-empty rawSvg data and validates its fields
  through the rawSvg rules (`byteSize`, decoded base64 length, width/height
  range and exact data-URL prefix). Artwork absence is enforced by
  normalization, which strips a stray `svg` property with
  `repairedRawSvgAsset`, not by a `validateAsset` doctor case; a valid rawSvg
  asset passes `validateProject` with no error. The annotation-only
  `invalidSvgImageMode` warning explicitly covers rawSvg as well. A round-trip
  test in `tests/rawSvgStorage.test.ts` saves a rawSvg project through
  `serializeProject`, opens it through `parseProjectWithReport`, asserts the
  decoded raw bytes, hash, `byteSize`, name and dimensions survive byte for
  byte, and asserts `validateProject` returns no errors while normalized SVG
  data is still stripped.
- **Undo snapshots:** raw SVG payloads stay out of snapshots like PNG/JPEG
  `data` and normalized `svg`: the history serializer `src/state/snapshot.ts`
  clears `asset.data` during stringify (already kind-agnostic) and
  `SnapshotHistory` retains/restores it through the runtime `payloads` map by
  asset id. This is separate from the project-file serializer above; Phase 1
  corrects the restore branch so only normalized `kind: "svg"` (or legacy
  pre-31 SVG) restores `svg` artwork from `svgPayloads` (a rawSvg asset never
  reads artwork), keeps rawSvg data restored from `payloads`, and adds a
  regression test that raw SVG data is absent from undo snapshot text but
  restored on undo/redo; the runtime map is pruned with the asset as before.
- **Migration/load report/doctor (disjoint split):** deterministic 32 → 33
  migration adds nothing and counts/ignores pre-33-only raw data:
  `droppedSchema33RawSvgAsset` (asset with `kind: "rawSvg"` removed),
  `droppedSchema33RawSvgData` (`data` removed from a non-rawSvg
  `image/svg+xml` asset), `droppedSchema33RawSvgTool` (resource tool/selection
  referencing `assetKind: "rawSvg"` removed). Post-33 normalization has an
  exact repair/drop side with counted load-report codes, and the doctor only
  reports values that survive normalization:
  - **normalized/repaired/dropped by normalization** (`assets.ts`): a
    `rawSvg` entry with no valid `AssetMime` is dropped with
    `droppedRawSvgAsset`; a `rawSvg` entry with valid-but-wrong mime is
    preserved for the doctor's existing `invalidAssetKind`: a stray `svg`
    property is stripped and a non-string `data` is cleared with
    `repairedRawSvgAsset`, missing or non-finite dimensions become 0, and the
    rawSvg data-URL/size drop rules remain scoped to mime `image/svg+xml`; for
    `kind: "rawSvg"` with mime `image/svg+xml`, a stray `svg` property is
    stripped with `repairedRawSvgAsset`, a `data` value that is not a non-empty string
    starting exactly `data:image/svg+xml;base64,` drops the asset with
    `droppedRawSvgAssetData`, and a missing/non-number/non-finite/non-positive
    width or height drops the asset with `droppedRawSvgAssetSize`. Positive
    finite width/height are rounded as for other assets and preserved even if
    the rounded result is 0 or over 1,000,000; `byteSize` non-number/non-finite/
    negative becomes 0 (existing asset coercion, reported by the doctor as 0);
    a non-string `sha256` is omitted (existing `missingAssetHash` warning) and
    a malformed string is preserved (`invalidAssetHash`); name trimming/
    defaulting is the existing shared asset rule. Normalized `kind: "svg"` /
    legacy SVG normalization stays unchanged (requires artwork, clears data
    with `repairedSvgAssetData`).
  - **preserved for the doctor** (`schema31Integrity.ts`/`schema33Integrity.ts`
    and `integrity.ts`): `invalidRawSvgAsset` is reported only for a rawSvg
    asset that survived normalization and still has a preserved invalid
    payload or field — a data URL text length over
    `RAW_SVG_DATA_URL_MAX_CHARS`, non-standard/invalid base64 decoding, decoded
    byte length outside 1…2,097,152, decoded byte length not equal to
    `byteSize` (including the normalized 0), or rounded width/height outside
    integers 1…1,000,000. Existing `invalidAssetKind`/`invalidAssetMime`/
    `invalidAssetHash`/`duplicateAssetHash`/`missingAssetHash` cover kind/mime/
    hash; `missingToolResource`/`invalidToolResourceRef` cover tool resource
    references preserving invalid values. There is **no** doctor case for a
    stray `svg` property (stripped with `repairedRawSvgAsset`), a non-data URL/
    empty data (dropped with `droppedRawSvgAssetData`), or a non-numeric/
    non-positive width/height type (dropped with `droppedRawSvgAssetSize`):
    those can no longer reach the doctor from a loaded file. Invalid hash/size
    values are preserved and reported, never silently remapped, dropped or
    black-rendered. Schema 33 adds `fixtures/legacy/schema-33.gridscalr`,
    extends the migration corpus to 1–33, round-trip/determinism/invariant
    tests, and updates `docs/project-file.md`, the schema-freeze lines in
    AGENTS/README/roadmap and the schema marker tests
    (`tests/robustness/schemaFreeze.test.ts`). Local
    library/exchange/package normalization and `tests/fuzz.test.ts` get rawSvg
    cases; Phase 1 also amends the ADR 0019/0020 "raw markup is never stored"
    wording to state this explicit schema 33 exception (raw bytes never reach
    DOM/WebView; only the native renderer consumes them).

Storage/undo/normalization and `image/svg+xml` branch audit (Phase 1): every
branch that distinguishes normalized vector SVG from raw fallback is checked:

- `io/projectFile/serialize.ts` — preserve rawSvg data; clear data only for
  normalized/legacy SVG (`kind !== "rawSvg"`). (The state snapshot serializer
  `src/state/snapshot.ts` is separate and already detaches `asset.data` for all
  assets.)
- `model/integrity.ts` — `validateAsset` accepts rawSvg non-empty data and
  fields; `invalidSvgAssetData` applies only to non-rawSvg SVG; rawSvg
  width/height/data validation reports preserved invalid values as
  `invalidRawSvgAsset`; annotation-only warning covers rawSvg.
- `io/projectFile/assets.ts`, `parse.ts` — normalization split and migration
  codes above.
- `state/snapshot.ts` — already detaches any `asset.data` during history
  stringify; rawSvg data omitted; comment/test updated; no behavior change.
- `state/snapshotHistory.ts` — restore `svg` artwork only when
  `asset.kind !== "rawSvg"`; rawSvg data restored from the `payloads` map;
  register/prune unchanged; test.
- `model/schema31Integrity.ts` (or new `schema33Integrity.ts`) — kind/mime
  pairing accepts rawSvg/image/svg+xml; `svg` tool allowed resource kinds
  `["svg", "rawSvg"]`; preserved-only `invalidRawSvgAsset`; rawSvg artwork
  absence is normalizer-guaranteed and not a doctor case.
- `model/images.ts` — annotation-only SVG predicate explicitly includes
  rawSvg by kind/mime; callers do not treat rawSvg as normalized artwork.
- `features/toolChest/io/resourceHash.ts` — `resourceContentBytes`/
  `assetContentBytes` decode the rawSvg data URL to raw bytes for hashing;
  `parseContentResource` enforces rawSvg prefix, no `svg` field and decoded
  `byteSize`; `contentResourceFromAsset`/`imageAssetFromResource` preserve
  `data` and omit `svg`; hash verification covers decoded raw bytes.
- `features/toolChest/io/toolsFileTypes.ts`, `toolsFileV2.ts` — wire/parse
  rawSvg `data` in exchange v2; manifest/hash checks over raw bytes; v1/v2
  format version stays 2 and old builds fail closed on the unknown kind.
- `features/toolChest/model/resources.ts`, `validate.ts` — include rawSvg in
  `resourceFromImageAsset`; resource references allow rawSvg only for
  `svg`-type tools and selection item resources; dedup/GC/budgets use hash and
  raw `byteSize`.
- `features/toolChest/model/rawSvgTool.ts` — pure rawSvg resource reference,
  default size and item-payload helpers; `svgTool.ts` normalized helpers
  (`svgArtworkFromAsset`, `svgResourceFromAsset`, `isUsableSvgResource`,
  payload builders) accept only `kind: "svg"` and reject rawSvg so it never
  enters `SvgScene`, `svgMarkup`, normalized thumbnails or vector export.
- `features/toolChest/model/selectionTool.ts`, `selectionPlacement.ts`,
  `selectionResources.ts`, `model/homeResources.ts` — distinguish rawSvg
  from normalized SVG; generic resource lookup/copy matches raw bytes/hash;
  normalized-vector checks remain kind `"svg"` only. `imageTool.ts`/
  `imageTools.ts` keep rejecting all SVG-mime/rawSvg assets (image tools stay
  PNG/JPEG per schema 31); `svgTools.ts` save-as-tool predicates no longer
  treat rawSvg as normalized artwork (Phase 4 supplies the rawSvg save-as-tool
  flow). `svgMarkup.ts`, `svgScene.ts`, `canvas/items/svgArtwork.ts`,
  `pdf/export/items/svgArtwork.ts`, `svgThumbnails.ts` and `ui/svgPreview.ts`
  accept only normalized artwork and never rawSvg.
- `features/projectPackage/portable.ts`, `toolSets.ts` — reuse
  `serializeProject` (preserving raw data); package resource estimates and
  checksums count raw `byteSize`; no format change.
- `io/platform.ts` — file picker only; never renders SVG.

Phase 1 module/test map (pure model/IO, no UI or Rust command yet; files
target 300/hard cap 400; no new legacy exception):

```text
src/model/assets.ts                  extend AssetKind with "rawSvg" and kind/mime pairing helpers
src/model/rawSvg.ts                  schema/limit constants, rawSvg guards, renderer version string
src/model/integrity.ts               validateAsset split: rawSvg accepts data/fields; invalidSvgAssetData only normalized SVG
src/model/schema31Integrity.ts       extend asset/tool validation or split schema33Integrity.ts (same rules)
src/io/projectFile/schema33.ts       deterministic 32 -> 33 migration (adds nothing, counts pre-33 raw data)
src/io/projectFile/assets.ts         rawSvg normalization split, repaired/dropped report codes
src/io/projectFile/serialize.ts      preserve rawSvg data; strip data only for normalized SVG
src/io/projectFile/parse.ts          run schema 33 migration, include new load-report codes
src/state/snapshotHistory.ts         restore svg artwork only for normalized svg; rawSvg data uses data map
src/features/toolChest/model/rawSvgTool.ts   pure rawSvg resource ref/default size/from-item helpers
src/features/toolChest/model/resources.ts, validate.ts, svgTool.ts, selectionTool.ts,
  selectionPlacement.ts, imageTool.ts  allow rawSvg only where a resource kind is valid; normalized helpers reject rawSvg
src/features/toolChest/io/resourceHash.ts, toolsFileTypes.ts, toolsFileV2.ts
  decode/hash/wire rawSvg data URLs; exchange v2 unchanged; byteSize from decoded raw bytes
src/features/toolChest/io/resourceStore.ts, localLibrary.ts, model/homeResources.ts
  reuse generic resource storage/budgets; rawSvg data in IndexedDB assets store
src/features/projectPackage/toolSets.ts  unchanged budgets/warnings; verify resource estimate includes rawSvg bytes
scripts/make-legacy-fixtures.mjs, fixtures/legacy/schema-33.gridscalr
tests/robustness/migrations.test.ts (1–33 corpus), tests/schema33.test.ts, tests/rawSvgStorage.test.ts
  (serialize preserve/round-trip save/open raw bytes, validation acceptance, snapshot omission/restore,
  normalization/doctor disjoint codes), tests/schema31.test.ts (validated SVG data still stripped),
tests/toolChestExchangeV2.test.ts, tests/toolChestStorage.test.ts, tests/toolChestPackageResources.test.ts,
tests/storeSnapshot.test.ts, tests/fuzz.test.ts
docs/project-file.md, docs/architecture.md, docs/roadmap.md, AGENTS.md, README.md schema markers,
docs/adr/0019-tool-chest-resources-schema-31.md, docs/adr/0020-svg-sanitizer-and-rendering.md
```

No open security or architecture question remains for Phases 1–4; the exact
types, limits, codes, command signatures, module boundaries and user-visible
error/confirmation behavior are fixed above and may be implemented without
weakening the boundary.

### 5. Cache, zoom/gesture and PDF strategy (Phase 3, [#614](https://github.com/MajorJohnDoe/gridscalr/issues/614))

#### Buckets, keys and cache

- **Render buckets:** longest side in `{256, 512, 1024, 2048, 4096}`;
  `RAW_SVG_PREVIEW_BUCKET = 256`; `4096` is the hard cap. A display request
  passes a square target box `bucket × bucket`; the command preserves SVG
  intrinsic aspect and fits the SVG inside the box. The smallest bucket `B`
  is chosen so the fitted intrinsic-aspect output covers both placed pixel
  axes for a possibly stretched placement:
  `B >= max(widthPt × zoom × dpr × max(iw, ih) / iw, heightPt × zoom × dpr ×
  max(iw, ih) / ih)` where `iw`/`ih` are the trusted intrinsic dimensions
  (capped at 4096). A square intrinsic therefore reduces to the longest
  placed side; the intrinsic factor prevents one-axis edge-handle stretching
  from under-sampling the shorter axis. No arbitrary interactive sizes are
  sent.
- **In-memory raster cache:** LRU map keyed
  `${sha256}|${targetWidth}x${targetHeight}|${defaultColor}|${RAW_SVG_RENDERER_VERSION}`
  holding decoded `ImageBitmap`/canvas and accounted RGBA bytes `w * h * 4`;
  `defaultColor` is the lowercase `#rrggbb` paint default supplied to the
  render (so changing an item/layer colour produces a distinct entry). Budget
  **128 MiB** (`RAW_SVG_RASTER_CACHE_BYTES`, equal to the tile/display-level
  caches), single-entry maximum 64 MiB (16 MP × 4); evict least-recently-used
  entries, never the entry currently drawn/requested (lookups and cache hits
  mark the touched entry as protected for the next insertion), close evicted
  `ImageBitmap`s. A decode-less success stays usable for exact export bytes
  but is skipped by display lookup so the next draw retries the display
  render. The cache is session-only and never persisted: project,
  local library, exchange and package store only raw bytes. A 256 preview
  (0.25 MiB), 512 (1 MiB), 1024 (4 MiB), 2048 (16 MiB) and one 4096 (64 MiB)
  fit together (~85 MiB), so one asset's ladder for one colour survives
  eviction.
- **Persistent thumbnails:** reuse the existing evictable **32 MiB** thumbnail
  cache. `ThumbnailRecord` gains optional `renderer?: string`; raw SVG
  thumbnails are a 96 px PNG data URL derived from a 256 px preview rendered
  with the existing preview default `#7aa2f7`, stored under the asset hash with
  the current renderer string (the fixed preview colour is part of the
  thumbnail's cache definition). A missing or mismatched `renderer` is treated
  as a cache miss and regenerated; existing PNG/JPEG/sanitized-SVG records
  without it stay valid. No IndexedDB schema bump is required (extra record
  field only).
- **Preview + underlay + sharp render:** when a raw item is first visible,
  request the 256 bucket immediately with the item's resolved colour
  (`resolveItemColor(item)`/`ItemRenderContext.color`, the layer default where
  the caller uses it) and draw any cached preview scaled into the item
  rectangle; asynchronously request the smallest sharp bucket for the current
  view with the same `defaultColor` and replace the preview when it arrives.
  Keep the lower cached bucket as underlay while sharp renders. Schedule
  display work per placement identity with exact target buckets (at most one
  active backend render globally; coalesce identical cache keys and let
  different placements of one asset/colour hold independent sharp buckets).
  Releasing a placement's intent when its target changes cancels only that
  placement's superseded pending or in-flight target when no other placement
  still wants it; a colour change releases the old colour's preview and sharp
  intent (keyed across colour groups) so old-colour responses are discarded
  without caching or notices. A sharp cache hit releases that placement's
  superseded intents without cancelling unrelated placements. Only visible
  items with visible layers request rasters. During pan/zoom/rotate gestures, reuse
  the current raster through the canvas transform and the existing
  `gestureRender` content raster (no new render during a gesture); schedule
  the sharp bucket after the gesture settles with a short debounce (≈120 ms).
  Cache hits redraw immediately.
- **Timeout/error surfacing:** controller timeout 15 s per request, starting
  when the request acquires the single-flight render slot and is issued to the
  native command, not while queued (queued distinct renders wait for earlier
  work and each gets its own fresh 15 s window once dispatched). A timeout or
  structured command error marks the asset/bucket failed for that view; a new
  explicit selection retries failed buckets and a page change invalidates the
  display epoch in production `CanvasView` wiring (`canvas/rawSvgBridge.ts`),
  while repeated draws of the same view do not retry automatically. It keeps
  the preview/underlay or draws a neutral dashed outline (scaled by item
  opacity) and surfaces the localized `svgRenderTimeout`/mapped `error.svg*`
  reason in a non-blocking status/notice; it never renders black, never
  substitutes a browser SVG engine and never blocks the UI thread. Hidden
  layers/items, zero-opacity layers and (for PNG view export) offscreen items
  under the canvas viewport bounds never request or draw; locked items remain
  visible and exportable; layer visibility/locking precedence is the existing
  rule.
- **Canvas/PNG adapter:** `src/canvas/items/rawSvg.ts` draws only the cached
  raster `ImageBitmap` (or neutral dashed outline) with the existing item
  rotation/opacity/layer rules; `src/canvas/items/images.ts` branches to it for
  `asset.kind === "rawSvg"` before both the normalized-SVG and PNG/JPEG
  branches and passes `resolveItemColor(item)` (`ItemRenderContext.color`,
  matching normalized SVG rendering) as `defaultColor`. `ItemRenderContext`
  gets a raw-raster callback supplied by `CanvasView` wiring;
  `CanvasView.imageElement` explicitly refuses `rawSvg` assets so no `new
  Image()`/`asset.data` path can consume raw markup. Draft ghosts for a raw
  tool use the cached/preview raster rendered with the armed layer/default
  colour (`#7aa2f7` fallback) or a dashed outline, never a raw data URL in
  `new Image().src`.
- **PNG composition:** uses the same canvas item adapter; before capture the
  export flow awaits/requests the required visible raw buckets inside the
  current viewport bounds (same culling as the canvas draw), verifies each
  rendered group still holds a decoded bitmap in the cache and fails
  explicitly with a localized reason if a raster cannot be produced, was
  evicted or decoded without a bitmap rather than exporting a placeholder.

#### PDF export raster policy

Raw fallback is **always raster in PDF**, never vector, and this is stated in
the export UI and user documentation. During `embedImages`/`pdfExport`:

- for every visible rawSvg image item on a selected page and selected layer,
  compute its placed rectangle in PDF points (same corner geometry, rotation,
  opacity and visibility rules as image items); start from the 300 DPI placed
  pixel box `ceil(widthPt / 72 * 300)` × `ceil(heightPt / 72 * 300)` and, for
  an intrinsic SVG size `iw × ih`, choose the target box proportional to that
  intrinsic aspect at uniform scale
  `max(placedPixelW / iw, placedPixelH / ih)` so both placed axes are covered
  even when an image item was stretched on one axis; then fit it into the hard
  caps (side ≤ 4096, pixels ≤ 16,777,216) by uniform scaling (effective DPI is
  lower when a large item hits a cap);
- request `svg_render_raw` for each unique
  `(sha256, targetW, targetH, defaultColor)` through the same controller
  (reusing an exact cached entry when present, otherwise async render at export
  time), with `defaultColor = resolveItemColor(item)` exactly as normalized
  SVG export uses, convert the returned PNG bytes to an embedding source
  (existing pdf-lib `embedPng` accepts PNG bytes/data URL) and draw it at the
  item rectangle with existing layer/item opacity and rotation; layer
  visibility/lock precedence and hidden-item exclusion are unchanged;
- if any required raw raster fails, times out or the Tauri command is absent
  (browser fallback), **fail the export** with a localized error naming the
  affected item count/file (never omit silently and never emit black). The
  drawing PDF/package/quantity reports otherwise keep existing behavior; no
  raw SVG markup ever enters the PDF as text/content/vector operators.
- Browser fallback cannot render raw SVG items at all: canvas shows the
  desktop-only placeholder/dashed outline; placing/creating raw assets is
  disabled; PNG/PDF export refuses when visible raw items exist with an
  explicit desktop-only message; existing normalized vector SVGs and ordinary
  images continue to work.

#### Renderer-version effect and reproducibility

Existing schema 31/32 projects are unaffected; schema 33 adds only optional raw
resources. Upgrading `resvg`/`usvg`/fonts can change anti-aliasing, filter or
glyph pixels because rasters are derived at request/export time, never stored
in the project, exchange, package or local library. The exact crate versions
are pinned in `Cargo.lock`; `RAW_SVG_RENDERER_VERSION` in `src/model/rawSvg.ts`
and `src-tauri/src/svg_raster.rs` is bumped together whenever a renderer crate
or font bundle changes, and a cross-language test pins the equality. Same app
build + same input bytes + same target + same `defaultColor` + same bundled
font data produces identical RGBA/PNG output on the same platform/CPU (verified
repeatedly in the benchmark); bit-identical output across platforms, CPU
feature sets (SIMD) or
renderer versions is not promised, and tests compare pixel hashes within a
build or with a documented tolerance. Persistent thumbnails carry the renderer
string and stale ones are regenerated; in-memory rasters die with the session.
An upgrade re-runs `cargo audit`, license/notice review, security tests and the
benchmark matrix, and never requires a project migration.

### 6. Tauri API and implementation contracts (Phases 2–4)

#### Phase 2 — native command module ([#613](https://github.com/MajorJohnDoe/gridscalr/issues/613))

Cargo/README/notices: add the pinned `resvg` dependency
(`default-features = false, features = ["fontdb", "raster-images"]`) and
declare `svgtypes = "0.16.2"`, `simplecss = "0.2.2"` and
`imagesize = "0.15.0"` as direct dependencies (they arrive with the renderer
graph rather than the pre-existing 455-package app lock; the lock resolves
455 → 497 entries, +42) for the Rust paint pre-pass and image-header guard,
and raise `rust-version`/README to 1.89.0 in the same change.
In `src-tauri/Cargo.toml`, change `[profile.release]` from `panic = "abort"`
to `panic = "unwind"` so renderer panics become catchable structured errors
(measured +123,280 bytes on the full probe; §2). Vendor the four OFL-1.1 2.1.5
TTF files and `LICENSE` under `src-tauri/assets/fonts/`; update
`THIRD_PARTY_NOTICES.md` (renderer crates, BSD-3 tiny-skia notice, OFL font
entry and correct the existing pdfjs-dist Liberation 1.07.4 row). No new
CSS/CSP/capability or npm dependency.

Module map (Rust files target ≤ 300 lines, hard cap 400; no new legacy
exception; tests split so every `.rs` stays within budget):

```text
src-tauri/src/svg_raw_guard.rs       limits, data URL/base64/sha gate, prolog/DOCTYPE/entity gate,
                                     XML document walk (script/foreignObject/events/external refs/
                                     CSS url/@import/filter primitives/depth), error codes
src-tauri/src/svg_raw_paint.rs       Rust-only raw XML paint pre-pass: default_color validation,
                                     presentation defaults for omitted fill/color/stop/flood/lighting,
                                     invalid paint declaration rewriting via roxmltree/svgtypes/simplecss,
                                     rewritten-XML byte cap; no DOM
src-tauri/src/svg_raw_guard_href.rs  local paint-server href chain depth/traversal/cycle/duplicate-ID bound
src-tauri/src/svg_raw_limits.rs      resolved usvg tree guard via public API: node/image counts and
                                     pixels, filter work units + layer area, isolation depth/work,
                                     pattern tile/work/nesting, intrinsic-size helper
src-tauri/src/svg_raster.rs          bundled fontdb, usvg Options/Resolvers (PNG/JPEG inline data images
                                     only, external resolver None), paint pre-pass -> parse -> resolved
                                     guard -> render/PNG, catch_unwind/JoinError -> svgRenderFailed,
                                     svg_inspect_raw + svg_render_raw commands, single-flight mutex,
                                     renderer version constant
src-tauri/src/svg_raw_guard_tests.rs synthetic inline-SVG guard/limit/rejection tests (data URL,
                                     XML/depth/entities, external refs, images contexts, filters)
src-tauri/src/svg_raw_paint_tests.rs paint default/invalid/explicit-black/missing-url/gradient, rewrite cap
src-tauri/src/svg_raw_limits_tests.rs resolved limit fixtures, valid local use rendering, inspect max-fit/rewrite cap,
                                     PNG byte-cap boundary, panic containment
src-tauri/src/svg_raster_tests.rs    synthetic inline-SVG render/font/.notdef/image/determinism/output-cap
                                     tests, release-profile check (no panic="abort")
src-tauri/assets/fonts/LiberationSans-{Regular,Bold,Italic,BoldItalic}.ttf + LICENSE (OFL-1.1)
src-tauri/src/lib.rs                 mod declarations and generate_handler registration (wiring only)
src/io/platformError.ts              map svg* codes to localized error keys
src/i18n/locales/en.json, sv.json    error.svg* strings (English source + Swedish)
tests/rawSvgLimits.test.ts           pins src/model/rawSvg.ts constants against Rust source constants
```

Exact commands (Tauri 2 default camelCase JS arguments):

```rust
#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RawSvgInfo {
    pub width: u32,      // rounded intrinsic CSS px, 1..=1_000_000
    pub height: u32,
    pub renderer: String, // RAW_SVG_RENDERER_VERSION
}

/// Validates the guard and returns trusted intrinsic size; never allocates a pixmap.
#[tauri::command]
pub async fn svg_inspect_raw(data: String, sha256: String) -> Result<RawSvgInfo, CommandError>;

/// Renders to PNG bytes returned as a binary Tauri Response (no base64/JSON bloat).
#[tauri::command]
pub async fn svg_render_raw(
    data: String,
    sha256: String,
    target_width: u32,
    target_height: u32,
    default_color: String,
) -> Result<tauri::ipc::Response, CommandError>;
```

`default_color` is the resolved item/layer `#rrggbb` paint default applied by
the Rust pre-pass (§2 steps 6–7); it is not persisted and `svg_inspect_raw`
takes none. JS invokes them through `@tauri-apps/api/core` `invoke` as
`invoke<RawSvgInfo>("svg_inspect_raw", { data, sha256 })` and
`invoke<ArrayBuffer>("svg_render_raw", { data, sha256, targetWidth,
targetHeight, defaultColor })`, handling `ArrayBuffer`/`ArrayBufferView` as
`readFileBytes` already does; the PNG response is wrapped in a `Blob` and
decoded with `createImageBitmap` (never assigned to an SVG/DOM element). Both
commands are `async`, run CPU work in `tauri::async_runtime::spawn_blocking`,
and `svg_render_raw` acquires the process-wide render mutex inside the blocking
task; the parse/render/encode work is wrapped in
`std::panic::catch_unwind(AssertUnwindSafe(...))` and both a caught panic and a
`JoinError` map to structured `svgRenderFailed` in release too.
`svg_raster.rs` holds exactly two commands (the default cap in
`rust-commands.json` is 2; no cap exception is added). Every new `.rs` file is
declared from `lib.rs` or its parent so `check:modules` passes. The command
never takes a path; tests call the shared guard/paint/limit/render functions
directly and cover: all error codes, `<!ENTITY`/DOCTYPE, external file/network/
feImage references never read, script/foreignObject/event rejection, data-
image dimension/count/aggregate-pixel cap and cloneable-container/`<use>`
rejection, node/depth/filter/rejected-`feTurbulence`/convolve-order/filter-
layer/isolation/pattern caps, defaultColor validation, omitted/invalid paint
resolving to `defaultColor`, authored black/`currentColor`/gradient preserved
and missing local `url(#id)` transparent, `svg_inspect_raw` running the
resolved guards at the 4096 max fit, valid local `<use>`/`<symbol>` rendering,
inspect rewritten-XML cap, PNG byte-cap boundary, font fallback and
deterministic `.notdef` behavior, target/PNG/rewritten-XML caps, hash mismatch,
inspect dimensions, deterministic pixel hash, panic containment returning
`svgRenderFailed` while
the process continues, absence of `panic = "abort"` in the release profile,
and synthetic fuzz/mutation input without panic. Browser fallback has no
command wrapper behavior in this phase.

#### Phase 3 — cache, canvas, PNG and PDF pipeline ([#614](https://github.com/MajorJohnDoe/gridscalr/issues/614))

Module map (new feature uses the ADR 0013 standard: `index.ts` public surface,
pure model, controller, IO; files target 300, hard cap 400; no business logic
in `App.ts`/`CanvasView.ts`; `src/model` never imports a feature):

```text
src/features/rawSvgRaster/index.ts       public surface: controller, scheduler, cache, model constants/types,
                                         IPC wrappers, render planning/preparation, notices; no draw adapter
                                         (src/canvas/items/rawSvg.ts imports this index and is not re-exported
                                         here, avoiding an index↔canvas import cycle)
src/features/rawSvgRaster/model.ts       pure intrinsic-aspect buckets/target boxes, extreme-value saturation,
                                         lowercase defaultColor validation, cache key/LRU keep plan,
                                         PDF intrinsic-aspect DPI/cap sizing, cached source guards
src/features/rawSvgRaster/png.ts         PNG signature/IHDR validation against bytes, side, pixel and target caps
src/features/rawSvgRaster/cache.ts       128 MiB LRU bitmap/PNG cache with current-entry retention and
                                         bitmap close on eviction; null-bitmap display skip
src/features/rawSvgRaster/ipc.ts         Tauri invoke wrappers (passing defaultColor), ArrayBuffer ->
                                         Blob/Uint8Array, structured error normalization, browser
                                         unsupported result
src/features/rawSvgRaster/failures.ts    retryable failure marks, notice fan-out and explicit retry state
src/features/rawSvgRaster/controller.ts  in-memory 128 MiB LRU bitmap cache keyed by defaultColor,
                                         preview/sharp scheduling, gesture reuse, stale colour/preview
                                         release, 15 s dispatch-slot timeout, settle scheduling,
                                         export/PNG preparation
src/features/rawSvgRaster/scheduler.ts   one active backend render, durable export waiters, coalesced
                                         cache keys, cancelable display jobs, timeout execution
src/features/rawSvgRaster/pendingSharp.ts per-placement sharp timers and preview demand keyed across
                                         colour groups; stale-target and stale-colour cancellation
src/features/rawSvgRaster/jobExecution.ts one timed render with PNG/decode validation and stale discard
src/features/rawSvgRaster/groups.ts      shared PNG/PDF item validation, grouping and failure aggregation
src/features/rawSvgRaster/items.ts       visible raw item scan: hidden/zero-opacity layers and items,
                                         optional viewport culling, lock rules
src/features/rawSvgRaster/prepare.ts     PNG view-export bucket preparation, viewport culling and
                                         cache/bitmap verification
src/features/rawSvgRaster/messages.ts    localized raw SVG failure reasons and export failure text
src/features/rawSvgRaster/notices.ts     non-blocking render-failure notice subscription
src/canvas/items/rawSvg.ts               canvas/PNG adapter: cached bitmap or neutral dashed outline
                                         scaled by item opacity; receives resolved defaultColor; no DOM SVG APIs/raw data URL
src/canvas/rawSvgBridge.ts               CanvasView wiring: viewport bounds, render lookup callback and
                                         selection-retry/page-invalidate store hook
src/canvas/items/images.ts, context.ts   rawSvg branch before SVG/image; raw-raster context callback
                                         carrying resolveItemColor(item)/context.color
src/canvas/CanvasView.ts                 wiring only: supplies callback; imageElement refuses rawSvg
src/pdf/export/images.ts, items/dispatch.ts  rawSvg 300 DPI-capped intrinsic-aspect raster embedding with
                                         defaultColor = resolveItemColor(item); vector branch skips rawSvg
src/features/toolChest/model/libraryPort.ts, io/thumbnailCache.ts  optional ThumbnailRecord.renderer
src/features/toolChest/io/rawSvgThumbnails.ts  96 px PNG thumbnail from 256 px preview (fixed preview
                                         default colour #7aa2f7), renderer-keyed cache
tests/rawSvgRasterModel.test.ts          intrinsic-aspect buckets/targets, extreme values, LRU keep,
                                         keys incl defaultColor/PDF sizing, source cache/PNG validation
tests/rawSvgRasterController.test.ts     fake IPC/timers: preview+sharp, defaultColor propagation and
                                         stale colour discard, coalescing, cache-hit intent drop,
                                         null-bitmap retry, queued timeout start, LRU close, browser
                                         unsupported, cache hit
tests/rawSvgCanvasPdf.test.ts            rawSvg never reaches imageElement/new Image/DOM; canvas fallback
                                         outline opacity and resolveItemColor default; PDF embed/caps/failure
                                         with defaultColor; viewport-culled PNG preparation and eviction/
                                         null-bitmap failure; store retry/invalidate wiring; undo omission
tests/rawSvgTrustBoundary.test.ts        static sink scan of raw SVG modules (no DOMParser/Image/
                                         createObjectURL/object/iframe/eval/non-icon innerHTML)
```


Phase 3 wires `embedImages` and `dispatch` so `asset.kind === "rawSvg"` never
takes the normalized-vector `image/svg+xml` branch; hidden/locked layer rules
match the canvas; PDF/PNG paths are tested with synthetic raw assets and fake
command results plus Rust command integration where available. It adds no new
Rust command and no new dependency.

Exported Phase 3 seams (actual public names/signatures; `index.ts` also
re-exports the constants, PNG validator and cache/scheduler types listed in its
module map):

```ts
// src/features/rawSvgRaster (index.ts)
export interface RawSvgAssetSource { sha256: string; data: string; width: number; height: number }
export interface RawSvgRasterLookupInput {
  sha256: string; data: string; width: number; height: number;
  widthPt: number; heightPt: number; color: string; placementKey: string;
}
export interface RawSvgDisplayLookupRequest extends RawSvgRasterLookupInput {
  zoom: number; dpr: number; gesture: boolean; onReady?: () => void;
}
export interface RawSvgRenderRequest {
  sha256: string; data: string; width: number; height: number;
  targetWidth: number; targetHeight: number; color: string;
}
export interface RawSvgRasterEntry {
  key: string; sha256: string; targetWidth: number; targetHeight: number;
  defaultColor: string; renderer: string; width: number; height: number;
  bytes: number; bitmap: RawSvgRasterBitmap | null; png: Uint8Array; lastUsed: number;
}
export type RawSvgRenderOutcome =
  | { ok: true; entry: RawSvgRasterEntry }
  | { ok: false; failure: RawSvgRasterFailure };
export interface RawSvgRasterClient {
  available(): boolean;
  render(request: RawSvgRenderIpcRequest): Promise<Uint8Array>;
}
export class RawSvgRasterController {
  lookupDisplay(request: RawSvgDisplayLookupRequest): RawSvgRasterBitmap | null;
  renderRaster(request: RawSvgRenderRequest): Promise<RawSvgRenderOutcome>;
  setGestureActive(owner: object, active: boolean): void;
  isGestureActive(): boolean;
  clear(): void; invalidateView(): void; retryRaster(sha256?: string): void;
  stats(): RawSvgRasterStats; peek(key: string): RawSvgRasterEntry | null;
  subscribeNotices(listener: (notice: RawSvgNotice) => void): () => void;
}
export const rawSvgRasterController: RawSvgRasterController;
export function displayRasterTarget(input: RawSvgDisplayInput): RawSvgDisplayTarget;
export function exportRasterTarget(widthPt: number, heightPt: number,
  dpi?: number, intrinsic?: RawSvgIntrinsicSize): RawSvgRasterTarget;
export function rawSvgAssetSource(asset: ImageAsset | null | undefined): RawSvgAssetSource | null;
export function rawSvgSourceFromFields(input: { sha256: unknown; data: unknown;
  width: unknown; height: unknown }): RawSvgAssetSource | null;
export function collectVisibleRawSvgItems(project: Project | null | undefined,
  scan: RawSvgProjectScan): RawSvgProjectItem[];
export function planRawSvgRenderGroups(items: readonly RawSvgProjectItem[],
  targetFor: (entry: RawSvgProjectItem, source: RawSvgAssetSource) => RawSvgRasterTarget): RawSvgRenderPlan;
export async function renderRawSvgGroups(groups: readonly RawSvgRenderGroup[],
  renderer: RawSvgGroupRenderer): Promise<{ rendered: RawSvgRenderedGroup[]; failures: RawSvgExportFailure[] }>;
export async function prepareRawSvgPageRasters(project: Project | null, pageId: string | null,
  view: RawSvgPageView, controller?: Pick<RawSvgRasterController, "renderRaster" | "peek">): Promise<void>;
// IPC (index.ts; renderRawSvgPng is the ipc.ts invoke helper behind the default client)
export interface RawSvgInspectOptions { timeoutMs?: number; client?: RawSvgInspectClient }
export function inspectRawSvgInfo(data: string, sha256: string): Promise<RawSvgInfo>;
export async function inspectRawSvg(data: string, sha256: string,
  options?: RawSvgInspectOptions): Promise<RawSvgInspectOutcome>;
export const defaultRawSvgInspectClient: RawSvgInspectClient;
export const defaultRawSvgRasterClient: RawSvgRasterClient;
export function rawSvgRendererAvailable(): boolean;
// Thumbnail seam (src/features/toolChest/io/rawSvgThumbnails.ts)
export type RawSvgThumbnailRender = (resource: ContentResource) => Promise<CanvasImageSource | null>;
export interface RawSvgThumbnailOptions { cache?: ThumbnailCachePort; render?: RawSvgThumbnailRender;
  generate?: (resource: ContentResource) => Promise<string | null>; now?: () => string; renderer?: string }
export async function generateRawSvgThumbnail(resource: ContentResource,
  options?: { render?: RawSvgThumbnailRender }): Promise<string | null>;
export async function cachedRawSvgThumbnail(resource: ContentResource,
  options?: RawSvgThumbnailOptions): Promise<string | null>;
```

#### Phase 4 — explicit Tool Chest fallback UX and docs ([#615](https://github.com/MajorJohnDoe/gridscalr/issues/615))

UX contract:

- The strict sanitizer remains the first step for every picked/dropped `.svg`.
  Supported files follow the existing normalized-vector flow unchanged. Only a
  file that returns `{ ok: false, code }` exposes an explicit, per-file
  **Use raw raster fallback…** action; nothing is automatic, and no file is
  converted in the background.
- In the browser fallback that action is disabled with a visible localized
  explanation that the native renderer is desktop-only; supported vector SVGs
  still work. There is no browser SVG engine alternative and no `<img>`/DOM
  preview of raw source.
- On desktop, choosing the action opens a confirmation dialog naming the file
  and stating: the original SVG source bytes will be stored in the project or
  computer library (content-addressed, up to 2 MiB); rendering uses the
  desktop app's bundled font and native renderer only; omitted or invalid SVG
  paints fall back to the item/layer colour (authored paints including black
  are kept); scripts, `foreignObject`, external references and
  unsupported/over-limit constructs (including `feTurbulence`, oversized
  filters/patterns/isolation and embedded-image cloning) are rejected; the
  result is raster at quantized sizes, PDF export embeds a raster image at up
  to 300 DPI, and the browser fallback cannot display or export it. Cancel
  stores nothing. A multi-file picker offers the action per rejected file and
  the confirmation lists exactly the files being converted; there is no
  auto-select or batch conversion default. `svg_inspect_raw` and the 256 px
  native preview render (with the `#7aa2f7` preview default colour) run before
  any write; a rejection, render failure, timeout or cap creates no asset, tool,
  resource or undo step and shows the specific localized reason, and a
  confirmation dismissed with Cancel/Escape/close while validation is pending
  aborts before any write. The success version and preview are emitted only
  after the raster preview has rendered.
- Stored raw tools reuse the existing set/tool structure (`type: "svg"`,
  `payload.assetKind: "rawSvg"`, `assetHash`, `widthPt`/`heightPt`,
  opacity/rotation) and appear with an explicit raw/raster badge and tooltip;
  the tool panel/preview uses the cached native raster thumbnail (or neutral
  placeholder), never raw DOM SVG. Draft ghosts and the tool preview render
  with the armed layer/item colour (fixed `#7aa2f7` fallback), not black.
  Dropping `.svg` files on a set, the picker, save-as-tool from a placed raw
  item and cross-home copy all follow the same explicit confirmation/limits;
  view-only sessions refuse creation/placement; missing/invalid resources
  block placement without partial writes or black rendering; a local tool
  placement copies its raw resource into the project in the same mutation.
- All heavy/render errors (timeout, render failure, output/complexity/node
  limits, missing resource, browser unsupported) surface localized English and
  Swedish messages from the Phase 2 codes plus `svgRenderTimeout`/desktop-
  only copy, with retry where meaningful; canvas items keep the preview or a
  neutral dashed outline; export fails naming affected items. Hidden/locked
  target layers and items keep existing rules; no cloud/network/telemetry or
  capability/CSP change is added.

Module map (new files under `src/features/toolChest/` with existing feature
`index.ts` surface conventions; files ≤ 300/400 lines; UI has no business
rules; IO has no model decisions):

```text
src/features/toolChest/model/rawSvgTool.ts    rawSvg resource checks, payload/from-item/default size,
                                              kind discriminant with svgTool helpers
src/features/toolChest/io/rawSvgToolIntake.ts raw-byte read once, 2 MiB guard, SHA-256, svg_inspect_raw
                                              trusted width/height and 256 px preview render validation,
                                              rawSvg ContentResource; explicit opt-in
src/features/toolChest/rawSvgResources.ts     project/local home lookup and missing check for rawSvg
src/features/toolChest/rawSvgTools.ts         batch add/save/update across homes, explicit results
src/features/toolChest/placingRawSvg.ts       armed snapshot, placement plan, project asset registration,
                                              resolved defaultColor passed to preview/render
src/features/toolChest/ui/rawSvgFallbackDialog.ts  per-file rejected result action + confirmation copy,
                                              desktop-only disabled state, errors/retry
src/features/toolChest/ui/rawSvgPreview.ts    raster preview from controller with armed/default colour,
                                              never raw markup DOM
src/features/toolChest/svgRejection.ts        localized raw/SVG rejection messages and rawSvg code mapping
src/features/toolChest/ui/svgToolDialog.ts, imageDrop.ts  thin integration of the explicit raw
                                              action into picker/drop results, updated-row focus
                                              retention and results-summary live region
src/features/toolChest/ui/tiles.ts            Raw badge/tooltip, missing-resource label and tile preview
                                              wiring (reuses Phase 3 rawSvgThumbnails/cache)
src/features/toolChest/ui/thumbnails.ts       native raster thumbnail loading for raw tiles
src/features/toolChest/ui/views.ts            missing-resource flag dispatch through svgResources.ts
src/styles/toolChestRawSvg.css               raw badge/dialog styles (new small stylesheet)
src/i18n/locales/en.json, sv.json             fallback action, confirmation, errors, docs keys
src/features/toolChest/index.ts               re-exports the new public entry points
tests/toolChestRawSvg.test.ts                 intake/hash/inspect/limits, no auto fallback, payloads,
                                              placement/undo/save/update/exchange/cross-home copy,
                                              browser disabled, normalized-update raw-id refusal
tests/toolChestRawSvgUi.test.ts               confirmation/cancel/result/preview DOM, focus/live region,
                                              no raw markup in DOM + runtime sink spies, error paths, a11y labels
tests/rawSvgTrustBoundary.test.ts             static raw SVG sink scan (DOMParser/new Image/
                                              createObjectURL/object/iframe/eval/non-icon innerHTML)
```

Existing `tool.type === "svg"` dispatch points updated in Phase 4 (no new
modules): `src/features/toolChest/placing.ts` (already at the 400-line hard cap;
delegates ghost and placement branches to `placingSvg.ts`/`placingRawSvg.ts`),
`svgResources.ts` (home-scoped lookup and missing check, including rawSvg
fallback), `ui/views.ts` (tile missing-resource flag), `ui/saveDialog.ts` (raw
selection detection, save labels and update routing), `src/ui/contextBar.ts`
(armed SVG override controls), and the shared export paths
`src/pdf/export/images.ts`/`src/ui/drawingExportDialog.ts` (PDF raster
embedding and the PNG/PDF export dialog options without a raw-specific branch).
Package resource coverage stays in `tests/toolChestPackageResources.test.ts`
and missing-resource placement refusal in `tests/rawSvgStorage.test.ts`.

Phase 4 updates the documentation that the shipped fallback makes necessary:
`docs/user-guide.md` and `docs/workflows.md` (English/Swedish), `README.md`,
`docs/limitations.md` (raster-not-vector, desktop-only, 300 DPI/4096 px caps,
2 MiB input / 4 MiB rewritten XML / 8 filter work units / rejected
`feTurbulence` / filter-layer and isolation or pattern work caps / 8 inline
images with 16 MP aggregate / bundled-font `.notdef` behavior, omitted or
invalid SVG paint falling back to the item/layer colour while authored paints
including black are honored, timeout/error behavior, renderer-version
reproducibility), `docs/architecture.md`, `docs/testing.md`,
`docs/project-file.md`, `docs/roadmap.md`, `README.md`, `AGENTS.md` and ADR
0019/0020 status/amendment notes. Screenshot recapture was not run in Phase 4
and remains a deferred documentation pass (`npm run check:docs` reports the
stale UI fingerprint); Phase 4 does not claim regenerated screenshots.
Tests/gates include `tests/rawSvgTrustBoundary.test.ts` plus runtime sink spies
in `toolChestRawSvgUi.test.ts` proving no raw SVG data URL reaches `innerHTML`,
`DOMParser`, `new Image`, `Image.src`, `URL.createObjectURL`,
`<object>`/`<iframe>` or CSS, the browser fallback disabled state,
confirmation/error paths, colour-fallback and authored-black rendering, and the
raw results dialog in the existing accessibility, touch-target and UI-scale
suites.

Exported Phase 4 seams:

```ts
// src/features/toolChest/model/rawSvgTool.ts
export interface RawSvgFallbackCandidate { name: string; bytes: Uint8Array }
export interface RawSvgToolResourceRef { assetHash: string; assetKind: "rawSvg" }
export function isRawSvgTool(tool: ToolChestTool | null | undefined): boolean;
export function rawSvgToolResourceRef(tool: ToolChestTool): RawSvgToolResourceRef | null;
export function rawSvgResourceFromAsset(asset: ImageAsset | null | undefined,
  fallbackHash?: string): ContentResource | null;
// src/features/toolChest/io/rawSvgToolIntake.ts
export interface RawSvgToolInput extends SvgToolInput {
  bytes?: Uint8Array; isCancelled?: () => boolean; previewColor?: string;
  renderPreview?: RawSvgPreviewRenderer;
}
export type RawSvgToolIntakeResult =
  | { ok: true; resource: ContentResource; info: RawSvgInfo; previewPng: Uint8Array; previewColor: string }
  | { ok: false; code: string; detail?: string };
export async function ingestRawSvgToolInput(input: RawSvgToolInput): Promise<RawSvgToolIntakeResult>;
// src/features/toolChest/rawSvgTools.ts
export interface RawSvgToolAddOptions { isCancelled?: () => boolean; previewColor?: string;
  renderPreview?: RawSvgPreviewRenderer }
export async function addRawSvgFilesToSet(home: ToolChestSource, setId: string,
  inputs: readonly RawSvgFallbackCandidate[], options?: RawSvgToolAddOptions): Promise<SvgToolAddResult[]>;
export async function saveRawSvgSelectionAsTool(request: SaveSvgToolRequest):
  Promise<Partial<Record<ToolChestSource, string>> | null>;
export async function updateRawSvgToolFromSelection(home: ToolChestSource, setId: string,
  toolId: string): Promise<boolean>;
// src/features/toolChest/ui/rawSvgFallbackDialog.ts and ui/rawSvgPreview.ts
export interface RawSvgFallbackDialogRequest { home: ToolChestSource; setId: string;
  candidate: RawSvgFallbackCandidate }
export async function openRawSvgFallbackDialog(request: RawSvgFallbackDialogRequest):
  Promise<SvgToolAddResult | null>;
export interface RawSvgPreviewOptions { className?: string }
export function rawSvgPreviewElement(png: Uint8Array | null | undefined,
  options?: RawSvgPreviewOptions): HTMLElement;
// src/features/toolChest/placingRawSvg.ts
export interface PreparedRawSvgPlacement { item: MarkupItem; newAsset?: ImageAsset }
export function prepareRawSvgPlacement(input: { resource: ContentResource | null;
  settings: SvgToolSettings; project: Project; anchor: Point; pageId: string; now: string }):
  PreparedRawSvgPlacement | null;
export function backfillPlacedRawSvgAsset(project: Project, item: MarkupItem,
  resource: ContentResource): void;
export function rawSvgGhostInput(resource: ContentResource | null | undefined, toolId: string,
  settings: Pick<SvgToolSettings, "widthPt" | "heightPt">): RawSvgRasterLookupInput | undefined;
```

## Consequences

- Supported SVGs keep the strict normalized vector path and true-vector
  PDF/canvas output; the 482/501 corpus baseline is untouched.
- Rejected real-world SVGs (the 19 remaining constructs and similar files) can
  be imported only by explicit opt-in, stored as content-addressed raw bytes in
  schema 33 assets/resources, and rendered natively on desktop at bounded
  quantized sizes; they are raster on canvas/PNG/PDF and clearly marked.
- Raw markup never reaches the WebView/DOM/SVG engine or any external resource
  load; entities, scripts, foreignObject and external references are rejected
  with structured reasons, and pre-render guards bound input, XML, structure,
  filter work and filter-layer area, isolation depth/work, pattern tiles/work,
  embedded image nodes/pixels, output size and PNG bytes before allocation. A
  201 KB entity-amplification SVG cannot OOM the app because the gate rejects
  it before roxmltree, and 300-byte huge-filter/pattern/`feTurbulence`/image-
  cloning inputs that previously reached gigabytes, 640 GB allocation failure
  or seconds of work are rejected before render.
- The Rust graph grows by **42** packages, 455 → 497 lock entries (pure Rust,
  no `-sys`/C; `svgtypes`, `simplecss` and `imagesize` arrive with the
  renderer graph and are declared directly, with only `smallvec` changing
  version), +4.36 MiB in the measured release probe with unwind tables,
  including the bundled OFL-1.1 fonts, MSRV rises to 1.89.0, and `cargo audit`
  is clean; all licenses are permissive and the new notices obligations are
  explicit. No CSP, capability, network feature or npm dependency changes.
- Schema 33 is additive with a deterministic no-op migration, a new fixture
  and schema-freeze updates in Phase 1; older builds fail closed on schema 33
  and unknown exchange kinds; raw payloads stay out of undo snapshots and are
  restored from the runtime map; project-file serialization preserves rawSvg
  bytes while validation accepts them, and normalization/doctor repair/drop
  vs preserve/report cases are disjoint.
- Caches stay session-only and keyed by renderer version and `defaultColor`;
  PDF export embeds bounded intrinsic-aspect raster at ≤ 300 DPI with the
  item/layer default colour and fails explicitly rather than omitting or
  black-filling; PNG view export prepares viewport-visible display buckets and
  fails explicitly on a missing or evicted bitmap; missing glyphs
  deterministically render the bundled `.notdef` outline; the browser fallback
  is explicitly unsupported for raw fallback while supported vectors keep
  working.
- Residual accepted trade-offs: no preemptive in-process kill (guards bound
  allowed work to the measured 5.48 s / 499 MB worst case at 4096 within the
  15 s per-request timeout after dispatch; distinct queued renders wait
  sequentially behind the single-flight render); cross-build pixel
  identity is not guaranteed (rasters are derived and version-cached);
  `#![forbid(unsafe_code)]` covers resvg/usvg but not every transitive
  SIMD/decoder crate, mitigated by the advisory gate and fuzz/mutation tests;
  renderer panics are caught in release by unwind + `catch_unwind` and mapped
  to `svgRenderFailed` rather than aborting the process. Omitted or invalid
  SVG paints resolve to the item/layer default colour supplied with the render
  request; explicit authored paints, including `#000`, remain honoured, and a
  missing local `url(#id)` stays transparent.

## Implementation notes (Phase 2)

- **Dependencies and toolchain:** `src-tauri/Cargo.toml` pins `resvg = { version
  = "0.51.0", default-features = false, features = ["fontdb", "raster-images"]
  }`, declares `svgtypes = "0.16.2"`, `simplecss = "0.2.2"` and
  `imagesize = "0.15.0"` directly (all three arrive with the renderer graph;
  no separate locked package is added for them), raises `rust-version` and the README
  prerequisite to Rust 1.89.0, and changes `[profile.release]` to
  `panic = "unwind"`. `Cargo.lock` gains the renderer graph; the only shared
  version bump is `smallvec` 1.16.3 → 1.16.6, required by the new `kurbo` 0.13.2
  constraint `^1.16.6`. The fontdb feature graph has no `fs`, `fontconfig` or
  `memmap` feature. `cargo audit` reports no vulnerabilities and no advisories for the new renderer graph; the existing reviewed Linux `zbus`/`chrono` notices are unchanged and no allowlist entry is added.
- **Bundled fonts:** the four unmodified Liberation Sans 2.1.5 TTF files and the
  upstream OFL-1.1 `LICENSE` live under `src-tauri/assets/fonts/` with the
  hashes recorded in §1; a Rust test checks the four font hashes and the
  licence content hash (normalized for CRLF checkouts) and length. The licence ships in packages as
  `licenses/LiberationSans-OFL-1.1.txt` through `bundle.resources`.
  `THIRD_PARTY_NOTICES.md` records the renderer crates, the tiny-skia BSD-3
  notice and the OFL-1.1 and pdfjs-dist 1.07.4 font rows.
- **Modules:** the Phase 2 map grew small helper files so every new `.rs` file
  stays below the 400-line hard cap and near the 300-line target:
  `svg_raw_guard.rs` (data URL/hash/parse entry) with
  `svg_raw_guard_prolog.rs` (prolog/DOCTYPE/entity gate),
  `svg_raw_guard_walk.rs` (physical document scan) and
  `svg_raw_guard_href.rs` (local paint-server `href` chain depth, traversal,
  cycle and duplicate-ID bound); `svg_raw_paint.rs` (XML including rewrite)
  with `svg_raw_paint_css.rs` (CSS declaration edits); `svg_raw_limits.rs`
  (limits and fit rules) with `svg_raw_limits_walk.rs` (explicit resolved-tree
  walk); and `svg_raster.rs` (commands, bundled fontdb, resolvers, mutex,
  panic containment, PNG output). All are declared from `lib.rs`;
  `svg_raster.rs` holds exactly the two commands and no command-cap exception
  was added. The test files are sibling `*_tests.rs` modules.
- **Commands and errors:** both commands are async, run CPU work in
  `spawn_blocking`, return `{ code, detail }` through `CommandError` with
  short path/markup-free detail tokens, and `svg_render_raw` returns
  `tauri::ipc::Response` PNG bytes while holding the process-wide render mutex.
  `svg_inspect_raw` runs the same guard at the maximum 4096 px fit, exercises
  the paint pre-pass validity and 4 MiB rewritten-XML check with the fixed
  `#000000` colour (discarding the rewritten text) and never allocates a
  pixmap. A caught panic returns `svgRenderFailed` with detail
  `panic`; a task `JoinError` returns `svgRenderFailed` with detail `task`.
  `src/io/platformError.ts`, `en.json` and `sv.json` map all `svg*` codes
  (including the controller-side `svgRenderTimeout`) to localized messages.
- **Implementation choices within the contract:** resolved filter work is the
  sum of `Filter::nodes().len()` (clamped to at least 1) over every applied
  resolved filter; this equals the physical primitive count per applied filter
  and 1 per CSS filter function, and also counts non-cacheable repeated filters
  correctly. Pattern, mask and clip-path subroots are walked per application
  under the real rendering transform, so pattern/isolated work is counted
  per occurrence. Isolated group work intersects non-filter layers with the
  output box and charges filtered layers in full against the 2× and 4× caps.
  `svg_inspect_raw` reports usvg 0.51 `tree.size()` rounded and clamped to
  1…1,000,000: when width/height are absent and the document has content, usvg
  restores the computed content bounds (for example 10×10) instead of retaining
  the 100×100 `default_size`; an empty document keeps the 100×100 default. The
  renderer still uses `default_size = 100×100` through `usvg::Options::default()`.
  Default paint insertion counts explicit root `fill`/`color` attributes by
  local name in every usvg-copied namespace and preserves root `style` and
  `<style>` overrides; invalid `stroke` is left for usvg to ignore, so it draws
  no stroke. A data `<image>` element with both `href` and `xlink:href` counts
  once and validates both attributes. The physical scan treats presentation,
  `style` and `feConvolveMatrix order` attributes by local name in the
  unprefixed/SVG/XLink/XML namespaces usvg copies, concatenates all direct
  text children of each `<style>` element before CSS checks, and calls the
  `href`-chain guard after the document walk. The paint pre-pass mirrors the
  same namespaced presentation and local-name `style` attributes; it preserves
  exact `currentColor` on every colour property and exact `inherit` where
  usvg's `allows_inherit_value` permits (`fill`, `color`, `stop-color`,
  `flood-color`, not `lighting-color`), while invalid values still rewrite to
  `default_color`. CSS value edits come from simplecss's own `Declaration` slices
  (value byte ranges relative to the source string), so comments around values
  stay intact and at-rule/quote recovery matches usvg; the rewritten stream is
  re-parsed with simplecss and an unresolved invalid target declaration is
  rejected as structured `svgRenderFailed`/`paint`. The href-chain guard counts gradient, radialGradient,
  pattern and filter definitions with their unprefixed or XLink `href` parsed
  like `svgtypes::IRI`, rejects cycles and duplicate chain-definition IDs, and
  caps depth at 16 and total depth sum at 4,096 (`svgComplexityLimit`, detail
  `href`).
- **Tests and verification:** `svg_raw_guard_tests.rs`,
  `svg_raw_guard_hardening_tests.rs`, `svg_raw_paint_tests.rs`,
  `svg_raw_paint_css_tests.rs`, `svg_raw_paint_preservation_tests.rs`,
  `svg_raw_paint_namespace_tests.rs`, `svg_raw_limits_tests.rs` and
  `svg_raster_tests.rs` use synthetic inline SVG and generated PNG/JPEG data
  only; no corpus file is committed. They cover every error code path,
  prolog/entity/DOCTYPE, script/event/foreignObject, external references and
  CSS (including comment-split `<style>` tokens, comments between CSS
  colons/values, and parser-recovered at-rule quote/brace edge cases),
  namespaced paint/style attributes and `feConvolveMatrix order`,
  `currentColor`/`inherit` preservation and rendering, image policy and
  contexts, filters/patterns/isolation/node/output limits, paint-server
  `href`-chain depth/traversal/cycle/duplicate bounds, default-colour and
  authored-black/gradient/missing-url paint behaviour, bundled font fallback
  and deterministic `.notdef` output, transparent background, deterministic
  PNG bytes, valid local `<use>`/`<symbol>` rendering, inspect rewritten-XML
  cap, PNG byte-cap boundary, the rewrite/PNG caps, panic containment and the
  release unwind profile.
  `tests/rawSvgLimits.test.ts` pins the TypeScript limits, prefix and renderer
  version to the Rust sources and pins the crate line, MSRV and unwind profile.
  The production-release-shape worst-allowed paint-server `href` fixture
  (30 depth-16 chains plus one depth-5 chain, depth sum 4,095, 516 referenced
  gradients) measured 1.21 ms guard, 0.75 ms paint pre-pass and 332 ms full
  render at 4096 px (8.7/31.4/92.4 ms at 256/1024/2048). A local release-shape
  probe (outside git) rendered all 19 rejected corpus
  files at 256/1024/2048/4096 with maxima 13.8/135.9/485.3/1831.4 ms and a
  maximum 1.04 MiB PNG at 4096, and rendered the synthetic text, gradient,
  mask/clip, filter, `use`, large-path, many-element, embedded-PNG, deep-group
  and huge-viewBox fixtures at 4096 in at most 2.84 s and 8.95 MiB PNG, within
  the budgets above. CSP, capabilities and `security/policy.json` are unchanged;
  Phase 2 adds no UI, canvas/PDF cache or import flow.

## Implementation notes (Phase 3)

- **Feature module and public surface:** `src/features/rawSvgRaster/` is a
  foundation feature registered in `scripts/check-module-boundaries.mjs`
  (`FOUNDATION_FEATURES`) whose `index.ts` is the only surface other modules
  import. `index.ts` exports controller/model/IPC/cache/planning/preparation
  seams but not the canvas adapter, which lives at `src/canvas/items/rawSvg.ts`
  and imports this index (avoiding an index↔canvas import cycle). The source
  map is `model.ts` (pure intrinsic-aspect buckets, 300 DPI export caps,
  cached source guards, cache/group keys, RGBA accounting and LRU eviction
  planning), `png.ts` (signature/IHDR and bytes/side/pixel/target validation),
  `cache.ts` (128 MiB LRU of decoded bitmaps with current-entry retention and
  `close()` on eviction), `types.ts` (controller/scheduler/notice types),
  `ipc.ts` (`svg_render_raw`/`svg_inspect_raw` binary invoke,
  ArrayBuffer/ArrayBufferView conversion, structured error normalization and
  the desktop-only availability check), `failures.ts` (retryable failure marks
  and notice fan-out), `jobExecution.ts` (one timed request with dispatch-time
  timeout, validation, decode and stale discard), `scheduler.ts` (one global
  active render, per-placement exact-target display jobs, durable export
  waiters, retryable failures and notices), `controller.ts` (preview/sharp
  timing, gesture reuse, 120 ms settle debounce, stale-colour release and the
  shared singleton), `items.ts` (visible/zero-opacity/optionally culled raw
  item scan), `groups.ts` (shared PNG/PDF validation, grouping and failure
  aggregation), `prepare.ts` (PNG export bucket preparation, viewport culling
  and explicit missing-bitmap failure), `messages.ts` (localized reasons and
  export failure text), `notices.ts` (the non-blocking status toast installed
  from `src/main.ts`) and `pendingSharp.ts` (per-placement sharp timers and
  preview demand keyed across colour groups with stale-target/colour release).
  All files stay below the 400-line hard cap (`model.ts` 389, `scheduler.ts`
  367, `controller.ts` 259, `pendingSharp.ts` 233; the others are below 200);
  no new budget exception is added.
- **Sizing, cache and limits realized:** display targets choose the smallest of
  256/512/1024/2048/4096 whose square target box covers both placed pixel axes
  after intrinsic-aspect fit (`max(widthPt × zoom × dpr × max(iw, ih) / iw,
  heightPt × zoom × dpr × max(iw, ih) / ih)`) and send that box while the
  native command preserves intrinsic SVG aspect; a fitted helper mirrors the
  Rust rounding for tests, `selectRawSvgBucket(Infinity)` returns 4096 and
  `capRasterBox`/`exportRasterTarget` saturate infinite overflow to the cap
  instead of 1 px. PDF export targets start from the 300 DPI placed box
  `ceil(widthPt / 72 × 300)` × `ceil(heightPt / 72 × 300)`, resize it
  proportional to the intrinsic aspect at uniform scale
  `max(placedW / iw, placedH / ih)`, then uniformly reduce to 4096 px per side
  and 16,777,216 pixels (`exportRasterTarget`), so both axes keep resolution
  for a stretched placement and a very large item has a lower effective DPI
  rather than an over-cap request. Cache keys are
  `${sha256}|${targetWidth}x${targetHeight}|${lowercase #rrggbb}|${renderer}`;
  display lookup accepts only square bucket entries, treats an exact or larger
  cached bucket as sharp enough, and uses the largest smaller bucket as the
  underlay; a null-bitmap entry is skipped for display so the next draw
  retries, while exact export still uses its PNG bytes. Lookups and cache hits
  mark the touched entry protected for the next insertion so the currently
  drawn/requested entry is not evicted; non-square exact export entries remain
  separately keyed. Accounted bytes are decoded RGBA `w × h × 4` (actual PNG output
  dimensions, not the requested box); a single entry is capped at 64 MiB and the
  LRU at 128 MiB, closing evicted `ImageBitmap`s. Entries also retain the
  validated PNG bytes so an exact export cache hit embeds them without
  re-encoding; those bytes die with the session entry and are not persisted.
  `rawSvgAssetSource` caches the validated source on the asset object and
  controller lookups cache it per asset hash (bounded, invalidated on
  data/dimension change and cleared with the project), so a near-2.8M-character
  data URL is base64-scanned once rather than on every redraw.
  The cache is cleared when a project opens/closes/resets (the primary canvas
  calls `clear()` on the `project` store reason, avoiding a read-only reference
  canvas clearing a just-started shared request) and on explicit `clear()`.
- **Async scheduling and errors:** the scheduler keeps one active backend
  render globally, coalesces identical cache keys, queues previews ahead of
  sharp buckets, lets export waiters attach to an in-flight preview/sharp job of
  the same key, and exposes cancelable preview/sharp display jobs. Each request
  starts its 15 s timeout only when it acquires the render slot and is
  dispatched; queued requests wait without a separate queue timeout (covered by
  controller tests). `pendingSharp.ts` tracks sharp timers and preview demand
  per placement keyed across colour groups: `beginLookup`/`schedule` release a
  placement's old-colour preview and sharp intents, `registerPreview`/
  `dropPreview` cancel a preview job only when no placement still wants it, a
  target change cancels only that placement's superseded pending or in-flight
  target when no other placement still wants it, `releasePlacement` runs on a
  sharp cache hit so superseded pending work is dropped, and pending timers
  treat a decode-less `peek` entry as absent so display retries. Display sharp
  requests wait 120 ms after the draw settles and no IPC starts while any
  canvas gesture owner is active. `GestureRenderController` publishes a
  reliable in-progress lifecycle edge (true from begin through the settle timer,
  including long-gesture refresh frames where blitting temporarily pauses);
  canvas wiring registers that owner with the controller, which pauses queued
  preview/sharp dispatch and defers sharp timers until all owners settle. Lookups
  during an owner gesture still record their deferred request and stable
  callback, so a follower settling before the primary owner retains its work and
  is notified when the shared render completes after both settle. A refresh-frame
  redraw marks the gesture as redrawn, so settle still notifies the host even
  when no later raster painted; the settled draw schedules a newly visible item's
  preview/sharp work or the new zoom bucket exactly once after the gesture ends.
  Completion callbacks are stored in `Set`s deduplicated by stable function
  identity: canvas wiring passes one stable callback per `CanvasView`, so
  repeated lookups and multiple items sharing one asset/colour add nothing while
  the primary and reference canvases are both notified once per preview or
  sharp completion; production lookups never allocate a fresh completion
  closure. Each request times out at 15 s once dispatched; late responses,
  old-colour responses whose job was superseded, and structured command errors
  map through `normalizeRawSvgError`, and missing commands map to
  `rawSvgRendererUnavailable`. A timeout/error marks that bucket failed for the
  view (no automatic retry on repeated draws); production `CanvasView` wiring
  through `canvas/rawSvgBridge.ts` calls `retryRaster()` on a new explicit
  selection and `invalidateView()` on page change, both of which clear failures
  explicitly. Response bytes are checked for the PNG signature, IHDR, 32 MiB
  byte cap, 4096 px side, 16 MP pixel and target box caps, then decoded with
  `createImageBitmap(Blob)` (never an SVG/DOM image); decoded dimensions must
  match IHDR or the result is rejected and the bitmap closed. If
  `createImageBitmap`/`Blob` is unavailable the PNG bytes are still usable for
  a raster export but display has no bitmap; `findDisplay` skips that
  null-bitmap entry and the next draw retries display. Notices carry a
  structured code and localized text; all renders resolve an outcome and never
  reject into UI flows.
- **Canvas, PNG, ghost and PDF adapters:** `src/canvas/items/rawSvg.ts` receives
  only the cached bitmap (or draws a neutral dashed outline scaled by the
  item's opacity) with the resolved item colour from `resolveItemColor(item)`;
  `items/images.ts` routes rawSvg before both the normalized-vector and
  PNG/JPEG branches; `CanvasView` supplies the `rawSvgRaster` callback through
  `createRawSvgRasterLookup` closing over zoom/DPR/gesture and redraws when a
  bitmap arrives, and `canvas/rawSvgBridge.ts` also holds the viewport bounds
  helper and the selection-retry/page-invalidate store edge.
  `src/canvas/imageElements.ts` holds the existing PNG/JPEG `Image` cache and
  explicitly refuses `rawSvg` and `image/svg+xml` assets, so raw markup cannot
  reach `new Image().src`. Raw items stay annotation-only even when a
  hand-edited item says `background`; hidden items/layers, zero-opacity layers
  and offscreen PNG-view items skip requests and drawing, locked items stay
  visible and exportable. Raw tool ghosts carry the preview bitmap (or fall
  back to the existing dashed outline scaled by ghost opacity) with the armed
  `#7aa2f7` colour and rotation/opacity, never an image data URL. PNG view
  export passes the canvas viewport bounds to `prepareRawSvgPageRasters`
  (same culling as the canvas draw), uses shared `groups.ts` planning, then
  redraws; it checks both each outcome's bitmap and the current cache entry
  after all renders and fails with a localized error naming the affected item
  count/file if a raster is invalid, evicted or decode-less rather than
  exporting a placeholder. PDF export uses the same shared planning with
  intrinsic-aspect target boxes, embeds the exact 300 DPI-capped PNG bytes
  through `pdf-lib.embedPng` keyed by the same raster key, draws it at the item
  rectangle with the existing rotation/opacity/crop/layer rules and fails
  explicitly (never omitting silently or drawing black) when an asset is
  invalid, the renderer is unavailable, or a render errors/times out;
  normalized sanitized SVG keeps its true-vector PDF path.
- **Thumbnails:** `ThumbnailRecord` gains optional `renderer`; the IndexedDB
  parser preserves it (rejecting a non-string/empty/over-128-character value as
  corrupt) without a database version bump. `src/features/toolChest/io/rawSvgThumbnails.ts`
  renders the controller's 256 px preview at the fixed `#7aa2f7` colour and
  downscales it to a 96 px PNG data URL, caching under the asset hash with the
  current `RAW_SVG_RENDERER_VERSION`. Missing or mismatched renderer values are
  treated as misses and regenerated; a failed render stores nothing and the
  tile keeps its placeholder. `ui/thumbnails.ts` routes rawSvg tiles to this
  path; existing PNG/JPEG/normalized-SVG thumbnail records without a renderer
  stay valid.
- **Browser fallback and non-goals:** in the browser fallback `available()` is
  false, display draws the dashed outline, repeated draws emit one
  `rawSvgRendererUnavailable` notice, and PNG/PDF export refuses naming the
  affected raw items with localized desktop-only text; supported normalized
  SVGs and ordinary images are unchanged. Phase 3 adds no schema, Rust command,
  dependency, CSP/capability, package or network change. The JS
  `svg_inspect_raw` wrapper and explicit fallback import/drop controls remain
  Phase 4; Phase 3 calls only `svg_render_raw`.
- **Tests:** `tests/rawSvgRasterModel.test.ts` covers intrinsic-aspect
  buckets and stretched placement, extreme-value saturation, export DPI/caps,
  keys/default-colour normalization, LRU keep planning, cache protection and
  null-bitmap display skip, cached source validation and PNG validation;
  `tests/rawSvgRasterController.test.ts` covers preview/sharp debounce, gesture
  begin/pause/settle and stale-caller suppression, two stable ready callbacks
  sharing one job across preview and sharp completions, independent mixed-bucket
  placements, cache-hit release of superseded placement intent, cache hits,
  colour re-render and in-flight old-colour preview/sharp discard without cache
  or notices, decode-less null-bitmap display retry, coalescing, single-flight
  concurrency, queued timeout start at dispatch, stale discard, timeout/failure
  retry, browser unavailable, clear/cancel and IPC conversion;
  `tests/rawSvgCanvasPdf.test.ts` covers canvas/PNG/ghost/PDF parity,
  hidden/locked/zero-opacity layers, placeholder opacity, crop/rotation/opacity,
  resolved colour, explicit export failures, viewport-culled PNG preparation,
  eviction/null-bitmap export failure, `ImageElementCache` refusal, two
  same-asset items coalescing, refresh-frame settle resuming a newly visible
  item and a changed zoom bucket, a long gesture refresh frame staying silent
  until settle, a primary+follower `GestureRenderController` pair both notified
  after a zoom-changing pointer gesture, and store retry/invalidate wiring;
  `tests/rawSvgTrustBoundary.test.ts` statically scans the raw SVG surface for
  browser sinks; `tests/gestureRenderController.test.ts` covers reliable
  in-progress edges and refresh-frame settle notification; and
  `tests/rawSvgThumbnails.test.ts` covers 96 px generation, renderer-keyed
  cache invalidation, IndexedDB field persistence, lazy tile previews and
  browser placeholder. Existing vector SVG/PDF, tile/display-level cache, Tool
  Chest SVG/image/storage and robustness suites remain green.

## Implementation notes (Phase 4)

- **Explicit Tool Chest flow:** the SVG picker/drop result dialog keeps the
  strict sanitizer first and unchanged for accepted files; only a rejected
  sanitizer result carries the in-memory source bytes and exposes the per-file
  **Use raw raster fallback…** action (each rejected file has its own action,
  with no batch/auto-select default). Choosing it opens
  `ui/rawSvgFallbackDialog.ts`, which lists exactly the file(s) being converted
  and states the content-addressed storage cap (2 MiB), native-renderer and
  bundled-font-only rendering, rejected constructs/limits, item/layer paint
  fallback with authored paints preserved, raster-at-quantized-sizes / PDF at
  up to 300 DPI, and browser-fallback inability. Cancel stores nothing; the
  primary action runs `svg_inspect_raw` and then renders the 256 px native
  preview with the `#7aa2f7` default colour before a single project or local
  write; a native rejection, render failure, timeout or cap leaves the dialog
  open with the localized reason and no partial asset, tool, resource or undo
  step, so the user can retry or cancel. The confirmation's `onClose` dismissal
  token is passed through `addRawSvgFilesToSet`/`ingestRawSvgToolInput` and
  checked around every await and immediately before the write, so
  Cancel/Escape/header close during pending inspection or preview rendering can
  never commit after dismissal. The success result carries the rendered preview
  PNG bytes and the result row renders only that validated PNG; the results
  summary is a `role="status"`/`aria-live="polite"` region and focus stays in
  the dialog on the updated row when the removed raw-action button held it.
  The source file
  is read once in `io/svgToolIntake.ts` and the bytes are passed to
  `io/rawSvgToolIntake.ts`; `svg_inspect_raw` is the only dimension source and
  the shared Phase 3 controller supplies the preview render.
- **Homes, placement, save and exchange:** `rawSvgTools.ts` adds each confirmed
  candidate to one project set in one store mutation (one undo step) or one
  local-library write, dedupes source bytes by hash, and saves/updates a placed
  rawSvg item across homes; `rawSvgResources.ts` resolves project/local
  references and reports missing resources. `placingRawSvg.ts` builds the
  ordinary annotation image item, registers a local raw resource in the same
  mutation and supplies the `#7aa2f7` default-colour ghost/render lookup;
  `placingSvg.ts` delegates raw branches to it. `ui/tiles.ts` shows the explicit
  **Raw** badge, hint and missing-resource label with the Phase 3 native raster
  thumbnail wired through `ui/thumbnails.ts`; `ui/views.ts` passes the
  missing-resource flag through `svgResources.ts`. `svgResources.ts` and
  `rawSvgResources.ts` validate local snapshot records in place for missing
  checks without cloning them, shared resource predicates/conversion live in
  `model/resourceGuards.ts`, `svgTools.updateSvgToolFromSelection` rejects rawSvg
  tool ids, and `contentResourceFromRawSvg` reports empty bytes as
  `rawSvgInvalidData`. Intake validates the 256 px PNG through the shared
  controller before the write and `ui/rawSvgPreview.ts` renders only those
  returned PNG bytes synchronously, with no swallowed post-write preview failure
  and no raw markup in the DOM. `svgToolDialog.ts`, `svgRejection.ts`, the save
  dialog (raw selection detection, **Save as raw SVG tool…** labels, raw
  update), inspector/context menu labels, `index.ts` and
  `styles/toolChestRawSvg.css` are the thin integration points. Browser
  fallback detects `rawSvgRendererAvailable()` false and disables the action
  with a visible desktop-only explanation.
- **Tests and verification:** `tests/toolChestRawSvg.test.ts` covers the
  accepted-vs-rejected flow, single-read hash and inspect arguments,
  caps/errors/timeouts/browser refusal, preview render validation before write
  with injected failure/timeout and retry, deferred-inspect
  Cancel/Escape/header-close cancellation with no project or local write,
  confirmation/cancel/retry and per-file multi-file action, project/local
  writes/undo/dedup/snapshot omission, save/update across homes plus rawSvg
  tool-id refusal by the normalized update, exchange v2 and cross-home copy,
  placement/ghost/default colour and hidden/locked/view-only refusals;
  `tests/toolChestRawSvgUi.test.ts` covers the result dialog, disabled browser
  explanation, confirmation/cancel/error paths, validated native preview DOM,
  updated-row focus retention and summary live region, **Raw** badge/tooltip and
  missing label from `ui/tiles.ts`, EN/SV copy, no raw markup in the DOM and
  runtime sink spies (no `DOMParser`, `new Image`, `URL.createObjectURL`,
  `<object>`/`<iframe>` or raw data URL in attributes/styles);
  `tests/rawSvgTrustBoundary.test.ts` statically scans the raw SVG source
  surface for those browser sinks and non-icon `innerHTML` assignments.
  `.gridscalr.zip` package resources are covered by
  `tests/toolChestPackageResources.test.ts` and missing-resource placement
  refusal by `tests/rawSvgStorage.test.ts` (not the `toolChestRawSvg*.test.ts`
  files). Browser gates include the real file-picker fallback (`test:canvas`)
  and the raw results dialog in accessibility, touch-target and UI-scale
  checks; a read-only local corpus run outside git (501 files) confirmed the
  482 accepted / 19 rejected sanitizer baseline, hashed/inspected all 19
  rejected files through the TS raw intake and inspected/rendered all 501 files
  at 256 px through the native renderer with no corpus file committed.
  Documentation was updated in `docs/user-guide.md`/`.sv.md`,
  `docs/workflows.md`/`.sv.md`, `docs/limitations.md`, `docs/architecture.md`,
  `docs/project-file.md`, `docs/security-policy.md`, `docs/testing.md`,
  `docs/roadmap.md`, `README.md`, `AGENTS.md` and ADR 0019/0020; screenshot
  recapture remains a deferred documentation pass (`npm run check:docs` reports
  the stale UI fingerprint).
- **No format or shell change:** schema stays 33, exchange stays v2,
  IndexedDB stays v1, and no Rust command, dependency, CSP, capability,
  `security/policy.json` entry or app-version bump is added in this phase.

## Alternatives rejected

- **A browser SVG engine (WebView/DOM/`<img>`/`DOMParser`)**: rejected; it
  violates the trust boundary and varies by engine/CSP.
- **`librsvg` / `rsvg-convert`**: rejected; LGPL-2.1+ shared library, Cairo/
  Pango C dependencies, system fontconfig variability, MSRV 1.92.
- **Default `resvg` features**: rejected; `svgz` decompression, system-font
  scanning and memmap fonts enlarge the attack surface.
- **Reusing the existing GPL-2.0-with-font-exception Liberation Sans 1.07.4
  files in the native binary**: rejected; vendor unmodified OFL-1.1 Liberation
  Sans 2.1.5 instead and correct the existing pdfjs-dist notice in Phase 2.
- **A new tool type or new item kind for raw fallback**: rejected; the
  existing `svg` tool payload `assetKind: "rawSvg"` and annotation image item
  with an asset id already represent it additively under schema 33.
- **Storing raster output in the project or local library**: rejected; raw
  source bytes are the content-addressed source of truth; rasters are derived
  caches keyed by renderer version.
- **Automatic fallback, a browser fallback preview, or silent omission in
  export**: rejected; fallback is explicit per file, desktop-only, and export
  fails with a localized reason.
- **Allowing external image/font/network loads or internal DTD entities**: rejected;
  the resolver and prolog gate remove all external/entity paths, and the
  memory-amplification fixture proved why.
- **A separate renderer worker process with OS kill/memory limits**: rejected
  for Phases 2–4 as cross-platform job/rlimit complexity and packaged
  self-spawn risk; single-flight in-process rendering with pre-render guards
  and a 15 s per-dispatched-request controller timeout (distinct queued
  requests wait sequentially) is the accepted policy.
- **Injecting the default colour as a `usvg::Options::style_sheet` CSS rule**:
  rejected; usvg/simplecss rule ordering overrides explicit root presentation
  attributes (verified: an authored root `fill="#000"` rendered the injected
  colour), so authored paints would be lost. The Rust raw-XML presentation
  pre-pass preserves explicit root, child, `style` and `<style>` values.
- **Keeping release `panic = "abort"`**: rejected; an upstream renderer panic
  would abort the desktop process with no structured error. The +123 KB unwind
  switch and `catch_unwind` containment make panics structured errors in
  release too.
- **Relying on timeout/complexity counts without bounding filter-layer,
  isolation, pattern and embedded-image work**: rejected; production-profile
  probes measured 5.6 GB from a 300-byte huge-filter SVG, 640 GB allocation
  failure from a large pattern tile, 9.61 s from 32 nested opacity groups and
  6.85 s from a 1024-`use` image. The resolved guards reject these before
  allocation.
- **A second schema or exchange format bump for raw assets**: rejected;
  schema 33 adds one asset kind and reuses exchange v2 and the IndexedDB
  version 1 stores; old builds fail closed.
