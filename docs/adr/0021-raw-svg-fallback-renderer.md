# ADR 0021: Raw SVG fallback via a trusted native renderer

- Status: Accepted; Phase 0 spike and decision for [#611](https://github.com/MajorJohnDoe/gridscalr/issues/611) on epic [#610](https://github.com/MajorJohnDoe/gridscalr/issues/610); schema 33 is Phase 1 ([#612](https://github.com/MajorJohnDoe/gridscalr/issues/612)), the native command Phase 2 ([#613](https://github.com/MajorJohnDoe/gridscalr/issues/613)), the raster cache/canvas/PDF pipeline Phase 3 ([#614](https://github.com/MajorJohnDoe/gridscalr/issues/614)) and the explicit fallback UX Phase 4 ([#615](https://github.com/MajorJohnDoe/gridscalr/issues/615))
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
rasterizer, so the application adds one direct dependency. `fontdb` enables
`text` and `usvg/fontdb`; `raster-images` enables PNG/JPEG/GIF/WebP decoding in
`resvg`. GridScalr's own image resolver admits only PNG and JPEG data URLs, so
GIF/WebP are compiled but never reached. Explicitly **not** enabled:

- `svgz` — `.svgz` gzip input is rejected instead of decompressed;
- `system-fonts` and `memmap-fonts` — no system font scan, no fontconfig, no
  memory-mapped files;
- `usvg/writer` — no SVG re-serialization is needed.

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

- **Lock graph:** 75 crates.io packages (76 including the probe), **52
  packages not already in `src-tauri/Cargo.lock`** (23 are shared with the
  existing 455-package lock, so the app lock grows by 52). No crate has a
  `links` key, `-sys` suffix or C build dependency; Windows, macOS and Linux
  build from the same pure-Rust code, and fontconfig is not linked.
- **Audit:** `cargo audit` scanned the 76-package lock against the RustSec
  database (1,662 advisories) and exited 0 with **0 vulnerabilities and 0
  warnings**. No allowlist entry is needed. The advisory gate remains the
  source of truth on every future bump.
- **MSRV:** `resvg`/`usvg` 0.51.0 and `filtra` 0.1.1 require Rust **1.89.0**.
  Phase 2 raises `src-tauri/Cargo.toml` `rust-version` from `1.87.0` to
  `1.89.0` and the README build prerequisite to Rust 1.89.0 or newer in the
  same change. CI uses `stable`, currently 1.99.1.
- **Release binary impact:** built with the app's release profile
  (`opt-level = "s"`, `lto = true`, `codegen-units = 1`, `strip = true`,
  `panic = "abort"`) a minimal probe is **284,264 bytes** without the renderer;
  `resvg` without text/raster is 1,433,488 bytes; with `fontdb` only
  2,550,368 bytes; with `fontdb` + `raster-images` 3,052,608 bytes; with the
  four bundled OFL font files **4,730,576 bytes** — a **+4,446,312 byte
  (+4.24 MiB)** growth, of which +2,768,344 bytes is renderer code/data and
  1,649,980 bytes is embedded font data. A fresh release compile took about
  29 s on the container (11.7 s text-off, 27.5 s text-only).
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
  external `url()` is rejected by the guard); missing glyphs are omitted
  without tofu boxes or downloads and never panic. The four faces cover
  Regular/Bold/Italic/BoldItalic;
- rendering text bytes/family is identical across platforms for a given app
  build; only the renderer/font version pinned in `Cargo.lock` and
  `RAW_SVG_RENDERER_VERSION` changes glyph pixels.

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
IndexedDB, exchange, packages and undo bookkeeping can move them. Rust is the
only code that decodes and parses raw SVG markup: the command receives that
opaque string, decodes and hashes it, and hands the bytes only to
roxmltree/usvg/resvg. The renderer is reached only through the native Tauri
command:

- project asset / local resource `data` is the exact data URL
  `data:image/svg+xml;base64,<base64 of the raw source bytes>`; `sha256` is the
  lowercase 64-hex SHA-256 of the decoded raw bytes; `byteSize` is the decoded
  byte length; `name` is the trimmed file name (≤ 260 chars); `width`/`height`
  are the positive rounded intrinsic CSS-pixel dimensions (1…1,000,000) supplied
  by the trusted Rust `svg_inspect_raw` command, never guessed by the WebView;
- the command accepts the data URL and expected hash, **never a filesystem
  path**, and reads no project or drawing file; `resources_dir: None` means no
  base directory exists to resolve SVG relative paths against;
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
     `href`/`xlink:href` only as a local `#fragment`; for `image`/`feImage`
     require an exact `data:image/png;base64,` or `data:image/jpeg;base64,`
     data URL instead of a fragment; anything else (a scheme, path, URL,
     `image/svg+xml`, GIF/WebP data URL, whitespace or malformed spelling) is
     rejected with `svgExternalReference` or `svgImageRejected`. `<a href>` is
     an inert author link and is ignored, not navigated;
   - scan every presentation/style attribute value and every `<style>`
     element text for CSS `url(...)`: only an exact local `url(#id)` is
     allowed; any other `url(...)`, an `@import`, backslash escape or scheme
     is rejected with `svgExternalReference`. `CDATA` inside `<style>` is
     allowed (needed by real-world SVG files); comments/text outside markup are
     otherwise ignored;
   - count physical SVG filter primitives (`feBlend`, `feColorMatrix`,
     `feComponentTransfer`, `feComposite`, `feConvolveMatrix`,
     `feDiffuseLighting`, `feDisplacementMap`, `feDistantLight`, `feDropShadow`,
     `feFlood`, `feFuncA/B/G/R`, `feGaussianBlur`, `feImage`, `feMerge`,
     `feMergeNode`, `feMorphology`, `feOffset`, `fePointLight`,
     `feSpecularLighting`, `feSpotLight`, `feTile`, `feTurbulence`) and reject
     more than 64 with `svgComplexityLimit`.
6. **usvg conversion.** `roxmltree` document → `usvg::Tree::from_xmltree` with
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
     ingest limits). The 2 MiB input cap bounds total data URL bytes.
   - usvg's own expansion cap of 1,000,001 elements is retained; its
     `NodesLimitReached`/depth/convert errors map to `svgNodeLimit` or
     `svgInvalidData`. A flagged external image reference maps to
     `svgExternalReference`, a rejected data image to `svgImageRejected`.
7. **Resolved tree guard.** After conversion and before any pixmap allocation,
   walk `usvg::Tree` with an explicit stack: reject more than 50,000 resolved
   nodes (`svgNodeLimit`, the whole tree including `use` expansion) and more
   than 64 resolved filter group applications (`group.filters().len()` summed,
   `svgComplexityLimit`). This prevents a small `<use>`/filter expansion from
   multiplying render work even though usvg's own 1M cap still applies.
8. **Intrinsic size.** Read `tree.size()` (CSS px at 96 DPI; width/height units
   convert per SVG, absent dimensions use usvg's deterministic 100×100
   `default_size`). Require finite, positive width and height each ≤
   1,000,000 (`svgInvalidSize`), and return them rounded to positive integers
   (1…1,000,000) from `svg_inspect_raw`. Width/height 0, negative or over the
   cap reject; huge viewBox values render correctly to the target box.
9. **Render and PNG cap.** For `svg_render_raw`, require
   `target_width`/`target_height` each in `1…=4096`; compute fit scale
   `min(target_w / iw, target_h / ih)`, output dimensions
   `round(iw * scale)`/`round(ih * scale)` (preserving SVG aspect ratio, at
   least 1 px), and require both ≤ 4096 and
   `out_w * out_h ≤ 16,777,216` (`svgOutputTooLarge`). Allocate the
   `tiny_skia::Pixmap`, render and encode PNG; if the PNG is larger than
   32 MiB (`33,554,432` bytes) return `svgOutputTooLarge` without returning
   partial bytes. Allocation/encode failure returns `svgRenderFailed`.
   `svg_inspect_raw` stops after step 8 and returns `{ width, height,
   renderer }`; it never allocates a pixmap.

#### Limits (initial Phase 2 values)

Constants live in `src/model/rawSvg.ts` (shared with schema and frontend) and
are mirrored in `src-tauri/src/svg_raw_guard.rs` / `svg_raster.rs`; a Phase 2
TS test pins both sides against drift, following the existing Rust/frontend
limit tests.

| Limit | Value | Constant |
| --- | ---: | --- |
| Raw SVG source bytes | 2 MiB (`2,097,152`) | `RAW_SVG_MAX_BYTES` (same as `SVG_MAX_BYTES`) |
| Base64 data URL characters | 2,796,230 | `RAW_SVG_DATA_URL_MAX_CHARS` |
| XML nodes (`nodes_limit`) | 50,000 | `RAW_SVG_MAX_XML_NODES` |
| Nesting depth | 64 | `RAW_SVG_MAX_DEPTH` |
| Resolved usvg tree nodes | 50,000 | `RAW_SVG_MAX_RESOLVED_NODES` |
| Filter primitive elements | 64 | `RAW_SVG_MAX_FILTER_PRIMITIVES` |
| Resolved filter applications | 64 | `RAW_SVG_MAX_FILTER_APPLICATIONS` |
| Intrinsic width/height | 1…1,000,000 CSS px | `RAW_SVG_MAX_INTRINSIC_SIDE` |
| Embedded image data URL | PNG or JPEG only; side ≤ 4000 px, ≤ 16,000,000 px | `RAW_SVG_MAX_EMBEDDED_IMAGE_SIDE`, `..._PIXELS` |
| Output target box | 1…4096 each side | `RAW_SVG_MAX_SIDE` |
| Output pixels | 16,777,216 (4096²) | `RAW_SVG_MAX_PIXELS` |
| Output PNG bytes | 32 MiB (`33,554,432`) | `RAW_SVG_MAX_PNG_BYTES` |
| Render buckets (longest side) | 256, 512, 1024, 2048, 4096 | `RAW_SVG_BUCKETS` |
| Preview / thumbnail bucket | 256 px / 96 px derived | `RAW_SVG_PREVIEW_BUCKET`, `RAW_SVG_THUMBNAIL_SIDE` |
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
| Shapes, paths, transforms, groups, nested `svg`, markers, local `use`/`symbol`, gradients, patterns, multi-shape `clipPath`, `mask`, `objectBoundingBox` units, filters, `text`/`tspan`/`textPath` | Rendered by usvg/resvg within the limits |
| `<script>`, `on*` event attributes | **Rejected** `svgScriptForbidden`; never executed |
| `<foreignObject>` | **Rejected** `svgForeignObjectForbidden`; HTML content never parsed or executed |
| External resource references: non-local `href`/`xlink:href` on `image`, `feImage`, `use`, gradients/patterns/filters/masks/clipPaths; any non-local CSS `url(...)` or `@import` | **Rejected** `svgExternalReference`; resolver also returns `None` and never opens a file or network |
| `<image>`/`<feImage>` data URL | PNG/JPEG only within 4000 px/16 MP → rendered; SVG/GIF/WebP/plain/invalid/oversized → **rejected** `svgImageRejected`. External string → `svgExternalReference` |
| DOCTYPE other than exact standard SVG 1.1 PUBLIC without internal subset; `<!ENTITY>`/internal subset | **Rejected** `svgDoctypeForbidden`/`svgEntityForbidden`; standard DOCTYPE is inert and never fetched |
| SVGZ/gzip, invalid UTF-8, malformed XML, non-SVG root, invalid/over-cap size | **Rejected** `svgInvalidData`/`svgInvalidSize` |
| Depth > 64; XML nodes > 50k; usvg expansion > 1M; resolved nodes > 50k | **Rejected** `svgDepthLimit`/`svgNodeLimit`; never rendered |
| Filter primitives/applications > 64 | **Rejected** `svgComplexityLimit` |
| Target box out of range, > 4096 side, > 16 MP, or PNG > 32 MiB | **Rejected** `svgOutputTooLarge` |
| `<text>`/fonts | Rendered with bundled Liberation Sans 2.1.5; arbitrary `font-family` names and generic families fall back to it; `@font-face`/external fonts ignored/rejected by URL guard; missing glyphs are omitted (no tofu, no download) |
| `<style>`/classes/selectors (safe CSS subset) | Minimal simplecss selectors/classes/IDs apply; CDATA allowed; external `url()`/`@import` rejected by guard; local `url(#id)` resolves to local paint servers |
| Animations/SMIL (`animate*`, `set`, `discard`) | Inert: never run, no timeline; static attributes render |
| `<a>`, `<view>`, `<cursor>`, `<metadata>`, `<title>`, `<desc>`, unknown/foreign elements, invalid attributes | Ignored/inert, never executed or fetched; `<a href>` is not navigated |
| Invalid/missing paint | Raw fallback renders authored SVG semantics: omitted/invalid fill uses the SVG initial paint (black) exactly like an authored SVG document; it is not recolored by the layer colour. The project "invalid colour is not black" rule applies to GridScalr item/theme/style values and remains unchanged for sanitized vector artwork; local unresolved `url(#id)` paints render transparent, and external paints are rejected before render |

#### Structured error codes (`CommandError.code`)

New codes map to localized `error.svg*` keys in `en.json`/`sv.json` and
`src/io/platformError.ts` in Phase 2; `detail` is technical and path/markup-free:

| Code | Meaning |
| --- | --- |
| `svgTooLarge` | Data URL/decoded raw bytes exceed 2 MiB, or data string exceeds the character cap |
| `svgInvalidData` | Empty input, bad channel/base64, non-UTF-8, gzip/SVGZ, malformed XML, wrong root, invalid processing instruction, unsupported format |
| `svgHashMismatch` | Decoded raw bytes SHA-256 differs from the supplied `sha256` |
| `svgDoctypeForbidden` | DOCTYPE other than the exact standard SVG 1.1 PUBLIC declaration |
| `svgEntityForbidden` | Any `<!ENTITY` declaration or internal DTD subset |
| `svgScriptForbidden` | `<script>` or an `on*` event attribute |
| `svgForeignObjectForbidden` | `<foreignObject>` |
| `svgExternalReference` | External `href`/`url(...)`/`@import` or resolver external-image hit |
| `svgImageRejected` | Embedded non-PNG/JPEG, invalid or over-cap data image |
| `svgDepthLimit` | Physical nesting over 64 |
| `svgNodeLimit` | XML node limit, usvg expansion limit or resolved node limit exceeded (including recursive/explosive `use`) |
| `svgComplexityLimit` | Filter primitive or resolved filter application cap exceeded |
| `svgInvalidSize` | Non-finite/zero/negative/over-1,000,000 intrinsic width or height |
| `svgOutputTooLarge` | Target box outside 1…4096, output > 16 MP, or PNG > 32 MiB |
| `svgRenderFailed` | Allocation, render or PNG encode failed; debug/test panic conversion |
| `svgRenderTimeout` | Controller-side 15 s timeout waiting for a render; late response discarded, never a Rust code |

#### Heavy-render, timeout, memory and panic policy

Rust rendering is synchronous inside `tauri::async_runtime::spawn_blocking`;
there is no preemptive kill in-process. The policy is:

- all render work is serialized by a process-wide `std::sync::Mutex<()>`
  acquired inside the blocking task (single-flight; the UI thread and IPC stay
  responsive); the frontend also coalesces per asset and cancels/ignores stale
  requests, so a queue cannot build up;
- bounds are the input/prolog/node/depth/filter/resolved-node/intrinsic/image/
  output/PNG limits above plus the 2 MiB input cap; these bound allocation and
  work in advance of rendering;
- the frontend controller waits at most **15 s** per request, then stops
  waiting, discards the late result, keeps the preview/underlay and surfaces
  localized `svgRenderTimeout` with retry. On canvas a heavy/errored item
  shows a neutral dashed outline/status, never black; intake renders with
  `svg_inspect_raw` only (fast) and rejects before storing; PDF/PNG export
  fails explicitly naming affected items when a required raster cannot be
  produced;
- measured worst cases: 19 corpus files at 4096 ≤ 0.58 s total and ≤ 211 MB
  peak RSS; 13 synthetic heavy files at 4096 ≤ 2.59 s (embedded 1.86 MiB
  noisy PNG, encode-dominated) and ≤ 198 MB; a single full-canvas
  `feTurbulence` at 4096 took 7.60 s/191 MB (under the 15 s timeout); a
  200-blur-primitive chain at 4096 cost 9.39 s/319 MB and is rejected by the
  64-primitive guard before render. With single-flight and the 128 MiB cache
  the expected addition stays well inside the 2 GB desktop working-set budget;
- panic resistance: GridScalr code handles every fallible upstream call
  (`Result`/`Option`) without `unwrap`/`expect` on input-derived values; debug
  and test builds wrap parse/render in `catch_unwind` and map a panic to
  `svgRenderFailed`. Release uses `panic = "abort"`, so an upstream panic would
  still abort the process; this residual is accepted for a pure-Rust,
  `forbid(unsafe_code)` parser with audited SIMD in tiny-skia, guarded by
  seeded synthetic mutation/fuzz tests in Phase 2 and the advisory gate. A
  separate worker process with OS kill/memory caps was considered and rejected
  for Phases 2–4 (cross-platform job-object/rlimit complexity, packaged
  self-spawn/antivirus behavior, Tauri command simplicity); revisit only if an
  input-triggered hang beyond the bounded policy or a panic is observed.

### 3. Benchmark evidence

Method: temporary crate and scripts under `/tmp/opencode/raw-svg-phase0-bench`
(outside git; never committed). The 19 rejected Wikimedia study files were read
from the gitignored local corpus; synthetic fixtures (generated by script)
covered text, text-heavy, gradients/patterns, masks/clips, filters,
filter-heavy, 1024 `use` references, a 1.14 MiB/20,000-element document, a
702 KiB/80,000-segment path, a 1.86 MiB embedded 800×600 noisy PNG, 28 nested
groups and a 1,000,000-unit viewBox. Each case ran in a fresh process; parse,
render and PNG encode times exclude process start, peak memory is Linux
`VmHWM`, and output bytes are PNG bytes. Fonts were Liberation Sans 2.1.5.
Machine: Linux container, rustc 1.99.1, `--release` with `opt-level = 3` (the
production app uses `opt-level = "s"`/LTO; relative behavior and limits are
representative).

#### 19 rejected corpus files

| Target longest side | p50 total | max total | max parse | max PNG | max peak RSS |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 256 px | 3.9 ms | 9.1 ms | 1.4 ms | 33 KiB | 8.0 MiB |
| 1024 px | 20.8 ms | 54.2 ms | 1.4 ms | 174 KiB | 16.6 MiB |
| 2048 px | 58.3 ms | 167.1 ms | 1.4 ms | 410 KiB | 55.5 MiB |
| 4096 px | 194.3 ms | 582.3 ms | 2.0 ms | 997 KiB | 211.4 MiB |

At 4096 px the slowest three were `Ambox_current_red_Asia_Australia.svg`
(368.2 ms render + 213.4 ms encode = 582.3 ms; 997 KiB; 131 MiB) and
`Biohazard_symbol.svg` (306.6 + 184.3 = 491.0 ms; 188 KiB; 144 MiB) and
`Radiation_warning_symbol.svg` (271.6 + 130.3 = 402.0 ms; 139 KiB; 211 MiB,
the mask layer accounts for the peak). Only `ADR_3`, `ADR_4.3`,
`Balance_by_David`, `Biohazard_Symbol_Specification` and `Question_book-new`
contain text; text rendered successfully with the bundled font, and
`--no-fonts` differed only in omitted text pixels.

#### Synthetic heavy files at 4096 px (all succeeded except `use-chain`)

| File | Input | Parse | Render | Encode | Total | PNG | Peak RSS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| text.svg | 3.8 KiB | 2.7 ms | 27.5 ms | 110.2 ms | 140.5 ms | 501 KiB | 94.2 MiB |
| text-heavy.svg (150 text nodes) | 18 KiB | 11.2 ms | 58.4 ms | 182.6 ms | 252.2 ms | 830 KiB | 139.2 MiB |
| gradients-patterns.svg | 1.1 KiB | 0.1 ms | 168.7 ms | 523.6 ms | 692.5 ms | 2,164 KiB | 136.1 MiB |
| masks-clips.svg | 0.8 KiB | 0.2 ms | 428.0 ms | 169.5 ms | 597.7 ms | 203 KiB | 197.6 MiB |
| filters.svg | 0.8 KiB | 0.1 ms | 153.0 ms | 196.4 ms | 349.5 ms | 423 KiB | 139.2 MiB |
| filter-heavy.svg | 1.0 KiB | 0.2 ms | 338.2 ms | 217.2 ms | 555.5 ms | 485 KiB | 184.6 MiB |
| use-many.svg (1024 uses) | 43 KiB | 6.9 ms | 57.6 ms | 145.1 ms | 209.7 ms | 295 KiB | 134.0 MiB |
| large-path.svg (80k segments) | 702 KiB | 5.8 ms | 42.1 ms | 146.2 ms | 194.1 ms | 222 KiB | 133.3 MiB |
| many-elements.svg (20,000 rects) | 1.14 MiB | 24.8 ms | 137.4 ms | 124.8 ms | 287.0 ms | 114 KiB | 139.8 MiB |
| embedded-png.svg (800×600 noise) | 1.86 MiB | 6.3 ms | 317.3 ms | 2,265.5 ms | 2,589.0 ms | 9,324 KiB | 125.1 MiB |
| deep-groups.svg (28 levels) | 1.5 KiB | 0.1 ms | 24.0 ms | 125.7 ms | 149.8 ms | 97 KiB | 132.0 MiB |
| huge-viewbox.svg (1,000,000 units) | 0.3 KiB | 1.0 ms | 26.5 ms | 129.1 ms | 156.6 ms | 113 KiB | 134.5 MiB |
| use-chain.svg (20 levels doubling) | 1.8 KiB | — | — | — | rejected `NodesLimitReached` | — | — |

Synthetic cases at 256/1024/2048 px had max totals of 39.2 ms/242.2 ms/
823.2 ms respectively (PNG max 69 KiB/1,063 KiB/3,127 KiB; peak RSS max
15.8/19.9/60.3 MiB). `use-chain` was rejected by usvg's element expansion cap
(it doubles two references per level); a 26-level `use-bomb` (2 KiB input)
rejected in 106.7 ms with 79 MiB peak, which the resolved-node guard also
stops before render. A 200-level group document rejected in 0.1 ms with
`max_depth` 64. A 201,461-byte internal-entity amplification document killed
the probe by OOM (exit 137) when fed directly to usvg; that is the evidence
for the mandatory `<!ENTITY` rejection. A 870-byte billion-laughs document was
rejected by roxmltree in 0.23 ms; XXE resolved to `UnknownEntityReference`; the
standard SVG 1.1 DOCTYPE worked inertly.

Stress probes: a single full-canvas `feTurbulence` (`numOctaves=999`, clamped
by filtra's internal 24-octave limit) took 25 ms at 256, 0.60 s at 1024,
2.22 s at 2048 and 7.60 s at 4096 (3.22 s render + 4.39 s encode, 17.97 MiB
PNG, 191 MiB peak). A 200-blur-primitive chain took 41 ms at 256, 432 ms at
1024, 2.16 s at 2048 and 9.39 s at 4096 (319 MiB peak) — rejected in advance
by the 64-primitive cap. `feConvolveMatrix order=999` was fast/invalid at
small sizes; huge blur/morphology produced transparent output; a filter region
is clamped by resvg to about 4× the canvas and blur std-dev is bounded
upstream. Wedge cases (`use` external, external CSS `url()`, missing paint)
never fetch; the guard rejects external refs and external paint URLs before
rendering, while a local unresolved `url(#id)` paint renders transparent.

Cache/preview conclusion: the 256 px preview is fast enough to render on first
display (corpus max 9.1 ms, synthetic max 39.2 ms, PNG ≤ 69 KiB) and the
256/1024/2048 ladder serves as underlay + sharp display within interactive
latency; 4096 px is viable for high zoom and PDF export for real files (corpus
max 0.58 s, PNG ≤ 1 MiB) while pathological filters are bounded by the
complexity guard and controller timeout. Same-build determinism was verified
by repeated fresh processes: `text.svg`, `filters.svg` and `embedded-png.svg`
at 512 px produced identical pixel hashes and identical PNG byte counts across
runs.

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
  sidecar is introduced. Raw bytes are opaque data in JS/project storage and
  may only be decoded/parsed by Rust.
- **Intrinsic size:** `width`/`height` are the rounded intrinsic CSS-pixel
  dimensions from `svg_inspect_raw` (usvg tree size at 96 DPI, 1…1,000,000);
  intake never trusts SVG markup in the WebView for these numbers. Default
  placed size is `0.75 pt` per CSS pixel clamped by the existing image-tool
  bounds (`IMAGE_TOOL_MIN_SIZE_PT`…`IMAGE_TOOL_MAX_SIZE_PT`), matching the
  96 DPI convention in `src/model/images.ts`.
- **Separation from normalized `svg`:** normalized assets keep `kind: "svg"`,
  `svg: SvgArtwork`, `data: ""` and their canonical JSON hash; `rawSvg` has
  `data` and no `svg`. A record carrying both `kind: "rawSvg"` and `svg` is
  repaired by stripping `svg` and reporting `repairedRawSvgAsset`; a
  normalized `svg` record carrying raw data is handled by the existing
  `repairedSvgAssetData` path. No implicit conversion between the two exists.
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
- **Undo snapshots:** raw SVG payloads stay out of snapshots like PNG/JPEG
  `data` and normalized `svg`: `serializeProject` clears `asset.data` during
  stringify (already kind-agnostic) and `SnapshotHistory` retains/restores it
  through the runtime `payloads` map by asset id. Phase 1 corrects the
  restore branch so only `kind: "svg"` restores `svg` artwork from
  `svgPayloads` (a rawSvg asset never reads artwork) and adds a regression
  test that raw SVG data is absent from the snapshot text but restored on
  undo/redo; the runtime map is pruned with the asset as before.
- **Migration/load report/doctor:** deterministic 32 → 33 migration adds
  nothing and counts/ignores pre-33-only raw data: `droppedSchema33RawSvgAsset`
  (asset with `kind: "rawSvg"` removed), `droppedSchema33RawSvgData` (`data`
  removed from a non-rawSvg `image/svg+xml` asset), `droppedSchema33RawSvgTool`
  (resource tool/selection referencing `assetKind: "rawSvg"` removed).
  Post-33 normalization reports `repairedRawSvgAsset` when stripping a stray
  `svg` property from rawSvg, `droppedRawSvgAssetData` when a rawSvg asset
  cannot be kept (missing/wrong prefix/empty data or invalid structure — never
  silent), and keeps malformed hash/size/width/height values for the doctor.
  The project doctor adds `invalidRawSvgAsset` for a rawSvg asset with a
  non-data URL, bad base64, decoded size > 2 MiB/≠ `byteSize`, hash/content
  mismatch when verified, out-of-range width/height, or present `svg`
  artwork; existing `invalidAssetKind`/`invalidAssetMime`/`invalidAssetHash`/
  `duplicateAssetHash`/`missingToolResource`/`invalidToolResourceRef` codes
  cover kind/mime/hash/tool reference failures. Invalid data is reported,
  never silently dropped or black-rendered. Schema 33 adds
  `fixtures/legacy/schema-33.gridscalr`, extends the migration corpus to 1–33,
  round-trip/determinism/invariant tests, and updates `docs/project-file.md`,
  the schema-freeze lines in AGENTS/README/roadmap and the schema marker
  tests. Local library/exchange/package normalization and `tests/fuzz.test.ts`
  get rawSvg cases; Phase 1 also amends the ADR 0019/0020 "raw markup is never
  stored" wording to state this explicit schema 33 exception (raw bytes never
  reach DOM/WebView; only the native renderer consumes them).

Phase 1 module/test map (pure model/IO, no UI or Rust command yet; files
target 300/hard cap 400; no new legacy exception):

```text
src/model/assets.ts                  extend AssetKind with "rawSvg" and kind/mime pairing helpers
src/model/rawSvg.ts                  schema/limit constants, rawSvg guards, renderer version string
src/model/schema31Integrity.ts       extend asset/tool validation or split schema33Integrity.ts (same rules)
src/io/projectFile/schema33.ts       deterministic 32 -> 33 migration (adds nothing, counts pre-33 raw data)
src/io/projectFile/assets.ts         rawSvg asset normalization, repaired/dropped report codes
src/io/projectFile/parse.ts          run schema 33 migration and include new load-report codes
src/state/snapshotHistory.ts         restore svg artwork only for kind "svg"; rawSvg data uses data map
src/features/toolChest/model/rawSvgTool.ts   pure rawSvg resource ref/default size/from-item helpers
src/features/toolChest/model/resources.ts, validate.ts, svgTool.ts, selectionTool.ts,
  selectionPlacement.ts, imageTool.ts  allow rawSvg only where a resource kind is valid; image tool stays PNG/JPEG
src/features/toolChest/io/resourceHash.ts, toolsFileTypes.ts, toolsFileV2.ts
  decode/hash/wire rawSvg data URLs; exchange v2 unchanged; byteSize from decoded raw bytes
src/features/toolChest/io/resourceStore.ts, localLibrary.ts, homeResources.ts
  reuse generic resource storage/budgets; rawSvg data in IndexedDB assets store
src/features/projectPackage/toolSets.ts  unchanged budgets/warnings; verify resource estimate includes rawSvg bytes
scripts/make-legacy-fixtures.mjs, fixtures/legacy/schema-33.gridscalr
tests/robustness/migrations.test.ts (1–33 corpus), tests/schema33.test.ts, tests/rawSvgStorage.test.ts,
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
  aspect and returns a PNG whose longest side is that bucket. The smallest
  bucket at least as large as `ceil(max(itemScreenWidthPx, itemScreenHeightPx)
  × DPR)` is requested (screen size comes from the item's page-point rectangle
  and current view zoom; capped at 4096). No arbitrary interactive sizes are
  sent.
- **In-memory raster cache:** LRU map keyed
  `${sha256}|${targetWidth}x${targetHeight}|${RAW_SVG_RENDERER_VERSION}` holding
  decoded `ImageBitmap`/canvas and accounted RGBA bytes `w * h * 4`; budget
  **128 MiB** (`RAW_SVG_RASTER_CACHE_BYTES`, equal to the tile/display-level
  caches), single-entry maximum 64 MiB (16 MP × 4); evict least-recently-used
  entries, never the entry currently drawn/requested, close evicted
  `ImageBitmap`s. The cache is session-only and never persisted: project,
  local library, exchange and package store only raw bytes. A 256 preview
  (0.25 MiB), 512 (1 MiB), 1024 (4 MiB), 2048 (16 MiB) and one 4096 (64 MiB)
  fit together (~85 MiB), so one asset's ladder survives eviction.
- **Persistent thumbnails:** reuse the existing evictable **32 MiB** thumbnail
  cache. `ThumbnailRecord` gains optional `renderer?: string`; raw SVG
  thumbnails are a 96 px PNG data URL derived from the 256 px preview, stored
  under the asset hash with the current renderer string. A missing or
  mismatched `renderer` is treated as a cache miss and regenerated; existing
  PNG/JPEG/sanitized-SVG records without it stay valid. No IndexedDB schema
  bump is required (extra record field only).
- **Preview + underlay + sharp render:** when a raw item is first visible,
  request the 256 bucket immediately and draw any cached preview scaled into
  the item rectangle; asynchronously request the smallest sharp bucket for the
  current view and replace the preview when it arrives. Keep the lower cached
  bucket as underlay while sharp renders. Coalesce latest-wins per asset (at
  most one in-flight request per asset and one backend render globally);
  discard responses whose asset hash, target, renderer version or view epoch
  is stale; only visible items with visible layers request rasters. During
  pan/zoom/rotate gestures, reuse the current raster through the canvas
  transform and the existing `gestureRender` content raster (no new render
  during a gesture); schedule the sharp bucket after the gesture settles with
  a short debounce (≈120 ms). Cache hits redraw immediately.
- **Timeout/error surfacing:** controller timeout 15 s per request. A timeout
  or structured command error marks the asset/bucket failed for that view
  (retry on a new explicit view/selection or after asset change), keeps the
  preview/underlay or draws a neutral dashed outline, and surfaces the
  localized `svgRenderTimeout`/mapped `error.svg*` reason in a non-blocking
  status/notice; it never renders black, never substitutes a browser SVG
  engine and never blocks the UI thread. Hidden layers/items never request or
  draw; locked items remain visible and exportable; layer visibility/locking
  precedence is the existing rule.
- **Canvas/PNG adapter:** `src/canvas/items/rawSvg.ts` draws only the cached
  raster `ImageBitmap` (or neutral dashed outline) with the existing item
  rotation/opacity/layer rules; `src/canvas/items/images.ts` branches to it for
  `asset.kind === "rawSvg"` before both the normalized-SVG and PNG/JPEG
  branches. `ItemRenderContext` gets a raw-raster callback supplied by
  `CanvasView` wiring; `CanvasView.imageElement` explicitly refuses `rawSvg`
  assets so no `new Image()`/`asset.data` path can consume raw markup. Draft
  ghosts for a raw tool also use the cached/preview raster or a dashed
  outline, never a raw data URL in `new Image().src`.
- **PNG composition:** uses the same canvas item adapter; before capture the
  export flow awaits/requests the required visible raw buckets, and fails
  explicitly with a localized reason if a raster cannot be produced rather
  than exporting a placeholder.

#### PDF export raster policy

Raw fallback is **always raster in PDF**, never vector, and this is stated in
the export UI and user documentation. During `embedImages`/`pdfExport`:

- for every visible rawSvg image item on a selected page and selected layer,
  compute its placed rectangle in PDF points (same corner geometry, rotation,
  opacity and visibility rules as image items); compute the desired pixel box
  `ceil(widthPt / 72 * 300)` × `ceil(heightPt / 72 * 300)` with a **300 DPI
  cap**, then fit it into the hard caps (side ≤ 4096, pixels ≤ 16,777,216)
  by uniform scaling (effective DPI is lower when a large item hits a cap);
- request `svg_render_raw` for each unique `(sha256, targetW, targetH)`
  through the same controller (reusing an exact cached entry when present,
  otherwise async render at export time), convert the returned PNG bytes to
  an embedding source (existing pdf-lib `embedPng` accepts PNG bytes/data URL)
  and draw it at the item rectangle with existing layer/item opacity and
  rotation; layer visibility/lock precedence and hidden-item exclusion are
  unchanged;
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
build + same input bytes + same target + same bundled font data produces
identical RGBA/PNG output on the same platform/CPU (verified repeatedly in the
benchmark); bit-identical output across platforms, CPU feature sets (SIMD) or
renderer versions is not promised, and tests compare pixel hashes within a
build or with a documented tolerance. Persistent thumbnails carry the renderer
string and stale ones are regenerated; in-memory rasters die with the session.
An upgrade re-runs `cargo audit`, license/notice review, security tests and the
benchmark matrix, and never requires a project migration.

### 6. Tauri API and implementation contracts (Phases 2–4)

#### Phase 2 — native command module ([#613](https://github.com/MajorJohnDoe/gridscalr/issues/613))

Cargo/README/notices: add the pinned `resvg` dependency and raise
`rust-version`/README to 1.89.0 in the same change; vendor the four OFL-1.1
2.1.5 TTF files and `LICENSE` under `src-tauri/assets/fonts/`; update
`THIRD_PARTY_NOTICES.md` (renderer crates, BSD-3 tiny-skia notice, OFL font
entry and correct the existing pdfjs-dist Liberation 1.07.4 row). No new
CSS/CSP/capability or npm dependency.

Module map (Rust files target ≤ 300 lines, hard cap 400; no new legacy
exception; tests split so every `.rs` stays within budget):

```text
src-tauri/src/svg_raw_guard.rs       limits, data URL/base64/sha gate, prolog/DOCTYPE/entity gate,
                                     XML document walk (script/foreignObject/events/external refs/
                                     CSS url/@import/filter primitives/depth), error codes
src-tauri/src/svg_raster.rs          bundled fontdb, usvg Options/Resolvers (PNG/JPEG data images only,
                                     external resolver None), resolved tree guard, render/PNG,
                                     svg_inspect_raw + svg_render_raw commands, single-flight mutex,
                                     renderer version constant
src-tauri/src/svg_raw_guard_tests.rs synthetic inline-SVG guard/limit/rejection tests
src-tauri/src/svg_raster_tests.rs    synthetic inline-SVG render/font/image/determinism/cap tests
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
) -> Result<tauri::ipc::Response, CommandError>;
```

JS invokes them through `@tauri-apps/api/core` `invoke` as
`invoke<RawSvgInfo>("svg_inspect_raw", { data, sha256 })` and
`invoke<ArrayBuffer>("svg_render_raw", { data, sha256, targetWidth,
targetHeight })`, handling `ArrayBuffer`/`ArrayBufferView` as `readFileBytes`
already does; the PNG response is wrapped in a `Blob` and decoded with
`createImageBitmap` (never assigned to an SVG/DOM element). Both commands are
`async`, run CPU work in `tauri::async_runtime::spawn_blocking`, and
`svg_render_raw` acquires the process-wide render mutex inside the blocking
task. `svg_raster.rs` holds exactly two commands (the default cap in
`rust-commands.json` is 2; no cap exception is added). Every new `.rs` file is
declared from `lib.rs` or its parent so `check:modules` passes. The command
never takes a path; tests call the shared guard/render functions directly and
cover: all error codes, `<!ENTITY`/DOCTYPE, external file/network/feImage
references never read, script/foreignObject/event rejection, data-image
dimension cap, node/depth/filter caps, font fallback/missing glyphs, target
and PNG caps, hash mismatch, inspect dimensions, deterministic pixel hash, and
synthetic fuzz/mutation input without panic. Browser fallback has no command
wrapper behavior in this phase.

#### Phase 3 — cache, canvas, PNG and PDF pipeline ([#614](https://github.com/MajorJohnDoe/gridscalr/issues/614))

Module map (new feature uses the ADR 0013 standard: `index.ts` public surface,
pure model, controller, IO; files target 300, hard cap 400; no business logic
in `App.ts`/`CanvasView.ts`; `src/model` never imports a feature):

```text
src/features/rawSvgRaster/index.ts       public surface: controller, model constants/types, draw adapter
src/features/rawSvgRaster/model.ts       pure buckets/target box, cache key/LRU plan, PDF DPI/cap sizing,
                                         renderer version key, status/error state rules
src/features/rawSvgRaster/ipc.ts         Tauri invoke wrappers, ArrayBuffer -> Blob/Uint8Array,
                                         structured error normalization, browser unsupported result
src/features/rawSvgRaster/controller.ts  in-memory 128 MiB LRU bitmap cache, preview/sharp queue and
                                         latest-wins coalescing, 15 s timeout, stale rejection,
                                         settle scheduling, export/PNG preparation, redraw listeners
src/canvas/items/rawSvg.ts               canvas/PNG adapter: cached bitmap or neutral dashed outline;
                                         no DOM SVG APIs/raw data URL
src/canvas/items/images.ts, context.ts   rawSvg branch before SVG/image; raw-raster context callback
src/canvas/CanvasView.ts                 wiring only: supplies callback; imageElement refuses rawSvg
src/pdf/export/images.ts, items/dispatch.ts  rawSvg 300 DPI-capped raster embedding; vector branch skips rawSvg
src/features/toolChest/model/libraryPort.ts, io/thumbnailCache.ts  optional ThumbnailRecord.renderer
src/features/toolChest/io/rawSvgThumbnails.ts  96 px PNG thumbnail from controller preview, cache LRU
tests/rawSvgRasterModel.test.ts          buckets/targets/LRU/keys/PDF sizing/timeout rules
tests/rawSvgRasterController.test.ts     fake IPC/timers: preview+sharp, coalescing, stale/timeout/error,
                                         LRU eviction/close, browser unsupported, cache hit
tests/rawSvgCanvasPdf.test.ts            rawSvg never reaches imageElement/new Image/DOM; canvas fallback
                                         outline; PDF embed/caps/failure; PNG preparation; undo omission
```

Phase 3 wires `embedImages` and `dispatch` so `asset.kind === "rawSvg"` never
takes the normalized-vector `image/svg+xml` branch; hidden/locked layer rules
match the canvas; PDF/PNG paths are tested with synthetic raw assets and fake
command results plus Rust command integration where available. It adds no new
Rust command and no new dependency.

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
  desktop app's bundled font and native renderer only; scripts, `foreignObject`,
  external references and unsupported/over-limit constructs are rejected; the
  result is raster at quantized sizes, PDF export embeds a raster image at up
  to 300 DPI, and the browser fallback cannot display or export it. Cancel
  stores nothing. A multi-file picker offers the action per rejected file and
  the confirmation lists exactly the files being converted; there is no
  auto-select or batch conversion default. `svg_inspect_raw` runs before any
  write; a rejection creates no asset, tool, resource or undo step and shows
  the specific localized reason.
- Stored raw tools reuse the existing set/tool structure (`type: "svg"`,
  `payload.assetKind: "rawSvg"`, `assetHash`, `widthPt`/`heightPt`,
  opacity/rotation) and appear with an explicit raw/raster badge and tooltip;
  the tool panel/preview uses the cached native raster thumbnail (or neutral
  placeholder), never raw DOM SVG. Dropping `.svg` files on a set, the picker,
  save-as-tool from a placed raw item and cross-home copy all follow the same
  explicit confirmation/limits; view-only sessions refuse creation/placement;
  missing/invalid resources block placement without partial writes or black
  rendering; a local tool placement copies its raw resource into the project
  in the same mutation.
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
                                              trusted width/height, rawSvg ContentResource; explicit opt-in
src/features/toolChest/rawSvgResources.ts     project/local home lookup and missing check for rawSvg
src/features/toolChest/rawSvgTools.ts         batch add/save/update across homes, explicit results
src/features/toolChest/placingRawSvg.ts       armed snapshot, placement plan, project asset registration
src/features/toolChest/ui/rawSvgFallbackDialog.ts  per-file rejected result action + confirmation copy,
                                              desktop-only disabled state, errors/retry
src/features/toolChest/ui/rawSvgPreview.ts    raster preview from controller, never raw markup DOM
src/features/toolChest/ui/svgToolDialog.ts, imageDrop.ts, svgRejection.ts  thin integration of the
                                              explicit raw action into picker/drop results
src/features/toolChest/ui/thumbnails.ts, panel.ts, menus.ts, views.ts       raw badge/tile preview wiring
                                              (reuses Phase 3 rawSvgThumbnails/cache)
src/styles/toolChestRawSvg.css               raw badge/dialog styles (new small stylesheet)
src/i18n/locales/en.json, sv.json             fallback action, confirmation, errors, docs keys
src/features/toolChest/index.ts               export new public entry points as needed
tests/toolChestRawSvg.test.ts                 intake/hash/inspect/limits, no auto fallback, payloads,
                                              placement/undo/copy/exchange/package, browser disabled
tests/toolChestRawSvgUi.test.ts               confirmation/cancel/result/preview DOM, no raw markup in DOM,
                                              error paths, a11y labels
```

Phase 4 updates the documentation that the shipped fallback makes necessary:
`docs/user-guide.md` and `docs/workflows.md` (English/Swedish), `README.md`,
`docs/limitations.md` (raster-not-vector, desktop-only, 300 DPI/4096 px caps,
2 MiB/filter/font/image limits, SVG initial paint behavior, timeout/error
behavior, renderer-version reproducibility), `docs/architecture.md`, ADR
0019/0020 status/amendment notes, and regenerates screenshots with
`npm run docs:capture` in both locales. Tests/gates include an explicit
assertion that no raw SVG data URL reaches `innerHTML`, `DOMParser`, `new
Image`, `Image.src`, `URL.createObjectURL`, `<object>`/`<iframe>` or CSS, the
browser fallback disabled state, confirmation/error paths, and the existing
accessibility/touch/visual/doc-capture gates when screenshots change.

## Consequences

- Supported SVGs keep the strict normalized vector path and true-vector
  PDF/canvas output; the 482/501 corpus baseline is untouched.
- Rejected real-world SVGs (the 19 remaining constructs and similar files) can
  be imported only by explicit opt-in, stored as content-addressed raw bytes in
  schema 33 assets/resources, and rendered natively on desktop at bounded
  quantized sizes; they are raster on canvas/PNG/PDF and clearly marked.
- Raw markup never reaches the WebView/DOM/SVG engine or any external resource
  load; entities, scripts, foreignObject and external references are rejected
  with structured reasons, and limits bound input, XML, structure, filters,
  embedded images, output size and PNG bytes. A 201 KB entity-amplification
  SVG cannot OOM the app because the gate rejects it before roxmltree.
- The Rust graph grows by 52 packages (pure Rust, no `-sys`/C), +4.24 MiB in
  the measured release probe including the bundled OFL-1.1 fonts, MSRV rises
  to 1.89.0, and `cargo audit` is clean; all licenses are permissive and the
  new notices obligations are explicit. No CSP, capability, network feature or
  npm dependency changes.
- Schema 33 is additive with a deterministic no-op migration, a new fixture
  and schema-freeze updates in Phase 1; older builds fail closed on schema 33
  and unknown exchange kinds; raw payloads stay out of undo snapshots and are
  restored from the runtime map.
- Caches stay session-only and keyed by renderer version; PDF export embeds
  bounded raster at ≤ 300 DPI and fails explicitly rather than omitting or
  black-filling; the browser fallback is explicitly unsupported for raw
  fallback while supported vectors keep working.
- Residual accepted trade-offs: release `panic = "abort"` means an upstream
  renderer panic would abort the process (mitigated by pure-Rust parser,
  `forbid(unsafe_code)` in resvg/usvg, audited SIMD, seeded fuzz/mutation tests
  and the advisory gate); no preemptive in-process kill (bounded by limits,
  single-flight, complexity guard and a 15 s controller timeout); cross-build
  pixel identity is not guaranteed (rasters are derived and version-cached);
  raw SVG paints follow SVG semantics, including SVG's initial black for
  omitted/invalid fills, rather than layer recolouring.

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
  self-spawn risk; single-flight in-process rendering with strict limits,
  complexity guard and a 15 s controller timeout is the accepted policy.
- **A second schema or exchange format bump for raw assets**: rejected;
  schema 33 adds one asset kind and reuses exchange v2 and the IndexedDB
  version 1 stores; old builds fail closed.
