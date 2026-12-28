# Roadmap

GridScalr `1.1.0` is published; `1.0.0` was the first Store release. This page records the current status, the foundation
workstreams, the release quality gate and the backlog. It is not a schedule.
Detailed planning documents live in `docs/plan/`; the historical
implementation plans are in [`docs/plan/archive/`](plan/archive/README.md).

Current version: **1.1.0** · Latest published: **1.1.0 (2026-12-12)** · Project-file schema: **34 (additive on the frozen schema 28 format)**

`1.1.0` was published on 2026-12-12 ([`release-notes/1.1.0.md`](release-notes/1.1.0.md));
the workspace and foundation work after it builds on schema 34 and remains a
quality gate, not a target date. The maintainer's manual Windows pass items for
earlier releases remain pending and are not claimed. Work is organised by
foundation slices so the product can release pre-1.0 minors while the base
becomes stable. Feature details belong in GitHub issues, not in a
version-numbered roadmap.

**0.29.0 is the first Drift Slice**, released on schema 28:
[`release-notes/0.29.0.md`](release-notes/0.29.0.md). 1.0 remains a quality gate,
not a date.

## Product principles

These are not negotiable without an explicit decision:

- Local-first. A source PDF or TIF is referenced by path and SHA-256 and is never
  overwritten.
- Hidden items never render, hit-test or export. Hidden layers behave the same way.
- Locked items stay visible and exportable but cannot be edited, moved or deleted.
  Layer visibility and locking take precedence over per-item flags.
- Measurement and drawing layers stay separate; a layer is `measure` or `draw`.
- One bulk action is one undo step.
- Project files stay backward compatible. Every schema change ships migration
  tests for the current and previous version.
- Derived quantities and summaries are calculated from item data, never stored as
  a separate source of truth.
- Exports use the same visibility and locking rules as the canvas.
- No accounts, cloud sync, collaboration, telemetry or network dependencies.
- Every project save is a conditional write. A changed disk file is never
  overwritten without an explicit choice.
- Pages have stable IDs from schema 24 onward. Imports append by default, but
  insert, reorder and source replacement are explicit, tested operations.
- Source storage is explicit: reference, managed copy or package (schema 25).

`AGENTS.md` carries the same rules for contributors, with more detail.

## Shipped

| Milestone | Scope | Status | Schema |
| --- | --- | --- | --- |
| 1 | Layers, target layer, selection, per-item visibility and locks, bulk edits, clipboard, context menus | Complete | v2 |
| 2A | Categories, rooms, count tool, deduction areas, quantities panel, measurement bulk edits | Complete | v3 |
| 2B | Waste, rounding, order quantities, quantity CSV and print PDF | Complete | v3 |
| 3A | Quick areas, manual scale, per-page scale locks, markup snapping | Complete | v4 |
| 3B | Drawing export dialog with page ranges, crop, layer selection, labels, calibration and legend | Complete | v4 |
| 4 | Embedded PNG/JPEG images, background and annotation modes, image handles, opacity, rotation, image-aware PDF export | Complete | v5 |
| 5 | TIF import as lossless CCITT G3/G4 pages, multiple documents per project, append-only page numbering | Complete | v6 |
| 0.6 | Built-in vector facility symbols, inspection statuses, Markups symbol and status views | Complete | v13 |
| 0.7 | Docked Markups list with saved views, grouping and filters; stamp and symbol corner resizing; context-aware focus zoom; new app icon | Complete | v14 |
| 0.7.3 | Synchronized read-only split view and XLSX quantity workbook; schema 16 docs sync | Complete | v16 |
| 0.8.0 | Session-only revision comparison with overlay and side-by-side views, markup diff and comparison PDF | Complete | v16 |
| 0.9.0 | Local PDF text-layer search with highlighted hits | Complete | v16 |
| 0.10.0 | Bundled English/Swedish OCR for scanned pages, stored as a rebuildable schema 17 index | Complete | v17 |
| 0.11.0 | Radius, diameter and three-point arc measurements with labels, quantities and PDF export | Complete | v18 |
| 0.12.0 | Angle, slope and volume measurements with their own quantity units and depth input | Complete | v19 |
| 0.13.0 | Reference pane with same-page, revision and raw PDF drawing sources; curve, angle and slope labels placed outside their geometry | Complete | v19 |
| 0.13.1 | Slope preview matches the saved label, volume depth dialog and volume label locking, level reference panes and a collapsible comparison panel | Complete | v19 |
| 0.13.2 | Shared Circle & arc and Angle & slope tool families, a distinct symbol icon, and signal-red default measurement layers with local layer colour defaults | Complete | v19 |
| 0.13.3 | Release hardening: Save/Discard/Cancel, safe dialog focus, automated checksums, context-bar family switching and reference menu state | Complete | v19 |
| 0.14.0 | Internal refactors: reference/comparison controller, canvas draft renderer, shared flyout mount, ESLint in CI, direct UI tests and ADR 0001 | Complete | v19 |
| 0.14.1 | Lazy-loaded OCR, PDF exports, XLSX and TIF import; production source maps removed | Complete | v19 |
| 0.15.0 | Custom count types, pieces per count object, schema 20 and the first feature module | Complete | v20 |
| 0.16.0 | Count schedule: quantity rows per count type, Markups count-type column/filter/grouping, count legend glyphs and reusable presets | Complete | v21 |
| 0.16.1 | Two-finger touch pan and pinch zoom on both canvases, pen/palm priority and long-press context menu | Complete | v21 |
| 0.17.0 | Portable `.gridscalr.zip` packages, Windows/macOS/Linux builds, safer saving, preferences, diagnostics, demo onboarding, i18n foundation | Complete | v21 |
| 0.18.0 | Swedish/English UI and reports, locale formatting, project metadata and report branding | Complete | v22 |
| Schematic sheets | Template pages, title-block fields, rich text boxes, rails, schematic drawing tools, 156 schematic symbols and a fit-to-area action | Complete | v23 |
| 0.19.0 | Reviewed operation-card symbols: 119 schematic symbols, distinguishable check valves, switches and page-scoped move-to-layer | Complete | v23 |
| 0.19.3 | Blank A3/A2 pages and 37 additional schematic symbols; valve-stem and circulation-pump fixes; symbol libraries split by category | Complete | v23 |
| 0.20.0 | Large-project performance, code health, testing gates, shell polish and independent reference page navigation | Complete | v23 |
| 0.21.0 | PDF export, editor and App-flow splits; light, grey and navy themes with System mode | Complete | v23 |
| 0.22.0 | Medium Gray default theme, Dark Gray/Dark Jade rename, expandable tool rail, Project settings categories and colour hardening | Complete | v23 |
| 0.22.4 | Windows touchpad pinch-to-zoom | Complete | v23 |
| Import pages | Import pages from another project with thumbnails, partial imports, page-scoped layers and one-step undo | Complete | v23 |
| 0.23.0 | Foundation: conditional saves and backups, scoped recovery and leases, stable page IDs (schema 24), managed source copies (schema 25), integrity doctor, OCG/annotation export and robustness gates | Complete | v25 |
| 0.24.0 | File safety completed: security audit and CSP/capability hardening, path and package limits, dependency advisory gate, adversarial corpus, autosave preference, recovery center and byte budget, backup manager with relative-link restore, true view-only, status popover and conflicted-copy management | Complete | v25 |
| 0.25.0 | Pages and workspace: page drag-and-drop and keyboard reorder, PDF/TIF drop on Pages, undoable reorder and insert, page status badges and filters, page context menu, one shared list interaction model, import provenance, doctor sources with managed-copy cleanup and repair preview, layer hierarchy with nested OCG export (schema 26), TIF **Replace source…** and extra codecs, preflight relink, Rust source budget and model-boundary gates | Complete | v26 |
| 0.26.0 | Panels and demo: Layers sections with bulk actions and page-scoped drag/search, flat Pages list with source lines and view options, Preferences cards and a visible scrollbar, autosave focus fix, deterministic PDF metadata, and an operation card page in the demo | Complete | v26 |
| 0.27.0 | Limits and lifecycle: package and managed-copy write caps with a free-space check, stale-temporary cleanup, explicit **Remove unused drawings…** in the project doctor, managed-copy replacement hygiene, Windows Rust path tests and a write-guard fix, SHA-pinned actions and the docs/capture/Rust module gates, edit-safe shell rendering, a source check that no longer emits a save, themed Layers surfaces, and the colour-scan/OCG decisions | Complete | v26 |
| 0.28.0 | Release candidate for 1.0: schema 27 colour-scan derived-PDF cache, ISO nested OCG `/Order`, import preflight relink from the picker, accessibility/touch-target/UI-scale/performance gates in CI, Light Green contrast fix, automated macOS artifact verification and the accepted `glib` position | Complete | v27 |
| Drift Slice 1 | Data foundation and the first room-to-schedule loop: custom field definitions and field sets, spaces with derived areas, live schedules and summary cards, placed tables with PDF output, and the CSV round-trip (schema 28) | Complete | v28 |
| Takeoff UI | One takeoff vocabulary (**Takeoff**, **takeoff table**, **Order…**), the Takeoff settings hub (**Objects**, **Fields**, **Tables**, **Cards**) and the standard takeoff table created on first placement | Complete | v28 |

**0.27.0** ships this work; its scope, decisions and follow-ups are recorded in
[`plan/0.27.md`](plan/0.27.md), [`plan/0.27-handover.md`](plan/0.27-handover.md),
[ADR 0015](adr/0015-colour-scan-storage.md) and
[ADR 0016](adr/0016-optional-content-export-shape.md).

**0.28.0** shipped as the release candidate for 1.0.0. Schema 27 makes the
colour-scan derived PDF a rebuildable cache beside the project, the ISO array
form fixes optional-content nesting in Firefox and pdf.js, and the preflight
**Relink…** is reachable from the import picker. The accessibility, touch-target,
UI-scale and performance gates run in CI, and the macOS artifact is verified
automatically. There is no Mac hardware and no signing identity, so the physical
install is unverified and the builds stay unsigned. After 0.28.0 the project
decided to keep 1.0 deferred rather than freeze on schema 27; schema 28
continues the foundation in the 0.29.0 development line. See
[`plan/0.28.md`](plan/0.28.md), [`plan/0.28-handover.md`](plan/0.28-handover.md)
and epic [#261](https://github.com/MajorJohnDoe/gridscalr/issues/261).

<!-- schema-freeze: 34 -->

**Schema status:** Schema 34 is the current project-file format. Schema 28 was
the frozen 1.0 format and carries Drift Slice 1; schema 29 added stored takeoff
templates and a per-item takeoff-exclusion flag, schema 30 added the optional
project Verktygslådan tool chest (`toolChest`) plus the optional `dynamicText`
token record on text-bearing items (ADR 0018), schema 31 added the Phase 2 Tool
Chest resource shapes, content-addressed asset fields and normalized sanitized
SVG artwork (ADR 0019), schema 32 added optional local `clipPath` definitions
and references to normalized SVG artwork without changing old projects (ADR
0020), schema 33 adds the explicit opaque `rawSvg` content-addressed asset and
resource kind for the explicit native-renderer fallback without changing old
projects (ADR 0021), and schema 34 adds ordered Tool Chest subgroups and
optional tool membership without changing old projects. The migration ladder,
the compatibility promise and the committed `schema 1–34` corpus ends at 34: a 1.0 project always loads in every
later 1.x, and every later bump needs a deterministic migration from the
previous schema, its own committed fixture, round-trip and determinism tests,
and the updated status lines, not a routine bump. `1.0.0` shipped on schema 28;
a schema 28 project opens in this build with no behaviour change (empty
templates, no tool chest, every item counted), and an older build refuses a
schema 34 file instead of dropping the new data.

**Verktygslådan (Tool Chest) — Phase 1 core** is complete on schema 30
([#573](https://github.com/MajorJohnDoe/gridscalr/issues/573), epic
[#572](https://github.com/MajorJohnDoe/gridscalr/issues/572), ADR 0018): user
tool sets in the project and on this computer, takeoff-template reference
tiles added from **Save as template…**, independent copy semantics with
`copiedFrom`, copy-on-place tools, dynamic text tokens, per-set
`.gridscalr-tools` export/import and opt-in local sets in project packages.
**Verktygslådan Phase 2A resources foundation** adds schema 31, the
content-addressed asset/resource model, the IndexedDB computer library with
transactional legacy migration and fallback, resource budgets, GC and
thumbnail LRU, `.gridscalr-tools` version 2, package resource plumbing and the
manager Storage view; image (2B), sanitized SVG (2C), field-set (2D) and
composition (2E) user flows remain their own phases.
**Raw SVG fallback, Phase 1 (schema 33)** adds the additive `rawSvg`
asset/resource kind for the explicit native-renderer path (ADR 0021, issue
#612): opaque bounded raw SVG source data URLs keyed by decoded-byte SHA-256,
trusted width/height, project/local-library/exchange-v2/package/doctor/undo
plumbing, a deterministic 32 → 33 migration that adds nothing, schema 1–33
corpus and `fixtures/legacy/schema-33.gridscalr`.
**Verktygslådan manager redesign (schema 34)** adds additive ordered subgroups
(`ToolSet.groups`) and optional tool membership (`ToolChestTool.groupId`), with
a deterministic 33 → 34 migration that adds nothing, schema 1–34 corpus,
`fixtures/legacy/schema-34.gridscalr`, doctor reporting for duplicate, missing
and cross-set group references, the shared workspace dialog shell
(`docs/dialog-guidelines.md`) and the redesigned **Hantera verktygslådan**
library, transfer, drag/drop, exchange, package, storage and help surfaces.
Phase 2 adds the bounded
native Rust renderer commands, guards, bundled Liberation Sans fonts and
release panic containment. Phase 3 adds the shared raster pipeline
(`src/features/rawSvgRaster/`): quantized 256–4096 px display buckets, a
session-only 128 MiB LRU raster cache, a single-flight async scheduler with
preview/sharp/gesture reuse, canvas/PNG/ghost/thumbnail adaptation, 300 DPI-capped
raster PDF embedding with explicit item-naming failures, and desktop-only browser
fallback handling. Phase 4 (issue #615) adds the explicit Tool Chest fallback
flow: the strict sanitizer remains first, accepted SVGs keep the vector path, a
rejected file exposes the per-file **Use raw raster fallback…** action with a
confirmation covering storage, native rendering, paint fallback, limits and
raster PDF, `svg_inspect_raw` runs before any write, Cancel or rejection stores
nothing, the browser fallback disables the action with a visible desktop-only
explanation, raw tools show a **Raw** badge and native raster preview, and save
from placed items, copy across homes, exchange and package flows are covered.
Raw markup never reaches the WebView or DOM.

**Drift Slice 1 — data foundation** is complete on schema 28. It adds typed
custom fields and field sets ([#275](https://github.com/MajorJohnDoe/gridscalr/issues/275)),
a space register with derived room areas ([#278](https://github.com/MajorJohnDoe/gridscalr/issues/278)),
a live schedule engine and Takeoff tab ([#281](https://github.com/MajorJohnDoe/gridscalr/issues/281)),
placed schedule tables with drawing-PDF output ([#284](https://github.com/MajorJohnDoe/gridscalr/issues/284)),
the schedule CSV round-trip ([#287](https://github.com/MajorJohnDoe/gridscalr/issues/287))
and the schema 28 foundation ([#273](https://github.com/MajorJohnDoe/gridscalr/issues/273)).
The hardening and documentation pass is [#292](https://github.com/MajorJohnDoe/gridscalr/issues/292).
The phase decisions and findings are in
[`plan/slice-1-handover.md`](plan/slice-1-handover.md) and
[`plan/drift-slice-1.md`](plan/drift-slice-1.md). It was released as
[`0.29.0`](release-notes/0.29.0.md) on 2026-11-16.

**Takeoff UI** is complete on schema 28
([#299](https://github.com/MajorJohnDoe/gridscalr/issues/299)): the shared
**Takeoff** / **takeoff table** / **Order…** vocabulary
([#300](https://github.com/MajorJohnDoe/gridscalr/issues/300)), the Takeoff
settings hub with the Objects, Fields, Tables and Cards tabs
([#301](https://github.com/MajorJohnDoe/gridscalr/issues/301)), the standard
takeoff table created only by an explicit action and offered at first placement
([#302](https://github.com/MajorJohnDoe/gridscalr/issues/302)), and the
documentation, screenshot and release-note pass
([#303](https://github.com/MajorJohnDoe/gridscalr/issues/303)). No schema field
changed; schema 28 stays the frozen 1.0 format. The Takeoff interaction
effort shipped as **0.30.0** on 2026-11-20
([`release-notes/0.30.0.md`](release-notes/0.30.0.md)) with no schema change, and
the phase records are in
[`plan/takeoff-improvements-handover.md`](plan/takeoff-improvements-handover.md).
The hub and the older Mängd/Order/Spaces dialogs were later superseded by the
unified full-window **Takeoff workspace** (Schedules, Order, Spaces and
Definitions; no schema change).

**Performance panel** shipped as **0.32.0** on 2026-11-23
([`release-notes/0.32.0.md`](release-notes/0.32.0.md)): an opt-in recorder and
movable panel under **Help → Diagnostics** that measures frame time, main-thread
long tasks, named spans, PDF rasterisation and heap, plus the same block in
**Copy diagnostics**. No schema field changed and schema 28 stays the frozen
1.0 project-file format. Issue
[#345](https://github.com/MajorJohnDoe/gridscalr/issues/345); the file-budget
gap it exposed (F-144) was fixed by
[#384](https://github.com/MajorJohnDoe/gridscalr/issues/384), so one
`src/features: 400` directory budget now covers every feature directory,
including one added later.

**Performance 1** shipped as **0.33.0** on 2026-11-24
([`release-notes/0.33.0.md`](release-notes/0.33.0.md)): a repeatable probe
([#352](https://github.com/MajorJohnDoe/gridscalr/issues/352)), a cheaper store
snapshot per edit and gesture ([#354](https://github.com/MajorJohnDoe/gridscalr/issues/354)),
gesture-time content raster reuse ([#357](https://github.com/MajorJohnDoe/gridscalr/issues/357))
and a 64 MiB tile cache for the primary canvas
([#364](https://github.com/MajorJohnDoe/gridscalr/issues/364)). The same release
regroups the File menu ([#369](https://github.com/MajorJohnDoe/gridscalr/issues/369)),
adds **File → Send & share → Send by e-mail…**
([#370](https://github.com/MajorJohnDoe/gridscalr/issues/370)) and updates the
website feature tour and guide pair
([#371](https://github.com/MajorJohnDoe/gridscalr/issues/371)). No schema field
changed; schema 28 stays the frozen 1.0 format. The measured rows are in
[`performance/history.md`](performance/history.md).

**Operation-card fixes** shipped as **0.34.0** on 2026-11-25
([`release-notes/0.34.0.md`](release-notes/0.34.0.md)): the straight-line guide
now survives an I/O rail row ([#377](https://github.com/MajorJohnDoe/gridscalr/issues/377)),
**Connect to channel** marks one exact wire/row crossing in one click
([#378](https://github.com/MajorJohnDoe/gridscalr/issues/378)) and **Continue
line here** appends new segments to the same polyline
([#379](https://github.com/MajorJohnDoe/gridscalr/issues/379)). No schema field
changed; schema 28 stays the frozen 1.0 format.

**Foundation follow-ups and page workspace** are prepared as **0.35.0**
([`release-notes/0.35.0.md`](release-notes/0.35.0.md)): one `src/features: 400`
file budget ([#384](https://github.com/MajorJohnDoe/gridscalr/issues/384)), a
shared transient-overlay registry and schedule totals in the foot line
([#383](https://github.com/MajorJohnDoe/gridscalr/issues/383)), reference-pane
gesture raster reuse and a debug tile probe ([#385](https://github.com/MajorJohnDoe/gridscalr/issues/385)),
the windowed Pages list with bulk page actions and Layers tree roles
([#234](https://github.com/MajorJohnDoe/gridscalr/issues/234)), and `trash`
5.4.0 removing the compiled chrono path
([#306](https://github.com/MajorJohnDoe/gridscalr/issues/306)). No schema field
changed; schema 28 stays the frozen 1.0 format. The tiled-raster
difference was traced to a fractional whole-page crop origin and fixed by
device-aligning the shared crop; the local Linux probe now reports `match` at
every zoom, at DPR 1 and a forced 1.25 density. The WebView2/WKWebView reruns
(run 48626721925) also report strict `match` at zooms 1, 3 and 6 on all three
runners, closing F-150
([#389](https://github.com/MajorJohnDoe/gridscalr/issues/389)).

**Tab strip and light-theme fixes** shipped as **0.36.0** on 2026-11-28
([`release-notes/0.36.0.md`](release-notes/0.36.0.md)): a readable welcome card
and danger buttons in Light Green with per-palette accessibility surfaces
([#413](https://github.com/MajorJohnDoe/gridscalr/issues/413),
[#412](https://github.com/MajorJohnDoe/gridscalr/issues/412)), the **Preview**
command removed so a pinned tab stays pinned
([#414](https://github.com/MajorJohnDoe/gridscalr/issues/414)), `Ctrl+Tab` /
`Ctrl+Shift+Tab` tab cycling and horizontal wheel scrolling
([#411](https://github.com/MajorJohnDoe/gridscalr/issues/411)), tab drag
reordering, page-card drop-to-pin, **Move left** / **Move right**, touch
long-press and a hover page thumbnail, and the tab-strip follow-ups
([#404](https://github.com/MajorJohnDoe/gridscalr/issues/404)). No schema field
changed; schema 28 stays the frozen 1.0 format.

**0.37.0 is the direct-download test build** before the Microsoft Store release
([`release-notes/0.37.0.md`](release-notes/0.37.0.md)): **File → Export →
Print…** hands the drawing PDF to the OS PDF reader
([#446](https://github.com/MajorJohnDoe/gridscalr/issues/446)), the WebView2
runtime is checked before the window opens
([#444](https://github.com/MajorJohnDoe/gridscalr/issues/444),
[#448](https://github.com/MajorJohnDoe/gridscalr/issues/448)), the tiled and
whole-page rasters share one device grid and one cap-bound scale
([#389](https://github.com/MajorJohnDoe/gridscalr/issues/389),
[#450](https://github.com/MajorJohnDoe/gridscalr/issues/450)), the release allows
a Windows-only result
([#452](https://github.com/MajorJohnDoe/gridscalr/issues/452)), and Light Gray
makes eight themes with a fresh screenshot pass
([#54](https://github.com/MajorJohnDoe/gridscalr/issues/54),
[#426](https://github.com/MajorJohnDoe/gridscalr/issues/426)). It is not a Store
package: the first Store version is `1.0.0`. No schema field changed; schema 28
stays the frozen 1.0 format.

**1.0.0 was published** as the first Microsoft Store release and the same direct
download ([`release-notes/1.0.0.md`](release-notes/1.0.0.md)): version `1.0.0`
with schema 28, the `v*` MSIX workflow using the Partner Center identity
([#469](https://github.com/MajorJohnDoe/gridscalr/pull/469)), the tightened MSIX
guards ([#466](https://github.com/MajorJohnDoe/gridscalr/pull/466)) and the
`serde_json` advisory patch ([#470](https://github.com/MajorJohnDoe/gridscalr/pull/470)).
It was tagged and published in December 2026 (GitHub Release live; Store
submission certified and publishing); the maintainer's manual Windows pass
items that remain open are recorded in the release checklist
([#432](https://github.com/MajorJohnDoe/gridscalr/issues/432),
[#433](https://github.com/MajorJohnDoe/gridscalr/issues/433)).

**1.1.0 was published** on 2026-12-12 ([`release-notes/1.1.0.md`](release-notes/1.1.0.md)):
version `1.1.0` with schema 28 unchanged and no migration. It is the latest
published release.

Schema 28 shipped in 0.29.0, not in the released 0.28.0 binary. The quality gate
for 1.0 is unchanged: Windows, macOS and Linux artifacts, the two interface
languages, portable packages, tested large-project performance, and
production-ready save, recovery and source handling. `1.1.0` shipped against
the same gate, not on a date; its manual Windows items remain
maintainer-pending and are not claimed.

Schema history and migration rules are documented in
[`project-file.md`](project-file.md).

## Foundation workstreams

All seven workstreams shipped in **0.23.0**. They remain the quality baseline for
later work: each capability has a plan or ADR, and new foundation modules follow
[ADR 0013](adr/0013-module-first-foundation.md) — 300-line target, 400-line hard
limit, an `index.ts` public surface and no new legacy budget exceptions.

### 1. Save integrity and recovery

**Goal:** no silent overwrite, no lost recovery snapshot, and a clear path back.

- Conditional project writes against the loaded file hash.
- **Save as conflicted copy** as the default conflict action.
- Rolling backups in app data and an explicit **Backup now…** flow.
- Autosave per project and base file version.
- Advisory lock lease with **Open view-only** as the default and an explicit **Take over to edit**.
- Read-back verification and a failed-save relative-path fix.

Plan: [`plan/robustness.md`](plan/robustness.md) · ADR
[0010](adr/0010-project-file-integrity.md) · Issues
[#44](https://github.com/MajorJohnDoe/gridscalr/issues/44),
[#153](https://github.com/MajorJohnDoe/gridscalr/issues/153),
[#154](https://github.com/MajorJohnDoe/gridscalr/issues/154).

### 2. Page and document model

**Goal:** pages can be inserted, reordered, deleted and replaced without breaking
markup references; an empty project is a valid starting point.

- Stable `PageId` and an ordered `PageRecord[]`.
- Empty projects with zero pages.
- Insert, drag-and-drop reorder, duplicate and delete by ID.
- **Replace source…** with page mapping and superseded pages.
- Import preserves one layer per source layer identity across pages.
- Revision comparison matches pages by ID.

Plan: [`plan/robustness.md`](plan/robustness.md) · ADR
[0011](adr/0011-page-list-and-source-replacement.md) · PR
[#152](https://github.com/MajorJohnDoe/gridscalr/pull/152) · Issue
[#155](https://github.com/MajorJohnDoe/gridscalr/issues/155).

### 3. Source storage and relinking

**Goal:** a shared or cloud-hosted drawing cannot change the working geometry
without the user knowing.

**Complete in schema 25** ([#156](https://github.com/MajorJohnDoe/gridscalr/issues/156)).

- Explicit reference and managed-copy modes; package remains transport.
- Verified managed copies in `<project>.drawings/` and **Copy drawing into
  project** for cloud and network sources.
- **Consolidate drawings…**, **Use managed copy** and **Detach from source**.
- Source-changed banner with Reload, Use current, Relink and Copy into project.
  A changed page count routes to **Replace source…**.
- Additive relink by checksum in the project folder and its drawings folder.
- Packages include each managed drawing once.

Plan: [`plan/robustness.md`](plan/robustness.md) · ADR
[0012](adr/0012-source-storage-modes.md) · ADR
[0002](adr/0002-project-package.md) · Issue
[#156](https://github.com/MajorJohnDoe/gridscalr/issues/156).

### 4. Import and merge

**Goal:** bringing pages in from another project is predictable and traceable.

- Preflight report with pages, items, references and missing files.
- Provenance for imported pages and source documents.
- One destination layer per source layer identity, not per page.
- Explicit merge choices when importing the same project again.
- One import remains one undo step.

PR [#152](https://github.com/MajorJohnDoe/gridscalr/pull/152) is merged. The
remaining work is tracked with the integrity and page-model issues
[#155](https://github.com/MajorJohnDoe/gridscalr/issues/155) and
[#157](https://github.com/MajorJohnDoe/gridscalr/issues/157).

### 5. Integrity validation and project doctor

**Goal:** a damaged or imported file opens with a report and a choice, never with
silent data loss.

- Shared project validator with referential-integrity rules.
- Pre-save validation and post-save round-trip.
- Load report for invalid or dropped data.
- Project doctor with repair, read-only open and diagnostics.
- Duplicate-ID and out-of-range page repair.

Implemented in Phase 5 on `feat/157-project-integrity` (PR
[#164](https://github.com/MajorJohnDoe/gridscalr/pull/164)); the import
preflight and provenance work from §4 also lands with it.

Plan: [`plan/robustness.md`](plan/robustness.md) · Issue
[#157](https://github.com/MajorJohnDoe/gridscalr/issues/157).

### 6. Interoperability

**Goal:** a recipient can review the result in the PDF ecosystem without making
the PDF the source of truth.

- Optional PDF optional-content-group (OCG) export.
- Optional standard PDF annotation export.
- Package/share flow that includes drawings once.
- **Compare with disk version** at a save conflict.

This work is additive and follows the integrity work. Implemented in Phase 6 on
`feat/158-interoperability` (PR
[#165](https://github.com/MajorJohnDoe/gridscalr/pull/165)). The flattened PDF
stays the deterministic default; both interoperability options are opt-in.
Issue [#158](https://github.com/MajorJohnDoe/gridscalr/issues/158).

### 7. Performance and test gates

**Goal:** the foundation stays fast and the invariants stay enforced.

- Large-project budgets from [`limitations.md`](limitations.md).
- Stateful and property-based tests for page, import and save flows.
- Conflict, crash and migration-corpus tests.
- Coverage, fuzzing and visual gates in CI.

Implemented in Phase 7 ([#159](https://github.com/MajorJohnDoe/gridscalr/issues/159)):
`tests/robustness/` runs as `npm run test:robustness` and in the normal suite,
and CI names the focused step. The migration corpus covers schema 1–34.

Related: [#52](https://github.com/MajorJohnDoe/gridscalr/issues/52),
[#61](https://github.com/MajorJohnDoe/gridscalr/issues/61),
[#159](https://github.com/MajorJohnDoe/gridscalr/issues/159).

## 1.0 release gate

1.0 is reached when the foundation is stable and these criteria are met. There is
no date and no version-numbered path. The umbrella tracking issue is
[#59](https://github.com/MajorJohnDoe/gridscalr/issues/59).

1. The **Windows** artifacts are built, checksummed, installed and verified on real
   hardware, including the Store package. macOS and Linux artifacts are built and
   checksummed as best-effort downloads, are labelled unverified, and are not part
   of the supported 1.0 claim — the project has no Mac and no Linux desktop to test
   on, and an untestable platform must not be advertised as supported.
2. English and Swedish UI, reports and export formats are complete.
3. A project can be packaged, sent and opened by another person.
4. Large projects meet the documented performance budgets, checked in CI by
   `npm run check:performance` and recorded in the release pull request.
5. Saving, recovery, diagnostics and project metadata are production-ready.
6. Concurrent editing and source-storage behaviour are documented and tested.
7. Packaged desktop smoke tests pass on every platform CI builds, and the Windows
   package is additionally installed and exercised by hand before the release.
8. The schema and migration promise are frozen and documented.
9. No P0/P1 bugs, no unaccepted dependency alerts, and the release checklist is
   complete.
10. The Tauri capability, CSP and path-handling review is complete.
11. Coverage, fuzzing and visual regression gates are part of CI.
12. The accessibility, touch-target and UI-scale gates run in CI, the manual
    canvas and keyboard checklist is complete for the release, and the baseline
    results are recorded in the release pull request.

Related: [#53](https://github.com/MajorJohnDoe/gridscalr/issues/53),
[#54](https://github.com/MajorJohnDoe/gridscalr/issues/54),
[#55](https://github.com/MajorJohnDoe/gridscalr/issues/55),
[#62](https://github.com/MajorJohnDoe/gridscalr/issues/62).

Microsoft Store distribution, the update model and the dual-install file
association are recorded in
[`plan/store-distribution.md`](plan/store-distribution.md); the ordered work is
epic [#433](https://github.com/MajorJohnDoe/gridscalr/issues/433). An unsigned
MSIX can now be built and is verified in CI, and the Partner Center identity is
configured as GitHub Actions repository variables, but **nothing is published**:
there is no Store submission, no clean-machine install result and no tagged
1.0.0 yet.

## Backlog and candidates

These are candidates, not promises. Create an issue before implementation; keep
the problem, scope, non-goals and acceptance criteria in the issue.

- Code signing and macOS notarization — [#56](https://github.com/MajorJohnDoe/gridscalr/issues/56).
- Full Swedish user guide, workflows and additional languages —
  [#57](https://github.com/MajorJohnDoe/gridscalr/issues/57).
- Project templates for recurring properties and portfolios.
- Facility symbol quantities in the procurement report.
- Snap directly to PDF vector geometry as a separate spike.
- Semantic PDF vector comparison as a separate spike.
- Additional OCR languages with matching traineddata and license review.
- Wall and ceiling areas from length × height, and elevation-aware slopes.
- Custom measurement fields for richer door, window and equipment schedules.
- Statutory area classification (BTA/BRA/NTA/LOA) only with an explicit decision
  and a separate validation model.
- Read-only package review mode for contractors without edit access.
- Automatic update check only with an explicit local-first decision.
- Custom symbol uploads and custom count artwork.

## Deferred by design

These are known gaps, not bugs. See [`limitations.md`](limitations.md) for the
full list.

- No cloud sync, accounts, collaboration or automatic updates.
- Page insert, reorder, duplicate, delete and source replacement are explicit
  structural actions. Imports append by default, but append-only is no longer a
  model rule.
- Markups are stored in the project. The flattened PDF remains the deterministic
  export; opt-in optional-content layers and review-only annotations are
  additive and never make the PDF the source of truth.
- Images are embedded in the project file. External image assets are only worth
  adding if project size becomes a practical problem.
- Ordinary PDFs are referenced or managed-copied, not base64-embedded in the
  project JSON. Packages carry them for transport.
- Quantity reports are CSV, XLSX and PDF. The Excel workbook is derived on demand
  and never replaces the item data.
- The symbol library is built in; custom symbol uploads and symbol quantities in
  the procurement report are not supported.
- Count types are limited to door, window, radiator, fixture and other.
- Count schedules for doors, windows and fixtures have no width, height or fire
  rating fields.
- Rectangle and ellipse quick areas cannot be rotated.
- Text notes do not wrap in a fixed box; `Shift+Enter` inserts a line break.
- The in-app help is complete in English and Swedish (quick start, user guide,
  workflows and keyboard shortcuts, with matching screenshots); the Swedish
  help shipped after `1.0.0`, so a `1.0.0` install falls back to the English
  full guides.

## Open decisions

| Decision | Current position |
| --- | --- |
| Concurrent project edits | Complete in 0.24.0: conditional writes, conflicted-copy management, autosave preference, recovery center and byte budget, backup manager, advisory leases, true view-only with explicit takeover and the project status popover. See [ADR 0010](adr/0010-project-file-integrity.md). |
| Page order | Complete in schema 24: ordered `PageRecord[]`, stable page IDs, insert/reorder/duplicate/delete, empty projects and **Replace source…**. See [ADR 0011](adr/0011-page-list-and-source-replacement.md). |
| Source storage | Complete in schema 25: explicit reference and managed-copy modes, consolidation, detach, the source-changed banner, relink and package inclusion. The managed folder is fixed at `<project>.drawings/`; see [ADR 0012](adr/0012-source-storage-modes.md). |
| Layer hierarchy | Complete in schema 26: optional `parentId`, tree order, visibility/lock inheritance, subtree deletion and page-removal keep rules, the Layers panel tree with inherited-state indicators and subtree duplication, and nested optional-content headings in the PDF export. Grouping never restacks a drawing. See [ADR 0014](adr/0014-layer-hierarchy.md). |
| Custom fields, spaces and schedules | Complete on schema 28 in 0.29.0: typed custom fields and field sets, the space register with derived-area rules, schedules and placements, card visibility settings and `summaryRole` on categories and count types. The Takeoff settings hub and the standard takeoff table followed in the Takeoff UI effort (#299), then were superseded by the unified full-window Takeoff workspace (no schema change); `1.0.0` shipped from schema 28 and `1.1.0` shipped on 2026-12-12 on the same schema. See [`plan/drift-slice-1.md`](plan/drift-slice-1.md) and [`plan/takeoff-handover.md`](plan/takeoff-handover.md). |
| Windows code signing | Deferred. Unsigned installers, checksums and SmartScreen instructions. Revisit in [#56](https://github.com/MajorJohnDoe/gridscalr/issues/56). |
| macOS signing and notarization | Deferred. Document the Gatekeeper path. Revisit in [#56](https://github.com/MajorJohnDoe/gridscalr/issues/56). |
| Windows and Linux ARM64 | Deferred until there is demand. |
| Linux GTK advisory | Cleared by the December 2026 dependency updates: `tauri` 2.13 / `gtk` 0.19 resolves `glib` 0.22.11, past the 0.20 fix for `RUSTSEC-2024-0429`, so no allowlist entry remains for it. The Linux-only `zbus` unmaintained notices stay accepted until 2027-02-15 ([#21](https://github.com/MajorJohnDoe/gridscalr/issues/21)); the Tauri 3 / GTK4 migration ([#270](https://github.com/MajorJohnDoe/gridscalr/issues/270)) is no longer needed to clear `glib`. |
| Full Swedish help | Complete: quick start, user guide, workflows and keyboard shortcuts in Swedish, with Swedish screenshots ([#490](https://github.com/MajorJohnDoe/gridscalr/pull/490), [#492](https://github.com/MajorJohnDoe/gridscalr/pull/492), [#493](https://github.com/MajorJohnDoe/gridscalr/pull/493)). |
| External image assets | Deferred until embedded project files become too large in practice. |
| TIF codecs beyond CCITT G3/G4 | Shipped in 0.25.0: no compression, PackBits, LZW and Deflate with predictor 2, JPEG-in-TIFF and stripped or tiled layouts. Palette colour, JPEG 2000, tiled JPEG, tiled CCITT, per-strip old-style JPEG without a complete stream and YCCK stay rejected with a reason. [#58](https://github.com/MajorJohnDoe/gridscalr/issues/58) is complete. |
| Revision comparison scope | Shipped with visual overlay, side-by-side and a markup diff. Semantic PDF vector diff is a separate spike. |
| OCR engine | Bundled Tesseract.js with English and Swedish models. Additional languages require new traineddata assets and license review. |
| PDF vector geometry snapping | A candidate spike, not scheduled. |
| Count schedule attributes | Not scheduled; no width, height or fire rating. |
| Statutory area classifications | Not implemented. BTA/BRA/NTA/LOA are not calculated; categories and rooms are user-defined. |
| Theme | Steel is the default; Medium Gray, Light, Light Gray, Dark Gray, Navy and Slate are optional, with System following the OS preference. |
| Project package format | Standard `.gridscalr.zip` with manifest and relative paths. See [ADR 0002](adr/0002-project-package.md). |
| 1.0 | A quality gate, not a schedule. See the release gate above. |

## Technical debt and post-release refactors

These are internal improvements, not user-facing promises. Record concrete
items as GitHub issues with the `tech-debt` or `refactor` label rather than
anonymous `TODO` comments in code; see **Issue tracking** in `AGENTS.md`.

During the foundation phases, larger out-of-scope findings are recorded as one
row with an owner issue in
[`plan/foundation-findings.md`](plan/foundation-findings.md) and triaged at each
phase exit.

The next planned splits are sequenced in
[`plan/post-0.20-refactor.md`](plan/post-0.20-refactor.md).

- Split the PDF exporter by item family — [#126](https://github.com/MajorJohnDoe/gridscalr/issues/126).
- Split inline editors by editing family — [#127](https://github.com/MajorJohnDoe/gridscalr/issues/127).
- Extract the remaining `App.ts` flows — [#128](https://github.com/MajorJohnDoe/gridscalr/issues/128).
- Lazy-load the PDF.js renderer so the welcome screen and project shell do not parse the PDF runtime before a drawing is opened.
- Replace full-snapshot history for large projects.
- Audit Tauri capabilities, CSP and dependency surface — [#62](https://github.com/MajorJohnDoe/gridscalr/issues/62).
- Close out the Linux `glib` advisory tracking ([#21](https://github.com/MajorJohnDoe/gridscalr/issues/21)): the December 2026 dependency updates moved `tauri` to 2.13 / `gtk` 0.19 / `glib` 0.22.11, clearing `RUSTSEC-2024-0429` without the Tauri 3 migration ([#270](https://github.com/MajorJohnDoe/gridscalr/issues/270)); the accepted Linux-only `zbus` unmaintained notices remain until 2027-02-15.
- Further splits of `CanvasView.ts`, `labelLayout.ts`, `sheetTemplate.ts` or the symbol libraries are opportunistic only if those files grow again.

## Project operations

- The repository is public and MIT licensed. Releases are cut manually from tested
  artifacts; see [`releasing.md`](releasing.md).
- The release workflow builds Windows, macOS and Linux from one tag; see [`releasing.md`](releasing.md).
- CI runs lint, frontend tests, build, UI smoke tests and canvas regressions on
  Ubuntu, plus `cargo fmt`, `cargo check` and the Rust unit tests.
- The bilingual landing page and feature tour are generated from `site/` and
  deployed to GitHub Pages by `.github/workflows/pages.yml`. English pages are at
  `/` and `/features/`; Swedish pages at `/sv/` and `/sv/funktioner/`.
- `site/release.json` is the single source for the displayed release version,
  date, notes URL and download asset links. It is updated for every tagged release.
- `main` is protected and requires both CI jobs. Dependabot proposes weekly
  dependency updates.
