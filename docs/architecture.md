# Architecture

GridScalr is a Tauri 2 desktop shell around a TypeScript frontend. The frontend
owns the project model, rendering and interaction; Rust performs atomic file
writes, canonical path checks and streaming project-package creation and
extraction. There is no server, database or background service.


```text
src/
  app/App.ts             application wiring, file flows, shortcuts
  app/referenceController.ts reference pane, comparison session and comparison PDF lifecycle
  app/exportFlows.ts     CSV, XLSX, PDF, PNG and JSON export orchestration
  app/selectionActions.ts selection, bulk edits and item commands
  app/documentImport.ts  PDF/TIF import, password retries and checksum checks
  app/searchController.ts search panel, text index and OCR run loop
  app/openTarget.ts      re-export of the shared dropped and opened file classification
  app/droppedDrawingFlows.ts PDF/TIF Pages-panel drop through the project-import selection, preflight and commit
  app/pageDropSetup.ts   binds the Pages-panel file-drop controller to the import host
  app/sheetFlows.ts      operation-card sheet creation, add-page (including crop excerpt) and paper changes
  app/imageFlows.ts      image insertion and target-layer selection
  app/documentFlows.ts   PDF/TIF/project loading and source-page selection
  app/pageFlows.ts       page navigation, duplicate/delete and project reset
  app/scaleFlows.ts      calibration, manual scale and fit-to-area actions
  app/packageFlows.ts    package host adapter and packaged-project opening
  app/projectImportFlows.ts project page import, partial imports and history-aware commit
  app/projectImportSource.ts source project document loading, previews and missing-file recovery
  app/rendererDocuments.ts renderer/proxy cache that keeps import undo and redo instant
  app/rendererSync.ts    single store listener that derives renderer page order and document reconcile
  app/flowHosts.ts       flow host factories and the renderer-sync callbacks App hands to the flow modules
  app/diagnosticsFlows.ts diagnostics text, copy and report flow
  app/recoveryHost.ts   session-recovery host wiring for autosave, leases and banners
  features/              feature modules; see docs/adr/0001-feature-modules.md
  features/countTypes/index.ts public surface for the counted-object rows of the workspace Definitions Objects view
  features/countTypes/ui.ts counted-object V5 rows: rename, glyph, usage, compact edit row and delete request
  features/projectPackage/model.ts package manifest validation, safe archive names and portable project paths
  features/projectPackage/controller.ts package creation and open-package flows, checksums and progress
  features/projectPackage/ui.ts V5 package contents, destination and progress dialogs
  features/projectPackage/ipc.ts Tauri package command wrappers and progress channels
  features/projectImport/model.ts source-page inspection, import planning and commit
  features/projectImport/merge.ts category, count-type, line-type, asset and document merge helpers
  features/projectImport/ui.ts graphical source-page picker with lazy previews
  features/projectImport/preflightUi.ts movable V5 import preflight dialog, relinking and explicit confirmation
  features/projectImport/preflightTable.ts V5 preflight source table, status pills and counts card
  features/listInteraction/ shared list selection, drag, drop line, keyboard move, filter and collapse rules
  features/importProvenance/ read-only provenance summary, Properties block and conditional Markups column
  features/measurementFlyout/model.ts pure capability, page-scoped target-layer and summary rules
  features/measurementFlyout/controller.ts count-preset apply, save and delete as one undo step
  features/measurementFlyout/ui.ts the one New measurement settings panel with the layer and area-shape pickers
  features/projectIntegrity/ shared validator, doctor loop, load report, source availability and unused-copy cleanup
  features/projectIntegrity/repairPlan.ts repair planner: the concrete change plan the preview and the copy share
  features/projectIntegrity/repairFilter.ts pure severity, entity-kind and repair-availability filters
  features/projectIntegrity/repairUi.ts V5 repair cards, filters, selection and before/after preview
  features/projectIntegrity/sourceModel.ts pure source snapshot and canonical referenced/orphan classification
  features/projectIntegrity/sourceAvailability.ts source checks, doctor source actions and verified unused-copy removal
  features/projectIntegrity/sourceUi.ts localized doctor source table, orphan selection and cleanup request
  features/pageReorder/ page-card drag, multi-selection, document drop plan and keyboard reorder
  features/pageFileDrop/model.ts Pages-panel file-drop target classification and pointer rules
  features/pageFileDrop/controller.ts Pages-panel PDF/TIF drop listeners, shared drop line and rejection messages
  features/pageStatus/ pure page badges and status filters derived from project and source state
  features/pageWindow/ pure window rule, session scroll position and page range/jump controls
  features/pageMenu/ page card menu, insert/move targets and page keyboard commands
  features/openPages/ session-only open-page tab strip: pure open-set and tab-reorder rules, tab and page menu models, keyboard navigation, drag order, page-card pin drop, hover preview, store wiring and the N4 row
  features/gestureRender/index.ts public surface for gesture-time content raster reuse
  features/gestureRender/model.ts pure settle rule: the idle window before the real redraw
  features/gestureRender/controller.ts gesture state, raster transform and content capture/paint
  features/gestureRender/signal.ts primary-to-follower view-gesture signal for the split reference pane
  features/tileCache/index.ts public surface for the primary-canvas tile raster
  features/tileCache/model.ts pure device-pixel grid, zoom bucket, visible-first order, 128 MiB budget and distance eviction
  features/tileCache/crop.ts pure page-space crop, device-grid alignment and expand-then-clamp scale resolution
  features/tileCache/controller.ts visible-first queue, cancellation, ImageBitmap with canvas fallback and composition paint
  features/tileCache/render.ts clipped-viewport render adapter shared with PdfRenderer.renderCrop
  features/tileProbe/index.ts public surface for the debug-only tile-path verification probe
  features/tileProbe/model.ts pure raster comparison, edge tolerance and centred-view rules
  features/tileProbe/controller.ts packaged tiled-versus-whole-page capture loop per zoom level
  features/displayLevels/index.ts public surface for the in-memory whole-page level cache
  features/displayLevels/model.ts pure octave index, level pixel cap, sharpness rule and LRU selection
  features/displayLevels/controller.ts build, reuse and evict one whole-page level per page and octave
  features/saveIntegrity/index.ts public surface for conditional saves and backups
  features/saveIntegrity/stamp.ts runtime file stamp, version comparison and conflicted-copy names
  features/saveIntegrity/conflict.ts conflict classification and default action
  features/saveIntegrity/compare.ts read-only local-versus-disk comparison summary
  features/saveIntegrity/backup.ts rolling-backup naming, ordering and default retention
  features/saveIntegrity/backupController.ts backup listing, restore-as-copy, explicit replace and confirmed delete flows
  features/saveIntegrity/backupManagerModel.ts pure backup selection, replace availability and origin-warning rules
  features/saveIntegrity/backupManagerUi.ts backup history, restore, replace and delete dialog
  features/saveIntegrity/restoreLinks.ts pure resolution of a restored backup's relative drawing links
  features/saveIntegrity/restoreUi.ts unresolved-drawing report with the explicit locate action
  features/saveIntegrity/controller.ts save, conflict and no-op orchestration
  features/saveIntegrity/ports.ts platform and dialog adapters for the save controller
  features/saveIntegrity/files.ts conditional-write, stamp, read-back and backup IPC
  features/saveIntegrity/ui.ts conflict and comparison dialogs
  features/conflictedCopies/model.ts strict conflicted-copy naming, ordering and delete guards
  features/conflictedCopies/ipc.ts conflicted-copy list and delete command wrappers
  features/conflictedCopies/controller.ts list, open, compare and confirmed-delete flow
  features/conflictedCopies/ui.ts conflicted-copy list dialog and delete confirmation
  features/sessionRecovery/index.ts public surface for scoped autosave, leases and recovery
  features/sessionRecovery/autosave.ts recovery snapshot API, pruning and legacy migration
  features/sessionRecovery/budget.ts pure retention rules: byte budget, usage totals and prune order
  features/sessionRecovery/failure.ts storage failure classification and the actionable quota message
  features/sessionRecovery/recoveryStore.ts IndexedDB records, budget pruning before write, localStorage fallback and legacy cleanup
  features/sessionRecovery/recovery.ts base-version comparison and recoverable entry collection
  features/sessionRecovery/lease.ts pure lease model, stale boundary and classification
  features/sessionRecovery/leaseFiles.ts Rust lease command wrappers and ownership errors
  features/sessionRecovery/leaseSession.ts acquire, heartbeat, take-over and release lifecycle
  features/sessionRecovery/controller.ts autosave loop, lease adoption, recovery center and watcher orchestration
  features/sessionRecovery/centerModel.ts recovery grouping per project and instance, sizes and base-version labels
  features/sessionRecovery/centerUi.ts recovery center dialog with selective restore and delete
  features/sessionRecovery/autosavePreference.ts app-level autosave enabled, interval and session pause
  features/sessionRecovery/checkpoint.ts labelled structural-operation checkpoints
  features/sessionRecovery/watch.ts visible-window project file polling
  features/sessionRecovery/summary.ts synchronous recovery summary for the welcome screen and Preferences
  features/sessionRecovery/ui.ts lease dialog and non-blocking session banners
  features/sessionRecovery/record.ts recovery record types, IDs and retention constants
  features/schematics/ operation-card templates, sheet fields, schematic symbol catalogue surface, fit and dialogs
  features/pageExcerpt/ crop an area of a drawing onto a new A4/A3/A2 page; public surface in index.ts
  features/pageExcerpt/model/ paper sizes, aspect-locked crop math, page geometry, view transforms and scale derivation
  features/pageExcerpt/io/ derived single-page PDF builder, source PDF/TIF conversion, preview renderer, pending/embedded bytes and managed-file writes for saves and copies
  features/pageExcerpt/controller/ add-page and new-project excerpt flows and source-page descriptors
  features/pageExcerpt/ui/ V5 crop dialog, source/paper/orientation controls and pointer/keyboard/touch interaction
  features/schematics/symbols/registry.ts localized symbol labels, search text and render-plan wrappers
  features/schematics/model/fitDrawing.ts drawing-area bounds, overflow warning and fit action
  features/schematics/ui/lineTypeDialog.ts project media-class V5 table and selected-row editor
  features/schematics/ui/lineTypeEditor.ts V5 line-type selected-row editor fields and colour controls
  features/schematics/ui/railDialog.ts I/O rail row table and display-options editor
  features/launch/model.ts OS launch path classification for projects and drawings
  features/diagnostics/model.ts sanitised diagnostics text and anonymised project statistics
  features/diagnostics/log.ts local 80-entry event log and runtime error capture
  i18n/locales/en.json   English source catalog and per-key fallback
  i18n/locales/sv.json   complete Swedish catalog, lazy-loaded
  i18n/registry.ts       SUPPORTED_LOCALES descriptors, locale matching and pseudo-locale
  i18n/types.generated.ts generated MessageKey and MessageCatalog from en.json
  i18n/format.ts         locale-aware number, date and localized-number formatting
  i18n/index.ts          catalog loading, ICU translation, language state and t()
  i18n/help.ts           per-language help bundle map with English fallback
  i18n/hardcoded-baseline.json frozen pre-migration UI strings for the i18n gate
  compare/referenceSession.ts session-only revision project or raw PDF reference, renderer and source paths
  compare/revisionDiff.ts pure item matching and added/removed/changed classification
  canvas/CanvasView.ts   rendering orchestration, hit testing, inline editing, resize/rotate, PNG compositing
  canvas/raster.ts       primary canvas render scheduling, cover check, display levels, tile-cache selection and full-page fallback
  canvas/rasterCadence.ts pure raster cadence and the first-tile cost rule
  canvas/itemRenderer.ts thin public entry point; delegates item drawing to canvas/items/
  canvas/items/context.ts shared item render context, panel drawer and label helper
  canvas/items/dispatch.ts rotation, shared canvas setup and the item-family switch
  canvas/items/measurement.ts length, angle, slope, radius, diameter, arc, area and volume drawing
  canvas/items/shapes.ts pen, line, arrow, rectangle, ellipse, highlight, polyline, rail and cloud shape drawing
  canvas/items/text.ts text, textbox and rich text drawing
  canvas/items/symbols.ts symbol artwork, free-text tags and inspection badges
  canvas/items/images.ts embedded image drawing and opacity
  canvas/items/annotations.ts callout, stamp, delta and cloud label drawing
  canvas/items/counts.ts count symbols and count-type glyphs
  canvas/items/schedule.ts placed takeoff table drawing from the shared layout
  canvas/items/scheduleStyle.ts placed-table theme token reader and its palette cache
  canvas/items/visible.ts viewport culling and layered item iteration
  canvas/interactionRenderer.ts selection, marquee, snap and draft overlay drawing
  canvas/pointer/PointerController.ts pointer input, coordinate, cursor, marquee, pan, drag dispatch, wheel, space-pan, pen priority, touch navigation and long-press helpers
  canvas/pointer/PointerHost.ts explicit CanvasView surface used by the pointer controller
  canvas/pointer/contextMenu.ts context menus, measurement-label actions and label connections
  src/canvas/pointer/contexts.ts host context builders for creation, context-menu and double-click actions
  src/canvas/pointer/cursor.ts cursor selection for the current pointer state
  src/canvas/pointer/draft.ts draft state and every drawing/measurement finish path
  src/canvas/pointer/itemFactory.ts item creation from the current tool and style state
  src/canvas/pointer/listeners.ts pointer, wheel, double-click and context-menu listener binding
  src/canvas/pointer/navigation.ts pan, marquee and wheel navigation
  src/canvas/pointer/primitives.ts coordinate, pointer-capture and release helpers
  src/canvas/pointer/targets.ts selection and hover target resolution
  src/canvas/pointer/touchInput.ts pen priority, palm rejection, touch navigation and long-press

  canvas/pointer/creation.ts creation-tool pointer-down branches and draft start/finish
  canvas/pointer/doubleClick.ts double-click target resolution and edit dispatch
  canvas/pointer/drag.ts item move, vertex, label and measurement-label drag
  canvas/pointer/transform.ts resize, group scale and rotation application
  canvas/pointer/pointerState.ts drag, marquee and pan gesture state
  canvas/pointer/groupHandles.ts group selection handles shared by pointer and renderer
  canvas/symbolPath.ts   cached Path2D objects for symbol artwork
  canvas/draftRenderer.ts draft geometry, colours and preview labels in screen space
  canvas/touchNavigation.ts shared two-finger pan, pinch zoom and palm suppression
  canvas/viewport.ts     pure page/screen transforms, fit, zoom and split-view synchronization
  canvas/geometry.ts     crop, handle, rotation and colour helpers
  canvas/selectionHandles.ts selection and rotation handles
  canvas/annotationDraw.ts callout, stamp, cloud-label and endpoint drawing
  canvas/crop.ts         export crop mode, overlay and toolbar
  canvas/editors.ts      public CanvasEditorController surface
  canvas/editors/controller.ts editor facade and document pointer-down handling
  canvas/editors/shared.ts editor session types, surface colours and close helpers
  canvas/editors/text.ts text, textbox and annotation session starters
  canvas/editors/textSession.ts text editor DOM, style strip and resize binding
  canvas/editors/textPosition.ts inline editor positioning
  canvas/editors/textCommit.ts text editor commit semantics
  canvas/editors/textResize.ts cloud and callout resize handle
  canvas/editors/labels.ts measurement-label editing
  model/                 project types, geometry, radius/diameter/arc/angle/slope/volume measurement math, quick-area shapes, snap, text layout, labels, units, calibration, layers, metrics, quantities, selection, clipboard, revision-cloud geometry, annotation layouts, stamp presets
  model/countTypes.ts    built-in count types, project normalization, lookup, management and presets
  model/commands.ts      public item-command barrel; item, label, layer, settings, editor, view and asset command modules
  model/markups.ts       saved Markups views, columns, filters and grouping rules
  model/symbols/         symbol types, categories, sign and schematic catalogues, lookup and render plan
  model/symbols/schematic/ stroke-only schematic symbol library, split by category
  model/symbols/signs/   one facility-sign artwork module per category prefix
  model/symbolTag.ts     free-text symbol tag offsets shared by canvas and PDF
  model/richText.ts      rich text runs, wrapping, selection formatting and fallbacks
  model/symbolPaths.ts   shared SVG path parsing and transforms for symbol artwork
  state/store.ts         compatibility facade over the project, session, page and taxonomy stores
  state/projectStore.ts  project data, history, dirty flag, gestures and undo/redo
  state/sessionStore.ts  UI, tool and selection state
  state/projectPages.ts  page, document and source-storage actions
  state/projectTaxonomy.ts category and quantity-setting actions
  state/history.ts       adaptive undo-history limits from the serialized snapshot size
  state/snapshot.ts      undo-history text without embedded image/SVG payloads, one plain stringify per snapshot
  state/snapshotHistory.ts undo/redo stacks, cached current text, gesture snapshot and image/SVG payload cache
  pdf/pdfRenderer.ts     PDF.js document lifecycle and progressive crop rendering
  pdf/thumbnails.ts      lazily rendered, cached page previews for the Pages panel
  pdf/pdfExport.ts       flattened vector PDF export entry point and page orchestration
  pdf/export/options.ts  export page range and crop normalization
  pdf/export/ocg.ts      optional-content groups for exported project layers
  pdf/export/annotations.ts review-only standard PDF annotations
  pdf/export/page.ts     crop application and calibration line drawing
  pdf/export/fonts.ts    embedded font set and run selection
  pdf/export/images.ts   image asset embedding
  pdf/export/geometry.ts PDF point, angle, colour and path helpers
  pdf/export/labels.ts   measurement labels, leaders and panels
  pdf/export/legend.ts   legend page and count glyphs
  pdf/export/items/dispatch.ts item-family switch
  pdf/export/items/measurement.ts length, angle, slope, radius, diameter, arc, area and volume
  pdf/export/items/shapes.ts pen, line, arrow, rectangle, ellipse, highlight, polyline, rail
  pdf/export/items/text.ts text, textbox and rich text
  pdf/export/items/symbols.ts symbol artwork, tags and inspection badges
  pdf/export/items/counts.ts count symbols and glyphs
  pdf/export/items/annotations.ts callout, stamp, delta, cloud labels and panels
  pdf/reportPdf.ts       print-friendly A4 quantity report built with pdf-lib
  pdf/comparePdf.ts      side-by-side reference PDF with visuals and an optional diff table
  report/reportModel.ts  pure quantity report model shared by CSV, XLSX and PDF
  report/rows.ts         shared quantity and markup table rows
  report/csv.ts          quantity CSV serialization with BOM and metadata
  report/xlsx.ts         six-sheet XLSX workbook built with fflate
  search/textIndex.ts    PDF text extraction, local index and page-space search hits
  search/ocr.ts          bundled Tesseract eng+swe OCR, page rendering and stored OCR conversion
  report/markupCsv.ts    visible markup CSV serialization
  ui/                    top menu, sidebar, page/layer lists, Markups panel, context bar, inspector, status bar
  ui/dialogs.ts         project calibration, manual-scale and recovery dialogs; re-exports the shared dialog host prompts
  ui/drawingExportDialog.ts shared V5 drawing export dialog for PDF, e-mail and print
  ui/exportControls.ts  V5 checkbox helper for the drawing export dialog
  styles/tokens.css      theme token contract and semantic aliases
  styles/themes/         steel default, medium grey, light green, light grey, dark grey, navy and slate palettes plus chrome overrides (jade and graphite files remain dormant)
  theme/theme.ts         theme preference resolution, application and System-mode watching
  public/boot-theme.js   CSP-safe pre-paint theme bootstrap
  styles/base.css        reset, typography and shared utilities
  styles/shell.css       top bar, docks, symbol library, canvas and welcome
  styles/panels.css      inspector, layers, pages, status bar and popover menu
  styles/listDrag.css    shared row-drag insertion line and held-row state
  styles/dialogs.css     dialogs, menus, forms, quantities and preferences
  styles/dialogSurfaces.css Order quantity surfaces split out of dialogs.css
  styles/dialogPrimitives.css V5 shared .dlg shell, header, tabs, body and footer
  styles/dialogActions.css V5 .d-btn hierarchy, links, typography and utility helpers
  styles/dialogControls.css V5 fields, inputs, search, checks and choices
  styles/dialogChoices.css V5 choice cards, radio rows, segmented controls, focus and input modes
  styles/dialogCards.css V5 cards, rows, hairline lists and tables
  styles/dialogStatus.css V5 pills, tags, notices, empty states and KPI cards
  styles/dialogNavigation.css V5 side category rail, Help chapter TOC, settings sections and prose
  styles/dialogPatterns.css V5 thumbnail grids, export summaries, diff rows and code blocks
  styles/dialogDetails.css V5 list/key rows, colour fields and preview details
  styles/dialogWorkspacePatterns.css V5 workspace rail, filter tree and set rows
  styles/dialogWorkspaceGallery.css V5 workspace main column, gallery cards and inspector
  styles/dialogL3.css    V5 L3 form, register, editor and file-flow layouts
  styles/dialogL3Pieces.css V5 L3 icon pickers, sheet grids, progress and previews
  styles/dialogL3Schematics.css V5 L3 line-type table/editor and I/O rail dialog layouts
  styles/dialogL3Files.css V5 L3a/L3b drawing export and import preflight layouts and package destination path
  styles/dialogL3Compat.css V5 L3 legacy-class compatibility overrides after all dialog/feature styles (chrome/status/perf/responsive follow)
  styles/dialogL4.css    V5 L4 prompts, recovery/backup tables, Help rail and report-problem layout
  styles/dialogL4Pieces.css V5 L4 Help markdown/About prose and project doctor cards, source table, load rows and repair/source sections
  styles/projectImport.css project page import picker and source-document groups
  styles/markups.css     Markups panel, revision compare and text search
  styles/help.css        help image lightbox (dialog layout lives in dialogL4.css)
  styles/popovers.css    tool flyouts, Canvas options and the measurement flyout
  styles/reference.css   reference page navigation and follow-primary control
  styles/status.css      status, storage and welcome details
  styles/responsive.css  laptop widths and high OS scaling
  styles/takeoff-workspace.css full-window Takeoff workspace shell, header, tabs and panels
  styles/takeoff-workspace-views.css Schedules, Order and Spaces view layouts
  styles/takeoff-workspace-order.css Beställning table and controls
  styles/takeoff-workspace-order-inspector.css Beställning trace and inspector details
  styles/takeoff-workspace-definitions.css Definitions Objekt, Fält and Nyckeltal layouts
  styles/takeoff-workspace-cards.css key-figure cards and sources
  styles/takeoff-workspace-inspector.css shared workspace inspector details
  styles/takeoff-workspace-responsive.css 1200–1439 compact rails and <1200 overlay drawers
  ui/contextBar.ts       tool-specific context bar, drawing target layer and measurement summary
  ui/editSafeRender.ts   shell render scheduling: background deferral, focus restore and render coalescing
  ui/editFieldSnapshot.ts focused-field snapshot, rebuild match and value/caret/scroll restore
  ui/inspector.ts        Properties header, active-layer and selection sections
  ui/markupsPanel.ts     Markups public surface
  ui/markups/            Markups state, view favourites, grouping, rows, takeoff bulk bar and virtualised panel
  ui/layerList.ts        Layers panel wiring: toolbar, expansion controls, bulk bar and row loop
  ui/layers/             layer filter and tree rows, layer row builder, bulk actions, row menu, view state and tree-move wiring
  ui/layerAction.ts      shared row icon button for Layers and Markups
  ui/symbolLibrary.ts    searchable Signs/Schematic symbol library and recent symbols
  ui/duplicatePageDialog.ts page name, scale and markup duplication options
  ui/selectionInspector.ts selection Properties dispatcher
  ui/inspector/          selection summary, measurement, image, symbol, drawing, style and item actions
  ui/selectionMenu.ts    shared item context menu for canvas, layers and Markups
  ui/selectionMenuTakeoff.ts takeoff submenu state and builder for the shared item context menu
  ui/itemIcon.ts         icon lookup shared by Layers and Markups
  ui/symbolColor.ts      shared schematic symbol colour: row icon colour and the Properties colour field
  ui/colorSwatches.ts    shared dialog colour swatch radio group, picker field and normalized hex readout
  ui/shortcuts.json      single source for tool and application shortcuts
  ui/shortcuts.ts        typed shortcut maps and platform formatting
  ui/toolDefs.ts         tool metadata, shared rail families and last-used family member
  ui/flyoutHost.ts       shared flyout mount, positioning, focus, keyboard, long-press gesture and registry entry
  ui/toolFlyouts.ts      click/long-press/right-click variant, family and measurement panels
  ui/variantRow.ts       shared icon + label row for the tool flyouts and the measurement shape options
  ui/statusBar.ts        page scale menu, cursor position and layer status
  ui/splitView.ts        synchronized read-only reference pane, comparison mode and divider
  ui/referencePane.ts    reference source selector, reference name and Open/Close controls
  ui/comparePanel.ts     revision summary, filters, difference list and comparison controls
  ui/searchPanel.ts      floating full-text search field, progress and result list
  ui/welcome.ts          empty-project welcome screen and recent files
  ui/pageImportDialog.ts page picker with previews for PDF/TIF import
  ui/topMenu.ts          menu-bar assembly, open/close state and keyboard navigation
  ui/menus/fileMenu.ts   grouped File menu: project, import, compare, share, export and maintenance
  ui/menus/menuItems.ts  shared menu item types and the action and separator factories
  ui/windowChrome.ts     minimize, maximize and close controls for the custom title row
  ui/helpDialog.ts       bundled Markdown help, topic rail, search, table of contents and image lightbox
  ui/helpAbout.ts        Help About pane and the shared image lightbox builder
  ui/settingsDialog.ts   settings dialog orchestrator
  ui/settings/           project, storage, metadata, scale, units, labels, display and stamps sections
  ui/settings/autosave.ts Preferences → Data autosave controls
  ui/settings/backups.ts Preferences → Data backup retention and manager entry
  source/sourceStatus.ts source drawing existence, size and checksum monitor with notify-on-change status sets
  features/sourceStorage/ reference/managed modes, managed copies, consolidation and relinking
  features/derivedPdfCache/ rebuildable TIF derived-PDF cache: build, reuse, rebuild, missing-scan path and budget
  features/statusOverview/ project status summary model and popover for save, backup, autosave, validation and recovery
  app/sourceStorageHost.ts source-storage controller wiring and renderer replacement
  ui/preferencesDialog.ts local workspace preferences and V5 Preferences side-rail window
  ui/settingsControls.ts shared section, field, checkbox and preset-editor building blocks
  ui/settingsLayout.ts V5 settings sections (with optional note), cards, card padding, action rows, buttons, fields, check rows and search helpers shared by migrated settings dialogs
  ui/objectRowControls.ts shared V5 Objects compact edit row, edit field and action cell for measured and counted rows
  ui/diagnosticsDialog.ts copy diagnostics and the report-a-problem support dialog
  model/pages.ts         PageId, PageRecord and every page resolver
  model/openTarget.ts    PDF/TIF/project classification shared by window and Pages-panel drops
  model/pageList.ts      page insert/reorder/delete/duplicate rules and page-removal layer keeps
  features/pageModel/    source replacement, page-scoped layers and import mapping
  app/replacementFlows.ts PDF/TIF file pick, page-size and scale warnings, previews, renderer swap and checkpoint
  model/cloud.ts         revision-cloud bezier geometry
  model/annotations.ts   callout, stamp, delta, and cloud-label layout
  model/stamps.ts        stamp preset normalization and defaults
  model/projectName.ts   shared project-name trimming, length cap and empty fallback
  io/stampDefaults.ts    global stamp presets for new projects
  io/takeoffTemplateLibrary.ts app-local takeoff template library and template JSON round-trip
  io/layerDefaults.ts    local default colours for new measurement and drawing layers
  help/markdown.ts       safe Markdown renderer for bundled help
  help/content.ts        Vite raw imports of the user guide, workflows and shortcuts
  help/images.ts         Vite asset URLs for bundled help screenshots
  io/projectFile/        project schema normalization, serialization, relative paths, source-path protection
  io/projectFile/pages.ts schema 23 → 24 page migration and page normalization
  io/projectFile/sourceStorage.ts schema 24 → 25 reference/managed storage migration
  io/projectFile/layerHierarchy.ts schema 25 → 26 layer parent migration and old-parent rejection
  io/projectFile/derivedPdf.ts schema 26 → 27 TIF derived-PDF marker, untrusted pre-27 markers and the renderable-source check
  io/projectFile/schema28.ts schema 27 → 28 field, space, schedule and summary migration
  io/projectFile/fields.ts custom-field definitions, field sets and typed custom values
  io/projectFile/spaces.ts space register normalization
  io/projectFile/schedules.ts schedule definition normalization
  io/projectFile/summary.ts summary-card normalization
  src-tauri/src/derived_cache.rs verified derived-PDF cache write in `<project>.derived/`
  src-tauri/src/webview2.rs Evergreen WebView2 runtime detection before the webview starts
  model/derivedPdf.ts    converter version, derived-PDF cache key rule and marker shape check
  model/layerHierarchy.ts pure parent links, tree order, effective visibility/lock and page-removal keep rules
  model/driftTypes.ts    schema 28 field, space, schedule and summary types re-exported by model/types
  model/fields.ts        pure field scopes, types, option and custom-value validation
  model/fieldApply.ts    shared field and field-set conflict planning for takeoff templates and field-set tools
  model/fieldApplyContent.ts shared copy, content-equality and unique-label helpers for apply plans
  model/fieldApplyTypes.ts shared field-apply conflict, reuse and choice vocabulary
  model/spaces.ts        pure space-kind, area-mode and parent/cycle rules
  model/schedules.ts     built-in schedule field catalogue and field-reference resolution
  model/summary.ts       summary-card catalogue, roles and default settings
  model/schema28Integrity.ts schema 28 referential-integrity rules called by model/integrity.ts
  model/schema29Integrity.ts schema 29 takeoff-template integrity rules called by model/integrity.ts
  model/schema30Integrity.ts schema 30 tool-chest and dynamic-text integrity rules
  model/schema31Integrity.ts schema 31+ asset/hash/SVG clip/rawSvg resource/snapshot integrity rules
  model/assets.ts        schema 31/33 asset kinds, content descriptors, limits and canonical JSON
  model/rawSvg.ts        schema 33 raw SVG limits, data-URL guards and renderer version
  model/svgArtwork.ts    normalized sanitized-SVG primitives, limits, safe paint/id and element measurement
  model/svgArtworkValidation.ts structural SVG artwork validation called by the doctor and parser
  model/svgClip.ts       local clip-path URL parsing, affine clip command transform and scene clip resolution
  model/svgClipValidation.ts schema 32 clip definition and reference validation
  model/svgSanitizeClip.ts defs/clipPath allowlist walk, units/cycles/reference checks and deterministic clip flattening
  model/svgSanitizeRoot.ts root SVG metadata validation
  model/svgXml.ts        strict bounded XML tokenizer/parser and standard SVG 1.1 DOCTYPE allowlist
  model/svgPaint.ts      closed SVG paint parser (basic/hex/rgb with integer or percentage channels) and canonical hex/alpha conversion
  model/svgNumbers.ts    strict finite coordinate/number scanner
  model/svgArc.ts        elliptical-arc parameterization and cubic Bézier conversion
  model/svgUnits.ts      absolute CSS length parsing/conversion at 96 DPI shared by root viewBox and stroke-width, and root viewBox parsing
  model/svgPath.ts       strict path and points grammar normalized to schema commands
  model/svgTransform.ts  affine matrices and strict SVG transform-list parser
  model/svgGeometry.ts   primitive-to-path conversion shared by canvas/PDF/thumbnails
  model/svgStyle.ts      presentation-attribute and style allowlist (including stroke-width units and display/clip-path no-ops) and unsafe CSS scan
  model/svgInertStyle.ts closed harmless default/hint style validators (safe keywords, bounded miter-limit/dash-offset, paint-order/clip-rule), never persisted
  model/svgSanitize.ts   SVG allowlist walk, display:none skip, root metadata/units, limits and deterministic SvgArtwork output
  model/svgSanitizeRules.ts forbidden-element matrix, namespaces, xml:space, editor-only defs, IDs and attribute rules
  model/svgSanitizeShapes.ts geometry attribute parsing and primitive construction
  model/svgScene.ts      shared vector scene: inheritance, transforms, defaults and leaves
  model/svgMarkup.ts     safe normalized-artwork serialization for fallback thumbnails
  model/takeoff.ts       shared takeoff inclusion predicate (schema 29)
  model/toolChest.ts     schema 30/31 Tool Chest types, Phase 2 payloads and icon/colour catalogues
  io/projectFile/schema30.ts deterministic schema 29 -> 30 migration
  io/projectFile/schema31.ts deterministic schema 30 -> 31 migration
  io/projectFile/schema32.ts deterministic schema 31 -> 32 migration (adds nothing)
  io/projectFile/schema33.ts deterministic schema 32 -> 33 migration (adds nothing, strips pre-33 raw fields)
  io/projectFile/toolChest.ts tool-chest normalization and shared parser
  io/projectFile/toolChestResources.ts schema 31 payload/snapshot normalization
  io/toolChestLibrary.ts legacy Tool Chest localStorage storage and save-as-template facade
  state/toolChestSession.ts session-only active Tool Chest set pointer shared across features
  features/toolChest/    Tool Chest model, controller, IndexedDB local library, exchange v1/v2, storage manager and panel (schema 31/32/33, ADR 0018/0019/0020/0021)
  features/toolChest/flows.ts per-set tools export/import previews and the package recipient prompt
  features/toolChest/ui/flowDialogs.ts V5 bodies for exchange/import previews and the package recipient prompt
  features/toolChest/ui/manager/exchangeTab.ts Import & export panel: dropzone, target home, export table
  features/toolChest/ui/manager/packageTab.ts Project package panel: included/optional sets and truthful action gating
  features/toolChest/ui/manager/storageTab.ts Storage panel: backend state, V5 budget cards, resource table and cleanup summary
  features/toolChest/ui/manager/helpTab.ts Help panel: V5 structure diagram, explanatory cards, shortcuts and alternative-path note
  features/toolChest/ui/menus.ts context menus and the V5 update-copy preview/apply flow
  features/toolChest/fieldSetTools.ts field-set tool save/preview/apply controller
  features/toolChest/model/fieldSetSnapshot.ts field-set snapshot builder and strict validator
  features/toolChest/model/fieldSetTool.ts field-set tool builder and shared conflict apply plan
  features/toolChest/ui/fieldSetSaveDialog.ts save-as-field-set-tool dialog across homes
  features/toolChest/ui/fieldSetApplyDialog.ts field-set conflict preview and apply dialog
  features/toolChest/ui/fieldSetApplyPreview.ts conflict rows, counts and apply preview DOM
  src/styles/toolChestFieldSets.css field-set tile preview, conflict and save-dialog styles
  features/toolChest/model/rawSvgTool.ts pure rawSvg resource references, fallback candidates, default size and payload/from-item helpers
  features/toolChest/io/rawSvgToolIntake.ts single-read raw bytes, 2 MiB guard, SHA-256, svg_inspect_raw dimensions and 256 px preview render validation
  features/toolChest/rawSvgResources.ts project/local home lookup and missing check for rawSvg tools
  features/toolChest/rawSvgTools.ts explicit raw fallback batch add/save/update across homes with one undo step
  features/toolChest/placingRawSvg.ts rawSvg placement plan, project asset registration and default-colour ghost lookup
  features/toolChest/ui/rawSvgFallbackDialog.ts per-file rejected result confirmation, desktop-only state and errors/retry
  features/toolChest/ui/rawSvgPreview.ts native raster preview from the controller without raw markup in the DOM
  src/styles/toolChestRawSvg.css raw fallback badge, dialog stack, preview and button styles
  features/rawSvgRaster/ public surface for quantized raw SVG rasters, cache, scheduler and export preparation
  features/rawSvgRaster/model.ts intrinsic-aspect display buckets, 300 DPI export caps, cache keys/LRU plan, cached source guards
  features/rawSvgRaster/png.ts PNG signature/IHDR validation against bytes, side, pixel and target caps
  features/rawSvgRaster/cache.ts 128 MiB LRU bitmap/PNG cache with current-entry retention and bitmap close on eviction
  features/rawSvgRaster/ipc.ts svg_inspect_raw/svg_render_raw invoke wrappers, availability check and structured error mapping
  features/rawSvgRaster/scheduler.ts single-flight render queue, per-placement display jobs, retryable failure/notice state
  features/rawSvgRaster/failures.ts retryable render failure marks, notice fan-out and explicit retry
  features/rawSvgRaster/jobExecution.ts one timed render with PNG/decode validation and stale discard
  features/rawSvgRaster/controller.ts preview/sharp scheduling, gesture reuse, settle debounce, colour-stale release and shared controller
  features/rawSvgRaster/pendingSharp.ts per-placement sharp timers and preview demand, colour/target intent release
  features/rawSvgRaster/items.ts visible raw SVG item scan (zero-opacity layers and optional viewport culling) shared by PNG/PDF
  features/rawSvgRaster/groups.ts shared PNG/PDF raw SVG render planning and failure aggregation
  features/rawSvgRaster/prepare.ts PNG view-export bucket preparation, viewport culling and explicit missing-bitmap failure
  features/rawSvgRaster/messages.ts localized raw SVG failure reasons and export failure text
  features/rawSvgRaster/notices.ts non-blocking render-failure notice subscription
  features/toolChest/io/rawSvgThumbnails.ts 96 px native-raster thumbnail from the 256 px preview and renderer-keyed cache
  canvas/items/rawSvg.ts canvas/PNG raw SVG raster adapter and neutral dashed outline
  canvas/rawSvgBridge.ts raw SVG viewport bounds, render lookup and selection/page retry wiring
  canvas/imageElements.ts PNG/JPEG Image element cache that refuses raw SVG and SVG markup
  pdf/export/items/rawSvg.ts raster PDF adapter for raw SVG items with resolved item colour
  features/toolChest/model/imageTool.ts pure image tool payloads, content references and size/default rules
  features/toolChest/model/imagePlacement.ts pure image overrides, ghost geometry and placed image item
  features/toolChest/io/imageToolIntake.ts reuse of image import limits, final-byte SHA-256 and resource conversion
  features/toolChest/io/imageThumbnails.ts lazy resource thumbnail generation into the evictable cache
  features/toolChest/imageTools.ts image tool intake, save/update across homes and result list
  features/toolChest/ui/imageToolDialog.ts image picker and per-file drop/picker result dialog
  features/toolChest/ui/imageDrop.ts set icon/set-view PNG/JPEG and SVG drop target and native drop bridge
  features/toolChest/model/svgTool.ts pure SVG tool payloads, content references and default size
  features/toolChest/model/svgPlacement.ts pure SVG overrides, ghost geometry and placed item plan
  features/toolChest/io/svgToolIntake.ts SVG raw-byte guard, strict sanitizer and canonical resource
  features/toolChest/io/svgThumbnails.ts lazy sanitized-artwork thumbnail generation into the evictable cache
  features/toolChest/svgResources.ts project/local SVG resource lookup split
  features/toolChest/svgTools.ts SVG tool intake, save/update across homes and result list
  features/toolChest/svgRejection.ts localized specific SVG rejection reasons
  features/toolChest/placingSvg.ts SVG placement preparation, asset registration and ghost draft
  features/toolChest/svgOverrides.ts session-only SVG rotation/opacity/size overrides
  features/toolChest/ui/svgToolDialog.ts SVG picker and per-file drop/picker result dialog
  features/toolChest/ui/svgPreview.ts safe normalized-artwork preview element
  features/toolChest/ui/svgOverridesBar.ts temporary SVG override controls
  canvas/items/svgArtwork.ts canvas/PNG vector adapter over the shared SVG scene
  canvas/svgGhostDraft.ts SVG tool ghost drafts using the shared vector scene or native raw raster
  pdf/export/items/svgArtwork.ts true-vector PDF adapter over the shared SVG scene
  styles/toolChestImages.css image tile thumbnails, drop feedback, results and override styles
  styles/toolChestSvg.css SVG result previews and toolbar/touch styles
  features/toolChest/model/selectionTool.ts pure selection composition validation, deterministic snapshot/anchor and tile summary
  features/toolChest/model/selectionPlacement.ts pure composition translation, resource resolution, token/scale/fallback placement plan
  features/toolChest/selectionTools.ts selection tool save across homes, resource lookup and missing-resource checks
  features/toolChest/placingSelection.ts selection arm/ghost/placement and same-mutation asset registration
  features/toolChest/ui/selectionSaveDialog.ts multi-selection save dialog, summary and localized refusals
  canvas/selectionGhostDraft.ts canvas composition and copy-template ghost outline rendering
  styles/toolChestSelections.css selection tile preview, save dialog and inspector action styles
  styles/spaceLinkFlow.css drawing-side link/unlink panel skeleton, actions, coarse controls and toast lane placement
  styles/spaceLinkFlowRows.css link/unlink row, flag pill and area pill styles
  features/layerTree/ layer tree view rows, inherited state, drag/keyboard nesting, subtree duplicate and delete plan, page-removal keep rules
  features/spaces/ shared space model, derived room area, links, room-from-text creation and form/read-only builders mounted by the workspace Spaces view
  features/spaces/model/area.ts pure derived area from visible linked area measurements
  features/spaces/model/tree.ts tree order, subtree ids, reparent rules and sibling moves
  features/spaces/model/links.ts link/unlink validation, selection-driven rules and hidden/locked/excluded reasons
  features/spaces/model/mutations.ts create, update, delete, link and unlink as caller-owned undo steps
  features/spaces/model/roomText.ts explicit room creation from existing room text
  features/spaces/model/suggestion.ts room-text suggestion and overlap rules
  features/spaces/ui/form.ts production space form with typed space-scope custom fields
  features/spaces/ui/row.ts shared space-kind labels for the workspace tree and form
  features/spaces/ui/readOnly.ts, messages.ts, registerActions.ts and suggestion.ts shared view-only, message, action and suggestion-chip helpers
  features/spaceLinkFlow/index.ts public surface for the drawing-side multi-select link/unlink flow (issue 755)
  features/spaceLinkFlow/model.ts pure candidate eligibility, flags, hit targeting and one-pass link/unlink apply
  features/spaceLinkFlow/canvas.ts canvas overlay highlights and invalidation
  features/spaceLinkFlow/ui.ts movable non-modal panel skeleton, viewport clamping, focus/scroll retention and toast lane placement
  features/spaceLinkFlow/panelContent.ts legend, selected/candidate lists, keyboard navigation and canonical empty/no-eligible body states
  features/spaceLinkFlow/rows.ts selected/candidate row builders, mode icons, flag pills, area pills and localized reasons
  features/spaceLinkFlow/host.ts workspace suspend/restore host hooks
  features/spaceLinkFlow/controller.ts flow lifecycle, tool/Tool Chest notices, one-undo mutation and workspace restore
  features/spaceLinkFlow/keyboard.ts panel keyboard ownership, Escape routing and modifier allowlist
  features/spaceLinkFlow/toolRail.ts tool rail and Tool Chest lock interception with restoration
  features/takeoffTemplates/ template snapshot builder, pure apply plan and execution, factory catalogue, wizard and save-as-template UI (schema 29)
  features/schedules/index.ts public surface for the schedule engine, cards, CSV round-trip and workspace Schedules/dock providers
  features/schedules/layout.ts shared canvas/PDF placed-table layout: fit, rows, cells, rules and background bands
  features/schedules/layoutStyle.ts placed-table band roles, `--table-*` token resolution and the readable-ink fallback
  features/schedules/model/fields.ts built-in and custom `<field>` references, column resolution and default columns
  features/schedules/model/filters.ts visibility-first item and space filters, including typed custom filters
  features/schedules/model/trace.ts pure quantity trace: counted sources plus excluded groups by reason (hidden > outside takeoff > filters > no scale > clamped > missing source), reusing the source predicates
  features/schedules/model/compute.ts filter, map, stable sort, group, subtotal, total and preview limit
  features/schedules/model/definition.ts draft rules, standard-table factory, create/update/duplicate/delete and inline problems
  features/schedules/model/roles.ts explicit category and count-type summary roles
  features/schedules/sources/measurements.ts measurement rows from visible items with the existing quantity rules
  features/schedules/sources/spaces.ts space rows reusing the derived area from features/spaces
  features/schedules/summary.ts four KPI cards from summaryRole and the built-in category table
  features/schedules/ui/panel.ts compact read-only right-dock Takeoff preview with cards, picker, six-row preview built from tableParts and the shared empty state
  features/schedules/ui/panelNotice.ts shared read-only empty state for takeoff tables (no create actions)
  features/schedules/ui/placement.ts placement options, create and create-and-place in one undo step
  features/schedules/ui/builder.ts takeoff table builder with a live 20-row preview and one-undo save
  features/schedules/ui/builderActions.ts Save/Duplicate/Delete header actions and the target-revalidating delete confirmation
  features/schedules/ui/panelTable.ts virtualised live schedule table and pure row window used by the workspace Schedules view (not the dock preview)
  features/schedules/ui/tableParts.ts shared table caption, head, row and group-row renderers used by the dock preview, builder preview and virtualised Schedules table
  features/takeoffWorkspace/index.ts public surface of the full-window unified Takeoff workspace (Mängdscheman, Beställning, Utrymmen and Definitions; no Schema tab)
  features/takeoffWorkspace/model/ navigation, alias and legacy-target mapping; session state and project identity reset; Definitioner Objects/Fields/Key figures filters and selection; readiness, Row basis and row space-link selectors; Order trace and Spaces tree/inspector models
  features/takeoffWorkspace/host.ts app-shell mount, open/close wiring and focus/refresh hooks for the workspace
  features/takeoffWorkspace/controller*.ts shell controller, view-only gating, deep-link focus, schedule/Order/Spaces/Definitions state, one-mutation link/unlink and nested-dialog return wiring
  features/takeoffWorkspace/ui/workspace.ts, workspaceHeader.ts, tabs.ts, workspaceDrawers.ts, readiness.ts, help.ts and focus.ts full-window shell, tabs, Help, Definitions gear, Basis readiness strip, responsive drawers and focus restoration
  features/takeoffWorkspace/ui/schedules.ts, schedulesRail.ts, schedulesChrome.ts, schedulesActions.ts, schedulesColumns.ts, schedulesInspector.ts, underlag*.ts and spaceLinkPicker.ts Schedules host, rail, session toolbar/filters/columns, actions, Row basis inspector and row space-link picker
  features/takeoffWorkspace/ui/schedulesPreview.ts workspace labelled Preview – cannot be placed notice, built-in category preview table and standard-table create actions
  features/takeoffWorkspace/ui/order*.ts Beställning host, inspector and trace actions over the existing quantities engine, exports and filters
  features/takeoffWorkspace/ui/spaces*.ts, spacesRail.ts, spacesTreeRow.ts and spacesInspector*.ts Spaces tree, full production form, link picker and delete/confirm state
  features/takeoffWorkspace/ui/definitioner*.ts and cardVisibility.ts Definitioner Objekt, Fält and Nyckeltal sections over the shared builders, filters and inspector
  features/takeoffSettings/index.ts shared public surface for Objects/defaults builders and key-figure feed models mounted by the workspace Definitions view
  features/takeoffSettings/model.ts pure card feeds, applies-to labels and effective waste and rounding
  features/takeoffSettings/ui/objects.ts shared V5 Objects view, add form and deep-link focus
  features/takeoffSettings/ui/objectWorkspace.ts workspace Objects section layout, heading and inspector wiring
  features/takeoffSettings/ui/objectHeader.ts shared V5 Objects head, search placement, New object and add row
  features/takeoffSettings/ui/categoryRows.ts measured-object V5 rows with compact edit row and overflow actions
  features/takeoffSettings/ui/objectDelete.ts object delete confirmations and target revalidation
  features/takeoffSettings/ui/objectDefaults.ts compact project-defaults strip (default category, waste, rounding, units)
  features/takeoffSettings/ui/groupRow.ts Objects group subhead with live count pill and help trigger
  features/dialogHost/index.ts public surface of the movable, non-modal dialog window host
  features/dialogHost/model.ts pure stacking order, viewport clamping and destructive-target revalidation
  features/dialogHost/controller.ts dialog stack, header drag, focus return and Escape routing
  features/dialogHost/shell.ts legacy .modal and V5 .dlg shell DOM construction
  features/dialogHost/surface.ts shared dialog window orchestration, validation and legacy/V5 actions
  features/dialogHost/ui.ts shared confirm, message, text, depth, password and unsaved prompts
  features/dialogHost/v5Model.ts pure V5 archetype classes, tab/rail rule and roving tab order
  features/dialogHost/v5Navigation.ts V5 top tabs, side-category and Help chapter navigation
  features/dialogHost/v5Controls.ts additive V5 stacks, cards, fields, inputs, checks and table headers
  features/dialogHost/v5Choices.ts additive V5 choice/radio cards, segmented, search, notices, pills and empty states
  features/transientOverlay/index.ts public surface of the flyout, menu and popover registry
  features/transientOverlay/model.ts pure monotonic transient order above the dialog band
  features/transientOverlay/controller.ts one Escape route and z-index assignment for every transient surface
  app/summaryFlow.ts     Ctrl+Alt+S dock toggle and the View → Takeoff action
  app/altShortcuts.ts    Ctrl+Alt+W/Q/R workspace, Order, Spaces and window shortcuts
  io/platform.ts         Tauri/browser file I/O, dialogs, recents, SHA-256 entry point
  io/platformError.ts    Rust command error codes to localized messages
  io/writeGuard.ts       conservative source-path matching for every save and export
  io/sha256.ts           dependency-free SHA-256 fallback
src-tauri/
  src/commands.rs        atomic text/binary replacement, canonical path checks, structured errors, reads, demo copy, smoke exit and commands
  src/project_write.rs   conditional project write, read-back hash stamp and file-stamp command
  src/project_lease.rs   advisory sidecar lease read/write/heartbeat/clear with owner checks
  src/project_backup.rs  app-data backup directory, origin metadata, rolling retention, list and delete commands
  src/conflicted_copy.rs strict conflicted-copy discovery and single-file delete guards
  src/package/           streaming ZIP package create/inspect/extract, manifest and checksum validation
  src/package_limits.rs  package output cap and destination free-space check before a write
  src/source_copy.rs     verified managed drawing copy, source hash and folder checksum search
  src/temp_cleanup.rs    stale temporary naming, age/process guard and post-load cleanup command
  src/source_cleanup.rs  managed-copy folder inventory and guarded removal to the OS trash or a timestamped folder
  src/svg_raster.rs      bounded raw SVG commands, bundled Liberation Sans fontdb, image/font resolvers, single-flight mutex and panic containment
  src/svg_raw_guard.rs   raw SVG data-URL/hash gate and bounded XML parse entry; prolog and document-walk helpers
  src/svg_raw_guard_prolog.rs deterministic XML prolog/DOCTYPE/entity gate
  src/svg_raw_guard_walk.rs physical document scan for scripts, external references, images, filters, patterns and depth
  src/svg_raw_guard_href.rs local paint-server href chain depth, traversal, cycle and duplicate-ID bound
  src/svg_raw_paint.rs   Rust-only raw XML paint default pre-pass and element/root default insertion
  src/svg_raw_paint_css.rs in-place CSS declaration validation and rewrite helper
  src/svg_raw_limits.rs  resolved-tree limits, intrinsic size and inspect/render fit rules
  src/svg_raw_limits_walk.rs explicit resolved-tree walk for node, image, filter, isolation and pattern caps
  assets/fonts/          vendored Liberation Sans 2.1.5 TTF faces and OFL-1.1 LICENSE embedded in the native binary
  src/lib.rs             Tauri command registration, OS launch queue, smoke-test mode, single instance and window state
  capabilities/          desktop permissions
  tauri.conf.json        undecorated Windows/Linux window drawn by ui/windowChrome.ts
  tauri.macos.conf.json  overlay title bar so macOS keeps the native traffic lights
  msix/AppxManifest.xml.in Store package manifest template: identity tokens, full trust and the .gridscalr association
  msix/assets/           Tauri-generated logos at the sizes the MSIX manifest references
docs/user-guide.md       in-app user guide and workflow reference
docs/workflows.md        role-based guides for operations and property management
docs/shortcuts.md        in-app keyboard reference
docs/screenshots/        versioned screenshots and capture manifest
tests/                   geometry, quick areas, snap, text layout, calibration, layers, quantities, selection/clipboard, hit-testing, project files, PDF export, page thumbnails, SHA-256, Markdown, help images, demo project, canvas geometry, autosave and the model-to-feature boundary scan
tests/robustness/        seeded page/save sequences, competing saves, the schema 1–34 migration corpus and source-storage gates
fixtures/legacy/         committed project fixtures for every supported schema; generate with scripts/make-legacy-fixtures.mjs
scripts/plan-geometry.mjs shared geometry for the industrial sample set
scripts/make-industrial-fixture.mjs reproducible three-sheet industrial PDF generator
scripts/make-fixture.mjs legacy A4 sample generator
scripts/make-demo-project.mjs deterministic documentation project
scripts/make-legacy-fixtures.mjs generator for the schema 1–34 migration corpus
scripts/ui-harness.mjs shared Playwright server and demo-project helpers
scripts/smoke-ui.mjs Playwright smoke test for open, measure, help and save
scripts/space-link-flow-verify.mjs reproducible browser verification harness for the space link/unlink flow (helpers, keyboard, interactions, panel growth and touch modules)
scripts/canvas-regression.mjs pointer-level canvas gesture regressions
scripts/benchmark-history.mjs synthetic undo/history benchmark with 2,000+ items
scripts/benchmark-large-project.mjs reference project benchmark for 150 pages and 15,000 items
scripts/symbol-catalog.mjs generated standalone schematic symbol review catalogue
scripts/capture-docs.mjs documentation screenshot runner (docs/screenshots or a temp dry run)
scripts/capture-docs-shots.mjs screenshot title, alt text and description catalogue
scripts/docs-capture-flow.mjs ordered screenshot steps and the UI locators they exercise
scripts/docs-capture-photo.mjs synthetic inspection photo for the embedded-image screenshot
scripts/check-docs.mjs link, image, anchor, schema and shortcut-table checks
scripts/shortcut-catalogue.mjs documented shortcut rows and the codes a table may quote
scripts/shortcut-docs.mjs pure shortcut-table rules for docs/shortcuts.md and README.md
scripts/check-file-budgets.mjs blocking source line budgets
scripts/docs-fingerprint.mjs UI fingerprint for screenshot staleness checks
scripts/build-site.mjs build site-dist from site/, icons, screenshots and release metadata
scripts/check-site.mjs link, asset, language parity, release and SEO checks for the built site
scripts/msix-rules.mjs pure MSIX identity version, manifest rendering and packed-package comparison rules
scripts/build-msix.mjs Windows MSIX layout assembly, makeappx pack/unpack verification and artifact size report
scripts/verification-evidence.mjs PR/commit verification-evidence parser and base-commit CI check
scripts/reliability-checklist.mjs advisory diff-triggered reliability checklist from real incidents
scripts/eval-pack.mjs validator and runner helpers for the docs/evals task pack
site/                  bilingual landing page and feature tour
site/features/         English feature tour
site/sv/funktioner/    Swedish feature tour
site/release.json      displayed release version, date, notes and asset URLs
.github/workflows/pages.yml GitHub Pages build and deploy
```

Architecture decisions are recorded in [`docs/adr/`](adr/README.md). The source map below describes the current code; accepted ADRs describe decisions that constrain future changes.

Key design choices:

- **Local first.** PDF bytes are read only when needed. Project data autosaves to a local IndexedDB recovery store; no data leaves the machine. A localStorage fallback is used only when the browser disables IndexedDB.
- **Markup layers are app-level.** They are not PDF optional-content groups, and GridScalr never rewrites the source PDF when saving a project. The drawing PDF export writes a new file and leaves the original untouched.
- **Coordinate stability.** Markup points are stored in PDF points, not screen pixels. Zooming, panning, and window resizing do not change measurements; export maps them through PDF.js viewports so page rotation and crop boxes are respected.
- **Progressive rendering.** Only the visible crop of a page is rendered at device resolution. A new render cancels the previous incomplete one.
- **On-demand page thumbnails.** The Pages panel rasterises only the cards near the viewport, one page at a time, at a capped pixel size, and caches the result. Thumbnail work yields while the main canvas renders, so page previews never block drawing.
- **Snapshot history.** Store mutations clone the project before applying changes, giving undo/redo without mutable shared state. Page reorder and page insert push the same snapshot, so each drag or insert is one undo step and keeps every page ID. A bulk page duplicate also pushes one snapshot and preserves every existing ID, page state and layer membership. Single-page delete and duplicate, document import and source replacement are explicit structural boundaries that clear the stacks and write a recovery checkpoint instead; an undo must never silently recreate a removed page or restore a previous source path. Bulk delete keeps the explicit, checkpointed boundary and clears history once. A managed-copy acceptance during a Pages-panel drop is applied inside the import mutation, so the pages and the verified copy share one undo step. Undo and redo keep the visible page on its `PageId` while that page exists. The renderer document registry reapplies the display page order only when it actually changed, and that derivation runs from the single store listener rather than from each page flow.
- **One scene or one session, two viewports.** The primary canvas follows the store's viewport. In same-page mode the reference pane reuses the same renderer and scene with a read-only canvas; in revision or drawing mode it uses the reference session's renderer and either its project scene or a projectless PDF scene. Both modes centre the read-only viewport on the primary pane, so pan, zoom and page changes stay synchronized without a second editing path.
- **Reference lifecycle is one controller.** `src/app/referenceController.ts` owns the reference canvas, split view, toolbar, session, diff and comparison panel. `App.ts` only binds menus and delegates; the primary project, undo history and source files are never replaced by a reference.
- **Features are modules.** New user-facing features live under `src/features/<feature>/` with pure model code, UI, renderer and controller separated. `App.ts` and `CanvasView.ts` stay integration points; see [`adr/0001-feature-modules.md`](adr/0001-feature-modules.md).
- **The workspace lists share one interaction model.** `src/features/listInteraction/` owns the pure selection range, block move, insertion, drop-line geometry, filter and collapse rules plus the generic drag controller, the pointer-based row gesture, the drop line, the held-row state, the live region and the row focus navigator. The row gesture uses pointer events rather than HTML5 drag events, because the desktop shell owns the operating system drag-and-drop channel on Windows; the same helper drives the takeoff table builder's column order. Every pointer move is forwarded to the host, so a line that is drawn once at the grab position cannot come back. The insertion line is one viewport-fixed overlay mounted on the document body and positioned from the row rectangles (`feedback.ts`, `dropLinePlacement`), so a scrolling panel cannot clip it and a list inside a dialog window still paints it above that window; the held rows are one shared `is-dragging` style. The same helper draws a vertical line for a horizontal row of columns, and a configured long-press opens the same drag on touch, which is how the open-page tabs reorder. A list that moves a row onto another row rather than to an insertion point, such as the builder columns, gets the landing slot from the same helper without a second renderer. Pages, Layers and Markups all use it, while each list keeps its own semantics: Pages move through the undoable `reorderPages` action and page IDs, Layers move within their kind groups through `reorderLayerGroup`, and Markups is a sorted and grouped virtualised table, so it follows focus, selection, filter and collapse conventions but deliberately has no drag handle or drop line. Layer filtering keeps unlisted layers in their existing slots. Markups view favourites are stored locally per project because pinning is a per-machine preference and does not justify a schema change.
- **Derived exports share one row model.** Quantity and markup tables are built once in `src/report/rows.ts` and serialized to CSV and XLSX from the same cells. The workbook never stores a second copy of the takeoff.
- **Search stays local.** PDF.js text items are converted to page-space rectangles and indexed in memory when the search panel opens. OCR runs only when requested, using bundled Tesseract English/Swedish models and local worker/WASM assets. OCR words and bounding boxes are stored as rebuildable page data so reopening a project does not repeat the work; the PDF text index itself is discarded with the project.
- **Comparison is session-only.** A reference revision opens its project and drawings in its own renderer; a raw PDF drawing opens as a projectless read-only scene. Matching uses item ids first, then geometry, then the nearest same-kind item inside a move tolerance. The current store, undo history and source drawings are never replaced by the reference. A drawing reference has no markup diff, so the panel and comparison PDF keep the visuals and summary only.
- **Packaged smoke mode is in the app.** `--smoke-test <dir>` is parsed with the other launch arguments, stored in Rust and consumed once by `App.bindSmokeTest`. The app runs its real open/save/reopen/quit-prompt flows against the bundled demo, writes `result.json` and exits through `finish_smoke_test`. CI runs it against the built desktop shell on all three platforms and against release artifacts, which covers the packaged binary without WebDriver (tauri-driver has no macOS support).
- **The demo is a copy.** `commands::prepare_demo_project` copies the bundled `fixtures/demo-project.gridscalr` and `industrial-plan.pdf` from the Tauri resource directory into a `demo` folder under the app data directory, and never overwrites an existing copy. The demo is therefore editable and saveable while the bundled resources stay read-only. The welcome screen opens it through the same `openPath` flow as a dropped project.
- **New UI strings go through one catalog.** `src/i18n/locales/*.json` holds flat namespaced keys, with English as the only catalog that must always be complete. `i18n/registry.ts` declares every locale once; the `Locale` type, language preference, selector options and help bundles derive from it. English loads eagerly, other locales load on demand before `new App(root)`, and system matching walks `navigator.languages` (`sv-FI → sv → en`). `i18n/format.ts` is the only number/date presentation path, and `intl-messageformat` supplies plural and select rules. `scripts/check-i18n.mjs` validates the catalogs (including duplicate keys), regenerates and compares `types.generated.ts`, and scans every `src` directory except `src/i18n` for hard-coded interface text in properties, `el()`/`option()` calls and template literals; the baseline stays empty, so any new literal fails `npm run check:i18n` unless it is deliberately excluded as technical English. See [`adr/0007-localization-at-scale.md`](adr/0007-localization-at-scale.md).
- **Support data is local and anonymised.** `features/diagnostics/model.ts` builds the report from version, schema, platform, WebView, viewport and aggregate project statistics only, and strips absolute paths from every field. `features/diagnostics/log.ts` keeps the last 80 runtime events in localStorage; nothing is uploaded. Autosave failures stay visible in the status bar until a later autosave succeeds, and the same chip opens the report dialog.
- **Files opened by the OS go through one queue.** Windows and Linux pass a file as a start argument, macOS delivers `RunEvent::Opened`, and a second launch is forwarded by the single-instance plugin. All three append to a Rust queue that the frontend drains with `take_launch_paths` on startup and after a `gridscalr:paths-queued` event, so the open path is identical to a dropped file. Only the window's size, position and maximised state are persisted by `tauri-plugin-window-state`; decorations stay app-controlled. The queue and the association live in `src-tauri/src/lib.rs` and `tauri.conf.json`, path classification in `src/features/launch/model.ts`.
- **Native I/O, portable format.** Rust commands perform atomic writes; the project file records both an absolute and relative PDF path plus a SHA-256 checksum. Portable packages are streamed in Rust so large PDFs never pass through the JavaScript heap: PDFs use ZIP store mode, text uses deflate, and every entry is checked against the manifest before extraction. Commands reject with `{ code, detail }`; `src/io/platformError.ts` maps the code to a catalog message and keeps the operating-system detail as a separate technical line.
- **Raw SVG bytes never reach the WebView.** Schema 33 stores them opaquely for the explicit fallback (ADR 0021). `svg_inspect_raw` and `svg_render_raw` run on a blocking worker: an ordered input gate checks the data URL, hash and byte cap, runs a deterministic prolog/DOCTYPE/entity gate and physical scan (scripts, event attributes, `foreignObject`, external `href`/`url()`/`@import`, embedded PNG/JPEG policy and contexts, filter primitives, `feTurbulence`, `feConvolveMatrix`, pattern definitions and depth, and local paint-server `href` chain depth/traversal/cycle/duplicate-ID bounds), the paint pre-pass applies the request default colour to omitted or invalid paints while preserving authored paints, and the resolved-tree guard bounds nodes, images, filter work, layer areas, isolation depth/work and pattern tiles before allocation. Output is a transparent RGBA PNG capped at 4096 px, 16 MP and 32 MiB. Renders are single-flight under a process-wide mutex and `catch_unwind` maps panics to `svgRenderFailed`; no path is accepted and no filesystem, network or host-font resolver exists. Fonts are the four bundled Liberation Sans 2.1.5 faces with no system scanning. No CSP, capability or `security/policy.json` entry changes.
`src/features/rawSvgRaster/` owns the shared raster pipeline: intrinsic-aspect
256–4096 px display buckets, a session-only 128 MiB LRU bitmap cache (single
entry up to 64 MiB, keyed by content hash, target box, lowercase default colour
and renderer version, never evicting the entry currently looked up), one
single-flight native render per placement with immediate 256 px preview, 120 ms
settle sharp render and gesture reuse, PNG/IHDR validation, a 15 s per-request
timeout that starts when the render is dispatched, structured error notices and
the `svg_inspect_raw` wrapper used by intake. Canvas, PNG composition, ghost
previews, raw thumbnails and PDF export draw only the native-rendered bitmap
with ordinary visibility, lock, opacity (including the placeholder), rotation
and crop rules; PNG composition culls to the visible viewport and fails
explicitly if a required bitmap is missing, and PDF embeds an intrinsic-aspect
300 DPI-capped raster image and fails with a localized error naming affected
items rather than omitting or drawing black. The browser fallback draws a
neutral dashed outline and refuses raw export.
The Tool Chest flow in `io/rawSvgToolIntake.ts`, `rawSvgTools.ts`,
`rawSvgResources.ts`, `placingRawSvg.ts` and `ui/rawSvgFallbackDialog.ts` runs
the strict sanitizer first, offers the explicit per-file **Use raw raster
fallback…** action only for rejected files, lists exactly the converted file(s)
in a confirmation covering storage, native-renderer, paint, limit, raster-PDF
and browser-fallback rules, invokes `svg_inspect_raw` and renders the 256 px
native preview with the `#7aa2f7` default colour before one project or library
write, aborts without writing when the confirmation is dismissed while that
validation is pending, stores raw source bytes only after confirmation, and
disables the action in the browser fallback with a visible desktop-only
explanation while supported vector SVGs still import as true vectors. Raw fallback tools carry a
**Raw** badge and native raster preview, dedupe by hash, save from placed
rawSvg items, copy across homes, travel in exchange v2 and packages and refuse
placement on missing resources without partial writes or black rendering.
- **Touch keeps tools and navigation separate.** One finger draws or selects with the active tool. Two fingers pan and pinch-zoom around their midpoint on both the primary canvas and the reference pane, cancel an unfinished touch draft, and suppress the remaining finger until all touches are lifted. A pen takes priority and recent palm touches are ignored. Long-press on an item opens the shared context menu on touch.
- **The title row is app-drawn on Windows and Linux.** `src-tauri/tauri.conf.json` turns the native decorations off and `src/ui/windowChrome.ts` draws minimize, maximize/restore and close at the end of the menu row; close routes through the unsaved-changes flow. macOS keeps the native traffic lights through `src-tauri/tauri.macos.conf.json` with an overlay title bar. Tauri replaces the `app.windows` array on platform merge, so the window block in that file must stay in sync with the base config. The browser fallback renders no window buttons.
- **Bundles follow user intent.** OCR, PDF exports, XLSX and TIF import load through dynamic imports only when used. Production builds omit source maps unless `GRIDSCALR_SOURCEMAPS=1` is set for a debuggable build.
- **Integration modules are wiring only.** `src/app/App.ts` and `src/canvas/CanvasView.ts` may import feature modules; `src/features`, `src/model`, `src/io` and canvas helpers must not import them. ESLint enforces the direction with `@typescript-eslint/no-restricted-imports`, and `max-lines` warns above 700 lines with a shrinking exception list for files that predate the rule. See [`adr/0008-integration-module-boundaries.md`](adr/0008-integration-module-boundaries.md).
- **The landing site is separate from the app.** `site/` is hand-authored HTML, CSS and a small progressive-enhancement script with a native-dialog screenshot lightbox. `scripts/build-site.mjs` copies it with the app icon, all documentation screenshots and `site/release.json` values into the gitignored `site-dist/`, and `.github/workflows/pages.yml` deploys that output. The site reuses screenshots and brand assets but no application code or build output. `site/release.json` is the single source for the displayed release version and download links and is updated for every tagged release.
- **Tauri prototype freezing stays off.** pdf-lib assigns `PDFHeader.prototype.toString` and `@pdf-lib/fontkit` assigns another property inherited from `Object.prototype`; Tauri's `freezePrototype` makes those assignments throw and prevents the window from starting. GridScalr does not execute untrusted JavaScript, so this hardening stays disabled; the value and reason are recorded in `security/policy.json` and `docs/security-policy.md`.

## Feature module and tooling map

`src/features/` is the only home for user-facing feature modules; every foundation
module exposes `index.ts` and separates pure model, controller, UI and IO
([ADR 0013](adr/0013-module-first-foundation.md)). The source map above covers the
core files; the feature directories are the authoritative list on disk. Newer
modules beyond the original map include `fields/`, `spaces/`, `schedules/`
(model, sources, summary, layout, builder, panel), `takeoffTemplates/`,
`takeoffWorkspace/` (full-window Schedules, Order, Spaces, Definitions and
responsive drawers), `takeoffSettings/` (shared Objects/defaults builders and
key-figure feed model), `quantities/`, `toolChest/` (project + IndexedDB homes, resources,
storage budget, thumbnails, exchange v1/v2, image/SVG/field-set/selection/rawSvg
tools, subgroup manager), `dialogHost/`, `transientOverlay/`, `helpTip/`,
`shareByEmail/`, `printSheet/`, `projectPackage/`, `projectImport/`,
`pageFileDrop/`, `pageStatus/`, `pageWindow/`, `pageMenu/`, `openPages/`,
`listInteraction/`, `importProvenance/`, `measurementFlyout/`, `projectIntegrity/`,
`conflictedCopies/`, `statusOverview/`, `viewOnly/`, `sessionRecovery/`,
`perfMonitor/`, `gestureRender/`, `tileCache/`, `tileProbe/`, `displayLevels/`,
`schematics/`, `rawSvgRaster/`, `derivedPdfCache/`, `layerTree/`, `pageModel/`,
`saveIntegrity/` and `sourceStorage/`. Tooling under `scripts/` is catalogued by
`docs/testing.md` and `docs/agent-security.md`; agent roles, the fail-closed shell
guard and sandbox recipe live in `.opencode/` and `sandbox/`.

When adding a layer or item operation, put lock and visibility semantics in
`src/model/commands.ts` and keep the App, canvas, layer list, inspector and export
call sites aligned. A project field also updates `src/model/types.ts`, the
normalizer in `src/io/projectFile/`, serialization/migration tests and `README.md`.

## Planned foundation work

The data-integrity work is accepted and progressively implemented. The source
map above describes the current schema 34 code. Schema 28 is the first drift
slice: custom field definitions, field sets, spaces, schedules, schedule
placements and card visibility settings are stored and validated. Their editors,
the Takeoff dock and unified Takeoff workspace, table rendering, the CSV round-trip
and PDF table export shipped from 0.29.0 onward; 1.0 shipped on schema 28 and the
workspace adds no schema change.

- [ADR 0010](adr/0010-project-file-integrity.md): conditional project writes,
  conflict copies, scoped autosave and advisory lock leases.
- [ADR 0011](adr/0011-page-list-and-source-replacement.md): explicit
  `PageRecord[]`, stable `PageId`s, empty projects, reorder/insert and source
  replacement.
- [ADR 0012](adr/0012-source-storage-modes.md): reference, managed-copy and
  package source modes.
- [ADR 0013](adr/0013-module-first-foundation.md): module-first layout, public
  `index.ts` surfaces, 300/400-line budgets and the foundation module maps.
- [`plan/robustness.md`](plan/robustness.md): phases, invariants and tests.
- [`plan/foundation-findings.md`](plan/foundation-findings.md): larger
  out-of-scope findings discovered during the phases.

Do not describe these behaviours as shipped until their migrations and UI land.

## Testing and fixtures

- `npm test` runs the Vitest suite for the model, project files, hit testing, TIFF parsing, PDF/XLSX export, revision matching, text search and OCR conversion, viewport math, Markdown, help images, the demo project, canvas geometry, autosave and project-package manifest/path rules.
- `cargo test --manifest-path src-tauri/Cargo.toml --lib` covers atomic replacement, failed replacement, missing parents, large writes, canonical source-path protection, verified managed source copies, source folder checksum search, package create/extract security, checksums, cancellation and limits, and the raw SVG native renderer's guard, paint, resolved-limit and raster/font/panic tests. CI runs the same tests.
- `npm run check:file-budgets` compares every TypeScript and CSS file under `src` and every Rust file under `src-tauri/src` with `file-budgets.json`. Frontend files default to 700 lines; every file under `src/features/**` has a 400-line directory budget unless `file-budgets.json` carries a reviewed exception that predates the rule (`src/features/schematics/model/sheetTemplate.ts` is the only one), and other directories keep stricter limits. Rust files default to 400 lines. Listed legacy files may only shrink, a Rust exception must record a reviewed reason, and CI fails when a budget is exceeded or an exception is stale. `--update` may raise an existing exception but refuses a new oversized file.
- `npm run lint` runs the type-aware ESLint checks for asynchronous calls, promise-returning handlers, type-only imports and exhaustive switches, plus the integration-module import boundary and the line budget. TypeScript 7 has no compiler API yet, so ESLint uses the official `@typescript/typescript6` alias while `npx tsc` remains TypeScript 7.
- `npm run test:coverage` runs the same Vitest suite with the v8 coverage provider and writes text, HTML and `json-summary` reports to `coverage/`. CI uploads the report as an artifact; no threshold is enforced yet.
- `npm run test:robustness` runs `tests/robustness/` as a named gate. The normal suite includes it; CI also runs the focused command. It covers seeded page identity, competing saves, the schema 1–34 corpus and source storage.
- `npm run test:ui` and `npm run test:canvas` drive the browser fallback with Playwright.
- `npm run test:count` drives the full count workflow: custom type creation, placement, pieces per object, Markups count-type filtering/grouping, quantities and presets.
- `npm run test:touch` covers two-finger pan, pinch zoom and one-finger count placement.
- `npm run bench:history` builds a synthetic project for undo/history timing (`GRIDSCALR_BENCH_ITEMS=5000` for a larger one).
- `npm run bench:large` builds the documented reference project and reports mutation, serialization, page-switch and autosave timings. The budgets live in `docs/limitations.md`.
- `fixtures/industrial-plan.pdf` is generated by `npm run fixture`; `fixtures/demo-project.gridscalr` by `npm run docs:demo`.
- `fixtures/tiff/` holds the small G4, LZW, PackBits, Deflate, JPEG (tables, full-stream, old-style, YCbCr, CMYK), tiled (RGB and 1-bit), greyscale, colour, 4-bit, 16-bit, RGBA and multi-page scan fixtures used by the TIFF reader and codec tests.
- `npm run check:modules` enforces the foundation feature `index.ts` surfaces plus the Rust command cap in `rust-commands.json`: a module may carry at most two Tauri commands unless a reviewed exception states why, and every `.rs` file in `src-tauri/src` must be declared by another module.
- `npm run docs:capture` regenerates the screenshots from the demo project, and `npm run check:docs` validates links, anchors, images, tool coverage, the schema reference, screenshot freshness and the shortcut tables. `npm run test:docs-capture` runs the same screenshot steps into a temporary folder and fails on a broken locator without touching the committed images.

## Browser fallback

Running `npm run dev` without Tauri is useful for layout and interaction work,
but it cannot use native file paths. In that mode opening and saving use the
hidden file input and browser downloads, recent files are desktop-only, and
reopening a project asks for the PDF again because browsers do not expose
persistent local paths. Checksum verification still works. The raw SVG fallback
action is disabled with a visible desktop-only explanation, raw items draw a
neutral dashed outline and raw export is refused; supported vector SVGs keep
their true-vector path.

