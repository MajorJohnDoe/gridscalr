# Dialog design V5 — pre-implementation parity baseline

**Status:** historical pre-implementation parity baseline · recorded before any V5
CSS, shell or component change · 2026-12-22 · issue #649 layer L1 · base `main`
`48e57fe4`. **Superseded for current UI:** the Mängd dialog, Order and Spaces
register dialogs and the Takeoff settings hub described below were later
replaced by the unified full-window Takeoff workspace (Schedules, Order, Spaces
and Definitions) with nested movable editors; this file remains the record of
what the V5 migration had to preserve or intentionally change.

This is the mandatory stage-1 audit: what the running application actually does
today for every dialog, variant and runtime state, compared with the static
Före column in `exports/dialog-design/dialoger-fore-efter-v5.html` (read-only,
never committed). Later layers L2–L4 must preserve every item below or record
an approved intentional change; the mockup's Före column is not the source of
truth for functionality.

## Method and evidence

- Read the implementation, controllers, models and existing tests for all 40
  pairs plus the reference manager, and the mockup's Före/Efter markup, change
  matrix and variant inventory (mockup lines 820–933 and each `article.pair`).
- Common runtime behaviour (below) applies to every legacy `.modal` /
  `showModal` / `openDialog` surface and is not repeated in every row.
- Stage 2 verification (L2–L4) compares each migrated dialog against both this
  baseline and the V5 Efter column, records keyboard/focus, disabled, empty,
  loading, error and read-only evidence, and runs the browser/a11y/visual/verify
  checks for the changed surface.

## Shared runtime baseline (all dialogs)

- Movable, non-modal window per ADR 0017: header drag, stack fronting, Escape
  routing, focus return to the trigger, no backdrop, no visible "flyttbar
  dialog" marker. Header controls remain clickable inside the drag region.
- Validation (`onValidate`) keeps the window open and shows the localized
  problem near the action; rejected writes must not create an undo step.
- Destructive actions confirm first with object name, owner/home and
  consequence; confirmations revalidate the stable target id before mutating.
- View-only mode (`store.readOnly`) disables mutating controls with a named
  reason; navigation/view controls (filters, search, help tips, trace) remain
  usable where explicitly allowed. Closed project closes project dialogs.
- Store writes are single mutations (one undo step where undo is in scope);
  page delete, document import, source replacement and document import stay
  explicit/non-undoable/checkpointed. Sources and referenced drawings are
  never modified or overwritten; save writes are conditional on the loaded
  version.
- All visible text, labels, placeholders and tooltips go through `t()` (sv/en).
  Toasts report success/warning/failed outcomes; inline alerts use `role=alert`
  or `role=status` (live regions). Hidden items/ancestors stay non-rendered,
  non-hit-testable and non-exported; locked items stay visible/exportable but
  are not editable/deletable.
- Legacy chrome today: `.modal` (`modal-wide` 720, compact ~468, workspace
  1320/1080, `.modal-header`, `.modal-close` 26 px, `.modal-body`,
  `.modal-footer`). No `.dlg`/`.d-*` primitives exist yet; `dialogHost` builds
  the legacy shell and `.modal` controls. Shared V5 work is additive and must
  keep these tests and surfaces green.

## Pair-by-pair inventory (40 pairs + reference)

### 01 · Workspaces and library

- **1.0 Hantera verktygslådan (reference, 1320×700):** five tabs (Bibliotek,
  Importera & exportera, Projektpaket, Lagring, Hjälp), reference gallery,
  selection/bulk actions, search/filter, import/export and package previews,
  local set selection, storage cleanup confirmations, undo/toasts, empty and
  view-only states, movable dialog. **Keep width and functionality unchanged.**
  Mockup is a static reference; runtime manager covers more states and
  nested set/group/transfer/reorder dialogs.
  **Phase 7 L1 (#670) shell/tabs update:** the manager shell now renders the
  V5 `.dlg.a-workspace.h-workspace` 1320×700 window with compact header
  (toolbox tile, title/subtitle, 28 px close), `.dlg-tabs`/`.dlg-tab` top tabs
  with role=tablist/tab/tabpanel wiring, 14 px icons, library set-count pill,
  roving Arrow/Home/End focus and a flush body; footer keeps only the real
  Import set and Close actions. Library panes, secondary panel restyling,
  manager subdialogs, legacy CSS removal, guides and screenshots remain
  L2–L4; full phase 7 V5 parity is not claimed in L1.
  **Phase 7 L2 (#670) library workspace structure:** the three-pane library
  now uses the shared V5 `.ws-layout` (264 px rail, fluid main, 300 px
  inspector) with `.ws-rail`/`.ws-tree` sidebar, `.ws-set`/`.ws-set-icon`
  and `.ws-child` rows, `.ws-hero` header and `.ws-toolbar` row. Sidebar keeps
  both home headings/add controls, set/subgroup counts, active/parent states,
  collapse/expand, group/set context menus, drag grips and drop targets; hero
  and toolbar use `.d-btn`/`.d-iconbtn`/`.d-search`/`.d-select`/`.d-kbd`/`.d-seg`
  primitives and preserve all actions, labels, aria/title, `/` search focus,
  type/favourites filters, gallery/table view switch, sort, selection,
  drag/drop and native file drops, bulk actions, inspector quick actions,
  empty/no-results/no-sets states and read-only rules. Existing `.mgr-*`
  selectors remain for other panes, scripts and drag/drop. **Baseline gap:**
  the static mockup simplifies the rail to one add action, the type filter to
  pill buttons and the hero to two actions; the real manager keeps both
  per-home add controls, the footer New set/Import actions, the accessible type
  select, favourites toggle and Edit/overflow set actions instead of phantom
  controls. Gallery cards, table rows, group sections, empty/no-results/no-sets,
  bulk bar, inspector, secondary panels, manager subdialogs, legacy CSS removal,
  guides and screenshots remain L3–L4; full phase 7 V5 parity is not claimed in
  L2.
  **Phase 7 L3a (#670) gallery, table, group and state surfaces:** inventory
  cards use `.ws-card`/`.ws-preview`/`.ws-card-body`, `.d-pill` type badges,
  `.d-iconbtn` overflow/favourite controls and V5 selection/focus/hover/radius
  tokens; the table view uses `.d-table-wrap`/`.d-table`, `.d-thumb`, `scope`
  column headers, V5 row/group/selection/checkbox/action/footer styling and
  keeps sorting, checkbox/shift-range selection, Enter/Space/context-menu,
  drag/drop and native file-drop hooks. Group headers/sections, collapsed and
  empty subgroup drops, counts, empty-set dropzone/actions/limits/group chips,
  no-results and no-sets states use `.d-empty`/`.d-empty-icon`/`.d-btn`/
  `.d-pill` primitives and tokens while keeping every real action, aria/title,
  read-only rule and `.mgr-*` hook used by drag/drop, scripts and tests.
  **Baseline gap:** the static mockup shows a simplified gallery without
  selection checkboxes, overflow menus, group headers/sections, table view,
  empty-group drop targets or the empty/no-results/no-sets states; the real
  manager keeps all of them instead of phantom mockup-only controls. L4-owned
  secondary-panel simple tables, the shared table wrapper and home badge remain
  on their prior styles; only the Library gallery, table and states were
  restyled in L3a.
  **Phase 7 L3b (#670) bulk bar and inspector surfaces:** the multi-select bulk
  bar uses V5 `.d-pill` count summary, `.d-btn is-small` / `.is-danger` actions,
  `.d-select` subgroup picker and `.d-iconbtn` clear trigger on
  `--dialog-panel`, preserving every action, label, disabled/read-only rule,
  selection clearing and `.mgr-bulk-*` hook. The inspector adopts the shared V5
  `.ws-inspector`/`.ws-insp-head`/`.ws-insp-body`/`.ws-insp-actions` frame,
  `.ws-insp-preview` preview, `.ws-meta-row` metadata, `.d-pill` type/mode/home
  badges, `.d-tag` tags, `.d-card` saved/home cards, `.d-notice is-warn` origin
  card, `.d-empty` no-set state and `.d-btn` quick/destructive actions across
  tool, set, multi-selection and no-selection states; every existing action,
  overflow/menu trigger, dialog/confirmation entry, focus return, aria/title,
  `.mgr-*` behaviour hook and read-only rule is preserved, including the real
  five-action tool grid, lead-row multi list and set quick actions beyond the
  mockup's four footer buttons. **Baseline gap:** the static mockup pair 1.0
  shows only one selected-tool inspector with a simplified metadata list and
  four footer actions, not the bulk bar, multi-selection list, set overview,
  saved-home/origin cards, subgroup metadata select, tag editing, warnings,
  overflow menu or no-set state; the real manager keeps all of them instead of
  phantom mockup-only controls. L4-owned secondary panels (Storage, Import &
  export, Project package, Help), manager subdialogs/forms, obsolete legacy
  CSS removal, guides and screenshots remain for L4; full phase 7 V5 parity is
  not claimed.
  **Phase 7 L4a (#670) Import & export, Project package and exchange/package
  flows:** the Import & export and Project package panels use V5
  `.d-head-row`/`.d-section-title`/`.d-lead`/`.d-split`/`.d-card`/`.d-card-head`/
  `.d-card-pad`/`.d-table-wrap`/`.d-table`/`.d-seg`/`.d-btn`/`.d-notice`/
  `.d-empty` primitives and dialog tokens with scoped panel overrides; Storage
  and Help moved to V5 in L4b below. Import & export preserves the
  `.mgr-dropzone` button, drag/drop and native file-drop routing, 20 MB cap and
  rejection messages, target-home segmented selector with project disabled on a
  read-only project and its hint, conflict notice, every set's home/tool/
  subgroup/size row and per-set export action, empty state and export note.
  Project package preserves always-included project sets, optional local sets
  with real tool/subgroup counts and sizes, no selection state or fake
  checkboxes, the truthful **Create project package…** action only when a
  project is open on desktop with the host bound, the missing project/desktop/
  menu-path guidance notice and empty states. `flows.ts` exports, import preview
  and package recipient prompts now render V5 `.dlg` windows through
  `ui/flowDialogs.ts` (`a-std` previews, `a-form` recipient prompt) while
  preserving source/target/conflict fields, target notice updates, checksum/
  resource/template-reference notices, action values/labels, Escape, stacking
  and focus return. **Baseline gap:** the mockup omits the per-set export table,
  import target selector and conflict choice, checksum-failure/skipped-reference
  states, read-only package guidance and empty states; the real manager keeps
  all of them instead of phantom controls. L4c and L4d closed out the legacy
  cleanup, guides and screenshots (below).
  **Phase 7 L4b (#670) Storage, Help and update-copy flow:** the Storage tab
  uses V5 `.d-head-row`/`.d-section-title`/`.d-lead`, a backend `.d-pill`
  carrying `data-storage`, `.d-notice` warnings/errors/migration notices, three
  `.d-kpi` budget cards with `.d-progress` bars, a `.d-table-wrap`/`.d-table`
  set-size table with scoped headers/home badges and a `.d-empty` no-sets state,
  and a `.d-notice` unused-resource summary with V5 cleanup actions. Every real
  count/budget/error/migration state, row sorting, async thumbnail stats,
  `.storage-grid`/`.mgr-*`/`toolchest-storage-*` hooks and explicit V5
  confirmations (localized subtitle, solid-danger final confirm, cancel/no write,
  one cleanup controller call and refresh) are preserved. The Help tab uses a V5
  head row + `.d-card` structure diagram, six `.d-card` explanatory cards with
  `.d-card-head`/`.d-copy`/lists, a `.d-card` shortcut section with `.d-kbd-row`/
  `.d-kbd` rows and a `.d-notice` alternative-path note; all localized copy,
  six explanatory cards, 5 keycaps + click alternative, focusable tab-order
  pane, ARIA diagram group and non-modal keyboard/Escape behavior remain.
  `ui/menus.ts` `updateCopyFlow` (the only live manager flow still on legacy
  `showModal`) now renders `.dlg.a-form` through `openDlg` with `.d-card`/
  `.d-mini-list` diff groups, `.d-notice` no-diff/meta notices and V5
  cancel/apply actions; id/name diffing, template-ref skipping, cloned groups/
  tools, metadata replace semantics, `withHomeSets` target revalidation, toasts,
  unchanged original and no write on cancel/Close are preserved. **Baseline
  gap:** the mockup Storage is a static three-row status card and its Help
  chapter list omits the real manager's live budgets/resource warning states,
  six explanatory cards, six shortcut rows and update-copy preview; the real
  manager keeps all real facts/actions and adds no phantom controls or i18n keys.
  **Phase 7 L4c (#670) legacy cleanup, guides and screenshots:** removed the
  legacy `.modal-workspace` option, workspace size constants/helper,
  `dialogWorkspace.css` and the legacy workspace shell branch after grep proof;
  the manager is solely the shared `.dlg.a-workspace.h-workspace` window, and
  the manager drag/drop and native-drop bridges now locate that `.dlg` host
  (previously `.modal`, which left production manager drops without their
  dialog host). **Phase 7 L4d (#670) dead-CSS cleanup and close-out:** removed
  the remaining grep-proven dead manager/dialog/raw-SVG selectors
  (`.d-swatch-row`, `.d-tree-cell`, `.d-seg-form`, `.d-preflight-row-detail`,
  `.d-preflight-actions`, `.d-preview-frame`, `.toolchest-manager-tabs`,
  `.toolchest-manager-row`, `.toolchest-manager-set`,
  `.toolchest-manager-actions`, `.mgr-table-simple:not(.d-table)`,
  `.mgr-table:not(.d-table)`, `.mgr-secondary-intro`, `.mgr-intro-ic`,
  `.mgr-simple-note`, `.mgr-note-ic`, `.mgr-storage-info-ic`,
  `.mgr-table th.mgr-col-actions`, `.toolchest-raw-file-list`,
  `.toolchest-raw-warning-list`, `.toolchest-raw-preview-placeholder`) only
  after grep proof; live `.mgr-*`,
  `.ws-*`, `.storage-*`, `.help-*`, `data-*`, `.toolchest-manager-list` and
  legacy `.modal` surfaces remain. User guide en/sv describes the workspace
  shell, Import & export, Project package, Storage and Help surfaces; added and
  recaptured the Manage Tool Chest screenshot en/sv with the manifest;
  architecture, README, dialog guidelines and this record updated. **Known
  gaps:** `ui/storagePanel.ts` still exports/tested code with no production
  caller pending a separate decision; P3 follow-ups are tracked in #659; legacy
  `.modal` remains the compatibility fallback for non-inventory surfaces. The
  pair 1.0 reference is complete on V5; **Docs impact:** none deferred.
- **1.1 Mängd (1080×700, 6 lenses):** `takeoffDialog` + `dialogHost`
  (`extraWide`, `.takeoff-dialog-modal`); lenses Översikt, Objekt, Fält,
  Schema, Nyckeltal, Beställning. Overview renders summary cards (built-in +
  custom), KPI order figures with click-through trace, outside-takeoff notice
  and deep links to objects/cards/order/space register. Objects/fields/tables/
  cards reuse `takeoffSettings` builders; Order mounts the shared quantities
  panel with filter/trace/export/legacy order behavior. Read-only banner and
  disabled editing controls with reason; overview live-repaints on store
  change; nested editors stack; closing unmounts quantities. **Baseline gap:**
  mockup Före shows only the overview; all lens content, trace actions,
  filter reset, view-only state and deep-link focus must be preserved. Lens
  switching is interactive and keyboard reachable (active tab state).

### 02 · Settings and category dialogs

- **2.1 Inställningar (target 1000×640, 6 categories):** `preferencesDialog`
  with side categories Allmänt, Arbetsyta, Lager, Stämplar, Data, Diagnostik.
  Allmänt: language, theme, CSV format, tool-chest display name. Arbetsyta:
  panel width summary, expand/reset panels. Lager: measure/draw default colour
  pickers (colour + eyedropper), signal-red preset, reset. Stämplar: global
  preset editor, copy project presets, reset. Data: autosave, backups,
  recovery-card summary/counts/latest/review recovery (opens recovery center
  from prefs)/clear recovery with confirm, recent list with missing-path check,
  remove, clear-recents confirm, live search filter with no-match/clear.
  Diagnostik: local diagnostics section. Repaints in place after preference
  changes; reopening does not stack a second preferences window. **Baseline
  gap:** mockup Före is a static subset; search filtering, confirmations,
  missing-file status, async recovery summary and diagnostics must remain.
- **2.2 Projektinställningar (target 1000×640, 5 categories):** `settingsDialog`
  categories Projekt, Rapport, Mätningar, Visning, Stämplar. Projekt:
  project name (max length, normalize, Enter blur) + storage summary
  (serialized size, image/OCR/item counts, async source-status rows with
  missing/changed warnings, desktop-only/checking states). Rapport: metadata
  fields (report title, facility, client, project number, revision, prepared
  by, date, notes textarea), report logo preview/pick/remove with error toast.
  Mätningar: current-page scale readout (missing/reference/manual/locked),
  length/area units, smart length units, compact area labels, label size range.
  Visning: grid/scale/snap checkboxes, snap tolerance range, link to Mängdning
  – inställningar. Stämplar: project preset editor + load global defaults.
  **Baseline gap:** mockup Före simplifies to project/storage cards; storage
  async refresh, logo ingestion, all measurement/display controls and their
  validation must remain.
- **2.3 Mängdning – inställningar (target 1000×640, 4 top tabs):**
  `takeoffSettings` hub; refuses view-only with toast. Objekt: search, segmented
  Alla/Mätta/Räknade with counts, grouped measured/counted rows, defaults strip,
  add category/count type, inline rename, applicability, delete confirmations
  (with usage consequences), reorder. Fält: measurement/space scopes, field
  lists, field sets with save-as-tool, opens nested Anpassade fält dialog.
  Schema: saved tables, place/edit/duplicate/delete (delete removes placements
  after confirm; blocked `inUse` warning), new table, Spara som mall. Nyckeltal:
  four built-in card visibility switches, Walls/Doors fed-by checkboxes, Rooms/
  Area space-register note, custom card create/edit/delete, help tips, deep-link
  focus. **Baseline gap:** mockup Före shows one tab; all four tabs, search,
  empty/read-only states, confirmations and nested editor return must remain.

### 03 · Create and edit

- **3.1 Nytt mängdschema (720, editor):** name; source Mätningar/Rum och ytor
  (source change resets columns/filters/group/sort/totals); row mode segmented
  Items/Grupperat with note; Columns section (visible count, add-column popover
  with disabled/already-added entries, pointer drag reorder + accessible
  up/down, eye visibility toggle, inline heading rename Enter/Escape, invalid
  field label); Rules section (group-by with "no grouping"; sort rows with
  field/direction/add/remove; totals rows with field/op sum/count/avg/min/max/
  add/remove; unknown stored references stay visible); Filters section (active
  removable chips, multi-selects page/category/count type/item kind/space,
  custom field filters with typed value control and inline validation,
  inapplicable-for-space filters named rather than dropped); live preview
  (first 20 display entries, count, scrollable region, invalid-field warning,
  group rows/totals/foot). Saved/unsaved pill; problem strip with
  "show section" focus action; header Save (text-only, one undo) + overflow
  Duplicate/Delete; delete confirmation strip names placements; save repaints
  in place keeping scroll/focus; right-side preview rail. **Baseline gap:**
  V5 restored `Välj kolumner…`; mockup Före omits drag, visibility, inline
  heading, chips, sort/total rows, problem focus, duplicate/delete, live
  live-error and save-state details. Writes nothing until Save.
- **3.2 Placera mängdschema på ritning (target 540) + row-range variant:**
  placement dialog: page select (display names, defaults current page), width
  mm field with hint and clamp 30..pageWidth-20, "all rows" checkbox (default
  on) disabling start-row/row-limit inputs, range start ≥1 and limit ≥1,
  show header (default on), show totals (default off); validation of width and
  ranges; validates page still exists and range; no writes on cancel; creates
  placement in one mutation and selects/reveals it with toast, or failure
  toast. No project/pages/read-only returns silently/toast. Row-range variant
  (`openRowRangeDialog`): missing schedule note, all-rows + start/limit + header
  + totals, validation, update placement (`updatePlacement`) one undo. Also
  used by create-and-place standard table and table list "Placera". **Baseline
  gap:** mockup Före shows a schema picker and a placement radio pair
  (new/under-existing) that `placement.ts` does not contain; actual fields are
  page/width/all-rows/start/limit/header/totals and the schedule is chosen by
  the caller. Do not drop width/range/header/totals; reconcile Efter cards to
  the real fields (or record an approved mapping).
- **3.3 Anpassade fält (720):** scope selector Mätningar/Utrymmen; field list
  with usage counts, up/down order, edit, delete (confirm naming value count
  when used; target revalidation; toast; rejected delete leaves data); add
  field. Form: label, key (locked while editing, max 80), scope (locked when
  editing), type (Text, Tal, Tal med enhet, Ja/nej, Datum, Lista, Flervalslista;
  type locked once stored values exist), unit/min/max/max length/options rows
  (dynamics per type), default value control validated against type,
  applies-to checkbox group (measurement item kinds/categories/count types or
  space kinds), required checkbox, description; inline errors with first
  invalid focus and summary alert; rejected save creates no undo step. Field
  sets: name, fields checkbox group (empty-field note), description, save/cancel
  with validation; list of sets with field count, edit, "Spara som verktyg"
  (opens save-tool dialog), delete set; add disabled when no fields in scope.
  **Baseline gap:** mockup Före shows a two-tab Fält/Fältuppsättningar layout
  and a static search that the current dialog does not have (current is one
  stacked scroll with scope selector); preserve lock rules, validation, usage
  confirm, set save-as-tool and empty states. Efter tabs are a V5
  reorganization; any search must be wired if added.
- **3.4 Utrymmen (720 register + space form):** search field (matches name,
  number, kind; keeps ancestors in tree), toolbar Nytt utrymme / "Skapa rum från
  rumstext" (disabled read-only/editing/no candidates; toast created/skipped;
  clears search), summary chips (missing-area severity warning, selected
  linkable count, pending room-text count; hidden when empty). Tree rows show
  kind, number, name, derived area value + source badge (missing link pill),
  floor/usage, warnings (area warnings, manual unused, duplicate number,
  measurement count), named Link/Unlink/Edit/Reveal actions and per-row overflow
  move/delete; delete confirmation blocks children and clears links after
  confirm; read-only disables mutations. Space form: name, kind (building/
  floor/room/zone), parent (cycle-safe candidate list), number, floor, usage,
  status, area mode measured/manual + manual area field, page select, custom
  applicable space fields with required markers/invalid errors; validation
  summary and focus; cancel/save. Deep-link reveal clears search, scrolls and
  focuses row edit; closed after reveal-to-drawing. **Baseline gap:** mockup
  Före shows a static table without search/chips/room-text/link/overflow/
  child-block/validation/read-only/delete-confirm; preserve all actual
  behaviors.
- **3.5 Nytt mängdjobb (720 wizard):** step 1 factory/project/local library
  template groups (broken template validation marking), selection radio/cards,
  empty start closes with no writes, project template delete with confirm,
  export template JSON file (toast success/fail), import template JSON under
  new id into local library (invalid/failed issues). Step 2 preview of apply
  plan/conflicts, per-conflict choices, optional custom field/category/count
  type quick-create forms with validation, main-category quantity form (waste
  %, rounding, table width mm), error line; Starta performs one store mutation
  (one undo step); read-only warns and stops. **Baseline gap:** mockup Före
  shows only a simplified step 1/2 with three hard-coded templates; preserve
  imports/exports/deletes, broken markers, conflict choices, custom quick
  create, quantity fields, validation and no-write-until-start.
- **3.6 Spara som mall (540):** name (required, max 120, placeholder); subtitle;
  destination radios Projektet / Den här datorn / Båda (default project);
  optional "Also add as tool in Tool Chest" section with target set selection
  and validation (`toolSetRequired` when selected); export JSON file action
  (requires name; save file + toast success/fail); validate name/tool set;
  confirm replacement separately for project and library when same-name target
  exists (never silent overwrite); project template + project-set ref one undo,
  library local write outside project undo; toasts for added tool/saved/
  replace/fail; errors surfaced. **Baseline gap:** mockup Före shows a name,
  description textarea and a single generic replace checkbox that are not in
  current `saveAsTemplate.ts` (no description field; three destinations, tool
  chest target, JSON export and two replacement confirms exist). L3 must
  preserve the real destinations/tool-section/JSON/replacement paths and may
  add description only if decided/backed by field; V5 placeholder note refers
  to name placeholder, not a new field.
- **3.7 Duplicera sida (540) + bulk Duplicera sidor:** single: note with old/new
  page, page-name input (max 80, default `defaultName`), copy-name checkbox
  (disables name when off), copy-scale checkbox (disabled+title when page has
  no scale), copy-markup checkbox (default off), duplicate note; focus/select
  name on mount; validate action returns null on cancel; options returned.
  Bulk: count/first-last new pages note, same three checkboxes (no name field),
  each copy keeps source name; copy-scale disabled/title when none. **Baseline
  gap:** mockup Före shows copy-scale "1:100", lock/no-scale disabled state,
  bulk variant; preserve validation/focus and no-scale state.
- **3.8 Linjetyper (720) + I/O-skena (railDialog, 720):** line types dialog
  renders every type inline: name (max 80, placeholder), colour picker + text/
  hex + eyedropper (`colorWithEyedropper`), width number 0.3–20 step 0.1,
  dash select solid/dashed, remove (disabled for last row), add defaults
  (`lineName`, #4cc9f0, 2 pt, solid); validate non-empty names; Apply replaces
  line types in one mutation and keeps/selects a valid active line type. Rail
  dialog: preset PLC/DUC buttons reset rows; per-row label (max 20, placeholder),
  legend (max 80), up/down (disabled ends), remove (disabled last), add row;
  show badges checkbox (default on), show legend checkbox (default on); empty
  label validation; Apply updates rail options one undo. **Baseline gap:**
  mockup Före shows search, media-class pill tags, "Lägg till…", selected-row
  model, delete and reset that current line-type dialog does not have (current
  `LineType` has id/name/color/widthPt/style only; no search or media
  classes). Do not drop existing inline editing/eyedropper/Add/remove-last
  rules/lock constraints; any new search/media-class affordance needs a model
  decision, not a cosmetic fake. Rail dialog variant must stay in sync.
- **3.9 Bladfält (720):** `sheetFieldsDialog` loads the page's template document
  and edits actual fields: paper A3/A2 select (change callback),
  Project section: project name textarea (rows 2, resize vertical), project
  logo path, details textarea; Title block: handledBy, card, date, system,
  assignment, page; Revisions grid: 4 rows × bet/rev/date/sign inputs;
  table grid: dynamic rows × `TABLE_COLUMNS` inputs in horizontally scrolling
  1320 px min-width grid; labels from localized template labels; text inputs
  max 500; Apply writes `setSheetFields` one mutation and paper change callback
  if changed with error toast; missing template/document/page guard + unknown
  template warning; Cancel writes nothing. **Baseline gap (major):** mockup
  Före shows only six generic fields (Projekt, Beställare, Ritningsnummer,
  Skala readonly, Datum, Status) and omits the real paper, logo, details,
  title-block, revision grid and 20+ column table grid. L3 must preserve every
  actual field/grid; map Efter Projekt/Blad cards onto the real schema (or
  record an approved reduction only with product decision).
- **3.10 Nytt / redigera verktygsset (540):** name required (max 80, placeholder);
  icon picker radio grid (TOOL_SET_ICONS, aria role radiogroup, tooltip/
  aria-label labels, selected state); colour select none + preset hex colours;
  tags comma input (trim, dedupe, max 12); description textarea (max 500);
  home radios Projektet/Den här datorn only when creating + canChooseHome
  (project disabled when no writable project, hint); edit mode omits home and
  uses "Spara" verb; validation name required; focus name on mount; confirm
  delete set names owner/count/images. **Baseline gap:** mockup Före shows
  icon as select and no tags field; actual has icon picker, tags input and
  conditional home. Preserve tags/icon picker/disabled project/hint/delete
  confirmation; V5 Hem choice cards are intentional transformation of same
  options.
- **3.11 Byt namn på verktyg / Lägg till tagg (540) + underkategori variants:**
  rename tool: single focused name field (max 120), subtitle names set + home,
  validation non-empty, save toast, target revalidation via fresh set/tool;
  add tag: field max 32, placeholder, existing tags note, lowercases/hyphenates
  whitespace, rejects empty/exists/limit 12 with inline validation, outcome
  toast/onDone; group dialogs (new/rename subcategory) use same single/name+
  description form with their own labels/help and validation. **Baseline
  gap:** mockup Före shows placeholder/help hint; actual labels/validation/
  tag normalization/existing tags/limit/exists messaging must remain.
- **3.12 Kopiera eller flytta verktyg (540) + target/group/reorder variants:**
  transfer dialog: title varies copy/move × single/many; subtitle names source
  set/home; target list grouped Projektet/Den här datorn with set icon/colour/
  tool/group count/current-disabled badge, empty-home message; radio selection
  enables primary only when valid target; live note explains copy vs same-home
  move (with undo note for project) vs cross-home copy; conflict note;
  validation target required/same set; primary label changes Copy/Move/Copy
  here; conflict names trigger second conflict-choice dialog (copy/rename
  policy choice); writes copy or same-home move (one undo project) vs cross-
  home copy. Variants: Byt undergrupp / Flytta före use their own small target
  forms (one/two fields, same options); group picker and tool reorder/group
  actions; target revalidation and toasts. **Baseline gap:** mockup Före shows
  new-set/new-group options inline and name field; actual target dialog lists
  existing sets (plus separate conflict dialog), and no inline new-set input;
  preserve grouped homes, disabled current set, dynamic action note, conflict
  choice, target validation and toasts.
- **3.13 Spara som verktyg (540) + image/SVG/raw SVG/result/field-set/update
  variants:** selection save: blocks unsupported/mixed/hidden/etc. before form
  with toast; summary type badge + item/layer counts + kinds; name required;
  set select grouped by home (disabled project group when view-only, new-set
  option); new-set name field; home radios when creating (project disabled);
  both-homes checkbox when creating in writable project; view-only local hint;
  validation name/new-set name; one undo project / confirmed local write;
  view-only refusal. Single selection save/update dialog: type detection
  (measure/count/symbol properties vs copy; image/SVG/raw SVG copy),
  name/set/new-set/home/both, token template insert row, mode radios
  (properties/copy) for supported types, copy hint, update-from-selection
  variant, add-to-set variant, validation/toasts. Image/SVG result dialogs
  list per-file status/messages/close; raw SVG fallback confirmation requires
  renderer availability, lists file, four storage/renderer/limit facts,
  explicit checkbox (disabled until checked in V5), cancel/close during async
  aborts and writes nothing, native rejection keeps dialog open with localized
  reason and no partial data. Field-set save tool dialog (save field set as
  tool: target home/set/new set/name/conflict choices, result). **Baseline
  gap:** mockup Före shows one generic form; actual has per-type variants,
  raw-SVG gating/cancel-during-async, update/add-to-set paths, token template
  and field-set tool save. Preserve all variants and file-result lists.
- **3.14 Importera mängdschema-CSV (720):** file pick (10 MB/row caps),
  blocked modal for tooLarge/tooManyRows/notUtf8/empty/missingHeader/
  groupedSchedule/missingSchedule; dry-run report: summary counts
  total/changed/unchanged/rejected, updates-only/nothing-to-apply notes,
  missing row count, unknown/duplicate/read-only header issues, changed
  preview table capped 100 rows with column headers row/id/field/before/after
  and limited note, rejected sections (unknownId, duplicateId, wrongType,
  invalid values with reasons), rejected reason keys; Apply button disabled
  when nothing to change; Cancel no write; revision check before apply
  (project changed toast, no write); single mutation apply accepted updates
  only; refresh and result toast. **Baseline gap:** mockup Före shows generic
  mapping table and duplicate radio but no file-replacement picker (actual
  picker is before dialog), no blocked states, no 100-row cap/reason lists,
  no revision guard, no disabled apply/no-op states. Preserve all.

### 04 · Import, export and files

- **4.1 Exportera ritning som PDF (720) — shared with Skicka by e-post/Skriv
  ut:** two-column body: Area radios whole/crop; crop note with percentages/
  page/area, Draw/Redraw area + Clear (disabled when no crop), crop triggers
  primary action and closes modal to draw; Pages radios current/all/range with
  range input + inline error; Layers list all layers with colour swatch,
  visible disabled+hidden tag, selected set default visible layers, Choose all/
  Clear buttons, OCG checkbox with note; Content checkboxes labels/calibration/
  legend/annotations (annotations in advanced details); summary aside rows
  for pages, layers selected/total, labels/calibration/legend/OCG/annotations,
  filename (when given) and warning when 0 layers; validation range/page/
  crop-needed/no layers; primary disabled + title reason; Cancel/Export.
  Callers share dialog for PDF export, email and print. **Baseline gap:**
  mockup Före omits calibration labels, annotations/OCG advanced details,
  OCG note, crop redraw/clear disabled state, filename/validation/disabled
  primary, layer swatches/hidden tag and size preview; preserve all. V5
  restored `Rensa` + `Välj alla`/`Rensa` controls.
- **4.2 Paketera projekt (540):** options: intro count; checkboxes quantity
  exports, drawing PDF, source scans (disabled + no-scans note when no TIFs),
  local tool sets list with name/count/size and include checkbox, skipped
  template-refs notice, estimated size line + size warnings (total and large
  local set), desktop-only error/blocked primary, cancel/create. Destination
  dialog: project name, destination path, uncompressed size, exists note;
  actions choose another / extract here (new) / replace folder (danger) /
  open existing (primary) when exists; progress dialog for package job with
  phase, file, progressbar, cancel request disables button/cancelling state,
  close aborts/cancels, outcome discarded/error notices, desktop-only guards.
  Writes only after confirmation. **Baseline gap:** mockup Före is one
  simplified check-list/banner; actual has destination-exists choices, size
  warnings, skipped template refs, progress/cancel and desktop guard. Preserve.
- **4.3 Öppna projektpaket (720):** manifest/package inspection modal lists
  package metadata, project file, sources, exports, checksum status; result
  table per file with kind/size/checksum status; warnings near affected file;
  destination folder note; extract here primary; missing sources/changed
  checksum variants have explicit notices/confirmations and open/extract
  results/errors; package failure messages (invalid/desktop-only/cancelled);
  never modifies existing files before confirmation. **Baseline gap:** mockup
  Före shows simplified manifest card; actual includes checksum mismatch,
  missing sources, package warnings, error states and extraction results;
  preserve all.
- **4.4 Nytt projekt / Lägg till sida (540):** source choice PDF/TIF-ritning,
  Skapa från markering, Driftkortsblad, Blankt blad and (new project only)
  Tomt projekt radio cards; conditional fields template select (sheet modes),
  paper A3/A2, sheet/page name (required non-empty; default
  t("sheet.untitled")); note text per mode; primary label changes choose
  file/choose area/create project/add blank/add sheet; validation name
  required; read-only/closed guards; distinct sheet-flow callers (new project
  import checkbox, project name, etc. live outside this dialog and must stay
  wired). **Baseline gap:** mockup Före lists project name, page name,
  template/paper, import checkbox; actual `sheetSourceDialog` only chooses
  every source + template/paper/name (project creation fields happen in
  downstream flow), and has no import checkbox here. Preserve real dialogue
  contract and all five (new project) / four (add page) modes; reconcile
  mockup Efter accordingly.
- **4.5 Välj sidor / Lägg till sidor (720):** page grid with checkboxes all
  selected initially, per-page labels/aria, lazy thumbnail observer/placeholder
  and missing-preview handling, summary selected/total, select-all/clear
  disabled states, insertion note (new/add after page/start/drop insertAt),
  primary label new project create vs add pages/one page/count and disabled at
  zero, validation no pages; Cancel returns null; onMount primary sync; no
  source modification. **Baseline gap:** mockup Före omits lazy loading/
  placeholder, destination insertion note, validation, disabled states and new
  vs add labels; preserve. V5 restored range row in picker description — no
  actual range input exists yet; if added it must select real pages without
  losing checkboxes/thumbnail/missing state.
- **4.6 Importera sidor från projekt (720):** source-name/file + project
  summary, groups per document with kind/page count, selectable page tiles
  with name/location/itemCount, missing source tiles and "Lokalisera"/relink
  action with locating/busy state and refresh on success, lazy thumbnails/
  missing preview, selected/all/clear disabled sync, destination note,
  missing-selected note, validation selected >0, import count label, cancel;
  no source modification. Import options (categories/layers/custom fields/etc.)
  may be chosen in caller/next step; preserve actual contract. **Baseline gap:**
  mockup Före shows document group buttons and import content checkboxes;
  actual current picker has document sections, not segmented group tabs or
  content checkboxes (those belong to the import plan/preflight flow). Do not
  drop locate/relink missing sources or lazy thumbnails; reconcile Efter
  segmented control as presentation over real document sections.
- **4.7 Förhandsgranskning av import (720):** counts rows (pages/items/
  documents/categories/countTypes/lineTypes/assets); source rows with missing/
  checksum/page-count/per-page selected/importable states; relink + unrelink
  actions for PDF sources (busy disables action buttons; focus restoration by
  document/action), skip/unskip missing-source selected pages with explicit
  button, confirm changed source; notes for skipped pages, warnings, unresolved
  spaces/schedules/custom values; clear-unresolved checkbox + note when
  unresolved; live summary/footer status; primary disabled while blocked;
  Cancel returns false without changes. **Baseline gap:** mockup Före shows
  static source rows/notice/checkbox; actual has per-document actions, async
  busy/focus semantics, skip/unskip, unresolved-clear option, counts and blocked
  states; preserve all.
- **4.8 Byt källritning (540) — TIF source replacement:** replacement dialog
  shows document name, old-page rows with page/local page/name/calibrated/
  scale-locked badges, new-page select per old page (keep superseded or map to
  1..newPageCount), lazily loaded preview thumbnail for mapped page, warnings
  for page count, page size, calibration, locked scale, apply note; Cancel
  returns null (no change); Apply returns mappings only (no file change).
  Missing-source variant and replacement flow error dialogs live in callers;
  source files never modified; page identity stable. **Baseline gap:** mockup
  Före shows two file rows and checksum compare; actual has per-old-page mapping
  selects, keep-superseded default, preview and four warning types. Preserve
  all mappings/warnings; mockup Efter two-file rows can present summary but must
  not drop row-level selects/warnings.

### 05 · Confirm, warn and recover

- **5.1 Bekräfta borttagning (440 prompt):** shared `confirmDialog` with title,
  message, confirm label, danger flag, optional target revalidation by stable
  kind/id/name, Escape/cancel/close; callers include layers/sublayers/groups,
  tool sets (owner/count/images named), tools single/many, subcategories,
  conflicted copies, backups/delete-all, source copies, unused resources,
  discarded view changes, replace open project. Inline builder/table/space
  confirmations are separate strips. **Baseline gap:** mockup Före is one
  static message + button; actual has target revalidation (`revalidateTargetNow`
  warning if target disappeared), optional third action variants (unsaved),
  count/owner/object consequences, cancel/Escape, focus return, double-confirm
  safety. Preserve exact consequence text and count naming; V5 solid-danger
  reserved for final destructive confirmation.
- **5.2 Osparade ändringar (440 prompt, 3 choices):** `unsavedChangesDialog`
  returns save / discard / cancel; message names project; used on close/project
  switch/open. Cancel keeps editing, discard reverts to last saved with local
  recovery possibility, save goes through conditional save/conflict flow.
  Three distinct actions; Escape = cancel; focus handling via dialog stack.
  **Baseline gap:** mockup Före omits recovery note and focus/escape/conflict
  path; preserve three codepaths and never silently discard.
- **5.3 Projektet har ändrats på disken (720) + compare:** `conflictDialog`
  lists target path, current stamp presence/missing message, local and disk
  version summaries (name, pages/items/size, updated/modified timestamps,
  SHA-256 prefix; unknown version message for missing disk summary), five
  actions: save conflicted copy (primary), compare, reload, overwrite (danger),
  cancel; response maps export policies; `compareDialog` shows compare note,
  local/disk summaries, diskError inline error or diff block: summary counts,
  warnings, no-diff message, per-page added/removed/changed rows, changed item
  rows capped 30 with status/page/kind/layer/label and up to 5 field changes
  (before/after), plus "more items" count; read-only Close. No disk writes in
  compare; conflict copy preserves both; overwrite only after explicit choice.
  **Baseline gap:** mockup Före compresses dialog to two banners + radio group;
  actual action set includes reload (not shown in mockup radio), compare
  summary/hash timestamps, missing-disk/invalid-disk states, diff cap and
  detailed diff rows. Preserve all five conflict paths and compare detail;
  Avbryt footer in V5 must keep cancel action.
- **5.4 Återställ arbete (440 prompt):** `recoveryDialog` offers local
  autosave with project name and timestamp, restore primary vs discard ghost;
  restore creates working copy without touching original on disk; hover/close/
  escape semantics ADR 0017; return choice coded by dialog module. **Baseline
  gap:** mockup Före omits consequence of working copy; preserve no-disk-write
  invariant and exact choice values.
- **5.5 Återställningscenter (target 720; actual source has tab bar):** intro,
  budget bar with autosave/checkpoint segments and aria progressbar/tooltips,
  empty state (no entries) with Close only (hidden from Preferences callback);
  how-it-works `details` with autosave/checkpoint/budget notes; source has two
  filter tabs Autosparningar/Kontrollpunkter; grouped by project and app
  instance with version/id, entry radio rows, timestamp/size, state badge
  (current/older etc.), project path/title and stored size; warning for older
  base needing restore confirmation; empty-tab note; restore/delete disabled
  until record selected; actions Close (unless opened from Preferences), Delete
  (danger), Restore (primary); callers confirm deletion/older-base restore.
  **Baseline gap:** mockup Före shows search, type filter, "Rensa äldre…" and
  restore/open-copy per row; current `centerUi.ts` has two tab filters and
  footer actions, no search/clear-older/per-row buttons (actually delete icon
  and restore may be row/footer variants—source specifically uses footer
  actions and tabs). Preserve selected-record requirement, older-base warning,
  budget bar, how-it-works, empty state and fromPreferences no-duplicate-close;
  any search/clear-older affordance needs real model support or explicit
  documented gap.
- **5.6 Säkerhetskopior (720):** empty state (title/note/retention, Close only);
  entries list: total count/bytes, retention note, backup radio rows with
  timestamp/size and origin path/unknown origin, origin warning when restoring
  from different project path, copy note and replace note/unavailable; actions
  Close, Delete (danger), Delete all (danger), optional Replace (if current
  path), Restore as copy (primary); caller performs confirmations/selections;
  every current backup path/warning preserved. **Baseline gap:** mockup Före
  shows per-row Restore/Replace/Delete plus "Visa mapp"; current
  `backupManagerUi.ts` uses radio selection + footer actions (Delete/Delete all/
  Replace/Restore) and has no "Visa mapp" action (it may live in controller/
  tests). Preserve warning, retention, delete-all, empty and replace-only-when-
  available logic; reconcile row vs footer actions without losing commands.
- **5.7 Några ritningar kunde inte hittas (540 form):** restore-link report
  intro with count and optional origin path, list of entries with lazy reason
  text (stale absolute / no link / missing with first candidate), restore note,
  actions Cancel / Locate drawings primary; choices mapped to relink/cancel;
  missing drawing never substituted silently; original/disk untouched until
  explicit locate; restore flow revalidates. **Baseline gap:** mockup Före
  shows generic list and action; actual entries can be many with reasons and
  only a single binary outcome (`relink` opens existing locate flow; no per-row
  button in dialog). Preserve reasons and explicit choice; V5 per-row primary
  mapping must keep one action contract.
- **5.8 Meddelande och varning (440 prompt):** shared `messageDialog(title,
  message, kind)` with info/warning kinds, single OK/Copy text where required;
  used for large attachment, missing sources, checksum changed, package
  checksum mismatch, no email client, email client failed, project cannot be
  saved, save with warnings, no recovery data, project already open elsewhere,
  restored source checksum, desktop-only notices, import/save failures,
  delete source copy errors, etc. Caller-supplied strings; no hardcoded copy;
  info uses accent icon vs warning uses warning icon. **Baseline gap:** mockup
  Före shows warning variant only with body paragraph; actual supports info
  variant, long multi-paragraph messages, clipboard copy when relevant and
  every caller message; preserve granularity/kind selection and OK action.
- **5.9 Använd rå SVG-fallback? (720):** `rawSvgFallbackDialog` requires native
  raw SVG renderer available (otherwise returns rejected code without UI);
  lists candidate file, four facts (stored raw, native renderer, paint, raster/
  PDF max 300 DPI, size limit 2 MiB), consent checkbox (disabled primary until
  checked in V5), Cancel/Convert; on confirm runs `addRawSvgFilesToSet` with
  `svg_inspect_raw` + native preview; native rejection returns localized
  reason and leaves dialog open with no partial data; Cancel/Escape/header
  close during pending aborts before write and stores nothing; file list
  variant covers multiple files with reasons/sizes and affected/unaffected
  status. **Baseline gap:** mockup Före omits checkbox-driven disabled button
  state, async abort/inspection semantics, renderer unavailable early return
  and native rejection; preserve all four facts, consent gate, abort and no
  partial write; multi-file rejection list variant needs controller coverage.
- **5.10 Konfliktkopior (720):** empty state (title/note/Close only); intro
  names project file, explanation/notes (open/compare/delete), total count/bytes,
  radio copy rows with filename/time/size; actions Close, Delete (danger),
  Compare, Open (primary); caller confirms delete naming file/map, Only-copy
  guard, open path action; `confirmDeleteCopy` revalidates stable conflicted
  copy id before deleting; close never deletes; read-only? (no write unless
  delete confirmed). **Baseline gap:** mockup Före shows list rows with "Visa
  i mapp"/"Ta bort" and explanation; current UI has radio list, footer
  delete/compare/open, no per-row folder button (controller likely opens on
  Open); preserve only-copy guard, explicit delete confirm naming file and
  directory, compare/open paths. V5 Efter row actions must map real commands
  without adding dead controls.

### 06 · Help, diagnosis and review

- **6.1 Hjälp (780×600):** five topic tabs (Snabbstart, Arbetsflöden,
  Handbok, Genvägar, Om) with icon+label, active state; sidebar search field;
  dynamic TOC built from rendered markdown headings with active section on
  scroll/link; search results capped 12 with snippets/no-matches empty note;
  markdown content with localized fallback note when English fallback shown;
  anchor links inside content and cross-document markdown links map to topics
  and anchor scroll; image lightbox on click with alt/src; About pane hides
  sidebar/layout class; empty TOC hidden; language change rerenders; scroll
  focus management, close button; no network fetch. **Baseline gap:** mockup
  Före/Efter uses 6 chapter buttons (Kom igång, Mäta och räkna, Lager och
  markeringar, Exportera, Projekt och filer, Genvägar) whereas actual app has
  five topic tabs and renders docs/user-guide markdown; preserve all five
  topics, About pane, search results/TOC/fallback/lightbox/cross-doc behavior.
  V5 chapter rail may be presentation over real topics/TOC, not a replacement
  that drops Om/Arbetsflöden/Snabbstart/Genvägar.
- **6.2 Rapportera ett problem (720):** `reportProblemDialog(diagnostics)`
  shows note, full diagnostics in selectable `<pre>`, copy diagnostics button
  with toast success/failure, issue URL read-only input + aria label, copy link
  button, "Skapa ärende" not currently present in source (V5 adds primary
  open/create issue action + explicit attach-diagnostics checkbox + update/
  regenerate action from the V5 restored-parity note), actions Close; no
  network dependency (URL copied/opened only by user). **Baseline gap:** mockup
  Före omits copy-link/read-only URL input and exact diagnostics text; V5
  restored `Uppdatera` and explicit `Bifoga diagnostiken i ärendet` checkbox
  in mockup. L4 must preserve copy diagnostics, copy link, selectable
  diagnostics and URL field, and must not add silent clipboard/network
  behavior; wire any new checkbox/update/issue action to real logic and i18n.
- **6.3 Projektdiagnostik (target 1000×640, 4 top tabs):** `projectDoctorDialog`
  summary errors/warnings/pages/items, load report warnings/dropped/repaired
  counts, applied repair notice, clean message; issue groups by severity when
  no repairs; repair section filters severity/kind/availability, issue list,
  repair-kind checkboxes with counts, Select all, selection note, preview
  (capped rows), Apply repairs (request + confirm), explicit repair actions;
  sources section with source statuses/state/missing/changed/managed/ref counts,
  listing failure, cleanup notice/trash/folder info, per-source Relink/Copy
  into project actions, orphan copy list with checkboxes and explicit cleanup
  with confirmation (read-only/unavailable shows reason); actions Cancel,
  Export diagnostics, Save repaired, optional Open (danger when errors),
  Open read-only primary (or Save primary); controller reopens after repair,
  never auto-repairs, creates backup before saving repaired copy. **Baseline
  gap:** actual source is a single stacked dialog with sections rather than
  V5 four top tabs (Projekt, Källor, Inläsning, Reparationer); mockup Före
  shows source rows and one confirm. Preserve all filters, preview, repair
  confirmations, source cleanup/relink/copy, no-auto-repair, backup and view-
  only states; V5 tabs are a reorganization requiring hidden-panel content be
  present and reachable.
- **6.4 Jämför med versionen på disk (720):** `compareDialog` read-only summary
  note, local/disk version summaries (name, sizes, pages/items, modified/
  updated timestamps, SHA prefix or unknown), diskError inline error, diff
  summary counts, warnings, no-diff message, per-page diff rows, changed items
  capped 30 with kind/layer/label and up to 5 field before/after changes, more
  items note; only Close action; never writes/changes current project or disk
  file. **Baseline gap:** mockup Före simplifies to two summary columns;
  preserve timestamps/hash/error/caps/diff details and strictly one Close
  action.

## Variants and shared templates checklist

The mockup variant table (lines 913–931) and source callers were checked. L2–L4
must cover:

- **Confirm (5.1):** layer/sublayer/group delete, set delete (owner/set/tool/
  image counts), tool delete single/many, subcategory delete, discard view
  changes, replace open project, backup delete/delete-all, recovery entry/
  clear-all, conflicted copy delete, unused managed copies, source copy delete,
  clear unused assets/thumbnail cache. Inline strips: builder delete + table
  delete + space delete + field delete; target revalidation before mutation.
- **Message (5.8):** large attachment, missing source drawings, checksum
  changed, package checksum mismatch, no email client, email client failed,
  project cannot be saved, save with warnings, no recovery data, project open
  elsewhere, restored source checksum, desktop/offline failures across
  project/import/export/source flows; info vs warning.
- **Text input (3.11):** rename markup, save markup view, rename view, rename
  tool, add tag, new/rename subcategory; single/two-field form with contextual
  subtitle/help and verb-specific confirm.
- **Small pickers (3.2/3.12):** change row range, place next row, change group,
  move before, new/existing group in copy/move; named primary and validation.
- **Tool Chest set (3.10 + 5.1):** first-set create, new set, edit set home
  locked/read-only, delete set confirmation; all fields and tags.
- **Tool Chest tools (3.11/3.12/3.13 + 5.1):** rename, add tag, delete single/
  many, update copy from original, update from selection, add to set; copy/move
  single/many with target/home/group/name/conflict choice; save-as-tool
  selection/image/SVG/raw SVG results and field-set save/apply/conflict.
- **Tool Chest export/storage (4.3/4.2/5.1):** export preview table (name/type/
  mode/changed), import set + conflict, unused image cleanup, thumbnail cleanup,
  local sets in package (skipped template refs warning).
- **Schematics/registers:** I/O rail dialog (presets/rows/badges/legend), bulk
  duplicate pages, new project vs add page (4.4), rename drawing view.
- **Import/export/files (4.1/4.3/3.2):** share by email, print, open package
  missing sources/changed checksum, change file in place/export flows.
- **Diagnosis/review (6.3/4.3/3.2/3.11):** load report, explicit repairs,
  repair preview, calibration/manual scale small forms, depth/password text
  prompts; preserve existing validation and disabled states.

## Baseline gaps and required resolutions

1. **Static mockup omissions:** the mockup Före column regularly omits runtime
   states (read-only/disabled reasons, empty/loading/error, validation focus,
   confirmations, target revalidation, undo/toast consequences, lazy thumbnails,
   async jobs, bounded previews/caps, focus return/Escape). These are baseline
   requirements even when not drawn; stage 2 must verify them.
2. **Mockup/source mismatches:** 3.2 (schema picker/placement radio vs actual
   width/range/header/totals), 3.3 (tabs/search vs actual scope selector +
   stacked form), 3.8 (search/media classes/selected row vs actual inline list
   and no media-class model), 3.9 (six simplified fields vs real template-field
   schema incl. paper/logo/revisions/table grid), 3.10 (icon select/no tags vs
   actual icon picker/tags), 3.12 (new-set/new-group inline vs grouped
   existing-set list + conflict dialog), 3.13 (generic form vs per-type/raw SVG/
   result/field-set variants), 4.4 (extra project fields/import checkbox vs
   source-choice contract), 4.6 (segmented document tabs/content checkboxes vs
   actual document groups/locate), 5.5/5.6 (row buttons/search vs radio+footer
   actions and switchable tabs), 6.1 (six chapters vs five topics + markdown
   TOC), 6.2 (Update/attach checkbox vs actual copy/link/URL actions),
   6.3 (four tabs vs stacked sections). L3/L4 must preserve actual controls and
   behavior; where V5 reorganises them, map every real control into the new
   layout or record an approved change with rationale. Do not implement phantom
   mockup controls at the cost of real fields or add unbacked product behavior.
3. **Known intentional V5 transformations (from issue #649):** Bladfält scale
   is read-only in both columns and shown as derived row; conflict dialog keeps
   Avbryt in footer with same three paths (conflicted copy, overwrite, cancel);
   Tool Chest set/transfer/save-as-tool Hem becomes two choice cards with the
   same options instead of a select; `.d-search` fields are visual in the
   static mockup and must be wired to real filtering/search in implementation;
   V5 restored `Välj kolumner…` (Nytt mängdschema), `Rensa` + `Välj alla`/`Rensa`
   (Exportera PDF), `Uppdatera` + explicit `Bifoga diagnostiken i ärendet`
   checkbox (Rapportera ett problem), `Sök linjetyp` + `Färgkod` (Linjetyper),
   and description placeholders (Spara som mall / Nytt verktygsset). Confirm any
   newly implied behavior against source before claiming parity.
4. **Shared layer gaps (L1 scope):** existing semantic tokens cover
   `--dialog-*` fixed dark ramp, accent/danger/warn/success text and washes,
   `--scrollbar*`, `--hover-soft`/`--hover-strong`, `--shadow-pop`, but V5 CSS
   uses explicit head gradient, shell/popover shadows, accent/warn/danger/
   success lines, local line, hover washes and status inks. Add these as
   semantic theme roles through the theme contract/tests (no component palette
   literals; all dark themes share fixed values; light themes including Light
   Green get tuned values). Radii contract: shell 6, large/card 5, control 4,
   small 3, pills 999. Compact header 7×14 padding, 30 px icon tile/18 px
   glyph, 15 px title, 10.5 px sentence-case subtitle, 28 px close; top tabs
   for 2–4 sections, side rail (216 px) for 5+ categories and Help chapters;
   footer actions only; primary button tinted accent surface + accent border +
   light text (not solid fill); solid danger only final destructive confirm;
   focus-visible 2 px accent + 1 px offset; reduced-motion support; coarse
   pointer ≥44 px targets (24 px min controls otherwise); fixed heights 700 for
   workspaces/settings/diagnostics? target contract: Mängd 1080×700, Tool Chest
   1320×700 reference, settings/diagnostics 1000×640, Help 1000×700 (enlarged
   from the L4 780×600 size in follow-up phase 5 #666), standard
   720 / form 540 / prompt 440 (`a-std-wide` 780). Existing `.modal` dialogs
   and tests must stay green; add `.dlg`/`.d-*` shared primitives additively.
5. **Docs drift:** `docs/dialog-guidelines.md` currently records legacy values
   (16/14/10/7 px radii, solid accent primary, obsolete sizes/icon 38 px,
   `--dialog-side`/`--dialog-local` as "proposed"). Reconcile to V5 in L1 and
   update source map (`docs/architecture.md`, README) for any new shared module/
   stylesheet; user-guide prose and screenshots for migrated dialogs are
   deferred to L4 with a recorded docs-impact note.

## Stage 2 evidence checklist (L2–L4)

For each pair/variant record: all baseline fields/options/buttons/row actions/
filters/lists/statuses preserved (or approved intentional change + rationale);
V5 design moments from issue #649 (compact header, top tabs/rail, keyboard
focus, radii tokens, primary treatment, cards/tables/pills/notices, footer-only
actions, fixed dark palette + Light Green light mode, hover/pressed/disabled/
focus-visible/reduced-motion, no overflow/clipping); functional invariants
(no source modification, hidden/locked rules, stable IDs, one undo step, conditional
saves/conflicts, i18n); browser/visual/a11y/touch-target/ui-scale/verify evidence
line in the handover/PR; `npm run check:local`, `check:affected` and applicable
full/browser checks. L1 records the baseline before code; L2–L4 record the
post-implementation matrix against this file and the V5 Efter column.

## Stage 2 post-implementation matrix — L2 (#649)

**Status:** L2 implementation recorded 2026-12-22 · branch
`feat/dialog-design-l2` (independent review findings fixed in the follow-up
commit; Meta tier because `scripts/` and `tests/**` changed). Shared additive
delta used by L2: optional `onSelect`/`onSectionSelect` navigation callback,
optional `sideLabel` for side-rail group headings, `setCount` for live count
pills, the V5 icon paths used by the four windows, and scoped V5 control fixes
in the shared dialog stylesheets. No schema, save, page, source or undo model
behavior changed.

| Pair | V5 surface | Preserved baseline and intentional transformation | Evidence |
| --- | --- | --- | --- |
| 1.1 Mängd | `.takeoff-dialog-window` = `.dlg.a-workspace.a-1080.h-workspace`, six top tabs (`Overview`, `Objects`, `Fields`, `Tables`, `Key figures`, `Order`) with ARIA tablist/tabpanel, roving arrow/Home/End focus and footer Close | All six lenses, overview live cards/KPIs, outside-takeoff notice and Show action, deep-link focus, read-only banner/disabled controls, trace region, lens switching and nested editor stack preserved. The Objects lens renders the shared V5 canonical six-column table with `Object`, `Type`, `Unit`, `Standard`, `Used by` and `Actions`, compact edit rows opened by **Edit** and overflow actions; deep links open the edit row and focus its name or waste override. Shared summary-card and quantity components still emit legacy control classes; inside the Mängd window `takeoffDialog.css` maps them to V5 tokens, radii and the 15 px checkbox contract, with no `.modal` shell DOM. | `takeoffDialog.test.ts`, `takeoffTrace.test.ts`, `customSummaryCards.test.ts`, `helpTip.test.ts`, `dialogL2Parity.test.ts`, `dialogCssContract.test.ts`; browser smoke/a11y/touch/ui-scale/verify evidence below |
| 2.1 Inställningar | `.preferences-window` = `.dlg.a-settings.h-settings`, six-category vertical side rail (`.d-side-rail` with `.d-side-label` + `.d-side-nav` tablist) and footer Close | General language/theme/CSV/display name; Workspace summary/expand/reset; Layers colour defaults/eyedropper/reset; Stamps editor/copy/reset; Data autosave switches/interval segment and recovery/backups/recent search/confirmations/live repaint; Diagnostics preserved. Repainting in place and replacing rather than stacking a reopened Preferences window kept intact. Coarse pointers give the two switches a 44×44 hit box around the 40×24 track and 44×44 interval buttons; diagnostics check rows carry `.d-check`. | `dialogL2Parity.test.ts`, `dialogCssContract.test.ts`, `dialogPresentation.test.ts`; browser `test:ui`, `test:a11y`, `test:touch-targets`, `test:ui-scale`, `verify-dialog-l2.mjs` |
| 2.2 Projektinställningar | `.project-settings-window` = `.dlg.a-settings.h-settings`, five-category vertical side rail (`.d-side-label` `Projektet`/`The project`) and footer Close | Project name/storage/async source status; report metadata/logo; measurement scale/units/labels; display grid/scale/snap plus link to Takeoff settings; stamps presets preserved as V5 cards/fields/notices. Display, measurements and labels check rows now render 15×15 px token-accent `.d-check` controls with focus-visible and disabled states. | `dialogL2Parity.test.ts`, `dialogCssContract.test.ts`; browser `test:ui`, `test:a11y`, `test:touch-targets`, `test:ui-scale`, `verify-dialog-l2.mjs` |
| 2.3 Mängdning – inställningar | `.takeoff-settings-window` = `.dlg.a-settings.h-settings`, four top tabs with live count pills and footer Close | Objects search/filter/defaults with a V5 grouped table (`Object`, `Type`, `Unit`, `Standard`, `Used by`, `Actions`), compact edit rows opened by **Edit** (inline rename, waste/rounding overrides, glyph picker) and overflow actions (order up/down for measured objects, delete) with semantic `td` name cells; the add row hides after a successful add and **New object** reopens it; Fields scopes/lists/sets/nested editor; Tables list/place/edit/duplicate/delete/save-as-template; Key figures cards/fed-by/custom cards/help; view-only refusal, inline confirmations and nested editor repaint preserved. Tab counts derive from `tabCounts(project)` on every render and subscribe to project changes, including nested edits and undo/redo; check rows use the V5 checkbox contract. | `takeoffSettingsUi.test.ts`, `scheduleStandardTable.test.ts`, `summaryCardsSettings.test.ts`, `customSummaryCards.test.ts`, `helpTip.test.ts`, `dialogL2Parity.test.ts`, `dialogCssContract.test.ts`; browser smoke/a11y/touch/ui-scale/verify evidence below |

### L2 verification evidence

- Review follow-ups: Takeoff-settings counts update live from project data and
  revert on undo/redo; Preferences → Data coarse targets are 44×44 and the
  touch-target harness now visits Data and asserts the two switches plus three
  interval buttons; `dialogCheckRow()` emits `.d-row`/`.d-check` V5 check
  rows (15 px, token accent, focus-visible, disabled); unused `settingsLayout`
  helper exports were removed; Objects search sizing moved to the `.d-search`
  wrapper; Preferences and Project settings side rails render their
  `.d-side-label` headings.
- Focused suites: `npx vitest run tests/dialogL2Parity.test.ts
  tests/dialogCssContract.test.ts tests/dialogV5Shell.test.ts
  tests/takeoffDialog.test.ts tests/takeoffSettingsUi.test.ts
  tests/dialogDesignLanguage.test.ts tests/takeoffTrace.test.ts
  tests/customSummaryCards.test.ts tests/summaryCardsSettings.test.ts
  tests/helpTip.test.ts tests/scheduleStandardTable.test.ts
  tests/settingsCommands.test.ts tests/appPreferences.test.ts
  tests/dialogPresentation.test.ts tests/theme.test.ts` (15 files, 186 tests)
  pass; full unit suite `npm test -- --run` (331 files, 3970 tests) and
  `npm run test:robustness` (120 tests) pass.
- Browser and visual gates: `npm run test:ui` (smoke, 83.0 s), `npm run
  test:a11y` (7 palettes × 31 surfaces plus 5 Swedish checks = 222 checks; 0
  serious/critical), `npm run test:touch-targets` (958 controls across 31
  surfaces, including Preferences → Data and the 44 px coarse assertions),
  `npm run test:ui-scale` (100/150/200 %), `npm run test:visual` (7 screens)
  and `npm run test:docs-capture` (42 screenshot dry run) pass.
- L2 browser verify: `node scripts/verify-dialog-l2.mjs` exercised
  Preferences (including Data), Project settings, Takeoff settings and Mängd
  in Steel dark and Light Green at 100/150/200 % viewports. Every window
  stayed inside the viewport with no body overflow, one active tab/panel, four
  numeric hub count pills, 15×15 px checkboxes whose computed accent matched
  the dark (`rgb(207, 226, 246)`) and Light Green (`rgb(6, 91, 72)`) tokens,
  and two Data switches plus three interval buttons per viewport.
- Gates: `npm run check:local` 18/18, `npm run check:affected` 16/16, `npm run
  check:full` 34/34 (coverage 331 files/3970 tests, dependency audit 0
  unaccepted, performance budget passed, browser/a11y/touch/ui-scale/visual,
  Rust 226 tests); `node scripts/reliability-checklist.mjs --base origin/main`
  reports only the covered `ui-dialog-theme` and `agent-workflow-gates` rows.
- Machine-readable evidence lines (also in the head commit message):
  `- command: node scripts/verify-dialog-l2.mjs | exit: 0 | artifact: none`,
  `- command: npm run check:local | exit: 0 | artifact: none`,
  `- command: npm run check:affected | exit: 0 | artifact: none`,
  `- command: npm run check:full | exit: 0 | artifact: none`,
  `- command: npm run test:a11y | exit: 0 | artifact: none`,
  `- command: npm run test:touch-targets | exit: 0 | artifact: none`,
  `- command: npm run test:ui-scale | exit: 0 | artifact: none`,
  `- command: npm run test:visual | exit: 0 | artifact: none`.
- The four migrated roots use no `.modal` DOM and keep the footer Close action;
  the L2 parity suite asserts their V5 archetype/height classes, ARIA
  tablist/tabpanel wiring and roving arrow/Home/End focus. User-guide prose and
  screenshot recapture for these dialogs remain deferred to L4
  (`Docs impact: deferred — user-guide prose and screenshots owned by L4`), and
  `npm run test:visual` passes without changing baselines.

## Stage 2 post-implementation matrix — L3 (#649)

**Status:** L3 implementation recorded 2026-12-22 · branch
`feat/dialog-design-l3` · base `origin/main` `ce3538db` (L1+L2 merged). Shared
additive delta used by L3: `v5Controls.ts` (stack/card/button/icon button/input/
textarea/select/field/error slot/check) and `v5Choices.ts` (choice and radio
cards, segmented control, wired search, notice, pill, tag, empty state) exported
from `src/features/dialogHost/index.ts`; `surface.ts` renders `.d-error` for V5
validation while `.form-error` remains legacy-only; `dialogL3.css`,
`dialogL3Pieces.css` and the final `dialogL3Compat.css` compatibility layer are
imported after all dialog and legacy feature stylesheets in `src/main.ts` (only
`themes/chrome.css`, `status.css`, `perfMonitor.css` and `responsive.css` load
later); new localized keys (en/sv) cover fields/line-type search, duplicate
page, the derived sheet scale row and source-replacement aria labels. `v5Field`
keeps controls that already carry an `aria-label` on a single naming mechanism
(visible `.d-label` text is not a second `<label for>`), keeping axe
`form-field-multiple-labels` clean.
Review fixes restore the fields split list/editor with live count pill and tab
badge refresh, the duplicate-page note/name/options-card/info-note order and
bulk copy-name checkbox, folder/monitor/file/clipboard/layout icons on home and
source choices (and the wizard home pill), `role="alert"` on field-set blocker
notices, localized Bladfält revision/table aria labels, and remove legacy
stylesheet overrides of V5 primitives (`fields.css`, `spaces.css`, `schedules.css`,
`scheduleBuilder.css`, `takeoffTemplates.css`, `projectImport.css`,
`pageModel.css`, `toolChest*.css`) while keeping needed compatibility layout
tokenized in `dialogL3.css`/`dialogL3Pieces.css`/`dialogL3Compat.css`. The
delta-review audit of removed selectors restored `.mgr-set-icon` base geometry
(inline grid, centered, 28×28, tokenized border/radius/background; storage table
25px override retained), gives accepted SVG/raw previews the V5
`.d-result-preview` frame with the 36px image cap, and restores emitted legacy
spacing/geometry hooks for the spaces search wrapper, field card heading,
builder save-state pill and selection-save summary; focused CSS/DOM contract
tests guard both regressions. No schema (34 frozen), save, page, source or undo
model behavior changed. **Docs impact: deferred — user-guide prose and
screenshots for migrated dialogs are owned by L4.**

| Pair | V5 surface | Preserved baseline and intentional transformation | Evidence |
| --- | --- | --- | --- |
| 3.1 Nytt mängdschema | `.schedules-builder-window` = `.dlg.a-std` 720, split controls + sticky preview rail, header Save primary/overflow menu and save-state pill | Source switch resetting columns/filters/group/sort/totals, `Välj kolumner…` columns popover with disabled/already-added entries, drag + accessible up/down, eye visibility, inline heading rename, Rule/Filter editors, custom filter typed values and inline validation, live preview first 20 rows with scroll, problem strip focus, duplicate/delete confirmations, one undo on Save and View-only refusal preserved; no `.modal` DOM. | `schedulesUi.test.ts`, `scheduleBuilderActions.test.ts`, `scheduleStandardTable.test.ts`, `takeoffSettingsUi.test.ts`, `dialogL3FormsParity.test.ts`; browser smoke/a11y/touch/ui-scale/verify |
| 3.2 Placera mängdschema | `.schedules-placement-window` = `.dlg.a-form` 540 for create and row-range variants; `.schedules-placement-all-rows`/header/totals check rows | Page select, width mm field with hint/clamp 30..pageWidth-20, all-rows default on disabling start/limit, range ≥ 1, show header/totals, page/range validation, no write on cancel, one mutation + select/reveal toast, row-range update one undo. Cancel uses the `__cancel__` bypass so it always closes without invoking validation. | `schedulePlacementUi.test.ts`, `schedulePlacement.test.ts`, `dialogL3FormsParity.test.ts`; browser smoke/a11y/touch/ui-scale/verify |
| 3.3 Anpassade fält | `.fields-dialog` = `.dlg.a-std` 720 with two top tabs (`Fields`/`Field sets`), ARIA tablist/tabpanel, a wired `.fields-search`, and a `.d-split.fields-split` list column beside the editor card | Scope selector, usage counts, up/down order, edit, confirmed delete naming value count with target revalidation, add field, all type/unit/options/applies-to/default/required/description rules and inline error focus, field-set save/cancel/usage/save-as-tool/delete, read-only and empty states preserved. New V5 top tabs reorganize the stacked form; the split keeps the V5 list visible while editing, shows a type pill in the form card head, and refreshes both the count pill and tab badges on delete (stale editors close). Search filters labels/keys and shows a localized no-match note. | `fieldsUi.test.ts`, `dialogL3FormsParity.test.ts`, `dialogL3ReviewFixes.test.ts`, `dialogDesignLanguage.test.ts`; browser smoke/a11y/touch/ui-scale/verify |
| 3.4 Utrymmen | `.spaces-window` = `.dlg.a-std` 720 with toolbar Add primary and wrapped `.d-search` search, summary `.d-pill` chips | Search across name/number/kind keeping ancestors, create room from room text guards/toasts, tree rows with derived area/badges/warnings/actions, deep-link reveal, delete confirmation with child block and link clearing, space form parent cycle guard/fields/validation, read-only mutations disabled preserved. | `spacesUi.test.ts`, `dialogL3FormsParity.test.ts`; browser smoke/a11y/touch/verify |
| 3.5 Nytt mängdjobb | `.takeoff-template-wizard-modal` = `.dlg.a-std` 720, `.takeoff-template-card.d-choice` cards, `.takeoff-template-home` pills with folder/monitor icons, and focusable step title | Step 1 template groups/broken markers/selection, empty-start close, confirmed project template delete, JSON export/import with error/issues; Step 2 preview of apply plan/conflicts, per-conflict choices, custom field/category/count-type quick-create forms and validation, main-category fields, single Starta mutation (one undo), read-only stop preserved. | `takeoffTemplateWizard.test.ts`, `takeoffTemplateToolChest.test.ts`, `dialogL3FormsParity.test.ts`; browser a11y/touch/verify |
| 3.6 Spara som mall | `.takeoff-save-template-window` = `.dlg.a-form` 540, three `.d-choice` destination cards with folder/monitor/copy icons and tool-chest `.d-check` section | Name validation/max/placeholder, destination radios Project/computer/both with default, optional add-as-tool with set select/required validation, JSON export file + toasts, separate project/library replacement confirmations, one undo for project template/set ref, errors preserved. No phantom description field was added; V5 placeholder note maps to the existing name input. | `takeoffTemplateToolChest.test.ts`, `takeoffTemplateWizard.test.ts`, `dialogL3FormsParity.test.ts`; browser a11y/touch/verify |
| 3.7 Duplicera sida | `.duplicate-page-window` = `.dlg.a-form` 540, plus `.duplicate-page-window-bulk`; `.d-field` name and `.d-check` options | Single body keeps note → name field → options card (copy-name/scale/markups) → info note; bulk keeps note → options card (including the restored copy-name checkbox) → info note. Note with old/new page, default name focus/select, copy-name disabling name, copy-scale disabled with named tooltip when uncalibrated, copy-markup default off, validation/options/null on cancel, bulk count/first-last note and no name field preserved. No invented scale value is shown. | `dialogL3EditorsParity.test.ts`, `dialogL3ReviewFixes.test.ts`, `dialogPresentation.test.ts`; browser smoke/a11y/touch/verify |
| 3.8 Linjetyper + I/O-skena | `.line-type-dialog-window` and `.rail-dialog-window` = `.dlg.a-std` 720 with `.line-type-search` wired `.d-search` and `.line-type-toolbar` | V5 restores wired search + `Färgkod` colour text/eyedropper; inline names/colour/width 0.3–20/style, add defaults, remove disabled for last row, non-empty validation and one mutation preserving/selecting active line type retained. Rail presets, row labels/legends, up/down, remove-last, add row, badges/legend checks, empty-label validation and one undo preserved. Media-class tags/selected-row model were not invented (no model support). | `dialogL3EditorsParity.test.ts`, `dialogL3FormsParity.test.ts`, `takeoffSettingsUi.test.ts`, `dialogPresentation.test.ts`; browser smoke/a11y/touch/verify |
| 3.9 Bladfält | `.sheet-fields-dialog-window` = `.dlg.a-std` 720 with card sections, revisions 4×4 grid and horizontally scrolling 1320 px table grid; revision/table aria labels resolve localized labels | Paper select callback, project/logo/details, title block, revisions grid, dynamic table grid, 500-char limits, Apply single mutation, missing-template warning and Cancel no-write preserved. **Intentional V5 transformation:** read-only Skala is now a derived `.sheet-fields-scale-row` showing the page calibration ratio or `unit.notCalibrated` with lock icon and `scaleDerived` pill, replacing the mockup's static field. Revision field labels name localized Bet./Rev./Datum/Sign labels and table field labels name the localized column (en/sv), never raw keys or bare column numbers. | `sheetDocument.test.ts`, `sheetTemplate.test.ts`, `dialogL3EditorsParity.test.ts`; browser a11y/touch/verify |
| 3.10 Verktygsset | `.toolchest-set-editor-window` = `.dlg.a-form` 540, `.d-icon-option` radiogrid, `.d-color-swatches`, `.d-choice` home cards with folder/monitor icons | Required name/max, icon radio group labels/selected state, colour presets/custom, trimmed deduped tags max 12, description max 500, home choice cards replacing Hem select for the same Project/computer options (project disabled with hint when unavailable), edit mode hides home and uses Save verb, focus name, delete confirm naming owner/count/images preserved. | `toolChestManager.test.ts`, `toolChestManagerDrop.test.ts`, `toolChestUi.test.ts`, `dialogL3FormsParity.test.ts`; browser a11y/touch/verify |
| 3.11 Verktygsnamn, tagg och underkategori | `.toolchest-rename-tool-window`, `.toolchest-add-tag-window`, `.toolchest-new-group-window`, `.toolchest-rename-group-window` = `.dlg.a-form` 540 | Single/two-field forms with focused name, max lengths, placeholders, tag hyphenation/rejection of empty/existing/limit, existing-tags `d-notice`, fresh target revalidation, localized validation and outcome toasts preserved. | `toolChestManager.test.ts`, `toolChestUi.test.ts`, `dialogPresentation.test.ts`; browser a11y/touch/verify |
| 3.12 Kopiera/flytta verktyg | `.mgr-transfer-window` + `.mgr-transfer-conflict-window`, `.mgr-group-picker-window`, `.mgr-reorder-window`, `.toolchest-set-copy-window` + `.toolchest-set-copy-conflict-window` = `.dlg.a-form` 540 | Grouped homes, `.d-choice` target rows with current-set disabled badge, live copy/move note with undo semantics, target validation, conflict choice dialog, group picker/reorder, set-copy conflict, cross-home copy vs same-home move, project one-undo and toasts preserved. No inline new-set/new-group field was invented beyond the real target options. | `toolChestManager.test.ts`, `toolChestManagerDrop.test.ts`, `toolChestUi.test.ts`, `dialogPresentation.test.ts`; browser a11y/touch/verify |
| 3.13 Spara som verktyg + varianter | `.toolchest-selection-save-dialog`, `.toolchest-save-dialog-window`, `.toolchest-update-tool-window`, `.toolchest-add-to-set-window`, `.toolchest-fieldset-save-dialog`, `.toolchest-fieldset-apply-modal`, `.toolchest-image-results-window`, `.toolchest-svg-results-window` = `.dlg.a-form`/`.dlg.a-std` | Unsupported/mixed/hidden selection guards before form, type badge/summary, set select/new-set home choice cards with folder/monitor icons/both-homes check/token row/mode radios/copy hints, update-from-selection and add-to-set variants, field-set save/apply/conflict (blocker notices keep `role="alert"`), image/SVG per-file result statuses, read-only/local write rules and one undo preserved. Raw SVG fallback confirmation stays legacy `.modal` (pair 5.9, later layer); its result dialog is `.dlg.a-std`. | `toolChestSelectionUi.test.ts`, `toolChestImageUi.test.ts`, `toolChestSvgUi.test.ts`, `toolChestFieldSetUi.test.ts`, `toolChestRawSvgUi.test.ts`, `toolChestManager.test.ts`; browser a11y/touch/verify |
| 3.14 Importera mängdschema-CSV | `.schedules-csv-modal` = `.dlg.a-prompt` 440 for blocked states and `.dlg.a-std` 720 for the dry-run report | File caps/parse errors/blocked states, summary counts, missing-row/unknown/duplicate/read-only issues, bounded 100-row changed preview table, rejected reason sections, Apply disabled when no change, revision guard toast, single mutation accepted updates only, refresh/result toast preserved. No mapping-radio phantom was added. | `schedulesCsvUi.test.ts`, `schedulesCsv.test.ts`; browser a11y/touch/verify |
| 4.1 Exportera ritning som PDF | `.drawing-export-window` = `.dlg.a-std` 720 with `.d-export-layout` and `.d-export-summary`, scoped `dialogL3Files.css` | V5 phase 8 L3 layout: area `.d-choice-grid` cards, always-visible draw/redraw/clear actions, pages `.d-seg` (current/all/range) with range field/error, layers `.d-card`/`.d-layer-row` with live count and hidden pill, content checks plus advanced OCG/annotations, summary rows File/Pages/Area/Layers/options with zero-layer warning and visibility note. All existing crop/area/page/range validation, layer visibility/disabled selection, labels/calibration/legend/OCG/annotations, disabled primary reason and shared email/print callers preserved. | `dialogL3FilesParity.test.ts`, `dialogPresentation.test.ts`, `dialogCssContract.test.ts`, `exportFlows.test.ts`, `pdfExport.test.ts`; browser smoke/a11y/touch/verify |
| 4.2 Paketera projekt | `.package-options-window`, `.package-destination-window`, `.package-progress-window` = `.dlg.a-form` 540; phase 8 L4 adds `.package-contents-card` (`.d-card-head` `Package contents` + `.d-card-pad` rows), `.package-destination-card` (`.d-card-head` `Destination folder` + `.package-destination` path) and `.package-progress-card` (`.d-card-pad` status, `.d-progress`, `.d-progress-file`), with `package.localOnlyNotice` info notice and V5 warn notices for skipped refs/size warnings. Legacy `.package-destination`/`.package-progress*` rules removed from `dialogs.css`; the path style lives in `dialogL3Files.css`. | Options quantity/drawing/scans disabled+note without TIFs, local sets (name/count/size + monitor `This computer` marker and opt-in checkbox) and skipped-refs notice, estimated size/total/large-set warnings, desktop-only blocked primary, Cancel/Create; destination project name/path/exists notice/four choices incl. danger replace; progress bar/file/cancel disables and close abort/discard outcome preserved. **Remaining model gaps:** the mockup's always-included Project file/drawings rows, per-row size totals and file-count/ZIP pills are not separate model options/ estimates and were not invented; the always-included intro and live total estimate remain. | `projectPackageUi.test.ts`, `projectPackage.test.ts`, `dialogL3FilesParity.test.ts`, `dialogCssContract.test.ts`; browser verify-dialog-l3, a11y/touch |
| 4.3 Öppna projektpaket | Open-package flow uses the shared V5 `.package-destination-window` (phase 8 L4 destination card showing project/folder path and uncompressed size) and `.package-progress-window` (progress card) from 4.2; inspection/checksum/invalid/desktop-only results stay on existing dialogHost prompts and toasts | Checksum mismatch/use-current confirmation, invalid/damaged/desktop-only messages, missing-source handling, cancelled job cleanup, extract vs replace vs open-existing destination loop, tool-set recipient follow-up, confirmation before discard/extract and no overwrite before confirmation preserved. **Remaining model gap:** although the controller inspects a manifest, the destination dialog API receives only project name/path/exists/uncompressed size; the mockup's manifest file table, schema/date/checksum pills and per-file status rows were not added without a decided UI flow, so they remain recorded gaps. | `projectPackage.test.ts`, `projectPackageUi.test.ts`, `dialogL3FilesParity.test.ts`, `dialogCssContract.test.ts`; browser verify-dialog-l3, a11y/touch |
| 4.4 Nytt projekt / Lägg till sida | `.sheet-source-window` = `.dlg.a-form` 540, `.source-options` choice cards with file/crop/clipboard/layout/folder icons and `.source-fields` conditional section | New project has five source choices and add-page four; the added **Skapa från markering** choice opens the crop dialog; conditional template/paper/name fields, localized default name, primary label per mode/file/area/blank/sheet, required-name validation, read-only/closed guards and no source write preserved. Project-creation fields remain in their existing callers. | `dialogL3ImportParity.test.ts`, `pageExcerptDialog.test.ts`, `pageExcerptFlows.test.ts`, `schedulesUi.test.ts`, `sheetDocument.test.ts`; browser smoke/a11y/touch/ui-scale/verify |
| 4.5 Välj sidor / Lägg till sidor | `.page-import-window` = `.dlg.a-std` 720 with `.d-thumb-grid`, `.d-thumb-card` checkbox tiles, summary and `Välj alla`/`Rensa` | All-selected initial state, new/add/after/drop insertion notes, lazy thumbnail observer/placeholders/missing preview, selected/total summary, disabled clear/primary states, new-project vs add/one/count primary labels, validation no pages, cancel null and no source modification preserved. No phantom range input was added. | `dialogL3ImportParity.test.ts`, `droppedDrawingImport.test.ts`, `pageFileDrop.test.ts`; browser a11y/touch/verify |
| 4.6 Importera sidor från projekt | `.project-import-window` = `.dlg.a-std` 720, `.d-thumb-grid` page tiles and grouped document sections | Source name/file summary, per-document kind/count groups, page tiles name/location/itemCount, missing-source tiles and Lokalisera/relink busy behavior, lazy thumbnails, select-all/clear sync, destination/missing notes, validation, import count label and cancel preserved. No segmented document tabs/content checkboxes were invented; preflight holds the plan choices. | `dialogL3ImportParity.test.ts`, `projectImportUi.test.ts`, `projectImport.test.ts`; browser a11y/touch/verify |
| 4.7 Förhandsgranskning av import | `.project-import-preflight-window` = `.dlg.a-std` 720 with `.preflight-sources-table` (`.d-table-wrap`/`.d-table`, columns File/Status/Pages/Actions) in `.preflight-sources-section`, live `.preflight-sources-pill`, `.preflight-attention .d-notice.is-warn`, `.d-check` confirmation rows and `.preflight-counts-card .d-card` pills; footer `.preflight-summary .d-footer-note` | V5 phase 8 L3b layout: every real control and behavior preserved: source states missing/checksum/page-count, verified/skipped/confirmed status pills, page counts and page-count-change hint, relink/unrelink with busy disabling and focus restoration, skip/unskip missing pages, Use anyway confirmation, skipped-page/warning/unresolved counts, opt-in Clear unresolved links check with note, live footer status/blocked primary and cancel false. Counts card maps all seven real counts as pills; head pill reflects open attention, resolved deviations or all verified. **Intentional preservation:** primary label stays Import pages (documented and scripted) while footer summary names the count. **Remaining model gaps:** the mockup's checksum hash column, per-row Show/Compare links and "Show what will be created" action have no model support and were not invented. Dead legacy preflight CSS removed with grep proof while live `.preflight-document`/`.preflight-action`/`.preflight-summary` hooks stay. | `projectImportPreflightUi.test.ts`, `projectImportRelink.test.ts`, `projectImportHistory.test.ts`, `dialogCssContract.test.ts`, `dialogDesignLanguage.test.ts`; browser verify-dialog-l3.mjs (preflight 720 px Steel/Light Green 100/150/200 %), project-import-ui/import/a11y/touch/verify |
| 4.8 Byt källritning | `.replace-source-window` = `.dlg.a-form` 540 with `.replace-row` mapping rows, `.d-pill` calibrated/locked badges and lazy previews | Per-old-page select keep-superseded or map 1..new count, default mappings, calibrated/scale-locked/page-count/page-size warnings, lazy preview and aria labels, cancel null no change, apply returning mappings only and never touching sources/stable page ids preserved. | `dialogL3ImportParity.test.ts`, `pageReplacement.test.ts`, `tiffReplaceSource.test.ts`, `robustness/sourceStorage.test.ts`; browser a11y/touch/verify |

### L3 verification evidence

- New focused suites: `tests/dialogL3FormsParity.test.ts` (fields, spaces,
  line types, builder, placement, wizard, save-as-template),
  `tests/dialogL3EditorsParity.test.ts` (rail, Bladfält derived scale row and
  en/sv aria labels, single/bulk duplicate page), `tests/dialogL3FilesParity.test.ts`
  (drawing export, package options/destination/progress),
  `tests/dialogL3ImportParity.test.ts` (source choices with icons, page import,
  project import, source replacement), `tests/dialogL3ReviewFixes.test.ts`
  (fields split editor/count refresh, duplicate page notes/card order/bulk
  copy-name) and `tests/dialogL3CompatAudit.test.ts` (manager set tile geometry,
  storage 25px override, SVG/raw preview frame and removed legacy base geometry)
  share `tests/helpers/dialogL3.ts` (`expectL3Shell`/`expectNoLegacyDom`, button/
  control lookup and cleanup helpers); the parity tests assert focus, footer
  counts and primary states. Existing UI suites were updated for V5 selectors,
  icons, alert blockers, preview frames and shell checks across tool chest,
  import/preflight, schedules, fields, spaces, templates, settings, presentation
  and raw-SVG results; `dialogDesignLanguage.test.ts` includes
  `dialogL3.css`/`dialogL3Pieces.css`/`dialogL3Compat.css` in the source map,
  line-budget/token contract, legacy CSS override and restored base-geometry
  assertions. Full unit suite: 337 files / 3992 tests pass; robustness: 6 files /
  120 tests pass; Rust: 226 tests pass.
- Functional invariants unchanged: schema 34/model/save/page/source code paths
  were not changed; hidden/locked/layer rules, stable `PageId`, zero pages,
  one bulk action = one undo, conditional saves/conflicts and all strings via
  `t()` (en/sv, regenerated `types.generated.ts`) remain covered by their
  existing suites. The placement Cancel value fix ensures validation never
  blocks closing the dialog.
- Browser and visual gates: `npm run test:ui` (smoke, including New project
  choice cards and add-page source fields), `npm run test:a11y` (7 palettes ×
  31 surfaces + 5 Swedish checks, no serious/critical violations),
  `npm run test:touch-targets` (958 controls across 31 surfaces ≥ 24×24 px),
  `npm run test:ui-scale` (100/150/200 %, all dialogs inside viewport, no
  overflow), `npm run test:visual` (7 screens within tolerance, baselines
  unchanged), `npm run test:docs-capture` (42-screenshot dry run) pass; re-run
  unchanged after the review fixes in the candidate commit.
- L3 browser verify: `node scripts/verify-dialog-l3.mjs` exercised 14 L3
  surfaces (builder, placement, custom fields tabs, spaces, template wizard,
  CSV, selection save, drawing export, package options, sheet source, page
  import, project import, preflight, source replacement) in Steel dark and
  Light Green at 100/150/200 % viewports. Logged widths matched the V5 targets
  (720/540/440), every root was `.dlg` with compact header/close/footer, no
  legacy `.modal`/`.field`/`.btn` DOM, viewport fit/no body overflow, one active
  tab/panel, focus inside, and accent-tinted primary (`color(srgb …)` tint with
  accent border) over Steel `rgb(43, 47, 54)` and Light Green `rgb(244, 246,
  248)` roots; re-run with the same results after the review fixes.
- Gates: `npm run check:local` 18/18 passed (guards, docs, site, format, lint,
  i18n, themes, 3992 unit tests, 120 robustness tests and build);
  `npm run check:affected` 16/16 passed (conservative fallback selected every
  focused suite: robustness, smoke, open-pages tabs, project import, canvas,
  count, touch, CSP, accessibility, touch targets, UI scale, visual, docs
  capture dry run, Rust fmt/check/tests); `npm run check:full` 34/34 passed
  (coverage 337 files/3992 tests, dependency audit 4 accepted/0 unaccepted,
  browser/a11y/touch/ui-scale/visual, performance budget PASS, Rust 226 tests).
  `node scripts/reliability-checklist.mjs --base origin/main` reports four
  triggered rows (`svg-toolchest-rendering`, `page-layer-scope`,
  `ui-dialog-theme`, `agent-workflow-gates`), each covered by the gates above.
- Machine-readable evidence lines (also in the head commit message):
  `- command: node scripts/verify-dialog-l3.mjs | exit: 0 | artifact: none`,
  `- command: npx vitest run tests/dialogDesignLanguage.test.ts tests/dialogL3CompatAudit.test.ts tests/dialogL3ReviewFixes.test.ts tests/dialogL3FormsParity.test.ts tests/toolChestSvgUi.test.ts tests/toolChestRawSvgUi.test.ts tests/toolChestManagerFeedback.test.ts tests/spacesUi.test.ts tests/fieldsUi.test.ts tests/toolChestManager.test.ts tests/toolChestSelectionUi.test.ts tests/toolChestFieldSetUi.test.ts | exit: 0 | artifact: none`,
  `- command: npm run check:local | exit: 0 | artifact: none`,
  `- command: npm run check:affected | exit: 0 | artifact: none`,
  `- command: npm run check:full | exit: 0 | artifact: none`,
  `- command: npm test -- --run | exit: 0 | artifact: none`,
  `- command: npm run test:robustness | exit: 0 | artifact: none`,
  `- command: npm run test:ui | exit: 0 | artifact: none`,
  `- command: npm run test:tabs | exit: 0 | artifact: none`,
  `- command: npm run test:import | exit: 0 | artifact: none`,
  `- command: npm run test:canvas | exit: 0 | artifact: none`,
  `- command: npm run test:count | exit: 0 | artifact: none`,
  `- command: npm run test:touch | exit: 0 | artifact: none`,
  `- command: npm run test:csp | exit: 0 | artifact: none`,
  `- command: npm run test:a11y | exit: 0 | artifact: none`,
  `- command: npm run test:touch-targets | exit: 0 | artifact: none`,
  `- command: npm run test:ui-scale | exit: 0 | artifact: none`,
  `- command: npm run test:visual | exit: 0 | artifact: none`,
  `- command: npm run test:docs-capture | exit: 0 | artifact: none`,
  `- command: node scripts/reliability-checklist.mjs --base origin/main | exit: 0 | artifact: none`.
- Deferred documentation: `Docs impact: deferred — user-guide prose and
  screenshots for migrated dialogs are owned by L4`; no user-guide claims were
  updated for L3 screens in this phase, and `npm run check:docs` passes.

## Stage 2 post-implementation matrix — L4 (#649)

**Status:** L4 implementation and final 40-pair completion recorded 2026-12-22;
independent review fixes recorded 2026-12-23 · branch `feat/dialog-design-l4` ·
base `origin/main` `61901761` (L1+L2+L3 merged). Shared additive delta used by L4:
`openDlg` gained the optional `iconTone` warn/danger header-tile tone used by
conflict, recovery and raw-SVG shells; `ConfirmOptions.subtitle`/`unsavedChangesDialog`
project subtitle and `ConflictComparisonInfo.targetPath` feed localized header
subtitles (confirm subtitles audited across all L4-era callers; intentional
omissions recorded in rows 5.1/5.8/5.9/5.10); `v5Controls.ts` `v5Field` now uses
`options.id || control.id || generated` so visible labels are associated
(`for`/`id`) with their control; the diagnostics issue-row label is a visible
`span.d-label` paired with the input's `aria-label` (no invalid `label[for]` on
a row container); the shared
`messageDialog`/`largeAttachmentDialog`/`showOutcomeDialog`,
`leaseConflictDialog`, `confirmDialog`, `unsavedChangesDialog`, `textDialog`,
`depthDialog` and `passwordDialog` prompts moved to V5 shells; new token-only
`dialogL4.css`/`dialogL4Pieces.css` load after `dialogL3Compat.css`;
`helpAbout.ts` extracts the Help About pane and lightbox builder; `doctor.css` is
emptied/removed from the import graph, `help.css` keeps only the lightbox
contract and `status.css` drops legacy recovery styles; en/sv catalog keys
(5009 keys after removing dead `managerRowMeta`/`rowMeta`/`entryMeta`/
`dialogs.recovery.message` strings and adding depth/password subtitle keys) and
`types.generated.ts` cover the L4 table columns, consent, issue-link,
Help-topic, header-subtitle and doctor strings. No schema (34 frozen), save, page, source or undo
model behavior changed. **Docs impact:** user-guide/workflow prose, dialog
guidelines, architecture/README source maps, testing doc, screenshots and this
parity record are updated in the same L4 change; no deferred docs remain.

| Pair | V5 surface | Preserved baseline and intentional transformation | Evidence |
| --- | --- | --- | --- |
| 5.1 Bekräfta borttagning | `.dlg.a-prompt` 440 (`confirmDialog`) with compact header, optional localized header subtitle (`ConfirmOptions.subtitle`, `dialogs.confirmSubtitle`/`confirmTarget`), warning/danger icon tone, copy in the body and ghost Cancel + final solid-danger confirm | Layer/group/item delete confirmations, object/owner consequence copy, escape/cancel false, target revalidation before mutation and the final destructive action still require this explicit confirmation; nothing is deleted on cancel. Solid danger remains reserved for the final confirm. **Subtitle audit:** tool-set delete (5.1 exemplar, target name + owner), tool/subgroup/layer/bulk-layer deletes, conflicted-copy delete, backup delete/delete-all/replace, unused-managed-copy and unused-resource/thumbnail cleanup, source detach/accept/relink/consolidate, superseded-page cleanup, page deletes, checksum confirmations, recovery-record delete/older-base restore, Preferences clears, takeoff-template deletes and discard-view-changes (`markups/panel.ts`, active view name + project via `dialogs.confirmSubtitle`) pass available object/home/page/project context; **intentional omission recorded:** save-with-warnings (`confirmProjectValidationWarnings`) keeps title/body only because it receives only warning issues and has no project/object identity parameter (its body names the warnings). | `dialogL4Parity.test.ts`, `dialogL4MarkupsParity.test.ts`, `dialogHost.test.ts`, `toolChestUi.test.ts`, `dialogDesignLanguage.test.ts`; verify confirm subtitle |
| 5.2 Osparade ändringar | `.dlg.a-prompt` 440 with warn notice, quoted project-name subtitle (`store.project.name` via `unsavedChangesDialog(message, subtitle)`), discard (danger outline), Save primary and ghost Cancel in the footer | Save/discard/cancel and Escape all return the same choice and never write; the recovery note is preserved as body copy, not footer text. | `dialogL4Parity.test.ts`, `dialogHost.test.ts`; verify unsaved prompt below |
| 5.3 Projektet har ändrats på disken | `.dlg.a-std` 720 (`.conflict-dialog`), subtitle = basename(targetPath) · localized “saved by someone else after you opened the project” sentence (`saveIntegrity.conflictSubtitle`), warn icon tile, side-by-side version cards and five footer actions | All five baseline paths preserved: Cancel ghost, Compare, Reload, Overwrite (danger outline, not solid), Save as conflicted copy (primary default). Missing/unknown disk version falls back to summary/copy. **Intentional transformation recorded in the baseline:** Avbryt is in the footer and both versions are side-by-side V5 cards; no silent overwrite, merge or source write. | `dialogL4Parity.test.ts`, `backupManager.test.ts`, `saveIntegrity` suites; verify conflict below |
| 5.4 Återställ arbete | `.dlg.a-prompt` 440 with localized `dialogs.recovery.subtitle` (“Local autosave from this computer”), project card, autosaved date/time, note and ghost Discard + primary Restore | Local snapshot restore remains explicit; no project file is written and the same autosave time/name facts stay visible. | `dialogL4Parity.test.ts`; browser `verify-dialog-l4.mjs` recovery prompt |
| 5.5 Återställningscenter | `.dlg.a-std` 720, localized `recoveryCenter.subtitle` (“Local autosaves and checkpoints on this computer”), intro, budget progress bar, collapsible how-it-works, Autosaves/Checkpoints horizontal ARIA tablist with roving arrows, project cards and inset record tables | Grouping by project and app instance, budget bytes/limits, each record title/type/saved time/size/base-version state, radio selection, disabled restore/delete until selection, older-version warning before restore, empty state, restore/delete returning only a choice, and Preferences-opened footer without a duplicate Close are preserved. **Intentional V5 transformation (baseline gap):** autosaves and checkpoints are switchable tabs; switching clears selection and lists records in a table instead of stacked rows. Nothing is restored/deleted without confirmation in the caller. | `dialogL4RecoveryParity.test.ts`, `recoveryCenter.test.ts`; browser `test:a11y`/`test:touch-targets`/`verify-dialog-l4.mjs` |
| 5.6 Säkerhetskopior | `.dlg.a-std` 720, localized subtitle naming the project file (`saveIntegrity.managerSubtitleNamed` from `currentProjectPath` or entry `projectPath` basename; `managerSubtitle` fallback when unknown, list and empty consistent), table Created/Size/Origin, radio row selection, origin warning notice and footer restore/replace/delete/delete-all actions | Newest preselected; Restore as copy primary, Delete selected and Delete all danger outlines, Replace open project only when the project has a path with its confirmation, retention limit/empty state and cancel preserved. **Intentional V5 transformation (baseline gap):** row buttons become radio selection + footer actions in a V5 table with origin warning; no project/drawing file is touched without the caller's confirmation. | `dialogL4RecoveryParity.test.ts`, `backupManager.test.ts`; verify backup subtitle |
| 5.7 Några ritningar kunde inte hittas | `.dlg.a-form` 540 (`.restore-links-dialog`), warn icon, localized count subtitle (“Backup opened · 2 of 4 drawings missing beside the copy” from `plan.entries.length` / missing entries), reason/path rows and footer Locate drawings… primary + ghost Cancel | Stale absolute, missing and no-link reasons, candidate paths, single relink/cancel decision, Escape cancel and no load/relink write before the choice are preserved; the report is not reparented into data. | `dialogL4Parity.test.ts`, restore-link suites; verify restore links below |
| 5.8 Meddelande och varning + prompts/forms | `.dlg.a-prompt` 440 prompts (`messageDialog` info/warning, lease conflict, large attachment, outcome, recovery) and `.dlg.a-form` 540 forms (text, depth, password, calibration, manual scale) with `.d-field`/`.d-check`/unit/ratio controls | Sanitized copy-details action and absolute-path visibility, lease read-only default/take-over/cancel, large-attachment Continue/Export/Cancel, no-client outcome Show file, text/depth/password validation and return values, calibration unit/apply-all/update-measurements presets, manual-scale ratio preview/presets and Escape-cancel are preserved. **Subtitle audit:** large attachment carries the mockup subtitle (`shareByEmail.largeSubtitle`), no-client/failed outcome prompts carry truthful saved-locally subtitles (`shareByEmail.noClientSubtitle`/`failedSubtitle`), lease conflict names the project (`sessionRecovery.lease.subtitle`), text forms keep caller-supplied localized subtitles, depth uses `dialogs.depth.subtitle`, password names the file via `dialogs.password.subtitle`, and calibration (`dialogs.calibration.subtitle`/`editSubtitle`) and manual scale (`dialogs.manual.subtitle`) keep localized subtitles; generic `messageDialog` info/warning callers intentionally omit a header subtitle because the shared API has no subtitle parameter and those error/status dialogs keep their call-specific title, body and sanitized copy action (recorded deviation). **Intentional V5 transformation:** shared V5 shell/controls only; `v5Field` label associations now set `for`/`id` on all migrated forms. | `dialogL4Parity.test.ts`, `dialogHost.test.ts`, `dialogV5Shell.test.ts`; verify calibration/prompt forms below |
| 5.9 Använd rå SVG-fallback? | `.dlg.a-std` 720 (`.raw-svg-fallback-dialog`), warn icon, localized single-file subtitle (“{name} could not be normalized · it can instead be rasterized with the built-in renderer”), file/size/raw-pill table, four fact rows in a card and consent checkbox | Early browser/unavailable-renderer rejection still opens no dialog; native rejection keeps the dialog open with `role=alert`, consent is unchecked by default and gates the Convert button (disabled plus validation key until ticked), Cancel/Escape during pending aborts with no project write, and confirmed conversion adds the raw asset/tool through the same single write. No raw markup enters the DOM. **Intentional V5 transformation/deviation (baseline gap):** the real flow opens one confirmation per rejected candidate (single file row), whereas the mockup shows a 2-of-3 multi-file list; the subtitle, table and facts name the single candidate while all facts, consent gate, abort and write semantics are preserved. | `dialogL4Parity.test.ts`, `toolChestRawSvgUi.test.ts`, `rawSvgTrustBoundary.test.ts`; browser `verify-dialog-l4.mjs` raw-SVG confirmation |
| 5.10 Konfliktkopior | `.dlg.a-std` 720 (`.conflicted-copies-dialog`), subtitle = project file (`conflictedCopies.subtitle`), file/modified/size table, radio rows, footer Open primary + Delete danger + Close | Empty state, discovery/list ordering, selecting a copy, Open as project, Compare with open project, confirmed single-file delete and protected open-project/last-copy rules are preserved; the original project file is untouched. **Intentional V5 transformation (baseline gap):** row actions become radio selection + footer actions in a V5 table; the subtitle names the project file, while the intro/table carry copy count, folder and time (the mockup includes count and folder in the subtitle). | `dialogL4RecoveryParity.test.ts`, `conflictedCopies.test.ts`; verify conflicted copies below |
| 6.1 Hjälp | `.dlg.a-std-wide.h-help` 1000×700 via `--dialog-width-help`/`--dialog-height-help` (L4 shipped 780×600; enlarged in follow-up phase 5, #666), compact header with `help.subtitle` (“GridScalr on this computer”), `.d-help-layout` with 196 px chapter rail (contents label + five vertical topic tabs + dynamic TOC) and reading pane with ~86ch markdown measure; Help topic tabs use ARIA tablist/tabpanel with roving arrows/Home/End | Quick start, Workflows, User guide, Keyboard shortcuts and About content, English fallback notice, Markdown rendering, image lightbox contract, bundled/no-network content, Help search (wired `.d-search`, capped 12, no-match note) and table-of-contents scrolling are preserved. **Intentional V5 transformation (baseline gap):** the mockup has six chapter buttons, while the real app has five topics (Quick start, Workflows, User guide, Keyboard shortcuts, About) + current-topic Markdown TOC; the final completion tally is **37 real tabs across 8 tab groups, not the issue AC mockup count of 38**, because Help has 5 real topics instead of the mockup 6th chapter; About is a topic pane that hides search/TOC; its creator line (bold name) and LinkedIn profile sit on spaced, readable lines as plain selectable text with no anchor/opener/network; language changes relabel/rerender the open dialog and remove the listener on close. | `dialogL4ReadingParity.test.ts`, `helpContent.test.ts`, `dialogDesignLanguage.test.ts`; browser `test:a11y` Help About + `verify-dialog-l4.mjs`, docs capture en/sv |
| 6.2 Rapportera ett problem | `.dlg.a-std` 720 (`.report-problem-dialog`), localized subtitle matching the mockup (“Attach the diagnostics to a new GitHub issue · nothing is sent until you open the issue”), diagnostics code card with Refresh + Copy diagnostics, read-only issue URL field with Copy issue link and a visible span label plus input `aria-label` (no invalid `label[for]` on the row container), explicit Attach diagnostics checkbox and Close-only footer | Diagnostics text/read-only code block, Refresh re-reads current diagnostics with toast, Copy diagnostics copies the current text, Copy issue link copies URL + diagnostics when attached (default on) or URL only when unticked, clipboard failure toast and Close preserved; no anchor/network call is rendered and no fake issue creation was added. **Intentional V5 restoration (baseline gap):** `Uppdatera` and the explicit attach checkbox sit alongside the real copy/link actions. | `dialogL4ReadingParity.test.ts`; browser `test:a11y` (incl. Swedish), `test:touch-targets`, `verify-dialog-l4.mjs` |
| 6.3 Projektdiagnostik | `.dlg.a-settings.h-settings` 1000×640 (`.project-doctor-dialog`) with header subtitle naming checks and the project (`projectIntegrity.doctor.subtitle`), four top tabs Project/Sources/Loading/Repairs, count pills and ARIA tablist/tabpanel; phase 8 L4 aligns tab bodies to V5 head-rows, project issue cards (`.doctor-issue-card`/`.d-row` with severity thumbs), Sources status table (`.d-table-wrap`/`.d-table.doctor-sources-table`: Source/Storage/Status/Action) with state `.d-pill`s, Loading report card rows (`.doctor-load-list`/`.doctor-load-row` with warn/success thumbs), and repair card/issue/diff rows while keeping unused managed-copy cleanup card. | Issue/repair counts, applied-repair notice, project summary, issues when no explicit repair (severity-grouped cards), source status/copy/relink/unused-copy cleanup (table rows with status pills and existing actions), load-report dropped/repaired/empty rows, repair filters/select-all-shown/card rows/before-after preview/apply, read-only/open/save/export/cancel footer actions and zero mutation before an explicit request are preserved. **Intentional V5 transformation (baseline gap):** stacked sections become four top tabs with live count pills; filters constrain shown repairs only, and source actions remain disabled after an in-memory repair until a saved copy exists. **Remaining model gaps:** the mockup's per-tab re-check/reload buttons, per-source type/pages/checksum columns, per-issue View/Locate/Review actions and load-page/OCR/copy-report rows have no matching doctor model actions and were not invented. | `dialogL4DoctorParity.test.ts`, `projectDoctor*` suites, `dialogCssContract.test.ts`; browser `test:a11y` all four tabs, `test:touch-targets`, `test:ui-scale`, `verify-dialog-l4.mjs` |
| 6.4 Jämför med versionen på disk | `.dlg.a-std` 720 (`.compare-dialog`) with localized read-only subtitle (“{file} · read-only overview · nothing is changed from here”, `basename(targetPath)` from conflict/conflicted-copy or `local.name` fallback), version cards, single Close action and read-only diff card | Local/disk metadata cards, added/removed/changed/unchanged summary, warnings, bounded 30-row/5-change preview, no-difference note, invalid-disk `role="alert"` with no diff and Close/Escape are preserved; comparison never merges or writes. | `dialogL4Parity.test.ts`; verify conflict/compare suite below |

### Final completion and L4 verification evidence

- **40-pair completion:** L2 migrated 4 pairs (1.1, 2.1–2.3), L3 migrated 22
  pairs (3.1–3.14, 4.1–4.8), L4 migrated 14 pairs (5.1–5.10, 6.1–6.4) = all 40
  Före/Efter pairs. The 8 tab groups contain **37 real tabs** — reference Tool
  Chest 5, Mängd 6, Preferences 6, Project settings 5, Takeoff settings 4,
  Fields 2, Help 5 and Doctor 4 — all with keyboard ARIA state and panel
  content. The issue AC wording "38 tabs" reflects the mockup's six Help
  chapters; the approved stage-1 baseline gap (6.1 above) preserves the real
  five Help topics (Snabbstart/Quick start, Arbetsflöden/Workflows,
  Handbok/User guide, Genvägar/Keyboard shortcuts, Om/About) plus dynamic
  Markdown TOC instead of inventing a sixth chapter. No content is dropped;
  the single-count difference is transparently recorded here and in row 6.1.
  Every migrated root uses `.dlg`, with baseline/recorded intentional
  transformations above and no dropped real control.
- L4 focused suites: 27 files / 325 tests pass (including
  `tests/dialogL4Parity.test.ts`, `tests/dialogL4RawSvgParity.test.ts`,
  `tests/dialogL4ConflictParity.test.ts`, `tests/dialogL4RecoveryParity.test.ts`,
  `tests/dialogL4ReadingParity.test.ts`, `tests/dialogL4DoctorParity.test.ts`,
  `tests/dialogL4SessionParity.test.ts`, `tests/dialogL4MarkupsParity.test.ts`,
  `tests/accessibilityGate.test.ts`,
  `tests/dialogDesignLanguage.test.ts`, `tests/dialogHost.test.ts`,
  `tests/dialogV5Shell.test.ts`, `tests/recoveryCenter.test.ts`,
  `tests/backupManager.test.ts`, `tests/conflictedCopies.test.ts`,
  `tests/helpContent.test.ts`, `tests/toolChestRawSvgUi.test.ts`,
  `tests/projectDoctorRepairPreview.test.ts`,
  `tests/projectDoctorSources.test.ts`,
  `tests/projectDoctorTemplateRepair.test.ts`, `tests/theme.test.ts`,
  `tests/dialogCssContract.test.ts`, `tests/dialogPresentation.test.ts`,
  `tests/docsCaptureLabels.test.ts`, `tests/toolChestManager.test.ts`,
  `tests/toolChestUi.test.ts` and `tests/flowHosts.test.ts`). Existing suites
  updated for V5 selectors and subtitle/call-site assertions
  (`tests/dialogHost.test.ts`, `tests/toolChestManager.test.ts`, `tests/toolChestUi.test.ts`,
  `tests/projectDoctorSources.test.ts`, `tests/flowHosts.test.ts`,
  `tests/toolChestRawSvgUi.test.ts`, etc.) still cover labels, hidden/locked
  rules, stable IDs, one-undo, conditional save/source immutability and
  no-network invariants. Full unit suite: 345 files / 4012 tests; robustness: 6
  files / 120 tests; Rust: 226 tests.
- Browser/visual/docs evidence: `npm run test:a11y` (7 palettes × 38 surfaces +
  6 Swedish checks = 272 checks, 0 serious/critical), `npm run
  test:touch-targets` (1142 controls across 38 surfaces, coarse Help links
  raised to ≥24 px in `dialogL4.css`), `npm run test:ui-scale` (100/150/200 %,
  all dialogs inside viewport/no overflow), `npm run test:visual` (7 screens),
  `npm run test:docs-capture` and `npm run test:docs-capture:sv` (42 shots each),
  plus recaptured `docs/screenshots/` and `manifest.json` with both locales after
  the visible header-subtitle changes.
- L4 browser verify: `node scripts/verify-dialog-l4.mjs` exercised 16 surfaces
  — Help (5 topic tabs/search), Recovery center (2 tabs), Report a problem,
  Project doctor (4 tabs), the 5.4 recovery prompt, the 5.9 raw-SVG fallback
  confirmation (with only renderer availability stubbed for the browser
  fallback), and direct V5 shells for calibration, confirm, unsaved, conflict,
  compare, backup manager, message warning, restore links, empty recovery center
  and conflicted copies — in Steel dark and Light Green at 100/150/200 %
  viewports. Logged widths matched the V5 targets (Help 780,
  recovery/report/conflict/compare/backups/recovery-empty/conflicted-copies/raw-SVG 720,
  calibration/restore-links 540, confirm/unsaved/recovery-prompt/message 440,
  doctor 1000 / clamped 944 at 200 %), every root was `.dlg` with compact
  header/close/footer, subtitle checks passed, zero legacy DOM, one active
  tab/panel, focus inside, accent-tinted primary with accent border/light text
  over Steel `rgb(43, 47, 54)` and Light Green `rgb(244, 246, 248)` roots, and no
  page errors.
- Gates: `npm run check:local` 18/18 passed (guards, docs, site, format, lint,
  i18n, themes, 4012 unit tests, 120 robustness tests and the production build);
  `npm run check:affected` 16/16 passed (conservative fallback ran robustness,
  smoke, open-pages tabs, project import, canvas, count, touch, CSP,
  accessibility, touch targets, UI scale, visual, docs capture dry run and
  Rust); `npm run check:full` 34/34 passed (coverage 345 files / 4012 tests,
  dependency audit 4 accepted / 0 unaccepted, performance budget PASS including
  p95 edit latency 18.2 ms, autosave 963.7 ms and UI freeze 96.8 ms, browser
  suites, Rust 226 tests). `node scripts/reliability-checklist.mjs --base
  origin/main` reports five triggered rows
  (`svg-toolchest-rendering`, `page-layer-scope`, `export-report-units`,
  `ui-dialog-theme`, `agent-workflow-gates`), each covered by the full
  unit/browser gates above (with the SVG/PDF unit checks covered by the full
  coverage run).
- Machine-readable evidence lines (also in the head commit message):
  `- command: node scripts/verify-dialog-l4.mjs | exit: 0 | artifact: none`,
  `- command: npx vitest run tests/dialogL4Parity.test.ts tests/dialogL4RawSvgParity.test.ts tests/dialogL4ConflictParity.test.ts tests/dialogL4RecoveryParity.test.ts tests/dialogL4ReadingParity.test.ts tests/dialogL4DoctorParity.test.ts tests/dialogL4SessionParity.test.ts tests/dialogL4MarkupsParity.test.ts tests/dialogDesignLanguage.test.ts tests/dialogHost.test.ts tests/dialogV5Shell.test.ts tests/accessibilityGate.test.ts tests/recoveryCenter.test.ts tests/backupManager.test.ts tests/conflictedCopies.test.ts tests/helpContent.test.ts tests/toolChestRawSvgUi.test.ts tests/projectDoctorRepairPreview.test.ts tests/projectDoctorSources.test.ts tests/projectDoctorTemplateRepair.test.ts tests/theme.test.ts tests/dialogCssContract.test.ts tests/dialogPresentation.test.ts tests/docsCaptureLabels.test.ts tests/toolChestManager.test.ts tests/toolChestUi.test.ts tests/flowHosts.test.ts | exit: 0 | artifact: none`,
  `- command: npm run test:ui | exit: 0 | artifact: none`,
  `- command: npm run test:a11y | exit: 0 | artifact: none`,
  `- command: npm run test:touch-targets | exit: 0 | artifact: none`,
  `- command: npm run test:ui-scale | exit: 0 | artifact: none`,
  `- command: npm run test:visual | exit: 0 | artifact: none`,
  `- command: npm run test:docs-capture | exit: 0 | artifact: none`,
  `- command: npm run test:docs-capture:sv | exit: 0 | artifact: none`,
  `- command: npm run docs:capture | exit: 0 | artifact: docs/screenshots/manifest.json`,
  `- command: npm run docs:capture:sv | exit: 0 | artifact: docs/screenshots/sv/recovery-center.png`,
  `- command: npm run check:local | exit: 0 | artifact: none`,
  `- command: npm run check:affected | exit: 0 | artifact: none`,
  `- command: npm run check:full | exit: 0 | artifact: none`,
  `- command: node scripts/reliability-checklist.mjs --base origin/main | exit: 0 | artifact: none`.

### Dialog V5 follow-up phase 5 (#666)

Follow-up #666 enlarges only the Help reading surface: `--dialog-width-help`
(1000 px) and `--dialog-height-help` (700 px) back `.dlg.h-help`, while standard
`a-std-wide` reading dialogs remain 780 px. Help pane padding and markdown
typography/measure were tuned for the extra width, and the About creator/profile
credit lines now override `.d-prose p` with spaced 12.5 px/13 px type as plain
selectable text (no anchor/opener/network). Help topics, ARIA tab/roving
keyboard navigation, search/TOC/scroll, cross-doc links, English fallback
notice, lightbox, language relabel and no-network behavior are unchanged.
`scripts/smoke-ui.mjs` asserts 1000×700; focused CSS/DOM contract tests cover the
tokens, standard-wide 780 px, Help measure/padding and About credits. Docs,
guidelines, user guides and the Help screenshot (en/sv) are updated; the
historical L4 evidence above (Help 780) remains the L4 record. Observed phase 5
browser dimensions: `test:ui` Help 1000×700; `test:ui-scale` Help 1000×700 at
100 %, 1000×688 at 150 % (720 px viewport height minus 32 px margin) and 944×508
at 200 % (960×540 viewport, 16/32 px margins); `verify-dialog-l4.mjs` logged
Help width 1000 px at 100/150 % and 944 px clamped at 200 % with five topics,
focus inside and zero page errors in Steel and Light Green. Evidence for phase 5
is recorded in its PR/commit.

### Dialog V5 follow-up phase 6 (#668) — 3.4 Utrymmen register

**Status:** 2026-12-24 · branch `feat/spaces-v5` · base `origin/main`
`485095b5` · `.dlg.a-std` 720 px kept; no schema, model, default, save or undo
semantics changed. The historical 3.4 baseline and L3 rows above stay as the
pre-V5 audit record; this section updates the current register presentation.

| Pair | V5 surface | Preserved baseline and intentional transformation | Evidence |
| --- | --- | --- | --- |
| 3.4 Utrymmen | `.spaces-window` = `.dlg.a-std` 720 with `Register` section heading + existing area lead (`spaces.intro`), real toolbar (wrapped `.d-search` search, primary `Nytt utrymme` + `Skapa rum från rumstext` with plus icons) and existing summary chips; shared `.d-table-wrap`/`.d-table` register with semantic `<thead>` `scope="col"` columns `Namn`, `Typ`, `Byggnad / plan`, `Area`, `Källa`, `Åtgärder`, tree indentation via `--space-depth`, expanded chevron for parents and kind icons for leaves, bold name + room number, ancestor breadcrumb, right-aligned area with unit or `—`, source pills `Measured`/`Manual`/`Missing` (warning icon on Missing), floor/usage + warning/duplicate/measurement-count metadata, `.d-link.small` Link/Unlink/Edit actions and overflow Reveal/Move/Delete, inline delete confirmation, row hover/`focus-within` via `--dialog-hover` | Search by name/number/kind keeps ancestors and shows no-results/empty table states; New space draft; Create rooms from room text guards/toasts/one undo/clears search; chips (missing area, selected linkable count, pending room text) hidden when empty; Link/Unlink/Edit/Reveal/Move/Delete behavior, read-only mutation disabling and editing disabling toolbar/search preserved; child-block delete, confirmation, target revalidation, link clearing, one undo and toasts preserved; form fields/validation/parent cycle guard/custom space values/rejected save unchanged; deep link clears search, scrolls/focuses row Edit; non-modal store subscription refresh and reveal-to-drawing callback preserved. **Intentional transformations:** card rows become the V5 six-column table (the mockup's `Härledd`/measurement-count/source wording maps to the real `Measured`/`Manual`/`Missing` source model plus measurement count metadata; room number, floor and usage remain visible under the name because the V5 table has no separate columns for them); the tree stays fully expanded and its chevron/kind icon is an `aria-hidden` state cue, not a new collapse control; the mockup's type/floor filters and duplicate `Ny byggnad`/`Nytt rum` buttons are omitted as phantom baseline gaps while the real `Nytt utrymme` and `Skapa rum från rumstext` actions stay; the dead `.space-list` card compat rule is removed while `.spaces-search-wrap`/`.spaces-search` remain. | `spacesUi.test.ts` (table headers/td/scope, tree depth/icons, breadcrumb, area/em dash, source pills, metadata, search/ancestors, read-only, edit/reveal/delete/undo), `dialogL3FormsParity.test.ts` (V5 shell/table/search/actions), `dialogL3CompatAudit.test.ts` (removed card wrapper, table CSS tokens/no sticky), `dialogDesignLanguage.test.ts`; browser `verify-dialog-l3.mjs`, `test:a11y`, `test:touch-targets`, `test:ui-scale`, `test:visual`, `docs:capture`/`docs:capture:sv` and `check:affected` |

- Compatibility notes: `dialogL3Compat.css` keeps the search wrapper geometry
  only; `.spaces-table` owns fixed column widths and `.spaces-table-wrap`
  provides horizontal scroll fallback. `docs/architecture.md` records the new
  `features/spaces/ui/row.ts` module and updated dialog/list roles. User guide
  en/sv register prose, en/sv Space register screenshots and `manifest.json`
  were recaptured/updated; unrelated captures were restored.
- Evidence (also in the head commit message):
  `- command: node scripts/verify-dialog-l3.mjs | exit: 0 | artifact: none`,
  `- command: npm run docs:capture | exit: 0 | artifact: docs/screenshots/spaces.png`,
  `- command: npm run docs:capture:sv | exit: 0 | artifact: docs/screenshots/sv/spaces.png`,
  `- command: npm run test:a11y | exit: 0 | artifact: none`,
  `- command: npm run test:touch-targets | exit: 0 | artifact: none`,
  `- command: npm run test:ui-scale | exit: 0 | artifact: none`,
  `- command: npm run test:visual | exit: 0 | artifact: none`,
  `- command: npm run check:local | exit: 0 | artifact: none`,
  `- command: npm run check:affected | exit: 0 | artifact: none`,
  `- command: node scripts/reliability-checklist.mjs --base origin/main | exit: 0 | artifact: none`.
  Verification results: `test:a11y` 272 checks (no serious/critical),
  `test:touch-targets` 1080 controls across 38 surfaces (spaces 18 controls),
  `test:ui-scale` 3 scales no overflow, `test:visual` 7 screens within
  tolerance, docs dry runs 42 screenshots en/sv, focused Vitest suites pass.

### Dialog V5 phase 7 L4c (#670) — legacy workspace shell removal and drop-host fix

**Status:** 2026-12-24 · branch `feat/toolchest-v5-l4c-cleanup` · base
`origin/main` `74f8428d` · no schema, model, project-file, default, save, source
or undo semantics changed. The manager is solely the shared V5
`.dlg.a-workspace.h-workspace` window; legacy `.modal` remains the compatibility
fallback for non-inventory surfaces.

- **Legacy workspace shell cleanup:** grep across `src/`, `tests/`, `scripts/`
  and docs showed the legacy `workspace` option and `workspaceDialogSize`
  helper had only the legacy `dialogHost` branch and its tests, so the
  `workspace` option/shell branch/icon tile, workspace size constants/helper,
  `WORKSPACE_DIALOG_*` exports, `dialogWorkspace.css` and its `main.ts` import
  were removed. V5 workspace shells, tabs, drag, focus, stacking, Escape
  routing and the legacy `.modal` fallback are unchanged.
- **Manager drop-host fix:** `dragDrop.ts` and `nativeDrop.ts` resolved the
  manager host with `.modal` while the manager renders `.dlg`, so drops on the
  V5 dialog chrome could bypass manager routing; both now resolve `.dlg`.
  Focused coverage asserts HTML5 and native drops on the `.dlg` chrome are owned
  by the manager and keep existing routing/rejection behavior.
- **Tests and docs:** `tests/dialogHost.test.ts`,
  `tests/toolChestManager.test.ts` and `tests/toolChestManagerDrop.test.ts`
  updated for the removal and chrome coverage; README, architecture, dialog
  guidelines and this record updated. The L4d dead-CSS cleanup, guide prose,
  screenshot recapture and final phase 7 close-out followed in #670 (below).
- **Verification (L4c):** focused Vitest 4 files / 84 tests pass (7-file
  dialog/manager suite 107 tests); `check:local` 18/18 (unit 351 files / 4170
  tests, robustness 120, build); `check:affected` 11/11 (browser smoke, tabs,
  import, canvas, count, touch, CSP, a11y 272 checks, touch targets 1080
  controls / 38 surfaces, UI scale 3 scales, visual 7 screens); `check:full`
  34/34 (coverage 351 files / 4170 tests, dependency audit 0 unaccepted / 4
  accepted, performance budget, Rust 226 tests). Reliability checklist
  triggered `ui-dialog-theme` and `agent-workflow-gates`, both covered by the
  gates above. Machine-readable evidence lines are in the L4c commit/PR.

### Dialog V5 phase 7 L4d (#670) — dead-CSS cleanup, guides/screenshots and phase 7 close-out

**Status:** 2026-12-24 · branch `feat/toolchest-v5-l4d` · base `origin/main`
`99f546f1` · no schema, model, project-file, default, save, source or undo
semantics changed. All 40 Före/Efter pairs use `.dlg`; the phase 7 reference
pair 1.0 is complete on V5.

- **Dead-CSS cleanup:** grep across `src/`, `tests/`, `scripts/` and docs proved
  the remaining selectors had no live emitter or caller, so the dead manager/
  dialog/raw-SVG rules were removed from `dialogL3Pieces.css`,
  `toolChestDialogs.css`, `toolChestManagerBulk.css`,
  `toolChestManagerCards.css`, `toolChestManagerHelp.css`,
  `toolChestManagerPanels.css`, `toolChestManagerStorage.css`,
  `toolChestManagerTable.css` and `toolChestRawSvg.css`; live `.mgr-*`, `.ws-*`,
  `.storage-*`, `.help-*`, `data-*`, `.toolchest-manager-list`, legacy `.modal`
  fallback and compatibility selectors in `dialogL3Pieces.css` and
  `dialogL3Compat.css` remain. Focused CSS/DOM contract tests updated.
- **Docs and screenshots:** the documentation capture flow now seeds the Tool
  Chest and opens the Manage Tool Chest workspace; the new `tool-chest-manager.png`
  and `sv/tool-chest-manager.png` captures were added to
  `docs/screenshots/manifest.json` (unrelated screenshot churn restored).
  `docs/user-guide.md` and `docs/user-guide.sv.md` describe the
  shared V5 manager header/footer, Library, Import & export, Project package,
  Storage and Help surfaces; architecture, README, dialog guidelines and this
  record are consistent.
- **Known gaps:** `ui/storagePanel.ts` remains exported/tested with no
  production caller pending a separate decision; P3 follow-ups are tracked in
  #659; legacy `.modal` remains the compatibility fallback for non-inventory
  surfaces. Nothing is deferred from the pair 1.0 guides or screenshots.
- **Verification:** focused Vitest suites, `test:docs-capture` and
  `test:docs-capture:sv`, `docs:capture` and `docs:capture:sv`, `test:a11y`,
  `test:touch-targets`, `test:ui-scale`, `test:visual`, `check:local`,
  `check:affected`, `check:full` and
  `node scripts/reliability-checklist.mjs --base origin/main` passed on the L4d
  candidate; machine-readable evidence lines are in the L4d head commit/PR.

### Dialog V5 follow-up phase 8 L1 (#679) — 3.1 Nytt mängdschema

**Status:** 2026-12-24 · branch `feat/dialog-v5-phase8-l1` · base `origin/main`
`9a85d860` · no schema, model, project-file, default, save, source or undo
semantics changed. The historical baseline above remains the stage-1 audit;
this section records the closed 3.1 deviation and the intentional layout
reconciliation.

| Pair | V5 surface | Preserved baseline and intentional transformation | Evidence |
| --- | --- | --- | --- |
| 3.1 Nytt mängdschema | `.schedules-builder-window` = `.dlg.a-std` 720 with V5 `Källa och namn` block (`.d-head-row` h3 + `.d-card` rows for Source and Name with help text), `Innehåll` block (head-row with live Grouped by summary, Rows row-mode card, Columns card with visible count + `Välj kolumner…` popover, Rules and Filters cards) and `Förhandsvisning` block (`.d-head-row` + `.d-table-wrap`/`.d-table` preview in the existing sticky rail); header Save text-only primary + More actions overflow and saved/unsaved title pill; problem and delete-confirm strips under the header | Every real control and behavior preserved: source switch still resets columns/filters/group/sort/totals and the content summary; name/source/row-mode labels and help; columns `Choose columns…` popover with disabled/already-added entries, pointer drag + accessible up/down, eye visibility, inline heading rename Enter/Escape, invalid-field label; group-by incl. no grouping, sort rows, totals rows/ops, unknown stored references visible; filter chips + multi-selects page/category/count type/item kind/space, typed custom-field value control + inline validation, inapplicable-for-space naming; preview first 20 display entries, count, scrollable focusable region, invalid warning, group rows/totals/foot; header actions, one-undo Save, delete confirmation naming placements and target revalidation; writes nothing before Save and view-only refusal. **Intentional reconciliation:** the mockup stacks `Förhandsvisning` below `Innehåll`, but the real columns/rules/filters editor is taller than the 720 window; the split with the sticky preview rail is kept so the live preview stays visible beside the controls while editing. The mockup's `Live-data` pill is not duplicated because the subtitle already states live project data and the saved/unsaved state pill stays in the title; the real column editor rows remain (not just mockup pills) and the columns popover trigger is relabelled `Välj kolumner…`/`Choose columns…`. | `schedulesUi.test.ts`, `scheduleBuilderActions.test.ts`, `scheduleStandardTable.test.ts`, `schedulePlacementUi.test.ts`, `dialogL3FormsParity.test.ts`; verify-dialog-l3, a11y/touch-targets/ui-scale/visual and docs capture en/sv |

- **Docs and screenshots:** `docs/user-guide.sv.md` builder header-action
  paragraph reconciled with the shipped header Save + overflow menu; en guide
  was already accurate. `docs/screenshots/schedule-builder.png` and
  `docs/screenshots/sv/schedule-builder.png` recaptured with the V5 blocks
  (unrelated capture churn restored) and the manifest generated timestamp/
  fingerprint refreshed. `docs/dialog-parity-baseline.md` records this change.
- **Known gaps:** the mockup's simplified column pills and stacked preview are
  presentation only; the real column editor rows and sticky split preview are
  retained deliberately. No phantom controls or i18n strings beyond the block
  headings/help/summary labels were added.
- **Verification:** focused builder/parity pillars pass (9 files / 109 tests:
  `schedulesUi`, `scheduleBuilderActions`, `scheduleStandardTable`,
  `schedulePlacementUi`, `dialogL3FormsParity`, `dialogDesignLanguage`,
  `dialogL3CompatAudit`, `dialogCssContract`, `dialogPresentation`);
  `node scripts/verify-dialog-l3.mjs` verified 14 L3 surfaces in Steel dark and
  Light Green at 100/150/200 % (builder 720 px, focus inside, no overflow);
  `check:local` 18/18 (351 unit files / 4174 tests, robustness 120, build);
  `check:affected` 12/12 (browser smoke/tabs/import/canvas/count/touch/CSP,
  a11y 272 checks with 0 lower-impact findings after the heading-level fix,
  touch targets 1080 controls across 38 surfaces incl. builder 43,
  UI-scale 3 scales, visual 7 screens, docs dry run 43 screenshots);
  `check:full` 34/34 (coverage 351 files / 4174 tests, dependency audit
  4 accepted / 0 unaccepted, performance budget, browser/a11y/touch/ui-scale/
  visual suites, Rust 226 tests). Reliability checklist triggered
  `ui-dialog-theme` and `agent-workflow-gates`, both covered by the gates.
  Machine-readable evidence lines are in the head commit/PR.

### Dialog V5 follow-up phase 8 L2 (#679) — 3.8 Linjetyper + I/O-skena

**Status:** 2026-12-24 · branch `feat/dialog-v5-phase8-l2` · base `origin/main`
`c5843a47` (L1 merged) · no schema, model, project-file, default, save, source
or undo semantics changed. The historical baseline and L3 rows above stay as the
stage-1/L3 records; this section records the closed layout deviation and
remaining model gaps.

| Pair | V5 surface | Preserved baseline and intentional transformation | Evidence |
| --- | --- | --- | --- |
| 3.8 Linjetyper + I/O-skena | `.line-type-dialog-window` / `.rail-dialog-window` = `.dlg.a-std` 720. Line types render a `.d-table-wrap`/`.d-table.line-type-table` (Name, Colour, Width (pt), Dash) with colour swatch + hex readout, live line-type count, existing wired `.line-type-search` filtering/no-match note, and a V5 `.d-card.line-type-editor` selected-row editor (Name max 80/placeholder, preset colour swatch radiogroup + custom picker/eyedropper/hex readout, width 0.3–20 step 0.1, dash select solid/dashed, Remove disabled for the last row) plus Add in the toolbar. Row selection is a focusable `.line-type-select` button with localized `aria-label`/`aria-pressed`, Arrow/Home/End roving focus and row click; drafts keep edits when switching rows; default selects the first row, search selects the first visible row when the selected row is filtered out, add selects the new row default (`lineType.dialog.newName`, #4cc9f0, 2 pt, solid). Rail dialog uses a V5 `.d-table.rail-table` with row number, Label (max 20/placeholder), Legend (max 80/placeholder), up/down disabled at ends, Remove disabled for the last row, Add row in the section head, PLC/DUC preset buttons resetting rows, default-on Show badges/Show legends checks and empty-label validation. | All existing controls and behaviour preserved: non-empty name/empty-label validation, one-mutation Apply (one undo) replacing line types/rail options, keeping/selecting a valid active line type, remove-last disabled, add defaults, search/empty note, preset swatches/custom picker/eyedropper/hex readout (the #656 replacement of hex typing stays; no hex text input was reintroduced), rail presets/labels/legends/up-down/add-row and display options. Inline rail rows stay inline in the V5 table (the real rail model has only id/label/legend, so no selected-row editor, signal-type or direction fields were invented). **Remaining model gaps:** the mockup's media-class column/tags/“Lägg till…” affordance have no model support and were not invented; the mockup's card Reset/Save actions were not added (existing footer Apply is the only write and the baseline had no reset control); `LineType` width is pt not mm; the line-type toolbar is one row rather than the mockup's separate title/lead row. **Intentional changes:** the old inline line-type block was removed from `dialogs.css` with grep proof and replaced by scoped token-only `dialogL3Schematics.css`; rail inline styles moved to that stylesheet; `lineTypeEditor.ts` holds the selected-row editor card. | `dialogL3FormsParity.test.ts`, `dialogL3EditorsParity.test.ts`, `dialogColorControls.test.ts`, `dialogCssContract.test.ts`, `dialogDesignLanguage.test.ts`; browser `verify-dialog-l3.mjs` (16 surfaces incl. line types/rail 720 px Steel/Light Green 100/150/200 %) |

- **Docs and screenshots:** `docs/user-guide.md` and `docs/user-guide.sv.md`
  now describe selecting a line-type table row and editing it in the card;
  `docs/architecture.md` records `lineTypeEditor.ts`, `railDialog.ts` and
  `dialogL3Schematics.css`. No existing en/sv docs screenshot covers
  Linjetyper or I/O-skena, so no screenshot content changed; the manifest
  fingerprint was refreshed after a docs capture and unrelated PNG churn was
  restored. No shortcuts or i18n claims changed beyond the new/updated keys
  (`selectedRow`, `selectRow`, `count`, `rail.dialog.row`,
  `rail.dialog.actions`, explicit remove label).
- **Verification:** focused Vitest 10 files / 97 tests pass
  (`dialogL3FormsParity`, `dialogL3EditorsParity`, `dialogColorControls`,
  `dialogDesignLanguage`, `dialogCssContract`, `dialogL3CompatAudit`,
  `dialogPresentation`, `takeoffSettingsUi`, `dialogHost`, `dialogV5Shell`);
  `node scripts/verify-dialog-l3.mjs` verified 16 surfaces in Steel dark and
  Light Green at 100/150/200 % (line types and I/O rail 720 px, focus inside,
  no body overflow, zero legacy DOM); `docs:capture` and `docs:capture:sv`
  captured 43 screenshots each with unrelated PNG churn restored; `check:local`
  18/18 (unit 351 files / 4177 tests, robustness 6 files / 120 tests, build);
  `check:affected` 16/16 (browser smoke, open-pages, import, canvas, count,
  touch, CSP, a11y 272 checks across 38 surfaces, touch targets 1080 controls
  across 38 surfaces, UI scale 3 scales, visual 7 screens, docs dry run, Rust
  226 tests); `check:full` 34/34 (coverage 351 files / 4177 tests, dependency
  audit 4 accepted / 0 unaccepted, browser/a11y/touch/ui-scale/visual,
  performance budget, Rust 226 tests); reliability checklist reports only
  `ui-dialog-theme` and `agent-workflow-gates`, both covered by the gates.
  Machine-readable evidence lines are in the head commit/PR.

### Dialog V5 follow-up phase 8 L3a (#679) — 4.1 Exportera ritning som PDF

**Status:** 2026-12-24 · branch `feat/dialog-v5-phase8-l3` · base `origin/main`
`0de8b9fe` (L2 merged) · no schema, model, project-file, default, save, source
or undo semantics changed. The earlier stage-1 baseline rows above stay as
historical records except row 4.1, which is updated with this L3a record for
the closed V5 export layout deviation and remaining model gaps. The import
preflight (**4.7**) is split out to L3b in a fresh worktree after L3a merges
and stays at its current baseline here.

| Pair | V5 surface | Preserved baseline and intentional transformation | Evidence |
| --- | --- | --- | --- |
| 4.1 Exportera ritning som PDF | `.drawing-export-window` = `.dlg.a-std` 720 with `.d-export-layout`/`.d-export-summary` from `dialogL3Files.css`. Area renders two `.d-choice` cards with file/target icons; pages render `.d-seg` (current/all/range), a live "N pages in project" hint and the existing range field/error; layers render a `.d-card` with `.d-card-pad`/`.d-layer-row` rows, colour swatch, live "selected of visible" count, `Välj alla`/`Rensa`, disabled hidden rows with a neutral `Hidden` pill, and the existing layers note; content keeps labels/calibration/legend check rows and moves OCG/annotations into the preserved advanced `details` card; summary renders File first then Pages, Area, Layers, labels, calibration, legend, OCG and annotations, plus the zero-layer warning and a visibility note. | V5 phase 8 L3a layout: every existing control and behavior preserved: area whole/crop selection and explicit draw/redraw/clear (`Rensa` disabled when no crop), crop dimensions/area detail, pages current/all/range with inline validation, selected-layer filtering from visible layers only and disabled hidden rows, labels/calibration/legend/OCG/annotations toggles, filename row, zero-layer summary warning and disabled Export reason/title, cancel null result, draw-crop result and shared e-mail/print callers. **Intentional changes:** area actions stay visible and the crop detail shows when a crop exists or crop mode is active (hidden for whole/no-crop), matching the V5 card layout; entering range prefills the current/all selection; legacy export classes and their dead CSS were removed with grep proof (the live `.export-note` used by page import, sheet source and project import stays). **Remaining model gaps:** the mockup's "Size" estimate and per-layer item counts have no model support and were not invented. | `dialogL3FilesParity.test.ts`, `dialogPresentation.test.ts`, `dialogCssContract.test.ts`, `dialogDesignLanguage.test.ts`, `exportFlows.test.ts`, `pdfExport.test.ts`; browser `verify-dialog-l3.mjs` (16 surfaces incl. drawing export 720 px Steel/Light Green 100/150/200 %) |

- **Docs and screenshots:** `docs/architecture.md` records
  `ui/drawingExportDialog.ts`, `ui/exportControls.ts` and
  `styles/dialogL3Files.css`; `docs/dialog-guidelines.md` lists the new
  stylesheet in the loader order. `docs/screenshots/export.png` and
  `docs/screenshots/sv/export.png` were recaptured with the V5 layout; 33
  unrelated PNGs were restored and the manifest refreshed only its
  generatedAt/fingerprint. No user-guide prose, shortcuts or 4.7 preflight
  documentation changed.
- **Verification:** focused Vitest 8 files / 71 tests pass
  (`dialogL3FilesParity`, `dialogPresentation`, `dialogDesignLanguage`,
  `dialogCssContract`, `dialogL3CompatAudit`, `dialogL3ImportParity`,
  `exportFlows`, `pdfExport`); `node scripts/verify-dialog-l3.mjs` verified 16
  surfaces in Steel dark and Light Green at 100/150/200 % with the new drawing
  export choice/segment/layer/legacy-class assertions; `docs:capture` and
  `docs:capture:sv` wrote 43 screenshots each and the manifest fingerprint was
  refreshed. The local, affected and full gates plus the reliability checklist
  run on the final L3a tree; machine-readable evidence lines are in the head
  commit/PR.

### Dialog V5 follow-up phase 8 L3b (#679) — 4.7 Förhandsgranskning av import

**Status:** 2026-12-25 · branch `feat/dialog-v5-phase8-l3b` · base `origin/main`
`4eae888d` (L3a merged) · no schema, model, project-file, default, save, source
or undo semantics changed. Row 4.7 is updated with this L3b record; earlier
historical records stay as they are.

| Pair | V5 surface | Preserved baseline and intentional transformation | Evidence |
| --- | --- | --- | --- |
| 4.7 Förhandsgranskning av import | `.project-import-preflight-window` = `.dlg.a-std` 720 with `.preflight-body`, `.preflight-sources-section` (`.d-head-row` + live `.preflight-sources-pill`, `.d-table-wrap`/`.d-table.preflight-sources-table` with File/Status/Pages/Actions columns, file icon and status pills), `.preflight-attention` `.d-notice.is-warn`, `.preflight-notes` with `.d-check.preflight-clear-unresolved`, and `.preflight-counts-card` `.d-card` pills; footer `.preflight-summary .d-footer-note`. Header icon uses the V5 check tile and the subtitle names pages, source and that nothing changes until import. | V5 phase 8 L3b layout: all existing controls, states and behavior preserved: source states missing/checksum/page-count, verified/skipped/confirmed status pills, per-row page counts and page-count-change hint, relink/unrelink with busy disabling and focus restoration, skip/unskip missing pages, Use anyway confirmation, skipped-page/warning/unresolved notes, opt-in Clear unresolved links check with help text, live footer summary/blocked primary and cancel false. Counts card maps the real pages/items/documents/categories/count types/line types/image assets counts into pills; table wrapper scrolls horizontally on narrow widths; head pill reflects open attention, resolved deviations or all verified. **Intentional preservation:** primary label stays Import pages (documented/scripted) while footer summary names the count. **Remaining model gaps:** mockup checksum hash column, per-row Show/Compare links and "Show what will be created" action have no real model support and were not invented. Dead legacy preflight CSS (preflight-counts/sources/document-head/summary in projectImport.css, preflight-document/section-title compatibility in dialogL3Compat.css) removed with grep proof; live `.preflight-document`/`.preflight-action`/`.preflight-summary` hooks stay. | `projectImportPreflightUi.test.ts`, `projectImportRelink.test.ts`, `projectImportHistory.test.ts`, `dialogCssContract.test.ts`, `dialogDesignLanguage.test.ts`; browser `verify-dialog-l3.mjs` (preflight 720 px Steel/Light Green 100/150/200 %), project-import-ui/import/a11y/touch/verify |

- **Docs and screenshots:** `docs/architecture.md` records
  `features/projectImport/preflightUi.ts`, `features/projectImport/preflightTable.ts`
  and the updated `styles/dialogL3Files.css` scope; `docs/dialog-guidelines.md`
  already lists the stylesheet. `docs/user-guide.md`, `docs/user-guide.sv.md`,
  `docs/workflows.md` and `docs/workflows.sv.md` now call the **Source files** /
  **Källfiler** surface a table. No committed en/sv docs screenshot covers the
  import preflight (manifest checked), so no screenshot changed.
- **Verification:** focused Vitest 8 files / 52 tests pass
  (`projectImportPreflightUi`, `dialogCssContract`, `dialogDesignLanguage`,
  `dialogL3CompatAudit`, `dialogPresentation`, `dialogL3ImportParity`,
  `projectImportRelink`, `projectImportHistory`); `node
  scripts/verify-dialog-l3.mjs` verified 16 surfaces in Steel dark and Light
  Green at 100/150/200 % with preflight 720 px table/counts-pill/verified-pill
  assertions; `npm run test:import` passed after disambiguating the exact
  Verified row status; `check:local` 18/18 (unit 351 files / 4181 tests,
  robustness 6 files / 120 tests, build); `check:affected` 16/16 (robustness,
  browser smoke/tabs/import/canvas/count/touch/CSP, a11y, touch targets, UI
  scale, visual, docs dry run, Rust 226 tests); `check:full` 34/34 (coverage
  351 files / 4181 tests, dependency audit 4 accepted / 0 unaccepted,
  performance budget, browser/a11y/touch/ui-scale/visual, Rust 226 tests).
  Review fix: the attention notice gates the skip hint on importable pages
  (`info.pages > 0`), matching the Skip button condition, with a zero-importable
  missing-source regression test. Reliability checklist reports
  `ui-dialog-theme` and `agent-workflow-gates`, both covered by the gates.
  Machine-readable evidence lines are in the head commit/PR.

### Dialog V5 follow-up phase 8 L4 (#679) — 4.2/4.3 Projektpaket + 6.3 Projektdiagnostik

**Status:** 2026-12-25 · branch `feat/dialog-v5-phase8-l4` · base `origin/main`
`5a0d6e55` (L3b merged) · no schema (34 frozen), model, project-file, default,
save, source or undo semantics changed. The stage-1 baseline and earlier L3/L4
rows stay as historical records; the matrix rows 4.2/4.3/6.3 above and this
section record the phase 8 L4 layout and remaining model gaps.

| Pair | V5 surface | Preserved baseline and intentional transformation | Evidence |
| --- | --- | --- | --- |
| 4.2 Paketera projekt | `.package-options-window` = `.dlg.a-form` 540 with a V5 `.package-contents-card` (`.d-card-head` `Package contents`, `.d-card-pad` check rows for quantity exports/drawing PDF/TIF scans, local sets with monitor `This computer` marker and opt-in checkbox, live expected-size hint), info `Everything stays local` notice, warn notices for skipped template refs/size limits, danger desktop-only notice; `.package-destination-window` destination card (`.d-card-head` `Destination folder`, path, uncompressed size, exists warning); `.package-progress-window` progress card (status, `.d-progress`, file line); Cancel/Create actions unchanged | All optional features off by default; disabled TIF scans with no-scans note; local set skip-refs notice live updates; total/local-set warnings without blocking; desktop blocked primary and guard; destination choices choose/extract/replace(reuse)/open-existing; progress/cancel disables button, close abort and cancelled/error/ok outcomes preserved; one package write only after validation. Legacy `.package-destination`/`.package-progress*` rules were removed from `dialogs.css` after grep proof and the destination path style moved into `dialogL3Files.css`. **Intentional transformation:** flat stack becomes a V5 contents card and notices; **remaining model gaps:** always-included project/drawings are described in the intro rather than fake check rows, per-row byte totals and file-count/ZIP pills are not separate model data and were not invented. | `projectPackageUi.test.ts`, `projectPackage.test.ts`, `dialogL3FilesParity.test.ts`, `dialogCssContract.test.ts`; browser `verify-dialog-l3.mjs` |
| 4.3 Öppna projektpaket | Open-package flow keeps the shared `.package-destination-window`/`.package-progress-window` from 4.2 (now V5 cards) and existing dialogHost prompts/toasts for invalid/damaged/checksum/desktop-only outcomes | Checksum mismatch/use-current confirmation, missing/replaced destination loop, cancelled job cleanup, extract-vs-reuse confirmation and tool-set recipient prompt preserved; nothing overwrites before confirmation. **Remaining model gap:** the mockup's manifest table/file statuses are not wired to a manifest inspection dialog (the controller validates the manifest but the dialog API receives only name/path/exists/uncompressed size); none was invented. | `projectPackage.test.ts`, `projectPackageUi.test.ts`, `dialogL3FilesParity.test.ts`, `dialogCssContract.test.ts`; browser `verify-dialog-l3.mjs` |
| 6.3 Projektdiagnostik | `.project-doctor-dialog` = `.dlg.a-settings.h-settings` 1000×640 with four top tabs and count pills; tab bodies use `.d-head-row` headings/leads, `.d-card` project issue groups (`.d-row` with severity thumb), Sources `.d-table-wrap`/`.d-table.doctor-sources-table` (Source, Storage, Status, Action) with state `.d-pill`s and existing relink/copy actions, Loading `.d-card.doctor-load-list` rows (warn/success thumbs), Repairs head/issue card/repair selection card/preview `.d-row` changes; unused-copy cleanup card preserved | Project summary, applied-repair success notice, clean empty state, severity-grouped issue rows, source availability/unchecked/listing failure/cleanup notice + trash/folder hints, per-source relink/copy actions, unused managed-copy selection and confirmed cleanup, load dropped/repaired/empty rows, repair filters, shown count, repair kind checkboxes with counts, Select all shown, selection note, before/after preview cap and Apply only after selection, read-only/footer actions and zero mutation before explicit request preserved. **Remaining model gaps:** mockup re-check/reload buttons, source type/pages/checksum columns, per-issue View/Locate/Review actions, cross-tab explicit repair card in Project and load-page/OCR/copy-report rows have no matching doctor actions and were not invented; source actions stay disabled after in-memory repair until a saved copy exists. | `dialogL4DoctorParity.test.ts`, `projectDoctorSources.test.ts`, `projectDoctorRepairPreview.test.ts`, `projectDoctorTemplateRepair.test.ts`, `dialogCssContract.test.ts`, `flowHosts.test.ts`; browser `verify-dialog-l4.mjs`, a11y/touch/ui-scale |

- **Docs and screenshots:** `docs/architecture.md` and
  `docs/dialog-guidelines.md` describe the scoped package/doctor CSS and source
  map; user-guide/workflow prose needed no wording change (labels and flows
  preserved). `docs/screenshots/package.png` and `docs/screenshots/sv/package.png`
  were recaptured with the V5 contents card and manifest refreshed; unrelated
  capture churn was restored. No committed documentation screenshot covers the
  project doctor (manifest checked), so none was added.
- **Known gaps / findings:** no new product defect or out-of-scope register row;
  the mockup gaps above are presentation/model limits only.
- **Verification:** focused Vitest 11 files / 121 tests pass
  (`projectPackageUi`, `projectPackage`, `dialogL3FilesParity`,
  `dialogL4DoctorParity`, `projectDoctorSources`, `projectDoctorRepairPreview`,
  `projectDoctorTemplateRepair`, `dialogL4ReadingParity`,
  `dialogDesignLanguage`, `dialogCssContract`, `flowHosts`);
  `node scripts/verify-dialog-l3.mjs` verified 16 surfaces with the package
  contents card/checks/danger notice assertions and `node
  scripts/verify-dialog-l4.mjs` verified 16 surfaces with four doctor head rows
  in Steel dark/Light Green at 100/150/200 %; docs capture en/sv refreshed
  `package.png` and the manifest fingerprint. `check:local` 18/18 (unit 351
  files / 4182 tests, robustness 6 files / 120 tests, build); `check:affected`
  16/16 (robustness, browser smoke/tabs/import/canvas/count/touch/CSP, a11y,
  touch targets, UI scale, visual, docs dry run, Rust 226 tests); `check:full`
  34/34 (coverage 351 files / 4182 tests, dependency audit 4 accepted / 0
  unaccepted, performance budget, browser/a11y/touch/ui-scale/visual, Rust 226
  tests). Reliability checklist reports `ui-dialog-theme` and
  `agent-workflow-gates`, both covered by the gates. Machine-readable evidence
  lines are in the head commit/PR.
