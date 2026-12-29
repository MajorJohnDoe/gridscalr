# Project files


A `.gridscalr` file is UTF-8 JSON. It contains one or more document references,
per-page calibrations and locations, settings, categories, saved Markups views,
layers, markup items, and embedded images. Ordinary PDFs are **never** base64
embedded: each source document is either a path reference or an explicit managed
copy inside the project folder. Two derived PDFs may carry bytes through the
existing optional `DocumentRef.embeddedPdf`: a TIF's converted PDF, which is
embedded or held in a rebuildable cache because the scan cannot be read directly
at render time, and a **Create from selection** page-excerpt PDF that is not yet
in a managed file (an unsaved desktop project, the browser fallback or a
copy/download).

Those derived PDFs are the only places where base64 bytes can dominate the file.
A 1-bit CCITT scan stays near its source size, but a decoded colour sheet adds
several megabytes per page and every save rewrites them. Schema 26 keeps that
shape; schema 27 makes it optional and adds an explicit, rebuildable
derived-PDF cache marker. A derived excerpt reuses that optional field without a
schema change and only while the PDF document has no source path or relative
path: its checksum is verified on load, desktop save materializes it into
`<project>.drawings/` and clears the field before the project JSON is written,
and replacing, reloading, relinking or accepting a new source clears both the
pending and embedded bytes. A PDF document with both a path and embedded bytes
uses the path; the project doctor reports it as `embeddedExcerptWithPath` and
the next save drops the stale bytes. Ordinary source PDFs are still never
embedded. [ADR 0015](adr/0015-colour-scan-storage.md) records the measured size
budget and the cache design.

Schema 25 implements the source storage modes described in
[ADR 0012](adr/0012-source-storage-modes.md) on top of the explicit page list
from schema 24 ([ADR 0011](adr/0011-page-list-and-source-replacement.md)). Schema
26 adds the optional layer hierarchy described in
[ADR 0014](adr/0014-layer-hierarchy.md). Schema 27 makes a TIF document's derived
PDF optional and adds the derived-PDF cache marker. Schema 28 starts the drift
data foundation: custom fields, field sets, spaces, schedules, schedule
placements and summary settings. Schema 29 adds stored takeoff templates and
an optional per-item exclusion from takeoff quantities on top of schema 28.
Schema 31 adds the Tool Chest asset/resource shapes and normalized SVG
artwork, schema 32 adds local SVG `clipPath` data to that artwork, and schema
33 adds the explicit opaque `rawSvg` content-addressed asset/resource kind for
the explicit native-renderer fallback. This document describes schema 33.

## Schema status and migration promise

<!-- schema-freeze: 34 -->

Schema 34 is the current project-file format. It supersedes schema 33 (the
explicit `rawSvg` asset/resource kind for the native Rust SVG renderer fallback,
ADR [0021](adr/0021-raw-svg-fallback-renderer.md)), which superseded schema 32,
which superseded schema 31 (the Phase 2 Tool Chest shapes: image, SVG, field-set
and selection tools, content-addressed asset fields and normalized sanitized SVG
artwork) and schema 30 (`toolChest` and `dynamicText`) on the frozen schema 28
format shipped by 1.0.0. Schema 34 is additive: it adds ordered `groups`
(`{ id, name, order }`) on a Tool Chest set and an optional `groupId` on a tool
inside that set. It adds no top-level array, no second storage channel and no
content to existing files; the 33 → 34 migration adds nothing. Schema 32 is
also additive: it extends normalized `SvgArtwork` with optional local
`clipPath` definitions and references without requiring a new field or adding
content in old projects (ADR
[0019](adr/0019-tool-chest-resources-schema-31.md),
[0020](adr/0020-svg-sanitizer-and-rendering.md)). The promise is backward
compatibility, not immutability:

- a project written by 1.0, or by any later 1.x release, always loads in every
  later 1.x release;
- every later bump of `SCHEMA_VERSION` ships a deterministic migration from the
  previous schema, a committed fixture for the new schema, round-trip and
  determinism tests, and
  an entry in the `fixtures/legacy/` corpus, which keeps extending from 1 and is
  never replaced;
- an older build that meets a newer file refuses it with
  `projectFile.newerVersion`; it never guesses at a format it does not know;
- the schema status markers in this document, `README.md`, `docs/roadmap.md`
  and `AGENTS.md`, and `SCHEMA_VERSION` in `src/model/types.ts`, move together
  with the bump. `tests/robustness/schemaFreeze.test.ts` requires each of those
  four files to carry exactly one `<!-- schema-freeze: <version> -->` marker
  whose number equals `SCHEMA_VERSION`, and fails naming the file and the
  number it expected when a marker is missing, duplicated or stale.

Bumping `schemaVersion` because the app version changed remains forbidden. 1.0
itself stays deferred until the quality gate in
[`roadmap.md`](roadmap.md#10-release-gate) is met; freezing the schema does not
freeze the release.

Adding a project field is a schema change: update `src/model/types.ts`, the
normalizer in `src/io/projectFile/`, serialization, migration and round-trip tests
(including a committed fixture for the previous schema), `README.md` and this
document's schema status together. Never persist array indexes or display page
numbers as references; every persistent entity needs a stable unique ID and page
references use `PageId`.

Drawing PDFs, optional-content layer groups and review annotations are export
artifacts. They are generated on demand, are not stored in the project and are
never read back. Interoperability export options therefore do not change the
schema.

Schema version 2 added optional per-item `visible` and `locked` flags. Schema version 3 added project categories, category/room fields on measurements, area add/subtract, count items, and quantity settings. Schema version 4 added quick-area shapes, manual 1:N scales, per-page scale locks, and the snap distance setting. Schema version 5 added embedded image assets and image items. Schema version 6 replaces the single `document` reference with a `documents` array and adds embedded PDFs for TIF documents.

Version 1–5 projects load normally and are migrated to schema 34: the old `document` entry becomes the first element of `documents`, numeric page references are converted to stable page IDs, and every document becomes an explicit reference. Version 6 projects keep each document's pages in order. Schema 7 adds optional removed-page lists (`excludedPages`) so individual pages can be deleted without rewriting the source files. Schema 8 adds project stamp presets, cloud scallop/box sizing, and the cloud, callout, stamp, revision-delta, and area-highlight markup kinds. Schema 9 adds optional manual measurement-label offsets, label connection points, and dashed length measurements. Schema 10 adds the optional `smartLengthUnits` setting; missing values default to on. Schema 11 adds page names, page-scoped layer visibility and lock overrides, layer home pages, and copied-page document references. Schema 12 adds optional page building/floor labels and project-stored Markups views with column, filter, grouping and sort settings. Schema 13 adds vector facility symbols with a stable `symbolId`, category-derived colour, rotation, and optional inspection status. Schema 14 adds the optional `symbolSize` on facility symbols; a missing value renders the 24 pt default. Schema 15 adds the optional measurement `labelSize` override and the project `labelSize` and `compactAreaLabels` settings; missing values use a 6 pt label and the full `Perimeter` wording. Schema 16 adds the optional area `labelFit` position, which keeps the label inside the area and fits its size to the available space. Schema 17 adds optional per-page OCR data (`ocr`) with words, bounding boxes, language and engine metadata, and the source document checksum/page used to invalidate stale OCR. Schema 18 adds the radius, diameter and three-point arc measurement kinds; they use the existing points and scale fields. Schema 19 adds angle, slope and volume measurement kinds; volumes store an optional `depth` in the project length unit and use the existing polygon points. Schema 20 adds ordered project count types (`countTypes`) with a stable id, label and one of the built-in glyphs, plus an optional `countQuantity` on count items. Schema 21 adds reusable Count tool presets (`countPresets`) and count-type columns, filters and grouping in saved Markups views. Schema 22 adds optional procurement metadata (`metadata`) for facility, client, project number, revision, author, report date, report title and notes, plus an optional report-logo reference (`reportLogoAssetId`) to an embedded project image asset. Missing metadata migrates to empty values and a missing or invalid logo reference is dropped. Schema 23 adds template sheet documents (`kind: "template"`) with a stable template id and version, a paper size (`A3` or `A2`) and a string map of title-block or table field values. `sheet.details` stores the optional multi-line system/equipment block; field values may contain explicit newlines. A template document has no source file, exactly one page and an empty checksum. Missing or invalid template metadata falls back to the built-in drawing frame; unknown field ids are preserved. Schema 23 also adds project line types (`lineTypes`) for schematic media classes, and the `polyline` and `rail` item kinds. Polylines store an optional `lineTypeId` and dashed style; rails store editable `rows`, row spacing and badge/legend toggles. Text boxes may carry an optional `runs` array of formatted ranges (`text`, `bold`, `italic`, `underline`, `size`, `color`); `text` remains the plain-text fallback, so older boxes open unchanged and the schema version does not change. Symbols may also carry an optional free-text `tag` and a `tagOffset`; neither is numbered automatically. Missing count types migrate to the five built-in definitions, missing quantities mean one piece, unknown item ids fall back to `other`, and built-in types cannot be deleted. Text, callout, and cloud items also store optional `textBold`, `textUnderline`, and `textAlign` fields; missing values mean regular weight, no underline, and the kind's default alignment. Schema 24 replaces numeric page identity with an ordered `pages` array of `PageRecord` objects. Each record has a stable `id`, a `documentId`, a 1-based source-local `localPage` and a `state` object that holds the calibration, scale lock, name, building, floor and OCR data that used to live in the numeric `pages` map. Items store `pageId` instead of `page`; layers store `homePageId` and key `pageState` by page ID. Page numbers are derived from array order and are never stored. A project may have zero pages and zero documents; empty is valid. `DocumentRef.superseded` marks a source whose remaining pages were not mapped during **Replace source…**. Migration from schema 23 builds the page list in document order from `documents` and `excludedPages`, assigns deterministic IDs, moves each numeric page state into the matching record, and reports invalid numeric references instead of silently remapping them. Old page state beyond the last included page is reported and not kept. Measurements are assigned to the `Other` category when needed, areas default to `add` and `polygon`, and missing quantity and snap settings get safe defaults. Reference calibrations without `source` become `reference`; invalid manual scales and locks without a scale are dropped. Quick rectangle/ellipse data with extra points is trimmed to the two defining points, and unknown shapes fall back to polygon. A category may omit `wastePercent` and `roundingStep` to inherit the project defaults. Image items without a valid embedded asset or a valid two-corner geometry are dropped; old projects start with an empty `assets` map. Saved Markups views with missing categories or unknown columns are repaired on load. Unknown symbol ids are preserved and render as a safe fallback; invalid statuses are dropped. Schema 25 adds an explicit source storage mode. Each document may carry `storage: "reference" | "managed"`, plus optional `originalPath` and `originalSha256` provenance for a managed copy. A managed copy is stored in the sibling folder `<project>.drawings/<safe-name>-<hash8>.pdf` and referenced through `relativePath`; `path` is the current session's resolved absolute path. Migration from schema 24 sets `storage: "reference"` on every document and does not copy, move or rewrite any source file. The TIF embedded-PDF exception is unchanged. Schema 26 adds an optional `parentId` on a layer. A layer without `parentId` is a root; a layer that other layers point at acts as a group and may hold its own items. Sibling order is the order of the `layers` array, so there is no second order field, and paint order stays array order. Effective visibility is the layer's own visibility **and** every ancestor's visibility on that page; effective locking is the layer's own locking **or** any ancestor's locking. A hidden group hides its subtree; a locked group locks its subtree. A parent and its children must share `kind`. Deleting a layer deletes its subtree after confirmation, and a page deletion keeps a group while any descendant is still referenced. Migration from schema 25 adds nothing: every existing layer becomes a root, every layer, item, page and document ID is preserved, and no ID is generated. An unresolved `parentId` is reported as `missingLayerParent`, a loop as `layerParentCycle` and a cross-kind link as `layerParentKindMismatch`; the stored value is preserved for the project doctor rather than silently dropped or reparented. Schema 27 makes `DocumentRef.embeddedPdf` optional for a TIF document and adds an explicit `derivedPdf` cache marker. The same optional field also holds a derived **Create from selection** excerpt PDF while the document has no source path or relative path and is not yet materialized in `<project>.drawings/`; an ordinary source PDF never uses it. The marker records the source TIF SHA-256, the converter version that produced the derived PDF, the page count of the derived PDF and the cache file path relative to the project folder. A TIF document carries either the embedded bytes or the marker, never both; when a file contains both, the embedded bytes win and the marker is reported and removed. A cache is an artifact, never a source of truth: it may be reused only while the source hash, converter version and page count all still match the document, and any mismatch is a rebuild. Migration from schema 26 adds nothing: every TIF keeps its embedded PDF byte for byte, every document, page, layer and item ID is preserved, and the rendered result is unchanged. A marker found in pre-27 data is ignored and counted in the load report, and a TIF document with neither form keeps the existing hard error instead of opening a page with no content. A missing marker, an invalid marker and a stale key are reported by the project doctor as `tiffDocumentWithoutDerivedPdf`, `invalidDerivedPdfCache` and `derivedPdfCacheStale`. The cache itself lives in the sibling folder `<project stem>.derived/` and its file name is the key: `<sourceSha256 first 16>-v<converterVersion>-p<pageCount>.pdf`. GridScalr builds it when a scan is imported into a saved project and when an embedded document is saved with a reachable scan, reuses it on open only while the key matches, and rebuilds it silently from the scan on a mismatch or a missing file. A located scan must match the document's SHA-256. When neither the cache nor the scan can be found, one dialog offers **Locate the scan…** and the project is not opened on a blank page. A document whose cache cannot be written keeps its embedded PDF, so a save is never lossy. `DocumentSourceInfo.passthrough` records that every page kept its compressed source strips (CCITT G3/G4 or JPEG-in-TIFF): such a derived PDF is about the size of the scan, so it stays embedded and never acquires a cache entry. Schema 28 adds the data foundation: ordered `fieldDefinitions` with a stable id, immutable per-scope `key`, type, scope, options, validation and display order; `fieldSets` as named subsets of those fields; `spaces` as a building/floor/room/zone register with an optional `parentId`, room number, name, floor, usage, status, `areaMode` and an optional manual `areaM2`; `schedules` as live table definitions over measurements or spaces with columns, filters, grouping, sorting and totals; and `settings.summary` with the four summary cards. A measurement may carry an optional `spaceId` (area measurements only) and a `custom` object keyed by field id. A drawing item of kind `schedule` stores `scheduleId`, an optional `rowStart`, `rowLimit`, `showHeader` and `showTotals`; its rows are computed from the schedule when it is drawn. Migration from schema 27 adds the empty arrays and the default summary cards and does nothing else: existing `room` strings stay untouched, no space is created from them, no category or count type receives a `summaryRole`, and no item receives `spaceId` or `custom`. Schema 29 adds optional `takeoffTemplates`: each template has a stable id, a name and a `snapshot` with its own format `version` (currently `1`) holding by-value copies of categories, count types, field definitions, field sets and schedule definitions, plus optional summary-card settings and project quantity defaults. Card sources are the `summaryRole` values on the copied categories and count types; per-category waste and rounding ride on the copied categories. It also adds the optional per-item `excludedFromTakeoff` flag: only `true` is stored, and missing or `false` means the item is counted. An excluded item still renders, hit-tests and exports as drawing content; it simply contributes to no quantity, order quantity, schedule row, summary card or derived space area. Built-in default categories carry an optional stable slot `key` (for example `floor`) in schema 29 so a template can reuse the project's default category without matching on its editable, localized name; `settings.quantity` and a snapshot's `quantity` may carry an optional `tableWidthMm` (the default placed-table width a template proposes). Migration from schema 28 adds nothing: the template list starts empty, every item is counted, and every existing ID is preserved. References inside a snapshot that do not resolve inside that snapshot are kept at parse and reported by integrity validation, never silently dropped or remapped. Fields that only schema 28 defines are ignored in a pre-28 file because the version they name did not exist yet; the same rule ignores templates and exclusion flags in a pre-29 file. Schema 30 adds the optional project tool chest `toolChest: { version: 1, sets: ToolSet[] }` for Verktygslådan (ADR 0018): each set has a stable `id`, name, icon from a closed catalogue, optional palette colour, tags, optional description, favourite flag, display `order`, `revision` counter, optional `copiedFrom` provenance `{ store, setId, revision, exportedAt? }` and a mixed list of tools. A tool stores `{ id, name, type, mode, payload?, templateRef?, tags, favorite, createdAt, updatedAt }`; `type` is `measure`, `count`, `symbol`, `stamp`, `text`, `shape` or `templateRef` and `mode` is `properties`, `copy` or `apply`. Copy-mode tools keep an item snapshot in `payload.itemTemplate` with no identity or placement timestamps; properties-mode tools keep their underlying item/canvas kind in `payload.itemKind` without geometry and reuse the stored style and settings as session defaults when armed; measure/count tools keep category/count-type ids as intent and are resolved when placed. A `templateRef` tool stores only `{ owner, templateId }` — no snapshot; project sets may reference project or factory templates, local sets local or factory templates. It also adds an optional `dynamicText: { template, resolved, resolvedAt }` on text-bearing items (`text`, `textbox`, `callout`, `cloud`, `stamp`, `delta`); the item's ordinary `text` field stays the visible editable snapshot and rendering/export never evaluate tokens. The schema 29 → 30 migration adds nothing: no empty `toolChest`, no demo set, no `dynamicText`; pre-30 `toolChest` data and `dynamicText` records are counted and ignored because those versions did not exist yet. An older build refuses a schema 30 file through `projectFile.newerVersion`. The computer home is an app-local library outside the project file; it is never embedded into a project automatically, and `.gridscalr-tools` exchange files carry one or more sets with a format version, export metadata, sources and a SHA-256 manifest over the sets payload. Schema 31 adds the Phase 2 Tool Chest contract on top: `ToolType` gains `image`, `svg`, `fieldSet` and `selection`; `ToolPayload` gains optional content-addressed resource references (`assetHash`, `assetKind`, `widthPt`, `heightPt`, `imageMode`), a by-value field-set snapshot (`fieldSet`) and a composition snapshot (`selection`); and `Project.assets` gains optional `kind` (`png`, `jpeg` or `svg`), `sha256` and normalized `svg` artwork. Under schema 31/32 raw SVG markup is never stored as normalized artwork; schema 33 adds the explicit opaque `rawSvg` fallback kind described below. SVG resources carry a normalized primitive model (`SvgArtwork`) with a viewBox, primitives, style fields and declared element, path-point and depth counts, validated for finite bounded geometry, safe paint strings and the 2 MiB / 4,000-element / depth-32 / 100,000-point limits. The 30 → 31 migration adds nothing: no `toolChest`, no resources, no tools, no field-set or composition snapshots and no artwork; pre-31 tool types and payload/asset fields that only schema 31 defines are counted and ignored, every existing id, item, page, layer, document, asset, template, set, tool and `dynamicText` record is preserved, and an older build refuses a schema 31 file through `projectFile.newerVersion`. A pre-31 asset remains valid with no `kind` or `sha256`: kind is inferred from its MIME type and the project doctor reports the missing hash as a warning until a later edit or export writes it. Content-addressed dedup uses SHA-256 over final stored bytes (decoded PNG/JPEG bytes, or canonical sorted-key JSON of the SVG artwork); the doctor reports invalid, duplicate or missing hashes, invalid asset kind/MIME pairs, invalid SVG artwork bounds (including the 2 MiB canonical byte limit), non-empty raw SVG `data` (`invalidSvgAssetData`), malformed resource references, missing referenced project resources and broken field-set/selection snapshots, preserving invalid references rather than remapping or dropping them. SVG assets always normalize and serialize with `data: ""`; raw markup found in a hand-edited file is cleared and reported as `repairedSvgAssetData` while the normalized `svg` artwork remains the source. SVG artwork validation uses a strict key allowlist at the top level, viewBox, primitives, styles, path commands and points: unknown keys are rejected by exchange and resource parsing and stripped with `repairedSvgArtwork` during project normalization, so a canonical artwork round trip keeps its content hash. Malformed base64 resource data is rejected as invalid instead of throwing during an exchange parse, library load or import. Schema 32 extends normalized `SvgArtwork` with optional local clip data: a `clips` array of normalized `clipPath` definitions (`id`, optional `clipRule` `nonzero` or `evenodd`, and flattened path `commands` in user-space coordinates with internal and group transforms baked in) and optional `clipPath` id references on the artwork root and on primitives. The 31 → 32 migration adds nothing: no clip definition or reference is invented, every existing id, page, layer, item, document, asset, template, tool and SVG artwork is preserved, and schema-32-only clip fields found in a pre-32 file are counted and ignored. A schema 32 asset's canonical content hash covers its clip data. The doctor preserves invalid, duplicate or dangling clip ids and malformed clip artwork during normalization and reports them as `invalidSvgArtwork`; nothing is silently dropped, remapped or rendered unclipped. Sanitized local `clipPath` definitions live only in `<defs>`, accept omitted or `userSpaceOnUse` units, closed safe clip shapes/groups/transforms and inherited `clip-rule`, resolve to at most one geometry shape (multiple shapes reject `multipleClipShapes`) and are flattened deterministically in document order; `<mask>` stays rejected and out of scope. Schema 34 adds optional ordered subgroups to a project tool set: `ToolSet.groups` is an array of `{ id, name, order }` records, at most 50 per set, with unique set-local ids (up to 120 chars), names up to 80 chars, and finite non-negative integer `order` values where lower sorts first and stored array order breaks ties. It also adds optional `ToolChestTool.groupId`, pointing at a subgroup in the tool's own set; missing means ungrouped (*Utan underkategori*). The 33 → 34 migration adds nothing — no empty group list, no group id and no membership — and preserves every existing set, tool, resource, raw SVG fallback payload, template reference, field-set snapshot and selection snapshot. Group fields found in a pre-34 file are counted and removed as dropped schema-34 data because the version they name did not exist yet. Duplicate group ids, unknown `groupId` values and group ids that exist only in another set are reported by the doctor and preserved rather than remapped or dropped; an explicit doctor repair may rename duplicates after the first occurrence or clear a dangling tool `groupId` while leaving the tool in its set.

A TIF document with a derived-PDF cache marker instead of embedded bytes:

```json
{
  "id": "doc_tif_4b77de",
  "kind": "tiff",
  "name": "Site plan.tif",
  "path": "/home/ana/drawings/Site plan.tif",
  "relativePath": "Site plan.tif",
  "sha256": "1c9ad40e...",
  "pageCount": 1,
  "sizeBytes": 708779,
  "source": { "format": "tiff", "dpi": [400, 400], "originalName": "Site plan.tif" },
  "derivedPdf": {
    "sourceSha256": "1c9ad40e...",
    "converterVersion": 1,
    "pageCount": 1,
    "relativePath": "Level 01.derived/1c9ad40e4f2f7b31-v1-p1.pdf"
  },
  "storage": "reference"
}
```

```json
{
  "schemaVersion": 30,
  "name": "Level 01",
  "documents": [
    {
      "id": "doc_8f21c3",
      "kind": "pdf",
      "name": "Level 01.pdf",
      "path": "/home/ana/drawings/Level 01.pdf",
      "relativePath": "../drawings/Level 01.pdf",
      "sha256": "7ef5cc05...",
      "pageCount": 12,
      "sizeBytes": 4839201,
      "storage": "reference"
    },
    {
      "id": "doc_tif_4b77de",
      "kind": "tiff",
      "name": "Site plan.tif",
      "path": "/home/ana/drawings/Site plan.tif",
      "relativePath": "../drawings/Site plan.tif",
      "sha256": "1c9ad40e...",
      "pageCount": 1,
      "sizeBytes": 708779,
      "embeddedPdf": "JVBERi0xLjQK...",
      "source": { "format": "tiff", "dpi": [400, 400], "originalName": "Site plan.tif" },
      "storage": "reference"
    }
  ],
  "settings": {
    "lengthUnit": "mm",
    "areaUnit": "m2",
    "smartLengthUnits": true,
    "showGrid": false,
    "showCalibration": true,
    "snapToGeometry": true,
    "snapTolerancePx": 8,
    "stampPresets": ["APPROVED", "NOT APPROVED", "FOR INFORMATION"],
    "quantity": {
      "defaultCategoryId": "cat_...",
      "wastePercent": 0,
      "roundingStep": 0
    },
    "summary": {
      "cards": [
        { "id": "rooms", "visible": true },
        { "id": "area", "visible": true },
        { "id": "wallLength", "visible": true },
        { "id": "doors", "visible": true }
      ]
    }
  },
  "categories": [
    { "id": "cat_...", "name": "Floor", "wastePercent": 10, "roundingStep": 0.5 },
    { "id": "cat_...", "name": "Other" }
  ],
  "countTypes": [
    { "id": "door", "label": "Door", "glyph": "door" },
    { "id": "window", "label": "Window", "glyph": "window" },
    { "id": "other", "label": "Other", "glyph": "other" }
  ],
  "countPresets": [
    {
      "id": "preset_...",
      "countType": "door",
      "categoryId": "cat_...",
      "room": "Floor 1",
      "quantity": 2
    }
  ],
  "fieldDefinitions": [
    {
      "id": "field_fire",
      "key": "fire_class",
      "label": "Fire class",
      "type": "enum",
      "scope": "measurement",
      "options": [
        { "id": "EI30", "label": "EI 30" },
        { "id": "EI60", "label": "EI 60" }
      ],
      "order": 0
    },
    {
      "id": "field_condition",
      "key": "condition",
      "label": "Condition",
      "type": "number",
      "scope": "space",
      "order": 0,
      "validation": { "min": 1, "max": 5 }
    }
  ],
  "fieldSets": [
    { "id": "fset_fire", "name": "Fire", "scope": "measurement", "fieldIds": ["field_fire"] }
  ],
  "spaces": [
    {
      "id": "space_room",
      "kind": "room",
      "name": "Office 101",
      "number": "101",
      "floor": "1",
      "areaMode": "measured",
      "pageId": "page_1",
      "custom": { "field_condition": 3 },
      "createdAt": "2026-11-16T09:00:00.000Z",
      "updatedAt": "2026-11-16T09:00:00.000Z"
    }
  ],
  "schedules": [
    {
      "id": "sched_rooms",
      "name": "Rooms",
      "source": "spaces",
      "rowMode": "items",
      "columns": [
        { "id": "col_number", "field": "number", "visible": true },
        { "id": "col_area", "field": "area", "format": "unit", "visible": true }
      ],
      "filters": {},
      "groupBy": "floor",
      "sort": [{ "field": "number", "direction": "asc" }],
      "totals": [{ "field": "area", "op": "sum" }],
      "createdAt": "2026-11-16T09:00:00.000Z",
      "updatedAt": "2026-11-16T09:00:00.000Z"
    }
  ],
  "takeoffTemplates": [
    {
      "id": "template_doors_floors",
      "name": "Doors and floors",
      "snapshot": {
        "version": 1,
        "categories": [
          { "id": "cat_...", "name": "Floor", "wastePercent": 5, "roundingStep": 2.5, "summaryRole": "floor" }
        ],
        "countTypes": [
          { "id": "door", "label": "Door", "glyph": "door", "summaryRole": "door" }
        ],
        "fieldDefinitions": [
          {
            "id": "field_fire",
            "key": "fire_class",
            "label": "Fire class",
            "type": "enum",
            "scope": "measurement",
            "options": [{ "id": "EI30", "label": "EI 30" }],
            "order": 0
          }
        ],
        "fieldSets": [
          { "id": "fset_fire", "name": "Fire", "scope": "measurement", "fieldIds": ["field_fire"] }
        ],
        "schedules": [
          {
            "id": "sched_rooms",
            "name": "Rooms",
            "source": "spaces",
            "rowMode": "items",
            "columns": [{ "id": "col_number", "field": "number", "visible": true }],
            "filters": {},
            "createdAt": "2026-11-16T09:00:00.000Z",
            "updatedAt": "2026-11-16T09:00:00.000Z"
          }
        ],
        "summary": {
          "cards": [
            { "id": "rooms", "visible": true },
            { "id": "area", "visible": true },
            { "id": "wallLength", "visible": true },
            { "id": "doors", "visible": true }
          ]
        },
        "quantity": { "defaultCategoryId": "cat_...", "wastePercent": 5, "roundingStep": 2.5 }
      }
    }
  ],
  "assets": {
    "img_...": {
      "id": "img_...",
      "name": "Site photo.jpg",
      "mime": "image/jpeg",
      "width": 1600,
      "height": 900,
      "byteSize": 184320,
      "data": "data:image/jpeg;base64,/9j/4AAQSk..."
    }
  },
  "metadata": {
    "facility": "Northgate Logistics Hub",
    "client": "Example Property AB",
    "projectNumber": "2026-014",
    "revision": "A",
    "preparedBy": "A. Technician",
    "reportDate": "2026-11-04",
    "reportTitle": "Procurement quantities",
    "notes": "Priced against revision A drawings."
  },
  "reportLogoAssetId": null,
  "pages": [
    {
      "id": "page_1",
      "documentId": "doc_8f21c3",
      "localPage": 1,
      "state": {
        "name": "Ground floor",
        "calibration": {
          "id": "cal_...",
          "source": "reference",
          "p1": { "x": 120, "y": 460 },
          "p2": { "x": 420, "y": 460 },
          "knownLength": 10,
          "unit": "m",
          "pointsPerMeter": 30,
          "createdAt": "2026-10-20T18:41:05.215Z"
        },
        "scaleLocked": true
      }
    },
    {
      "id": "page_2",
      "documentId": "doc_8f21c3",
      "localPage": 2,
      "state": {
        "calibration": {
          "id": "cal_...",
          "source": "manual",
          "ratio": 100,
          "pointsPerMeter": 28.34645669,
          "createdAt": "2026-10-20T18:42:11.031Z"
        }
      }
    }
  ],
  "layers": [
    {
      "id": "layer_room_group",
      "name": "Room measurements",
      "kind": "measure",
      "visible": true,
      "locked": false,
      "opacity": 1,
      "color": "#4cc9f0",
      "homePageId": "page_1",
      "items": []
    },
    {
      "id": "layer_...",
      "name": "Measurements",
      "kind": "measure",
      "parentId": "layer_room_group",
      "visible": true,
      "locked": false,
      "opacity": 1,
      "color": "#4cc9f0",
      "homePageId": "page_1",
      "pageState": {
        "page_2": { "visible": false }
      },
      "items": [
        {
          "id": "item_...",
          "pageId": "page_1",
          "kind": "length",
          "points": [{ "x": 120, "y": 460 }, { "x": 420, "y": 460 }],
          "color": "#f70808",
          "strokeWidth": 2,
          "createdAt": "2026-10-20T18:41:05.215Z",
          "updatedAt": "2026-10-20T18:41:05.215Z"
        }
      ]
    }
  ],
  "activeLayerId": "layer_..."
}
```

## Raw SVG storage (schema 33)

Schema 33 adds one additive asset/resource kind for SVG files that the strict
normalized sanitizer rejects and that the user explicitly stores for the native
Rust renderer (ADR [0021](adr/0021-raw-svg-fallback-renderer.md)). Raw markup is
never parsed, rendered or inserted into the DOM by model or UI code; in the
frontend it exists only as an opaque base64 data URL in the existing data
channel.

```json
{
  "id": "asset_raw_svg_badge",
  "name": "Raw badge.svg",
  "kind": "rawSvg",
  "mime": "image/svg+xml",
  "sha256": "0ee4dae0c037d436f1734d34dcd248bb05169cb82865bfa416f135eae959199b",
  "width": 12,
  "height": 10,
  "byteSize": 94,
  "data": "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxMiAxMCI+PHRleHQgeD0iMSIgeT0iOSI+UmF3PC90ZXh0Pjwvc3ZnPg=="
}
```

- `kind` is the new value `rawSvg`, distinct from normalized `svg`; `mime` is
  `image/svg+xml`. Normalized SVG assets keep `kind: "svg"`, `svg` artwork and
  `data: ""`. The two are never mixed: a rawSvg asset has no `svg` property and
  never carries normalized artwork.
- `data` is the exact channel `data:image/svg+xml;base64,<base64 of the raw
  source bytes>`; `sha256` is the lowercase 64-hex SHA-256 of those decoded raw
  bytes; `byteSize` is the decoded raw byte length (`1…2,097,152` bytes, at most
  `2,796,230` data-URL characters). `name` is trimmed and capped at 260
  characters (`Artwork.svg` default).
- `width` and `height` are the positive rounded intrinsic CSS-pixel dimensions
  (`1…1,000,000`) supplied by trusted native intake, never guessed from markup
  by the WebView.
- Local Tool Chest resources, `.gridscalr-tools` version 2 and packages carry
  the same `rawSvg` record; the exchange format stays version 2, the IndexedDB
  database stays version 1 and there is no new top-level project field. Tool
  payloads use the existing `type: "svg"` with `payload.assetKind: "rawSvg"`,
  and a selection item may carry `assetKind: "rawSvg"`; image tools stay
  PNG/JPEG. A `rawSvg` asset or tool is created only through the explicit
  per-file **Use raw raster fallback…** confirmation after the strict sanitizer
  rejects an `.svg` file; accepted SVGs keep the normalized `svg` path, and the
  browser fallback disables the action with a visible desktop-only explanation.
  Placement creates an ordinary annotation image item whose `image.assetId`
  points at a project rawSvg asset; raw items and tools render and export as
  raster, never vector, on canvas/PNG/PDF.
- The deterministic 32 → 33 migration adds nothing. Pre-33-only raw data in an
  older file is counted and removed: an asset with `kind: "rawSvg"`
  (`droppedSchema33RawSvgAsset`), non-empty `data` on a non-rawSvg
  `image/svg+xml` asset (`droppedSchema33RawSvgData`), and a resource tool or
  selection composition referencing `assetKind: "rawSvg"`
  (`droppedSchema33RawSvgTool`). Normalized schema 31/32 SVG assets keep their
  existing `data: ""`.
- Post-33 normalization and the doctor are disjoint: a `rawSvg` entry with no
  valid MIME is dropped (`droppedRawSvgAsset`). A valid-but-wrong MIME is
  preserved for `invalidAssetKind`: a stray `svg` property is stripped and a
  non-string `data` is cleared with `repairedRawSvgAsset`, missing or
  non-finite dimensions become 0, and the rawSvg data-URL and size drop rules
  remain scoped to `image/svg+xml`. For `kind: "rawSvg"` with mime
  `image/svg+xml`, a stray `svg` property is stripped (`repairedRawSvgAsset`),
  a missing or non-raw data URL is dropped (`droppedRawSvgAssetData`), and
  missing/non-finite/non-positive width or height is dropped
  (`droppedRawSvgAssetSize`). A surviving rawSvg asset with a
  text length over the cap, invalid/non-standard base64, decoded length outside
  `1…2,097,152`, decoded length unequal to `byteSize`, or rounded width/height
  outside `1,000,000` is preserved and reported as `invalidRawSvgAsset`.
  Missing/invalid hashes, duplicate hashes and mismatched tool references use
  the existing asset and tool codes; normalized SVG `data` still raises
  `invalidSvgAssetData` and is cleared on save, while rawSvg data is preserved.
  RawSvg image items are annotation-only like normalized SVG image items and
  keep the `invalidSvgImageMode` warning.

Saving a project is atomic. GridScalr flushes a temporary file in the project's folder and replaces the project with one rename. A failed write or a failed replacement leaves the previous file unchanged; an interrupted save leaves either the old or the new project at the expected path. **File → Save a copy…** writes the same payload to another folder and recomputes the document relative paths for that location without changing the open project.

A desktop save is also conditional. The editor keeps a runtime `ProjectFileStamp` with the SHA-256, byte size and modification time of the file it loaded. The Rust command re-reads and hashes the target immediately before the rename; a mismatch returns a structured `projectConflict` error instead of overwriting the newer file. After writing, GridScalr reads the file back and verifies the hash and size before it marks the project saved. The stamp is runtime state only: it is not serialized into the project JSON, adds no field and does not change the schema. It is captured again whenever the project is opened and after each verified save. The browser fallback still uses a download and never claims a conditional write.

Two companion stores sit outside the project JSON and are never part of a package:

- `<project>.gridscalr.lock` is an advisory sidecar lease with app instance, project ID, open time, heartbeat, project hash, coarse host label and app version. It is not project data. Deleting it never changes the project; a stale or corrupt lock is ignored and can be cleared explicitly.
- Recovery snapshots and structural checkpoints live in the local browser/desktop recovery store (IndexedDB, with a small localStorage fallback), scoped by project ID and app instance. They store a serialized project plus the base file SHA-256, but they are never written into the `.gridscalr` file, a package or a report.

Neither store changes `schemaVersion`; the schema remains the project file's current version.

Before a save or export, both the frontend guard and the Rust layer compare the destination with every source document path. The protected set contains each document's stored `path`, its resolved `relativePath`, the non-empty `originalPath` of a managed copy and the managed-copy folder itself. The Rust side resolves real paths, including symlinks and junctions, anchors relative spellings to the current directory, strips the Windows `\\?\` verbatim prefix, compares case-insensitively and compares file identities when the destination exists. A destination inside the managed-copy folder is refused even under a new file name. A drive-relative spelling such as `C:Plan.pdf` is rejected as ambiguous rather than assumed safe. Reading a project is capped at 256 MB, so an oversized file fails with a structured error and the open project stays untouched.

A project may legitimately reference a drawing outside its own folder. Opening such a project shows a dismissible warning that names the drawings and offers **Copy into project** and **Relink**; the project doctor lists the same warning. This is a trust-model note, not a boundary: a project is input and can reference any PDF the user can read.

On desktop, GridScalr tries each referenced PDF's stored absolute path first, then a path relative to the project file. If a PDF is missing, it asks you to locate it. If the file exists but its SHA-256 differs from the stored checksum, GridScalr warns before continuing. TIF documents need no external file at render time: their converted PDF is embedded, or held in the rebuildable cache that the `derivedPdf` marker names and that is rebuilt from the scan when it is missing, and the stored path and checksum only record where the original scan came from. The project file is designed to stay useful when a project folder is moved without the drawings it references.

Layer IDs, item IDs, document IDs, calibration data, quick-area shapes, scale locks, timestamps, style values, text styling, category IDs, per-item visibility/lock flags, snap settings, stamp presets, annotation text and layouts, and embedded image assets are preserved in the file. Reading validates the schema, normalizes older projects, repairs category references, drops page state beyond the last included page, and drops items that do not match their layer kind or reference a missing image.

## Integrity validation and provenance

`parseProjectWithReport(text)` returns a `ProjectLoadReport` alongside the
project. It contains the existing migration warnings plus `dropped` and
`repaired` counts (stable codes such as `droppedItem`, `repairedCategoryId` and
`droppedPageProvenance`) and the `issues` that remain after normalization. The
producer never reports a property as preserved when normalization removed it.

Before a normal save, `validateProject(project)` checks every persistent ID and
reference: documents, pages, layers, items, assets, categories, count types,
line types, page state, page ranges, count presets, Markups views, the active
layer, the report logo, `excludedPages`, `copiedFrom`, OCR source revision,
derived-PDF cache markers, asset MIME/data agreement, schema 33 rawSvg
data-URL/base64/`byteSize`/intrinsic-width rules and image and text-box
geometry. From schema 28 it also checks custom-field ids and per-scope keys,
enum options and default values, field-set membership, space parents and cycles,
space page links and manual/measured area consistency, duplicate sibling room
numbers (a warning), measurement `spaceId` links, schedule ids, columns, filters,
grouping, sorting and totals, schedule placements, custom values and the four
summary cards. From schema 29 it also checks takeoff templates: duplicate
template and snapshot ids, the snapshot format version, field-set fields,
schedule columns and filters, field applies-to lists, card-source roles, the
snapshot summary cards and the quantity default category — every reference
resolved inside the snapshot itself. Page and space filter references are
external to a template and are not checked there. From schema 30 it checks the
project tool chest and `dynamicText`: duplicate set and tool ids, names, icons
and colours against their closed catalogues, `copiedFrom` shape, tool types and
modes, category/count-type/symbol/measurement-kind payload references,
takeoff-template references (missing template or wrong home), unknown token
names in text templates and invalid `dynamicText` records. From schema 31 it
adds the asset and resource rules: asset kind/MIME consistency, lowercase
SHA-256 hash format and duplicates, missing pre-31 hashes (warning), normalized
SVG artwork viewBox/count/depth/path-point/style/geometry bounds, image and SVG
tool resource references and missing project resources, field-set snapshot
references and selection composition items including image resource references.
Schema 32 extends the SVG artwork rules with unique clip definition ids, safe
clip rules, bounded normalized clip commands and points, and resolved root and
primitive `clipPath` references, reporting malformed or dangling clip data as
`invalidSvgArtwork`. Schema 33 adds the rawSvg asset/resource rules: exact
data-URL channel, bounded standard base64 and decoded byte length equal to
`byteSize`, rounded intrinsic dimensions in `1…1,000,000`, kind/MIME pairing
with both `svg` and `rawSvg` accepted for `image/svg+xml`, and `rawSvg` allowed
in SVG tool payloads and selection item resources while image tools stay
PNG/JPEG. Preserved rawSvg payload or field failures are reported as
`invalidRawSvgAsset`, and annotation-only image mode covers rawSvg as well.
Schema 34 checks subgroup shape, set-local duplicate group ids, missing group
names, order values, tool `groupId` references and cross-set references,
reporting `invalidToolGroups`, `tooManyToolGroups`, `invalidToolGroup`,
`duplicateToolGroupId`, `missingToolGroupName`, `invalidToolGroupOrder`,
`invalidToolGroupReference`, `missingToolGroup` and `toolGroupCrossSet` while
preserving every reference for the doctor.
Errors block the
save; warnings are shown for acceptance. After
serialisation, GridScalr parses the text back and compares entity counts before
writing; the shape includes field definitions, field sets, spaces, schedules,
custom values, tool sets, subgroups, tools and dynamic-text records. The same conditional, verified write is used after the round trip.
Autosave recovery is not blocked by validation, but an invalid project is not
written over a project file by a normal save. This applies to the browser
download fallback too.

The schema 28 load report adds `droppedFieldDefinition`, `repairedFieldId`,
`droppedFieldSet`, `droppedFieldOption`, `droppedFieldSetField`,
`repairedFieldSetField`, `droppedSpace`, `repairedSpaceId`, `repairedSpacePage`,
`repairedSpaceArea`, `droppedSchedule`, `repairedScheduleId`,
`droppedScheduleColumn`, `repairedScheduleColumn`, `droppedScheduleFilter`,
`droppedScheduleSort`, `droppedScheduleTotal`, `droppedSchedulePlacement`,
`repairedScheduleRowRange`, `droppedCustomValue`, `repairedCustomValue`,
`droppedSummaryCard`, `repairedSummaryCard`, `droppedCategorySummaryRole`,
`droppedCountTypeSummaryRole` and `droppedItemSpace`. Dangling space parents,
item spaces and schedule placements are kept and reported by the doctor rather
than silently dropped. The schema 29 load report adds `droppedTakeoffTemplate`,
`repairedTakeoffTemplateId`, `droppedTakeoffTemplateCategory`,
`repairedTakeoffTemplateCategoryId`, `droppedTakeoffTemplateCategorySummaryRole`,
`droppedTakeoffTemplateCountType`, `droppedTakeoffTemplateCountTypeSummaryRole`,
`droppedTakeoffTemplateFieldDefinition`, `droppedTakeoffTemplateFieldSet`,
`droppedTakeoffTemplateFieldSetField`, `droppedTakeoffTemplateSchedule`,
`droppedTakeoffTemplateQuantitySettings`, `droppedTakeoffTemplateSummary` and
`droppedItemTakeoffExclusion`, plus the mapped template variants of the field,
schedule and summary card codes. A reference that dangles inside a template
snapshot is not dropped at parse: it is kept and reported by the validator.
Migration from schema 28 reports anachronistic templates and exclusion flags
in a pre-29 file as dropped. The schema 30 load report adds `droppedToolSet`,
`droppedTool`, `droppedDynamicText`, `repairedToolSetId`, `repairedToolId`,
`repairedToolSetIcon`, `repairedToolSetColor`, `repairedToolSetCopiedFrom`,
`repairedToolTags`, `droppedToolChest`, `repairedDynamicText` and
`droppedToolItemTemplate`; migration from schema 29 reports anachronistic tool
sets, tools and dynamic-text records as dropped. The schema 31 load report adds
`droppedSchema31Tool`, `droppedSchema31ToolPayload`, `droppedSchema31AssetField`,
`repairedToolPayload`, `repairedToolSelection`, `droppedToolSelectionSnapshot`,
`droppedToolSelectionItem`, `droppedToolFieldSetSnapshot`,
`droppedToolFieldSetDefault`, `repairedSvgArtwork`, `repairedSvgAssetData`,
`droppedSvgArtwork` and `droppedSvgElement`; malformed SVG artwork or snapshot
values are bounded or dropped with a count, while invalid resource hash strings
and dangling resource references are preserved for the doctor. The schema 32
load report adds `droppedSchema32ClipField`; migration from schema 31 reports
anachronistic SVG clip fields as dropped, while invalid, duplicate and dangling
clip references remain preserved for the doctor. The schema 33 load report adds
`droppedSchema33RawSvgAsset`, `droppedSchema33RawSvgData` and
`droppedSchema33RawSvgTool` for pre-33 raw data, plus post-33 normalization
codes `droppedRawSvgAsset`, `repairedRawSvgAsset`, `droppedRawSvgAssetData` and
`droppedRawSvgAssetSize`; invalid preserved rawSvg payload fields are reported
by the doctor as `invalidRawSvgAsset`, never remapped or dropped. The schema 34
load report adds `droppedSchema34ToolGroup` and `droppedSchema34ToolGroupRef`
for anachronistic pre-34 subgroup fields, plus normalization codes
`droppedToolGroup` for malformed group entries and `droppedToolGroupReference`
for a non-string tool group id; unknown, duplicate and cross-set preserved
references remain doctor issues, never remapped or dropped.
Unknown or mistyped custom values are dropped with a code because no other
rendering is safe. The doctor renames duplicate ids and clears only deterministic
dangling links, unknown custom keys and invalid filter references; it never
invents an area, a space, a summary role or a schedule row.

From schema 25, a page record may carry optional provenance. It is additive and
older files simply omit it; no schema bump is required.

```json
{
  "id": "page_1",
  "documentId": "doc_8f21c3",
  "localPage": 1,
  "state": {},
  "provenance": {
    "sourceProjectId": "project_...",
    "sourceRevisionSha256": "d5c2…",
    "sourceRevisionSize": 1048576,
    "sourceRevisionModifiedAt": "2026-11-10T09:30:00.000Z",
    "sourcePageId": "page_...",
    "importedAt": "2026-11-10T09:35:12.000Z",
    "appVersion": "0.23.0"
  }
}
```

`sourceRevisionModifiedAt` is `null` when the platform did not provide a
modification time. `sourceRevisionSha256` is computed over the raw project file
bytes from 0.25.0 onward, so it matches the checksum used by packages and
backups. Pages imported by an earlier release keep the historical value that was
computed from the decoded text; loading and saving never rewrite it. A partial
or malformed provenance object is dropped as a whole and counted in the load
report; the page itself is kept. Provenance is descriptive context for a page
imported from another project, not a signature or a revision ancestry model.

The format stores the source project's stable ID, not its display name. The
interface shows that ID shortened (for example `project_1a2b3c4d…`) together
with the short revision hash, revision size and time, source page and import
time. It never renders a file path, and a malformed record is omitted even when
in-memory data bypasses the loader. Diagnostics stay path-free because they list
issue codes and entity kinds only; provenance identifiers and hashes are not
included.

## Source storage modes

`DocumentRef.storage` is explicit:

| Mode | Stored reference | Use |
| --- | --- | --- |
| `reference` | The original path plus SHA-256 | A stable local drawing |
| `managed` | A copy in `<project>.drawings/`, relative path plus SHA-256 | A shared, network or cloud-synced source |

A managed copy keeps `originalPath` and `originalSha256` as provenance. **Detach
from source** keeps the copy and clears that provenance. The copy is never
hidden inside the project JSON: it is a real PDF in the drawings folder, and the
copy's checksum remains authoritative. A managed copy requires a saved project
path, because the folder is derived from the project file. GridScalr prompts to
save first instead of falling back to an embedded PDF.

Replacing the source keeps the document's storage mode. A managed PDF is copied
into `<project>.drawings/` and verified before the project changes, and
`originalPath`/`originalSha256` then describe the new pick. A reference result
clears any previous managed provenance instead of inheriting it, and the
previous managed file is never deleted by the replacement: it becomes an
unreferenced copy for the project doctor. A TIF replacement stays a reference
because its derived PDF is derived data: the cache is rebuilt from the new scan and
never becomes a managed source.

The import dialog recommends **Copy drawing into project** when the picked path
looks like a UNC network share or a well-known cloud-client folder. The
heuristic is documented in `docs/limitations.md`; it is advisory and the user can
always keep a reference.

When a reference PDF changes on disk, GridScalr keeps the working drawing and
shows a non-blocking banner with **Reload**, **Use current**, **Relink** and
**Copy into project**. None of them is automatic. A changed page count routes to
**Replace source…** instead of guessing. Relinking verifies the page count and
warns on a checksum mismatch. The checksum search helper looks only in the
project folder and its drawings folder, never the whole file system.

**File → Maintenance → Project doctor…** checks each source and reports it as available,
missing or changed, with **Relink…** and **Copy into project** as explicit
actions. A missing source is a warning and never blocks a save. The same
section lists files in `<project>.drawings/` that no `DocumentRef` points at.
Only the selected copies are deleted, only after confirmation, and the folder
listing and reference set are re-checked immediately before each deletion.
Referenced copies are protected by canonical path comparison, including a case
variant or a nested relative path on a case-sensitive file system.

## Portable project packages

A project can be packaged as a standard ZIP named `<project>.gridscalr.zip`. The
package is a transport container; it does not change the project schema. The
format is defined by [ADR 0002](adr/0002-project-package.md).

```text
README.txt
manifest.json
<project>.gridscalr
documents/<safe-name>.pdf
exports/...            optional
source-scans/...       optional original TIF scans
```

The packaged project file clears absolute document paths, links each PDF through
`documents/`, and sets TIF document paths to null. A managed drawing is included
exactly once even when several document records share the copy; its
`originalPath` is cleared so a sender's absolute path never travels, while
`originalSha256` stays as provenance. A reference document keeps its normal
package entry; packaging does not silently promote it to a managed copy. A cache-backed TIF
document travels as its derived cache under `derived/`, listed in the manifest's
`derivedCaches` with `kind: "derived"`, and its original scan is then not
included; the project file's `derivedPdf.relativePath` is rewritten to that
archive path. An embedded TIF may still include its original scan under
`source-scans/`, which is optional and off by default. A TIF scan is never
carried in both forms. Quantity CSV/XLSX/PDF reports and a flattened drawing PDF
are also opt-in.

Extraction validates every archive entry before writing: no absolute, drive,
UNC, backslash, control-character, `..`, duplicate or symlink entry is accepted.
The package file itself may be at most 2 GiB; the uncompressed total at most
2 GiB with 1 GiB per entry and 4096 entries. The open-package dialog shows the
uncompressed size and extraction refuses when the destination volume lacks that
size plus a 64 MiB reserve.

`manifest.json` version 1 is independent of the project schema and contains:

```json
{
  "format": "gridscalr-package",
  "formatVersion": 1,
  "createdAt": "2026-11-01T10:00:00.000Z",
  "appVersion": "0.16.1",
  "projectFile": "Level 01.gridscalr",
  "projectSha256": "…",
  "projectSchema": 21,
  "documents": [
    { "file": "documents/Level 01.pdf", "sha256": "…", "sizeBytes": 4839201, "kind": "pdf" }
  ],
  "exports": [],
  "sourceScans": []
}
```

Each `documents`, `exports` and `sourceScans` entry records a relative archive
path, SHA-256 and uncompressed size. `kind` is `pdf` or `tiff` for documents,
`tiff` for source scans, and a descriptive value for optional exports.

Packages are created and extracted with streaming in Rust. PDFs are stored
uncompressed while JSON, README and CSV entries use deflate. A package is written
to a temporary file and moved into place atomically; a failed create or cancel
leaves no package or temporary file.

Extraction validates the manifest before writing anything, then rejects absolute
names, `..`, symlinks, encrypted archives, duplicate names, unknown files, more
than 4096 entries, a single file over 4 GiB, a total over 16 GiB and suspicious
compression ratios. Every file is checksum-verified before the project opens.
Extraction happens in a temporary sibling folder that is moved into place
atomically; an existing extraction can be reused or replaced, and cancel removes
the temporary folder. Manual unzip followed by opening the extracted `.gridscalr`
also works.

Packages are not encrypted and are not cryptographically signed. Checksums detect
corruption and accidental changes, not deliberate tampering.
