# ADR 0018: Verktygslådan (Tool Chest), schema 30 and two homes

- Status: Accepted; Phase 1 core implemented for [#573](https://github.com/MajorJohnDoe/gridscalr/issues/573) on epic [#572](https://github.com/MajorJohnDoe/gridscalr/issues/572)
- Date: 2026-12-16 (updated 2026-12-17: pinned Start/Mängdmallar rail collections removed; takeoff templates become reference tools from “Save as template…”)
- Deciders: GridScalr maintainer
- Supersedes: none
- Related: [0001](0001-feature-modules.md), [0010](0010-project-file-integrity.md), [0013](0013-module-first-foundation.md), [0017](0017-movable-non-modal-dialogs.md)

## Context

GridScalr already had several separate reuse mechanisms — count presets,
stamp presets, field sets, stored takeoff templates (schema 29) and the
built-in symbol catalogue — but no shared surface for saving a configured
selection as a reusable tool, organising tools in user-owned collections, or
sharing those collections as a file. The approved Version 3 design report
(`exports/toolchest/toolchest-report-v3.html`, kept outside the repository)
decides the product shape: **Verktygslådan** in Swedish UI, **Tool Chest** in
English UI, with user-created tool sets as the organising category, two
homes (the project and this computer), user sets as the only rail entries
(no built-in demo set or pinned template collection), copy-on-place semantics
and a `Ctrl+Alt+T` toggle. Images and sanitized SVG tools are Phase 2 and are not
part of this ADR's Phase 1 scope.

This ADR records the architecture and the module map **before** production
code, as ADR 0013 requires for a foundation phase. It also decides the
schema 30 file format, so the migration, corpus fixture and doctor rules can
be reviewed against one contract.

## Decision

### 1. User sets are the categories

A tool set is a user-owned collection with a stable id, a display name, an
icon id from a known catalogue, an optional colour from a known palette,
free-text tags, an optional description, a display order, a revision counter
and a list of tools of mixed types. The vertical set rail in the panel is
these sets; tool type is shown as a small badge on each tile, never as a
fixed rail category. Search, favourites and recent tools are secondary
affordances over the same data.

Set icons and colours are validated against closed catalogues in
`src/model/toolChest.ts`. An unknown icon falls back to the default icon and
an invalid colour is dropped (never rendered black), both reported in the
load report. Names are display text, never keys.

### 2. Schema 30 is additive and optional

Schema 30 adds exactly two things on top of schema 29:

- `Project.toolChest?: { version: 1, sets: ToolSet[] }` — the project's own
  sets. Absent means the project has no own sets, which is the normal state
  for older and new projects. The migration adds nothing: no empty
  `toolChest`, no demo set, no invented content.
- `MarkupItem.dynamicText?: { template, resolved, resolvedAt }` on
  text-bearing items (text, text box, callout, cloud, stamp, delta). The
  item's ordinary `text` field always carries the visible, editable resolved
  snapshot; `dynamicText` only remembers the canonical token template and
  the last resolution so an explicit "update dynamic values" can preview a
  change. Rendering and export never evaluate tokens.

`SCHEMA_VERSION` becomes 30 with a deterministic 29 → 30 migration
(`src/io/projectFile/schema30.ts`): pre-30 `toolChest` data and `dynamicText`
entries name a version that did not exist yet, so they are counted and
dropped exactly like the schema 29 migration treats anachronistic template
data. Every older schema still loads through the ladder, the corpus gains
`fixtures/legacy/schema-30.gridscalr` (schemas 1–30), and round-trip,
determinism and doctor tests pin the shape. An older build refuses a schema
30 file through the existing `projectFile.newerVersion` path.

Tool payloads are value snapshots, not live references to project
definitions. A measure/count tool may carry a category or count-type id as
stored intent; when that id does not exist in the project that receives the
tool, placing it falls back to the project default and the integrity
validator reports the dangling reference. Nothing is silently remapped at
load time.

### 3. Two homes, copy semantics, never move

Tools live in exactly two homes:

- **Projectet / the project** — schema 30 `toolChest` in the `.gridscalr`
  file. Project changes are undo steps; project sets travel with the file
  and with project packages automatically.
- **Den här datorn / this computer** — an app-local library in localStorage
  (`src/features/toolChest/io/localLibrary.ts`, the
  `stampDefaults`/`takeoffTemplateLibrary` precedent), text/vector metadata
  only in Phase 1. Local changes are outside project history and are
  confirmed separately. A project must open and work with no local library.

Crossing between homes is always an explicit deep copy
("Kopiera till …"): the copy gets a new local stable id and an optional
`copiedFrom` provenance record `{ store, setId, revision, exportedAt? }`.
The original is untouched, copies are independent and never synced, and the
confirmation text says so ("Kopia skapas – originalet ligger kvar i …" /
"Copy created – the original stays in …"). "Uppdatera kopia från original…"
and "Ersätt med…" are explicit commands with a conflict preview
(added/changed/removed tools); there is no automatic update and no setting
for one. Deletion is scoped to the chosen owner, confirmed with the owner,
tool count and image count (zero in Phase 1), and never cascades.

Conflicts inside one home are deterministic and id-based: a copied or
imported set whose id or name already exists in the **target home** is
resolved by renaming with the first free numeric suffix ("Name (2)",
"Name (3)", …) and a new id by default, or by an explicit Replace, or Skip.
The same name in the other home is not a conflict.

### 4. Copy-on-place

Placing a tool always creates an independent item: **Egenskaper**
(properties) arms the corresponding canvas tool with the stored settings as
session defaults, so geometry is drawn by the user with the usual ghost
preview, snapping and target layer; **Kopia** (copy) places the stored item
snapshot translated to the click point through a canvas ghost hook. Editing
either side never mutates the other. Updating a tool happens only through
the explicit "Uppdatera verktyg från urval…" / "Spara som verktyg…"
commands with confirmation. Temporary overrides while armed (category,
room, stamp text, token values) change session state only and are never
written back to the tool.

### 5. Takeoff templates are reference tools, not a pinned collection

- The set rail is purely user-focused: **Favourites**, **Recent**, a
  separator, the user's own project and computer sets, and **+ New tool set**.
  There is no built-in Start demo set and no pinned Mängdmallar system
  collection. The first render selects a user's own set when one exists and
  otherwise shows new-set guidance; no dangling built-in fallback is stored.
- Template storage stays in schema 29 (project `takeoffTemplates`, the local
  template library and the factory catalogue); no template snapshot is
  duplicated into `toolChest`. A user set may hold a template-reference tool
  (`templateRef: { owner, templateId }`, id + owner only).
- The only way to add a template tile to a set is **Save as template…**:
  its **Also add as a tool in Tool Chest** checkbox and compatible set picker
  add the reference in the same save. Project destinations offer project sets
  (owner `project`), library-only destinations offer computer sets (owner
  `local`), and **Both** offers both with the owner matching each set; a
  library-only save never offers (and cannot write to) a project set. A
  project template and its project-set reference are one store mutation (one
  undo step); local library and local set writes are app-local and outside
  project history, so with **Both** and a local set only the project part is
  undoable. The tile stores the template name at creation and keeps that name
  if the template is renamed later; resolution is always by stable id.
- References are skipped with a clear notice on cross-home copy, export and
  package inclusion, and a missing reference is reported by the project
  doctor and shown as a missing-template badge; deleting a template never
  silently removes a tile.

### 6. Dynamic tokens resolve to snapshots

Text and stamp tools may contain the canonical tokens `{user}`, `{date}`
and `{time}`. The UI shows and inserts the localized names
(`{användare}`/`{datum}`/`{tid}` in Swedish, `{user}`/`{date}`/`{time}` in
English); storage always uses the canonical keys, so a language switch
cannot break a stored template. `{user}` reads an optional local display
name ("Användarnamn") from Preferences — this computer only, never synced,
empty allowed, never read from the OS account. Tokens resolve visibly at
placement to ordinary editable text; "Uppdatera dynamiska värden" re-resolves
only after a preview and never overwrites manual edits silently. Opening,
saving or exporting a project never writes hidden author metadata.

### 7. Sharing is a file, packages are opt-in

Per-set export writes one `.gridscalr-tools` JSON file (formatVersion 1,
size cap 20 MB, SHA-256 manifest over the sets payload) without changing
the source set. Import reads the source read-only, validates strictly,
shows a preview with checksum state and type counts, and copies into the
chosen home with a new id and `copiedFrom` including the export time; the
source file is never modified, renamed or deleted, including when it sits
in a cloud-synced folder (a local path like any other; the app has no cloud
sync or network access).

Project packages (`.gridscalr.zip`) always include the project's own schema
30 sets inside the project file. Local sets are included only by explicit
opt-in (off by default, name/count/size shown) as flat `exports/tool-*.gridscalr-tools`
manifest entries (one leaf per `exports/` entry, matching the archive-name rule) with a checksum. On opening such a package the recipient
chooses per set: import to the computer library, keep in the project, or
skip — creating an independent copy, never an automatic import.

### 8. Module map (recorded before code)

```text
src/model/toolChest.ts          shared types, set icon/colour catalogues, limits
                                and dynamic token keys (model layer: features
                                and io import it, never the reverse)
src/model/schema30Integrity.ts  doctor/validator rules for toolChest + dynamicText
src/io/projectFile/schema30.ts  deterministic 29 -> 30 migration
src/io/projectFile/toolChest.ts schema 30 normalization (shared by project
                                files, the local library and .gridscalr-tools)
src/io/projectFile/toolChestPayload.ts item-template and payload normalization
src/features/toolChest/
  index.ts                      public surface; the only file others import
  model/tool.ts                 tool types, type badges, underlying canvas tools
  model/set.ts                  set creation/order/duplicate helpers
  model/sourceFilter.ts         source multi-select, search, grouping
  model/apply.ts                pure project mutations (one undo step each)
  model/copyPlan.ts             deep-copy plans, conflicts, update diffs
  model/fromItem.ts             snapshots built from a selection
  model/place.ts                arm plans and copy-placement item building
  model/tokens.ts               canonical/localized tokens, resolution, preview
  model/templateRefs.ts         template-reference resolution without storage
  model/validate.ts             local-library validation reusing model rules
  io/localLibrary.ts            app-local library + display-name storage
  io/toolsFile.ts               .gridscalr-tools serialize/parse/checksum
  state.ts                      panel/source/selection state and home CRUD
  tools.ts                      tool-level writes, save/update from selection
  placing.ts                    arming, canvas ghost/place hooks, recent tools
  dynamic.ts                    explicit dynamic-value refresh preview flow
  templates.ts                  template-reference readers, apply/ref actions
  flows.ts                      per-set export/import and package prompt
  uiHost.ts                     sidebar-layout callback seam (no import cycle)
  controller/public surface     index.ts re-exports the controller modules
  ui/panel.ts                   docked panel: header, labelled sources, search, live status
  ui/setRail.ts                 set icon rail: favourites/recent, own sets, new set
  ui/views.ts                   panel main column views and tile grid
  ui/tiles.ts                   tool tiles, type badges, grid keyboard nav
  ui/tileMenus.ts               tile menus and template-reference activation
  ui/menus.ts                   set menu and update-copy preview flow
  ui/thumbnails.ts              tile preview rendering (no image tools in Ph. 1)
  ui/setEditor.ts               new/edit set dialog, delete confirmation
  ui/saveDialog.ts              save-from-selection/update/add-to-set dialogs
  ui/manager.ts                 manage dialog (homes, import/export, package)
src/io/toolChestLibrary.ts      app-local tool library shared with save-as-template
src/state/toolChestSession.ts   session-only active-set pointer shared across features
features/takeoffTemplates/model/saveAsToolChest.ts destination/owner compatibility targets
features/takeoffTemplates/ui/saveAsToolChestSection.ts “add as a tool” checkbox and set picker
src/styles/toolChest.css        panel, rail, tiles, search and sources
src/styles/toolChestDialogs.css dialogs, editor, manager and armed chip
```

The feature is registered in `scripts/check-module-boundaries.mjs` so the
ADR 0013 index/deep-import rules apply. `App.ts` and `CanvasView.ts` only
wire: the rail button, the `Ctrl+Alt+T` shortcut, Escape routing, and two
optional canvas hooks (`toolChestGhost`/`placeToolChestCopy`) that the
pointer controller consults for copy-mode placement.

## Consequences

- Schema 30 files from this build are refused by older builds with the
  existing newer-version message; no data is silently dropped by an older
  app because it never opens them.
- Two homes with the same set name coexist; identity is always the stable
  id plus the home, and the UI badges the home (P/D markers).
- Excluded work stays excluded: no image/SVG tools or image-heavy local
  storage (Phase 2, epic #572), no automatic tool update setting, no cloud
  sync or network sharing, no live links between copies.
- Template references can dangle after a template is deleted; that state is
  reported by the doctor and shown as a missing-reference tile, never
  silently removed.

## Alternatives rejected

- **A fixed type-category rail** (Measure/Count/Symbols/…): rejected in
  Version 3; user sets are the categories and type is a tile badge.
- **Moving sets between homes** ("flytta"): rejected; every cross-home
  operation is a copy that leaves the original untouched.
- **Shipping a built-in demo set or pinned system collection in the rail**:
  rejected in the final panel design; the rail is purely the user's own sets
  and templates become reference tiles from **Save as template…**.
- **Duplicating takeoff-template snapshots into `toolChest`**: rejected;
  template storage stays in schema 29 and user sets hold references only.
- **Live token evaluation at render/export**: rejected; placement resolves
  tokens to a deterministic editable snapshot.
- **Network/cloud shared sets with locks**: rejected; explicit
  `.gridscalr-tools` files and package opt-in are the whole sharing model.
