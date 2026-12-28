![GridScalr — measure PDF plans, stay local](docs/social-preview.png)

# GridScalr

GridScalr is a local-first desktop app for opening PDF and TIF drawings,
calibrating their scale, measuring lengths and areas, and turning the result into
procurement quantities. Everything stays on your machine: no account, no cloud,
no telemetry.

**Website:** [majorjohndoe.github.io/gridscalr](https://majorjohndoe.github.io/gridscalr/) —
a bilingual landing page and feature tour with screenshots, requirements and
download links. The download button points to the current public release.

[![CI](https://github.com/MajorJohnDoe/gridscalr/actions/workflows/ci.yml/badge.svg)](https://github.com/MajorJohnDoe/gridscalr/actions/workflows/ci.yml)
[![Latest release](https://img.shields.io/github/v/release/MajorJohnDoe/gridscalr)](https://github.com/MajorJohnDoe/gridscalr/releases/latest)
[![License](https://img.shields.io/github/license/MajorJohnDoe/gridscalr)](LICENSE)
[![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20Linux%20%7C%20macOS-informational)](#requirements)

![GridScalr with a calibrated industrial floor plan, warehouse and office measurements and a selected warehouse area](docs/screenshots/hero.png)

## Download

Grab the newest build from [Releases](https://github.com/MajorJohnDoe/gridscalr/releases/latest):

| File | Use |
| --- | --- |
| `GridScalr_<version>_x64-setup.exe` | NSIS installer, recommended on Windows |
| `GridScalr_<version>_x64_en-US.msi` | MSI for managed Windows machines |
| `gridscalr.exe` | Portable executable, no installation |
| `GridScalr_<version>_universal.dmg` | macOS disk image, Intel and Apple Silicon |
| `GridScalr_<version>_universal.app.zip` | Portable macOS app bundle |
| `GridScalr_<version>_amd64.AppImage` | Portable Linux x86_64 build |
| `GridScalr_<version>_amd64.deb` | Debian and Ubuntu package |
| `gridscalr_<version>_amd64.tar.gz` | Linux x86_64 binary archive |
| `SHA256SUMS.txt` | Checksums for every downloaded file |

The builds are not code-signed or notarized. Read [Windows SmartScreen](#windows-smartscreen)
and [macOS Gatekeeper](#macos-gatekeeper) before the first launch.

## What it does

- Open PDF plans locally with PDF.js, or scanned TIF drawings: lossless
  CCITT G3/G4 and JPEG-in-TIFF passthrough plus greyscale and colour PackBits,
  LZW, Deflate and tiled scans, and **Replace source…** for a reissued scan with
  the same page mapping as a PDF. A colour scan's derived PDF is a rebuildable
  cache beside the project (schema 27), so the project file stays small and a
  missing cache is rebuilt from the scan; one enforced budget warns before the
  256 MB project limit.
- Open a project by double-clicking `.gridscalr` in Explorer or Finder in the
  installed builds, hand a drawing to an already running window, and keep the
  window size, position and maximised state between sessions.
- Keep several sheets in one project. Every new drawing appends pages after the
  existing ones by default, and a PDF or TIF dropped on the Pages panel lands at
  the drop line through the same page picker and preflight as one undo step.
  Import pages from another project with a thumbnail picker, a preflight report
  that relinks a moved source and verifies its page count and SHA-256, and
  page-scoped layers; keep optional source revision provenance, inspect it in
  Properties or the Markups table, and undo the whole import as one step.
  Reorder, insert, move, duplicate and delete pages from the page menu or the
  keyboard, with the target position named before an insert. A reorder, an
  insert and a drop are each one undo step.
- Keep visited sheets close at hand in the **Open** tab strip above the drawing.
  One preview tab follows the page you open, pin the pages you are working
  between, and close a tab without touching its page. Tabs are session state:
  they are never saved in the project and are lost when the project closes or
  the app restarts.
- See the state of every sheet at a glance. Compact page badges flag a changed
  source file, superseded pages, missing or stale OCR and a locked scale, and
  the Pages panel filters on those states with a live count for each.
- Validate every project before saving and after opening. A damaged file opens
  with a load report and a **Project doctor** that lists issues by severity and
  entity, filters them by severity, entity kind or repair availability, previews
  the duplicate renames and dangling references a repair would change, applies
  only the repair kinds you select, offers view-only open, saves a repaired copy
  and exports path-free diagnostics. The same dialog checks every source drawing
  as available, missing or changed with explicit relink and copy actions, and
  lists unused files in the project drawings folder so they can be moved to the
  operating system trash or a timestamped folder after confirmation.
- Calibrate each page against a known dimension, enter a printed 1:N scale, apply
  it to all pages, and lock a page scale against changes.
- Measure multi-segment lengths, radius, diameter, three-point arcs, angles,
  slopes, polygon volumes from area and depth, polygon areas, quick rectangles
  and ellipses, and count doors, windows, radiators, fixtures and custom object
  types as pieces, with a separate quantity row per type.
- Record your own property data on a measurement. Define text, number, number
  with unit, yes/no, date, single-choice and multi-choice fields in the
  **Takeoff workspace** under **Definitions → Fields** (the legacy
  **View → Takeoff settings…** entry opens the same workspace), restrict a
  field to item kinds, categories or count types, mark it required, give it a
  default and group fields into named sets that fill their defaults in one
  action. Typed inputs validate inline, a stored value that no longer matches is
  reported instead of reinterpreted, and a field's type cannot change while it
  holds values.
- Keep a register of buildings, floors, rooms and zones in the **Spaces** view of
  the **Takeoff workspace** (also opened by **View → Spaces…** or `Ctrl+Alt+R`).
  A room's area is derived from the visible area measurements linked to it, add
  minus subtract, so it is never a second copy of the drawing; a manual value is
  used only while nothing is linked. Create rooms from the room names already on
  measurements, fill space-scoped fields in the space form, and delete a space
  without deleting its measurements.
- Manage the takeoff in one full-window **Takeoff workspace**
  (`Ctrl+Alt+W`): **Schedules** for live takeoff tables from measurements or
  spaces, **Order** for procurement quantities, **Spaces** for the register, and
  **Definitions** for **Objects**, **Fields** and **Key figures** (there is no
  separate Schema tab; schedules, templates and placement live in **Schedules**).
  The dock (`Ctrl+Alt+S`) keeps a compact read-only preview of the KPI cards and
  the selected table; edit, place and export in the workspace. Its session state
  — active view, selected schedule and row, filters, grouping and scroll — is
  never written to the project. The workspace opens readable in a view-only
  session with editing controls disabled and the view-only reason shown. A
  project without a table shows a labelled preview with **Create takeoff table**
  and **Create takeoff table and place…**; opening the view never creates one.
  **Place on drawing…** puts a takeoff table on a drawing page, where it moves,
  resizes, rotates, locks and hides like any drawing item, updates when the
  drawing or the definition changes, continues a long range on a second table
  instead of clipping, and exports as vector text and lines in the drawing PDF.
  The placed table is drawn as a banded sheet with a grey header, group headers,
  subtotals and a grand total, and looks the same on the drawing and in the PDF.
  A one-row-per-item takeoff table also round-trips through **Export CSV…** and
  **Import CSV…** with stable IDs, a `Label [key]` header, a locale-aware
  delimiter and BOM, formula escaping and a dry-run conflict report; a grouped
  takeoff table exports read-only.
- Keep reusable tools in **Verktygslådan / Tool Chest** (`Ctrl+Alt+T`): user
  tool sets with icons, tags and optional colours across the project (schema
  31) and this computer, mixed tool types with copy-on-place placement, PNG/JPEG
  image tools with cached thumbnails and resource-backed placement, sanitized
  SVG tools with a strict XML allowlist, cached previews and true-vector
  canvas/PNG/PDF rendering, field-set tools with an explicit conflict preview, copy-only selection
  composition tools with a pointer group ghost, one-step multi-item placement
  and normal multi-selection editing, takeoff template reference tiles added from
  **Save as template…**, dynamic `{user}`/`{date}`/`{time}` text tokens, per-set
  `.gridscalr-tools` export/import and opt-in local sets in project packages.
  Copies are independent; the original always stays in its home.
- Snap to endpoints, midpoints and intersections between visible markup
  segments, with an adjustable screen-pixel threshold.
- Draw pen strokes, lines, arrows, rectangles, ellipses, highlights, revision
  clouds, callouts, stamps, revision deltas and text notes.
- Place searchable facility symbols from a built-in library of 52 original
  classic sign plates, rotate them, resize them by dragging a corner and give
  them an inspection status.
- Draw operation cards with 156 original stroke-only schematic symbols for
  instruments, valves, pumps, heat exchangers, ventilation, heating, district
  heating, cooling, domestic water, control and general notation. Add a free-text
  tag that follows the symbol, and filter the library between **Signs**,
  **Schematic** and **Special**.
- Format a selected word inside a text box with bold, italic, underline, size and
  colour while the rest of the box keeps its own style. Manage project line types
  and fit an overflowing schematic drawing back inside the sheet area.
- Organise everything in separate measurement and drawing layers with per-item
  visibility and locks, multi-select, bulk edits and a docked Markups table with
  saved views, filters and grouping. Nest layers into groups that inherit
  visibility and locking, collapse the tree, duplicate a group with its whole
  subtree and keep the hierarchy in the optional-content PDF export. The Pages,
  Layers and Markups lists share one focus, selection, drag, filter and collapse
  model, with every keyboard move announced and applied as one undo step.
- Review gross, deduction, net, waste and order quantities per category,
  room and page in the workspace **Order** view (**View → Order…** or
  `Ctrl+Alt+Q`), then export a CSV, an Excel workbook or a print-friendly PDF
  report. Add optional facility, client, project number, revision, author and
  notes plus a report logo in Project settings.
- Switch between English and Swedish in Preferences. The interface, reports,
  XLSX/CSV headings and number formatting follow the selected language, and the
  full in-app help — quick start, user guide, workflows and keyboard shortcuts —
  is available in both languages.
- Choose the default steel theme, Medium Gray, Light, Light Gray, Dark Gray, Navy or Slate,
  or follow the operating system light/dark preference. Themes change
  interface chrome and the canvas surround only; drawing content and PDF exports
  keep their colours.
- Open a synchronized reference pane showing the same page, a saved revision or
  a raw PDF drawing beside the primary canvas. Pan and zoom stay in step, and the
  reference page either follows the primary page or is set independently.
- Compare a saved revision in side-by-side or overlay mode, review changed,
  added and removed markups, hide the comparison panel while you work, and
  export a comparison PDF without touching either source drawing. A PDF drawing
  reference supports the same visuals and export without a markup diff.
- Search every page, run local English/Swedish OCR on scanned sheets, jump to a
  highlighted result, and keep the PDF and OCR indexes on your machine.
- Export the drawing as a flattened PDF with page ranges, crops, visible layers,
  labels and a legend, plus markups CSV, project JSON and PNG. For review in
  other PDF readers, optionally write visible layers as PDF optional-content
  groups or add review-only standard annotations; both are off by default and
  never replace the flattened drawing.
- Keep a drawing as a normal reference or copy it into the project, either per
  drawing or with **Consolidate drawings…**. A managed copy protects a shared or
  cloud-synced source from being changed or moved underneath the takeoff, and a
  source-changed banner offers explicit Reload, Use current, Relink and Copy
  into project actions. Replacing a managed source keeps managed mode, and the
  copy it supersedes is left on disk for the project doctor's explicit
  **Remove unused drawings…** action.
- Send the drawing PDF to a local mail client with **File → Send & share →
  Send by e-mail…**. The same drawing-export dialog runs first, the attachment
  is the same flattened PDF, and above 20 MB the app offers an explicit
  **Export to disk instead** choice. Webmail is out of scope because a `mailto:`
  link cannot attach a file; the browser fallback shows the entry disabled.
- Print the drawing with **File → Export → Print…**. It runs the same
  drawing-export dialog, writes the PDF into an app-cache `print-outbox/` and
  opens it in the PDF reader associated with `.pdf` files, where the operating
  system's print dialog lives. The app never selects a printer or prints
  silently, and the guide explains that the reader must use **100 %** scale, not
  Fit to page, for a measured sheet to keep its physical size.
- Share a project and its drawings as one portable `.gridscalr.zip` with a
  versioned manifest, relative links and SHA-256 checksums, then open the package
  on another machine without relinking. Managed drawings are included once and
  sender paths are cleared. A colour scan travels as its derived cache or as its
  original scan, never both, and the manifest states which form it carries.
  Reports and original TIF scans are opt-in.
- Run inside one production Content Security Policy with a reduced Tauri
  capability set, a shared canonical path guard, bounded project, drawing and
  package reads and writes — the package dialog shows the expected size and
  creation is refused over the 2 GiB uncompressed cap or without free space for
  the package plus a reserve — and a dependency advisory gate that blocks a new
  moderate advisory unless it is reviewed and accepted with an expiry date.
- Pan and zoom with the mouse, wheel, touchpad pinch or two-finger touch; one finger keeps drawing and selecting on a touchscreen.
- Keep the **File** menu scannable. **New project…**, **Open project…**, **Open drawing…** and **Open recent** lead, followed by the save commands, then the **Import**, **Compare**, **Send & share**, **Export** and **Maintenance** groups, and finally **Close project** and **Quit**.
- Undo/redo, conditional saves that preserve both versions on a conflict,
  automatic rolling backups and **Save a copy** exports, autosave recovery,
  recent files, and the user guide bundled under **Help**. A save conflict can
  show a read-only difference summary against the disk version without merging
  either file. **File → Maintenance → Conflicted copies…** lists the copies
  beside the project, opens one as its own project, compares it with the open
  project and deletes it after confirmation; discovery matches only the
  documented name, never follows a link and never deletes automatically.
- Control recovery and safety from the shell. **Preferences → Data** turns
  autosave on or off, sets a 15, 30 or 60 second interval, pauses it for the
  session and sets how many rolling backups to keep (2–10). A **Recovery
  center** lists every autosave and structural checkpoint with its time, size
  and base-version state so one record can be restored or deleted, and the
  store is bounded at 64 MiB per project and 256 MiB overall. **File →
  Maintenance → Backup manager…** restores a backup as a copy or replaces the
  open project, after locating any missing drawings, and deletes backups
  explicitly. A project that
  is open in another window opens **View-only**, where every edit is blocked
  until **Take over to edit** succeeds, and the saved/unsaved chip opens a
  project status popover with the last save and backup, the autosave interval,
  pending validation warnings, the recovery summary and the conflicted-copy
  count. The status bar also shows saved/unsaved state and source-file
  warnings, and Project settings reports the project size, image and OCR
  contribution, and source-drawing status.

Hidden items never render, hit-test or export. Locked items stay visible and
exportable but cannot be moved, edited or deleted. Derived quantities are always
calculated from item data.

## Keyboard shortcuts

The most used keys; the full list is in
[Shortcuts](docs/shortcuts.md) and **Help → Keyboard shortcuts** (`?`). On macOS,
use `Cmd` wherever `Ctrl` is shown, except for `Ctrl+Tab` / `Ctrl+Shift+Tab`,
which keep `Ctrl` because `Cmd+Tab` belongs to the system.

| Action | Shortcut |
| --- | --- |
| Select / pan / calibrate | `V` / `H` / `K` |
| Length / area / count | `L` / `A` / `C` |
| Symbol library | `B` |
| Undo / redo | `Ctrl+Z` / `Ctrl+Shift+Z` |
| Fit page / actual size | `Ctrl+0` / `Ctrl+1` |
| Save / save as | `Ctrl+S` / `Ctrl+Shift+S` |
| Markups list | `Ctrl+L` |
| Takeoff workspace | `Ctrl+Alt+W` |
| Order | `Ctrl+Alt+Q` |
| Takeoff | `Ctrl+Alt+S` |
| Spaces | `Ctrl+Alt+R` |
| Tool Chest | `Ctrl+Alt+T` |
| Switch open-page tab | `Ctrl+Tab` / `Ctrl+Shift+Tab` |

The **Pages**, **Layers** and **Markups** lists share one interaction model:

| Action | Shortcut |
| --- | --- |
| Focus and move through rows | `Tab`, then `ArrowUp` / `ArrowDown` / `Home` / `End` |
| Add a row to the selection or select a range | `Ctrl` / `Cmd` + click, `Shift` + click |
| Open the row menu | `Shift+F10` or the Menu key |
| Rename the focused row | `F2` |
| Move a page or layer among its siblings | `Alt+Up` / `Alt+Down` |
| Move it to the first / last sibling | `Alt+Home` / `Alt+End` |
| Nest a layer under the layer above / move it out of its group | `Alt+Right` / `Alt+Left` |
| Open or close the focused group | `ArrowRight` / `ArrowLeft` |
| Insert a page before / after the current page | `Alt+PageUp` / `Alt+PageDown` |
| Move the current page to another position | `Alt+Shift+M` |
| Duplicate the selected pages | `Alt+Shift+D` |
| Delete the selected pages | `Alt+Shift+Delete` |

## Screenshots

| Measure and annotate | Review quantities |
| --- | --- |
| ![Length tool active with the Layers panel and measurement context](docs/screenshots/measure.png) | ![Order view of the takeoff workspace with deductions, waste and order quantities](docs/screenshots/quantities.png) |
| **Drawing and measurement layers.** Tools stay on the matching layer type, with categories, rooms and deductions. | **Live procurement quantities.** Review gross, deduction, net, waste and order quantities before export. |

| Markups and layers | Drawing export |
| --- | --- |
| ![Revision cloud around a loading dock, a callout at the entrance and an inspected stamp on a drawing layer](docs/screenshots/markups.png) | ![Drawing export dialog with pages, crop, layers and legend options](docs/screenshots/export.png) |
| **Field annotations.** Revision clouds, callouts, stamps and text notes live on drawing layers. | **Controlled PDF output.** Choose pages, crop, visible layers, labels and an optional legend. |

| Markups list | Workflows in the app |
| --- | --- |
| ![Docked Markups list with a saved view, building/floor/room groups and configurable columns](docs/screenshots/markups-list.png) | ![Help workflows for operations technicians and technical property managers](docs/screenshots/workflows-help.png) |
| **Find every item.** Search, select and navigate measurements and drawings across all pages. | **Task-oriented help.** The same guides ship inside the app under **Help**. |

| Takeoff and takeoff tables | Rooms and spaces |
| --- | --- |
| ![Takeoff dock with four key figures, a takeoff table picker and a compact read-only preview table](docs/screenshots/takeoff-tab.png) | ![Spaces view of the takeoff workspace with a building, floors and rooms, measured and manual area badges](docs/screenshots/spaces.png) |
| **One live view.** Four key figures and a compact preview in the dock; the full workspace edits, places and exports without storing a second copy. | **Areas from the drawing.** A room's area is derived from the visible area measurements linked to it. |

| Custom fields | Excel round-trip |
| --- | --- |
| ![Custom fields dialog with typed measurement fields and a field set](docs/screenshots/fields.png) | ![Import takeoff table CSV dialog with a changed row and its before and after values](docs/screenshots/schedule-csv.png) |
| **Your property data.** Typed fields, field sets and inline validation on every measurement and space. | **Safe round-trip.** Export a one-row-per-item takeoff table, edit it in Excel, review the dry run and import one undo step. |

| Reference pane | Excel handoff |
| --- | --- |
| ![Primary canvas and a read-only reference pane showing the same plan at the same pan and zoom](docs/screenshots/split-view.png) | **Procurement workbook.** Export summary, category, room, page, markup and source-notes sheets from the same takeoff data. |
| **Compare while you work.** Choose the same page, a revision or a PDF drawing; the reference follows every pan, zoom and page change and never edits the project. | **No second source of truth.** The XLSX workbook is generated on demand from the measurements. |

| Revision or drawing comparison | Full-text search |
| --- | --- |
| ![Current plan overlaid with a reference revision and a comparison panel listing changed, added and removed items](docs/screenshots/compare.png) | ![Search panel with an Office query and a highlighted match on the drawing](docs/screenshots/search.png) |
| **Review before you act.** Switch between side-by-side and overlay, follow warnings, and jump to every changed item. A PDF drawing reference compares the visuals only. | **Find text fast.** Search PDF text layers or run local OCR on scans, then highlight the exact result on the plan. |
| **No merge, no source changes.** The reference stays session-only and both drawings remain read-only. | **Local index.** PDF text is indexed in memory; OCR words are stored in the project for reuse. |

More screens, including the Markups table, the symbol library, revision
comparison, full-text search and the in-app workflows, are captured in
[docs/screenshots](docs/screenshots).

## Themes

GridScalr ships with seven interface themes. Steel is the default; the
others are one click away in **Settings → Preferences → General**.

| Default (steel) | Medium Gray | Light |
| --- | --- | --- |
| ![Steel theme with the industrial demo plan](docs/screenshots/theme-steel.png) | ![Medium gray theme with the industrial demo plan](docs/screenshots/theme-medium-grey.png) | ![Light theme with the industrial demo plan](docs/screenshots/theme-light-green.png) |
| **Light Gray** | **Dark Gray** | **Navy** |
| ![Light gray theme with the industrial demo plan](docs/screenshots/theme-light-grey.png) | ![Dark gray theme with the industrial demo plan](docs/screenshots/theme-dark-grey.png) | ![Navy theme with the industrial demo plan](docs/screenshots/theme-navy.png) |
| **Slate** | | |
| ![Slate theme with the industrial demo plan](docs/screenshots/theme-slate.png) | | |

The theme images are regenerated with `npm run docs:capture` as part of the
release documentation pass, so they always show the current interface.

## Requirements

- Node.js 22.12 or newer (tested with Node 24)
- npm 10 or newer
- Rust 1.89.0 or newer
- [Tauri 2 platform prerequisites](https://v2.tauri.app/start/prerequisites/)

On Debian or Ubuntu:

```bash
sudo apt update
sudo apt install -y \
  build-essential curl wget file pkg-config \
  libwebkit2gtk-4.1-dev libgtk-3-dev \
  libjavascriptcoregtk-4.1-dev libsoup-3.0-dev \
  libayatana-appindicator3-dev librsvg2-dev patchelf
```

## Install and run

```bash
npm ci
npm run tauri dev
```

Browser-only UI work:

```bash
npm run dev
```

The browser fallback reads files through the picker and downloads exports. It
cannot use native paths, recent files or autosave recovery; the desktop build is
the product.

Production builds:

```bash
npm run build                        # type-check and build the Vite frontend
GRIDSCALR_SOURCEMAPS=1 npm run build # frontend build with source maps
npm run tauri build                  # desktop app and platform bundles
npm run tauri build -- --no-bundle   # desktop binary only
```

## Try the sample drawing

`fixtures/industrial-plan.pdf` is a reproducible three-sheet A3 sample: a
ground-floor warehouse and office plan at 1:100, a mezzanine at 1:50 and a site
plan at 1:400, with a 10.00 m calibration dimension on page 1.

`fixtures/demo-project.gridscalr` is a calibrated takeoff with categories, rooms,
deductions and drawing annotations, plus a fourth page that is an operation card
sheet (driftkort) with 146 schematic symbols, lines and texts. Open it in the
desktop app to explore every panel with realistic sample data. Regenerate the sample set with:

```bash
npm run fixture     # fixtures/industrial-plan.pdf
npm run docs:demo   # fixtures/demo-project.gridscalr
```

## Documentation

| Document | Contents |
| --- | --- |
| [Quick start](docs/quick-start.md) | The short workflow for a new project. Swedish version: [Snabbstart](docs/quick-start.sv.md). |
| [User guide](docs/user-guide.md) | The full workflow, panel by panel. Same content as **Help** in the app. |
| [Workflows](docs/workflows.md) | Task-oriented guides for site work and technical property management. |
| [Shortcuts](docs/shortcuts.md) | Every keyboard shortcut. |
| [Architecture](docs/architecture.md) | Source map, design choices, tests and fixtures. |
| [Dialog design guidelines](docs/dialog-guidelines.md) | Shared shell, surfaces, controls, content rules and checks for every dialog. |
| [Testing](docs/testing.md) | Test layers, fuzzing, visual regression and manual visual review. |
| [Architecture decisions](docs/adr/README.md) | Accepted ADRs for modules, packaging, localization, release and performance. |
| [Glossary](docs/glossary.md) | Canonical English and Swedish product terms. |
| [Project files](docs/project-file.md) | The `.gridscalr` format, schema history and migration rules. |
| [Multi-issue workflow](docs/plan/conductor-prompt.md) | Conductor and worker prompts for multi-phase, multi-issue work. |
| [Known limitations](docs/limitations.md) | What the app deliberately does not do yet. |
| [Releasing](docs/releasing.md) | The manual release checklist. |
| [Roadmap](docs/roadmap.md) | Shipped milestones, foundation workstreams, the 1.0 quality gate and open decisions. |

The same reference material ships inside the app: **Help → User guide**,
**Help → Workflows**, **Help → Keyboard shortcuts** and **Help → About**, which
reports the running version and the project-file schema read from the code.
**Help → Diagnostics** holds **Copy diagnostics**, **Report a problem…** and the
opt-in **Performance panel**.

## Privacy and security

GridScalr reads drawings from disk and writes only where you ask it to. There is
no network access, no account, no telemetry and no automatic update service. The
source PDF or TIF is never modified; every save and export resolves real paths,
including symlinks and junctions, and refuses to overwrite any document that
belongs to the project. Project files are replaced atomically, so a failed save
keeps the previous file. Project data autosaves to a local IndexedDB recovery
store, scoped by project and app instance with the base file hash and pruned to a
64 MiB per-project and 256 MiB total byte budget, so a large project cannot
exhaust browser storage. Autosave can
be turned off, given a 15, 30 or 60 second interval, or paused for the session in
**Preferences → Data**. In the desktop
shell, `src-tauri/src/project_write.rs` owns conditional writes and file stamps,
`src-tauri/src/project_lease.rs` owns the advisory sidecar lease, and
`src-tauri/src/project_backup.rs` owns app-data backups with their origin
metadata, retention and delete commands. The backup manager in
`src/features/saveIntegrity/` lists, restores, replaces and deletes them; the
kept count is a 2–10 preference applied on the next successful save.
`src-tauri/src/conflicted_copy.rs` lists and deletes only files named like a
conflicted copy of the open project in its own folder, refusing a symbolic link
and the project's own file; `src/features/conflictedCopies/` opens, compares and
deletes them after confirmation. The
`src/features/sessionRecovery/` module owns recovery records, the recovery center,
view-only open, takeover and the external-change watcher; `src/features/viewOnly/`
holds the inspection-tool rule and the view-only panel guard, and
`src/features/statusOverview/` builds the save, backup, autosave and validation
popover. The
`src/features/projectIntegrity/` module owns the shared pre-save/load validator
surface, the repair planner with its filters and preview, the project doctor,
source availability and explicit
unused managed-copy cleanup, load-report presentation and path-free diagnostics;
`src/model/integrity.ts` holds the pure rules.
`src/features/perfMonitor/` owns the opt-in performance recorder — frame
sampling, long-task observation and the named spans `serialize`, `shell-render`,
`canvas-redraw`, `pdf-raster`, `pdf-render`, `tile-render`, `tile-cache-hit`,
`pdf-operator-list`, `thumbnail`, `autosave-write` and `project-open` — the
movable panel with its 30 s sparkline, and the support summary that **Copy
diagnostics** appends. It is off until enabled in **Preferences →
Diagnostics**, reads the same budget functions the app already enforces, and
reports counts, durations and sizes only, never a project name, item label or
path.
`src/features/gestureRender/` reuses the previous content raster while a pan or a
wheel zoom is in flight, transforming it with the gesture instead of redrawing
every item, and redraws for real once the gesture settles (pointerup, or 120 ms
after the last wheel event). The `interaction` canvas stays live throughout, so
selection handles, the marquee, snapping and the draft overlay never lag. The
read-only reference pane mirrors the primary's gesture edges through the same
feature, so a split-view pan also reuses the reference raster. At rest the output
is unchanged.
`src/features/displayLevels/` keeps one whole-page bitmap per page and zoom
octave in memory (128 MiB, least recently used) so that a pan past the crop
margin and a return to a visited zoom blit a page image instead of rendering the
PDF again. A level is only built when its whole page fits the level caps and it
can reach the view's own scale, so a level never makes the resting image softer;
the exact crop still renders whenever no level is sharp enough. It is display
state only: never measured, printed, exported or written to the project file.
`src/features/tileCache/` rasterises the primary canvas crop as 512 CSS px tiles
in visible-first order, paints the first tile as soon as it exists and keeps a
128 MiB RGBA cache evicted by distance from the viewport. The tile path stays
primary-only; the reference pane, split view, comparison and every read-only
canvas use the full-page PDF raster, which is also the fallback when
`createImageBitmap` or `OffscreenCanvas` is missing. When a crop exceeds the
raster caps, the capped scale cannot share the tile lattice's device phase, so
that view uses the single full-page path rather than two rasters that cannot
match.
The fields and spaces features in `src/features/fields/` and
`src/features/spaces/` own typed property definitions, field sets, the room
register and derived room areas; `src/features/schedules/` reads `spaceAreas()`
rather than recomputing a room area. The schedule feature owns the live table,
the builder, placement, the standard-table factory
(`standardScheduleDraft` in `model/definition.ts`) and the
`Create takeoff table` / `Create takeoff table and place…` actions, the CSV
round-trip (`csv.ts`, `csv/` and `csvUi.ts`) and
one shared layout for canvas and PDF. `src/features/dialogHost/` owns the movable,
non-modal dialog window: stacking, header drag, viewport clamping, focus return,
Escape routing and destructive-target revalidation
([ADR 0017](docs/adr/0017-movable-non-modal-dialogs.md)); its additive V5 layer
adds the compact `.dlg` shell, top-tab/side-rail/Help navigation, archetype sizes
and shared `.d-*` primitives in `src/styles/dialogPrimitives.css` and the other
`dialog*.css` files. All 40 Före/Efter dialog pairs use that V5 layer (L2–L4),
including the recovery, backup, raw-SVG fallback, Help, report-a-problem,
project-doctor and compare surfaces; the shared host keeps the legacy `.modal`
builder for compatibility and non-inventory legacy surfaces.
`src/features/transientOverlay/` owns the monotonic registry that stacks tool
flyouts, top menus and popovers above the dialog band and routes Escape to the
topmost surface, so no host is identified by a CSS class name.
`src/features/helpTip/` owns the contextual (?) help control used across the
workspace and dialogs: pure flip/clamp placement, a body-portalled popup
registered with the transient overlay (so no dialog boundary clips it), and
hover, keyboard-focus and click/tap opening with Escape dismissal.
`src/features/takeoffWorkspace/` owns the full-window **Takeoff workspace**:
its pure navigation/alias, session, readiness, row-basis and link models, the
controller and the UI for **Schedules**, **Order**, **Spaces** and
**Definitions** (**Objects**, **Fields**, **Key figures**), with view-only
gating, responsive drawers (three panes at 1440 px and wider, compact rails
from 1200–1439 px, header-toggled overlay drawers below 1200 px, down to the
1040 × 680 minimum window) and session-only view state. Nested editors stay
existing movable, non-modal dialogs over the workspace. The legacy
**Takeoff settings…**, **Order…**, **Spaces…** and **Open takeoff
workspace…** menu entries alias into the same window.
`src/features/takeoffSettings/` owns the shared Objects editor and object
defaults, add/edit/reorder/delete builders and card feed model that the
workspace **Definitions** view mounts; `src/features/schedules/` supplies the
schedule panel, builder, placement, compact read-only dock preview and CSV
round-trip. The CSV import is bounded to a UTF-8 file of 10 MB and 20 000 rows,
updates existing rows by stable ID and applies as one undo step.
`src/app/exportFlows.ts` writes the schedule CSV; `src/app/summaryFlow.ts`
opens the import dialog. `src/features/takeoffTemplates/` owns schema-29
takeoff templates: the pure snapshot/apply/execute model, the factory
catalogue, the **New takeoff job…** wizard in the workspace **Schedules**
header and save-as-template into the project or the app-local template
library, including the optional reference tile in a compatible Tool Chest set.
`src/features/rawSvgRaster/` owns the raw SVG fallback raster pipeline:
intrinsic-aspect-aware 256–4096 px display buckets from the placed rectangle,
view zoom and DPR, a session-only 128 MiB LRU bitmap cache keyed by content
hash, target box, lowercase default colour and renderer version, one
single-flight native render at a time with immediate 256 px preview, 120 ms
settle sharp renders and gesture reuse, PNG/IHDR validation and structured
timeout/error notices with per-placement stale-colour cancellation. The canvas,
PNG composition, ghost preview, thumbnail and PDF adapters draw only the
native-rendered bitmap with ordinary layer/item visibility, lock, opacity,
rotation and crop rules; PNG composition culls to the visible viewport and fails
explicitly if a required bitmap is missing, and PDF embeds an intrinsic-aspect
300 DPI-capped raster image and fails with a localized error naming affected
items instead of omitting or drawing black. The browser fallback draws a
neutral dashed outline and refuses raw export.
Raw markup never reaches `Image`, the DOM or an SVG API.
`src/features/toolChest/io/rawSvgToolIntake.ts`, `rawSvgTools.ts`,
`rawSvgResources.ts`, `placingRawSvg.ts` and `ui/rawSvgFallbackDialog.ts` own the
explicit Tool Chest fallback flow: accepted SVGs keep the normalized vector path
unchanged, a sanitizer-rejected file gets a per-file **Use raw raster
fallback…** action and confirmation naming the file and the storage, native
renderer, paint, limit, raster-PDF and browser-fallback rules, `svg_inspect_raw`
and the 256 px `#7aa2f7` native preview render run before one project or library
write, dismissal while validation is pending or a rejection stores nothing,
and the browser fallback disables the action with a visible desktop-only
explanation. Confirmed raw tools carry a **Raw** badge and native raster
preview, dedupe source bytes by hash, save from a placed rawSvg item, copy
between homes, exchange in v2 and package with the project without exposing raw
markup to the DOM.
`src/features/toolChest/model/imageTool.ts` and `model/imagePlacement.ts` own
image-tool payloads, content references, placement geometry and temporary
session overrides; `io/imageToolIntake.ts` reuses the image import limits and
hashes final bytes, `io/imageThumbnails.ts` lazily fills the evictable
thumbnail cache, and `imageTools.ts` drives intake/save placement across both
homes. Image tools place ordinary embedded image items through the shared
canvas, PNG and PDF visibility, layer-order and lock paths.
`src/features/toolChest/ui/manager.ts` and the `ui/manager/` modules own the
shared workspace **Manage Tool Chest** dialog: the three-pane library filter
tree with both homes and schema-34 ordered subgroups, single-row toolbar,
portfolio gallery and grouped table, single/multi/set inspector, move/copy
dialog, drag-and-drop with a floating Move/Copy hint, empty-state example
table, and the exchange, package, storage and help tabs. Pure subgroup,
manager, transfer and drag rules live in `model/groups.ts`,
`model/groupMutations.ts`, `model/toolTransfers.ts`, `model/manager.ts` and
`model/drag.ts`; `groupActions.ts` and `managerActions.ts` keep project bulk
actions one undo step and local writes immediate. The shared dialog shell lives
in `features/dialogHost/`: legacy `.modal` construction (`shell.ts`, `surface.ts`)
and the additive V5 `.dlg` shell, tabs/rails, archetype sizes and `.d-*`
primitives (`v5Model.ts`, `v5Navigation.ts`, `v5Controls.ts`, `v5Choices.ts`, `src/styles/dialogPrimitives.css`,
the other `dialog*.css` files and the feature-layer layouts in
`dialogL3*.css`/`dialogL4*.css`), with semantic `--dialog-*` theme roles in
`src/styles/tokens.css` and the themes. Shared V5 workspace layouts live in
`dialogWorkspacePatterns.css` and `dialogWorkspaceGallery.css`; legacy `.modal`
remains the compatibility fallback for non-inventory surfaces. Schema 34 adds additive `ToolSet.groups` and `ToolChestTool.groupId`;
its deterministic 33 → 34 migration adds nothing, copies remap group ids with
fresh ids and `copiedFrom`, and duplicate, missing or cross-set group references
are preserved and reported by the doctor with explicit repairs.
`src/features/openPages/` owns the session-only open-page tab strip: the single
preview tab, pinning, the ordered open set with its prune and neighbour rules,
the tab and page-card menu entries, roving keyboard focus, and the 35 px row
between the title row and the workspace. Tabs are never written to the project
file.
`src/features/shareByEmail/` reuses `src/pdf/drawingExport.ts`, the one shared
drawing-PDF builder behind File → Export → Drawing PDF, so both paths apply the
same visibility, locking, crop, label and legend rules. `src-tauri/src/mail_send.rs`
writes the app-cache `mail-outbox/` attachment and guards every reveal, while
`src-tauri/src/mail_launch.rs` holds the per-OS launch plans with argument
arrays only; a shell is never involved.
`src/features/printSheet/` reuses the same dialog and builder, then hands the
PDF to the OS PDF reader. `src-tauri/src/print_sheet.rs` owns the app-cache
`print-outbox/` and the per-OS handoff (`explorer.exe`, `open`, `xdg-open`, each
with the path as one argument), and `src-tauri/src/pdf_outbox.rs` holds the safe
leaf name and retention prune shared with the mail outbox.
`src/model/layerHierarchy.ts` holds the pure layer-tree, effective visibility
and locking rules, and `src/features/layerTree/` exposes the panel tree rows,
inherited-state reasons, drag and keyboard nesting, subtree duplication and the
deletion and page-removal rules.
`src/pdf/export/ocg.ts` writes optional-content groups, `src/pdf/export/annotations.ts`
writes review-only annotation dictionaries, and `src/features/saveIntegrity/compare.ts`
builds the read-only conflict comparison. None of them writes project data or a
source drawing. The `tests/robustness/` gate exercises seeded page and save
sequences, competing writers, the committed `fixtures/legacy/` schema 1–34
corpus and source storage; run it alone with `npm run test:robustness`.

The desktop shell enforces one production Content Security Policy as an HTML
response header, with no development origin: see
[`security/policy.json`](security/policy.json) and
[`docs/security-policy.md`](docs/security-policy.md). Every Tauri capability has
a documented call site, and the PDF.js and Tesseract workers inherit the page
policy through blob shims. `npm run check:security` fails when a directive or
permission changes without that record; `npm run test:csp` verifies the policy in
a browser. `npm run check:dependencies` audits the npm and Rust lock files on
every pull request and before a release build, and fails on a new advisory at or
above moderate unless it is accepted in a reviewed allowlist with a reason and
an expiry date. Every GitHub Actions reference in `.github/workflows` is pinned
to a commit SHA with its release in a comment, and `npm run check:actions`
rejects a tag, a branch or a short SHA.

See [SECURITY.md](SECURITY.md) for the threat model and the private reporting
channel.

## Windows SmartScreen

The installers are not code-signed. Code-signing certificates for Windows cost
several hundred euros per year, which is not justified for a pre-1.0 project
funded out of pocket. As a result Windows may show **"Windows protected your PC"**
or a browser warning the first time you run the installer.

To proceed: choose **More info → Run anyway**. To verify that the file is the one
published here, compare its SHA-256 hash with `SHA256SUMS.txt` on the release
page:

```powershell
Get-FileHash .\GridScalr_<version>_x64-setup.exe -Algorithm SHA256
```

Unsigned builds also trigger more false positives in some antivirus engines. If a
hash does not match, do not run the file and report it through
[SECURITY.md](SECURITY.md).

## macOS Gatekeeper

macOS builds are not notarized either. On first launch macOS may say that
GridScalr cannot be opened because the developer cannot be verified. Open
**System Settings → Privacy & Security**, choose **Open Anyway**, and confirm.
The DMG is universal, so the same download runs on Intel and Apple Silicon.
Verify the `.dmg` or `.app.zip` against `SHA256SUMS.txt` with
`shasum -a 256` before opening it.

The macOS artifact is built and checked on CI's macOS runner: the job mounts the
DMG, proves the binary is universal, matches the bundle version to the release
and verifies both checksums. The unsigned app has not been installed on Apple
hardware, so the Gatekeeper path above is documented from the platform's
behaviour rather than verified on a Mac. Treat a physical macOS install as
unverified until that changes.

## Project status

<!-- schema-freeze: 34 -->

GridScalr is pre-1.0 and uses schema 34 for project files. Schema 34 adds
ordered subgroups (`ToolSet.groups`) and optional tool subgroup membership
(`ToolChestTool.groupId`) to Verktygslådan for the redesigned manager, with an
additive 33 → 34 migration that adds nothing to existing projects and reports
duplicate, missing and cross-set group references through the project doctor.
Schema 33 added the explicit content-addressed `rawSvg` asset and resource kind
for the explicit native-renderer fallback (ADR 0021): bounded raw SVG source bytes travel only
as an opaque base64 data URL keyed by the lowercase SHA-256 of the decoded
bytes, with trusted intrinsic width and height, and are never mixed with
normalized `svg` artwork. Model and UI code never parse, render or insert raw
markup into the DOM. The bounded native Rust renderer commands (`svg_inspect_raw`
and `svg_render_raw`) inspect and rasterize these bytes on the desktop shell; the
shared raster cache/canvas/PNG/PDF pipeline, previews and the explicit Tool Chest
per-file confirmation flow are implemented, with the browser fallback disabling
the raw action with a desktop-only explanation while supported vector SVGs keep
their true-vector path. Its 32 → 33 migration adds nothing to existing projects.
Schema 32
extended the normalized sanitized SVG artwork from schema 31 with optional local
`clipPath` definitions and references, with an additive 31 → 32 migration that
adds nothing to existing projects. Schema 31 adds the Phase 2 Verktygslådan
resource contract on top of schema 30: image, SVG, field-set and selection tool
shapes, copy-only selection composition placement with content-addressed
image/SVG references, content-addressed asset descriptors (`kind`, `sha256`)
and normalized sanitized-SVG primitive artwork, with an additive 30 → 31
migration that adds nothing to existing projects. Schema 30 added the optional
project Verktygslådan tool chest (`toolChest`) and the optional per-item
`dynamicText` token record on top of schema 29, which added stored takeoff
templates and a per-item takeoff-exclusion flag. Schema 28 is the frozen 1.0
format: a project written by the 1.0 release or any later 1.x always loads in
every later 1.x, older projects migrate automatically, and every later schema
bump ships a deterministic migration.
Schema changes are migrated automatically when an older
project is opened. Interfaces can still change between minor versions. The
[roadmap](docs/roadmap.md) lists what is done and what is
deliberately deferred.

1.0 is deferred and remains a quality gate, not a schedule. It covers Windows, macOS and Linux
artifacts, English and Swedish UI, portable `.gridscalr.zip` project packages,
tested large-project performance, and production-ready save, recovery and source
handling. Architecture decisions are recorded in [docs/adr](docs/adr/README.md).

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) for the setup,
the checks CI runs, the commit style and the documentation policy. The short
version:

```bash
npm test -- --run
npm run test:robustness
npm run lint
npm run build
npm run check:docs
cargo check --manifest-path src-tauri/Cargo.toml
```

`npm run test:robustness` is the focused gate for page identity, competing
saves, the schema 1–34 migration corpus and source storage; the normal test
suite includes the same files. See [docs/testing.md](docs/testing.md).

Never attach real customer drawings to an issue or a pull request.

## License

[MIT](LICENSE) © 2026 MajorJohnDoe. Third-party components are listed in
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Acknowledgements

Built with [Tauri](https://tauri.app), [PDF.js](https://mozilla.github.io/pdf.js/),
[pdf-lib](https://pdf-lib.js.org) and TypeScript. The facility symbols are
original vector illustrations drawn for this project; they are not certified
SS-EN ISO 7010 reproductions and not reproductions of SS-EN ISO 14617 or
IEC 60617.
