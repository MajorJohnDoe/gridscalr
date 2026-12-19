# ADR 0019: Verktygslådan resources, schema 31, IndexedDB library and exchange v2

- Status: Accepted; Phase 2A foundation implemented for [#577](https://github.com/MajorJohnDoe/gridscalr/issues/577) on epic [#572](https://github.com/MajorJohnDoe/gridscalr/issues/572); normalized SVG artwork additively extended with schema 32 local clipPath data (ADR 0020, issue [#601](https://github.com/MajorJohnDoe/gridscalr/issues/601)); schema 33 raw SVG fallback asset/resource kind amended (ADR 0021, issue [#612](https://github.com/MajorJohnDoe/gridscalr/issues/612)); explicit per-file raw SVG fallback UX implemented (ADR 0021, issue [#615](https://github.com/MajorJohnDoe/gridscalr/issues/615))
- Date: 2026-12-17
- Deciders: GridScalr maintainer
- Supersedes: none
- Related: [0001](0001-feature-modules.md), [0010](0010-project-file-integrity.md), [0013](0013-module-first-foundation.md), [0018](0018-tool-chest-schema-30.md), [0020](0020-svg-sanitizer-and-rendering.md)

## Context

Phase 1 ([ADR 0018](0018-tool-chest-schema-30.md), issue #573) shipped the
Tool Chest as text and vector metadata only: project sets in the schema 30
`toolChest` object, the computer home in localStorage (`gridscalr.toolChest.v1`)
and resource-free `.gridscalr-tools` format version 1 files. Phase 2 adds
image and sanitized-SVG tools, field-set tools and compositions. The approved
Version 3 design report (sections 7 and 9–12) and issue #577 decide the Phase 2
foundation: one additive schema bump to 31, a content-addressed resource model,
a separate IndexedDB local library, exchange format version 2 and explicit
storage budgets and garbage collection.

This ADR records those contracts **before** production code, as ADR 0013
requires, so the schema shapes, storage port, exchange format and limits can be
reviewed against one specification. Phase 2A delivers the shapes, storage,
exchange and package plumbing; the image placement UI (2B), SVG sanitizer and
renderer (2C), field-set apply UI (2D) and composition placement UI (2E) are
separate issues. No second schema bump is needed for them.

## Decision

### 1. Project file schema 31

Schema 31 is additive on schema 30. It adds no required field and the
30 → 31 migration adds no content: no `toolChest`, no resources, no tools, no
field sets or compositions. Every existing ID, page, layer, item, document,
asset, template, set, tool and `dynamicText` record is preserved byte for byte
in meaning. Pre-31 data that already carries a schema-31-only tool type or
payload field is counted and ignored, matching the schema 29 and 30 migration
rules. `SCHEMA_VERSION` becomes 31; older builds refuse a schema 31 file through
`projectFile.newerVersion`.

#### Tool types and modes

`ToolType` adds four values:

| Type | Mode | Meaning |
| --- | --- | --- |
| `image` | `copy` | Embedded PNG/JPEG decal; payload references a content-addressed resource. |
| `svg` | `copy` | Sanitized SVG artwork stored as normalized vector primitives; payload references a resource. |
| `fieldSet` | `apply` | By-value snapshot of field definitions, field sets and default values. |
| `selection` | `copy` | Composition of two or more item templates with relative placement and an anchor. |

`TOOL_TYPES` includes all eleven values. Normalization keeps an invalid mode
string on a known tool for the integrity validator instead of guessing, and a
type that is unknown is still dropped and reported as before.

#### Payload additions

All additions are optional and additive on `ToolPayload`:

```ts
// Image and SVG resource reference (content-addressed)
assetHash?: string;                 // lowercase SHA-256 hex, 64 characters
assetKind?: "png" | "jpeg" | "svg";
widthPt?: number;                   // default placed width in PDF points
heightPt?: number;                  // default placed height in PDF points
imageMode?: "background" | "annotation"; // image tool only

// fieldSet tool snapshot (version 1)
fieldSet?: {
  version: 1;
  name: string;
  fieldDefinitions: FieldDefinition[];
  fieldSets: FieldSet[];
  defaults: Record<string, CustomValue>;
};

// selection tool composition snapshot (version 1)
selection?: {
  version: 1;
  anchor: Point;
  items: ToolSelectionItem[];
};
// ToolSelectionItem = ToolItemTemplate & { assetHash?: string; assetKind?: AssetKind }
```

A copy-mode `image` or `svg` tool is defined by its resource reference and
placement defaults; it does not need `itemTemplate`. A `selection` tool stores
its item list in `payload.selection.items` and never needs a single
`itemTemplate`. A `copy` tool of the Phase 1 types still requires
`itemTemplate` and is dropped with a load-report entry when it has none.

`image`/`svg` payload references are **never** dropped or remapped when the
hash is malformed or the resource is missing: the value is preserved for the
integrity validator and project doctor. `fieldSet` and `selection` snapshots
are value snapshots and never live links to project definitions.

#### Content-addressed project assets

The existing schema 5 `Project.assets` map is reused and extended additively.
One stored resource exists per content hash; image items still reference an
asset by stable `assetId`, while Tool Chest tools reference an asset by
`assetHash` (resolved against the asset's `sha256`).

```ts
ImageAsset {
  id: string;
  name: string;
  kind?: "png" | "jpeg" | "svg";      // inferred from mime when absent
  mime: "image/png" | "image/jpeg" | "image/svg+xml";
  sha256?: string;                    // lowercase SHA-256 of final stored bytes
  width: number;
  height: number;
  byteSize: number;
  data: string;                       // data URL for PNG/JPEG; "" for SVG
  svg?: SvgArtwork;                   // normalized primitives for kind "svg"
}
```

The hash covers the **final stored bytes**: the decoded PNG/JPEG bytes of the
data URL, or the canonical JSON serialization (sorted object keys) of
`SvgArtwork` for an SVG resource. Pre-31 raster assets remain valid with no
`sha256`/`kind`; the normalizer infers `kind` from `mime` and leaves `sha256`
absent. The validator reports a missing hash as a warning, not an error, so
pre-31 projects open unchanged. Invalid asset kind/mime pairing, invalid or
duplicate hashes and malformed SVG artwork are reported by the project doctor.
Schema 32 (ADR [0020](0020-svg-sanitizer-and-rendering.md), issue
[#601](https://github.com/MajorJohnDoe/gridscalr/issues/601)) keeps every
schema 31 contract above and additively extends `SvgArtwork` with optional
`clips`, root/primitive `clipPath` ids and `clipRule`; its deterministic
31 → 32 migration adds nothing and the current resource validator covers clip
data in exchange v2, packages and the local library without an exchange format
bump.

#### Normalized sanitized-SVG artwork

Raw SVG markup is never stored as normalized artwork. Schema 33 (ADR
[0021](0021-raw-svg-fallback-renderer.md), issue #612) adds one explicit
exception: a content-addressed `rawSvg` asset/resource stores bounded opaque
raw SVG source bytes in the existing base64 data channel, keyed by the SHA-256
of the decoded bytes and never mixed with normalized `svg` artwork. Model, UI
and browser code never parse, render or insert that markup into DOM/WebView;
only the native Rust renderer may consume it, and a rawSvg tool or asset is
created only through the explicit per-file confirmation flow (ADR 0021 Phase 4).
Schema 31 defines the
normalized primitive model in `src/model/svgArtwork.ts`:

```ts
SvgArtwork {
  version: 1;
  viewBox: { x: number; y: number; width: number; height: number };
  elements: SvgPrimitive[];
  elementCount: number;
  pathPointCount: number;
  maxDepth: number;
}

SvgPrimitive =
  | { type: "group"; id?: string; style?: SvgStyle; children: SvgPrimitive[] }
  | { type: "path"; id?: string; style?: SvgStyle; commands: SvgPathCommand[] }
  | { type: "rect"; id?: string; style?: SvgStyle; x: number; y: number; width: number; height: number; rx?: number; ry?: number }
  | { type: "circle"; id?: string; style?: SvgStyle; cx: number; cy: number; r: number }
  | { type: "ellipse"; id?: string; style?: SvgStyle; cx: number; cy: number; rx: number; ry: number }
  | { type: "line"; id?: string; style?: SvgStyle; x1: number; y1: number; x2: number; y2: number }
  | { type: "polyline" | "polygon"; id?: string; style?: SvgStyle; points: Point[] };

SvgPathCommand =
  | { op: "M" | "L"; points: [Point] }
  | { op: "Q"; points: [Point, Point] }
  | { op: "C"; points: [Point, Point, Point] }
  | { op: "Z"; points: [] };

SvgStyle {
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  opacity?: number;
  fillOpacity?: number;
  strokeOpacity?: number;
  fillRule?: "nonzero" | "evenodd";
  lineCap?: "butt" | "round" | "square";
  lineJoin?: "miter" | "round" | "bevel";
  dashArray?: number[];
  transform?: [number, number, number, number, number, number];
}
```

The structural validator enforces finite coordinates within ±1,000,000, a
positive finite viewBox up to 1,000,000 units, non-negative finite style
values in [0, 1] for opacities, element/depth/path limits below, safe colour
strings (no `url(`, `javascript:`, `expression(`, markup characters or control
characters) and normalized IDs matching `/^[A-Za-z][A-Za-z0-9_-]{0,63}$/`.
ADR 0020 (Phase 2C) defines the XML parser, allowlist and canvas/PDF renderer
that produce and consume this model; Phase 2A only defines and validates it.

#### Integrity and doctor rules (`src/model/schema31Integrity.ts`)

- `invalidAssetKind` / `invalidAssetMime` — kind and mime disagree or are unknown;
- `invalidAssetHash` — present `sha256` is not lowercase 64-character hex;
- `missingAssetHash` — warning for a pre-31 asset without a hash;
- `duplicateAssetHash` — two stored assets share one content hash;
- `invalidSvgArtwork` — viewBox, element count, depth, path point count, style
  or coordinate bounds fail structural validation;
- `invalidToolResourceRef` — `image`/`svg` payload hash or kind is missing or malformed;
- `missingToolResource` — warning when a tool references a hash absent from `project.assets`;
- `invalidToolFieldSet` — missing/malformed `fieldSet` snapshot or dangling field set/field IDs inside it;
- `invalidToolSelection` — missing/malformed selection snapshot, fewer than one item, or an image item without a resource reference;
- existing schema 30 category/count-type/template/dynamicText rules continue to apply.

Invalid references are preserved and reported, never silently remapped or
dropped.

### 2. Local library: separate IndexedDB database, repository port and fallback

The computer home moves from localStorage (`gridscalr.toolChest.v1`) to a
separate IndexedDB database:

- Database `gridscalr-toolchest`, version 1.
- Object stores:
  - `sets` keyPath `id` — normalized `ToolSet` metadata; tools hold resource hashes.
  - `assets` keyPath `sha256` — content-addressed `ContentResource` records
    (`sha256`, `kind`, `mime`, `name`, `width`, `height`, `byteSize`, `data`
    for PNG/JPEG or `svg` artwork for SVG). One record per hash.
  - `thumbnails` keyPath `assetHash` — evictable cache records
    (`assetHash`, `dataUrl`, `byteSize`, `lastUsedAt`, `useSeq`).
  - `meta` — schema/migration markers (`key` → `value`), e.g. `version`.
- A single `readwrite` transaction writes sets, new assets and deleted
  resources together; a failed transaction (quota, abort) leaves the previous
  state intact and returns a deterministic error code.
- Legacy migration: when the database has no sets and an unmarked raw
  `gridscalr.toolChest.v1` array exists, the legacy sets are normalized
  (100-set limit), written in one transaction, and the legacy key is removed
  only after the transaction completes. A failed migration leaves the legacy
  key and keeps the legacy repository active, so existing local sets are never
  lost. A stale unmarked pre-migration key is cleared after the one-time
  migration has completed, including when the IndexedDB library legitimately
  has zero sets; a marked fallback snapshot is still recovered.
- Fallback writes commit the complete sets array, cumulative deletion
  tombstones and fallback marker together as one versioned envelope in one
  localStorage `setItem`, so a quota failure returns an error and leaves the
  previous snapshot and tombstones intact rather than yielding unmarked
  fallback data. The fallback repository marks fresh no-IndexedDB writes the
  same way.

The feature depends on a narrow repository port in `model/libraryPort.ts`:

```ts
ToolLibraryRepository {
  kind(): "indexeddb" | "localstorage" | "unavailable";
  load(): Promise<LibraryLoadData>;
  commit(request: LibraryCommitRequest): Promise<LibraryCommitResult>;
  removeResources?(hashes: readonly string[]): Promise<LibraryCommitResult>;
}
```

Implementations: `IndexedDbToolLibraryRepository` (`io/resourceStore.ts` using
`io/toolLibraryDb.ts`), `LocalStorageLibraryRepository` (the documented
fallback when IndexedDB is unavailable, blocked or cannot be opened) and an
unavailable repository. A quota failure on a resource-bearing write is
returned as `quota` and surfaced to the user; it never silently truncates or
drops a referenced resource. Resource-free set writes may fall back to the
legacy localStorage repository with the same 100-set limit. Thumbnails are
always an evictable cache; a missing or full thumbnail cache never blocks a
set or resource write.

The existing synchronous read API (`loadLocalToolSets`, `loadLocalToolSetsWithReport`,
`getLocalToolSets`) reads an in-memory snapshot populated by an async
`initializeLocalLibrary()` call and updated optimistically by writes; writes
queue onto that initialization and persist through the port. Failures are
reported through the library status/listener and `flushLocalLibrary()` returns
the persisted result. In an environment without IndexedDB the fallback
repository initializes synchronously from localStorage so existing local set
workflows keep working. Small preferences such as the display name stay in
localStorage (`gridscalr.toolChest.displayName.v1`). No network, cloud sync, Tauri
filesystem command or file watcher is added.

### 3. Limits and bytes budgets

Limits live in `src/model/assets.ts` (shared by model, IO, feature UI and
tests) and are recorded in `docs/limitations.md`:

| Limit | Value |
| --- | --- |
| Image ingest (unchanged) | 20 MB per file, 4000 px longest side |
| SVG resource raw/sanitized | 2 MiB, 4000 elements, depth 32, 100,000 path points/commands total |
| Local resource store total | 256 MiB across all stored local resources |
| Per-set resource budget | 64 MiB of referenced local resources |
| Thumbnail cache | 32 MiB, LRU eviction |
| `.gridscalr-tools` v2 JSON file | 128 MiB; v1 stays 20 MB |
| Package size warning | above 100 MiB total or 50 MiB per selected local set |
| Existing project / package caps | 256 MB project, 2 GiB uncompressed, 1 GiB per entry (unchanged, authoritative) |

Set/resource sizes count each content-addressed resource once per set and
once in the store. Budgets are checked before a local commit and before an
exchange export; an over-budget write or file is refused with a deterministic
error code (`limit`, `quota`, `setBudget`, `storeBudget`, `fileTooLarge`),
never truncated or silently evicted. Thumbnail LRU selection is pure
(`model/storageBudget.ts`): evict ascending `useSeq`/`lastUsedAt` until the
incoming record fits in 32 MiB; an incoming thumbnail larger than the cap is
refused.

### 4. Garbage collection

Refcounting is deterministic over sets (`model/resources.ts`):
`collectSetAssetHashes(set)` walks tool payloads (`assetHash`, selection item
`assetHash`); `planResourceGc` returns referenced hashes, unused resource
records and unused bytes against all local sets. After a confirmed local set or
tool deletion, zero-referenced local resources and their thumbnails may be
pruned automatically. The manager storage view exposes an explicit confirmed
**Clean up unused image resources… / Rensa oanvända bildresurser…** action that
names item and byte counts before deleting. Referenced local resources and
project assets are never deleted automatically; only the local store's
zero-referenced resources and thumbnails are removable.

### 5. Exchange v2 (`.gridscalr-tools`)

Format version 1 is unchanged for resource-free sets. When any exported tool
references a resource, the serializer emits version 2:

```json
{
  "formatVersion": 2,
  "exportedWith": "1.1.0",
  "exportedAt": "2026-12-17T00:00:00.000Z",
  "sourceHome": "local",
  "sets": [],
  "assets": [
    {
      "sha256": "…64 hex…",
      "kind": "png",
      "mime": "image/png",
      "name": "Logo.png",
      "width": 200,
      "height": 100,
      "byteSize": 1234,
      "data": "data:image/png;base64,…"
    }
  ],
  "manifest": {
    "checksum": "…",
    "bytes": 1234,
    "toolCount": 2,
    "assetHashes": ["…"],
    "assetsBytes": 1234
  }
}
```

SVG assets carry `svg: SvgArtwork` instead of `data`. Only referenced assets
are included, sorted by hash and deduplicated. `manifest.checksum` is SHA-256
over canonical `{ sets, assets }` for v2 (`{ sets }` for v1);
`manifest.assetHashes` is the sorted hash list and `assetsBytes` the sum of
`byteSize`. Parsing accepts versions 1 and 2, enforces the version cap (20 MB
for v1, 128 MiB for v2), rejects unknown versions, duplicate hashes, invalid
kind/mime, invalid hash format, invalid SVG artwork, non-finite sizes and
over-limit arrays. A checksum or per-asset hash match failure still parses so
the preview can warn; `checksumOk` is false and the import requires the same
explicit trust confirmation as v1. Import copies sets into the chosen home with
new ids and `copiedFrom` as before, and merges resources by hash (dedup),
adding only missing resources in the same write/undo step. Template-reference
skip semantics are unchanged.

### 6. Project packages

Project sets and their resources travel automatically inside the project file
through `Project.assets` (one stored resource per hash). Selected local sets
remain opt-in (off by default) and are written as per-set v2
`.gridscalr-tools` files under `exports/` (flat archive names, one leaf per
entry), with resources embedded once per file. Package size estimates include
resource bytes, the options dialog warns above 100 MiB total or 50 MiB per
selected local set, and the recipient prompt remains per set (computer library,
keep in project, or skip) with independent copies and deduplicated resource
import. Existing package and extraction caps are unchanged.

### 7. Module map (recorded before code)

```text
src/model/assets.ts             content-addressed asset kinds, descriptors, limits, hash/mime helpers
src/model/svgArtwork.ts         normalized sanitized-SVG primitives, limits, safe paint/id and element measurement
src/model/svgArtworkValidation.ts structural SVG artwork validation called by the doctor and parser
src/model/schema31Integrity.ts  schema 31 doctor rules (hashes, assets, SVG, tool resources, snapshots)
src/model/toolChest.ts          Phase 2 tool types, payload fields, field-set and selection snapshots
src/io/projectFile/schema31.ts  deterministic 30 -> 31 migration (adds nothing, counts anachronistic data)
src/io/projectFile/assets.ts    extended project asset normalization (kind, sha256, svg artwork)
src/io/projectFile/toolChest.ts tool-chest normalization for the new tool types and payloads
src/io/projectFile/toolChestResources.ts normalized payload additions split out of toolChestPayload
src/io/projectFile/parse.ts     schema 31 migration, load report for schema 31 drops
src/features/toolChest/
  model/resources.ts            resource keys, references, refcount/GC plans, budget checks
  model/storageBudget.ts        pure byte budgets and LRU thumbnail selection rules
  model/libraryPort.ts          narrow repository port and deterministic error codes
  model/libraryState.ts         pure library snapshot/status transitions
  model/homeResources.ts        project/local resource bridging for cross-home copies and imports
  model/armed.ts                armed-tool session state types split out of state.ts
  io/resourceHash.ts            resource bytes/hash computation and record conversion
  io/toolLibraryDb.ts           IndexedDB open/upgrade/legacy migration/fallback selection
  io/resourceStore.ts           IndexedDB and localStorage repository implementations
  io/thumbnailCache.ts          thumbnail cache reads/writes and LRU pruning
  io/libraryController.ts       async load/write boundary and in-memory snapshot
  io/localLibrary.ts            public local-library facade (load/save/display name/resources/GC)
  io/toolsFileTypes.ts          shared exchange formats, manifest and wire-asset key order
  io/toolsFileV2.ts             exchange format v2 serialize/parse and asset manifest checks
  io/toolsFile.ts               v1 format and unified parse/serialize entry points
  flowsResources.ts             resource-aware set export/copy/import helpers
  ui/storagePanel.ts            manager storage view, budgets and confirmed cleanup action
  state.ts / flows.ts / tools.ts / index.ts  thin wiring and public surface
src/features/projectPackage/
  toolSets.ts                   v2 local-set exports, resource estimates and warnings
  model/format.ts               package warning thresholds/options
  ui.ts / controller.ts         package options warning wiring
src/styles/toolChestMedia.css   storage manager styles (new file; toolChest.css stays under budget)
```

## Consequences

- Schema 31 files are refused by older builds with `projectFile.newerVersion`;
  no data is silently dropped by an older app.
- Pre-31 projects keep their assets without a hash; the doctor warns until a
  hash is written by a later edit/export. Content-addressed dedup applies to
  new and fixture resources.
- Local sets survive the move to IndexedDB; when IndexedDB is unavailable the
  resource-free library falls back to localStorage and the manager shows the
  unavailable/fallback state. Quota and budget failures are surfaced, never
  silent.
- Exchange v1 files remain readable; v2 files with resources validate hashes,
  sizes and SVG structure before any copy is created.
- No second schema bump is needed for image/SVG/field-set/composition UI in
  phases 2B–2E.

## Alternatives rejected

- **Keeping the local library in localStorage**: rejected by the 5 MB quota;
  content-addressed assets and thumbnails need IndexedDB transactions.
- **Tauri app-data files for the local library**: rejected in issue #577; it
  changes the security scope and breaks the web fallback. IndexedDB is used.
- **A second `Project.resources` map next to `assets`**: rejected; reusing and
  extending `assets` keeps existing image items and content hashes together.
- **Storing raw SVG markup as normalized artwork or rendering it in the
  browser**: rejected; schema 33 adds only the explicit opaque `rawSvg`
  content-addressed fallback record for the native Rust renderer (ADR 0021),
  never parsed by WebView/DOM and never mixed with normalized artwork.
- **Silently trimming over-budget sets or resources**: rejected; budgets and
  caps refuse the write/export with an error instead of losing data.
