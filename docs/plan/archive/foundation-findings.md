# Foundation findings — archive

**Frozen history, not a living document.** This is the foundation findings log as
it stood on 2026-11-26, when the live register moved to
[`../foundation-findings.md`](../foundation-findings.md). It is kept because each
entry records the evidence, the decision and the resolution behind a change; every
status line describes that date.

- Open work lives in [`../foundation-findings.md`](../foundation-findings.md) and
  its owner issues.
- Accepted trade-offs are stated in [`../../limitations.md`](../../limitations.md)
  and the ADRs.
- The pre-implementation findings are in [`../robustness.md`](../robustness.md) §5.

Do not add entries here. Search this file by finding ID (`F-123`) when a
limitation or an issue cites one.

## How to use (historical)

1. Fix a problem immediately when it is small, in scope and safe to fix now.
2. Record it here when it is larger, out of scope, risky or needs a decision.
3. Give it an ID, evidence, impact and a concrete next step.
4. Triage it at the end of the phase. Convert accepted work into a GitHub issue
   and update the status with the issue number.
5. Review the log at every phase exit and before a release.

Do not use this file as a substitute for an issue when the work is already
scheduled. Do not record secrets, customer file paths, personal data or raw
project contents.

## Severity

| Level | Meaning | Action |
| --- | --- | --- |
| **P0** | Data loss, security, corruption or a broken invariant | Stop and fix now |
| **P1** | Likely user-visible bug or architecture risk | Fix in the current phase or open an issue immediately |
| **P2** | Technical debt or future risk | Log, triage and schedule separately |
| **P3** | Observation or improvement idea | Review when convenient |

## Status

| Status | Meaning |
| --- | --- |
| `open` | Recorded, not triaged |
| `triaged #N` | Converted into a GitHub issue |
| `deferred` | Deliberately not scheduled yet |
| `accepted` | Accepted as a known limitation or design choice |
| `fixed` | Resolved; keep the entry as history |

## 0.27.0 triage (2026-11-12)

- Converted to [#240](https://github.com/MajorJohnDoe/gridscalr/issues/240):
  F-044, F-045, F-046.
- [#241](https://github.com/MajorJohnDoe/gridscalr/issues/241): F-017.
- [#236](https://github.com/MajorJohnDoe/gridscalr/issues/236): F-088, with
  F-084 and F-085. All three are fixed or closed by 0.27.0 phase 3; F-108
  records the TIF part.
- [#238](https://github.com/MajorJohnDoe/gridscalr/issues/238): F-091, F-023
  and F-087, with F-089, F-090 and F-092–F-095. 0.27.0 phase 7 records the
  colour-scan budget and defers the storage change to
  [#256](https://github.com/MajorJohnDoe/gridscalr/issues/256); F-023 is closed
  as an accepted trade-off, F-087's fix is deferred to
  [#257](https://github.com/MajorJohnDoe/gridscalr/issues/257), and the decoder
  limits stay accepted and documented in the limitations and user guide.
- [#239](https://github.com/MajorJohnDoe/gridscalr/issues/239): F-097, F-098,
  F-100, F-101 — all four fixed by 0.27.0 phase 6; F-112 records the remaining
  unbound workspace-list codes.
- [#199](https://github.com/MajorJohnDoe/gridscalr/issues/199): F-036.
  [#200](https://github.com/MajorJohnDoe/gridscalr/issues/200): F-035.
- Deferred beyond 0.27.0: F-011 (schema 27 candidate), F-054, F-056, F-057,
  F-065 and F-067.
- F-075, F-076, F-079, F-080 and F-082 stay in
  [#234](https://github.com/MajorJohnDoe/gridscalr/issues/234).

The plan is [`0.27.md`](../0.27.md); the epic is
[#242](https://github.com/MajorJohnDoe/gridscalr/issues/242).

## Recorded findings

The section name is historical: it holds every entry regardless of status. The
per-entry **Status** is authoritative. A `fixed` entry is kept as history only.

### F-001 — Model imports a feature module

- **Date:** 2026-11-10
- **Phase:** pre-foundation observation
- **Severity:** P2
- **Area:** architecture
- **Status:** fixed — 0.25.0 phase 15 ([#195](https://github.com/MajorJohnDoe/gridscalr/issues/195))
- **Evidence:** `src/model/layers.ts` imported `features/countTypes/model`;
  `src/model/{geometry,hitTest,snap}.ts` imported
  `features/schematics/symbols/registry`.
- **Problem:** A lower-layer model file depends on a feature module, the reverse
  of the dependency direction in ADR 0008. Shared defaults currently live inside
  the count-types feature.
- **Impact:** It makes the model layer harder to test and risks a cycle when a
  feature imports model types. It is also an example new foundation code must not
  copy.
- **Next step:** Decide whether the default count types belong in `src/model` or
  whether the feature must provide them through an explicit injection point.
  Handle this as a separate refactor, not inside Phase 1.
- **Resolution:** Phase 15 moved the shared rules into the model and made the
  feature import them. `src/model/countTypes.ts` now owns the built-in defaults,
  normalization, lookup, management and presets; `src/features/countTypes/`
  keeps only its dialog and gains an `index.ts` public surface. The pure
  sign-plus-schematic catalogue and lookup moved to
  `src/model/symbols/{catalog.ts,schematic/}`, and the schematics feature
  registry re-exports them for its localized labels, search text and render
  helpers. `tests/modelBoundary.test.ts` walks `src/model` and fails on any
  import that resolves into `src/features`, with no allowlist, and an ESLint
  `no-restricted-imports` pattern blocks the same import. The earlier "Phase 7
  removed the unused helper from `paths.ts`" note was a different change and is
  superseded.
- **Related:** ADR [0008](../../adr/0008-integration-module-boundaries.md), ADR
  [0013](../../adr/0013-module-first-foundation.md), issue
  [#157](https://github.com/MajorJohnDoe/gridscalr/issues/157).

### F-002 — Rust files are outside the line-budget check

- **Date:** 2026-11-10
- **Phase:** pre-foundation observation
- **Severity:** P2
- **Area:** tooling / Rust
- **Status:** fixed — 0.25.0 phase 14 ([#194](https://github.com/MajorJohnDoe/gridscalr/issues/194))
- **Evidence:** `src-tauri/src/package.rs` is about 2,150 lines and
  `src-tauri/src/commands.rs` about 540; `check:file-budgets` scans only `src/`.
- **Problem:** The frontend has a blocking file budget, but large Rust modules
  have no equivalent guard. New conditional-write and source-storage commands
  could grow the same files.
- **Impact:** Rust modules can become the next set of large, hard-to-review
  files even while the frontend stays within budget.
- **Resolution:** `npm run check:file-budgets` now scans `src-tauri/src` with a
  400-line default and reviewed `{ "max", "reason" }` exceptions for
  `commands.rs`, `package.rs`, `project_write.rs` and `source_copy.rs`.
  `--update` raises an existing exception but refuses a new oversized Rust file
  and prunes stale exceptions.
- **Next step:** A Rust module-boundary check beyond line counts is recorded as
  F-097.
- **Related:** ADR [0013](../../adr/0013-module-first-foundation.md).

### F-003 — Unused page remap helper

- **Date:** 2026-11-10
- **Phase:** pre-foundation observation
- **Severity:** P3
- **Area:** page model
- **Status:** fixed
- **Evidence:** `remapPageItems()` is exported from `src/io/projectFile/paths.ts`
  but has no call site in `src/`.
- **Problem:** It looks like a general page-remap helper, but it only filters
  items beyond the page count. Leaving it in place suggests a second, incomplete
  remap path beside `deletePageFromProject()`.
- **Impact:** Low today; it can confuse the Phase 3 migration and future page
  operations.
- **Next step:** Remove it when Phase 3 replaces numeric remapping, or document
  why it must stay. Confirm with a search before deleting.
- **Related:** issue [#155](https://github.com/MajorJohnDoe/gridscalr/issues/155).

### F-005 — Restored backups cannot resolve relative drawing links

- **Date:** 2026-11-10
- **Phase:** 1 — safe save
- **Severity:** P2
- **Area:** backup / document loading
- **Status:** fixed
- **Evidence:** `restoreProjectBackup()` called `loadProjectData(project, null,
  true)`. With a null project path, `documentFlows.ts` could not resolve
  `relativePath`, so it relied on each document's stored absolute path.
- **Problem:** A backup stayed usable only while the original drawing paths
  still existed. If the project folder and drawings moved together, a restored
  backup asked the user to relink even though the backup's relative links were
  correct for the original location.
- **Resolution:** 0.24.0 phase 10 ([#176](https://github.com/MajorJohnDoe/gridscalr/issues/176))
  adds the pure `planRestoreLinks()` model. A restored backup resolves each
  relative link against the origin path recorded in the backup manifest and
  then against the folder of the open project, so a moved project folder and a
  backup written before the manifest both resolve. A document whose relative
  link no longer resolves is reported before the load and must be located
  explicitly; the stale absolute path is never substituted silently. A document
  without a relative link still uses its stored absolute path, which is its
  only reference.
- **Related:** ADR [0010](../../adr/0010-project-file-integrity.md), robustness
  §7.2, F-063.

### F-006 — Backup history is keyed only by project ID

- **Date:** 2026-11-10
- **Phase:** 1 — safe save
- **Severity:** P3
- **Area:** backup
- **Status:** accepted
- **Evidence:** `project_write.rs` stores backups under
  `backups/<safe-project-id>/`, and restore lists only the open project's ID.
- **Problem:** A duplicated project file keeps the same project ID and shares
  the backup history. A project whose ID was repaired, or a new unsaved project
  after a restart, has no discoverable list. A backup that should travel with a
  project is invisible outside the original computer.
- **Impact:** Low today; restore remains a local convenience, and **Save a
  copy…** / **Package project…** are the portable paths.
- **Next step:** Decide whether backups need a small manifest with project name,
  path and ID, or whether the project ID alone is enough for the 1.0 scope.
- **Related:** ADR [0010](../../adr/0010-project-file-integrity.md), robustness
  §7.2.

### F-007 — Read-only mode blocks saving, not editing

- **Date:** 2026-11-10
- **Phase:** 2 — recovery and open-elsewhere
- **Severity:** P2
- **Area:** recovery / view-only session
- **Status:** fixed
- **Evidence:** `ProjectSession.saveProject()` refused a normal save when
  `store.readOnly` was set, but the store remained editable and canvas tools
  stayed active. The banner pointed only to **Save a copy…**.
- **Problem:** The label said read-only, but the in-memory project could still be
  changed. A user may expect that taking over is required for any edit. The
  refusal was safe for the disk file, but the interaction was ambiguous.
- **Impact:** No silent overwrite was possible. Local edits in a read-only
  session survived only through **Save a copy…**, which was easy to miss.
- **Resolution:** 0.24.0 phase 11 makes read-only a true **View-only** mode. The
  store, canvas, inspectors, menus, context menus and shortcuts reject every
  project mutation. Inspection, search, reference view, export, package and
  **Save a copy…** stay available. **Take over to edit** re-checks the lease
  before editing is enabled.
- **Related:** robustness §7.3, issue
  [#154](https://github.com/MajorJohnDoe/gridscalr/issues/154), [#177](https://github.com/MajorJohnDoe/gridscalr/issues/177).

### F-008 — Recovery retention is count-based, not size-based

- **Date:** 2026-11-10
- **Phase:** 2 — recovery and open-elsewhere
- **Severity:** P2
- **Area:** recovery storage
- **Status:** fixed — 0.24.0 phase 8 ([#174](https://github.com/MajorJohnDoe/gridscalr/issues/174))
- **Evidence:** `AUTOSAVE_RECORDS_PER_PROJECT = 2` and
  `CHECKPOINTS_PER_PROJECT = 10` in `features/sessionRecovery/record.ts`. Each
  record stores a serialized project string.
- **Problem:** A large project kept two full autosaves and up to ten full
  checkpoints without a byte budget. On a quota-limited origin this could exhaust
  storage and turn autosave off exactly when the project was largest.
- **Fix:** `features/sessionRecovery/budget.ts` adds a 64 MiB per-project and
  256 MiB total budget, size-aware pruning oldest first, and protection for the
  newest autosave and newest checkpoint. The store prunes before writing, the
  recovery center and diagnostics report the footprint, and a quota failure
  names the file save and the recovery center.
- **Related:** robustness §7.2, `docs/limitations.md`.

### F-009 — Lease instance identity is session-scoped and coarse

- **Date:** 2026-11-10
- **Phase:** 2 — recovery and open-elsewhere
- **Severity:** P3
- **Area:** lease
- **Status:** accepted
- **Evidence:** `features/sessionRecovery/instance.ts` stores the instance ID in
  `sessionStorage` and derives the host label from the user-agent family only.
- **Problem:** A window opened with `window.open` can inherit sessionStorage and
  therefore the same instance ID. The host label cannot distinguish two
  computers of the same operating system. Neither is used as identity for
  access control; the lease only warns.
- **Impact:** In a rare duplicate-instance case the app may treat another live
  session as its own. The conditional write still prevents silent overwrite.
- **Next step:** Add a per-window random suffix and, if useful, an optional
  user-set non-personal machine label. Keep the lease advisory.
- **Related:** ADR [0010](../../adr/0010-project-file-integrity.md), robustness
  §7.3.

### F-010 — Metadata watcher can miss a same-size, same-mtime change

- **Date:** 2026-11-10
- **Phase:** 2 — recovery and open-elsewhere
- **Severity:** P3
- **Area:** open-elsewhere watcher
- **Status:** accepted
- **Evidence:** `features/sessionRecovery/watch.ts` checks size and mtime first,
  then hashes only when either changed.
- **Problem:** A tool that replaces the file and preserves both size and mtime
  is not noticed by the banner. The conditional save still detects the hash
  mismatch on the next save.
- **Impact:** Only the non-blocking banner is affected; no data is overwritten.
- **Next step:** Leave as designed unless banner accuracy becomes important, or
  add an occasional full hash while the window is idle.
- **Related:** robustness §7.3, ADR
  [0010](../../adr/0010-project-file-integrity.md).

### F-014 — Managed drawings folder is fixed, not user-selectable

- **Date:** 2026-11-10
- **Phase:** 4 — source storage
- **Severity:** P2
- **Area:** source storage
- **Status:** accepted
- **Evidence:** `src-tauri/src/source_copy.rs` always derives
  `<project stem>.drawings` next to the project file. ADR 0012 says “a sibling
  folder such as”; robustness §13 open question 5 asked whether the folder should
  be selectable.
- **Problem:** A team cannot choose a shared drawings folder, and renaming the
  project file leaves an older drawings folder name. Relative links keep working,
  but a second consolidation creates a new folder.
- **Impact:** Self-contained projects work as designed; storage layout is not
  configurable.
- **Next step:** Decide whether a project-level drawings-folder preference is
  worth a schema field and a migration, or keep the fixed sibling folder and
  document it as a design choice.
- **Related:** ADR [0012](../../adr/0012-source-storage-modes.md), robustness
  §7.9 and §13.

### F-015 — Cloud/network detection is a path-segment heuristic

- **Date:** 2026-11-10
- **Phase:** 4 — source storage
- **Severity:** P3
- **Area:** import recommendation
- **Status:** accepted
- **Evidence:** `src/features/sourceStorage/mode.ts` matches UNC prefixes and a
  short list of cloud-client folder names.
- **Problem:** A renamed client folder is not recognised, and an unrelated folder
  called `Box` or `Sync` could be flagged. The recommendation can therefore be
  absent or unnecessary.
- **Impact:** Only the non-blocking recommendation is affected. Reference stays
  valid and **Use managed copy** is always available.
- **Next step:** Leave as accepted unless users report missed cloud clients; keep
  the list in one module and document it in `docs/limitations.md`.
- **Related:** ADR [0012](../../adr/0012-source-storage-modes.md).

### F-016 — Same-size source changes can be missed between status polls

- **Date:** 2026-11-10
- **Phase:** 4 — source storage
- **Severity:** P3
- **Area:** source status
- **Status:** accepted
- **Evidence:** `src/source/sourceStatus.ts` caches a hash by path, byte size and
  stored checksum. A replacement that preserves the byte size between polls
  reuses the cached hash until the app restarts or the document reloads.
- **Problem:** The banner can lag behind a same-size replacement. The next open
  and any explicit Reload still perform a full checksum check.
- **Impact:** No data loss; the working drawing stays on the old bytes until the
  user reloads. This is the same class as F-010 for the project file.
- **Next step:** Add an occasional forced hash while the window is idle, or
  accept it as the documented polling trade-off.
- **Related:** F-010, robustness §7.9.

### F-017 — Managed copies are not garbage-collected

- **Date:** 2026-11-10
- **Phase:** 4 — source storage
- **Severity:** P2
- **Area:** source storage
- **Status:** fixed (0.27.0 phase 2, #241)
- **Evidence:** `detachManagedCopy()` and page/document removal change the
  project only. `source_copy.rs` never deletes a drawing.
- **Problem:** Detaching, deleting a page or replacing a source leaves the managed
  copy on disk. Over time the drawings folder can contain files no document
  references.
- **Impact:** No data loss and no project corruption; only disk usage grows. A
  package includes only referenced documents, so unreferenced copies do not
  travel.
- **Resolution:** The project doctor's source section lists every unreferenced
  managed file with its size and the total and offers one explicit **Remove unused
  drawings…** action. The reference set and the folder listing are re-read
  immediately before the removal, so a file that became referenced or vanished is
  skipped. The Rust command (`source_remove_managed_copies`) re-reads the folder
  once more and never hard-deletes: it moves each file to the operating system
  trash when available and otherwise into one timestamped `.removed` folder
  beside the project, whose path the doctor reports. The action is disabled for a
  read-only project and when the folder holds no unused copy. Nothing is removed
  on save or on a timer.
- **Related:** robustness §7.9, `docs/limitations.md`,
  `src-tauri/src/source_cleanup.rs`.

### F-018 — Consolidation failure can leave unreferenced copies

- **Date:** 2026-11-10
- **Phase:** 4 — source storage
- **Severity:** P3
- **Area:** source storage
- **Status:** accepted
- **Evidence:** `copyActions.ts` copies each drawing before it mutates the
  project. If a later copy fails, earlier copied files remain on disk while the
  project is unchanged.
- **Problem:** A failed consolidation can leave stray files beside the project.
- **Impact:** The project and every original stay valid. The user can delete the
  stray files or run consolidation again; the content-hash name makes the second
  run reuse an identical copy.
- **Next step:** Optionally track partial copies in the failure dialog. Do not
  delete files automatically.
- **Related:** F-017.

### F-019 — The validator proves internal references, not external truth

- **Date:** 2026-11-10
- **Phase:** 5 — integrity and project doctor
- **Severity:** P2
- **Area:** project integrity
- **Status:** accepted
- **Evidence:** `src/model/integrity.ts` checks IDs, references, page ranges, OCR
  checksums against stored data, asset MIME/data and geometry. It does not read
  source files, managed-copy folders or package contents.
- **Problem:** A structurally valid project can still point at a missing,
  replaced or wrong source PDF. The doctor cannot prove that a drawing is the
  right revision or that quantities are commercially correct.
- **Impact:** The save is safe against internal data loss, but external source
  truth still depends on the source-status banner, checksum checks on open and
  the user's review.
- **Next step:** Consider a source-availability section in the doctor that uses
  the existing source-status checks without making file existence a save error.
- **Related:** `docs/limitations.md`, robustness §7.6 and §7.9.

### F-020 — Duplicate-ID repair keeps the first occurrence

- **Date:** 2026-11-10
- **Phase:** 5 — integrity and project doctor
- **Severity:** P2
- **Area:** project integrity / repairs
- **Status:** accepted
- **Evidence:** `src/features/projectIntegrity/repair.ts` renames later
  duplicates and leaves the first ID in place. References that used the
  duplicated ID cannot identify which occurrence they meant.
- **Problem:** Items and page state that logically belonged to the renamed
  duplicate stay attached to the first occurrence. The repair preserves every
  entity but can associate references with the wrong page, layer or category.
- **Impact:** No data is deleted, but a repaired copy may need a manual review of
  affected pages and markups.
- **Next step:** If a future import or sync path can produce duplicate IDs with
  distinguishable references, add a mapping-aware repair with a review step.
  Do not guess from array order without evidence.
- **Related:** `docs/limitations.md`, `tests/projectDoctor.test.ts`.

### F-021 — Import provenance is stored but not shown in the interface

- **Date:** 2026-11-10
- **Phase:** 5 — integrity and project doctor
- **Severity:** P2
- **Area:** import provenance
- **Status:** fixed — 0.25.0 phase 7 ([#188](https://github.com/MajorJohnDoe/gridscalr/issues/188))
- **Evidence:** `PageRecord.provenance` was written by `prepareProjectImport()`
  and documented in `docs/project-file.md`, but no panel or report displayed it.
- **Problem:** A user could not see which source project revision a page came
  from without inspecting the JSON. The data is useful for support and later
  merge decisions but was invisible.
- **Impact:** Provenance was preserved and validated; only its presentation was
  missing.
- **Resolution:** Properties shows a read-only **Imported page** section for the
  current page, and the Markups table adds a compact **Imported** column only
  when a visible row has provenance. Both render shortened identifiers, the
  short revision hash, the revision time, the source page and the import time.
  Malformed records are omitted, and diagnostics stay path-free.
- **Related:** robustness §7.7, schema 25 optional fields,
  `src/features/importProvenance/`.

### F-023 — OCG groups cannot express page-scoped layer visibility

- **Date:** 2026-11-10
- **Phase:** 6 — interoperability
- **Severity:** P2
- **Area:** PDF export / OCG
- **Status:** accepted — one group per layer, documented trade-off (0.27.0 phase 7)
- **Evidence:** `src/pdf/export/ocg.ts` creates one OCG per exported visible
  layer. Marked content is written only on pages where the layer is visible, but
  the reader toggles the group for the whole document.
- **Problem:** A layer that is visible on one page and hidden on another cannot
  be represented faithfully. Turning the group off hides the layer on every
  exported page where it was visible.
- **Impact:** The flattened default is unchanged and hidden content never
  exports. Only the optional reader-side toggle is coarser than the canvas rule.
- **Resolution (0.27.0 phase 7):** ADR
  [0016](../../adr/0016-optional-content-export-shape.md) keeps one group per layer
  and accepts the document-wide toggle. Per-page groups were rejected because
  they multiply the reader's layer list by the page count (a 40-page export with
  15 layers becomes 600 entries) and cannot express the layer hierarchy that
  schema 26 added. `docs/limitations.md` and the drawing-export section of the
  user guide state the trade-off.
- **Related:** robustness §7.8, `docs/limitations.md`.

### F-024 — Review annotations have approximate geometry and reader-dependent appearance

- **Date:** 2026-11-10
- **Phase:** 6 — interoperability
- **Severity:** P2
- **Area:** PDF export / annotations
- **Status:** accepted
- **Evidence:** `src/pdf/export/annotations.ts` writes `Square`, `Circle`, `Line`,
  `PolyLine`, `Polygon` and `Text` dictionaries with no appearance stream.
- **Problem:** A reader draws its own appearance for these dictionaries. Item
  labels, leaders and measurement values are not reproduced, and a rotated or
  complex item is represented by its bounding box or vertex list. The
  annotations are not a project and cannot be imported back.
- **Impact:** They are useful for review, filtering and comments in another
  reader but must not be presented as an editable or measurement-exact output.
- **Next step:** Leave as the documented review artifact. If appearance fidelity
  becomes a requirement, add generated appearance streams behind a separate
  decision and keep the flattened page unchanged.
- **Related:** `docs/limitations.md`, robustness §7.8.

### F-025 — Conflict comparison is heuristic and project-data only

- **Date:** 2026-11-10
- **Phase:** 6 — interoperability
- **Severity:** P2
- **Area:** save integrity / compare
- **Status:** accepted
- **Evidence:** `buildConflictComparison()` calls `compareRevisions()`, which
  matches items by id, then geometry, then the nearest same-kind item inside a
  12 pt move tolerance. It never reads source drawing bytes.
- **Problem:** A heavily reworked item can appear as removed plus added rather
  than changed. A source PDF that changed outside GridScalr is not part of the
  conflict comparison, because the project stores the source checksum
  separately.
- **Impact:** The summary is read-only and the safe default still preserves both
  versions, but the diff is not a formal three-way merge base.
- **Next step:** Keep comparison read-only. A future merge would need a common
  base and stable semantic IDs, as recorded in robustness §12.
- **Related:** F-004, ADR [0010](../../adr/0010-project-file-integrity.md).

### F-026 — Share package has no operating-system share sheet

- **Date:** 2026-11-10
- **Phase:** 6 — interoperability
- **Severity:** P3
- **Area:** package / share flow
- **Status:** accepted
- **Evidence:** **File → Share project package…** opens the normal save dialog
  and writes a local `.gridscalr.zip`. There is no email, upload or OS share
  integration.
- **Problem:** The action is the obvious in-app share path but does not hand the
  file to another application automatically.
- **Impact:** The user still chooses where the package is written and sends it
  through their own channel. This keeps the app local-first with no network
  dependency.
- **Next step:** Add an OS share integration only with an explicit product
  decision; it must not introduce a network dependency or bypass the source
  write guard.
- **Related:** ADR [0002](../../adr/0002-project-package.md), robustness §7.8.

### 0.24.0 phase 1 — security audit (2026-11-11)

Full evidence, impact and acceptance criteria are in
[`docs/security-audit.md`](../../security-audit.md). No P0 was found. These entries
are `open` because the follow-up phases exist but their scope still has to be
confirmed against the audit.

#### F-028 — The shipped page has two CSP policies and keeps dev origins

- **Date:** 2026-11-11
- **Phase:** 0.24.0 phase 1 — security audit
- **Severity:** P2
- **Area:** CSP / webview
- **Status:** fixed
- **Evidence:** `index.html` has a meta CSP with `script-src 'self'` and
  `connect-src ... ws://localhost:1420 http://localhost:1420`. Tauri adds a
  different policy as an HTML response header from `src-tauri/tauri.conf.json`.
  Both are enforced; the meta tag is never replaced.
- **Problem:** The production build still allows the page to open an HTTP or
  WebSocket connection to `localhost:1420`, and the two policies can drift. A
  main-thread WebAssembly use would fail against the meta tag while passing
  against the configured policy. `object-src`, `base-uri`, `frame-src` and
  `form-action` are missing and `freezePrototype` is off.
- **Impact:** A weaker-than-intended policy and a fragile configuration. No
  current exploit and no current user-visible break, because the bundled
  WebAssembly runs inside workers.
- **Next step:** Make one policy authoritative, keep dev origins in `devCsp`,
  add the missing directives and evaluate `freezePrototype`. Phase 2, #168.
- **Resolution:** Phase 2 removed the meta CSP from `index.html`, made `app.security.csp` the only production policy, kept the HMR origins in `devCsp`, and added `object-src`, `base-uri`, `frame-src` and `form-action`. `freezePrototype` was evaluated and kept off: pdf-lib assigns `PDFHeader.prototype.toString`, so the page throws under a frozen `Object.prototype`; the packaged WebKitGTK smoke test never left the boot screen. The value and reason are recorded in `security/policy.json`. `npm run check:security` compares the configuration with `security/policy.json`; `npm run test:csp` asserts the dev meta equals `devCsp`. See `docs/security-policy.md`.
- **Related:** `docs/security-audit.md` §4, `index.html`,
  `src-tauri/tauri.conf.json`.

#### F-029 — Worker contexts are outside the configured CSP

- **Date:** 2026-11-11
- **Phase:** 0.24.0 phase 1 — security audit
- **Severity:** P2
- **Area:** CSP / worker
- **Status:** fixed
- **Evidence:** PDF.js and Tesseract are started as same-origin URL workers.
  Tauri attaches the CSP header only to HTML assets, and Chromium does not apply
  a page's meta CSP to a same-origin URL worker (verified with a worker that
  compiled WebAssembly under `script-src 'self'`).
- **Problem:** `script-src`, `connect-src` and `worker-src` do not constrain what
  the PDF.js and Tesseract workers can load or fetch.
- **Impact:** A compromised bundled worker could load or fetch an arbitrary
  origin without a CSP violation. No malicious worker code exists today, so this
  is containment rather than an active exploit.
- **Next step:** Give worker responses a policy (header on all assets or a
  `blob:` worker that inherits the document policy) and prove that OCR and
  scanned PDFs still work. Phase 2, #168.
- **Resolution:** `src/pdf/pdfRenderer.ts` and `src/search/ocr.ts` now start their bundled workers from blob shims so the worker inherits the document policy. `npm run test:csp` starts the real Tesseract worker, imports a same-origin module from a blob worker and proves a remote fetch is blocked.
- **Related:** `docs/security-audit.md` §4.3, `src/pdf/pdfRenderer.ts`,
  `src/search/ocr.ts`.

#### F-030 — `core:default` grants more than GridScalr uses

- **Date:** 2026-11-11
- **Phase:** 0.24.0 phase 1 — security audit
- **Severity:** P2
- **Area:** Tauri capabilities
- **Status:** fixed
- **Evidence:** `src-tauri/capabilities/default.json` grants `core:default`,
  which expands to path, event, window, webview, app, image, resources, menu and
  tray defaults. The frontend uses only `api/core`, `api/window`, `api/webview`
  and `api/event`; it creates no native menu, tray or image and does not call
  `close()`.
- **Problem:** Every extra permission is reachable after a renderer compromise.
  `core:image:allow-from-path` and the menu/tray/devtools commands are
  unnecessary.
- **Impact:** A larger blast radius than the app needs; it also weakens the
  "capabilities are no broader than the app needs" 1.0 criterion.
- **Next step:** Replace `core:default` with `core:event:default`, the six
  explicit window permissions and `dialog:default`; drop `allow-close`. Phase 2,
  #168.
- **Resolution:** `src-tauri/capabilities/default.json` now grants `core:event:default`, six explicit window permissions and `dialog:allow-open`/`allow-save`. `core:window:allow-internal-toggle-maximize` is kept for the custom title bar double-click; `allow-close` is gone because the close flow calls `destroy()`. Every permission is justified in `security/policy.json` and checked by `npm run check:security`.
- **Related:** `docs/security-audit.md` §3.1.

#### F-031 — The write guard ignores the original path of a managed copy

- **Date:** 2026-11-11
- **Phase:** 0.24.0 phase 1 — security audit
- **Severity:** P2
- **Area:** source storage / write guard
- **Status:** fixed — `c2058bb`
  ([#203](https://github.com/MajorJohnDoe/gridscalr/pull/203)); corrected
  2026-11-26
- **Evidence:** `sourceDocumentPaths()` adds `document.path` and the resolved
  `relativePath` only. A managed document keeps its original drawing in
  `DocumentRef.originalPath`, which is never protected.
- **Problem:** The original behind a managed copy can be overwritten if the user
  chooses it as a save or export target.
- **Impact:** Source data loss through an alternate path, which is the failure
  the guard exists to prevent.
- **Resolution:** Fixed in `c2058bb` ([#203](https://github.com/MajorJohnDoe/gridscalr/pull/203)),
  the same day this was recorded; the entry stayed `open` after #169 closed.
  `sourceDocumentPaths()` now adds every `document.originalPath` and the
  managed-copy folder itself (`src/io/projectFile/paths.ts:62`, marked F-031),
  so the original behind a copy is a protected save and export target.
  `tests/robustness/adversarialInputs.test.ts` asserts it for a managed document
  and for a saved copy.
- **Related:** `docs/security-audit.md` §5.1, ADR
  [0012](../../adr/0012-source-storage-modes.md).

#### F-032 — No byte limit on project or file reads

- **Date:** 2026-11-11
- **Phase:** 0.24.0 phase 1 — security audit
- **Severity:** P2
- **Area:** project loading / IPC
- **Status:** fixed — `c2058bb`
  ([#203](https://github.com/MajorJohnDoe/gridscalr/pull/203)); corrected
  2026-11-26
- **Evidence:** `read_text`, `read_binary` and `file_size` read or hash the whole
  file. `parseProjectWithReport()` calls `JSON.parse()` with no size check.
  `source_find_by_hash()` hashes up to 4096 files with no total-byte budget.
- **Problem:** An oversized or crafted project can exhaust WebView memory and
  lose unsaved work; a multi-gigabyte source has the same effect.
- **Impact:** Denial of service with a possible loss of unsaved edits.
- **Resolution:** `read_limited` and `read_text_limited` refuse a project above
  `MAX_PROJECT_BYTES` (256 MiB) and a source above `MAX_SOURCE_BYTES` (1 GiB)
  before anything is buffered (`src-tauri/src/path_guard.rs:23–27`), and
  `MAX_HASH_SCAN_BYTES` (2 GiB) bounds `source_find_by_hash`
  (`src-tauri/src/source_copy.rs:355`). `src/io/limits.ts` mirrors the values
  and names F-032/F-033; `docs/limitations.md` states the user-facing limits.
- **Related:** `docs/security-audit.md` §6.1.

#### F-033 — Package extraction can write 16 GiB without disclosure

- **Date:** 2026-11-11
- **Phase:** 0.24.0 phase 1 — security audit
- **Severity:** P2
- **Area:** project package
- **Status:** fixed — `c2058bb`
  ([#203](https://github.com/MajorJohnDoe/gridscalr/pull/203)); corrected
  2026-11-26
- **Evidence:** `MAX_TOTAL_BYTES = 16 GiB` and `MAX_ENTRY_BYTES = 4 GiB` in
  `src-tauri/src/package.rs`. `package_inspect` does not return the uncompressed
  total and extraction does not check free space.
- **Problem:** A malicious or corrupted package can fill the destination disk
  before checksum verification or the final rename completes.
- **Impact:** Disk exhaustion and a failed extraction; the temporary folder is
  removed but the disk can already be full.
- **Resolution:** The uncompressed cap fell from 16 GiB to 2 GiB
  (`src-tauri/src/package/limits.rs`, which names F-033), `package_inspect`
  returns `uncompressed_bytes`, and `extract.rs` calls `ensure_free_space`
  before writing a single entry. The package dialog shows the expected
  uncompressed size, and `docs/limitations.md` states the limits. The
  creation-side counterpart is F-044.
- **Related:** `docs/security-audit.md` §6.2.

#### F-034 — An untrusted project can reference any local path

- **Date:** 2026-11-11
- **Phase:** 0.24.0 phase 1 — security audit
- **Severity:** P2
- **Area:** project input / path resolution
- **Status:** fixed — `c2058bb`
  ([#203](https://github.com/MajorJohnDoe/gridscalr/pull/203)); corrected
  2026-11-26
- **Evidence:** `normalizeDocument()` accepts any absolute `path` and any
  `relativePath`; `resolveRelativePath()` resolves `..`. The existing test
  asserts that `../../drawings/a.pdf` resolves outside the project folder.
- **Problem:** Opening a project from an untrusted source can make the app read,
  hash and display any local PDF/TIF the user can access. It cannot write to the
  file and cannot send it anywhere.
- **Impact:** Local disclosure on screen and a mismatch with a naive reading of
  the `SECURITY.md` path-traversal guarantee. Reference mode intentionally
  allows drawings outside the project folder.
- **Resolution:** Paths stay unconfined by decision. The trust model is stated in
  `SECURITY.md` ("treat a project file as input") and in `docs/user-guide.md`,
  and `outsideProjectReferences()`
  (`src/features/sourceStorage/outsideReferences.ts`, marked F-034) feeds both
  the dismissible shell banner and the project doctor's source section, with
  tests in `tests/sourceStorage.test.ts` and
  `tests/robustness/adversarialInputs.test.ts`.
- **Related:** `docs/security-audit.md` §5.5, `SECURITY.md`.

#### F-035 — GitHub Actions are referenced by mutable tags

- **Date:** 2026-11-11
- **Phase:** 0.24.0 phase 1 — security audit
- **Severity:** P2
- **Area:** release supply chain
- **Status:** fixed — 0.27.0 phase 5 ([#200](https://github.com/MajorJohnDoe/gridscalr/issues/200))
- **Evidence:** The workflows use `actions/checkout@v7`,
  `actions/upload-artifact@v7`, `Swatinem/rust-cache@v2`,
  `dtolnay/rust-toolchain@stable` and other major tags.
- **Problem:** A moved or compromised tag runs new code in the build that
  produces the release artifacts. Tokens are read-only but the artifacts are the
  target, and the builds are unsigned.
- **Impact:** A tampered release is hard for a user to detect.
- **Fix:** every remote `uses:` reference is a full 40-character commit SHA with
  its release in a trailing comment; `npm run check:actions` rejects a tag,
  branch, short SHA or a missing comment and runs in the local gate and CI.
  `dtolnay/rust-toolchain` is pinned to a `master` commit and names
  `toolchain: stable` explicitly. The pins stay manual; no Dependabot or Renovate
  rule was added (non-goal of #200), and the bump procedure is in
  `docs/releasing.md`.
- **Related:** `docs/security-audit.md` §8.3.

#### F-036 — Windows path guarantees are built but not tested on Windows

- **Date:** 2026-11-11
- **Phase:** 0.24.0 phase 1 — security audit
- **Severity:** P3
- **Area:** tests / filesystem
- **Status:** fixed — 0.27.0 phase 4 ([#199](https://github.com/MajorJohnDoe/gridscalr/issues/199))
- **Evidence:** `cargo test --lib` runs only on Ubuntu. The Windows and macOS CI
  jobs build and smoke-test but do not run the Rust unit tests; the symlink and
  hard-link cases are `#[cfg(unix)]` or skipped by the filesystem.
- **Problem:** Junctions, UNC spellings, verbatim prefixes, trailing dots or
  spaces and alternate data streams are handled in the guard but never exercised
  on Windows.
- **Impact:** A regression in the source write guard could ship undetected.
- **Next step:** Run the save and package Rust test modules on Windows and add
  Windows-only junction and trailing-dot tests. Phase 3, #169.
- **Resolution:** The `desktop` matrix job runs `cargo test --lib` on Ubuntu,
  Windows and macOS before it builds the shell.
  `src-tauri/src/path_guard_windows_tests.rs` (Windows-only) covers a junction
  escape, a trailing-dot and trailing-space alias, drive-relative rejection, UNC
  spellings, a real case-insensitive volume and a verbatim-prefix comparison
  that fails if the canonicalization branch is removed. Two existing assertions
  that compared a native path with a `/`-separated literal were changed to
  compare path components, because they only held on Linux. 8.3 short names and
  alternate data streams stay untested and are named in `docs/testing.md`.
- **Related:** `docs/security-audit.md` §5.1, `docs/testing.md`.

#### F-037 — Test-only IPC commands are shipped in release builds

- **Date:** 2026-11-11
- **Phase:** 0.24.0 phase 1 — security audit
- **Severity:** P3
- **Area:** Tauri commands
- **Status:** fixed
- **Evidence:** `smoke_test_dir` and `finish_smoke_test` are registered
  unconditionally; `finish_smoke_test` calls `app.exit(code)`.
- **Problem:** A renderer script can read a path string and exit the app, a
  capability that exists only for CI.
- **Impact:** Small; no data exposure.
- **Next step:** Register the commands only when `--smoke-test` is supplied or
  behind a debug build, while keeping the packaged smoke test working. Phase 2,
  #168.
- **Resolution:** The commands moved to `src-tauri/src/smoke.rs`, which is compiled with `#[cfg(debug_assertions)]` only; the frontend asks for the smoke directory only when the `__TAURI_DEBUG__` define is true. The CI smoke test builds with `--debug`, so it keeps working. The check script rejects an unconditional registration.
- **Related:** `docs/security-audit.md` §3.2.

#### F-038 — `style-src 'unsafe-inline'` is only needed by two declarations

- **Date:** 2026-11-11
- **Phase:** 0.24.0 phase 1 — security audit
- **Severity:** P3
- **Area:** CSP / UI markup
- **Status:** fixed
- **Evidence:** `index.html` has an inline `<style>` block for the boot fallback;
  `src/ui/statusBar.ts` builds a `style="color:..."` attribute in an `innerHTML`
  string.
- **Problem:** The inline style block and the attribute force
  `style-src 'unsafe-inline'`, although every other style change uses the CSSOM.
- **Impact:** A weaker style policy and an avoidable HTML sink. The colour is
  canonicalized, so there is no current injection.
- **Next step:** Move the boot styles to an external CSS file, set the status-bar
  colour through the CSSOM and drop `'unsafe-inline'`. Phase 2, #168.
- **Resolution:** The boot styles moved to `public/boot.css` and the status-bar layer colour is set through the CSSOM in `src/ui/statusBar.ts`. Production `style-src` is `'self'` only; the check script rejects an inline style attribute in `index.html` or `src/`.
- **Related:** `docs/security-audit.md` §4.1 and §7.

#### F-039 — Development-only npm advisory remains open

- **Date:** 2026-11-11
- **Phase:** 0.24.0 phase 1 — security audit
- **Severity:** P3
- **Area:** dependencies
- **Status:** fixed
- **Evidence:** `npm audit` reports 10 moderate, all from `minimatch 10.2.6`
  (GHSA-g3hv-75wg-m249, Dependabot alert #4) through `eslint 10.14.0` and
  `typescript-eslint 8.72.1`. `npm audit --omit=dev` reports 0.
- **Problem:** A glob denial of service in developer tooling, not shipped.
- **Impact:** None for users; a slow lint run on hostile glob input.
- **Next step:** Update through the next eslint/typescript-eslint release or a
  scoped override; otherwise accept it explicitly in the dependency gate. Phase
  4, #170.
- **Resolution:** A scoped `overrides` entry pins `minimatch` to `^11.0.1` and
  `npm audit` is clean. The override sits outside ESLint's declared range, which
  is recorded as the accepted F-048.
- **Related:** `docs/security-audit.md` §8.1.

#### F-040 — Rust audit: one accepted advisory and four unmaintained crates

- **Date:** 2026-11-11
- **Phase:** 0.24.0 phase 1 — security audit
- **Severity:** P3
- **Area:** dependencies
- **Status:** accepted
- **Evidence:** OSV over all 462 lockfile packages: `glib 0.18.5`
  (GHSA-wrw7-89jp-8q8g, Dependabot alert #1) plus unmaintained
  `proc-macro-error 1.0.4`, `zvariant 5.15.1`, `zbus_names 4.3.5` and
  `zvariant_derive 5.15.1`.
- **Problem:** The glib soundness bug is Linux-only and pinned by Tauri's GTK
  0.18 generation; the unmaintained crates have no known vulnerability but will
  receive no fixes.
- **Impact:** Low; Windows artifacts are unaffected. The decision is already
  tracked by #21.
- **Next step:** Add `cargo audit` or `cargo deny` with a reviewed ignore list
  and revisit at the next Tauri/GTK upgrade. Phase 4, #170.
- **Resolution:** `security/dependency-allowlist.json` accepts the glib advisory
  and the four unmaintained crates with a written reason and a 2027-02-11 review
  date; `npm run check:dependencies` fails on an expired or stale entry. glib
  stays tracked by [#21](https://github.com/MajorJohnDoe/gridscalr/issues/21).
- **Related:** `docs/security-audit.md` §8.2, issue
  [#21](https://github.com/MajorJohnDoe/gridscalr/issues/21).

#### F-041 — A crashed save leaves project data in a temporary sibling

- **Date:** 2026-11-11
- **Phase:** 0.24.0 phase 1 — security audit
- **Severity:** P3
- **Area:** save integrity / filesystem
- **Status:** fixed
- **Evidence:** `atomic_write()` and `write_conditional()` create
  `.<name>.<pid>.<nanos>.<counter>.tmp` beside the target. The failure test
  asserts that the flushed temporary file remains after a replace failure.
- **Problem:** A crash between flush and rename leaves a full project copy beside
  the project, including in a cloud-synced folder, and it is never cleaned up.
- **Impact:** Data can be synced or seen by another person; disk usage grows.
- **Next step:** Remove stale temporary siblings for the same target on open or
  the next save, using PID plus age so a live process is never disturbed. Phase
  3, #169.
- **Resolution:** The shared path guard removes generated temporary siblings on
  the next save when they are older than ten minutes and do not carry the
  running process's id.
- **Related:** `docs/security-audit.md` §5.2.

#### F-042 — IPC error details expose absolute paths

- **Date:** 2026-11-11
- **Phase:** 0.24.0 phase 1 — security audit
- **Severity:** P3
- **Area:** diagnostics / error reporting
- **Status:** fixed
- **Evidence:** `CommandError.detail` and `WriteError.detail` embed the full path
  and OS error; `src/io/platformError.ts` shows the detail as a technical line
  that can be copied.
- **Problem:** A screenshot or copied error can reveal a customer folder or
  drawing name.
- **Impact:** Local disclosure only; diagnostics already sanitizes paths.
- **Next step:** Offer a sanitized copy action or sanitize the path in the
  dialog while keeping the on-screen detail. Phase 2, #168, or a small
  follow-up.
- **Resolution:** `src/model/pathText.ts` holds the shared sanitizer. Error dialogs keep the raw detail on screen for troubleshooting but offer **Copy sanitized details**, which removes absolute paths and keeps a structured command code. `tests/errorDetails.test.ts` covers the sanitizer and the code-preserving copy form.
- **Related:** `docs/security-audit.md` §7.

### F-043 — PDF export embeds a wall-clock time, so byte-identical output is not guaranteed

- **Date:** 2026-11-11
- **Phase:** 0.24.0 phase 1 — security audit (found during the CI run)
- **Severity:** P3
- **Area:** PDF export / tests
- **Status:** fixed
- **Evidence:** `src/pdf/pdfExport.ts` calls `PDFDocument.create()` with the
  pdf-lib default `updateMetadata: true`. pdf-lib writes
  `/ModificationDate (D:YYYYMMDDHHmmSSZ)` with second precision. The
  `pdfExport` test "leaves the flattened PDF unchanged when the option is off"
  exports the same project twice and compares the bytes; when the two exports
  straddle a second boundary the bytes differ. The 0.24.0 phase 1 PR failed
  once on exactly this assertion and passed on a local re-run.
- **Problem:** The exported content is deterministic but the file bytes are not,
  because the metadata time changes. The test is therefore flaky, and any
  byte-for-byte reproducibility claim for exports is imprecise.
- **Impact:** Test reliability only. The visual and measurement content is
  unchanged, and no security property depends on the timestamp.
- **Resolution:** `applyExportMetadata()` (`src/pdf/export/metadata.ts`) writes a
  deterministic info block from the project's `updatedAt` (falling back to
  `createdAt`, then the epoch) and a fixed producer/creator. Two exports of the
  same project are byte-identical. A dedicated test asserts the stored dates and
  reads the file back with `updateMetadata: false`, so inspecting the output no
  longer stamps a fresh `ModDate`. Shipped on `main` after the 0.25.0 tag; the
  next patch release carries it.
- **Related:** `docs/security-audit.md` §13, `tests/pdfExport.test.ts`,
  [#201](https://github.com/MajorJohnDoe/gridscalr/issues/201).

### F-044 — Package creation has no total output cap

- **Date:** 2026-11-11
- **Phase:** 0.24.0 phase 3 — path and package hardening
- **Severity:** P3
- **Area:** project package / disk
- **Status:** fixed (0.27.0 phase 1, #240)
- **Evidence:** `package_create` accepts a project JSON string, any number of
  `documents`/`exports`/`source_scans` sources and writes until the sources are
  exhausted. Phase 3 caps *extraction* at 2 GiB uncompressed and checks free
  space there, but the creating side has no equivalent total-byte or free-space
  check.
- **Problem:** A user can build a package larger than any extraction will accept,
  and a nearly full destination only fails part-way through the write.
- **Impact:** A failed write is cleaned up by the existing temporary-file rename
  and cancellation paths, so no partial package is left. Disk space can still be
  consumed while the write runs.
- **Resolution:** `package_limits::ensure_output_fits()` runs before the
  temporary file exists and refuses an over-cap content total with the new
  `PackageError::TooLarge` and a destination volume without the size plus the
  64 MiB reserve with `InsufficientSpace`. Both map to localized messages
  (`package.tooLarge`, `package.insufficientSpace`). `disk_space::available_bytes_at()`
  probes the nearest existing folder, so a not-yet-created destination folder
  still sees its volume. The package options dialog shows the expected
  uncompressed size and updates it as the optional exports change; the controller
  refuses a known-too-large package before it asks for a path. The check also
  exposed that `PackageError` serialized its `required_bytes`/`available_bytes`
  fields in snake_case, so the extraction free-space dialog always showed 0 and 0;
  `rename_all_fields = "camelCase"` fixes it and a test pins both limit variants.
- **Related:** `src-tauri/src/package.rs`, `src-tauri/src/package_limits.rs`,
  `src-tauri/src/disk_space.rs`, F-033.

### F-045 — A managed copy has no source-size cap

- **Date:** 2026-11-11
- **Phase:** 0.24.0 phase 3 — path and package hardening
- **Severity:** P3
- **Area:** source storage
- **Status:** fixed (0.27.0 phase 1, #240)
- **Evidence:** `copy_to_project` hashes and streams the source without a size
  limit, then verifies the copy. Phase 3 bounds *reads* at 1 GiB but the copy
  command is a separate path.
- **Problem:** Copying a multi-gigabyte PDF into `<project>.drawings/` succeeds
  and doubles the disk use of the drawing without a warning.
- **Impact:** Disk use and time only; the checksum verification still proves the
  copy matches the source.
- **Resolution:** `copy_to_project` checks the source metadata against
  `MAX_SOURCE_BYTES` before it hashes or streams anything and returns the shared
  `fileTooLarge` code, which the UI already localizes. The check runs before the
  drawings folder is created, so a refused copy leaves no folder and the source
  stays untouched.
- **Related:** `src-tauri/src/source_copy.rs`, `src-tauri/src/path_guard.rs`.

### F-046 — Stale temporary cleanup runs only on save

- **Date:** 2026-11-11
- **Phase:** 0.24.0 phase 3 — path and package hardening
- **Severity:** P3
- **Area:** atomic writes
- **Status:** fixed (0.27.0 phase 1, #240)
- **Evidence:** `clean_stale_temporaries()` is called by `atomic_write` and
  `write_conditional_with`. Opening a project never triggers it, and package
  extraction and backup temporary folders keep their own naming and cleanup.
- **Problem:** A crash followed by an open-only session leaves a full project
  copy beside the project until the next save.
- **Impact:** Local disk use and a project-data artifact in a shared folder. The
  project file itself stays readable and the cleanup is conservative.
- **Resolution:** The cleanup moved to `temp_cleanup.rs`, which owns the naming
  patterns and one age/process guard for every entry point. Opening a project now
  runs the new `clean_project_temporaries` command after a successful load: it
  removes flushed save siblings next to the project and stale
  `.<name>.extract-<pid>-<stamp>` staging folders in the same folder. Extraction
  also cleans the destination folder before it creates a new staging folder. A
  `.<name>.previous-<pid>-<stamp>` folder is never removed because it holds the
  folder the user replaced.
- **Related:** F-041, `docs/limitations.md`, `src-tauri/src/temp_cleanup.rs`.

### F-047 — The browser fallback guard is textual only

- **Date:** 2026-11-11
- **Phase:** 0.24.0 phase 3 — path and package hardening
- **Severity:** P3
- **Area:** write guard
- **Status:** accepted
- **Evidence:** `src/io/writeGuard.ts` compares normalised path text. The browser
  fallback has no file-system API to canonicalize a symlink or compare file
  identities, so only the Rust guard resolves real paths.
- **Problem:** In the browser fallback a case variant or an unresolved symlink
  cannot be proven different from a source path; the textual comparison is the
  conservative choice but is not a filesystem identity check.
- **Impact:** The browser fallback writes by download and cannot overwrite an
  existing file in place. The desktop app, where a save can replace a file, uses
  the full Rust guard.
- **Next step:** Keep the textual guard and the documented desktop-only
  guarantee. Revisit only if the browser fallback gains a real save target.
- **Related:** `docs/limitations.md`, `src-tauri/src/path_guard.rs`.

### F-048 — The minimatch override is outside the declared ESLint range

- **Date:** 2026-11-11
- **Phase:** 0.24.0 phase 4 — dependency and advisory gate
- **Severity:** P3
- **Area:** dependency tooling
- **Status:** accepted
- **Evidence:** `package.json` has `overrides: { "minimatch": "^11.0.1" }`.
  `eslint 10.14.0` and `@typescript-eslint/typescript-estree 8.72.1` declare
  `minimatch ^10.2.x`, which is inside the advisory range. No released
  ESLint/typescript-eslint version declares minimatch 11 yet.
- **Problem:** The override forces a major version the parent tools do not
  declare. A future ESLint or typescript-eslint change that relies on a
  minimatch 10 behaviour could break linting.
- **Impact:** `npm run lint`, the full test suite, the build and the UI suites
  pass with 11.0.7. The alternative is an accepted moderate advisory in
  development tooling, which the gate would have to carry indefinitely.
- **Next step:** Remove the override as soon as both tools declare minimatch 11
  and `npm audit` stays clean without it. Re-run lint and the dependency gate
  when removing it.
- **Related:** F-039, `package.json`.

### F-049 — The dependency gate depends on live advisory databases

- **Date:** 2026-11-11
- **Phase:** 0.24.0 phase 4 — dependency and advisory gate
- **Severity:** P3
- **Area:** dependency tooling
- **Status:** accepted
- **Evidence:** `npm audit` queries the npm registry and `cargo audit` fetches
  the RustSec advisory database. `scripts/check-dependencies.mjs` retries three
  times and then fails closed with an explicit message.
- **Problem:** A network outage or a registry problem blocks the gate and
  therefore a pull request or release build, even when the tree is unchanged.
  The result is only as current as the advisory source it can read.
- **Impact:** The gate never reports an unverified tree as clean. A cached
  report can reproduce a run with `--npm-report` / `--cargo-report`, but the
  real gate intentionally checks the current database.
- **Next step:** Keep the fail-closed behaviour. Revisit a pinned advisory
  snapshot only if the live source becomes unreliable, and document that choice
  before changing it.
- **Related:** `docs/security-policy.md`, `.github/workflows/ci.yml`.

### F-050 — The managed-copy command was refused once a project held a managed copy

- **Date:** 2026-11-11
- **Phase:** 0.24.0 phase 5 — path, archive and project fuzzing
- **Severity:** P2
- **Area:** source storage / write guard
- **Status:** fixed
- **Evidence:** The adversarial corpus asked whether the app's own copy
  destination stays writable. `copyDocumentIntoProject()` and
  `consolidateDrawings()` pass `sourceDocumentPaths(project, projectPath)` as the
  protected list. `sourceDocumentPaths()` adds `<project>.drawings` for every
  managed document, and both guards treat a protected folder as a root:
  `path_guard::ensure_writable` and `source_copy::ensure_destination_free` refuse
  any destination inside it. The second copy in a project therefore failed with
  `sourceOverwrite`, and so did a later **Copy drawing into project** after an
  earlier **Consolidate drawings…**.
- **Problem:** The folder that exists to receive a managed copy was also listed
  as a folder that must never be written. The first copy worked because the
  project had no managed document yet; every copy after it did not.
- **Impact:** A normal, explicit source-storage workflow was broken after one
  successful copy. Nothing was written and no source was harmed, so the failure
  was visible and safe, but the feature stopped working.
- **Resolution:** `managedCopyProtectedPaths()` in `src/io/projectFile/paths.ts`
  removes only the project's own `<stem>.drawings` folder from the list handed to
  the copy command. Every document path, every managed copy and every
  `originalPath` stays protected, and the Rust guard still refuses a destination
  that resolves outside the folder, so the copy cannot escape it. Both copy call
  sites use the new helper; exports, saves, backups and packages still protect
  the folder through `sourceDocumentPaths()`.
- **Related:** F-031, `src/features/sourceStorage/copyActions.ts`,
  `tests/robustness/adversarialInputs.test.ts`.

### F-051 — Generated archive names kept DEL and C1 control characters

- **Date:** 2026-11-11
- **Phase:** 0.24.0 phase 5 — path, archive and project fuzzing
- **Severity:** P3
- **Area:** project package
- **Status:** fixed
- **Evidence:** `safeArchiveBase()` replaced only characters below `0x20`. The
  Rust entry guard rejects every `char::is_control()`, which also covers DEL
  (`0x7f`) and the C1 range (`0x80`–`0x9f`). A drawing whose name contains one of
  those characters produced an archive name that the package's own validator
  refused, so creating the package failed with an unhelpful "unsafe file name"
  error. `validatePackagedProjectJson()` had the same gap for a `documents/`
  link.
- **Problem:** Two name normalisers in the same feature disagreed about what a
  control character is.
- **Impact:** Package creation failed for an unusual file name. No escape and no
  data loss; the failure happened before anything was written.
- **Resolution:** One `isControlCode()` covering C0, DEL and C1 is used by
  `safeArchiveBase()` and `hasControlCharacter()`, and
  `validatePackagedProjectJson()` now rejects a control character in a relative
  link, matching Rust `validate_archive_name`. The corpus asserts that every
  accepted entry is a single safe leaf.
- **Related:** `src/features/projectPackage/model.ts`,
  `src-tauri/src/package.rs`.

### F-052 — An empty failure value produced an empty package error message

- **Date:** 2026-11-11
- **Phase:** 0.24.0 phase 5 — path, archive and project fuzzing
- **Severity:** P3
- **Area:** project package / errors
- **Status:** fixed
- **Evidence:** `normalizePackageFailure()` falls back to `describeError()` for an
  unrecognised value, and `describeError("")` returns an empty string. The
  package dialog would then render an empty message instead of a failure.
- **Problem:** The structured-error contract says every rejected operation
  describes itself; the fallback could describe nothing.
- **Impact:** A blank error dialog for an implausible thrown value. No security
  or data effect.
- **Resolution:** The fallback uses `package.errorOperationFailed` when
  `describeError()` yields nothing. The corpus asserts that every normalised
  failure has a kind and a non-empty description.
- **Related:** `src/features/projectPackage/model.ts`,
  `src/io/platformError.ts`.

### F-053 — The session pause is process memory, so a renderer reload resumes autosave

- **Date:** 2026-11-11
- **Phase:** 0.24.0 phase 6 — autosave preference
- **Severity:** P3
- **Area:** session recovery / preferences
- **Status:** accepted
- **Evidence:** `pausedForSession` is module state in
  `src/features/sessionRecovery/autosavePreference.ts` and is deliberately not
  written to localStorage. A full renderer reload recreates the module, so the
  pause clears even though the operating-system process did not restart.
- **Problem:** “Pause for this session” has no durable marker that distinguishes
  a reload from a real new app start. The preference is defined to reset on a new
  start, and a reload behaves the same way.
- **Impact:** A reload silently resumes periodic snapshots. Nothing is lost and
  no file is written unexpectedly; the user simply has to pause again.
- **Next step:** If pause must survive a reload within one process, add a
  sessionStorage marker plus a process-start identifier. Do not persist it in
  `AppPreferences`.
- **Related:** `docs/user-guide.md` autosave section, #172.

### F-054 — The autosave status chip is informational only

- **Date:** 2026-11-11
- **Phase:** 0.24.0 phase 6 — autosave preference
- **Severity:** P3
- **Area:** status bar / preferences
- **Status:** deferred — 0.28/backlog
- **Evidence:** The new status chip shows on/off/paused but has no menu. Every
  change goes through **Preferences → Data**.
- **Problem:** A user who notices that autosave is off cannot pause or change it
  from the status area, which is where the state is most visible.
- **Impact:** One extra dialog step; the state is always visible and the setting
  is discoverable from the guide.
- **Next step:** Give the chip a popover with pause/resume, interval and a link
  to Preferences as part of the save/backup/autosave status popover in
  [#178](https://github.com/MajorJohnDoe/gridscalr/issues/178).
- **Related:** #178, #172.

### F-055 — The recovery center re-encodes every snapshot to show its size

- **Date:** 2026-11-11
- **Phase:** 0.24.0 phase 7 — recovery center
- **Severity:** P3
- **Area:** session recovery / performance
- **Status:** fixed — 0.24.0 phase 8 ([#174](https://github.com/MajorJohnDoe/gridscalr/issues/174))
- **Evidence:** `serializedBytes()` in
  `src/features/sessionRecovery/centerModel.ts` ran
  `new TextEncoder().encode(record.serialized)` for every record each time the
  center opened.
- **Problem:** The store did not persist the serialized byte size, so the
  dialog allocated a second copy of every snapshot string to measure it.
- **Fix:** `RecoveryRecord.serializedBytes` is written with every new record
  (including the legacy migration), and `serializedBytes()` in `budget.ts` reads
  it. Only records written before the change are encoded once, when they are
  listed or pruned.
- **Related:** #173, #174, F-008.

### F-057 — The recovery byte budget does not consult the browser quota estimate

- **Date:** 2026-11-11
- **Phase:** 0.24.0 phase 8 — recovery byte budget
- **Severity:** P3
- **Area:** recovery storage
- **Status:** deferred — 0.28/backlog
- **Evidence:** `RECOVERY_BUDGET` in `src/features/sessionRecovery/budget.ts` is a
  fixed 64 MiB per project and 256 MiB total. Nothing calls
  `navigator.storage.estimate()`.
- **Problem:** An origin with a small quota, or one that already stores a large
  amount of other site data, can hit the browser limit below 256 MiB.
- **Impact:** Pruning still runs, the newest autosave and newest checkpoint are
  kept, and the quota path reports the actionable message. A user cannot tell
  from the center how much of the *browser* quota remains, only how much of the
  GridScalr budget is used.
- **Next step:** Read `navigator.storage.estimate()` when the store opens, cache
  it, and lower the effective total budget to a fraction of the reported quota.
  Show the effective figure in the recovery center instead of the fixed value.
  Keep the fixed budget when the estimate is unavailable.
- **Related:** #174, F-008.

### F-058 — Pruning counts serialized snapshot bytes only

- **Date:** 2026-11-11
- **Phase:** 0.24.0 phase 8 — recovery byte budget
- **Severity:** P3
- **Area:** recovery storage
- **Status:** accepted
- **Evidence:** `serializedBytes()` measures `record.serialized`, not the record
  object with its id, project name, path, label and instance ID.
- **Problem:** The reported total is slightly below the bytes IndexedDB actually
  stores.
- **Impact:** The metadata is a few hundred bytes per record and bounded by the
  twelve-record count limit, so it cannot meaningfully change the budget
  behaviour. Reporting the snapshot size keeps one number for the center, the
  budget and diagnostics.
- **Next step:** If a future store adds long metadata such as a host label or
  note, include the JSON envelope overhead in the measurement.
- **Related:** #174, F-055.

### F-059 — The localStorage fallback cannot hold a large project

- **Date:** 2026-11-11
- **Phase:** 0.24.0 phase 8 — recovery byte budget
- **Severity:** P3
- **Area:** recovery storage
- **Status:** accepted
- **Evidence:** `writeFallback()` in `recoveryStore.ts` serializes every record
  into one `localStorage` key, and the browser quota for that storage is about
  5 MB.
- **Problem:** When IndexedDB is unavailable, a large project cannot be stored at
  any reasonable budget.
- **Impact:** The write fails with the quota message naming **File → Save** and
  the recovery center, and the project stays open. Recovery is unavailable in
  that environment rather than silently truncated.
- **Next step:** None planned. IndexedDB is the supported store; the fallback is
  a small-store convenience.
- **Related:** #174, F-008.

### F-060 — The localStorage fallback is budgeted separately from IndexedDB

- **Date:** 2026-11-11
- **Phase:** 0.24.0 phase 8 — recovery byte budget
- **Severity:** P3
- **Area:** recovery storage
- **Status:** accepted
- **Evidence:** `writeRecord()` prunes the records it reads from IndexedDB and
  `writeFallback()` prunes the records in the localStorage key. A successful
  IndexedDB write does not re-import fallback records, so both stores can hold
  records at the same time.
- **Problem:** The reported total comes from the merged read, but each store is
  pruned against its own contents. The merged footprint can therefore exceed the
  total budget by the fallback's small contents.
- **Impact:** The fallback only appears when IndexedDB is unavailable and is
  capped at roughly 5 MB by the browser. The newest autosave and checkpoint are
  still protected and the quota path stays actionable.
- **Next step:** On the first successful IndexedDB write, merge fallback records
  into IndexedDB, prune the merged set, and clear the fallback key.
- **Related:** #174, F-009, F-059.

### F-056 — Recovery instances have no human-readable label

- **Date:** 2026-11-11
- **Phase:** 0.24.0 phase 7 — recovery center
- **Severity:** P3
- **Area:** session recovery / usability
- **Status:** deferred — 0.28/backlog
- **Evidence:** `RecoveryRecord` stores `instanceId` and `appVersion`, but no
  host label or session start time. The center shows the first eight characters
  of the instance ID.
- **Problem:** A record written by an earlier app session is identified by a
  random ID that means nothing to the user, so two machines or two windows are
  hard to tell apart after a restart.
- **Impact:** The user can still see the project, save time, label and base
  version, but the instance grouping is less useful than the lease's
  `Desktop · Windows` label.
- **Next step:** Add an optional, non-personal host label to the recovery record
  in a future store migration. Do not block phase 7 on it.
- **Related:** #173, `src/features/sessionRecovery/instance.ts`.

### F-061 — Backup origin path lives in an optional manifest

- **Date:** 2026-11-11
- **Phase:** 0.24.0 phase 9 — backup manager
- **Severity:** P3
- **Area:** backup
- **Status:** accepted
- **Evidence:** `save_project_backup` writes `manifest.json` beside the rolling
  files to record the project path each backup came from. The manifest is read
  best-effort; a missing or corrupt file is treated as empty.
- **Problem:** The list still shows every backup file from the folder, but a
  file whose manifest entry is missing shows no origin path.
- **Impact:** Time, size, restore and delete remain correct. Only the origin
  path and the manager's moved-folder warning are unavailable until the next
  save writes a fresh manifest.
- **Next step:** None planned. Keeping the manifest as enrichment means a
  corrupt metadata file can never hide or block a backup.
- **Related:** #175, F-005, F-006.

### F-062 — Delete-all can leave an unreferenced trash folder

- **Date:** 2026-11-11
- **Phase:** 0.24.0 phase 9 — backup manager
- **Severity:** P3
- **Area:** backup
- **Status:** accepted
- **Evidence:** `delete_all_in()` renames the project folder to a unique
  `.deleted` sibling before removing it. Renaming is the all-or-nothing step;
  `remove_dir_all()` is then best effort.
- **Problem:** If removal fails after the rename, the hidden trash folder stays
  in the app-data `backups/` root. It is no longer listed for the project.
- **Impact:** No backup is half-listed and no project data is affected. The
  leftover folder only consumes disk space until it is removed manually.
- **Next step:** If this is seen in practice, add a startup sweep for old
  `.deleted` siblings, bounded like the existing stale-temporary cleanup.
- **Related:** #175, F-041.

### F-063 — Restore-as-copy still resolves relative links from the recorded path

- **Date:** 2026-11-11
- **Phase:** 0.24.0 phase 9 — backup manager
- **Severity:** P2
- **Area:** backup / document loading
- **Status:** fixed
- **Evidence:** `restoreBackup()` passed `null` as the project path for
  restore-as-copy, so `loadProjectData()` resolved relative drawing links only
  from each document's stored absolute path. The manager warned when the
  selected backup came from another path.
- **Problem:** This was the user-visible half of F-005. The warning made the
  limitation explicit but did not resolve the link.
- **Resolution:** 0.24.0 phase 10 resolves the restored project before it is
  loaded: the recorded origin first, the open project's folder second, and an
  explicit locate step for anything left. Restore-as-copy still keeps the
  project unsaved and writes neither a drawing nor a project file.
- **Related:** #175, [#176](https://github.com/MajorJohnDoe/gridscalr/issues/176), F-005.

### F-064 — A drawing located during restore is stored as an absolute reference

- **Date:** 2026-11-11
- **Phase:** 0.24.0 phase 10 — backup restore links
- **Severity:** P3
- **Area:** backup / document loading
- **Status:** accepted
- **Evidence:** `applyRestoreRelink()` sets the picked path, clears
  `relativePath` and stores the document as `reference`.
- **Problem:** The new location's relative link is unknown while the restored
  project is unsaved, so the relinked drawing cannot be made portable within
  this restore. The same backup restored again needs the same drawing located
  again.
- **Impact:** The restored project works and can be saved; **Save as…** / **Save
  a copy…** then recompute relative links from the chosen folder.
- **Next step:** None planned. A folder-level picker would make a better
  relative link available; see F-065.
- **Related:** #176, F-005.

### F-065 — Restore locates unresolved drawings one file at a time

- **Date:** 2026-11-11
- **Phase:** 0.24.0 phase 10 — backup restore links
- **Severity:** P3
- **Area:** backup / document loading
- **Status:** deferred — 0.28/backlog
- **Evidence:** `showRestoreLinkReport()` lists every unresolved drawing, and
  the confirm loop then calls `locateDrawing()` once per document.
- **Problem:** When a whole drawings folder moved to a known new location, the
  user picks each drawing separately. There is no single "the drawings folder is
  here now" action.
- **Impact:** Correct but repetitive for a project with many drawings. Nothing
  is guessed or scanned automatically.
- **Next step:** Consider a folder picker that resolves the remaining relative
  links against one chosen folder, with the same checksum verification.
- **Related:** #176, F-064.

### F-066 — A project still cannot open with a missing source drawing

- **Date:** 2026-11-11
- **Phase:** 0.24.0 phase 10 — backup restore links
- **Severity:** P3
- **Area:** project loading / renderer
- **Status:** accepted
- **Evidence:** `loadProjectData()` requires a `PDFDocumentProxy` for every
  external document and aborts when the picker is cancelled. The restore flow
  therefore cancels the whole restore instead of opening a partial project.
- **Problem:** Opening a project with a known-missing drawing would need a
  placeholder document and a page-rendering path for it. That is a larger
  renderer change than a restore fix.
- **Impact:** Cancelling **Locate drawings…** leaves the open project unchanged,
  which is safe but means no partial restore. The source-changed banner already
  reports a missing source after a normal open.
- **Next step:** None planned for 0.24.0. Revisit with the source-replacement
  and placeholder work if partial opening is requested.
- **Related:** #176, F-005.

### F-067 — View-only cannot change the active layer

- **Date:** 2026-11-11
- **Phase:** 0.24.0 phase 11 — view-only mode
- **Severity:** P3
- **Area:** view-only / layers
- **Status:** deferred — 0.28/backlog
- **Evidence:** `project.activeLayerId` is serialized project data, so the
  view-only store guard blocks `setActiveLayer()`. The context-bar layer picker
  is hidden in view-only and layer rows only expand.
- **Problem:** A user who wants to browse a different layer's items cannot make
  that layer active. Items remain reachable from the Layers list and Markups
  table, which navigate and select without changing the project.
- **Impact:** Inspection still works through existing lists. Only the
  "which layer receives next item" concept is unavailable, and there is no next
  item in view-only.
- **Next step:** If an inspection-only layer focus is wanted, keep it in UI
  state rather than in `Project.activeLayerId`.
- **Related:** #177.

### F-068 — View-only screenshots are deferred

- **Date:** 2026-11-11
- **Phase:** 0.24.0 phase 11 — view-only mode
- **Severity:** P3
- **Area:** documentation / screenshots
- **Status:** accepted
- **Evidence:** The banner and status chip change the visible shell, but the
  capture manifest does not currently include a view-only session.
- **Problem:** The user guide describes the banner without a matching committed
  screenshot.
- **Impact:** No functional gap. The strict screenshot check runs in the 0.24.0
  documentation pass, which can add the capture then.
- **Next step:** Add a view-only banner capture to `docs/screenshots/manifest.json`
  during phase 14.
- **Related:** #177, #180.

### F-069 — A failed backup-list read looks like no backup

- **Date:** 2026-11-11
- **Phase:** 0.24.0 phase 12 — status popover
- **Severity:** P3
- **Area:** save integrity / status overview
- **Status:** accepted
- **Evidence:** `collectStatusOverview()` catches a `listProjectBackups()`
  rejection and passes `lastBackupAt: null`, which the popover renders as
  **No automatic backup yet**.
- **Problem:** A transient app-data read failure is indistinguishable from a
  project that has never been backed up.
- **Impact:** No data loss and the popover still opens. The user may believe a
  backup does not exist while it does; the backup manager and **Backup now**
  remain available and would show the real list.
- **Next step:** If this proves confusing, carry a `backupReadFailed` flag
  through the model and show a distinct unavailable message. It needs no new
  storage or API.
- **Related:** #178, #175.

### F-070 — Last save time is the file modification time

- **Date:** 2026-11-11
- **Phase:** 0.24.0 phase 12 — status popover
- **Severity:** P3
- **Area:** status overview
- **Status:** accepted
- **Evidence:** The popover uses `store.fileStamp.modifiedAt` as the last save
  time. The browser fallback has no stamp and therefore shows **Not available**.
- **Problem:** For a project opened from disk the time is the previous save,
  possibly written by another application or computer. The browser download is
  a save the popover cannot date.
- **Impact:** The value is honest about the file, not about this session. It
  needs no extra runtime state and cannot drift from the file on disk.
- **Next step:** If a session-relative save time is wanted, record a runtime
  `lastSavedAt` on `Store.markSaved()` rather than persisting it in the project.
- **Related:** #178.

### F-071 — Conflicted-copy discovery is limited to the current folder and name

- **Date:** 2026-11-11
- **Phase:** 0.24.0 phase 13 — conflicted-copy manager
- **Severity:** P3
- **Area:** save integrity / conflicted copies
- **Status:** accepted
- **Evidence:** `list_conflicted_copies` scans the parent folder of the open
  project and matches only the documented name for its current stem.
- **Problem:** A project renamed or moved after a conflict leaves its copies
  under the old name in the old folder, where the manager no longer sees them.
- **Impact:** No data loss and no silent deletion. The copies remain ordinary
  files that can be opened from **File → Open project…**.
- **Next step:** If users ask for it, add an explicit **Choose folder…** scan
  that lists matches for a picked stem. It must keep the strict name, no-symlink
  and single-file-delete rules.
- **Related:** #179, #169.

### F-072 — Conflicted copies are not part of the recovery center

- **Date:** 2026-11-11
- **Phase:** 0.24.0 phase 13 — conflicted-copy manager
- **Severity:** P3
- **Area:** recovery / conflicted copies
- **Status:** accepted
- **Evidence:** The recovery center lists IndexedDB autosaves and checkpoints
  only. Conflicted copies are opened from **File** and the status popover.
- **Problem:** There are two places to look for unsaved or conflicting work,
  each with a different origin and lifetime.
- **Impact:** The popover names the copy count and links to the manager, so a
  user who starts at recovery still finds the path. No storage is duplicated.
- **Next step:** Merge the two lists only if the recovery center becomes a
  general "my project's versions" surface; that needs a product decision.
- **Related:** #179, #173.

### F-073 — A listed copy is identified by name, not by content

- **Date:** 2026-11-11
- **Phase:** 0.24.0 phase 13 — conflicted-copy manager
- **Severity:** P3
- **Area:** save integrity / conflicted copies
- **Status:** accepted
- **Evidence:** The list shows file name, time and size. The copy is parsed only
  when it is opened or compared.
- **Problem:** A file renamed to exactly the conflicted-copy pattern but with
  unrelated content is listed. Deleting it is still explicit and single-file.
- **Impact:** A misleading row at most; opening it reports a parse failure, and
  comparing reports the unreadable-copy state instead of a diff.
- **Next step:** Reuse `buildConflictComparison` to show the project name in the
  row if list-time parsing proves cheap enough for large projects.
- **Related:** #179.

### F-088 — Replacing a managed-copy source leaves the old copy and original provenance

- **Date:** 2026-11-12
- **Phase:** 11 — TIF replacement and raw-byte provenance
- **Severity:** P3
- **Area:** source replacement / source storage
- **Status:** fixed by 0.27.0 phase 3 (#236)
- **Evidence:** `applySourceReplacement()` merged the picked `DocumentRef` over
  the old document. A picked file is always built as `storage: "reference"`, so a
  managed document lost its managed mode, while `originalPath` and
  `originalSha256` from the previous copy could remain. The old file in
  `<project>.drawings/` was never removed.
- **Problem:** A replacement of a managed-copy PDF or TIF could leave a stale
  original-path provenance value and an unreferenced managed file.
- **Decision:** Replacement preserves managed storage. A managed PDF's new pick
  is copied into `<project>.drawings/` and checksum-verified before any project
  field changes (`prepareReplacementDocument`), and a failed copy aborts the
  replacement instead of degrading the document. `applySourceReplacement()` now
  derives `storage` and the provenance fields explicitly, so a reference result
  clears the previous managed provenance instead of inheriting it. The old
  managed file is never deleted; it becomes an unreferenced copy for the doctor.
  A TIF replacement stays a reference (see F-108).
- **Verification:** `tests/pageReplacement.test.ts` (reference→managed,
  managed→reference, managed→managed and a split-document case),
  `tests/robustness/sourceStorage.test.ts` (copy, reference pass-through, failed
  copy, checksum mismatch) and `tests/projectDoctorSources.test.ts` (old copy
  listed as unused, new copy protected).
- **Related:** ADR [0012](../../adr/0012-source-storage-modes.md), F-017, F-108,
  #189.

### F-102 — A background source check waits for the focused field to lose focus

- **Date:** 2026-11-13
- **Phase:** 0.27.0 phase 8 — edit-safe shell rendering
- **Severity:** P3
- **Area:** shell / source status
- **Status:** fixed by #243
- **Evidence:** `requestShellRender()` defers a `"save"` render while an editable
  field inside the shell has focus and repaints on the field's `blur`. The
  source chips and page badges read the source summary during that render.
- **Problem:** A source that turns missing or changed during a check is not shown
  in the chips and badges until the user leaves the field they are typing in.
- **Impact:** The warning was delayed, never lost, and the panel the user was
  editing stayed intact. The project-dirty state and the save path were
  unaffected.
- **Next step:** Done in phase 9. The monitor no longer emits a store event; one
  subscription refreshes only the status chips and the mounted Pages badges, so
  the warning appears immediately and no whole-shell render is requested.
- **Related:** #243, `src/source/sourceStatus.ts`, `src/ui/sidebar.ts`.

### F-103 — Focus restore depends on the rebuilt field keeping a stable key

- **Date:** 2026-11-13
- **Phase:** 0.27.0 phase 8 — edit-safe shell rendering
- **Severity:** P3
- **Area:** shell / focus handling
- **Status:** deferred
- **Evidence:** `restoreField()` matches the rebuilt field by `id`, then
  `data-role`, then by its structural path and tag/type. Only an id or role match
  also restores the typed value and caret; a structural match restores focus
  alone.
- **Problem:** A Properties-style field without an id, a `data-role` or a name is
  rebuilt in the same place but its caret and any uncommitted text are not
  written back. Today only `#selection-label-input` (id plus `data-role`) and the
  symbol tag field are covered by a stable key.
- **Impact:** Focus survives every immediate render, but a field without a stable
  key can lose the caret. No user data is lost because the value is committed by
  the same `change` that requested the render.
- **Next step:** Add a `data-role` to the remaining shell inputs the next time the
  Properties content is touched, or generalise the match to the field's label
  text. Do not restore a value on a structural match alone.
- **Related:** F-102, `src/ui/editFieldSnapshot.ts`.

### F-104 — Component CSS still carries palette literals that only `chrome.css` masks

- **Date:** 2026-11-13
- **Phase:** 0.27.0 phase 10 — themed Layers surfaces
- **Severity:** P3
- **Area:** styles / theme contract
- **Status:** deferred
- **Evidence:** After the Layers section moved to `--surface-inset`, a scan of
  `src/styles/*.css` for hard-coded colours still finds jade-palette values such
  as `#1a2024`, `#14191c` and `rgba(24, 30, 34, 0.97)` in `markups.css`, and
  `#1b2125` in `shell.css`. Each one is currently overridden by a later
  `src/styles/themes/chrome.css` rule that reads a token.
- **Problem:** The local declaration is dead style that still looks
  authoritative. Deleting or reordering a chrome override silently pins the jade
  palette into the surface again, which is the same class of bug #245 fixed for
  the Layers sections.
- **Impact:** None visible today: `chrome.css` loads last and every checked
  selector resolves through a token in all five palettes. The risk is a future
  regression that review cannot see, because the literal looks intentional.
- **Next step:** When `chrome.css` is next touched, delete the overridden local
  backgrounds or replace them with the same token, then add a CSS scan that fails
  on a palette literal in component styles. That scan needs an agreed allowlist
  for decorative colours (canvas, status dots, brand marks) first, so it is a
  separate tooling issue rather than part of a styling fix.
- **Related:** #245, `src/styles/markups.css`, `src/styles/shell.css`,
  `src/styles/themes/chrome.css`.

## Triaged or deferred

### Phase 7 triage

Triaged at the final foundation phase exit (2026-11-10). `fixed` means the
Phase 7 change closed it; `deferred` means it is recorded but not scheduled for
the 1.0 quality gate; `accepted` means it is a documented design trade-off or
known limitation. No deferred entry silently disappears, and none needs a new
issue while the foundation epic [#59](https://github.com/MajorJohnDoe/gridscalr/issues/59)
remains the scheduling home.

A later phase can change a decision, so the per-entry **Status** above is
authoritative. F-001, F-017, F-021 and F-023 were resolved or reclassified after
this table was written and are corrected here.

| Finding | Decision | Rationale |
| --- | --- | --- |
| F-001 | fixed | 0.25.0 phase 15 (#195) moved the shared defaults into `src/model/countTypes.ts` and `src/model/symbols/`; this row was stale. |
| F-002 | fixed | 0.25.0 phase 14 (#194) extends `check:file-budgets` to `src-tauri/src` with a 400-line default, reviewed Rust exceptions and a refusal to record a new oversized file. |
| F-003 | fixed | The unused `remapPageItems()` helper was removed in Phase 7; no production or test caller existed. |
| F-005 | fixed | 0.24.0 phase 10 resolves a restored backup's relative drawing links from the recorded origin and then from the open project's folder, reports what cannot be resolved, and requires an explicit relink instead of a stale absolute path. |
| F-006 | accepted | Backups are a local convenience keyed by project ID, not a portable archive; that is documented in `docs/limitations.md`. |
| F-007 | fixed | 0.24.0 phase 11 makes read-only a true **View-only** mode: no mutation path can change the project, and **Take over to edit** re-checks the lease. |
| F-008 | fixed | 0.24.0 phase 8 added a 64 MiB per-project and 256 MiB total byte budget with size-aware pruning, kept the newest autosave and checkpoint, and reports recovery storage size in the center and diagnostics. |
| F-009 | accepted | The lease is advisory by decision; the conditional write is the actual protection. |
| F-010 | accepted | The metadata watcher is a banner optimisation; the conditional save still detects the hash change at write time. |
| F-011 | deferred | Template fields remain document-owned by the Phase 3 decision; moving them into page state is a later schema change. |
| F-012 | fixed | 0.25.0 phase 16 derives the renderer page order from the store listener, with a registration deferral for new documents and a development invariant. |
| F-013 | fixed | 0.25.0 phase 11 extends **Replace source…** to TIF through the derived PDF and raw scan checksum, with the same mapping, superseded pages and warnings. |
| F-014 | accepted | The fixed sibling `<project>.drawings/` folder is a documented storage choice and keeps packages simple. |
| F-015 | accepted | Cloud/network detection only recommends a managed copy; it never blocks or rewrites a reference. |
| F-016 | accepted | Same-size source polling is a documented trade-off; open and explicit reload still hash the file. |
| F-017 | fixed | 0.27.0 phase 2 (#241) added the project doctor's explicit **Remove unused drawings…**; automatic deletion stays forbidden. |
| F-018 | accepted | A failed consolidation leaves only unreferenced copies; the project and every original remain valid and a retry reuses the content hash. |
| F-019 | accepted | The validator proves internal references; external source truth stays with the source-status checks and user review. |
| F-020 | accepted | Duplicate-ID repair cannot attribute ambiguous references; keeping the first occurrence is the documented safe choice. |
| F-021 | fixed | 0.25.0 phase 7 (#188) shows provenance in Properties and as a conditional Markups column. |
| F-022 | fixed | 0.25.0 phase 11 adds a raw-byte SHA-256 to the project picker and records it in provenance; older values stay as historical data. |
| F-023 | accepted | ADR 0016 keeps one group per layer; the document-wide toggle is the documented trade-off. |
| F-024 | accepted | Review annotations are deliberately approximate and reader-dependent; they are not project data. |
| F-025 | accepted | Conflict comparison is read-only and heuristic; a merge would need a common base and semantic IDs. |
| F-026 | accepted | The share flow writes a local package through the save dialog; no OS share sheet or network dependency is planned. |
| F-027 | fixed | Source replacement now clears undo/redo at the structural boundary so an older snapshot cannot restore a superseded source reference. |
| F-067 | deferred | View-only blocks the context-bar layer picker because the active layer is persisted project data; an inspection-only layer focus would need session state. |
| F-068 | accepted | The view-only banner is a visible shell change; screenshot recapture is deferred to the 0.24.0 documentation pass. |
| F-074 | fixed | The release workflow no longer launches a release binary with the debug-only smoke flag; it verifies the staged artifacts and checksums instead. |
| F-102 | fixed #243 | A background source check no longer renders the shell; only the status chips and page badges refresh, and only when the status set changed. |
| F-103 | deferred | A rebuilt field without an id or `data-role` keeps focus but not the caret; add stable keys when Properties is next touched. |
| F-104 | deferred | Component CSS still carries jade-palette literals that only a later `chrome.css` override masks; clean them up with a CSS scan when that file is next touched. |
| F-117 | accepted | The macOS release artifact is proven structurally, not launched: the debug-only smoke harness (F-037) cannot run a release binary (F-074), so a bounded release-safe launch flag is the only way to add one, and the physical install stays unverified.


### F-011 — Template sheet fields still belong to a document, not a page

- **Date:** 2026-11-10
- **Phase:** 3 — page list and document model
- **Severity:** P2
- **Area:** template sheets / page identity
- **Status:** deferred — schema 27 candidate, not planned for 0.27.0
- **Evidence:** `DocumentRef.template.fields` stores title-block values. Page
  duplication and insertion clone the template document in
  `features/pageModel/pageList.ts` so the copies do not share field objects.
- **Problem:** A template sheet is one document containing one page. Stable page
  IDs remove the need for that coupling for PDF pages, but sheet fields remain
  document-owned. A future page-owned sheet state would simplify duplication and
  remove one document per sheet.
- **Impact:** Duplicate/insert works correctly, but the project grows one
  `DocumentRef` per duplicated template sheet.
- **Next step:** Decide whether sheet fields should move into `PageRecord.state`
  in a later schema, with a migration from template documents.
- **Related:** schema 23 template sheets, ADR
  [0011](../../adr/0011-page-list-and-source-replacement.md).

### F-099 — Document registration is still ordered after the store emit

- **Date:** 2026-11-12
- **Phase:** 0.25.0 phase 16 — renderer page order
- **Severity:** P3
- **Area:** canvas / renderer
- **Status:** deferred — model decision, not scheduled
- **Evidence:** `store.addDocument()` and the import and duplicate flows emit
  `"project"` before the new PDF proxies are registered with the renderer.
  `RendererDocumentRegistry.syncPageOrder()` therefore defers an order whose
  document indices are not yet available and applies it from `addImported()`
  after registration.
- **Problem:** A future flow that adds a project document without calling the
  registration helper leaves the renderer on the previous order. The deferral
  keeps that mistake from throwing, so it is silent until the next structural
  change.
- **Impact:** No data loss; a stale visible page until the next structural
  change. The regression suite covers the flows that exist today.
- **Next step:** Decide whether document registration belongs in the store (one
  call that adds the record and supplies the proxy) so the ordering constraint
  disappears. Do not add a per-frame production comparison.
- **Related:** F-012, ADR [0011](../../adr/0011-page-list-and-source-replacement.md).

## Fixed

### F-012 — Renderer page order is synchronized manually

- **Date:** 2026-11-10
- **Phase:** 3 — page list and document model
- **Severity:** P2
- **Area:** canvas / renderer
- **Status:** fixed
- **Evidence:** `PdfRenderer.setPageOrder()` had to be called after insert,
  reorder, delete, import and source replacement. `App.afterStructuralPageChange`
  centralized most paths; `pageFlows` and import flows called it separately.
- **Problem:** A future structural operation that forgot to resync the renderer
  would render the previous page order while the project data was correct.
- **Impact:** No data loss; the visible page could be stale until the next
  reload.
- **Resolution:** 0.25.0 phase 16 moves the derivation into one store listener
  (`RendererStoreSync.handle`). `RendererDocumentRegistry.syncPageOrder()` applies
  the order only when its signature changes and never before every referenced
  document is registered; document registration derives the order itself. Every
  scattered `setPageOrder()` call is gone except the initial constructor
  argument. A development-only invariant reports a mismatch after each handled
  change, and `tests/rendererPageOrder.test.ts` drives insert, reorder with
  undo/redo, delete and source replacement through the real store.
- **Related:** ADR [0011](../../adr/0011-page-list-and-source-replacement.md),
  §7.4.

### F-004 — Conflict comparison is metadata-only

- **Date:** 2026-11-10
- **Phase:** 1 — safe save
- **Severity:** P2
- **Area:** save integrity / compare
- **Status:** fixed
- **Evidence:** The Phase 1 dialog showed only the local and disk page and item
  counts, size, time and hash. It did not open the revision comparison engine.
- **Problem:** **Compare with disk version** answers “which file is newer and
  how large is it”, not “which markups differ”. The visual comparison from a
  conflict dialog is listed in robustness §7.8 and belongs to Phase 6.
- **Impact:** The safe default still preserves both versions, but the user must
  save the conflicted copy and open a revision comparison to see item changes.
- **Resolution:** Phase 6 reads the disk project through the save-integrity
  port and runs `compareRevisions()` on the local and disk projects. The
  conflict dialog shows a read-only summary. The metadata fallback remains for
  an unreadable disk file.
- **Related:** robustness §7.8, Phase 6 interoperability.

### F-013 — Replace source supports PDF documents only

- **Date:** 2026-11-10
- **Phase:** 3 — page list and document model
- **Severity:** P3
- **Area:** source replacement
- **Status:** fixed — 0.25.0 phase 11 ([#191](https://github.com/MajorJohnDoe/gridscalr/issues/191))
- **Evidence:** `app/replacementFlows.ts` returned the localized **PDF only**
  warning for TIF and template documents.
- **Problem:** A reissued scan could not be mapped in place. The user had to add
  the new TIF as a document and delete the old pages explicitly.
- **Impact:** No data loss; the workflow was manual for scans.
- **Resolution:** **Replace source…** accepts a TIF as well as a PDF. The picked
  scan is converted through the existing derived-PDF path, the document keeps the
  raw TIF checksum, and the same page-identity mapping, superseded pages and
  size/scale warnings apply. The page menu offers the action for a TIF source
  while the PDF-only reload, relink and managed-copy actions stay hidden.
- **Related:** ADR [0011](../../adr/0011-page-list-and-source-replacement.md),
  schema 26 source storage.

### F-022 — Import revision hash is computed from decoded text

- **Date:** 2026-11-10
- **Phase:** 5 — integrity and project doctor
- **Severity:** P3
- **Area:** import provenance
- **Status:** fixed — 0.25.0 phase 11 ([#191](https://github.com/MajorJohnDoe/gridscalr/issues/191))
- **Evidence:** `sourceProvenance()` in `src/app/projectImportFlows.ts` hashed the
  UTF-8 encoding of the text returned by `pickProject()`.
- **Problem:** A BOM, newline normalization or a different read path could make
  the provenance hash differ from a raw file hash computed elsewhere.
- **Impact:** Provenance was a useful revision identity inside GridScalr, but not
  a byte-for-byte file hash for external verification.
- **Resolution:** `projectFileIdentity()` reads the project bytes once, decodes
  the text and hashes the raw bytes; `PickedProject` carries that SHA-256 and the
  byte size, and provenance records them. Packages, backups and provenance now
  agree. Existing stored values are left untouched and documented as historical.
- **Related:** F-021, robustness §7.7, `src/io/platform.ts`.

### F-027 — Source replacement did not clear undo history

- **Date:** 2026-11-10
- **Phase:** 7 — robustness gates
- **Severity:** P2
- **Area:** page model / source replacement
- **Status:** fixed
- **Evidence:** `src/app/replacementFlows.ts` recorded a structural checkpoint
  and applied `applySourceReplacement()` but left the existing undo and redo
  stacks in `state/store.ts`.
- **Problem:** A snapshot taken before the replacement could still be undone
  after the document reference changed. The renderer was resynchronised, but an
  older snapshot could restore a superseded source path that the new structure
  no longer described.
- **Resolution:** Phase 7 adds `Store.clearHistory()` and calls it immediately
  after a successful source replacement. The structural checkpoint remains in
  the recovery store; only the in-memory undo/redo history is discarded.
- **Related:** ADR [0011](../../adr/0011-page-list-and-source-replacement.md),
  robustness §6 I7 and §7.4.

### F-074 — The release workflow ran the debug-only smoke harness

- **Date:** 2026-11-11
- **Phase:** 14 — 0.24.0 release preparation
- **Severity:** P1
- **Area:** release workflow / desktop shell
- **Status:** fixed — 0.24.0 release preparation
- **Evidence:** `.github/workflows/release.yml` ran
  `gridscalr --smoke-test <dir>` against the **release** binaries on all three
  platforms. `src-tauri/src/lib.rs` declares `mod smoke` behind
  `#[cfg(debug_assertions)]`, and `App.bindSmokeTest()` returns early unless
  `__TAURI_DEBUG__` is set, so the release binary ignores the flag. It opens a
  window and waits for a close that never comes.
- **Problem:** The `v0.24.0` tag build hung in "Smoke test the packaged app" on
  Linux, macOS and Windows for about two hours before the run was cancelled.
  Phase 2 introduced this when it gated the smoke commands to debug builds
  (F-037) without revisiting the release workflow, so no ordinary CI run could
  see it: `ci.yml` builds `--debug` for its smoke test.
- **Fix:** The release workflow no longer launches the application. It verifies
  that the staging step produced the expected artifacts and a checksum file per
  platform. The smoke harness stays in `ci.yml`, where the debug build supports
  it, and the release notes list the artifacts rather than a GUI run.
- **Related:** F-037, phase 2, `docs/releasing.md`.

### F-075 — The Pages panel stops rendering at 400 cards

- **Date:** 2026-11-11
- **Phase:** 0.25.0 phase 1 — page drag-and-drop
- **Severity:** P3
- **Area:** pages panel
- **Status:** fixed — #234
- **Resolution (2026-11-27, #234):** `src/features/pageWindow/` mounts a window
  of at most 120 cards around the current page, with **Previous**, **Next** and
  a jump field. Every page stays reachable without a second page-list widget,
  the window follows the current page whenever it falls outside the slice, and
  a keyboard move or drop reveals the moved block. Internal drops translate the
  rendered position back through the window offset; external drops use the
  mounted page numbers. Either way a drop at a window edge lands next to the
  mounted card instead of at the project end.
  A `Shift` range is clamped to the mounted window. The fixed 400-card cap and
  its note are gone; the window rule is `tests/pageWindow.test.ts`,
  `tests/pageList.test.ts` and `tests/pageReorder.test.ts`.
- **Evidence:** `renderPages()` in `src/ui/pageList.ts` computes
  `const max = Math.min(total, 400)` and renders a note "Showing the first
  {shown} of {total} pages" past that limit. Every page card, and therefore every
  drag, keyboard reorder and multi-page selection, only exists for the rendered
  pages.
- **Problem:** A project with more than 400 pages can select, drag and keyboard
  reorder only the first 400. Pages past the cap keep their IDs and data but are
  unreachable from the panel, and a selection cannot span the cap.
- **Impact:** No data loss: the model already handles arbitrary page counts and
  reorder is pure array ordering by `PageId`. The gap is discoverability and
  reach for unusually large projects, and it is unchanged by the 0.25.0 reorder
  polish because the cap predates it.
- **Next step:** Virtualise the page list, or add a jump-to-page control that
  extends the rendered window around the target. Triage with the page status and
  filter work in #185 and the context-menu work in #186 rather than raising the
  fixed cap.
- **Phase 4 note:** status filters now narrow the list before the cap, so a page
  past position 400 becomes reachable when it matches the active filter. The cap
  itself is unchanged and the panel still says when it is showing the first cards
  of a longer list.
- **Related:** robustness §7.4, ADR 0011, #185, #186.

### F-076 — A managed copy after a Pages-panel drop is a second history boundary

- **Date:** 2026-11-11
- **Phase:** 0.25.0 phase 2 — Pages-panel file drop
- **Severity:** P2
- **Area:** pages panel / source storage
- **Status:** fixed — #234
- **Resolution (2026-11-27, #234):** the drop flow verifies the managed copy
  before the import mutation and applies it inside the same `store.mutate`
  (`src/features/sourceStorage/importCopy.ts`). One Undo removes the imported
  pages and the managed document reference; the copied file stays on disk for
  the project doctor's unused-copy cleanup. `tests/droppedDrawingImport.test.ts`
  proves the real `importDroppedDrawing()` path, not a hand-wrapped mutate.
- **Evidence:** `importDroppedDrawing()` commits the pages with one
  `store.mutate`. If the user accepts the managed-copy recommendation for a
  cloud or network drawing, `SourceStorageController.applyImportChoice()` runs
  afterwards and `applySourceStorageChange()` calls `store.clearHistory()`.
- **Problem:** A drawing imported from OneDrive, a UNC path or another
  recommended location cannot be removed with one Undo after the managed copy is
  accepted. The import and the copy are two structural operations, and the copy
  deliberately clears history so an older snapshot cannot restore the previous
  source path.
- **Impact:** No data loss, and the source file is still never modified. The
  acceptance rule holds for ordinary reference imports; the exception is the
  opt-in copy mode, which is already documented as a separate source change.
- **Next step:** Fold the managed-copy choice into the import transaction, or
  provide an explicit “Remove imported pages and copy” action, when source
  storage and history are revisited in phase 11 (#191).
- **Related:** ADR 0012, phase 2 #183, phase 11 #191, `docs/limitations.md`.

### F-077 — An aliased re-export can resolve to the wrong function under Vitest

- **Date:** 2026-11-12
- **Phase:** 0.25.0 phase 3 — undoable page reorder and insert
- **Severity:** P3
- **Area:** feature module surface / test tooling
- **Status:** accepted — the phase 3 collision is removed, the general rule is not enforced yet
- **Evidence:** `src/features/pageModel/index.ts` exported `insertPage` from
  `./pageList` and `insertPage as insertProjectPage` from `./appActions`. In a
  Vitest test, a named import of `insertPage as insertProjectPage` from
  `../src/features/pageModel` resolved to the **pageList** function (arity 2),
  while `import * as pageModel` exposed the correct `appActions` function
  (arity 3) and a direct import from `./appActions` was also correct. The esbuild
  transform of `index.ts` is correct (`insertPage2 as insertProjectPage`), so the
  production build is not implicated; the module runner is.
- **Problem:** A test that imports an aliased re-export whose original name is
  also exported from another module in the same index can silently exercise a
  different function with a compatible-looking signature. The first run of
  `tests/pageHistory.test.ts` called the model function with an app-action host
  and failed with a confusing `undefined` project.
- **Impact:** A false green or a misleading red is possible for any feature index
  that aliases a same-named export. No user-facing effect was found: the Pages
  context-menu insert action resolves correctly in the esbuild output.
- **Fix in scope:** `appActions.ts` now exports `insertProjectPage` and
  `reorderProjectPage` directly, so the index re-exports them without an alias.
  `tests/pageHistory.test.ts` calls the public name.
- **Next step:** audit the other `src/features/*/index.ts` alias re-exports
  (`reorderPages as reorderProjectPages`, `openRecoveryCenter as
  showRecoveryCenter`) and either rename the source functions or add a
  module-surface test that asserts each public alias is the expected function.
  Triage with the module-boundary gate work in #194/#195.
- **Related:** ADR 0013, `scripts/check-module-boundaries.mjs`, #184.

### F-078 — A scanned PDF page cannot be badged as missing OCR without reading it

- **Date:** 2026-11-12
- **Phase:** 0.25.0 phase 4 — page status badges and filters
- **Severity:** P3
- **Area:** pages panel / OCR
- **Status:** accepted — the badge is limited to states the project can prove
- **Evidence:** `pageStatusBadges()` in `src/features/pageStatus/model.ts` emits
  **OCR missing** only when the page's document is a TIF with no stored OCR.
  Whether a PDF page is a scan is only known after `PdfTextIndex.page()` extracts
  its text layer, which the search index does lazily and only for pages the user
  searches or OCR runs on.
- **Problem:** A scanned PDF page with no OCR yet shows no OCR badge. Detecting it
  at render time would mean extracting the text layer of every rendered card,
  which defeats the on-demand thumbnail and page-size design.
- **Impact:** No false positives: a badge is only shown when the state is provable.
  The gap is discoverability for scanned PDFs until Search has visited the page.
- **Next step:** If the search index already knows a page's extracted text is
  empty, persist that as a rebuildable per-page hint (in the same shape as the OCR
  index) and let the badge read it. Triage with the search and OCR work, not with
  the page list.
- **Related:** #185, `src/search/ocr.ts`, `src/search/textIndex.ts`,
  `docs/limitations.md`.

### F-079 — Page keyboard commands cannot target the Pages-panel multi-selection

- **Date:** 2026-11-12
- **Phase:** 0.25.0 phase 5 — page context menu and keyboard operations
- **Severity:** P3
- **Area:** pages panel / keyboard
- **Status:** fixed — #234
- **Resolution (2026-11-27, #234):** `pageEditTargets()` reads the Pages-panel
  selection through `pageReorder.selectionIds()`, filters it to live pages and
  falls back to the current page. `Alt+Shift+M`, `Alt+Shift+D` and
  `Alt+Shift+Delete` therefore act on the same block the pointer moves, and
  Insert uses the first selected page for "before" and the last for "after".
  `tests/pageMenu.test.ts` covers the selection cases.
- **Evidence:** `PageMenuController.handleKey()` resolves the command target with
  `currentPageId(project, store.ui.page)`. The Pages-panel multi-selection lives
  in `PageReorderController.selection` and is deliberately session-only UI state;
  the store keeps the page order and the visible page, not the selected cards.
- **Problem:** `Alt+Shift+M`, `Alt+Shift+D` and `Alt+Shift+Delete` act on the page
  on screen. A user who selected five cards with `Ctrl`-click and presses a page
  shortcut edits only the current page. Dragging the same selection moves all
  five, so mouse and keyboard differ for the multi-selection case.
- **Impact:** No wrong page is edited: the command names and targets the current
  page, and the page menu is per card. The gap is only that a multi-selection has
  no keyboard equivalent for duplicate or delete, which neither action supported
  before this phase.
- **Next step:** Move the page selection into shared page-list state and let the
  page menu and shortcuts read it. Phase 6 (#187) unifies the Page, Layer and
  Markups list interactions and is the natural place for that decision.
- **Related:** #186, #187, ADR 0011, `src/features/pageReorder/controller.ts`.

### F-080 — Bulk duplicate and delete still act on one page

- **Date:** 2026-11-12
- **Phase:** 0.25.0 phase 6 — unify Page, Layer and Markups list interactions
- **Severity:** P3
- **Area:** pages panel / structural edits
- **Status:** fixed — #234
- **Resolution (2026-11-27, #234):** `duplicatePagesFlow()` duplicates the
  selection in project order as one undo step; every existing `PageId` and page
  state is preserved and each copy appends with a fresh ID.
  `deletePagesFlow()` asks one confirmation that names the count, writes one
  recovery checkpoint and clears history once, cascading items, layer page
  state, space links and schedule filters by `PageId`. Delete stays explicit and
  non-undoable. `tests/pageBulk.test.ts` and `tests/pageMenu.test.ts` cover the
  ID, history and confirmation rules.
- **Evidence:** `PageMenuController.handleKey()` now moves the whole Pages-panel
  selection through `moveTargets()`, but `Alt+Shift+D` and `Alt+Shift+Delete`
  still pass the current `PageId` to `actions.duplicatePage` and
  `actions.deletePage`. Both flows own a confirmation and a recovery checkpoint
  and delete/duplicate are explicit, non-undoable structural boundaries
  (ADR 0011).
- **Problem:** A user who selected several cards can move them together with the
  keyboard but cannot duplicate or delete them together. Mouse and keyboard are
  aligned for reorder only.
- **Impact:** No data is lost or mis-targeted: duplicate and delete name and act
  on the current page. The gap is convenience, not correctness.
- **Next step:** Add an explicit bulk duplicate/delete operation with one
  confirmation, one checkpoint and per-page ID cascades, plus invariant tests for
  items, layer page state, layer membership and the visible page. Do not fold it
  into the existing single-page flows without those tests.
- **Related:** #187, F-079, ADR 0011, `src/app/pageFlows.ts`,
  `src/features/pageModel/pageList.ts`.

### F-081 — Markups view favourites are local to one machine

- **Date:** 2026-11-12
- **Phase:** 0.25.0 phase 6 — unify Page, Layer and Markups list interactions
- **Severity:** P4
- **Area:** Markups views / storage
- **Status:** accepted — schema 25 stays unchanged in this phase
- **Evidence:** `src/ui/markups/state.ts` stores pinned view IDs in
  `localStorage` under `gridscalr.ui.markups.pinned-views.v1.<projectId>`.
  `normalizePinnedViewIds()` drops IDs whose view no longer exists, and the
  project file is never written when a view is pinned.
- **Problem:** A favourite does not travel with a `.gridscalr` package or to
  another machine, unlike the saved view itself, which is project data.
- **Impact:** Pinning is a per-user convenience with no effect on the saved view,
  its filters or the table order. Two machines that pin the same views show the
  same list because the picker follows project order.
- **Next step:** If favourites should travel, add an optional `favourite` flag to
  `MarkupsView` in a schema-26 change with a deterministic migration and
  round-trip tests. Until then, keep the local store and document the difference.
- **Related:** #187, schema 25, `src/model/markups.ts`,
  `docs/project-file.md`.

### F-082 — Layer rows have no list or tree semantics

- **Date:** 2026-11-12
- **Phase:** 0.25.0 phase 6 — unify Page, Layer and Markups list interactions
- **Severity:** P3
- **Area:** layers panel / accessibility
- **Status:** fixed — #234
- **Resolution (2026-11-27, #234):** each Layers section is an ARIA tree. A
  `.layer-node` wrapper is the `treeitem` and owns both the visual row and the
  expanded `role="group"`, so the group is a child of its treeitem rather than a
  sibling. Rows carry `aria-level`, `aria-expanded`, `aria-posinset`,
  `aria-setsize` and `aria-selected`; a roving tabindex keeps one item per tree
  in the tab order, while the row controls stay reachable with `Tab`. The
  `focusin` target is recorded so a re-render restores the focused layer or item
  row. `tests/layerTreeA11y.test.ts` asserts the ownership and the single tab
  stop.
- **Evidence:** `src/ui/layerList.ts` renders `.layer-group` containers with
  visible kind headings, `.layer-row` elements with `tabIndex = 0` and an item
  list below each expanded layer. No `role="tree"`, `role="treeitem"`,
  `aria-level` or `aria-setsize` is set, so assistive technology hears a sequence
  of buttons and inputs rather than a hierarchy.
- **Problem:** The keyboard and focus model now matches the other lists, but the
  layer/item hierarchy is not announced as a hierarchy. The later layer-folder
  work (#193) will deepen it.
- **Impact:** All controls remain reachable and labelled, and disclosure buttons
  expose `aria-expanded`. The gap is structural semantics, not operability.
- **10b update:** the panel now renders a real tree. Each row carries
  `data-layer-depth`, the visible indent, `aria-expanded` on a group and an
  accessible disclosure label that names the nested-layer and item counts; an
  inherited hidden or locked state is a visible text chip whose title names the
  ancestor, and the eye and lock buttons repeat that reason as their accessible
  name. `role="tree"` / `role="treeitem"`, `aria-level`, `aria-setsize` and a
  roving tabindex are still not set: every row keeps `tabIndex = 0` so `Tab`
  reaches each row, which is not the ARIA tree pattern. Adding the roles without
  the roving focus model would be a half-step, so it is deferred.
- **Next step:** Give the Layers panel the ARIA tree pattern in one change —
  `role="tree"`/`treeitem`, `aria-level`, `aria-setsize`/`aria-posinset` and a
  roving tabindex with `Home`/`End`/`ArrowLeft`/`ArrowRight` following the same
  rules as the existing row keys.
- **Related:** #187, #193, `src/ui/layerList.ts`, `src/ui/layers/layerRow.ts`,
  `src/ui/layers/rows.ts`.

### F-083 — Import provenance stores the source project ID, not its name

- **Date:** 2026-11-12
- **Phase:** 0.25.0 phase 7 — import provenance in Properties and Markups
- **Severity:** P3
- **Area:** import provenance
- **Status:** deferred — schema 25 stays unchanged in this phase
- **Evidence:** `PageProvenance.sourceProjectId` is written from `source.id` in
  `src/app/projectImportFlows.ts` (`project_<uuid>`). The source project's
  `Project.name` is shown in the import picker and preflight but is not stored
  with the page.
- **Problem:** Properties and Markups can show a shortened stable identifier but
  not the human-readable source project name that the phase issue asked for.
- **Impact:** The revision, source page and import time remain unambiguous, and
  the identifier is stable across renames. A user must compare the ID with the
  source file, not the name.
- **Next step:** Decide whether to add an optional `sourceProjectName` to
  `PageRecord.provenance` (an additive field with normalization and
  round-trip tests) or wait for the schema-26 phase ([#193](https://github.com/MajorJohnDoe/gridscalr/issues/193)).
  Do not infer a name from the document name: it is the drawing, not the project.
- **Related:** #188, `src/features/importProvenance/`, `docs/project-file.md`,
  `docs/limitations.md`.

### F-084 — Unused-copy cleanup only inventories the top level of the drawings folder

- **Date:** 2026-11-12
- **Phase:** 0.25.0 phase 8 — source availability and managed-copy cleanup
- **Severity:** P3
- **Area:** source storage / project doctor
- **Status:** closed by 0.27.0 phase 3 (#236) — no recursion by design
- **Evidence:** `src-tauri/src/source_cleanup.rs` reads `<project>.drawings/`
  non-recursively and lists only regular `.pdf` files directly inside it.
  `classifyManagedCopies()` in `src/features/projectIntegrity/sourceModel.ts`
  protects a nested relative path if one is handed to it, but the listing never
  produces one.
- **Problem:** If a later change organises managed copies into subfolders, or a
  user moves a copy into one, those files are invisible to the cleanup list and
  cannot be deleted from the doctor.
- **Decision:** Keep the non-recursive listing. The flat folder is the fixed
  contract (`drawings_folder()` in `source_copy.rs`, ADR 0012 rule 3); nothing in
  the app writes a subfolder, and a recursive walk could offer a file the user
  placed there for another purpose for removal. `list_managed_copies_in()` and
  its test `lists_only_regular_pdf_files_directly_in_the_drawings_folder` pin the
  behavior, and `docs/limitations.md` states the limit. A future nested layout
  must list only its own exact subfolders and keep canonical path protection;
  it must not replace this with a recursive walk.
- **Related:** #189, F-017, `docs/limitations.md`, `src-tauri/src/source_cleanup.rs`.

### F-085 — Repair availability comes from issue codes, not from a repair plan

- **Date:** 2026-11-12
- **Phase:** 0.25.0 phase 9 — repair preview and filters in the project doctor
- **Severity:** P3
- **Area:** project integrity / project doctor
- **Status:** fixed by 0.27.0 phase 3 (#236)
- **Evidence:** `availableRepairs()` in
  `src/features/projectIntegrity/repairPlan.ts` maps validator codes to a repair
  kind and does not see the project. A repairable code could therefore be offered
  while its repair plans zero changes, for example `missingActiveLayer` when the
  project has no layer that could become the fallback.
- **Problem:** The repair checkbox stayed selectable with a `0` count, and the
  issue remained after the copy was saved. The dialog disabled **Apply selected
  repairs** while the plan was empty, so nothing false was written, but the
  availability list itself was optimistic.
- **Decision:** Availability now reads the plan. `plannedRepairs()` builds the
  combined plan for the repairable kinds once and offers only kinds that
  contribute at least one change; the doctor loop uses that list for both the
  dialog and the applied subset. The repair section reads its per-kind counts
  from the same combined plan, so the previous per-kind `planRepair()` clones
  (one per offered kind) are gone. `availableRepairs()` remains the pure
  code-to-kind mapping and is used by the "repairable" issue filter, which
  describes the code and not the plan. Apply still refuses an empty plan.
- **Verification:** `tests/projectDoctorRepairPreview.test.ts` — a project with a
  `missingActiveLayer` issue and no layer to fall back to offers no repair;
  `tests/projectDoctor.test.ts` — the dialog is asked for its repairs and applies
  a subset.
- **Related:** #190, `src/features/projectIntegrity/repairPlan.ts`,
  `src/features/projectIntegrity/repairUi.ts`.

### F-086 — Duplicating a group does not copy its subtree

- **Date:** 2026-11-12
- **Phase:** 0.25.0 phase 10a — layer hierarchy model
- **Severity:** P3
- **Area:** layers / layer hierarchy
- **Status:** resolved in 10b — `duplicateLayerSubtree()` copies the subtree
- **Evidence:** `duplicateLayer()` in `src/model/layers.ts` copies one layer,
  its `pageState` and its items, keeps the source `parentId`, and inserts the
  copy directly after the source in `project.layers`. It never copies children.
- **Problem:** With a hierarchy, duplicating a group produces an empty duplicate
  sitting beside the original while the original keeps its children. In a tree
  panel that reads as a broken copy, and a later drag of the copy cannot recover
  the lost children.
- **Impact:** No data loss: the source subtree is untouched and every ID stays
  valid. The result is only surprising, and phase 10a has no UI that can create a
  group, so no user can reach it yet.
- **Resolution:** phase 10b adds `duplicateLayerSubtree()` in
  `src/features/layerTree/operations.ts`. A layer without children still uses
  `duplicateLayer()`; a group copies every descendant, mints one fresh layer ID
  per copied layer and one fresh item ID per copied item, remaps the parent links
  inside the copy so nothing points at the source, inserts the copies directly
  after the source subtree and makes the copied root the active layer. The menu
  names the nested count and `tests/layerTreeOperations.test.ts` covers the IDs,
  the links, the item copies and the source subtree.
- **Related:** #193, ADR [0014](../../adr/0014-layer-hierarchy.md),
  `src/model/layers.ts`, `src/features/layerTree/operations.ts`.

### F-087 — pdf.js reads named optional-content groups from the array form only

- **Date:** 2026-11-12
- **Phase:** 0.25.0 phase 10b — Layers panel tree and nested OCG export
- **Severity:** P3
- **Area:** PDF export / optional content
- **Status:** fixed by 0.28.0 phase 1
  ([#257](https://github.com/MajorJohnDoe/gridscalr/issues/257))
- **Evidence:** Nested groups are written as heading dictionaries with `/Name`
  and a nested `/Order` in `/OCProperties /D /Order`, per ADR 0014 and ISO
  32000. pdf.js `parseNestedOrder` in `pdf.worker.mjs` only accepts an array
  whose first element is the group name, so a dictionary heading is skipped and
  the groups it contains are shown flat. Acrobat and most desktop readers read
  the dictionary form; the array form is what ISO 32000-1 Table 101 defines.
- **Problem:** In Firefox's built-in viewer the groups are all present and
  toggleable, but they are not nested with their parent group's heading.
- **Impact:** No content, toggle or determinism difference; only the presentation
  of the layer list in pdf.js-based viewers.
- **Resolution (0.27.0 phase 7):** ADR
  [0016](../../adr/0016-optional-content-export-shape.md) decides the defect is
  ours and the ISO array form is the target. The change is deferred to
  [#257](https://github.com/MajorJohnDoe/gridscalr/issues/257) because the array
  form makes the heading non-selectable, so a group layer that also owns items
  needs a name rule for its own content, and because the form must be verified
  in Acrobat as well as Firefox before it is switched.
- **Resolution (0.28.0 phase 1):** `orderFor()` in `src/pdf/export/ocg.ts`
  writes the ISO 32000-1 Table 101 array form and ADR 0016 records the name
  rule: a group that owns items repeats its layer name on the selectable OCG
  inside the folder. The pdf.js worker parser now returns the nested order
  instead of a nameless fallback list; `tests/pdfExport.test.ts` asserts the
  serialized form and the parser output. Acrobat and PDF-XChange verification
  is pending maintainer review of the phase sample export.
- **Related:** #193, ADR [0014](../../adr/0014-layer-hierarchy.md),
  `src/pdf/export/ocg.ts`, `tests/pdfExport.test.ts`.

### F-089 — RGBA TIFF transparency is flattened over white

- **Date:** 2026-11-12
- **Phase:** 0.25.0 phase 12a — TIF decoding beyond CCITT G3/G4
- **Severity:** P3
- **Area:** TIF import / raster decoding
- **Status:** accepted — documented limitation
- **Evidence:** `compositeOverWhite()` in `src/io/tiff/decode.ts` composites the
  fourth sample onto white and emits `DeviceRGB`. A PDF image XObject has no
  alpha channel unless a separate `/SMask` is written.
- **Problem:** A greyscale or colour scan whose transparent areas are meant to
  show a page background is rendered on white instead. For drawing scans, which
  are opaque, the result is identical.
- **Impact:** No data loss for ordinary scans; a transparent overlay loses its
  alpha. The page never renders black, which was the AGENTS.md rule.
- **Next step:** If a real RGBA drawing appears, write an `/SMask` with the alpha
  sample and a `DeviceRGB` image, and test that the PDF viewer honours it.
  Prefer that over adding a new file format.
- **Resolution (0.27.0 phase 7):** accepted and stated in `docs/limitations.md`
  and the **TIF drawings** section of the user guide, together with the other
  decode limits. ADR [0015](../../adr/0015-colour-scan-storage.md) keeps the flat
  image shape, so the `/SMask` work stays deferred until a real file appears.

### F-090 — 16-bit TIFF samples are reduced to 8 bits

- **Date:** 2026-11-12
- **Phase:** 0.25.0 phase 12a — TIF decoding beyond CCITT G3/G4
- **Severity:** P3
- **Area:** TIF import / raster decoding
- **Status:** accepted — documented limitation
- **Evidence:** `decodeStrip()` in `src/io/tiff/decode.ts` keeps the high byte of
  every 16-bit sample so a page becomes an 8-bit PDF image.
- **Problem:** A 16-bit greyscale or colour scan is displayed and exported with
  8 bits per component. For line drawings and scanned plans this is visually
  identical, but it is not a lossless copy of the source depth.
- **Impact:** The source TIF is never modified and the raw checksum stays on the
  document reference, so the original can be reopened elsewhere.
- **Next step:** Only if a measured requirement appears, emit 16-bit PDF image
  samples (big-endian) and keep the predictor in 16-bit sample space. The
  current decoder already handles the predictor at that width.
- **Resolution (0.27.0 phase 7):** accepted and documented in
  `docs/limitations.md` and the **TIF drawings** section of the user guide. The
  source TIF keeps its full depth, so nothing is lost on disk.

### F-091 — A decoded colour TIFF is stored as an embedded PDF and grows the project

- **Date:** 2026-11-12
- **Phase:** 0.25.0 phase 12a — TIF decoding beyond CCITT G3/G4
- **Severity:** P2
- **Area:** TIF import / project file size
- **Status:** fixed — schema 27 marker in 0.28.0 phase 3, cache lifecycle in
  phase 4 of [#256](https://github.com/MajorJohnDoe/gridscalr/issues/256)
- **Evidence:** `createTiffDocumentRef()` base64-encodes the derived PDF into
  `DocumentRef.embeddedPdf`. CCITT scans stay near the source size, but a colour
  raster is Flate-compressed into one image per strip. A 25 megapixel RGB sheet
  at 300 DPI can still produce tens of megabytes of base64 in the project JSON.
- **Problem:** A project with several colour scans may approach the 256 MB
  project limit, and every save rewrites that base64. The 256 MB decoded-raster
  guard bounds memory during import, not the saved project size.
- **Impact:** No corruption: the write is validated and a project that is too
  large fails with the existing size message. The cost is disk size, save time
  and a lower practical page count for colour sets.
- **Resolution (0.27.0 phase 7):** ADR
  [0015](../../adr/0015-colour-scan-storage.md) keeps the embedded derived PDF and
  records a measured budget: a 25 MP line-art sheet stores 7.2 MiB of base64 and
  a full A1 at 300 DPI stores 20.1 MiB, so the accepted limit is 8 MiB per 25 MP
  colour page and 160 MiB per project (twenty 25 MP sheets or eight A1 sheets).
  The target design is a reference TIF plus a rebuildable derived-PDF cache,
  which needs schema 27 and is tracked as
  [#256](https://github.com/MajorJohnDoe/gridscalr/issues/256). A downsampled
  raster, a JPEG re-encode and a managed TIF copy were rejected with reasons.
- **Resolution (0.28.0 phase 4):** a saved colour project no longer carries the
  derived PDF in its JSON. The derived bytes are a rebuildable cache in
  `<project>.derived/`, keyed by the scan SHA-256, the converter version and the
  page count, and the project stores a `derivedPdf` marker. The measured
  reference project of six A2-class colour sheets went from 79.19 MiB of JSON to
  0.01 MiB, with 59.39 MiB held once on disk
  (`GRIDSCALR_DERIVED_BENCH=1 npx vitest run tests/derivedPdfBudget.test.ts`).
  The enforced budget is a warning at 160 MiB of derived cache per project; the
  only hard stop remains the 256 MB project limit. CCITT passthrough is
  unchanged and acquires no cache entry.
- **Related:** ADR [0015](../../adr/0015-colour-scan-storage.md), F-108,
  `docs/limitations.md`, `tests/tiffStoragePolicy.test.ts`,
  `tests/derivedPdfCache.test.ts`, `tests/derivedPdfBudget.test.ts`.

### F-092 — Horizontal differencing is refused below 8 bits

- **Date:** 2026-11-12
- **Phase:** 0.25.0 phase 12a — TIF decoding beyond CCITT G3/G4
- **Severity:** P3
- **Area:** TIF import / raster decoding
- **Status:** accepted — explicit rejection
- **Evidence:** `assertDecodablePage()` rejects predictor 2 with 1-, 2- or
  4-bit samples through `tiff.predictorBits`, and `undoHorizontalPredictor()`
  implements 8- and 16-bit rows only.
- **Problem:** libtiff can write horizontal differencing for packed 2- and
  4-bit greyscale, so such a file is refused even though its uncompressed or
  LZW counterpart would import.
- **Impact:** The scan fails with an actionable message instead of producing a
  wrong image. No partial or black page is written.
- **Next step:** Add packed-sample predictor decoding if a real file appears;
  unpack the row to samples, add the left neighbour modulo `2^bits`, repack.
  Keep the 8/16-bit fast paths.
- **Resolution (0.27.0 phase 7):** accepted and stated in `docs/limitations.md`
  and under **A TIF is rejected** in the user guide, so the refusal is no longer
  only implied by "with the horizontal predictor".

### F-093 — Tiled JPEG-in-TIFF needs a JPEG decoder

- **Date:** 2026-11-12
- **Phase:** 0.25.0 phase 12b — JPEG-in-TIFF and tiled layouts
- **Severity:** P3
- **Area:** TIF import / JPEG decoding
- **Status:** accepted — explicit rejection
- **Evidence:** `assertJpegPage()` in `src/io/tiff/jpeg.ts` rejects a tiled page
  through `tiff.tiledJpegUnsupported`, while the tiled raster path in
  `src/io/tiff/tiles.ts` composes uncompressed, PackBits, LZW and Deflate tiles.
- **Problem:** A tiled JPEG TIFF stores one JPEG per tile, so composing the page
  needs a JPEG decoder. Passthrough per tile is not correct: each tile is a
  separate MCU grid and the PDF image must cover the whole page or band.
- **Impact:** Tiled JPEG scans are refused with an actionable message instead
  of rendering a partial or colour-shifted page. Stripped JPEG-in-TIFF and
  tiled non-JPEG TIFF both import.
- **Next step:** Only if a real tiled JPEG scan appears, add a bounded baseline
  JPEG decoder, compose tiles into bands, and re-encode each band with a fixed
  quality. That is a new codec family and needs its own issue and fixtures.
- **Resolution (0.27.0 phase 7):** accepted and documented in
  `docs/limitations.md` and under **A TIF is rejected** in the user guide. A new
  codec family stays out of scope for 0.27.0.

### F-094 — Old-style JPEG is supported only through a complete interchange stream

- **Date:** 2026-11-12
- **Phase:** 0.25.0 phase 12b — JPEG-in-TIFF and tiled layouts
- **Severity:** P3
- **Area:** TIF import / JPEG decoding
- **Status:** accepted — explicit rejection
- **Evidence:** `pageRegions()` in `src/io/tiff/jpeg.ts` uses
  `JPEGInterchangeFormat` (tag 513) when it holds a complete stream, or full
  JPEG strips; otherwise it throws `tiff.jpegOldStyle`.
- **Problem:** The TIFF 6.0 old-style JPEG variant can also store abbreviated
  strips described by `JPEGQTables` (519), `JPEGDCTables` (520) and
  `JPEGACTables` (521). Those table references are not composed.
- **Impact:** A writer that emits only abbreviated old-style strips is refused
  with a message that asks for a new-style JPEG TIFF. The source file is never
  modified.
- **Next step:** If a real file appears, read the three table offsets, build the
  complete table set once, and join it to each strip like `JPEGTables`. Test it
  with a committed old-style fixture.
- **Resolution (0.27.0 phase 7):** accepted and documented in
  `docs/limitations.md` and under **A TIF is rejected** in the user guide; the
  requirement for a complete interchange stream is now named explicitly.

### F-095 — CMYK JPEG passthrough follows the stored sample convention

- **Date:** 2026-11-12
- **Phase:** 0.25.0 phase 12b — JPEG-in-TIFF and tiled layouts
- **Severity:** P3
- **Area:** TIF import / colour
- **Status:** accepted — documented decision
- **Evidence:** `colorSpaceFor()` in `src/io/tiff/jpeg.ts` emits
  `DeviceCMYK` with no decode array when the stream has no Adobe APP14 marker,
  and the inverted `[1 0 1 0 1 0 1 0]` decode array when a plain Adobe CMYK
  marker (transform 0) is present. YCCK (transform 1 or 2) is rejected.
- **Problem:** The inversion convention is carried by the Adobe marker, not by
  the TIFF photometric tag. A writer that stores inverted CMYK without an Adobe
  marker cannot be told apart from a writer that stores plain CMYK.
- **Impact:** The committed CMYK fixture (Pillow, no marker) renders with its
  stored samples. A marker-carrying Adobe stream is inverted once. No re-encode
  or colour conversion is attempted, so a wrong source convention stays a
  source problem rather than a decoder guess.
- **Next step:** If a user reports inverted CMYK output, capture that file and
  decide whether to trust the photometric tag, the marker, or both, with a new
  fixture. Do not add a heuristic without a sample.
- **Resolution (0.27.0 phase 7):** accepted as a documented decision in
  `docs/limitations.md` and the **TIF drawings** section of the user guide: a
  stream without a marker is not inverted, a marker-carrying stream is inverted
  once, and YCCK is refused. No heuristic was added.

### F-096 — The import picker hides missing-source pages before the preflight can offer a relink

- **Date:** 2026-11-12
- **Phase:** 0.25.0 phase 13 — Relink missing sources in import preflight
- **Severity:** P3
- **Area:** Project import / picker
- **Status:** fixed — 0.28.0 phase 2 ([#237](https://github.com/MajorJohnDoe/gridscalr/issues/237))
- **Evidence:** `projectImportDialog()` disabled a page checkbox when
  `available` is false, and `ProjectImportSource.checkAvailability()` marks a
  PDF unavailable when no candidate path exists. The preflight relink added in
  this phase therefore only appeared when a file becomes unreadable between the
  picker check and `ensure()`, or when every page is skipped by the loader.
- **Problem:** A source project whose PDF was moved could not put its pages into
  the selection at all, so the user never reached the preflight that offers
  **Relink…**. The picker's own **Locate…** button was the only path for that
  case.
- **Impact:** No data is lost and the existing picker locate still works. The
  preflight relink was a second safety net rather than the primary recovery
  path, which is narrower than the phase description suggests.
- **Decision (0.28.0 phase 2):** the picker allows the selection. A page whose
  referenced PDF is missing stays selectable and is marked **File missing** with
  no preview and no thumbnail request; the file is deferred to the preflight.
  The preflight now requires either **Relink…** or an explicit **Skip these
  pages** for that document before **Import pages** enables, so a missing page is
  never dropped silently. A TIF without its embedded PDF keeps the disabled
  state, because it has no relink path (see F-113).
- **Evidence of the fix:** `src/features/projectImport/ui.ts` keeps the tile
  selectable when `group.canLocate` is true and handles **Select all**,
  `preflightUi.ts` adds the per-document skip state, and `relink.ts`
  `summarizeImportPreflight()` blocks while a missing source is pending.
  `tests/projectImportUi.test.ts` covers the selection and the second selection
  rule, `tests/projectImportPreflightUi.test.ts` covers the relink-or-skip gate,
  and `scripts/project-import-ui.mjs` recovers a moved PDF end to end and proves
  Cancel and both project files stay untouched.
- **Next step:** none for this finding. F-113 tracks the TIF case.

### F-097 — The Rust budget gates file size, not module boundaries

- **Date:** 2026-11-12
- **Phase:** 0.25.0 phase 14 — Rust source budget
- **Severity:** P3
- **Area:** tooling / Rust
- **Status:** fixed — 0.27.0 phase 6 ([#239](https://github.com/MajorJohnDoe/gridscalr/issues/239))
- **Evidence:** `npm run check:file-budgets` scans `src-tauri/src` but compares
  line counts only, and `npm run check:modules` covered frontend features only.
- **Problem:** A 399-line Rust module could still mix unrelated commands, and
  nothing mechanically proved that a new Tauri command lived in its own module
  rather than in an existing one that happened to be under budget.
- **Decision (0.27.0 phase 6):** enforce a **command cap per module** instead of
  a full cohesion or clippy-restriction check. `rust-commands.json` allows two
  `#[tauri::command]` functions per module by default and records a reviewed
  `{ "max", "reason" }` count for the nine modules above it. `check:modules`
  also fails a `.rs` file that no other module declares. The cap is mechanical,
  needs no per-command inventory, and its maintenance cost is one config entry
  each time an existing module legitimately gains a command. It does not prove
  cohesion — that stays a review rule supported by `AGENTS.md` — but it stops
  the specific failure in the finding.
- **Why not a clippy restriction:** a lint would have to name modules and
  commands, and the shell's command surface is plain functions in Rust modules;
  the JSON cap says the same thing with a clearer failure message and no
  toolchain dependency.
- **Impact:** A new command needs its own module or a reviewed cap raise. The
  rules live in `scripts/rust-module-rules.mjs`, are covered by
  `tests/rustModuleRules.test.ts`, and are described in `AGENTS.md`.

### F-098 — The schematics feature is outside the foundation boundary check

- **Date:** 2026-11-12
- **Phase:** 0.25.0 phase 15 — model to feature boundary
- **Severity:** P3
- **Area:** architecture / tooling
- **Status:** fixed — 0.27.0 phase 6 ([#239](https://github.com/MajorJohnDoe/gridscalr/issues/239))
- **Evidence:** `scripts/check-module-boundaries.mjs` listed only the foundation
  feature directories. `src/features/schematics/` had no `index.ts`, and
  twenty-two modules (canvas, UI, PDF export, report, page status/menu and app
  flows) imported `features/schematics/symbols/registry`,
  `model/fitDrawing`, `model/sheetTemplate`, `render/*` or `ui/*Dialog` directly.
- **Problem:** The pure symbol catalogue already lived in `src/model`, so the
  reversed dependency was gone, but the feature had no single public surface. A
  later rename or split could break callers without `npm run check:modules`
  noticing.
- **Fix:** `src/features/schematics/index.ts` re-exports the sheet templates,
  sheet document helpers, sheet rendering, symbol registry and the four dialogs;
  every call site outside the feature now imports that surface, and the
  directory is in `FOUNDATION_FEATURES`. `tests/` and `dev/sheetLab.ts` keep
  their deep imports because they target the module under test, and the gate
  scans `src` only.
- **Impact:** A rename of a schematics internal now fails `check:modules` with
  the offending file and specifier unless the index is updated.
- **Related:** ADR [0013](../../adr/0013-module-first-foundation.md).

### F-100 — The docs gate checks tool shortcuts only, not the action or workspace key tables

- **Date:** 2026-11-12
- **Phase:** 0.25.0 phase 17 — documentation pass
- **Severity:** P3
- **Area:** tooling / documentation
- **Status:** fixed — 0.27.0 phase 6 ([#239](https://github.com/MajorJohnDoe/gridscalr/issues/239))
- **Evidence:** `scripts/check-docs.mjs` compared `shortcuts.tools` with
  `docs/shortcuts.md` only. The `actions` map, the page, layer and Markups key
  tables and the README shortcut tables were not compared with the data file.
- **Problem:** A renamed or removed action key left the documentation describing
  a shortcut that no longer exists, and `check:docs` still passed.
- **Fix:** `scripts/shortcut-catalogue.mjs` lists all 97 documented rows with the
  bindings they must quote, and `scripts/shortcut-docs.mjs` pins both directions:
  every `tools`/`actions` key must appear in a row, every row must be
  catalogued, and every code a cell quotes must be a current binding or a
  declared workspace-list code. `docs/shortcuts.md` and both README tables are
  covered, and the zoom row now quotes `Ctrl++` / `Ctrl+-` instead of the split
  modifier notation so its bindings are checkable.
- **Impact:** A renamed shortcut or a changed row now fails `check:docs` with
  the document, the row and the expected code. The tables are pinned rather than
  generated: generating them needs a stable grouping and a decision about the
  README copy, which is larger than the gate was worth.

### F-101 — The screenshot capture script is not exercised until a docs pass

- **Date:** 2026-11-12
- **Phase:** 0.25.0 phase 17 — documentation pass
- **Severity:** P3
- **Area:** tooling / documentation
- **Status:** fixed — 0.27.0 phase 6 ([#239](https://github.com/MajorJohnDoe/gridscalr/issues/239))
- **Evidence:** CI ran `npm run check:docs` but never `npm run docs:capture`. The
  0.25.0 layer tree changed the accessible names of the layer disclosure buttons
  to include "nested layers", so the capture script's
  `getByRole("button", { name: "Layers" })` locator became ambiguous and the
  capture failed until it was made exact.
- **Problem:** A UI change could break the screenshot capture weeks before the
  next documentation pass, and the failure was discovered only when someone
  needed the screenshots.
- **Fix:** the capture steps moved into `scripts/docs-capture-flow.mjs`, and
  `npm run test:docs-capture` runs them against a temporary output folder
  without writing `docs/screenshots/` or its manifest. A broken locator fails
  the run and names the step. `.github/workflows/docs-capture.yml` runs it
  weekly, on demand and on a pull request labelled `docs-capture`, so it is
  opt-in and never on every pull request.

### F-105 — Cleanup does not cover the lease and backup trash suffixes

- **Date:** 2026-11-13
- **Phase:** 0.27.0 phase 1 — write caps and temporary cleanup
- **Severity:** P3
- **Area:** atomic writes / temporary files
- **Status:** deferred
- **Evidence:** `temp_cleanup::FILE_TEMP_SUFFIXES` covers the `.tmp` and `.copy`
  siblings generated by `atomic_write`, `write_conditional_with`, package creation
  and `copy_to_project`. `project_lease` writes `.<name>.lock-tmp` and
  `project_backup` writes `.<name>.deleted` trash siblings through the same
  `unique_sibling` helper, and neither family is cleaned after a project load.
- **Problem:** A crash during a lease write or a backup delete can leave a small
  file behind that no cleanup pass removes. It is not project data and it is not
  in the project folder for the lease, so the impact is limited to a few bytes in
  the app-data folder.
- **Impact:** Disk use only, and only after a crash. A `.lock-tmp` cannot be
  mistaken for the lease because the reader only accepts the exact sidecar name.
- **Next step:** Add the two suffixes to `FILE_TEMP_SUFFIXES` once the app-data
  folder is cleaned from one place, or call `clean_stale_temporaries` from the
  lease and backup write paths. Either change needs the same age/process guard and
  a test per family.

### F-106 — A replaced extraction keeps its previous folder until the user removes it

- **Date:** 2026-11-13
- **Phase:** 0.27.0 phase 1 — write caps and temporary cleanup
- **Severity:** P3
- **Area:** project package / disk
- **Status:** accepted
- **Evidence:** `extract_package` renames an existing destination to
  `.<name>.previous-<pid>-<stamp>`, extracts into a staging folder and deletes the
  previous folder only when the staging rename succeeds. A crash between the two
  renames leaves a stale previous folder; the cleanup deliberately never removes
  it because it holds the folder the user replaced.
- **Problem:** Repeated crashes during a replace can accumulate full project
  copies next to a project, and nothing reports them.
- **Impact:** Disk use only. The folder is a normal extracted project and can be
  opened by hand; it is never mistaken for the live folder.
- **Next step:** Report such folders in the project doctor's source section
  inside a dedicated extraction-folder section. Phase 2 (#241) does not cover
  them: the unused-drawings action inventories only regular PDF files directly in
  `<project>.drawings/`. Do not delete them automatically.

### F-107 — A removal fallback folder is reported once and then forgotten

- **Date:** 2026-11-13
- **Phase:** 0.27.0 phase 2 — unused managed drawings
- **Severity:** P3
- **Area:** source storage / disk
- **Status:** accepted
- **Evidence:** `remove_managed_copies_with` moves a file into one
  `.<project>.<pid>.<stamp>.<counter>.removed` folder beside the project when the
  operating system trash is unavailable. The doctor reports that absolute path in
  the post-removal notice, but no listing or later view mentions the folder again.
- **Problem:** A user who dismisses the notice can forget the folder, so removed
  drawings stay on disk until the folder is found and deleted by hand.
- **Impact:** Disk use only. The files are intact and can be restored by moving
  them back; nothing references the folder, `clean_project_temporaries` ignores it
  and a package never includes it.
- **Next step:** List existing `.removed` folders in the doctor's source section
  with their size and an explicit delete action, or offer to purge a folder that
  is older than a stated age. Do not delete one automatically.

### F-108 — A TIF replacement does not keep managed storage

- **Date:** 2026-11-13
- **Phase:** 0.27.0 phase 3 — managed-copy replacement hygiene
- **Severity:** P3
- **Area:** source replacement / source storage
- **Status:** accepted
- **Evidence:** `preservesManagedStorage()` in
  `src/features/sourceStorage/replacementCopy.ts` is true only for a `pdf`
  document. A TIF document carries its derived PDF in `embeddedPdf`, its `path`
  is provenance for the original scan, and the managed-copy inventory, the
  consolidation candidates and the package source list all handle regular PDFs
  only.
- **Problem:** A TIF document with `storage: "managed"` — which the app cannot
  create today, because **Use managed copy** and **Consolidate drawings…** refuse
  a non-PDF — would fall back to a reference on replacement. Copying the `.tif`
  instead would put a file in `<project>.drawings/` that the cleanup list cannot
  see or remove.
- **Impact:** None for a project created by the app. A hand-edited or externally
  produced project with a managed TIF gets a corrected reference and a cleared
  `originalPath`, so no stale provenance remains.
- **Next step:** If managed TIF becomes a real mode, extend the inventory,
  packaging, consolidation and cap to the original scan first, then make
  `preservesManagedStorage()` kind-aware. Do not add a second managed folder.
- **Phase 4 note (2026-11-15):** schema 27 does not change this. The derived-PDF
  cache is an artifact beside the project, not a managed source; a TIF
  replacement still stores a reference and the cache is rebuilt from the new
  scan. Managed TIF remains unimplemented by decision.
- **Related:** ADR [0012](../../adr/0012-source-storage-modes.md), F-088, F-084,
  ADR [0015](../../adr/0015-colour-scan-storage.md).

### F-109 — A UNC spelling and a drive-rooted spelling share one comparison key

- **Date:** 2026-11-13
- **Phase:** 0.27.0 phase 4 — Windows Rust path tests
- **Severity:** P3
- **Area:** filesystem / write guard
- **Status:** accepted
- **Evidence:** `comparison_key()` replaces every backslash with `/` and
  collapses repeated slashes. A protected `\\server\share\Plan.pdf` and a
  Windows drive-rooted `\server\share\Plan.pdf` therefore both produce
  `/server/share/plan.pdf`, and the write guard treats them as one file. The
  Windows-only test `compares_unc_spellings_by_server_and_share` pins the key
  shape.
- **Problem:** Two distinct files can compare equal. The guard then asks for
  another destination name.
- **Impact:** A refusal only. The two spellings are treated as one protected
  source, so the safe direction is kept; a user who really wants to write to the
  drive-rooted path picks a different name or renames the source. No path is
  ever written by the collision.
- **Next step:** If a support report shows the refusal, give the UNC key a
  distinct prefix (for example `unc://`) instead of stripping the double slash.
  Do not change the key without the Windows matrix run, since every existing
  protected-path test depends on it.

### F-110 — A `..` spelling behind a symlinked root slipped past the write guard

- **Date:** 2026-11-13
- **Phase:** 0.27.0 phase 4 — Windows Rust path tests
- **Severity:** P2
- **Area:** filesystem / write guard
- **Status:** fixed
- **Evidence:** The macOS `desktop` entry ran the Rust suite for the first time
  and `path_guard::tests::rejects_a_traversal_spelling_of_a_protected_source`
  failed on `main`'s guard. `resolved_path()` canonicalized the full path, then
  walked the parents one component at a time; a path such as
  `<dir>/other/../drawings/Plan.pdf` cannot be opened as one path because
  `other` does not exist, and the walk stopped at the `..` component
  (`file_name()` is `None`), so the fallback returned a purely lexical path
  while the protected source was canonical. On Linux the temporary folder needs
  no symlink resolution, so both spellings accidentally matched.
- **Problem:** An alternate spelling of a protected source was not refused when
  the path prefix had to be resolved through a symlink (`/var` on macOS). The
  documented guarantee — "both sides are resolved to an absolute path, every
  existing prefix is canonicalized" — did not hold for that spelling.
- **Impact:** A write through a `..` spelling could have reached a source
  drawing. The usual save path comes from an operating-system dialog and is
  unaffected, so exposure was limited to a supplied path.
- **Resolution:** `resolved_path()` resolves `.` and `..` before the file system
  is asked and then canonicalizes the result, keeping the existing-prefix
  walk-up for a target that does not exist yet. The existing Unix hard-link and
  `same_file` identity checks are unchanged.
  `rejects_a_traversal_spelling_that_crosses_a_symbolic_link` builds a symlinked
  root and fails without the fix, so the case is now guarded on every Unix host.
- **Related:** F-036, `docs/testing.md`.

### F-111 — A private-action pin does not update itself, and one is three majors old

- **Date:** 2026-11-13
- **Phase:** 0.27.0 phase 5 — pinned actions
- **Severity:** P3
- **Area:** release supply chain
- **Status:** deferred
- **Evidence:** Pinning to a commit SHA fixed the tag-repointing risk (F-035), but
  nothing proposes a newer pin: the issue explicitly excludes Renovate and
  Dependabot, so a stale SHA stays until someone reads the workflow. The first
  audit already shows drift — `.github/workflows/release.yml` pins
  `actions/download-artifact@634f93cb…` (v5.0.0), whose `action.yml` runs
  `node20`, while the current release is v8.0.2 on `node24`. Every other pin is
  the newest patch of the major the workflow already used.
- **Problem:** A pinned action never receives a security fix by itself, and a
  major that runs a retired Node runtime starts warning and eventually fails the
  job. The missing version comment would have made this invisible; the pin check
  now requires one.
- **Impact:** No immediate failure. When GitHub retires `node20` for actions the
  checksums job fails at checkout, which is loud and blocks a release build
  rather than corrupting one.
- **Next step:** A separate issue should refresh `download-artifact` to the
  current major (check the v6/v7 breaking changes to artifact naming and
  `pattern`) and then decide between a scheduled version-review checklist item
  and a Dependabot `github-actions` rule. Do not add automation inside a pin-only
  phase.
- **Related:** F-035, `docs/releasing.md` (Pinned GitHub Actions).

### F-112 — The workspace list keys live in code, not in shortcuts.json

- **Date:** 2026-11-13
- **Phase:** 0.27.0 phase 6 — tooling gates
- **Severity:** P3
- **Area:** tooling / documentation
- **Status:** deferred
- **Evidence:** `src/ui/shortcuts.json` carries the `tools` and `actions` maps
  only. The Pages, Layers and Markups keys (`Shift+F10`, `Alt` + arrow keys,
  `Alt` + `Home`/`End`, `Alt` + `Left`/`Right`, `F2`, `Enter`/`Space`) are
  implemented in `src/features/listInteraction`, and `Ctrl+Y` is a second redo
  alias hard-coded in `src/app/App.ts`. The new shortcut gate (`check:docs`)
  therefore lists them as unbound codes and pins their **documented text**
  rather than the binding.
- **Problem:** Changing a list key in code does not fail the gate; only a change
  that also edits the document is caught. The unbound list is a manual
  allow-list, so a stale code can hide there.
- **Impact:** Low. The list keys change rarely, and the rows they appear in are
  still pinned: removing one, renaming it or quoting an unknown code fails.
- **Next step:** Move the list-interaction bindings (and the `Ctrl+Y` alias) into
  `src/ui/shortcuts.json` as a third map, render the list rows from it, and
  remove the entries from `UNBOUND_CODES`. That touches the controller and the
  help content, so it is its own tooling issue rather than part of #239.
- **Related:** F-100, `scripts/shortcut-catalogue.mjs`, `docs/testing.md`
  (Documentation gates).

### F-113 — A TIF without its embedded PDF has no import recovery path

- **Date:** 2026-11-15
- **Phase:** 0.28.0 phase 2 — import preflight relink (F-096)
- **Severity:** P3
- **Area:** Project import / TIF documents
- **Status:** fixed — decided and implemented in phase 4 of
  [#256](https://github.com/MajorJohnDoe/gridscalr/issues/256)
- **Evidence:** `ProjectImportSource.checkAvailability()` marks a TIF available
  only when `document.embeddedPdf` is present, `preflightUi.sourceRow()` offers
  **Relink…** only for `state.kind === "pdf"`, and `ProjectImportSource.locate()`
  returns false for every non-PDF kind. The picker therefore keeps a TIF without
  its embedded PDF disabled, because selecting it could only end in skipped
  pages with no recovery.
- **Problem:** The new picker rule in F-096 selects a missing page only when its
  document has a recovery path. A TIF whose derived PDF is absent has none, so
  the import path for such a project is "open the project and repair the
  document first". After schema 27, which makes `embeddedPdf` optional for a
  colour scan with a derived cache, a legitimately saved project can reach that
  state.
- **Impact:** Low today: only a hand-edited or truncated project loses a TIF's
  embedded PDF. Once phase 4 ships the derived-PDF cache, a missing scan plus a
  missing cache becomes a documentable, reachable state, and the import picker
  will still hide those pages.
- **Next step:** Phase 4 decides the picker and preflight behaviour for a TIF
  whose scan and cache are both missing, reusing this phase's explicit skip gate
  and adding a TIF relink (a `pickTif` counterpart of `pickPdf`) only if a
  replacement scan is a supported recovery. Do not widen the picker rule before
  that path exists.
- **Related:** F-096, `docs/plan/0.28.md` phases 3–4,
  `src/features/projectImport/ui.ts` (`canLocate`).
- **Phase 3 note (2026-11-15):** schema 27 defines the `derivedPdf` marker and
  validates it, but changes nothing in the picker or preflight: the import path
  still embeds the derived PDF, so no app-produced project reaches the state.
  The gap stays open until phase 4 ships the cache and decides the recovery.
- **Resolution (0.28.0 phase 4):** the state is now reachable and handled. A TIF
  page is available to the import picker when its derived PDF is embedded, its
  cache file exists beside the project, or its original scan is reachable so the
  cache can be rebuilt on demand (`ProjectImportSource.checkAvailability`,
  `loadDocument`). Opening the project rebuilds a missing cache silently. Only
  "no cache and no scan" stays unavailable in the picker, and that project also
  cannot open until the scan is located: the open path shows one dialog with
  **Locate the scan…**, validating the located TIF against the document's
  SHA-256. A TIF relink in the picker is therefore not needed: the picker only
  ever sees a project whose cache the open path has already resolved.

### F-115 — Save a copy does not carry the derived-PDF cache

- **Date:** 2026-11-15
- **Phase:** 0.28.0 phase 4 — derived-PDF cache lifecycle
- **Severity:** P3
- **Area:** project file / TIF documents
- **Status:** accepted — documented limitation
- **Evidence:** `serializeProjectCopy()` in `src/io/projectFile/paths.ts` rewrites
  each document's `relativePath` for the copy's folder but leaves
  `derivedPdf.relativePath` as it is. `saveProjectCopyOf()` in
  `src/app/projectSession.ts` writes the copy without materializing a cache for
  that folder. The regular save path does copy or rebuild the cache before it
  serializes.
- **Problem:** A colour scan's cache marker in a saved copy names the original
  project's `<project>.derived/` folder. Opening the copy elsewhere rebuilds from
  the scan when the scan is reachable and otherwise shows the locate dialog. The
  copy is never corrupt, but it is not self-contained without its scan.
- **Impact:** A copy made beside the original usually still resolves the old
  folder path only if the copy sits in the same folder under a different name —
  and then the cache folder name no longer matches the copy's stem, so the
  rebuild path runs. Page content is never lost: the original project and its
  cache are untouched.
- **Next step:** Have `serializeProjectCopy` take the cache decision the save
  path takes (copy the cache into the destination stem's folder, or rebuild from
  a reachable scan) once **Save a copy** and the doctor's repaired copy share an
  async pre-serialization hook. Do not make a copy depend on a source scan when a
  cache copy is cheap. **Share project package…** is the supported self-contained
  path until then.

### F-114 — A schema 27 cache marker is validated but not resolved until the cache lifecycle

- **Date:** 2026-11-15
- **Phase:** 0.28.0 phase 3 — schema 27 derived-PDF cache marker
- **Severity:** P3
- **Area:** Project file / TIF documents
- **Status:** fixed — the cache lifecycle in phase 4 of
  [#256](https://github.com/MajorJohnDoe/gridscalr/issues/256) resolves the marker
- **Evidence:** Schema 27 accepts a TIF document whose derived PDF is named by a
  `derivedPdf` marker instead of `embeddedPdf`, and `validateProject()` treats a
  current marker as a valid document. The rendering paths still read only
  `embeddedPdf` (`src/app/documentFlows.ts`, `src/compare/referenceSession.ts`,
  `src/source/sourceStatus.ts`, `src/features/saveIntegrity/restoreLinks.ts`),
  so a marker-only document renders no page content.
- **Problem:** The format can describe a document that the current renderer
  cannot draw. Nothing in phase 3 writes such a document — the import path still
  embeds the derived PDF and the schema 26 → 27 migration adds no marker — but a
  hand-edited project or a phase-4 save can reach the state.
- **Impact:** No project produced by 0.27.0 or by phase 3 loses content. The gap
  is a blank page with no message for a project an app version never wrote, and
  it is the exact failure mode phase 4 must replace with a rebuild or an
  actionable message.
- **Next step:** Phase 4 resolves the cache before a page renders, rebuilds when
  the key is stale and the TIF is reachable, and shows one localized message
  when neither the cache nor the scan is available. Do not ship a marker writer
  without that resolution path.
- **Resolution (0.28.0 phase 4):** `loadDerivedPdfBytes()` resolves every
  rendering path that reads a TIF document: the main loader, the reference pane
  and revision comparison, and the project import source. Order: embedded bytes,
  a current cache, a silent rebuild from the scan, then a cache whose converter
  version moved on with an unchanged source hash and page count. The main loader
  is the only path that can ask the user to locate a scan, and it does so once
  before anything renders, so no path draws a blank or black page.
- **Related:** [#256](https://github.com/MajorJohnDoe/gridscalr/issues/256),
  ADR [0015](../../adr/0015-colour-scan-storage.md), F-113, F-091,
  `tests/derivedPdfCache.test.ts`.

### F-116 — The Light Green palette fails text contrast on the shell chrome

- **Date:** 2026-11-15
- **Phase:** 0.28.0 phase 5 — accessibility and performance gates
- **Severity:** P2
- **Area:** Themes / accessibility
- **Status:** fixed — 0.28.0 phase 5 follow-up ([#267](https://github.com/MajorJohnDoe/gridscalr/issues/267))
- **Evidence:** Running the same axe check against
  `document.documentElement.dataset.theme = "light-green"` reports 21 serious
  `color-contrast` nodes on the shell. Examples: `.page-location` at 4.0–4.3:1
  (`#0a7f68` on the tinted card), `.field-label`, `.section-head h2`,
  `.status-label` and `.page-total` at 3.2–3.75:1 (`--muted-2` `#76859a` on
  white or `#e9eef4`), `.status-value` at 1.64:1 (`#4cc9f0` on `#e9eef4`), and
  several chips at 4.49:1 (`--muted` `#5a6a7c`). The Quantities dialog added 21
  more nodes (`--muted-2` `#76859a` on `#e2e8ef` at 3.04:1) and the Help dialog
  one (`code` at 4.0:1). Medium Gray, Dark Gray, Jade and Navy reported no
  violations.
- **Problem:** `check:themes` validated the documented token contract and its
  own contrast pairs, but not every component usage. `--muted-2`, `--jade`/
  `--jade-bright`, `--amber` and `--warning` were legible on the dark palettes
  and below 4.5:1 on the light palette, and the shell uses them for labels, meta
  rows, quantity rows and status chips. The `.status-value` node was a different
  cause: the status bar painted the active layer's drawing colour as text, which
  works on a dark bar and fails on the light one.
- **Impact:** The default Medium Gray palette passed the gate. A user on
  System-light or Light Green saw low-contrast metadata, quantity rows and
  status text. No data or interaction was lost, and the automated gate was not
  weakened to hide it: it ran the default palette and this finding recorded the
  gap.
- **Resolution (0.28.0 phase 5 follow-up):** the Light Green palette is darkened
  on the tokens that are read as text — `--muted` 4.49 → 5.53, `--muted-2` 3.04
  → 4.88, `--jade` → 5.16 on the panel, `--jade-bright` 4.00 → 5.30,
  `--amber` 3.87 → 5.14, `--warning` 4.50 → 5.06, `--cyan` → 5.14 — all measured
  on the darkest surface each token is drawn on. The status bar now shows the
  active layer colour as a ringed swatch with the layer name in `--text`
  (1.64 → 12.94:1). A new `--on-accent` token supplies the text on an
  accent-filled button, because darkening `--jade` made the old hard-coded
  `#071512` fall to 3.61:1; Light Green uses white there (5.16:1) and the four
  dark palettes keep their shipped near-black. `check:themes` now pins those
  text-on-surface pairs, so a token that drops below 4.5:1 fails there as well.
- **Gate:** `npm run test:a11y` analyses 5 palettes × 6 surfaces (30 checks) and
  reports zero serious/critical violations; a theme that stops running fails the
  matrix assertion. Medium Gray, Dark Gray, Jade and Navy are otherwise
  unchanged. The changed Light Green surfaces are listed in the phase handover
  for the documentation capture pass.
- **Related:** [#55](https://github.com/MajorJohnDoe/gridscalr/issues/55),
  [#267](https://github.com/MajorJohnDoe/gridscalr/issues/267),
  `docs/testing.md` (automated accessibility check),
  `src/styles/themes/light-green.css`, `scripts/accessibility-rules.mjs`,
  `scripts/theme-token-rules.mjs`, `tests/accessibilityGate.test.ts`,
  `tests/theme.test.ts`.

### F-117 — The macOS release artifact has no launch proof

- **Date:** 2026-11-15
- **Phase:** 0.28.0 phase 6 — automated macOS artifact verification
- **Severity:** P3
- **Area:** Release workflow / macOS artifact
- **Status:** accepted — documented limitation
- **Evidence:** `.github/workflows/release.yml` stages the DMG and `.app.zip`,
  mounts the image and inspects the bundle (`scripts/verify-macos-bundle.mjs`),
  but never launches the packaged binary. The `--smoke-test` harness is compiled
  under `#[cfg(debug_assertions)]` (F-037) and `ci.yml` runs it against a debug
  build on macOS. The v0.24.0 release attempt showed that a release binary
  ignores the flag and opens a window that never closes (F-074).
- **Problem:** Phase 6 of [#74](https://github.com/MajorJohnDoe/gridscalr/issues/74)
  asked to keep the packaged `--smoke-test` run as the macOS launch proof. That
  run no longer exists and cannot be restored by a workflow change: a release
  binary has no bounded CLI path that exits, so "launching" it in CI means
  opening a GUI process and killing it on a timeout.
- **Impact:** CI proves that the DMG mounts, the bundle is universal, the version
  and identity match and both hashes are in the merged file, but a
  release-profile runtime failure (a missing dylib the release bundle resolves
  differently, or a quarantine/Gatekeeper rejection) reaches a user before it is
  seen. The debug packaged smoke test on macOS covers the same shell code on
  every pull request, not the release profile. Nothing is claimed as
  hardware-tested.
- **Next step:** If a launch proof is wanted, add a release-safe CLI flag that
  initializes the app and exits with a status, and call it from the macOS job.
  Do not reintroduce an unbounded `--smoke-test` launch in a release job. A
  physical install stays unverified because there is no Mac in the project; see
  `docs/limitations.md`.
- **Related:** [#74](https://github.com/MajorJohnDoe/gridscalr/issues/74), F-037,
  F-074, `docs/releasing.md`, `docs/limitations.md`,
  `scripts/verify-macos-bundle.mjs`.

### F-118 — Project page import does not merge schema 28 registers

- **Date:** 2026-11-16
- **Phase:** Drift Slice 1, phase 1 — schema 28 foundation
- **Severity:** P3
- **Area:** Project page import / schema 28 references
- **Status:** closed for the preflight scope (2026-11-16). The register merge/remap decision stays open for a later import phase.
- **Evidence:** `src/features/projectImport/merge.ts` merges categories, count types,
  line types, image assets and documents. It does not merge custom-field
  definitions, field sets, spaces or schedules, and `cloneImportedItem` copies a
  source item's `spaceId`, `custom` and schedule-placement fields unchanged.
- **Problem:** Importing a page from a schema 28 project can therefore create an
  item whose `spaceId` or `scheduleId` resolves in the source project but not in
  the destination. The integrity validator reports `missingItemSpace` or
  `missingSchedulePlacement` after the import, and the doctor can clear or remove
  it, but the import preflight does not say so before the commit.
- **Impact:** No data is lost silently. The preflight count is incomplete, and an
  imported schedule placement renders nothing until the destination defines a
  schedule with that id. Phase 1 has no UI that creates spaces, fields or
  schedules, so the path is reachable only from a hand-authored schema 28 file.
- **Next step:** When Phase 2 adds field sets and Phase 3 adds spaces, decide
  whether page import should merge the referenced registers, remap the ids, or
  drop the references with an explicit preflight warning. A schedule placement
  belongs with the schedule-import decision in Phase 4/5.
- **Phase 3 decision — spaces are not merged by page import:** the import keeps
  the source `spaceId` unchanged and does not create or remap spaces. Copying a
  space on every page import would create a register as a side effect of
  importing pages, which contradicts the explicit room-creation rule, and an id
  from another project can never resolve in the destination. The register now
  shows the destination spaces only, so the imported link is invisible until the
  validator or the doctor reports it. The remaining gap is the **preflight
  warning**: it still does not name a dangling `spaceId` before the commit.
  That belongs to `src/features/projectImport/preflight.ts`, which is outside
  this phase's module map, so it is left open rather than half-implemented. A
  later import phase should add the count and offer "clear the space link on
  import"; remapping is a product decision, not a default.
- **Phase 4 decision — schedules are not merged by page import:** the import
  still copies a `scheduleId` on an imported item and does not create or remap a
  schedule definition. The schedule builder cannot place a table on a page yet,
  so the only way to reach this is a hand-authored or previously saved
  placement; the risk is unchanged by this phase. A normal schedule definition
  is destination data and is not part of page import. Removed-space and
  removed-page filters no longer create new dangling references: `deleteSpace`
  cleans `spaceIds`, `deletePage` cleans `pageIds`, and category and count-type
  deletion clean their filter lists. The remaining gap is still the **preflight
  warning**, which belongs to `src/features/projectImport/preflight.ts` and stays
  open rather than half-implemented outside this phase.
- **Phase 6 decision — CSV import does not touch the gap:** `src/features/schedules/csv/`
  reads and writes only existing measurements and spaces by stable ID. It never
  creates, merges or remaps a field definition, field set, space or schedule, and
  it does not import a page. Reference columns such as `space` are read-only in
  the CSV, so an import cannot leave a new dangling `spaceId` or `scheduleId`.
  The page-import preflight warning is unchanged and still belongs to
  `src/features/projectImport/preflight.ts`.
- **Closeout — preflight warning and opt-in clear (2026-11-16):**
  `src/features/projectImport/unresolved.ts` counts the copied items whose
  `spaceId` or `scheduleId` has no destination entity and the copied custom
  values whose field has no destination definition. `buildImportPreflight()`
  exposes those counts and the dialog names the effect before the commit.
  **Clear unresolved links** is off by default; when on,
  `commitProjectImport()` clears the dangling room link, removes a placement
  whose schedule is missing and drops the unknown custom values, then reports
  the cleared counts after the import. The source project and source file are
  never modified, and nothing is merged or remapped. Tests cover the counts, the
  option off, clearing each reference kind, a destination entity with the same
  id, and the unchanged source. The open decision is now only whether a later
  import phase should merge or remap the registers.
- **Related:** `docs/plan/drift-slice-1.md`, `src/features/projectImport/merge.ts`,
  `src/features/projectImport/model.ts`,
  `src/features/projectImport/unresolved.ts`, `tests/projectImport.test.ts`,
  `tests/projectImportPreflightUi.test.ts`.

### F-119 — The empty field editor offers no field template

- **Date:** 2026-11-16
- **Phase:** Drift Slice 1, phase 2 — custom fields
- **Severity:** P3
- **Area:** Project settings → Fields / empty state
- **Status:** deferred — later usability pass, no owner issue
- **Evidence:** `src/features/fields/ui/fieldDialog.ts` and
  `src/features/fields/ui/inspector.ts` explain what a field is and open the
  editor, but `docs/plan/drift-slice-1.md` §6.6 also asks the empty state to
  offer a template. No template (for example a fire-class/condition/component
  set) is created by an action.
- **Problem:** A new project starts with no fields, and the user has to invent
  keys and types. A template would make the first custom field one click away,
  but it also introduces a product decision about which fields are standard and
  whether they are localized, so it does not belong in the field-model phase.
- **Impact:** No data is at risk. The first field takes more decisions than it
  should, and the plan's empty-state paragraph is only partially implemented.
- **Next step:** Decide in a later slice whether GridScalr ships a named field
  template, whether it is added to the project as ordinary fields, and how its
  labels follow the interface language. Do not add automatic fields on
  migration.
- **Related:** `docs/plan/drift-slice-1.md` §6.5–§6.6,
  `src/features/fields/ui/fieldDialog.ts`.

### F-120 — Opening the field editor closes Project settings

- **Date:** 2026-11-16
- **Phase:** Drift Slice 1, phase 2 — custom fields
- **Severity:** P3
- **Area:** Project settings dialog / modal stacking
- **Status:** fixed — ADR 0017 stacks the field editor over the hub
- **Evidence:** `openFieldsDialog()` uses `showModal`, which now mounts the new
  window on top of an existing one instead of closing it. Opening **Manage
  fields…** from **Takeoff settings → Fields** keeps the hub open; closing the
  editor runs the hub's `onReturn` refresh in place.
- **Problem:** The host dialog used to disappear while a manager was open. A
  non-modal stacked window keeps the surrounding context, and the field edits
  apply immediately so the inspector updates behind both windows.
- **Impact:** None remaining. The stacked-window rule is covered by
  `tests/takeoffSettingsUi.test.ts`.
- **Related:** `src/features/dialogHost/`, `src/features/fields/ui/fieldDialog.ts`,
  `docs/limitations.md`.

### F-121 — The space register is a modal, so measuring and linking cannot interleave

- **Date:** 2026-11-16
- **Phase:** Drift Slice 1, phase 3 — spaces
- **Severity:** P3
- **Area:** Spaces register / selection-driven link action
- **Status:** fixed — the register is non-modal and repaints on selection changes
- **Evidence:** `src/features/spaces/ui/dialog.ts` opens the register through
  `showModal`, which is a movable non-modal window (ADR 0017). The dialog now
  subscribes to the store while it is mounted and rebuilds on `selection`,
  `change`, `layers`, `undo` and `project`, while leaving an in-progress space
  form alone.
- **Problem:** The documented flow is "select area measurements, then link them
  from a space row". A user can now leave the register open, select the
  measurements on the drawing and link them without closing and reopening it.
- **Impact:** The round trip is gone. Nothing is linked without an explicit
  action, and the hint under the buttons names the current selection count.
- **Next step:** If the register becomes a dock panel in a later slice, keep the
  same model functions and move only the view; do not add a second link path.
- **Related:** `src/features/spaces/ui/dialog.ts`,
  `src/features/spaces/ui/list.ts`, `tests/spacesUi.test.ts`,
  `docs/shortcuts.md`.

### F-122 — A space subtree has no bulk move or delete in the register

- **Date:** 2026-11-16
- **Phase:** Drift Slice 1, phase 3 — spaces
- **Severity:** P3
- **Area:** Spaces register / hierarchy editing
- **Status:** deferred — hierarchy UX decision, no owner issue
- **Evidence:** `deleteSpace()` refuses a space that still has children and
  returns the child count; the register then shows the count and offers no
  action. Moving a space means editing its parent one row at a time.
- **Problem:** Reorganising a building that was created flat (for example after
  **Create rooms from the room text**) is a row-by-row job, and a subtree cannot
  be deleted after a confirmation naming the whole subtree.
- **Impact:** Slow but safe. Refusing the delete is what prevents a silent
  reparent, which the product rules forbid.
- **Next step:** Decide whether the register gets an explicit subtree delete
  ("delete this floor and its 12 rooms") and a drag or picker-based bulk move.
  Both are hierarchy operations for a later phase, not a schema change.
- **Related:** `src/features/spaces/model/mutations.ts`,
  `src/features/spaces/ui/list.ts`, `docs/limitations.md`.

### F-123 — Deleting a custom field leaves its schedule references reported but not removed

- **Date:** 2026-11-16
- **Phase:** Drift Slice 1, phase 4 — schedule engine and summary
- **Severity:** P3
- **Area:** Project settings → Fields / schedule columns and filters
- **Status:** accepted — deliberate; the reference is visible and repairable
- **Evidence:** `src/features/fields/model/fieldRules.ts` deletes the field and
  removes its values and field-set memberships in one undo step. A schedule
  column, group, sort, total or custom filter that names `custom:<fieldId>` is
  intentionally not rewritten; `scheduleDraftProblems()` and the project doctor
  report it and the builder shows **Unknown field**.
- **Problem:** After a field delete, a schedule can hold a column or filter that
  can never resolve. The table keeps the column empty and names it, but the user
  has to remove it in the builder.
- **Impact:** No silent data loss and no crash. Removing schedule columns as a
  side effect of deleting a field would be a data change the confirmation does
  not name, so the safer default is to report it.
- **Next step:** If this becomes common, extend the field-delete confirmation to
  name the schedule count and offer an explicit "remove the column and filters"
  action in the same undo step. That needs a schedule-inspection helper in
  `src/features/fields` or a small shared model rule, not a second delete path.
- **Related:** `src/features/schedules/model/definition.ts`,
  `src/features/schedules/model/fields.ts`, `docs/limitations.md`.

### F-124 — Summary card visibility has no editor

- **Date:** 2026-11-16
- **Phase:** Drift Slice 1, phase 4 — schedule engine and summary
- **Severity:** P3
- **Area:** Summary tab / `settings.summary`
- **Status:** fixed (2026-11-16)
- **Evidence:** `src/features/schedules/summary.ts` reads
  `project.settings.summary.cards`; the panel hides a card with
  `visible: false`. No control writes that setting, so a project created with
  all four visible has no way to hide one, and a card hidden in the file has no
  way back.
- **Problem:** The stored setting is respected but not editable. The plan placed
  card visibility in schema 28 without a settings section.
- **Impact:** No wrong number; only a missing configuration affordance. Every
  new project defaults to all four visible.
- **Resolution:** `src/ui/settings/display.ts` adds **Summary cards** to
  Project settings → Display with one checkbox per card. Each change writes
  `settings.summary.cards[].visible` through `store.mutate`, so it is one undo
  step, and the Summary panel hides or restores the card from the same stored
  setting. The limitation sentence is removed and the user guide names the
  editor. `tests/summaryCardsSettings.test.ts` drives the checkbox, checks the
  panel and proves the undo step.
- **Related:** `src/model/summary.ts`, `src/io/projectFile/summary.ts`,
  `src/features/schedules/summary.ts`, `src/ui/settings/display.ts`,
  `tests/summaryCardsSettings.test.ts`, `docs/limitations.md`.

### F-125 — The Summary tab inherits the right dock width, so a wide schedule scrolls sideways

- **Date:** 2026-11-16
- **Phase:** Drift Slice 1, phase 4 — schedule engine and summary
- **Severity:** P3
- **Area:** Summary tab layout
- **Status:** accepted — deliberate for this phase
- **Evidence:** The panel renders in `src/ui/inspector.ts`. The right dock is
  250–420 px wide (`PANEL_LIMITS`); the table wrap scrolls horizontally and sets
  a minimum table width of `max(320, columns × 84)` px. The Preview panel can be
  widened, but there is no pop-out or separate dock.
- **Problem:** A schedule with more than about five columns needs horizontal
  scrolling in the right dock. The Markups panel below the canvas has more room.
- **Impact:** Usable but cramped for very wide schedules. The builder's preview
  is wider because it is a modal.
- **Next step:** If users keep wide schedules, decide between a pop-out window, a
  full-width bottom dock tab shared with Markups, or a column-priority mode.
  Do not add a second table renderer.
- **Related:** `src/ui/inspector.ts`, `src/features/schedules/ui/panelTable.ts`,
  `src/styles/schedules.css`.

### F-126 — A schedule total is invisible when its field has no visible column

- **Date:** 2026-11-16
- **Phase:** Drift Slice 1, phase 4 — schedule engine and summary
- **Severity:** P4
- **Area:** Schedule table / totals
- **Status:** triaged [#383](https://github.com/MajorJohnDoe/gridscalr/issues/383) — mitigated by a non-blocking builder warning; foot-line rendering remains
- **Evidence:** `computeSchedule()` computes every configured total, but
  `scheduleTotalRow()` positions a total under the column with the same field
  ref. A total on a field that is not a visible column has nowhere to render.
  `scheduleDraftWarnings()` now reports that gap, and the builder lists it next
  to the draft problems without refusing the table.
- **Problem:** The builder lets a user add a total for a field they then hide, so
  the number is calculated but not shown. The warning names the field and tells
  the user to show the column or remove the total.
- **Impact:** No wrong data, only a hidden total. The user can show the column.
- **Next step:** Render unmatched totals in the foot line ("Value (sum): 12.5")
  so a total is never recomputed twice, then remove the warning.
- **Related:** `src/features/schedules/model/definition.ts`,
  `src/features/schedules/ui/builder.ts`, `src/features/schedules/model/totals.ts`,
  `src/features/schedules/ui/tableParts.ts`.

### F-127 — The Summary panel rebuilds its toolbar on every shell repaint

- **Date:** 2026-11-16
- **Phase:** Drift Slice 1, phase 4 — schedule engine and summary
- **Severity:** P4
- **Area:** Summary tab / focus handling
- **Status:** accepted — matches the shell render model, low impact
- **Evidence:** `renderSummaryPanel()` builds the picker and the three filter
  chips each time `src/ui/inspector.ts` paints. A `change` on a select applies
  the filter and then replaces the element, so focus leaves the control after
  the change. Typing in the builder is not affected: the builder is a modal and
  updates only the preview.
- **Problem:** A keyboard user changing several filters in a row has to tab back
  to the chips after each change. Markups keeps its toolbar stable and only
  re-renders the table.
- **Impact:** A small keyboard cost, no data risk. `editSafeRender` protects
  focused inputs but does not restore a focused `select` across a repaint.
- **Next step:** Either keep the panel's toolbar nodes and only replace the
  table, or capture and restore the active chip through
  `src/ui/editFieldSnapshot.ts`. The first is closer to the Markups pattern.
- **Related:** `src/ui/inspector.ts`, `src/features/schedules/ui/panel.ts`,
  `src/ui/editSafeRender.ts`.

### F-128 — A placed table has no automatic pagination or repeated header

- **Date:** 2026-11-16
- **Phase:** Drift Slice 1, phase 5 — placement on the sheet
- **Severity:** P3
- **Area:** Placed schedule table
- **Status:** accepted — deliberate for this slice
- **Evidence:** `layoutScheduleTable()` fits one box and reports an overflow with
  `continuationRowStart`; **Continue on a new table** creates a second placement
  in `src/features/schedules/placement.ts`. There is no paginator, no repeated
  header and no automatic link between the two placements.
- **Problem:** A long schedule needs one manual continuation per page, and moving
  or resizing the first table does not reflow the next one.
- **Impact:** Predictable layout and no clipped rows, but more work than a
  paginated report. The user can place several continuations.
- **Next step:** If printed schedules become a main workflow, add an explicit
  multi-page placement that shares a continuation group and reflows on resize.
  Keep the single-box layout as the atom and do not grow a second renderer.
- **Related:** `src/features/schedules/layout.ts`,
  `src/features/schedules/placement.ts`, `docs/limitations.md`.

### F-129 — The overflow warning uses a slightly different text metric than the export

- **Date:** 2026-11-16
- **Phase:** Drift Slice 1, phase 5 — placement on the sheet
- **Severity:** P4
- **Area:** Placed table inspector / PDF parity
- **Status:** accepted — measurement difference
- **Evidence:** The canvas and the PDF export inject their own measure function
  into the same `layoutScheduleTable()` call. The inspector warning uses
  `placementMeasure()` (a canvas context, or a conservative estimate when no
  canvas exists) because it renders outside the canvas.
- **Problem:** A cell whose text is exactly at the ellipsis or overflow boundary
  can be reported as fitting on screen and overflow in the export, or the
  reverse. The layout structure, row count, subtotals and totals are shared.
- **Impact:** A rare one-character ellipsis difference or an extra continuation
  warning; no clipped row and no wrong value.
- **Next step:** If a user reports it, cache the exact PDF font metrics in the
  project session or compute the warning from the last rendered layout on the
  canvas. Do not add a second layout function.
- **Related:** `src/features/schedules/layout.ts`,
  `src/features/schedules/ui/placement.ts`, `src/ui/inspector/schedule.ts`,
  `src/pdf/export/items/schedule.ts`.

### F-130 — Schedule CSV import cannot change reference or derived columns

- **Date:** 2026-11-16
- **Phase:** Drift Slice 1, phase 6 — CSV round-trip
- **Severity:** P2
- **Area:** Schedule CSV / references
- **Status:** accepted — deliberate for this phase
- **Evidence:** `src/features/schedules/csv/headers.ts` allows import only for
  `label`, `room` and `tag` on measurements and `name`, `number`, `floor`,
  `usage` and `status` on spaces, plus custom fields. `page`, `layer`,
  `category`, `space`, `countType`, symbol `status`, `value`, `unit`, `area`,
  `areaSource`, `parent`, `created` and `modified` are mapped but marked
  read-only and named in the dry-run report.
- **Problem:** The CSV shows display labels for references, not stable IDs. An
  Excel user can edit the Category or Space cell and the change is reported as a
  read-only column, not applied. Importing by label would be ambiguous after a
  rename and could attach a row to the wrong entity.
- **Impact:** The round-trip is safe and predictable, but not every visible
  column is editable. The user must change references in the inspector or the
  space form. The dry run names the read-only columns instead of ignoring them.
- **Next step:** If bulk reference edits become a workflow, add hidden stable-ID
  columns (for example `Category ID`) or a documented `key:id` reference syntax,
  validate the target in the same scope, and keep the label column read-only.
  Do not guess by label.
- **Related:** `src/features/schedules/csv/headers.ts`,
  `src/features/schedules/csv/row.ts`, `docs/limitations.md`.

### F-131 — A renamed custom option label makes an older CSV value invalid

- **Date:** 2026-11-16
- **Phase:** Drift Slice 1, phase 6 — CSV round-trip
- **Severity:** P3
- **Area:** Schedule CSV / custom fields
- **Status:** accepted — exact-match rule
- **Evidence:** `parseCustomCsvValue()` accepts an exact option id or an
  unambiguous exact option label. `customValueText()` exports labels, so a CSV
  written before an option label was renamed contains the old label.
- **Problem:** Re-importing that file reports `unknownOption` for the row and
  applies nothing, because matching the old label by similarity would be a
  guess. Option ids are stable but are not shown in the spreadsheet.
- **Impact:** No wrong value is stored. The user can re-export the schedule or
  type the current label or stable id. The dry run names the field, value and
  reason.
- **Next step:** If renamed options become common, add an optional id column for
  choice fields or accept a documented `id` value in the same cell. Do not add
  fuzzy label matching.
- **Related:** `src/features/schedules/csv/values.ts`,
  `src/features/fields/model/fieldRules.ts`, `docs/limitations.md`.

### F-132 — Schedule CSV import never creates rows or entities

- **Date:** 2026-11-16
- **Phase:** Drift Slice 1, phase 6 — CSV round-trip
- **Severity:** P3
- **Area:** Schedule CSV / product scope
- **Status:** accepted for this slice
- **Evidence:** `buildScheduleCsvImport()` rejects an ID that is not in the
  current schedule result as `unknownId`. `applyScheduleCsvImport()` updates
  only existing items and spaces. The plan and the issue both exclude creation.
- **Problem:** A user who adds a row in Excel gets an unknown-ID rejection rather
  than a new measurement or space. Creating measurements from tabular data would
  need geometry, page scale and layer decisions that the CSV does not carry.
- **Impact:** Explicit and safe; the user adds the measurement in the drawing and
  then imports its values. The dry run says the import updates existing rows
  only.
- **Next step:** A later slice can design a create mode with a page, layer and
  geometry contract. Keep it a separate, explicitly confirmed action.
- **Related:** `src/features/schedules/csv/plan.ts`,
  `src/features/schedules/csv/apply.ts`, `docs/limitations.md`.

### F-133 — The bundled demo project has empty schema 28 registers

- **Date:** 2026-11-16
- **Phase:** Drift Slice 1, phase 7 — hardening and documentation
- **Severity:** P3
- **Area:** Demo project / documentation screenshots
- **Status:** fixed (2026-11-16)
- **Evidence:** `scripts/make-demo-project.mjs` wrote empty `fieldDefinitions`,
  `fieldSets`, `spaces` and `schedules` arrays. The Phase 7 capture flow uses
  `seedCustomField()`, `seedSpaces()` and `seedSchedules()` from
  `scripts/ui-harness.mjs` to capture the new surfaces with content, and the same
  helpers drive the accessibility, touch-target and UI-scale gates.
- **Problem:** A user who opens the bundled demo sees an empty Summary, an empty
  space register and no custom fields, so the demo does not teach the new loop
  that the release notes and workflows describe. The screenshot data is
  deterministic but is not in the shipped fixture.
- **Impact:** No product or data risk. The documentation screenshots are real
  captures of the shipped UI, but the demo project itself does not demonstrate
  fields, spaces or schedules.
- **Resolution:** the demo ships a deterministic, language-neutral property
  example with stable ids: a building and ground floor, rooms **101 Office**
  (manual area) and **102 Warehouse** (area derived from the linked warehouse
  floor measurement), a **Fire class** field with a **Fire data** field set, and
  a **Quantity schedule**. `npm run docs:demo` reproduces the fixture byte for
  byte. The browser seeds reuse the demo registers and only add the summary
  roles, the space schedule and the placed table the demo does not carry.
  `tests/demoProject.test.ts` asserts the rooms, the linked area, the field and
  the schedule, and that the Summary area card is not empty. Screenshots were
  recaptured from the demo instead of seeded register data.
- **Related:** `scripts/make-demo-project.mjs`, `scripts/ui-harness.mjs`,
  `scripts/docs-capture-flow.mjs`, `fixtures/demo-project.gridscalr`,
  `tests/demoProject.test.ts`, `docs/screenshots/manifest.json`.

### F-134 — Clearing an unresolved placement removes the table box, not only the link

- **Date:** 2026-11-16
- **Phase:** Drift Slice 1 closeout — release blockers
- **Severity:** P3
- **Area:** Project page import / schedule placement
- **Status:** accepted — documented in the preflight text
- **Evidence:** `clearUnresolvedImportReferences()` in
  `src/features/projectImport/unresolved.ts` removes a `schedule` item whose
  `scheduleId` has no destination schedule. Keeping the item with no id would
  leave a placement the validator still reports, because a placed table cannot
  resolve its schedule later.
- **Problem:** The opt-in clear drops the table's page, position and size along
  with the broken reference. The user cannot keep the empty box to relink after
  the import, and a later schedule with the same id would not restore it.
- **Impact:** Only the explicit **Clear unresolved links** action is affected; it
  is off by default and the preflight text says placed tables with a missing
  schedule are removed. No source data is lost, and the source project is never
  changed.
- **Next step:** If keeping a placement box matters, a later import phase could
  store a table item with no schedule id and teach the doctor and renderer to
  offer a relink. That belongs with the register merge/remap decision, not with
  this closeout.
- **Related:** F-118, `src/features/projectImport/unresolved.ts`,
  `docs/limitations.md`.

### F-135 — Row reordering is not automated on WebKitGTK and WKWebView

- **Date:** 2026-11-18
- **Phase:** Takeoff improvements, phase 1 — Windows 11 row reordering
- **Severity:** P3
- **Area:** List interaction / desktop webviews
- **Status:** accepted — documented in `docs/testing.md`
- **Evidence:** `PointerRowDrag` in
  `src/features/listInteraction/pointerDrag.ts` is the only mouse reorder path
  for Pages, Layers and the takeoff builder columns. It is covered in jsdom
  (`tests/listInteraction.test.ts`, `tests/pageReorder.test.ts`,
  `tests/layerTreeDrag.test.ts`, `tests/schedulesUi.test.ts`) and by one real
  mouse drag in Chromium (`scripts/smoke-ui.mjs`). Playwright drives Chromium,
  not the WebKitGTK or WKWebView engine the packaged app embeds.
- **Problem:** A platform-specific pointer or focus difference in a packaged
  macOS or Linux build would not fail CI, and Windows itself cannot be automated
  either (`tauri-driver` has no macOS support and native drag is not scripted on
  any platform).
- **Impact:** No data risk; the gesture is standard DOM pointer input and the
  reorder model is unchanged. A broken gesture would be caught only by the
  manual release review.
- **Manual pass:** the product owner verified mouse drag in Pages, Layers and
  the takeoff builder columns, the PDF/TIF/`.gridscalr` drops on the window and
  the Pages panel, and the measurement and variant flyouts on Windows 11 with
  the 0.30.0 build on 2026-11-20. The automation gap remains.
- **Next step:** keep the per-platform manual reorder step in the release
  checklist, and add an automated gesture check only if a desktop WebDriver path
  becomes available.
- **Related:** #319, `docs/testing.md`, `scripts/smoke-ui.mjs`.

### F-136 — A filtered screenshot capture left one real UI difference uncommitted

- **Date:** 2026-11-18
- **Phase:** Takeoff improvements, phase 3 — movable, non-modal dialogs
- **Severity:** P3
- **Area:** Documentation screenshots
- **Status:** resolved in `1738c3ffdf6371770a4b7ceb39f593746e7cb9c0`
  (PR [#326](https://github.com/MajorJohnDoe/gridscalr/pull/326))
- **Evidence:** Phase 2 recaptured all 40 screenshots and committed only the two
  that its feature changed, treating the other outputs as environment rendering
  noise. `docs/screenshots/layers.png` also differs in the context bar: the
  committed image still showed a **Variants** control beside the Area tool that
  the current UI no longer renders (about 11 700 differing pixels outside the
  noise band). The Phase 3 dialog recapture reproduced the same difference.
- **Problem:** A capture diff was classified as noise by pixel count without
  inspecting where the pixels are. A real control removal was therefore recorded
  as "environment noise" and the committed screenshot was stale for a screen the
  guide references.
- **Impact:** No runtime or data impact. A reader of the guide saw one control
  that no longer exists. The stale-screenshot warning in `check:docs` was already
  global, so CI did not distinguish this from ordinary noise.
- **Resolution:** `layers.png` was recaptured and committed in `1738c3f`. The
  image now shows the current Area context bar (a `Polygon · Add · F…` family
  picker on the right and the "Add or Deduct in the context bar" hint) with no
  **Variants** control. The other 39 captures were classified by changed bounding
  box: `recovery-center.png` differs only in its autosave timestamp and
  `schedule-csv.png` only in faint text antialiasing (max channel delta 20); both
  are current UI and were left as committed, and every other capture differs
  only in the known 4 × 200 px noise strip at x = 37.
- **Next step:** when filtering a capture, compare the changed bounding box, not
  just the pixel count; keep the timestamped recovery capture out of that test.
- **Related:** #320, #321, `scripts/capture-docs.mjs`,
  `docs/screenshots/layers.png`.

### F-137 — Transient flyouts and menus do not participate in the dialog stack

- **Date:** 2026-11-18
- **Phase:** Takeoff improvements, phase 3 — movable, non-modal dialogs
- **Severity:** P3
- **Area:** Dialog host / transient surfaces
- **Status:** triaged [#383](https://github.com/MajorJohnDoe/gridscalr/issues/383)
- **Evidence:** `src/features/dialogHost/controller.ts` routes `Escape` to the
  focused or topmost dialog, but yields to a transient surface with
  `document.querySelector(".tool-flyout, .menu-panel")`, and each flyout or
  popover owns its own document-level `Escape` listener.
  `src/ui/flyoutHost.ts` and `src/ui/popover.ts` keep separate roots, outside
  `DialogStack`.
- **Problem:** Dialog stacking is deterministic, but the transient surfaces above
  it are identified by class name rather than by a shared stack. A new transient
  surface with another class name would let `Escape` close a dialog underneath
  it, and two transient surfaces cannot be ordered against each other.
- **Impact:** No current defect: the two existing surfaces use the checked class
  names and close before any dialog. The rule is fragile for the next surface,
  and the ADR documents the intended precedence rather than enforcing it.
- **Next step:** move flyouts and popovers onto one transient-overlay registry
  with the same monotonic order and Escape routing, so one manager owns the top
  of the window. That is a refactor of `flyoutHost.ts` and `popover.ts`, not a
  dialog change.
- **Related:** #321, `docs/adr/0017-movable-non-modal-dialogs.md`,
  `src/ui/flyoutHost.ts`, `src/ui/popover.ts`.

### F-138 — The `--overlay-modal` theme token is now unused

- **Date:** 2026-11-18
- **Phase:** Takeoff improvements, phase 3 — movable, non-modal dialogs
- **Severity:** P3
- **Area:** Theme tokens
- **Status:** fixed
- **Evidence:** The dimming backdrop was the only consumer of
  `var(--overlay-modal)`. The token is still defined in all five palettes
  (`src/styles/themes/*.css`) and copied into the generated
  `docs/theme-preview/*.css`, but no rule reads it.
- **Problem:** A dead token stays in the palette contract that `check:themes`
  enforces, so every new palette must define a colour nothing renders.
- **Impact:** No runtime effect. Small maintenance cost and a misleading name in
  the token contract after ADR 0017 removed modal dimming.
- **Resolution:** Fixed 2026-11-20 in this cleanup: the token is removed from
  all five palettes in `src/styles/themes/` and from the two review palettes in
  `docs/theme-preview/`, and the `.modal-backdrop` rule that read it is gone from
  `docs/theme-preview/chrome.css`. `--overlay-lightbox` is untouched.
- **Next step:** remove the token from the contract and the five palettes in a
  theme pass, and regenerate `docs/theme-preview/`.
- **Related:** #321, `scripts/check-theme-tokens.mjs`, `src/styles/tokens.css`.

### F-139 — The takeoff table delete-title catalog key is unused

- **Date:** 2026-11-18
- **Phase:** Takeoff improvements, phase 4 — schedule editor header actions
- **Severity:** P3
- **Area:** i18n catalogs
- **Status:** fixed
- **Evidence:** `schedules.builder.deleteTitle` is defined in `en.json` and
  `sv.json` and generated into `types.generated.ts`, but no `src` file reads it.
  The builder's inline confirmation uses `schedules.builder.deleteMessage` and
  `schedules.builder.deleteMessageWithPlacements` only.
- **Problem:** A dead key has to stay translated in both catalogs and counts
  toward the key total that `check:i18n` reports, while nothing renders it.
- **Impact:** No runtime effect. A smaller, honest catalog is easier to review
  when a later phase adds a real delete-confirmation title.
- **Resolution:** Fixed 2026-11-20 in this cleanup: the key is deleted from
  `en.json` and `sv.json` and `src/i18n/types.generated.ts` is regenerated; no
  `src` file read it.
- **Next step:** remove the key from both catalogs and regenerate
  `src/i18n/types.generated.ts` in an i18n cleanup, or reuse it as the title of
  a future shared delete confirmation instead of the inline strip.
- **Related:** #322, ADR 0017 §6, `scripts/check-i18n.mjs`.

### F-140 — The other table outputs do not share the placed-table palette

- **Date:** 2026-11-18
- **Phase:** Takeoff improvements, phase 5 — placed takeoff table style
- **Severity:** P3
- **Area:** Schedules, PDF report, CSV/XLSX
- **Status:** triaged [#383](https://github.com/MajorJohnDoe/gridscalr/issues/383)
- **Evidence:** The placed table now reads the `--table-*` contract
  (`src/features/schedules/layoutStyle.ts`). The right-dock live table
  (`.schedules-table` in `src/styles/schedules.css`), the drawing-PDF quantity
  report (`src/pdf/reportPdf.ts`) and the takeoff CSV/XLSX round-trip keep their
  previous styling and their own header/group/total rules.
- **Problem:** One takeoff table therefore has three looks: a banded document on
  the drawing and in the drawing PDF, a chrome-styled table in the dock, and a
  plain report table in the quantity PDF.
- **Impact:** No data or export difference; only the visual language. A user who
  prints both the drawing PDF and the quantity report sees two different table
  styles.
- **Next step:** decide in a documentation or design pass whether the report PDF
  should reuse `DOCUMENT_SCHEDULE_STYLE` and whether the dock table should borrow
  the band roles through chrome tokens. #323 excluded both deliberately.
- **Related:** #323, #318, `docs/limits` note in `docs/limitations.md` (F-125).

### F-141 — `docs:capture` rewrites the manifest's escapes on every run

- **Date:** 2026-11-18
- **Phase:** Takeoff improvements, phase 5 — placed takeoff table style
- **Severity:** P3
- **Area:** Documentation capture tooling
- **Status:** fixed
- **Evidence:** `scripts/capture-docs.mjs` writes the manifest with
  `JSON.stringify(manifest, null, 2)`, which emits literal em dashes, while the
  committed `docs/screenshots/manifest.json` stores `\u2014` escapes. A capture
  run therefore changes six unrelated title lines even when no screenshot
  changed; phase 5 patched only `generatedAt` and `sourceFingerprint` to keep the
  diff at two lines.
- **Problem:** A generated file is not byte-identical to its generator output, so
  every capture produces review noise and the "did this phase change a
  screenshot" question is harder to answer.
- **Impact:** No runtime effect. Small, repeated review cost on every docs pass.
- **Resolution:** Fixed 2026-11-20 in this cleanup: the new pure module
  `scripts/capture-manifest.mjs` exposes `serializeManifest()`, which writes
  two-space JSON with a trailing newline and a lowercase `\uXXXX` escape for
  every non-ASCII code unit. `scripts/capture-docs.mjs` now uses it, and
  `tests/captureManifest.test.ts` proves that the committed manifest is
  reproduced byte for byte. The dry run still writes no manifest.
- **Next step:** either commit one full regeneration of the manifest in the
  release documentation pass, or run the written manifest through the same
  formatter the committed file used, so generator and repository agree.
- **Related:** #323, `scripts/capture-docs.mjs`, `scripts/check-docs.mjs`.

### F-142 — a withdrawn npm advisory left the dependency gate red for every branch

- **Date:** 2026-11-18
- **Phase:** Takeoff improvements follow-up — variant flyout click and area shape rows
- **Severity:** P3
- **Area:** Dependency and advisory gate
- **Status:** resolved in this follow-up
- **Evidence:** GitHub withdrew `GHSA-FC5Q-39XC-VJPF` (picomatch ReDoS) at
  2026-11-18T15:38Z. `npm audit` then reported zero findings for the unchanged
  `package-lock.json` (picomatch 4.0.7), and `npm run check:dependencies` failed
  with "allowlist: npm|picomatch|GHSA-FC5Q-39XC-VJPF no longer matches any
  advisory; remove the entry". The `main` gate had accepted the entry at 16:53Z,
  before the advisory feed caught up, so the failure appeared on the next push
  rather than on the commit that changed anything.
- **Problem:** A stale acceptance in `security/dependency-allowlist.json` fails
  the gate closed, which is correct, but it blocks every branch until the entry
  is removed.
- **Impact:** No runtime or data effect. One red dependency job on the first push
  of the follow-up branch until the entry was removed.
- **Next step:** done — the entry was removed with the documented "no longer
  matches any advisory" remedy and the gate passes with six accepted cargo
  entries and zero npm findings.
- **Related:** #329, #330, `security/dependency-allowlist.json`,
  `scripts/check-dependencies.mjs`.

### F-143 — a stacked dialog window paints under the window it was opened from

- **Date:** 2026-11-19
- **Phase:** Takeoff improvements follow-up — drag feedback and placed-table border
- **Severity:** P2
- **Area:** Dialog host / takeoff settings hub
- **Status:** resolved in `792114f` (PR [#337](https://github.com/MajorJohnDoe/gridscalr/pull/337), issue #338)
- **Evidence:** `mountDialog` recorded the stacking level as
  `layer.dataset.dialogLevel = String(stack.open(id))` and inserted the newest
  layer first in `<body>`, but nothing read that attribute:
  `src/styles/dialogs.css` sets a constant `z-index: 2000` on `.dialog-layer`
  and no rule or controller line applied the level. With equal `z-index`, the
  later sibling paints on top, so the window mounted first (the newest) ended up
  underneath. Reproduced in Chromium: **View → Takeoff settings… → Tables →
  Edit takeoff table…** mounted `Edit takeoff table` first in `<body>` and
  `Takeoff settings` second, both at `z-index: 2000`; `elementFromPoint` over a
  builder-column grip returned the hub's tab, so the editor was covered and
  unusable.
- **Problem:** ADR 0017 §3 stated that opening a dialog from a dialog stacks the
  new window on top and that the first `.dialog-layer` is the topmost. The code
  only satisfied the second half of that contract, and equal `z-index` made it
  false. Nested editors (custom field, table builder, backup manager) were
  therefore painted behind their parent.
- **Impact:** A nested editor cannot be used at all: its fields are behind the
  hub. No data effect — the dialog is open, focused and closable by Escape.
  The path was not caught because the phase-3 dialog tests assert the stack
  order and Escape routing, not paint order, and jsdom has no layout.
- **Fix:** `refreshTopMarkers()` now applies the recorded level as the layer's
  inline `z-index`, so mount, raise (pointer press or focus entering) and close
  all re-apply it, and `data-dialog-level` stays for tests. Chromium re-check:
  hub 2002 under builder 2003, pressing the hub raises it to 2004, pressing the
  builder raises it to 2005, `elementFromPoint` at the child's header returns
  the child, and Escape closes it leaving the hub on top. `tests/dialogHost.test.ts`
  pins increasing `z-index` per open/raise and that document order does not
  decide the paint order; `test:ui` pins the hub → builder case. ADR 0017 §3 now
  states that DOM order is deterministic but does not decide paint order.
- **Related:** #321, #322, #332, #333, #338, ADR 0017,
  `src/features/dialogHost/controller.ts`, `src/styles/dialogs.css`.

### F-144 — The frontend file budget does not enforce the documented 400 lines for a new foundation feature

- **Status:** fixed — [#384](https://github.com/MajorJohnDoe/gridscalr/issues/384)
- **Problem:** ADR 0013 and `AGENTS.md` say a new file targets 300 lines and must
  not exceed 400. `file-budgets.json` enforces 400 only for directories listed in
  `directoryMax`; every other frontend file falls under `defaultMax: 700`. A new
  foundation feature directory that is not added to `directoryMax` therefore
  gets 700 lines of headroom from a mechanical gate that claims 400.
- **Impact:** The first `perfMonitor/panel.ts` reached 439 lines and
  `check:file-budgets` passed. The limit was only noticed by hand. A reviewer who
  trusts the gate would merge an oversized file, which is the exact drift
  `--update` and the `directoryMax` list exist to prevent.
- **Worked around:** `"src/features/perfMonitor": 400` was added to
  `directoryMax` and the panel was split into `panel.ts`, `sparkline.ts` and
  `table.ts` (360 lines) in the same change, so the file is inside the documented
  limit and the gate now enforces it for this directory.
- **Resolution:** One `src/features: 400` entry in `directoryMax` now applies
  the 400-line hard limit to every feature directory, including one added later
  without a registration step; `defaultMax` stays 700 for the rest of `src`.
  The new budget exposed `src/features/projectPackage/model.ts` (619 lines),
  `src/features/projectImport/model.ts` (439) and
  `src/features/projectPackage/controller.ts` (495), which were split into
  `model/` modules and a separate `sources.ts` rather than excepted.
  `check:file-budgets --update` still refuses to record a new oversized file,
  because a directory-budget violation has no exact reviewed exception. The
  existing `src/features/schematics/model/sheetTemplate.ts` per-file exception
  predates the rule and is unchanged. `tests/fileBudgetRules.test.ts` proves a
  file over 400 lines in a fresh `src/features/<area>/` directory fails and
  that `--update` refuses it.
- **Related:** #345, ADR [0013](../../adr/0013-module-first-foundation.md),
  `scripts/file-budget-rules.mjs`, `file-budgets.json`.

### F-145 — The snapshot's image-exclusion replacer costs about 4× a plain stringify

- **Status:** fixed — Performance 1 phase 2 (#349)
- **Problem:** `Store.snapshot()` serialises the project through
  `JSON.stringify(project, replacer)` where the replacer walks every string to
  drop embedded image payloads. A replacer disables V8's fast stringify path, so
  the cost is paid even when the project has no embedded assets.
- **Evidence:** Performance 1 phase 1 probe, browser fallback, 40 pages /
  4 162 items (1.9 MB): the `serialize` span is 10.9 ms p50, while a plain
  `JSON.stringify(store.project)` of the same object is 2.6 ms p50. On the
  150-page / 15 000-item shape the probe reports 43.5 ms per edit against the
  benchmark's plain 20.4 ms p50. `serialize` is 1 span per discrete edit and
  43.0 % of p95 edit latency at the default profile and 53.8 % at the reference
  profile.
- **Impact:** More than half of a large-project edit is history serialisation,
  and most of that is the replacer rather than the JSON text. Phase 2 Scope B
  as scoped (sharding unchanged pages) would still pay this per-shard cost.
- **Next step:** Phase 2 measures a snapshot without the replacer (for example
  a clone whose asset `data` fields are removed before stringify, or passing a
  replacer only when a payload actually exists) and must keep the snapshot text
  byte-identical to today's. If it cannot, record the measured reason and stop
  at Phase 2 Scope A.
- **Outcome (Performance 1 phase 2, #349, commit `f473b91`):** the replacer is
  gone. `src/state/snapshot.ts` sets each asset's `data` to `undefined` for one
  plain `JSON.stringify` and restores it in a `finally`. The text is
  byte-identical to the replacer output, pinned by `tests/storeSnapshot.test.ts`
  against the demo project, the schema-28 fixture and in-memory PNG/JPEG
  payloads. `undefined` assignment, not `delete`, is what keeps the asset
  objects in their fast path: `delete` moved them to dictionary mode and cost
  4.9 ms against 2.3 ms on the phase 1 CI shape. Serialisation per edit fell
  from 11.54 to 3.02 ms (CI) and 43.47 to 22.1 ms (reference), and edit p95 fell
  33.6 % and 35.9 %; per-page sharding was not needed. The remaining cost is the
  plain JSON text itself.
- **Related:** #348, #349, [`docs/performance/history.md`](../../performance/history.md),
  `src/state/snapshot.ts`, `src/state/snapshotHistory.ts`.

### F-146 — rAF frame-time p95 is vsync-clamped and cannot show a render win

- **Status:** fixed — Performance 1 phase 3 (#350)
- **Problem:** The performance recorder samples the gap between
  `requestAnimationFrame` callbacks. On a healthy 60 Hz page that gap is 16.7 ms
  whether a frame spent 2 ms or 19 ms of main-thread work, as long as the work
  fits before the next vsync. The p95 frame metric therefore saturates.
- **Evidence:** Performance 1 phase 1 probe reports frame p50 16.7 ms and p95
  16.7–16.8 ms on the demo, 40-page and 150-page shapes while `draw-items` p95
  is 3.8, 21.0 and 21.4 ms and `draw-items` totals 320, 2 018 and 2 068 ms over
  the same 124 redraws.
- **Impact:** Phase 3's acceptance criterion ("p95 frame time during the pan
  improves at least 30 %") would pass or fail on scheduler noise, not on the
  redraw work the phase removes. A wrong metric also invites a change that
  optimises idle time instead of drawing.
- **Next step:** Phase 3 compares `draw-items` p95 and total per gesture, the
  frame max/p99 distribution, and frames over 20 ms. Keep frame p50/p95 in the
  history as a health row, not as the pass/fail metric.
- **Outcome (Performance 1 phase 3, #350):** `FrameWindow` now carries
  `overGoodMs` — the frames at or above `FRAME_GOOD_MS` (20 ms) — and
  `perf:probe` reports it as `frames.overGoodMs`, so the metric this finding
  asked for exists. Phase 3 compared `draw-items` and that counter instead of
  frame p95, which stayed at 16.7/16.8 ms before and after as predicted. On the
  CI shape `draw-items` p95 fell 20.4 → 4.9 ms and its total 2 130.8 → 71.6 ms
  over the same 5 s pan and three-step zoom; on the reference shape 21.8 → 4.9 ms
  and 2 083.0 → 76.4 ms. Frame max moved 33.4 → 33.3 ms (CI) and 49.9 → 33.4 ms
  (reference), and frames over 20 ms 1 → 1 and 3 → 1. `draw-items` p95 now
  includes the settle redraw (21.4 ms max); the per-frame raster paint is under
  the 0.1 ms timer resolution at p50. See
  [`docs/performance/history.md`](../../performance/history.md).
- **Related:** #348, #350, [`docs/performance/history.md`](../../performance/history.md),
  `src/features/perfMonitor/model.ts`, `src/canvas/CanvasView.ts`.

### F-147 — The reference pane still redraws every item during a primary pan

- **Status:** triaged [#385](https://github.com/MajorJohnDoe/gridscalr/issues/385) — renderer seam decision with the tile-cache work
- **Problem:** Gesture-time raster reuse starts from a pointer or wheel gesture
  on the canvas that owns it. The read-only reference canvas attaches no pointer
  gestures (`PointerController.attach()` returns early for a read-only view), so
  it never begins a gesture; it follows the primary viewport and reproduces the
  full `drawContent()` on every store "view" change. In split view the item cost
  per pan frame is therefore unchanged there.
- **Evidence:** `PointerController.attach()` returns early for a read-only
  canvas, and `src/app/referenceController.ts` drives the reference pane's own
  `TouchNavigation`. Phase 3's probe does not open split view, so this cost is
  not in the phase 3 numbers. In a split-view pan the primary canvas now costs one
  blit and the reference canvas still costs one `draw-items`.
- **Impact:** Split view and the comparison pane keep their old pan cost, so the
  30–96 % reduction measured in phase 3 applies to the primary canvas only. A
  drawing pan is still smooth with split view open, but it is the dominant
  remaining item-draw cost on that screen.
- **Next step:** Phase 4's tile cache is scoped to the primary canvas and does
  not close this. A later change could let the primary publish a follow
  transform (the same gesture delta) so the reference pane reuses its own raster
  for the duration of the gesture, or give the reference pane a reader-only
  gesture signal. Decide with the tile-cache work, not before it.
- **Outcome (Performance 1 phase 4, #351):** the tile cache is primary-only, as
  scoped. The reference pane, split view, comparison and every read-only canvas
  still use the full-page `renderCrop()` path, so split-view pan cost is
  unchanged. No follow signal was added; this remains the next renderer-seam
  decision.
- **Outcome (foundation follow-up phase 3, #385):** fixed. The gesture render
  controller now publishes each begin/end edge through
  `src/features/gestureRender/signal.ts`; the read-only reference pane mirrors
  the primary's signal into its own controller, and a two-finger pan on the
  reference surface begins and ends the primary gesture. On the `ci` shape a
  60-frame split-view pan dropped `draw-items` p50 from 6.2 to 0.6 ms and total
  from 954.1 to 506.9 ms; the settled image is the unchanged real redraw.
- **Related:** #350, [`docs/adr/0001-feature-modules.md`](../../adr/0001-feature-modules.md),
  `src/features/gestureRender/`.

### F-148 — PDF.js walks the page operator list for every tile

- **Status:** accepted — measured in Performance 1 phase 4; tiles did not improve first-tile latency and operator-list sharing is not pursued
- **Problem:** `page.render()` processes the page's operator list on every call,
  even when the viewport covers a fraction of the page. Tiling the crop therefore
  multiplies operator-list traversal by the tile count while it divides only the
  rasterisation work.
- **Evidence:** Performance 1 phase 4 probe, browser fallback, 1440 × 900 at
  DPR 1: the full-page first render was 19.8 ms (CI) and 20.3 ms (reference) over
  five runs, while the first visible 512 CSS px tile was 22.5 ms and 17.7 ms.
  Time to first visible raster moved +7.8 % (CI) and −2.4 % (reference), inside
  the 5–13 % run-to-run spread. The repeatable wins were the per-tile
  `pdf-render` p95 (−4.1 % / −8.8 %) and the total raster work during a zoom
  stream (−29.6 % / −38.1 %), because an intermediate view renders its first
  tile and the next view cancels the rest.
- **Impact:** The tile cache does not lower first-tile latency on a small crop,
  and its total raster work can be higher when every tile completes. Its value is
  the bounded transient cache and the earlier first paint when a single crop is
  capped or expensive, not a general raster speedup. The issue's premise that a
  monolithic render is always the high-zoom bottleneck is only true when the
  render is capped (for example high DPR) or the operator list is cheap relative
  to rasterisation.
- **Next step:** Evaluate a renderer seam that can share one operator list across
  visible tiles, or gate the tile path on the planned raster pixel count / DPR so
  a small crop keeps the full-page path. Do this with a renderer or PDF.js
  change; do not grow the tile controller into an operator-list cache.
- **Related:** #351, [`docs/performance/history.md`](../../performance/history.md),
  `src/features/tileCache/`, `src/pdf/pdfRenderer.ts`.

### F-149 — The WebKitGTK tile path is feature-detected, not verified

- **Status:** triaged [#385](https://github.com/MajorJohnDoe/gridscalr/issues/385) — manual WebKitGTK verification before 1.0
- **Problem:** The development environment has Chromium only. The tile cache
  uses `createImageBitmap` and `OffscreenCanvas` feature detection, but a WebKit
  runtime that reports both APIs has not been exercised.
- **Evidence:** `supportsTileCache()` returns false when either API is missing
  and `tests/tileCache.test.ts` pins that rule. Phase 4's probe and browser
  suites are Chromium. No WebKitGTK build was available to run the demo project.
- **Impact:** The safe full-page path is the default where an API is missing,
  but the tiled path's pixel output on WebKitGTK is an open verification gap.
  The issue's stop condition for a blank WebKit tile cannot be tested here.
- **Next step:** Before 1.0, run the packaged Linux build on WebKitGTK and
  compare the primary canvas at rest with the full-page path. If a tile is blank
  or offset, force the full-page path for that platform and record why.
- **Outcome (foundation follow-up phase 3, #385):** fixed. The packaged debug
  probe (`src/features/tileProbe/`) now runs in the smoke test on every desktop
  platform. On Linux WebKitGTK the tiled path was used at zoom 1, 3 and 6:
  zoom 1 and 6 matched the whole-page raster, and zoom 3 differed on 1.007 % of
  pixels (max delta 156). The CI Ubuntu WebKitGTK job used the tile path at all
  three zooms with the same result. The zoom-3 difference has a page-wide
  bounding box, no blank grid block and no improving 1-pixel shift, so the
  tightened verdict records it as a mismatch. On macOS WKWebView the CI run used
  tiles at all three zooms: zoom 6 matched (0.110 % differing, max delta 1),
  zoom 3 differed on 1.179 % (max delta 119) and zoom 1 differed on 4.008 %
  (max delta 161), both mismatches. No blank or integer-offset tile was found,
  so tiles stay enabled and no platform fallback was added. The macOS zoom-1
  difference and the Windows WebView2 differences are the separate finding
  F-150 (#389), not part of this blank/offset verification.
- **Related:** #351, [`docs/limitations.md`](../../limitations.md),
  `src/features/tileCache/model.ts`.


### F-150 — WebView2/WKWebView tiled raster difference at rest

- **Status:** resolved [#389](https://github.com/MajorJohnDoe/gridscalr/issues/389) — the difference is gone on all three CI runners; the residual is antialiased-edge noise invisible at rest
- **Problem:** The packaged tile probe (#385) forced the tiled path in debug
  builds, and on the pre-fix CI runners the tiled base raster differed from
  the whole-page path at rest by more than the per-tile antialiasing
  allowance: Windows WebView2 up to 4.675 % differing pixels (max delta
  132–156, `mismatch` at zooms 1, 3 and 6) and macOS WKWebView up to 4.008 %
  (max delta 161). No blank grid block and no integer-pixel shift explained
  it. The cause, measured locally on Linux, was a fractional whole-page crop
  origin against a tile lattice anchored on whole device pixels.
- **Evidence:** The shared render crop is now expanded outward to whole
  device pixels before either path renders, the expand-then-clamp scale is
  resolved once and handed to the renderer verbatim (#450), and a cap-bound
  view uses the single full-page path. The packaged probe rerun on current
  `main` code (CI run
  [48626721925](https://github.com/MajorJohnDoe/gridscalr/actions/runs/48626721925),
  `pull_request` event at head `c07e60b684bfa5009d4ad271f96aa2dd242848ce`; the
  manual `workflow_dispatch` in `.github/workflows/ci.yml` enables future
  manual reruns and did not trigger that run)
  reports strict `match` at zooms 1, 3 and 6 on every runner, every level
  `forced: true`, `tilesUsed: true`, `blankBlocks: 0`, `offset: false`,
  `bestShift: null`:
  - Windows WebView2: zoom 1 700 / 252 800 (0.277 %, max delta 5, bounds
    x 0–376, y 600–601), zoom 3 0, zoom 6 0.
  - macOS WKWebView: zoom 1 6 / 219 596 (0.0027 %, max delta 1), zoom 3 2
    (0.0009 %, max delta 1), zoom 6 259 (0.118 %, max delta 1).
  - Ubuntu WebKitGTK: zoom 1 1 689 / 643 136 (0.263 %, max delta 3), zoom 3
    24 (0.0037 %, max delta 1), zoom 6 0.
  The macOS row is CI-runner evidence only; the project has no Mac hardware
  and macOS is not a release requirement.
- **Decision:** Accepted as gone at normal zoom. No whole-page fallback for
  any platform, density or zoom, and no change to tile size, budget, queue or
  lattice. The probe stays report-only; a cap-bound level reports `not-used`
  by design, not as a mismatch. F-148 (operator-list sharing) remains
  accepted and untouched.
- **Related:** [#389](https://github.com/MajorJohnDoe/gridscalr/issues/389),
  [`docs/limitations.md`](../../limitations.md),
  [`docs/testing.md`](../../testing.md),
  [`docs/performance/history.md`](../../performance/history.md),
  `src/features/tileProbe/`, `src/features/tileCache/`.

### F-151 — Swedish screenshots are not captured

- **Status:** resolved [#57](https://github.com/MajorJohnDoe/gridscalr/issues/57)
  (slice C) — the Swedish screenshot set is captured and the help dialog
  resolves it per locale
- **Problem:** The docs capture flow and its harness helpers located controls
  by English accessible names, and help images resolved by basename only with
  no per-locale manifest, so no Swedish screenshots could be captured or
  shown (recorded by slice B of #57).
- **Evidence:** `scripts/docs-capture-labels.mjs` resolves every capture
  accessible name from the locale catalogs (`en` values are byte-identical to
  the strings the flow used before), the flow switches language through the
  harness `setLanguage(page, "sv")` before opening the demo, and
  `npm run docs:capture:sv` captured all 43 screens into
  `docs/screenshots/sv/`, merged into `manifest.json` under `locales.sv`
  with the English entries and images untouched. `src/help/images.ts`
  resolves the Swedish image when the UI locale is `sv` (English fallback per
  image); `tests/helpImages.test.ts`, `tests/docsCaptureLabels.test.ts` and
  `tests/captureManifest.test.ts` pin the resolution, the label-to-catalog
  mapping and the manifest completeness. Both `test:docs-capture` (English)
  and `test:docs-capture:sv` dry runs pass; the weekly docs-capture workflow
  runs both.
- **Decision:** Capture the full set in Swedish rather than reusing English
  images for canvas-led screens: every captured screen shows shell chrome
  (menus, panels, status bar) whose text differs by locale, so no screen is
  language-independent enough to reuse. Demo-project data (layer and saved
  view names, PDF text) stays untranslated in both sets because it is fixture
  data, not UI text.
- **Related:** [#57](https://github.com/MajorJohnDoe/gridscalr/issues/57),
  `scripts/capture-docs.mjs`, `scripts/docs-capture-flow.mjs`,
  `scripts/docs-capture-labels.mjs`, `src/help/images.ts`,
  `docs/screenshots/sv/`.

### F-152 — Heading order on the placed takeoff table inspector section

- **Status:** fixed [#529](https://github.com/MajorJohnDoe/gridscalr/issues/529)
- **Problem:** The accessibility gate reported one moderate `heading-order`
  finding (an `h3` skipping a level) on the placed takeoff table inspector
  section in every palette, recorded at the 1.1.0 release baseline with
  0 serious/critical violations.
- **Evidence:** `src/ui/inspector/schedule.ts` created the section title as an
  `h3`. The full page outline already has a level-one project heading
  (`src/ui/shell.ts`, role `heading` at aria-level 1), and the custom-fields
  inspector section heading is an `h2`, so the `h3` skipped a level both in the
  page outline and in the gate's per-surface `.selection-section` check:
  `npm run test:a11y` reported 7 lower-impact findings, one per palette.
- **Resolution:** The title is now an `h2` created with the same localized
  key, so the sequence is sequential in both languages. No visual change:
  `.inspector-tab-panel h2` and `.inspector-tab-panel h3` share one rule in
  `src/styles/inspector.css`, and `npm run test:visual` reports 0 differing
  pixels. `tests/schedulePlacementUi.test.ts` pins the `h2` and the absence of
  an `h3`. After the fix `npm run test:a11y` passes all 152 checks with
  0 lower-impact findings.
- **Related:** [#529](https://github.com/MajorJohnDoe/gridscalr/issues/529),
  `src/ui/inspector/schedule.ts`, `src/styles/inspector.css`,
  `scripts/accessibility-check.mjs`, `tests/schedulePlacementUi.test.ts`.

### F-153 — No guided doctor repair for schema 29 template integrity issues

- **Status:** fixed [#545](https://github.com/MajorJohnDoe/gridscalr/issues/545)
- **Problem:** Schema 29 template integrity issues were surfaced by
  `validateSchema29` and the template wizard could warn about and delete a
  broken template, but the project doctor had no guided repair for them, so
  a broken template could only be deleted in the wizard or left as-is.
- **Evidence:** `src/features/projectIntegrity/repairTemplates.ts` prunes
  dangling snapshot references under the existing `danglingReferences` kind
  (invalid card-source roles cleared, field applies-to, field-set fields,
  schedule columns/group/sort/totals and filters pruned to snapshot entries,
  and the quantity block cleared when its default category is missing), and
  the new `brokenTemplates` kind deletes templates that remain broken after
  renaming and pruning — missing/invalid snapshot, unknown snapshot
  version, duplicate field key or invalid summary cards. Duplicate template
  and snapshot-internal ids are renamed after the first occurrence by the
  existing `duplicateIds` planner (references keep resolving to the first
  occurrence, as for live entities). Unknown snapshot versions are never
  pruned: deletion, previewed explicitly, is the only guided option. Like
  every doctor repair the changes are previewed from the same plan and
  written only as a repaired copy; nothing goes through the store or undo.
  `tests/projectDoctorTemplateRepair.test.ts` pins the code-to-kind mapping,
  exact prune counts and deep-compared snapshots, duplicate renaming,
  delete-only handling for unsupported versions, and the doctor dialog flow.
  A missing template name stays report-only.
- **Related:** [#545](https://github.com/MajorJohnDoe/gridscalr/issues/545),
  `src/features/projectIntegrity/repairTemplates.ts`,
  `src/features/projectIntegrity/repairPlan.ts`,
  `src/model/schema29Integrity.ts`,
  `tests/projectDoctorTemplateRepair.test.ts`.
