# GridScalr User Guide

GridScalr is a local-first desktop app for measuring PDF and TIF drawings and turning those measurements into procurement quantities. Everything runs on your computer. Drawings are read from disk and are never uploaded.

This guide follows the current interface. For a printable shortcut list, open **Help → Keyboard shortcuts** or read [shortcuts.md](shortcuts.md). For task-oriented walkthroughs, open **Help → Workflows** or read [workflows.md](workflows.md).

## Quick start

1. Choose **File → New project…** or **File → Open drawing…**.
2. Pick a PDF or a scanned TIF drawing, start from an operation card sheet template, or add a blank A3/A2 page.
3. Calibrate the page against a known dimension, or enter the printed scale.
4. Choose a measurement tool and draw on the plan.
5. Review the takeoff and order quantities in the **Takeoff workspace** (**View → Takeoff workspace**, `Ctrl+Alt+W`), for example in the **Order** view.
6. Save the project with **File → Save**.

The welcome screen also offers **Open drawing**, **Open project**, **New project…**, **Open demo project**, **Recovery center**, and up to ten recent files, plus a three-step quick start: open a drawing or the demo, calibrate the page, then measure and review the quantities. **New project…** opens the same source chooser as **File → New project…**, including the **Empty project** start.

**Open demo project** loads a bundled sample with one drawing, three calibrated drawing sheets, a fourth operation card sheet (driftkort) with schematic symbols, and finished measurements. It also includes a small property example: a building with two rooms, one room linked to a measured area, a fire-class field with a field set, and a wall takeoff table. GridScalr copies the demo into its app data folder the first time, so you can edit, calibrate and save it like any project; the bundled files are never changed. Delete the `demo` folder in the app data directory to get a fresh copy.

The demo requires the desktop app. The browser fallback offers open, restore and recent files only.

## The interface

GridScalr uses a compact, drawing-first layout.

- **Title row** – the app mark, the menu bar (File, Edit, View, Settings, Help), undo/redo, the project name with the drawing and page, the unsaved-changes dot, and the window buttons. On macOS the system traffic lights sit at the left of the same row.
- **Tool rail** – the **Tool Chest** (Verktygslådan) button at the top, then Select, pan, calibrate, measurement, drawing and symbol tools, plus a **Markups** button at the bottom. A normal click on a family or variant button opens its flyout and also activates the tool, so the previous one-click selection path still works; long-press or right-click opens the same flyout for touch, pen and discoverability. The chevron at the top expands the rail to two tool columns; the wider state is remembered with the panel layout and resets from **Preferences → Workspace**. Every tool flyout follows the same layout — the form choice first, then colour where the tool has one, then the remaining settings — with the tick at the right of the chosen row.
- **Context bar** – the active tool, a compact current-setting summary for measurement tools, tool-specific options, and the drawing target layer. The measurement summary opens the measurement flyout, which holds the category, room, type, pieces, area mode and target layer. With the Symbol tool the context bar shows the chosen symbol, its category and the next inspection status.
- **Left panel** – Pages and Layers. Page cards can be renamed, given a building/floor location, inserted, duplicated, dragged to reorder and deleted, a status filter bar narrows the list to problem sheets, and a PDF or TIF dropped on the cards adds its pages. The Layers tab shows the open page's layers in separate drawing and measurement sections, with a search field and expand/collapse-all controls. It opens on Pages, and choosing a measurement or drawing tool switches it to Layers so the target layer is visible. The Symbol tool swaps the panel to the symbol library; selecting Pages or Layers returns to the lists. Select and Pan leave the current tab alone. Collapse it with the chevron in the panel header, `Ctrl/Cmd+\`, or **View → Sidebar**.
- **Canvas** – the drawing, markups, selection handles, and inline editors.
- **Markups panel** – optional docked table below the canvas for every measurement, drawing and symbol, with configurable columns, saved views, grouping, filters, inline rename, layer changes, visibility, locking, symbol status, and CSV export. Selecting a row zooms to that markup, capped at four times Fit page so a small symbol keeps its drawing context.
- **Properties** – the active layer and the selected item, with **Properties**, **Takeoff** and **Project settings** tabs in the header. For a selected item, a header naming the item and its layer stays pinned at the top, and the item's settings sit on two tabs: the item's own tab (for example **Measurement & quantities**) and **Appearance**. Collapse it with the header chevron, `Ctrl/Cmd+Shift+\`, or **View → Properties**; a tab on the right edge reopens it.
- **Takeoff dock** – **View → Takeoff** (`Ctrl+Alt+S`) toggles a compact read-only tab in the right dock. It shows the key figures, a saved-table picker and a short preview of the selected table (the first rows, with a note when more rows exist), plus **Open workspace** and the Definitions gear. Create, edit, place, export and filter takeoffs in the full-window **Takeoff workspace** (**View → Takeoff workspace**, `Ctrl+Alt+W`). See [Takeoff workspace](#takeoff-workspace) and [Takeoff and takeoff tables](#takeoff-and-takeoff-tables).
- **Status bar** – the clickable page scale, the project status chip that opens the save, backup, autosave, validation and recovery summary, cursor position with its unit, source-drawing warnings, zoom controls, page navigation, and the active layer.

Panels remember their width, height and collapsed state between sessions. The window remembers its size, position and maximised state per user account and restores them when it is on a known monitor.

On a touch screen or laptop touchpad, use **two fingers** to pan and pinch to zoom around the point between them, over either the primary canvas or the reference pane. `Ctrl`/`Cmd` + mouse wheel also zooms. When a two-finger gesture starts, an unfinished touch draft is cancelled; lift all fingers before drawing again. While a pen is active, or just after it was used, touch is treated as palm input and does not draw. Long-press an item with the Select tool to open the same context menu as a right-click.

## Dialogs and windows

Every dialog with a close (X) behaves like a normal desktop window, so you can read and change the drawing while it is open.

- Every dialog has the same desktop-style title row — a header band with the title and the close button — and the same footer buttons, so the windows all read alike.
- Drag the dialog's header to move it out of the way. The window stays inside the viewport, and its close button, header controls and fields stay clickable. The window's position is not remembered between sessions.
- Nothing is dimmed and the drawing stays interactive: pan, zoom, select and measure behind the dialog. The dialog never blocks clicks outside its own rectangle.
- Close it with X, its **Cancel**/**Close** action or `Escape`. A click on the drawing does not close it, so typed settings are not lost by accident.
- `Escape` closes the dialog that has focus, or the topmost dialog when focus is on the drawing. When a menu or tool flyout is open, `Escape` closes that first.
- Focus starts in the dialog and returns to the control that opened it when it closes. `Tab` can leave the dialog and come back; the window does not trap the keyboard.
- Tool and view shortcuts work again as soon as you click the drawing. While focus is inside a dialog, keys stay in the dialog, so typing a room name never triggers a tool.
- Opening a dialog from another dialog stacks it on top. Closing it returns to the window underneath and the surface that opened it refreshes in place; the Takeoff workspace stays on its current view while the field editor, schedule builder or other nested editor is open. The workspace itself is a full-window mode rather than a dialog.
- A confirmation that deletes or replaces something names its object. If that object changed or disappeared while the window was open, **Confirm** explains why and does nothing, so a changed selection or page cannot apply the action to something else.

The **Help** image viewer is the one exception: it opens full screen over the guide so a screenshot can be read at that size, and closes with `Escape`, its close button or a click outside the image. It holds no settings, so nothing typed can be lost behind it.

## Workspace lists

The **Pages**, **Layers** and **Markups** lists share one interaction model, so the same habits work in all three.

- `Tab` focuses a row, then `ArrowUp` / `ArrowDown`, `Home` and `End` move through it. Plain `Left` / `Right` collapse or expand the focused tree row. The Layers panel exposes each section as an ARIA tree: a row announces its level, expanded state and position among its siblings, and its item group belongs to that treeitem. The tree itself has one tab stop at a time and the arrow keys move it with focus; the row's own controls (disclosure, colour, eye, lock and menu) remain separate `Tab` stops so each is reachable directly.
- Click selects a row, `Ctrl`/`Cmd` + click adds or removes one, and `Shift` + click selects the range from the anchor. In the Pages panel the selection stays inside the mounted window: moving the range or changing a filter drops cards that are no longer on screen, so a bulk action never names a selected page that was not on screen.
- `Shift+F10` or the Menu key opens the row menu and returns focus to the row when it closes. `F2` renames where the list supports inline rename.
- Pages and Layers are user-ordered. Drag a selected row by its grip handle and a drop line shows where it lands, or use `Alt` + arrows. While a row is held, the line follows the pointer at the exact position the row will take, and every row that will move is dimmed and ringed as held. The line paints above the panels, so a scroll can never hide it. Every move is announced to screen readers and is one undo step.
- A filter — the Layers search, the Pages status filter or a Markups column filter — only narrows what is shown; it never changes the saved order.

The Markups table is sorted and grouped rather than user-ordered, so it follows the focus, selection, filter and collapse conventions but has no drag handle or drop line. The complete key list is in **Help → Keyboard shortcuts**.

A markup can stay visible on the drawing but outside every takeoff quantity, order row, schedule and summary key figure. Select one or more rows and use **Remove from takeoff** in the bulk bar below the table to take the whole selection out as one undo step, or **Put back in takeoff** to count it again. The same actions sit in the row context menu: right-click the selected rows (or press `Shift+F10` on a focused row) and open **Takeoff** — the current state is checked there, and **Show outside takeoff** opens the filtered list. The canvas and Layers context menus carry the same submenu, including the canvas long-press menu. Locked rows are skipped and hidden rows stay unchanged — they are already uncounted — and the result message names both counts. An excluded row shows a crossed calculator with the text **Outside takeoff** (never colour alone). The takeoff-state filter in the toolbar narrows the list to counted or outside-takeoff rows, the built-in **Outside takeoff** view in the view picker lists exactly the excluded rows, and the workspace **Order** view notices excluded measurements with a **Show** action that opens that filtered list. Excluded is not hidden: the item still renders, hit-tests and exports with the drawing.

## Open pages

The **Open** row between the title row and the drawing keeps the pages you have visited during the session.

- Click a page card, a Markups row, a search result or use the page navigation. The page opens in one **preview** tab, marked with a pin icon and an italic name. Opening another page replaces the preview tab, so a quick look does not fill the row.
- Double-click the body of a page card, or choose **Pin as tab** from the page-card menu, to keep a page open. Pinned tabs stay until you close them. Double-clicking the page name still renames the page. The pin icon in the card's top-right corner pins or unpins the page without opening it: filled when the page is pinned, outline when it is not.
- Renaming a page updates its tab label. Reordering pages changes their display numbers but never reorders the tabs, which stay in the order you opened them. Drag a tab sideways to reorder the session tabs; this changes only the tab order, never the page order or the project file. A long press starts the same drag with a finger. The row's `»` list still reaches every tab when a finger scroll is not available.
- Drag a page card from the Pages panel onto the **Open** row to pin that page as a tab. A plain click still opens the page as a preview, and a drag that stays inside the Pages panel never pins. The row highlights while the card is over it, and the dropped page becomes the active tab.
- Deleting a page removes its tab. Importing pages or replacing a source keeps the tabs for pages that still exist and drops only the tabs whose page is gone.
- Right-click a tab, or press `Shift+F10` or the Menu key on a focused tab, for **Pin tab**, **Move left**, **Move right**, **Close tab** and **Close other tabs**. **Move left** and **Move right** are the keyboard route for the drag reorder, and focus stays on the moved tab. The page-card menu also offers **Pin as tab**. An action that would change nothing is disabled. A pinned tab stays pinned until you close it or unpin it with the pin icon on its page card.
- Closing a tab never deletes the page. The last tab cannot be closed. Closing the active tab opens the nearest remaining tab; with no tabs left the nearest page opens as a preview. The `»` button lists every open tab.
- The tablist is one tab stop. Use `←` and `→` to move focus between tabs, `Enter` or `Space` to activate the focused tab, and `Delete` or `Backspace` to close it when more than one tab is open. Focus stays visible on the focused tab.
- Rest the pointer on a tab for about 300 ms to see a small page thumbnail. It is read from the same lazily rendered preview cache as the Pages panel, one page at a time, and disappears when the pointer leaves. There is no thumbnail while a tab is dragged, while the tab menu is open or with a touch-style coarse pointer; the tab's name stays its accessible label.
- `Ctrl+Tab` switches to the next open tab and `Ctrl+Shift+Tab` to the previous one, wrapping at both ends. With only one tab the page does not change. The `»` list and the tab menu stay the clickable alternatives.
- A mouse wheel over the row scrolls the tabs sideways; a horizontal wheel or `Shift`+wheel scrolls directly. The wheel never zooms or pans the drawing, does not move focus, and the active tab scrolls back into view when it changes.
- The row is session state. Tabs are not saved in the `.gridscalr` file and are lost when you close the project or restart GridScalr. A project with no pages hides the row.

## Reference view

**View → Reference view (same page)** (`Ctrl/Cmd+Shift+2`) opens a second, read-only canvas beside the main one. Its toolbar selects the source:

- **Same page** mirrors the current page by default. Pan and zoom stay synchronized, and the reference follows the primary page until you choose another page in the reference bar. The bar shows a short hint explaining that this is not a second drawing.
- **Revision** compares a saved `.gridscalr` project. Choose **File → Compare → Compare with revision…**, use **Open…** in the pane, or select **Revision** and pick the file.
- **Drawing** compares a raw PDF drawing. Choose **File → Compare → Compare with drawing…**, use **Open…**, or select **Drawing** and pick the PDF.

The bar also names the loaded reference and shows its page count. **Open…** replaces the reference for the current source, and the close button restores the primary canvas. Drag the divider to change how much room each pane gets, and use the mouse wheel or a touchpad pinch over either pane to zoom.

The reference bar has its own page controls: **‹** and **›**, a page number, and **Follow primary**. Changing the reference page never moves the primary canvas, so you can keep a detail sheet beside the sheet you are measuring. Choosing a page turns off **Follow primary**; press it again to return the reference pane to the primary page. Zoom and pan stay linked in both modes, and switching source resets the reference pane to the primary page.

The reference pane is for comparison only: selection, editing, layers and undo belong to the primary canvas. Closing the pane does not change the drawing, the project or the undo history, and the reference state is not stored in the project file.

## Compare a revision or drawing

A revision reference opens a comparison panel beside the canvas:

- **Side by side** shows the current and reference page next to each other with the same pan and zoom. The pages follow the primary page until you choose a reference page with the page controls.
- **Overlay** stacks the reference over the current drawing. Use **Opacity** to make the reference lighter or heavier; white page areas are transparent in this mode.
- **Changed**, **Added** and **Removed** count the differences. The list can be filtered to changes only, one status, or every item, including unchanged items.
- Click a row to jump to that page and item. A changed item moves the primary canvas; an added or removed item moves the reference pane to its page without changing the editable project page.
- Warnings call out different page counts, drawing names and page scales.

The comparison compares measurements, drawings, symbols and their properties. The visual pages show the source drawings; the **Differences** table lists the markup changes. It is not a semantic diff of the PDF's raw vector operators. Edits made while comparing refresh the list after a short pause, and **Refresh** forces it immediately.

A **Drawing** reference is a raw PDF, so it has no markup list. The panel still shows the drawing name and page count, keeps **Side by side**, **Overlay** and **Opacity**, and explains that no markup comparison is available. **Export PDF** writes `<project>-comparison.pdf` with a summary and page-by-page visuals. For a revision it also includes warnings and the difference table. The export refuses to overwrite any source drawing. Close the comparison with **Close comparison**; the reference pane returns to the same-page layout if it was open before.

Use the collapse chevron in the panel header to hide the comparison panel while you work on the drawing. A **Compare** tab at the right edge of the canvas brings it back; closing the reference pane removes the tab.

## Search text

**View → Search text…** (`Ctrl/Cmd+Shift+F`) searches across every page. Digital PDFs use their PDF text layer. For scanned TIF pages and image-only PDF pages, choose **OCR scans** in the search panel to run local OCR with bundled English and Swedish models. Type a room name, equipment tag, sheet number or phrase; results show the page and a snippet. Select a result to jump to the page and highlight the matching text on the drawing. Use `↑` / `↓` and `Enter` to move through results without leaving the panel.

OCR is a deliberate action because it takes time. The resulting words, bounding boxes, engine and source checksum are stored in the project file, so reopening the project does not OCR the same page again. The PDF text index itself is built in memory and discarded when the project closes. Search and OCR run entirely on the machine; nothing is uploaded. OCR quality depends on scan resolution and contrast, and only the bundled English and Swedish models are available.

## Open drawings and projects

### New project

**File → New project…** asks what the project should start with: a PDF/TIF drawing, a page created from a selection of a drawing, an operation card sheet, or a blank page. For a sheet, choose a template, paper (A3 or A2) and a project name. For a blank page, choose only the paper and a project name. The first page is added immediately; a sheet arrives with its title block ready to fill in. If the current project has unsaved changes, GridScalr asks before discarding them.

### Operation card sheets

An operation card sheet is a page created from a built-in template instead of a PDF. It has a title block and revision table on every sheet.

- **Add a sheet:** open the Pages panel menu or the empty area context menu, choose **Add pages…**, then **Operation card sheet**, a template, paper and a sheet name. Sheets append at the end, like imported pages.
- **Fill in fields:** double-click a cell, or choose **Edit sheet fields…** from the page card menu. The form edits every field on the sheet. Table cells can also be filled directly on the canvas.
- **Multi-line fields:** project name, logo and the wide system/equipment cell accept up to three lines; title-block values accept two. Press `Enter` for a new line inside a multi-line cell, or `Ctrl/Cmd+Enter` to commit. Long lines wrap inside the cell.
- **Data summary:** choose the **Data summary** template for a sheet with a table. The table has fixed column headers and 9 mm rows; the number of rows depends on the paper (about 23 on A3, more on A2). Fill the cells in the form or double-click them. Need more rows? Create another data-summary sheet and continue there.
- **Page number:** the **Page** field is free text. It is prefilled with the sheet ordinal and never updated automatically.
- **Export:** fields are drawn into the PDF even when every layer is hidden. The exported text is searchable. Hiding layers never hides the title block or table.
- **Not to scale:** template sheets show **Sheet · not to scale** in the status bar and do not need calibration.
- **Paper:** choose A3 or A2 when the sheet is created, or change it under **Edit sheet fields → Paper**. The title block keeps its physical size; the drawing area grows on A2 and the data table gains rows. Field values are kept, including table cells in rows that are currently hidden on a smaller sheet.

![A3 operation card sheet with schematic symbols, drawing layers and the title block filled in](screenshots/operation-card.png)

### Blank pages

A blank page is an A3 or A2 page with no drawing frame, title block, revision table or sheet fields. Choose it when you need free space for notes, sketches, symbols or images rather than an operation card layout.

- **Add a blank page:** open the Pages panel menu or the empty area context menu, choose **Add pages…**, then **Blank page**, paper and a page name. It appends at the end like every other page.
- **No sheet fields:** the page card menu does not offer **Edit sheet fields…**, because there are no fields to fill in. Use text boxes and the drawing tools directly on the page.
- **Paper:** A3 and A2 are chosen when the page is created. The blank page is a template page, so it shows **Sheet · not to scale** in the status bar.

### Create from selection

Both **File → New project…** and **Add pages…** offer **Create from selection**. It frames a rectangular area of an existing drawing and places it on a new A4, A3 or A2 page in portrait or landscape.

- **Add to the open project:** choose **Add pages… → Create from selection**. The crop view shows the current page first; when the project has several source pages, pick another under **Source page**. If the project has no pages yet, pick a PDF or TIF first.
- **Start a new project:** choose **File → New project… → Create from selection**, pick a PDF or TIF, then frame the area. Confirming creates a project whose first page is the excerpt; the full source sheet is not added.
- **Frame the area:** drag the frame to move it, drag a corner handle to resize it with the paper aspect locked, or pan, zoom and fit the drawing. Focus the frame or a corner handle and use the arrow keys for precise movement; hold `Shift` for larger steps. Drag the background, use the mouse wheel or pinch to zoom, or hold `Space` while dragging to pan. The area always stays inside the source page and the outside is dimmed.
- **Paper:** choose A4, A3 or A2 and portrait or landscape. The default orientation follows the source page.
- **Scale:** when the source page is calibrated, the new page receives the matching scale automatically and the crop view shows the resulting ratio. An uncalibrated source stays **Not to scale until you calibrate the new page**. A new project started from a PDF or TIF has no stored calibration, so its excerpt starts not to scale.
- **What is created:** the new page is an ordinary project page with a vector PDF excerpt that keeps the original text, so tools, labels, layers, rooms, save/reopen, export and packages work as for any page. A TIF source is first converted to its existing derived PDF. The original PDF or TIF is never modified. On desktop, saving the project writes the excerpt PDF into a managed copy in `<project>.drawings/`; until then (an unsaved project, recovery snapshot, browser fallback or a copy) its bytes travel in the project's embedded excerpt field so reopening stays lossless. **Save a copy…** and conflicted copies write pending excerpts into the copy's own drawings folder. Polygon or freeform selections, encrypted PDFs and re-editing the crop after creation are not supported.

### Open a drawing

**File → Open drawing…** (`Ctrl/Cmd+O`) opens a PDF or TIF. With no project open, this creates a new project. You can also right-click an empty spot in the **Pages** panel and choose **Add pages…**.

A PDF or TIF with several sheets opens a page picker with a preview of every page before anything is imported. Clear the pages you do not need, or use **Select all** / **Clear all**, then choose **Create project** or **Add pages**. Single-page files skip the picker.

With a project already open, the selected pages are **added after the existing pages**. The picker shows where they will land. New sheets never change existing page numbers unless you reorder or delete a page.

### Drawing sources and managed copies

A PDF drawing is stored in one of two ways:

- **Reference** – GridScalr reads the original file by path and checks its SHA-256. This is the default for an ordinary local file.
- **Managed copy** – GridScalr copies the PDF into `<project>.drawings/` next to the project file and links it relatively. The original is never modified. This protects the working drawing when the source is on a shared or cloud-synced folder and may change or move.

When you open a drawing from a UNC network path or a folder that looks like OneDrive, Dropbox, Google Drive, iCloud, Box, SharePoint, Nextcloud, ownCloud, Seafile, pCloud, MEGA, Yandex Disk or Nutstore, GridScalr recommends **Copy drawing into project** and explains why. Choose **Cancel** to keep a normal reference; the recommendation is never automatic.

A managed copy needs a saved project. If the project is new and unsaved, GridScalr asks you to save it first, then copies the drawing and saves the managed link. It never falls back to embedding a PDF in the project JSON.

Use the right-click menu on a page card for the drawing actions. A PDF source offers the full set; a TIF source keeps its derived PDF in the rebuildable cache beside the project, so it offers **Replace source…** only.

- **Use managed copy** – copy this reference PDF into the project and switch the document to managed mode. Provenance is kept as the original path and checksum. A drawing above the 1 GiB source limit is refused before anything is copied, with a localized message.
- **Detach from source** – keep the managed copy but clear its link to the original path.
- **Reload source** – re-read the current file and update the checksum. It refuses a changed page count and points to **Replace source…**.
- **Use current source** – accept the current on-disk checksum without re-rendering the working drawing.
- **Relink source…** – find a moved reference file. GridScalr verifies the page count, warns on a checksum mismatch, and searches the project folder and its drawings folder by checksum before asking you to pick a file.
- **Replace source…** – map a new revision of a PDF or TIF when pages were added, removed or moved. A TIF replacement converts the new scan to its derived PDF and compares the raw TIF checksum, so the pages keep their identity. When the replaced PDF is a managed copy, GridScalr copies the new revision into the project folder as well, so the document stays a managed copy and its provenance points at the new pick. The previous copy is left on disk and appears under unused managed copies in the project doctor until you remove it.

**File → Import → Consolidate drawings…** copies every remaining referenced PDF into the project folder, checks each checksum, rewrites the paths and reports how many drawings were copied. It is one explicit action with a recovery checkpoint; originals are untouched. If any source changed or is missing, the project is not modified.

While a project is open, a source-changed or missing-source banner offers **Reload**, **Use current**, **Relink** and **Copy into project**. Nothing is accepted automatically. A page-count change is never guessed; use **Replace source…** to map the pages.

A project can reference a drawing outside its own folder, for example a shared plan library. Opening such a project shows a dismissible warning that names the drawings and offers **Copy into project** or **Relink**. GridScalr never blocks a legitimate reference, but treat a project file as input: it can point at any PDF you are allowed to read, so only open projects from a source you trust. The warning also appears in **File → Maintenance → Project doctor…**.

GridScalr never writes to a referenced drawing, to the original path recorded behind a managed copy, or anywhere inside the `<project>.drawings/` folder. A save or export that resolves there, through a symlink or an alternate spelling, is refused.

### Open a project

**File → Open project…** (`Ctrl/Cmd+Shift+O`) opens a `.gridscalr` file. Source PDFs are referenced by path and SHA-256, or by a relative managed-copy path; if a PDF has moved, GridScalr asks you to locate or relink it. A project file above 256 MB is refused with a clear message instead of being loaded, and the open project is left untouched.

### Open from Explorer or Finder

Installing GridScalr registers `.gridscalr` as a project file type, so double-clicking a project opens it in GridScalr. If GridScalr is already running, the existing window comes to the front and opens the project there instead of starting a second copy.

The same start argument accepts a PDF or TIF drawing: with no project open it starts a new project, and with a project open it opens the page picker and appends the selected pages, exactly like **File → Open drawing…**. GridScalr keeps one project per window, so only the first file in a multi-file launch is opened.

The portable executable and the AppImage do not register file types. Use the installer (`.msi`, NSIS setup, `.deb` or `.dmg`), or open the file from inside GridScalr. GridScalr does not claim `.pdf`, so double-clicking a PDF only opens it here after **Open with…**.

### Recent files

**File → Open recent** lists the ten most recent projects and drawings. The welcome screen shows the same list and marks entries whose file is missing. Remove single entries or clear the whole list under **Settings → Preferences… → Data**. Recent files require the desktop app; the browser preview cannot reopen local paths.

### TIF drawings

Scanned drawings in **TIF/TIFF** are imported as real pages with their own paper size and scale. The format is detected from the file contents, not the extension.

- 1-bit CCITT Group 3 or Group 4 scans are embedded losslessly, without re-encoding.
- JPEG-in-TIFF scans (new-style compression 7 and old-style compression 6 with a complete JPEG stream) are embedded with their original JPEG data, never re-encoded. A shared **JPEGTables** set is joined to each strip first. Greyscale, YCbCr, RGB and CMYK JPEG scans are accepted; a CMYK stream keeps the sample convention recorded by its Adobe marker, and YCCK is rejected rather than guessed.
- Stripped or tiled greyscale and RGB(A) scans with no compression, PackBits, LZW or Deflate compression are decoded and embedded as a PDF image, including the horizontal predictor at 8 and 16 bits. 1, 2, 4, 8 and 16 bits per sample are accepted; 16-bit samples are reduced to 8 bits and RGBA transparency is flattened over white. A tiled scan is composed tile by tile in the correct order, including cropped edge tiles, so the page dimensions and pixels match the source.
- The page size comes from the scan's DPI tags. DPI gives the paper size, not the drawing scale, so calibrate against a known dimension as usual. If the scan has no resolution tags, 300 DPI is assumed and a warning is shown.
- Multi-page TIFFs become several pages. Reduced-resolution preview images are skipped. Orientation tags 1, 3, 6, and 8 are honoured.
- The converted PDF is a rebuildable cache in the folder `<project>.derived/` beside the project file, so the `.gridscalr` file stays small and every save, autosave and undo snapshot stops carrying the scan. The cache is named by the scan's checksum, the converter version and the page count. Keep the folder next to the project when you move it; if the cache is missing and the original scan is still where the project expects it, GridScalr rebuilds the page silently. If both are gone, one dialog names the page and offers **Locate the scan…**: pick the original TIF and the page is rebuilt. A scan that does not match the project's checksum is refused, because a different revision would change what the project measures.
- A colour cache is large on disk even though it left the project file: a measured six-sheet A2 set took 59 MB in `<project>.derived/` and only 10 kB of project JSON. GridScalr warns once when the derived cache for a project reaches 160 MB, or when the project file plus its cache approaches the 256 MB project limit. The warning never blocks a save. Split a large colour set into one project per building or floor. A 1-bit CCITT or JPEG-in-TIFF scan stays about as small as its source file, so it stays inside the project file and gets no cache entry.
- Limits: 400 megapixels per page, 200 MB per file, 256 MB of decoded colour data per page and 65 536 tiles per page. Palette colour, JPEG 2000, tiled JPEG and tiled CCITT scans, per-strip old-style JPEG without a complete stream, horizontal differencing on 1-, 2- or 4-bit samples, YCCK colour, planar channels, signed or floating-point samples and oversized tile grids are rejected with a message that names the reason.

### Page thumbnails

The **Pages** tab shows a preview of each sheet along with its page number, page size, status badges and item count. Previews follow the sheet's aspect ratio, trim obvious white page margins, and show the source drawing, not your markups. When a project uses more than one source drawing, each card also names its source with a file icon. Right-click the **Pages** tab for the view options: **Group by source**, **Show source on cards** and **Show page numbers on thumbnails**.

### Page status badges and filters

Every page card carries compact badges so a problem is visible without opening the sheet:

- **Source changed** – the drawing file on disk no longer matches the checksum stored in the project. It appears after the app checks the source files, which happens on open, on window focus and every 30 seconds, and disappears after **Reload source** or **Use current source**. Until a check has run, no page claims its source changed.
- **Superseded source** – the page still belongs to the old drawing after **Replace source…** because it was not mapped to a page in the new file.
- **OCR missing** – a scanned TIF page with no stored OCR text yet. **OCR stale** – a stored OCR result that was made from a different source revision, for example after replacing the source drawing. Run **Search** (`Ctrl/Cmd+F`) and its OCR action to add or refresh the text.
- **Scale locked**, **Calibrated**, **Blank**, **Template** and the item count describe the sheet itself.

The status filter appears at the top of the Pages panel only when at least one page has a problem, and then lists **All** plus the problem types that match pages: **Changed source**, **Superseded**, **OCR missing or stale** and **Scale locked**. Each button shows how many pages match. The buttons work with the keyboard, the active filter is exposed as a pressed state, and every badge is a text label, so no state depends on colour alone.

A filter is a view, not a change: it stays active while the panel re-renders and is never written to the project. Dragging a card and dropping a drawing on the panel are turned off while a filter hides pages, because the drop position would be ambiguous; **Go to page**, renaming, locations and the other page actions still work. The page menu, **Insert page**, **Move page to position…**, **Duplicate page…** and **Delete page…** keep working because they resolve the page by its stable ID rather than by the visible card position. Choose **All** to reorder or drop again. If a filter matches no page, the panel says so instead of showing an empty list.

The panel mounts a window of pages around the page you are working on, so a project with thousands of pages stays responsive. When the list is longer than one window, a range bar shows **Pages 1–120 of 4000** with **Previous**, **Next** and a page-number jump field. With a status filter active the bar counts the matching pages instead, for example **Matching pages 1–20 of 20**, and the jump field goes to the Nth matching page. Jumping centres the window on that page and opens it; **Previous** and **Next** move the range without changing the current drawing. Navigating with `PageUp` / `PageDown`, a card click, a keyboard move, a bulk duplicate or any command that moves the current page outside the window recentres it automatically, so the page or copy you are working on stays visible and focused. A page outside the mounted window has no card on screen: reach it with the range buttons or the jump field, or with **Move page to position…** for a reorder. No page is dropped from the project, and every page keeps its stable ID and remains selectable and reorderable once its window is shown.


Previews are produced on demand: only the cards near the visible part of the list are rendered, one page at a time, and the result is cached for the session. Opening a project with many pages therefore does not rasterise every sheet up front. A very large scanned TIF can still take a moment the first time its preview is built; the page itself is unaffected. Clearing the project or deleting a page discards the cached previews.

Right-click an empty spot below the page cards to open **Add pages…**. The menu does not appear on a page card, which has its own menu with **Go to page**, **Rename page…**, **Set location…**, **Insert page before…**, **Insert page after…**, **Move page to position…**, the drawing-source actions from **Drawing sources and managed copies**, **Replace source…**, **Duplicate page…**, and **Delete page…**. Press `Shift+F10` or the Menu key on a focused page card to open the same menu without a pointer.

Double-click a page name to rename it inline. Named pages show their title in the card and in the title row; unnamed pages keep the automatic **Page N** label. **Set location…** adds an optional building and floor to the sheet. These labels are used by Markups grouping and follow a duplicated page, but they do not affect measurements, quantities or exports.

### Duplicate a page

Right-click a page card and choose **Duplicate page…**, or press `Alt` + `Shift` + `D`. Choose whether to copy:

- **Page name** – the name is editable before duplicating.
- **Page scale** – keeps the calibration and scale lock.
- **Markups and drawings** – copies every item on the source page.

The copy is appended at the end with a new stable page ID and references the same source sheet. The original PDF or TIF is never modified. Page-specific layer visibility, lock settings, building and floor labels always follow the copy. Duplicating one page is structural and cannot be undone. It is useful when the same drawing needs a separate takeoff, such as one page for windows and another for doors.

Select several cards with `Ctrl`/`Cmd`-click or `Shift`-click and press `Alt` + `Shift` + `D`, or choose **Duplicate page…** on one selected card, to duplicate the whole selection. The dialog names the new page range, and the copies append in project order as one undo step. Every existing page keeps its ID and state; each copy gets a fresh ID and copies the scale, name and markups you choose.

### Reorder, insert and delete pages

Drag a page card, or the grip in its corner, and drop it on the line between two cards to change the project page order. The line follows the pointer at the position the card will take, and the cards that will move are dimmed and ringed as held; the line is drawn above the panel, so scrolling never hides it. The panel scrolls while a card is held near its top or bottom edge. Drag works on the cards the window currently mounts; to move a page from another part of the project, jump to it first or use **Move page to position…**, which reaches every position. `Ctrl/Cmd` + click adds pages to the selection and `Shift` + click selects a range, so dragging any selected card moves the whole selection as one block. The selection stays inside the mounted window — moving the range or changing a filter drops cards that are no longer shown — so a confirmation never names a selected page that was not on screen. By default pages stay in one flat, ordered list and each card names its source document when the project has more than one. Right-click the **Pages** tab and choose **Group by source** to group the same ordered list under a document heading instead; grouping is a view of the order and never changes it. A drop that crosses into another document names that document on the drop line. `Alt` + `Up` / `Down` moves the selection one position and `Alt` + `Home` / `End` moves it to the ends; the result is announced to screen readers. `ArrowUp` / `ArrowDown` / `Home` / `End` move focus between cards without changing the selection. Every page keeps its stable ID, so items, layer page state and page settings stay with the sheet, and every drop writes one recovery checkpoint. A reorder is also one undo step: **Undo** restores the previous page order and keeps the sheet that was on screen in view.

The page menu offers the rest of the workflow, and each action is also on the keyboard when a page card or the canvas has focus. **Insert page before…** and **Insert page after…** name the target first, for example **before page 3 — Sheet A-101**, and ask before they add another record for the same source sheet; `Alt` + `PageUp` / `PageDown` inserts before or after the current selection. **Move page to position…** (`Alt` + `Shift` + `M`) lists every position that actually changes the order and moves the page or the whole selection there as one undo step. **Duplicate page…** (`Alt` + `Shift` + `D`) opens the duplicate options; with several cards selected it duplicates the whole selection as one undo step. **Delete page…** (`Alt` + `Shift` + `Delete`) asks for confirmation; with several cards selected the confirmation names the page count. Page numbers in the title row, Markups and reports follow the current order. Deleting one page or a selection stays an explicit, confirmed action and cannot be undone.

Drop a PDF or TIF drawing on the page cards to add its pages. The insertion line shows where the pages will land; dropping below the last mounted card places the new pages after that card, which is the project end when the window shows the last page. The usual page picker and import preflight appear before anything changes, and the whole import is one undo step. If the import recommends a managed copy and you accept it, the verified copy and the imported pages still form one undo step; Undo removes the pages, while the copied file stays on disk for the project doctor's unused-copy cleanup. Dropping a `.gridscalr` project here does not open or replace the current project; use **File → Import → Import pages from project…** instead.

**Delete page…** removes that page record, its items and its layer page state. `Alt` + `Shift` + `Delete` opens the same confirmation. Select several cards first to delete them together; one confirmation names the page count, one recovery checkpoint is written and every page cascade is applied in one pass. Later pages are not renumbered in the saved file; only their displayed numbers change. Deleting is structural and cannot be undone. A project may have no pages at all.

### Replace a source drawing

Right-click a page card and choose **Replace source…** when a drawing is reissued with pages in a different order or with a sheet missing. Pick the new PDF or TIF, then map each project page to a page in the new file. A TIF is converted to its derived PDF before mapping and is checked against the raw TIF file, so a scanned revision follows the same rules as a PDF. The default mapping is the same page position; remap the rows when sheets swapped places. Mapped pages keep their ID, markups and page settings. Pages without a mapping stay on the old source, marked **Superseded source**, until you review them and use **Remove superseded pages…**. Calibration, page size and drawing scale warnings appear before you apply, and the values are kept; check them after replacing the source. The original files are never modified.

Replacing a managed copy keeps managed mode: the new PDF is copied into `<project>.drawings/` and verified before the project changes, and the document's original path and checksum are replaced with the new pick's. The old managed file is not deleted. It is now unreferenced and is listed by the project doctor's unused managed copies so you can remove it explicitly. If the new PDF cannot be copied, the replacement is cancelled and the document keeps its previous source. A TIF replacement stays a reference because its derived PDF is derived data: the cache is rebuilt from the new scan and never becomes a managed source.

### Start with a blank project

**File → New project** offers **Blank project** beside a PDF import, **Create from selection** and a sheet. A blank project starts with no documents and no pages, but keeps its settings, categories, count types and default layers. Add pages or import project pages whenever you are ready.

### Import pages from another project

Use **File → Import → Import pages from project…**, or right-click the empty area below the page cards and choose **Import pages from project…**, when work was split across two `.gridscalr` files.

1. Choose the source project.
2. The picker groups its pages by source document. Each card shows the sheet preview, page name, location and item count. No pages are selected at first.
3. Select the pages you need and choose **Import**.

The pages are appended after the existing pages by default. Existing page numbers do not move unless you reorder or delete a page. The source project is read-only and is never changed.

- **Each imported page gets its own layers.** New page-scoped layers use the source layer names, colours, opacity, visibility and lock state. Items are never merged into layers that already exist on another page. Layers with the same name from different pages stay separate objects and appear when their page is opened.
- **Copied page data:** page name, building and floor, calibration and scale lock, OCR text, and every item on the page. Operation-card title-block fields are copied exactly.
- **Merged project data:** only the categories, count types, line types and embedded images that the imported items actually use. Matching categories are reused by name; conflicting names keep the destination project's settings.
- **Missing PDFs:** a page whose PDF cannot be found stays selectable in the picker and is marked **File missing** with no preview. Use **Locate…** on its group to resolve the file before importing, or select the pages anyway and resolve it in the preflight with **Relink…**. A missing page is never skipped silently: **Import pages** stays disabled until that document is relinked or you choose **Skip these pages**, which drops its selected pages with a warning. A TIF page is available when its derived PDF is embedded, its cache is present beside the project, or its original scan is reachable so the cache can be rebuilt; a TIF with none of those stays disabled in the picker, and opening the project offers **Locate the scan…** instead.
- **Undo:** the whole import is one step. `Ctrl/Cmd+Z` removes the imported pages and their layers; `Ctrl/Cmd+Shift+Z` brings them back. The imported PDFs stay in memory until the project is closed or replaced, which is what makes redo immediate.
- **Units and metadata:** the destination project keeps its units, metadata, settings, saved Markups views and count presets. Imported measurements keep their geometry and are displayed in the destination's units.
- **Preflight:** before anything changes, GridScalr shows the pages, items, documents, categories, count types, line types and image assets that will be added. The **Source files** table shows every selected document with its verified state. A missing PDF offers **Relink…**; the replacement is checked for readability, page count and SHA-256 checksum before it is used. It also offers **Skip these pages**, which is the explicit confirmation that its selected pages are dropped; while a missing document is neither relinked nor skipped, the summary names it and **Import pages** stays disabled. A different checksum or page count is never accepted silently: **Import pages** stays disabled until you choose **Use anyway** for that file, or you relink a correct copy. **Forget relink** returns the document to the path recorded in the source project. If an imported measurement links to a room or takeoff table, or carries a custom value, that does not exist in this project, the preflight names the counts. **Clear unresolved links** is off by default; when on, the commit clears the dangling room link, removes a placed table whose takeoff table is missing and drops the custom values, and the counts are reported after the import. Registers are never merged or remapped, and the source project and source file stay untouched. The summary beside **Import pages** always shows the current missing-file, skipped-page and changed-file state. Choose **Cancel** to leave both projects and every source file untouched.
- **Provenance:** each imported page stores the source project ID, the source file's SHA-256, size and modification time, the source page ID, the import time and the GridScalr version. The hash is computed over the raw `.gridscalr` bytes, so it matches the checksum shown for packages and backups. Pages imported by an older release keep their historical hash, which was computed from the decoded text; GridScalr does not rewrite it. Provenance is additive optional data in schema 25; older files load unchanged and are never given invented provenance. Select the page and open **Properties** to see a read-only **Imported page** section with the shortened source project ID, the short revision hash and size, the revision time, the source page and the import time. A normal page shows no provenance section, and a malformed record is omitted rather than displayed.
- **Packages:** `.gridscalr.zip` cannot be imported directly. Extract the package first and choose the `.gridscalr` file inside it.

The preview shows the sheet background, like the Pages panel; markups are not composited into the thumbnail. Use the page name and item count to identify the right card.

To replace a sheet that was edited in the wrong project, import the corrected sheet first and then delete the old page. The later pages keep their stable IDs and their measurements, so the corrected sheet takes the old position and the displayed numbers after it move down by one. Deleting a page is still a separate structural step and cannot be undone.

### Project integrity and the project doctor

GridScalr checks a project's internal references before a normal save and after
opening a file. The checks cover duplicate document, page, layer, item, asset,
category, count-type, line-type, count-preset and Markups-view IDs; missing
pages, layer home pages, page state, categories, count types, line types, image
assets and report logos; page ranges, copied-page provenance, OCR source
revision, asset MIME/data agreement and image or text-box geometry. Zero pages
and zero documents are valid, not corrupt.

- **Normal save:** errors block the save and open the **Project doctor**.
  Warnings are listed and can be accepted. A clean project saves normally.
- **Round trip:** after serialising, GridScalr parses the result back and checks
  that no documents, pages, layers, items, assets, categories, count types, line
  types, count presets or Markups views would be dropped before it writes.
- **Load report:** when an opened project contains dropped, repaired or invalid
  data, the load report names it instead of filtering it silently.
- **Project doctor:** open it from **File → Maintenance → Project doctor…**, or from a blocked
  save or a load report. It has four tabs: **Project**, **Sources**, **Loading**
  and **Repairs**. **Project** summarises the project's errors, warnings, pages
  and items and lists issues by severity when no explicit repair is available;
  **Sources** checks every external drawing; **Loading** holds the load report;
  and **Repairs** lists the available repairs. A filter in **Repairs** narrows
  the list by severity, entity kind or repair availability; a filter only narrows
  the list — it never changes which repairs are available — and **Select all
  shown repairs** adds only the repairs for the filtered issues. Each repair
  shows how many changes it would make, and the preview lists the concrete
  duplicate renames (`from → to`) and the dangling references it would remove,
  with before and after error and warning counts. Tick the repairs you want and
  choose **Apply selected repairs**; only those kinds are applied. A repair
  changes an in-memory copy only; **Save repaired copy…** writes that copy to a
  new file. Cancelling writes nothing and leaves the open project unchanged. The
  source project is never repaired in place.
- **Sources:** the doctor's **Sources** tab checks every external drawing and
  reports it as available, missing or changed, and separates reference drawings
  from managed copies. A missing or changed source is a warning, never a save
  error. **Relink…** opens the existing relink flow for that drawing, and
  **Copy into project** stores an available reference as a managed copy. Source
  actions are only offered while the project is open and writable; a load report
  checks availability without changing anything. After an in-memory repair, save
  the repaired copy first — source actions stay disabled until then so the
  repaired copy and the open project cannot diverge.
- **Unused managed copies:** the same **Sources** tab lists every file in the
  project's drawings folder that no document references, with its size and the
  total.
  Select the copies, choose **Remove unused drawings…**, review the full list and
  count, and confirm. The listing and the reference set are checked again
  immediately before the removal, so a copy that is still referenced, or became
  referenced while the dialog was open, is skipped. Nothing is removed
  automatically. A removed copy goes to the operating system trash when that is
  available; otherwise it is moved into one timestamped `.removed` folder beside
  the project, and the doctor reports that path so you can restore or delete the
  files yourself. The action is disabled for a read-only project and when the
  folder holds no unused copy.
- **View-only:** choose **Open view-only** in a load report (or from the doctor
  footer while still available) to inspect the damaged project without changing
  it. Use **Save a copy…** or **Save repaired copy…** to keep work.
- **Loading tab:** lists dropped, repaired or invalid data from the last open
  instead of filtering it silently; an empty load report shows a clear no-data
  note.
- **Diagnostics:** **Export diagnostics…** writes a technical text file with
  issue codes, entity kinds and counts. It contains no drawing names, labels,
  project metadata or file paths.

### Delete a page

If you imported the wrong drawing, delete the page from the **Pages** tab:

1. Right-click the page card and choose **Delete page…**.
2. Confirm the warning.

Deleting a page:

- Removes all measurements, highlights, images, and page scale stored on that page.
- Keeps every other page's stable ID, measurements and page state. Only the displayed page numbers after it move down by one.
- Deletes the source document reference when its last remaining page is removed. The original PDF or TIF file on disk is never modified.
- Cannot be undone.
- Leaves empty page-scoped layers behind. Remove them from the Layers panel if they are no longer needed.

A project may have zero pages. An empty project is valid, and you can open a drawing or add a sheet or blank page at any time.

## Set the page scale

A page scale is required for real-world length and area values. The scale is stored per page.

### Calibrate against a known dimension

1. Choose **Calibrate** in the tool rail, or open the page scale chip in the status bar and choose **Calibrate…**.
2. Click the two ends of a dimension with a known real-world length.
3. Enter the length and choose its unit (mm, cm, m, in, ft, or yd).
4. Optionally apply the scale to every page and update existing measurements.

![Calibration dialog with a known length and options to update measurements](screenshots/calibration.png)

### Enter a printed scale

Choose **Manual scale…** from the page scale chip in the status bar and enter the printed drawing ratio as `1:N`. Presets for 1:50, 1:100, 1:200, and 1:400 are available.

Manual scale assumes the PDF page is at its physical paper size: 1 mm on paper equals N mm in the real world. It replaces a reference calibration on the affected pages and draws no reference line or calibration label.

### Apply and lock

- **Apply to all pages** copies the scale but not the lock, and skips locked pages.
- **Lock scale** prevents changing the scale through calibration, manual scale, editing, or clearing. The lock is undoable and does not affect measurements, exports, zoom, or page navigation.
- Clearing a page scale does not delete measurements. Measurements created while a page was calibrated keep a scale snapshot and their original values.

When a measurement keeps an older scale than the page, Markups and Properties show a small warning on that value, for example `Measured at 1:50; the page is now 1:100`. Recalibrating with **Update existing measurements** clears the warning; the value is never changed silently.

Measurements without a scale are shown in PDF points (`pt` / `pt²`) and are excluded from quantity totals.

## Measure

Measurements are added to the active **measurement layer**. Choose the target layer in the measurement flyout or the Layers tab. The flyout lists only the measurement layers that can receive an item on the open page: hidden, locked and other-page-only layers are left out. New measurements use a **0.75 pt** paper-space line weight; change it in **Properties → Stroke width** from 0.25 to 8 pt. The line weight is stored per item and is used by the PDF export. While you draw, the preview uses the target layer's colour, so the finished measurement matches the colour you saw during measuring.

Radius, diameter and arc share one **Circle & arc** button in the tool rail, and angle and slope share an **Angle & slope** button. Click the button to open the measurement flyout with the last variant already active, or long-press/right-click it for the same flyout. Choosing another variant activates it and closes the flyout. The shortcuts `Q`/`W`/`Z` and `E`/`J` keep working directly.

### Length

Choose **Length** (`L`) and click each vertex. Press `Enter` or double-click to finish. Hold `Shift` to constrain the angle.

Length measurements can use a **Solid** or **Dashed** line style in Properties. With **Smart length labels** enabled, metric lengths below 1 m use the project unit and longer values switch to metres. Drag the value label on the plan to place it manually when labels are tight; a visible leader line connects it to the nearest point on the line or outline. Right-click the label to **Reset label position** or **Choose connection point…** and then click the exact point on the line. The same label dragging and resizing works for areas and counts.

### Radius and diameter

Choose **Radius** (`Q`) or **Diameter** (`W`), click the circle centre and then a point on the circle. Radius shows `R 4.20 m`; diameter shows `Ø 8.40 m`. The circle is drawn on the plan and the value uses the page scale. The centre and edge points stay editable.

### Arc

Choose **Arc** (`Z`), then click the start point, a point on the curve, and the end point. The value is the arc length along the circle through those three points. A collinear three-point arc is invalid and is not created.

Radius, diameter and arc measurements use the same category, room, label, visibility, lock, deduction-free quantity and PDF export paths as lengths. They are grouped as **length** rows in the quantity report.

### Angle

Choose **Angle** (`E`), then click the first ray, the vertex, and the second ray. The label shows the angle in degrees. The two rays and the angle arc are drawn on the plan; the three points stay editable. Angles are dimensionless, so they do not require a calibrated page.

### Slope

Choose **Slope** (`J`) and click the start and end of the run. The value is the drawn grade: rise over run, shown as a percentage, with the corresponding angle as secondary text. This is a geometric slope from the two points, not an elevation input. Slope is dimensionless and does not require a calibrated page.

### Volume

Choose **Volume** (`M`) and draw a polygon like an area, then finish with `Enter` or a double-click. GridScalr opens a **Volume depth** dialog where you enter the height in the project length unit. Double-click the volume or its label later to change the depth, or use **Properties → Depth**; the label's right-click menu also has **Set volume depth…**. The value is polygon area × depth, shown in the matching cubic unit (`m³`, `ft³` and so on). Volume uses the page scale, category, room and waste/rounding settings, and is exported in the drawing PDF. Like an area label, a volume label can be locked inside its measured shape from the label's right-click menu.

### Area

Choose **Area** (`A`) and click **Polygon**, **Rectangle**, or **Ellipse** in the measurement flyout; the current shape is marked with a check. The same flyout is one click away from the rail's Area button or from the context-bar summary.

- **Polygon** works click-by-click. Click around the perimeter, then click the first vertex or press `Enter` to close it.
- **Rectangle** and **Ellipse** are quick areas drawn by dragging from one corner to the opposite corner.
- Hold `Shift` while dragging a quick area to make a square or circle.
- Choose **Add** or **Deduct** under **Area mode** in the measurement flyout before drawing. Deductions are subtracted inside the same category and room.
- The context bar shows the current shape and area mode in its compact summary; click it to change them.

### Count

Choose **Count** (`C`), pick a project count type, and click the plan. Each count is one piece by default and uses the vector glyph assigned to its type. Set **Pieces per object** in Properties when one symbol represents several identical objects, or apply it to a mixed selection in one undoable action.

The measurement flyout also has a **Pieces** field for new counts and a **Preset** selector. Choose a saved preset to restore its count type, category, room and pieces, or use **Save preset** to keep the current combination for later. Delete a preset from the same flyout when it is selected. Open the flyout with a click on the rail's Count button or from the context-bar summary.

Manage types in the **Takeoff workspace → Definitions → Objects** (the legacy **View → Takeoff settings…** entry opens the same view). Measured objects (categories) and counted objects (count types) are one six-column table. Built-in count types are named by the interface language and cannot be renamed or deleted. Add a counted object, choose one of the five built-in glyphs, and rename it later; deleting a custom type moves its counts to **Other**. Count quantities feed the plan label, the Markups value, the quantity report and the CSV, XLSX and PDF exports. The quantity report keeps one row per count type, so a count schedule for doors, windows and fixtures no longer collapses into one Count row.

In **Markups**, use the **Count type** column, the count-type filter and the **Count schedule** grouping. The drawing PDF legend shows the glyph, type and total for every counted object.

![Takeoff workspace Definitions Objects section with measured categories and custom counted objects](screenshots/takeoff-settings-objects.png)

![Markups table grouped by count type](screenshots/count-schedule.png)

### Measurement labels

Labels are paper-space annotations: the size on the canvas matches the exported PDF at every zoom. Select a measurement and drag the square handle at the label's lower-right corner to resize it, or set **Properties → Label size** from 4 to 16 pt. **Reset label size** in Properties or the label's context menu returns it to the project size. An automatic area label is centred and shrinks down to 4 pt if needed to stay inside the area. Only when even the minimum size does not fit does it move outside with a leader line. Radius, diameter, arc, angle and slope labels are always placed outside their geometry with a leader line, so the value never covers the measured curve, ray or line.

Right-click an area label and choose **Lock inside area**, then **Center**, **Top left**, **Top right**, **Bottom right** or **Bottom left**. The label moves inside the measured area and uses the largest size that fits, up to the project or per-measurement size. This is useful on A4 sheets, where a 6 pt label would otherwise cover most of the room. Drag the label to release the lock and keep the fitted size, choose **Release** in the same menu, or use **Release inside area** in Properties.

The project label size and compact area labels are in **Settings → Project settings… → Measurements → Measurement labels**. Compact area labels show `P 14.48 m` instead of `Perimeter 14.48 m`; the inspector and CSV keep the full wording. Existing projects keep the full wording until the setting is enabled.

### Category and room

While a measurement tool is active, the context bar shows a compact **New measurement** summary with the current category, room, type, area mode and target layer. Click it, or click a measurement tool in the rail, to open the measurement flyout. The flyout changes the category, room, count type, pieces, area shape, add/deduct mode and target layer in one place. The last choice is kept for the next measurement. Room names autocomplete from rooms already used in the project. There is no separate measurement settings popover; the context bar is a read-out that opens the same flyout.

![Measurement flyout with category, room, area shape, area mode and target layer](screenshots/measure-flyout.png)

When a new area lies inside an area that is linked to a room in the space register, Properties offers a **Link to <room> (suggested)** chip for the finished area. Accepting it links the area in one undo step; dismissing it leaves everything unlinked, and an area that already links somewhere, touches the room boundary, or overlaps two rooms is offered nothing. The suggestion never changes the room you chose in the measurement flyout.

Change a measurement's category, room, area mode, line style, or count type later in **Properties**, or for several selected measurements at once. When a markup is selected, the header naming the markup and its layer stays pinned at the top of Properties, so it is clear whether a change applies to the selected markup or the whole layer. The settings are split between the item's own tab (**Measurement & quantities** for a measurement), which holds the category, room, area mode and count type, and the **Appearance** tab, which holds the line style, colour and label settings; use `←` and `→` on the focused tab to switch.

### Custom fields

Custom fields record your own property data, such as fire class, component type or condition, on a measurement. Define them in the **Takeoff workspace → Definitions → Fields → Manage fields…**.

![Takeoff workspace Definitions Fields section listing the measurement and space fields, their applies-to rules and the field sets](screenshots/takeoff-settings-fields.png)

- **Add field** opens the editor. **Label** is what Properties shows. **Key** is the stable identifier used by takeoff tables and CSV and cannot change after the field is created. **Scope** is **Measurement** or **Space**; space fields appear in the space form in the **Spaces** view.
- Choose a **Type**: text, number, number with unit, yes or no, date, one of the options, or several of the options. An option's id stays stable while its label can change. Number fields can set a minimum and a maximum, and text fields a maximum length.
- **Required** marks a field that should be filled. The inspector warns while the value is empty, but the project still saves.
- **Default value** is written when you apply a field set.
- **Only for these measurements** limits the field to item kinds, categories and count types. Leave everything unchecked to show the field for every measurement.
- Reorder fields with the arrow buttons. **Delete** asks first when the field holds values, names the count and removes those values in the same undo step.
- A **field set** groups fields you often fill together. In Properties, choose the set and click **Apply field set** to fill each member's default value. Existing values are never overwritten, and the measurement is not attached to the set. A new measurement also starts with the defaults of every applicable field set already filled into its empty fields, as part of the same creation step — a value you typed is never overwritten, and you can clear or change the filled values in Properties afterwards. A field set can also be saved as a reusable **field-set tool** in Tool Chest with **Save as field-set tool…** on its row here or in the field editor; see [Tool Chest](#tool-chest).

In **Properties**, the **Fields** section on the item's own tab lists the fields that apply to the selected measurement. Each typed input validates when you leave it: an invalid number, date or option shows a message and is not stored, while the other fields keep saving normally. A stored value that no longer matches its field is reported with a clear action; GridScalr never reinterprets it as another type.

![The GridScalr Custom fields dialog over the Takeoff workspace Definitions Fields section, with the Fields tab set to Measurement scope and listing the Fire class and Condition fields](screenshots/fields.png)

![Properties Fields section for a selected floor area with a text value, a choice value and a field-set action](screenshots/fields-inspector.png)

A field's type can change only while it has no stored values, and an enum option that is in use cannot be removed. Create a new field when existing data must keep its type.

Field values are not shown in the Markups table or in the quantity CSV/XLSX reports. They appear as columns in takeoff tables (workspace **Schedules**, then **+ New schedule…**) and in the takeoff table CSV round-trip. See [Known limitations](limitations.md).

### Snapping

When **Snap to geometry** is enabled in **Project settings**, point placement can lock to:

- Endpoints and corners of visible markup segments, including schematic symbol ports
- Segment midpoints
- Intersections between straight markup segments

With a drawing tool active, the marker appears as soon as the pointer is over a target, before the first click. The snap marker names the target type. Hidden items and hidden layers never provide snap targets; locked but visible items do. Set the snap distance in Settings from 2 to 24 screen pixels.

## Rooms and spaces

Open the **Spaces** view of the **Takeoff workspace** (**View → Spaces…** or `Ctrl+Alt+R`) to keep a register of buildings, floors, rooms and zones next to the drawing. The view has a searchable space tree in the left rail, the full space form in the centre and a details inspector on the right. A building contains floors, and a floor contains rooms or zones. Each tree row shows the indented name and room number, the type, the area with its source (measured, manual or missing), and the row actions. The search box filters by name, room number or type and keeps the building and floor of a match visible; expanded and collapsed branches are session state.

![The GridScalr Takeoff workspace Spaces view with the space tree for Main building, Ground floor and two rooms in the left rail, the full space form in the centre and the linked area measurements inspector on the right showing the selected Office room's manual area](screenshots/spaces.png)

- **New space** adds a space. Choose the **Type**, the **Parent**, and then the room number, name, floor, usage and status that apply; **Area source** selects measured or manual area. **Page** links the space to one drawing page; the link is optional. Space-scoped custom fields appear in the same form.
- Editing changes any of those values, including the parent. A space cannot become its own parent or sit under one of its own children.
- Use the **•••** menu on a row to move a space up or down among its siblings, show its linked measurement on the drawing, or delete it.

### Area source

**Area source** decides where the area comes from; the area is never stored twice.

- **Measured from linked area measurements** sums the visible area measurements linked to the space: additions minus deductions, converted to m². If no measurement is linked, the row shows the **Missing** tag; GridScalr never falls back to a manual value on its own.
- **Manual area** stores the value you type. As soon as an area measurement is linked, the measured value wins and the row reports that the manual value is not used.
- Hidden measurements and hidden layers are excluded from the area. Locked measurements are included.
- If a linked measurement has no page scale, the area is reported as missing instead of presenting a partial sum.

### Link a measurement

1. Open the **Spaces** view in the **Takeoff workspace** and use the **+** link action (**Link measurements to …**) or **−** unlink action (**Unlink measurements from …**) on a space row. The workspace minimises so the drawing is visible.
2. A movable, non-modal panel stays above the drawing. Click one or more visible, unlocked area measurements on the drawing (or use the panel's measurement list), then choose **Add measurements** or **Unlink measurements**; **Cancel** or `Esc` ends the flow without changing anything.
3. Confirmation applies the whole selection in one undo step and returns to the **Spaces** view with the target space selected. Cancel returns to the **Spaces** view with the target space selected and focus on the originating row action, without changing the project.

Link selections use the theme accent with solid outlines and unlink selections use the danger colour with dashed outlines, both at reduced opacity so the drawing geometry and layers remain readable. Invalid targets (hidden, locked, not an area measurement, already linked, or not linked to this space) are explained in the panel and on the drawing, and are listed after the selectable measurements under **Unavailable on this page**; measurements excluded from takeoff or without a page scale stay selectable with warnings, and measurements that become ineligible before confirmation are skipped and reported. Empty pages and pages with no eligible measurement show one explanation in the panel body with the next step (change page or cancel) instead of repeating it in the footer. The panel has a fixed header and footer around a scrolling list; confirm and cancel stay visible while many measurements scroll, and removing a selected row moves focus to the adjacent remove control (or the matching measurement toggle when none remains) without jumping the list. The panel can be dragged with pointer, pen or touch and is clamped to the viewport, including narrow windows. Its hint follows the input: desktop names Esc, `Space`+drag, middle-drag, wheel and `Ctrl/Cmd` zoom, while a coarse touch screen names tapping and two-finger pan/pinch and points to Cancel or the close X. While the flow is open, drawing tools and the Tool Chest are locked with a notice in the panel; use `Space`+drag, middle-drag or two-finger drag to pan, the wheel, pinch or `Ctrl/Cmd +/−` to zoom, `Page Up`/`Page Down` for pages, and undo/redo or save shortcuts; Esc, Cancel, the close X or the panel's default close action cancel without changes. On touch, tap an area to select it; a tap cancelled by movement or a second finger selects nothing, and two-finger pan/pinch leaves the selection and notice unchanged. Editable fields, top menus, dialogs and modal surfaces keep their own keyboard handling, and the ordinary drawing selection is left untouched. The right-hand inspector also offers **Link measurement…**, which opens a dialog listing the area measurements that can be linked to the selected space, and an unlink control beside each linked measurement. Every link, move and unlink is one undo step.

A link moves the measurement into the space; linking it to another space moves it again. Locked and hidden measurements cannot be linked (or selected in the drawing-side flow), and only area measurements can be linked. The inspector flags a linked measurement that is hidden, locked, excluded from takeoff or has no page scale. **Show on drawing** in a row's **•••** menu selects the first visible linked measurement and zooms to it.

### Create rooms from the room text

Measurements already carry a room name. In the **Spaces** rail, **Create rooms from the room text** creates one measured room per unique room name and reports how many names already had a room. It never links a measurement: link them yourself so no area appears without a deliberate action.

### Delete a space

Deleting a space asks first and names how many measurements are linked. Confirm and the measurements are unlinked but **not** deleted; the space and its custom field values are removed. One click is one undo step. A space that still has child spaces is kept until you move or delete those children first.

A duplicate room number under the same parent is a warning, not an error. Deleting a page keeps its spaces and only clears their page link, which is reported after the delete.

### Space custom fields

Fields created with the **Space** scope in **Takeoff workspace → Definitions → Fields** appear in the space form. Values are saved with the space in one undo step.

## Tool Chest

**View → Tool Chest…** or `Ctrl/Cmd+Alt+T` opens **Verktygslådan** (English: **Tool Chest**) as a docked left panel with its own icon at the top of the tool rail. It stores reusable tools in user-created **sets**; the set rail is the category, and each tile carries a small type badge (Measure, Count, Symbol, Stamp, Text, Shape, Template, Image, SVG, Field set, Selection) rather than a fixed type category.

- **Two homes.** The **Project** pill keeps sets in the project file (schema 34), so they travel with the project and its package and follow project undo. The **This computer** pill keeps sets in an app-local library outside every project (up to 100 sets; storage or limit failures are reported rather than silently dropped); the project works without it. Both pills sit under the visible label **Tools from:** and at least one source always stays active: switching off the last source keeps it active and announces that at least one source must be selected. The search field directly below filters by name or tag across the enabled sources.
- **Own sets.** The set rail lists **Favourites** and **Recent**, then your project and computer sets and **+ New tool set**; your first own set is selected by default, or the panel offers to create one when you have none. **+ New tool set** creates a set with a name, icon, optional colour swatch (or **No colour**), tags and description; edit, duplicate and delete it from the set menu. Delete asks first and names the owner, tool count and image count; deleting one home never touches the other. Reorder with `Alt+Up`/`Alt+Down` or drag a tool tile onto another set of the same home.
- **Manage Tool Chest workspace.** The panel gear opens the wide movable **Manage Tool Chest** workspace window with the shared V5 dialog header (toolbox icon, title, subtitle and close control) and only **Import set…** and **Close** in the footer, plus the top tabs **Library**, **Import & export**, **Project package**, **Storage** and **Help**; **View → Tool Chest…** or `Ctrl/Cmd+Alt+T` toggles the docked panel. The Library tab always shows both homes in the left filter tree with a right-side disclosure arrow per set (a set without subgroups has no arrow), expandable **subgroups** with counts and an **Without subgroup** child, a single-row toolbar (search with `/`, type, favourites, gallery/table and sort), portfolio gallery cards or a grouped table with inline subgroup selection, and an inspector for one tool, a multi-selection (with checkbox/Shift-range and a lead row) or a compact set overview. Create, rename, reorder and delete subgroups from **Add**, the set menu, the inspector quick actions or the empty-set view; deleting a subgroup always leaves its tools in the set under **Without subgroup**. Drag cards/rows to sets, subgroup rows, group headings or other cards (insert before, in the target's subgroup); a floating hint states **Move** inside one home or **Copy** across homes, and every drag action also has a menu or button path – for example **Move before…** in the card menu, inspector or bulk bar inserts one or more tools before another tool and moves them into its subgroup. Empty sets show a drop zone, limits note, file and selection actions and empty subgroup chips that accept dropped files or open the file picker for that subgroup; the **Help** tab documents the structure (Home → Set → Subgroups → Tools), the two-home copy rules, subgroup behaviour, tool types and modes, file limits with raw SVG fallback, import/export/packages/storage budgets and keyboard/alternative paths, while contextual `?` tips explain concepts in place. Tool project changes are one undo step per bulk action; local writes stay immediate.
- **Takeoff templates as tools.** The Tool Chest has no pinned template collection. In **Save as template…** (in the workspace **Schedules** header or overflow menu), tick **Also add as a tool in Tool Chest** and choose a compatible set: a project destination offers project sets, a library-only destination offers computer sets, and **Both** offers both. Saving stores the template in the chosen destination and adds a template-reference tile (id and owner only, no snapshot copy) named after the template; the tile keeps that name if the template is renamed later. A project template and its project-set tile are one undo step; library and computer-set writes are app-local and outside project history. Clicking the tile opens the **New takeoff job** wizard with the template preselected. References are skipped on copy/export with a notice and reported by the project doctor when missing.
- **Save a tool.** Select one item on the drawing and choose **Save as tool…** in Properties, the context menu or the panel. Name it, choose **Properties** or **Copy** mode, pick a set or create one, choose the home (or both) and optionally keep a localized `{användare}`/`{datum}`/`{tid}` template. A copy-mode tool stores a value snapshot; editing a placed item never changes the tool, and updating the tool never changes placed items. **Update tool from selection…** is explicit and confirmed.
- **Place a tool.** Click a tile to arm it, or drag the tile onto the drawing: Copy tools place an independent copy at the snapped drop point, while Properties tools arm for the next draw. Properties tools activate the matching canvas tool with the stored settings as temporary session defaults (normal ghost preview, snapping and target layer apply); Copy tools show a ghost preview and place an independent copy at the snapped point. **Repeat** keeps the tool armed; `Esc` cancels. Context-bar changes while armed are temporary overrides for the next placement: a marker shows their count, the temporary user value can be edited beside it, and **Reset overrides** restores the tool settings without changing the stored tool. **Add to set…** copies a tool into another set of the same home.
- **Copy between homes.** **Copy to This computer…** / **Copy to Project…** always creates an independent deep copy with a new id and `copiedFrom`; the original stays untouched ("Copy created – the original stays in …"). Name or id conflicts inside the target home offer **Create copy** with a numeric suffix, **Replace** or **Skip**. **Update copy from original…** and **Replace with…** show an added/changed/removed preview before writing and never update automatically.
- **Dynamic values.** Text and stamp tools may use canonical `{user}`, `{date}` and `{time}` tokens, shown in the interface as `{användare}`, `{datum}` and `{tid}` in Swedish. Placement resolves them into ordinary editable text; **Update dynamic values…** on a placed item shows the old and new value before applying it. Set an optional local display name under **Preferences → General** (this computer only, never synced, empty allowed, never read from the OS account). Opening, saving or exporting a project never writes hidden author metadata.
- **Export, import and packages.** The **Import & export** tab has an **Import tool set** card with a drop zone (**Drop a .gridscalr-tools file here** or click to choose one), a **Create the copy in** selector for **Project** or **This computer** (Project is disabled in a view-only session) and a conflict note; the checksum and any skipped template references are shown before you confirm, and a name collision offers **Create copy** with a numeric suffix such as `Name (2)`, **Replace** or **Skip**. Unsupported file types, files above 20 MB and unreadable files are rejected with a reason before anything is written. The **Export sets** table lists every set with its home, tool count and approximate size plus **Export…** for a `.gridscalr-tools` file with a checksum that leaves the set and its home unchanged. The same actions are available as **Export set…** and **Import set…** in the set menu and footer; a set that carries image or SVG resources writes format version 2 with those resources included once. Project packages always include the project’s own sets and their resources; local sets are opt-in, off by default, with name, tool/subgroup counts and size, and the recipient is prompted per set to import to the computer library, keep it in the project or skip. The manager’s **Project package** tab shows project sets under **Always included** and local sets as opt-in with real tool/subgroup counts and approximate size, without adding selection state; **Create project package…** opens the same package dialog as **File → Send & share → Share project package…** when a project is open in the desktop app, which stays the only place to choose local sets. Elsewhere the tab explains the desktop/project requirement and menu path instead of offering the action. The package dialog warns above 100 MiB total or 50 MiB per selected local set.
- **Local storage.** The **This computer** library is stored in a separate local database outside every project; existing local sets move into it automatically. **Manage Tool Chest → Storage** shows the storage state as a status pill (including the legacy fallback or unavailable state), the budget cards **This computer’s library**, **Project resources** and **Thumbnail cache** with their byte totals and limits, **Clear thumbnail cache…**, a per-set resource-size table sorted largest first, and an unused-resource summary with **Clean up unused image resources…**, which removes only zero-referenced local resources and thumbnails after a confirmation naming the count and size. Clearing the thumbnail cache affects no tools or stored images. Referenced resources and project resources are never deleted automatically.
- **Image tools.** A PNG/JPEG decal can live in any own set as a copy-only image tool (no separate image category in the rail). Create one by selecting an image item and choosing **Save as image tool…** in Properties or the context menu (Project, This computer or Both), with **Add image tool…** in the set header or set menu, or by dropping PNG/JPEG files on a set icon or set view; drop and picker results list each file and the reason for any rejection. Intake reuses the image import limits (20 MB, 4000 px longest side, proportional downscaling), hashes the final stored bytes with SHA-256 and deduplicates against project assets and the computer resource store without touching the source file. Tiles show the type badge and a cached thumbnail; a missing resource is marked instead of rendering black. Placing follows the pointer with an image ghost, snapping and Repeat, and places an ordinary embedded image item in one undo step; temporary rotation, opacity, background/annotation mode and size in pt overrides reset after placement and never write back to the tool. Placed images move, scale and rotate normally and follow the same visibility, layer-order and lock rules on the canvas, PNG composition and PDF export. An over-limit image, an unavailable computer library or an over-budget set is rejected with its reason; there is no crop or filter editing for image tools. Images and SVG items can also be part of selection compositions.
- **SVG tools.** Sanitized SVG artwork can live in any own set as a copy-only SVG tool on drawing layers only (no background mode and no separate tool-rail button). Create one with **Add SVG tool…** in the set header or set menu, by dropping `.svg` files on a set icon or set view, or by selecting a placed SVG item and choosing **Save as SVG tool…**. The result dialog lists each file with a preview of the sanitized artwork and a specific rejection reason. Import uses strict XML parsing and an allowlist: basic shapes (`rect`, `circle`, `ellipse`, `line`, `polyline`, `polygon`), `path`, `g`, transforms and safe presentation/`style` attributes are normalized into schema 32 artwork; XML prologs, comments, the exact standard SVG 1.1 PUBLIC DOCTYPE (never fetched or resolved), `title`, `desc`, `metadata`, empty or editor-only `<defs>` (for example containing only scanned `<inkscape:perspective>`), harmless Inkscape/Sodipodi editor metadata (namespaced editor attributes including the old Sodipodi URI, `<sodipodi:namedview>` and scanned `<inkscape:perspective>`), `xml:space` `default`/`preserve`, root `x`/`y`, `version` `1.0`/`1.1`/`1.2`/`1`, `zoomAndPan` `magnify`/`disable` and default `preserveAspectRatio="xMidYMid meet"` are ignored or validated as documented; `display:inline` is a no-op and `display:none` omits that element and subtree after the forbidden-content scan; `clip-path="none"` is a validated no-op and local `clip-path="url(#id)"` references resolve to normalized clip definitions, rendered as true vector clipping with missing, empty or invalid clip data drawing nothing. Safe `color`/`currentColor` values resolve into the normalized fill/stroke, and `enable-background` is accepted as a validated no-op. Harmless default and hint style properties — `overflow:visible`, `visibility:visible`, safe `shape-rendering`/`text-rendering`/`image-rendering` keywords, `-inkscape-stroke:none`, `marker*:none`, `vector-effect:none`, bounded positive `stroke-miterlimit` (default `4`), bounded unitless `stroke-dashoffset` (default `0`), `paint-order` (`normal` or unique `fill`/`stroke`/`markers` keyword permutations), `clip-rule` (`nonzero`/`evenodd`), and bounded safe font/text declarations (inert because `<text>` stays rejected) — are validated and ignored without being stored, except that `clip-rule` on shapes inside a `clipPath` is retained in the normalized clip data. Exact defaults are no-ops; non-default `stroke-miterlimit`/`stroke-dashoffset` and `paint-order` values are validated and ignored (the renderer keeps its existing join, dash offset and fill-then-stroke paint order), and `clip-rule` is retained on clip shapes inside a `clipPath` and stays an inert hint on ordinary shapes. Root physical `width`/`height` with a `viewBox` are ignored safely; without `viewBox`, absolute units (`px`, `mm`, `cm`, `pt`, `pc`, `in`) convert to px at 96 DPI while percentages and relative units are rejected. `stroke-width` accepts unitless, `px` and absolute units (`mm`, `cm`, `pt`, `pc`, `in`) converted to user units at 96 DPI while percentages and relative units are rejected; `rgb()`/`rgba()` accept three percentage channels 0–100 % as well as three integer channels. Scripts, event attributes, `foreignObject`, `image`, any `href`/`xlink:href`, `use`/`symbol`/`defs` with non-clip/non-editor content, other DOCTYPEs/internal subsets/entities, unknown or evil namespaces, unbound prefixes, `xml:base`, other `display` values and non-`none`, non-local or malformed `clip-path` values, malformed, out-of-range, unit-suffixed or non-finite `stroke-miterlimit`/`stroke-dashoffset` values, duplicate or unknown `paint-order` keywords, unknown `clip-rule` values, marker `url()`, unknown style properties, CSS `@import`/`url()`, external fonts, animations, `<text>`, gradients, filters, masks and other unsupported elements are rejected with their own reason. Local `<clipPath>` definitions are supported only inside `<defs>` with `clipPathUnits` omitted or `userSpaceOnUse`; their closed safe shapes/groups/transforms and inherited `clip-rule` are flattened deterministically in document order into schema 32 clip data. `objectBoundingBox` or unknown units, missing or duplicate ids, unknown, cyclic, nested or external references and `<use>`/text/gradient/filter/mask/style/script/unknown children inside a `clipPath` reject explicitly. A `<clipPath>` may resolve to at most one geometry shape (groups around a single shape are allowed); multiple clip shapes are rejected. The clip data is drawn with true vector clipping on canvas, PNG composition, thumbnails, ghost preview and PDF, and `<mask>` remains unsupported and deferred. malformed XML and the limits (2 MiB raw/canonical, 4,000 elements, depth 32, 100,000 path points) are rejected too. Normalized artwork is SHA-256 content-addressed and deduplicated against project assets and the computer resource store; the source file is read once and never modified, referenced or stored. Tiles show an SVG badge and a thumbnail generated from the sanitized artwork. Placing shows a vector ghost with snapping and Repeat, and creates an ordinary annotation image item in one undo step; temporary rotation, opacity and size-in-pt overrides reset after placement, and the placed item moves, scales, rotates, locks and hides normally. Canvas, PNG composition and PDF export draw true vector geometry (never an embedded raster image), and a missing or invalid resource draws nothing rather than black. Editing a placed SVG never changes the tool and updating the tool never changes placed items.
- **Raw SVG fallback.** When the strict sanitizer rejects an `.svg` file, the result dialog still shows the specific reason and, on the desktop app, offers a per-file **Use raw raster fallback…** action; accepted SVG files keep the exact normalized vector path and nothing falls back automatically. Choosing the action opens a confirmation that lists exactly the file(s) being converted and explains that the original source bytes (up to 2 MiB) are stored content-addressed in the chosen project or computer library, that rendering uses the desktop app's native renderer and bundled Liberation Sans font only, that scripts, `foreignObject`, external references and unsupported or over-limit constructs (including `feTurbulence`, oversized filters, patterns or isolation and embedded-image cloning) are rejected, that omitted or invalid paints fall back to the item/layer colour while authored paints including black are kept, and that the result is raster at quantized sizes (up to 4096 px and 16 megapixels) rather than scalable vector: PDF export embeds a raster image at up to 300 DPI and the browser fallback cannot display or export it. Confirming runs the native `svg_inspect_raw` check and renders the 256 px preview through the native renderer before writing anything; a renderer rejection or timeout shows the localized reason and creates no asset, tool or undo step, and **Cancel**, Escape or closing the dialog while validation is pending stores nothing. The success row and preview appear only after that raster preview has rendered. In the browser fallback the action is disabled with a visible explanation that the native renderer is desktop-only, while supported vector SVGs still import normally. Confirmed raw fallback tools carry an explicit **Raw** tile badge and tooltip, a native raster thumbnail and the existing copy-only placement, temporary rotation/opacity/size overrides, hidden/locked/view-only rules and drawing-layer item behavior; identical raw source bytes dedupe by hash. A placed raw SVG item can be saved with **Save as raw SVG tool…** (Project, This computer or Both) and updated with **Update tool from selection…** like other SVG tools; tools copy between homes, travel in `.gridscalr-tools` version 2 and project packages, and clean up with the existing resource budgets. Raw markup is never sent to the browser interface, DOM or an image element; full limits and reproducibility notes are in [Known limitations](limitations.md). The source file is read once and never modified or referenced.
- **Field-set tools.** A saved project field set can live in any own set as an apply-mode field-set tool (no separate tool-rail category). Save one with **Save as field-set tool…** on a field-set row in **Takeoff workspace → Definitions → Fields** or in the field editor, or with **Add field-set tool…** in a Tool Chest set header or set menu: pick the project field set, name the tool, choose an existing own set or create one, and choose **Project**, **This computer** or **Both**. The tool stores a by-value snapshot of the field set, its member field definitions, options, applies-to rules and defaults; later project edits never change the stored tool, editing the tool never changes project definitions or values, and the two homes hold independent copies. Saving to the project is one undo step; a view-only session can only save to **This computer**. Clicking the tile opens a conflict preview that changes nothing until **Apply** is confirmed. It lists what will be created or reused and shows one answer per conflict — **Use existing** keeps the project field or field set exactly unchanged, while **Create new** adds a copy with a fresh id and a unique label and key. **Apply** is disabled until every conflict is answered; unresolved applies-to category or count-type references, an invalid snapshot and the 500-field project cap are explained and block the apply without remapping or dropping anything. Applying creates only the confirmed missing field definitions and field sets in one undo step, never writes custom values on items or spaces, never retypes or relabels an existing field, and never fills field-set defaults onto existing items. Applying the same tool again reuses the matching definitions and changes nothing. Field-set tools travel in `.gridscalr-tools` version 1 (or version 2 when mixed with image/SVG resources) and in project packages.
- **Selection tools.** Select two or more items on one page and one layer kind (measurements or drawing items) and choose **Save as selection tool…** in the selection context menu or the multi-selection Properties panel. Give it a name, choose an own set or create one, and choose **Project**, **This computer** or **Both**; the project save is one undo step, the computer save is one app-local write, and both homes receive independent copies. The dialog shows the item kinds, count and layer kind and names what is captured. Mixed measurement/drawing, cross-page, placed takeoff table, hidden or missing-resource selections are refused with an explanation; save each layer kind separately. Locked source items are saved as unlocked copies, and later edits to the source or the tool never affect each other. The snapshot stores relative positions, styles, text and runs, rotation, category/room/count-type references, labels, dynamic-text templates and content hashes for image or SVG items — never item ids, page ids, timestamps or asset data. Clicking the tile arms a pointer-following composition ghost with snapping and Repeat; a click or canvas drop places every item with fresh ids into the active or created layer of the composition kind in one undo step, registers or reuses referenced project assets in the same step, resolves categories, count types, destination page scale and dynamic tokens, and refuses locked or hidden target layers, view-only sessions and missing resources. SVG items stay annotation-only drawing items and raster images are placed as annotation drawing items. All placed items are selected together as an ordinary multi-selection group (group box, corner scale handles and group move) and dissolve when you select one item, click elsewhere or clear the selection. Selection tools travel in `.gridscalr-tools` version 1 (or version 2 with image/SVG resources) and project packages.

![Manage Tool Chest workspace on the Library tab with both homes and a set in the filter tree, gallery cards for image, SVG and selection tools, and the inspector](screenshots/tool-chest-manager.png)

### Where can I find SVG tools?

GridScalr does not include an external SVG library and makes no network requests or automatic downloads. Common sources for locally saved SVG artwork include:

- Wikimedia Commons, which hosts many public-domain and freely licensed safety-sign and symbol files, including files related to ISO 7010;
- standards organisations and public authorities that publish safety-sign and symbol information;
- equipment suppliers and manufacturers that provide product symbols to their customers; and
- your own vector artwork exported from a drawing or design program.

Download the `.svg` file yourself, check its licence and usage rights for your intended use, then import it with **Add SVG tool…** or drag it onto a set in Tool Chest. GridScalr only reads the local file you choose; it does not download files or contact any website.

GridScalr does not bundle external libraries, is not affiliated with or endorsed by Wikimedia, Wikipedia or ISO, and does not certify ISO compliance or the correctness of any third-party symbol. The built-in symbol library consists of GridScalr's own interpretations and remains separate from SVG tools. You are responsible for verifying that a symbol's meaning, licence and use fit your project.

## Takeoff workspace

The **Takeoff workspace** (**View → Takeoff workspace**, `Ctrl+Alt+W`) is one full-window mode over the drawing. It is not a floating dialog: use **Drawing** in its header to return. The header shows the project subtitle, a **Help** button and the **Definitions** gear; in a narrower window it also shows the rail and inspector toggles. Opening the workspace writes nothing.

The workspace has three primary views — **Schedules**, **Order** and **Spaces** — plus **Definitions** with three sections: **Objects**, **Fields** and **Key figures**. Schedules, templates and placement live in **Schedules**; there is no separate Schema tab. Each concept has one home over the same live project data, so an edit in one view is one undo step everywhere. Its active view, selected schedule and row, filters, search, column and grouping overrides, expanded groups and scroll position are session state only: they reset when the project identity changes and are never saved in the project file. Closing and reopening the workspace in the same project session returns to the last active view and **Definitions** section.

The workspace adapts to the window width. At 1440 px and wider the rail, centre and inspector sit side by side; from 1200 to 1439 px the rails and inspector use compact widths; below 1200 px the rail and inspector become overlay drawers opened from header toggles, with a scrim, focus return and the covered centre hidden from assistive technology. The minimum app window is 1040 × 680 px, and the layout must not overflow horizontally at the minimum or at 1920 × 1080.

The legacy entries route to the same window: **View → Takeoff settings…** opens **Definitions → Objects**, **View → Order…** (`Ctrl+Alt+Q`) opens **Order**, **View → Spaces…** (`Ctrl+Alt+R`) opens **Spaces**, and **View → Open takeoff workspace…** reopens the last active view and **Definitions** section (like **View → Takeoff workspace**, `Ctrl+Alt+W` and the dock's **Open workspace**). `Ctrl+Alt+S` still toggles the compact dock in the drawing. The **Edit object “…”** action in Properties opens **Definitions → Objects** on the matching object. The **Takeoff settings** link in **Project settings → Display** and the dock gear open **Definitions → Objects** without a target. **Key figures** are reached from the workspace **Definitions** tab, not a deep link.

Nested editors stay existing movable, non-modal dialogs over the workspace: the schedule builder, placement/row range, CSV import, template wizard, save-as-template, fields editor, field-set tool save and object inline editor do not replace the workspace or reset its selected view and row. Closing one returns to the same workspace state after the view refreshes.

In a view-only session the workspace opens readable rather than refusing the command. The banner and a panel note give the view-only reason (**View-only: editing is disabled. Choose Take over to edit in the banner.**). Editing controls are disabled with that reason, while navigation, help, search, filters, row selection and scrolling stay enabled; read-only export rules are unchanged.

### Definitions

Open **Definitions** from the workspace tab or the gear and choose one of its three sections:

- **Objects** – measured objects (categories) and counted objects (count types) in one canonical six-column table: **Object**, **Type**, **Unit**, **Standard**, **Used by** and **Actions**. The inline add/edit rows, reorder and delete actions and the editable defaults strip for the default category, waste, rounding and project units are shared with the rest of the workspace. Deleting an empty measured object happens immediately unless it is the default category, which asks for a replacement default; a used one asks where its measurements should move. Deleting a counted object moves its counts to **Other**, with a confirmation that names the count when counts use it. Both keep existing quantities and clean schedule filters, and category deletion updates the default category and saved markup views.
- **Fields** – the measurement and space fields with their applies-to rules and field sets. **Manage fields…** opens the same field editor the inspector uses, and each field-set row offers **Save as field-set tool…** for a Tool Chest snapshot.
- **Key figures** – the four built-in key figures with visibility and **Fed by** sources, plus user-defined key figures (see [Key figures](#key-figures)). The workspace does not repeat the KPI cards: the visible key figures appear in the drawing dock, and the settings here steer them directly.

The shared V5 table scrolls columns sideways inside the table in a narrow window; **Actions** stays last on every row rather than being pinned, and **New object** and the add row wrap above the table when space is tight.

## Takeoff and takeoff tables

**View → Takeoff** (`Ctrl+Alt+S`) toggles the compact **Takeoff** dock tab in the right dock, beside **Properties** and **Project settings**. It is a read-only preview: the key figures, a saved-table picker and at most the first six preview rows (with a **Showing … of …** note when the table continues), plus **Open workspace** and the Definitions gear. It has no create, place or export actions and no filter chips. The dock reads the project live and opening it writes nothing: a takeoff table is created only by an explicit action in the workspace. See [Takeoff workspace](#takeoff-workspace).

### Schedules

**Schedules** is the takeoff table home. Its left rail lists saved schedules with a search field and **+ New schedule…**. The selected schedule shows its source badge, row count and footer; the header actions are **New takeoff job…**, **Edit takeoff table…** and **Place on drawing…**, and the **More actions** menu holds **Export CSV…**, **Import CSV…**, **Duplicate schedule**, **Save as template…** and **Delete schedule…**. The **Basis** strip above the view reports missing spaces on areas, rooms missing an area, uncalibrated pages and room names without a space; each count links to the view or filter where it can be fixed.

The table toolbar and row search, **Columns** picker and grouping are session-only overrides over the saved schedule definition: **Clear filters** resets them to the saved values. Persistent edits happen only in the **Edit takeoff table…** builder; grid cells are not edited in place. One schedule reads one source (measurements or spaces).

- **Row basis.** Click, `Enter` or `Space` on a row to select it and show its **Row basis** in the details inspector: the source and category/room/space context, included measurements, separate row and saved-schedule exclusions grouped by reason, and space-area details. Double-click a row or choose **Show on drawing** to navigate to and reveal it; a space row opens its first visible linked measurement, or its page when nothing is linked.
- **Row space link.** For an item row that resolves to exactly one visible, unlocked area measurement, the inspector offers **Link to space…** or **Change space…** and **No space** to unlink it in one undo step. Grouped, non-measurement, hidden or otherwise unresolvable rows hide or disable the action with the reason; the drawing-side multi-select flow in [Rooms and spaces](#rooms-and-spaces) stays available.
- The table is virtualised: a schedule with thousands of rows scrolls without rendering every row.

### Preview and live tables

When the project has no saved schedule, **Schedules** shows the labelled **Preview – cannot be placed** view: one row per measurement category with item count, length, net area and unit, and totals for length and area. The preview cannot be placed, edited or exported as CSV. It offers **Create takeoff table**, which adds the standard takeoff table, and **Create takeoff table and place…**, which adds it and opens the placement dialog in the same undo step. Opening the view never creates a table. The dock shows the same built-in preview without the create actions.

A saved takeoff table shows its own columns, grouping, sorting and totals; a total that would mix units is shown separately for each unit, so a length and an area are never added into one misleading number. Hidden items and hidden layers are excluded from every table and key figure, while locked items are included. The footer notes the hidden-item rule, and the table warns when the saved definition has invalid references.

![Takeoff workspace Schedules view with saved takeoff schedules and header actions](screenshots/takeoff-settings-tables.png)

### Key figures

The four built-in key figures are **Rooms**, **Area**, **Walls** and **Doors**.

- **Rooms** counts the spaces of type Room. **Area** sums their derived areas; a room without a usable area is named in the key figure's note and is not counted as zero.
- **Walls** sums the visible length measurements whose category feeds the Walls key figure. **Doors** sums the pieces per object for count items whose count type feeds the Doors key figure.
- Key-figure sources are explicit and are never inferred from a name. A missing source shows 0 with a note instead of a wrong number.
- **Definitions → Key figures → Fed by** ticks the categories that feed Walls and the count types that feed Doors; Rooms and Area explain that they read **Spaces** and offer **Open Spaces**. Open **Definitions → Key figures** from the workspace tab or gear; the dock's key figures are display-only and have no Configure button.
- Hidden items and layers are excluded from every key figure and table; locked items are included. Wall measurements without a page scale are named in the key figure's note.

![Takeoff workspace Definitions Key figures section with the Wall category feeding the Walls key figure and the Door count type feeding the Doors key figure](screenshots/takeoff-settings-cards.png)

**Definitions → Key figures** switches each of the four key figures on or off. Every new project starts with all four visible, and each switch is one undo step.

**Your own key figures.** In **Definitions → Key figures**, **Add key figure…** creates a key figure with your own title: pick a **Kind** — **Category**, **Count type**, **Rooms** or **Room area** — and, for the first two, the source object it counts. The key figure then appears after the built-in key figures in the dock, with its own **Show key figure** switch and **Delete** (one undo step each). The number is always calculated from the source — a category's net quantity in its natural unit, a count type's counted pieces, the register's room count, or the summed derived room areas — so it can never be typed in or overridden by hand, and measurements outside takeoff never count. If the source category or count type is later deleted, the key figure shows 0 with a note instead of a wrong number. The built-in key figures keep their fixed titles and formulas; only their visibility and fed-by sources can change.

![Takeoff dock with key figures, a takeoff table picker and a compact read-only preview table](screenshots/takeoff-tab.png)

**Trace an order quantity.** In **Order**, select a row to show its **Row basis** in the details inspector. Row selection is session-only and writes nothing: it adds no undo step and does not select items on the drawing; use the **Show on drawing** and **Open in Properties** actions to reveal the measurement on the drawing or open it in Properties. The trace shows the breakdown for order quantities (gross − deduction = net, then waste, then rounding up to the order quantity) and **Not counted — why** grouped by reason: hidden, outside takeoff, outside the current filters, no page scale, clamped deduction, or no source configured for a key figure. The outside-takeoff group can be shown in Markups or put back in takeoff in one undo step (locked items are skipped), and a filtered group offers **Clear filters**; the other groups are explanations only. Tracing never changes what is counted.

### Start a takeoff job from a template

**New takeoff job…** in the **Schedules** header opens a two-step wizard. Step 1 offers three ready-made templates (**Doors & floor**, **Concrete & excavation**, **Electrical & outlets**), your saved templates — labelled **In this project** or **Template library** — and **Empty start (as today)**, which closes the wizard without changing anything. A project template with broken references is marked with a warning and can be deleted there (one undo step). Step 2, **Your things**, previews exactly what the template will create, reuse or update; where the project already holds the same thing with different content, you choose **Use existing** or **Create new** per conflict, and Start stays disabled until every choice is made. The step also offers compact optional forms for your own field, category and count type and the main category's waste, rounding step and table width — all optional, and nothing is written until **Start**. Starting applies the definitions, quantity settings, key-figure sources and the start table as one undo step; applying a template twice creates no duplicates (built-in objects such as the floor category and the door count type are reused by stable identity, never by name). A template is a recipe, never a lock: everything it creates is an ordinary definition you can rename or remove afterwards.

Templates are saved with **Save as template…** in the **Schedules** header's **More actions** menu: a snapshot of the current takeoff definitions goes to this project by default, with a one-click switch to the app-local template library on this computer or both — a same-name template is replaced only after an explicit confirmation. Tick **Also add as a tool in Tool Chest** to add a reference tile to a compatible set in the Tool Chest in the same save. From the wizard you can also export a template as a JSON file and import one into the library, so a template can travel between computers without a project package.

### Create a takeoff table

When a project has no takeoff table, **Create takeoff table** in the preview adds the **Standard** takeoff table. It uses the measurement source with one row per item and the columns **Object**, **Count**, **Unit** and **Value**, and it has no filters. The new table is selected in both the dock and workspace, so **Place on drawing…**, **Edit takeoff table…** and **Export CSV…** work immediately, and **Import CSV…** follows the usual one-row-per-item rule. Creating it is one undo step. The standard table is an ordinary takeoff table: rename it, change its columns, filters, grouping and totals in the builder like any other.

![The GridScalr compact Takeoff dock on the drawing with no saved takeoff tables, showing the four key figures and the built-in read-only preview table of visible measurements by category](screenshots/takeoff-preview.png)

![The GridScalr Takeoff workspace Schedules view with a saved Takeoff table listing one row per item in Label, Category, Value and Unit columns, with the schedule filters and the Row basis inspector](screenshots/takeoff-standard-table.png)

**Create takeoff table and place…** creates the same table, selects it and opens the placement dialog. Confirming writes the table and the placement in one undo step, and **Cancel** writes nothing.

**+ New schedule…** in the Schedules rail opens the builder for your own table:

1. **Name** the takeoff table and choose the **Source**: measurements or spaces.
2. **Rows** is **One row per item** or **Grouped**. Grouped shows one row per group with subtotals and is read-only for CSV; items mode is the round-trip mode.
3. **Columns** lists the built-in fields and the custom fields for the source. Add a column, hide or show it, give it your own header label, and drag the grip or use the arrow buttons to reorder. The insertion line marks the slot the column will take and the dragged row is held visibly, exactly as in Pages and Layers. A custom column keeps the typed value, for example the option label of a choice field.
4. **Group by** picks one field. **Sort** adds one or more fields with ascending or descending direction. **Totals** adds a sum, count, average, minimum or maximum for a field. A total is drawn under its own column. A total whose field has no visible column is shown in a foot line under the table, for example `Value (Sum): 12.5`, so the calculated number is never lost and never recalculated.
5. **Filters** narrow by page, category, count type, item kind and space, and by a custom field with equals, contains, is empty or is not empty. The custom value uses the field's own typed control, so an invalid number, date or option is reported before it is stored.
6. The **Preview** shows the first 20 displayed rows and the real totals over every filtered row.

**Save** is the only primary action in the builder's header, beside the close control, so saving never needs a scroll; **Duplicate** and **Delete** are in the header's **More actions** menu. The title area shows whether the draft is saved or has unsaved changes. **Save** writes the definition in one undo step and keeps the window open on the same draft: the drawing behind the window stays visible, the name the project stored is the name the field shows, and a new table adopts its new identity, so the next **Save** updates it instead of adding a second one. **Duplicate** adds a copy with the next free name and keeps you in the original table, so one click is one copy and one undo removes exactly that copy. **Delete** asks for confirmation, and a takeoff table that is placed on a drawing is deleted together with its placements in one undo step after the confirmation names the placement count; the window closes because the table is gone. If the table changed or disappeared behind the open window, the confirmation explains why and deletes nothing. The builder shows a live preview beside the controls while you edit, and validation problems appear in a strip under the header with an action that shows the relevant section.

![Takeoff table builder with name, source, columns, grouping, totals and a live preview](screenshots/schedule-builder.png)

A column, group, sort or total that no longer resolves stays visible as **Unknown field** in the builder and the panel reports it instead of hiding the column. A filter that points at a deleted page, category, count type or space is reported the same way. A filter that does not apply to the space source is named as inapplicable and ignored.

### Place a takeoff table on the drawing

Select a saved takeoff table in the workspace **Schedules** view (or the dock picker) and choose **Place on drawing…** in the Schedules header. The dialog asks for the **Page**, the table **Width** in millimetres, an optional **First row** and **Number of rows** (or **All rows**), and whether to show the header row and the totals. The table lands near the top-left of the page; a second placement is offset so two tables never stack exactly.

A placed table is an ordinary drawing item:

![A live takeoff table placed on a floor plan and selected, with its row range and totals in Properties](screenshots/placed-table.png)

- Drag it to move, drag a corner handle to resize the box, or use the rotation handle above it. The table keeps its rotation when it is resized.
- Select it to edit **Show the header row**, **Show totals** and the row range in Properties, or choose **Edit takeoff table…** and **Change row range…** in the context menu. Double-clicking the table opens the takeoff table builder.
- Hide or lock it like any other item. A hidden table is not drawn, hit-tested or exported; a locked table stays visible and exportable but cannot be moved, resized, rotated, edited or deleted. A hidden or locked layer applies the same rules.
- It sits on a draw layer. If the active layer is a measurement layer, GridScalr selects an existing draw layer or creates one named **Takeoff tables**.

The table reads as a printed sheet rather than a markup: a grey header band, subtle alternating row bands, a banded group header with a rule above it when the takeoff table groups its rows, one separated subtotal row per group and a dark grand total row. Numbers are right-aligned and text is left-aligned, headings, groups, subtotals and the grand total are bold, and the cell padding and rule weights are the same on every row. The sheet underneath is white in every theme, so the table keeps the same light paper and dark ink in every theme; only the neutral tint, the rules and the accent of the header follow the chosen palette. The drawing PDF export draws the same bands, rules and text.

The table is a live view over the takeoff table definition: a measurement, room area, custom value or takeoff table edit changes the drawn table immediately. Nothing is copied onto the item. A takeoff table that was deleted outside the interface is drawn as a named placeholder and reported by **File → Maintenance → Project doctor…**.

The row range keeps a long table predictable. When some rows do not fit the box or the chosen range stops before the last row, Properties warns and offers **Continue on a new table**, which places the remaining rows directly below with the same width, columns and totals. The table never shrinks below its minimum font size and never clips silently: long cell text is shortened with an ellipsis, and rows that do not fit at the minimum size are reported as an overflow instead.

**Delete** on a takeoff table asks first when the takeoff table is placed; the confirmation names the number of placed tables, and deleting removes the takeoff table and every placement in one undo step.

The drawing PDF export draws the same header, rows, subtotals and totals as vector text and lines. Page ranges, crop, layer selection, hidden items and locked items follow the same rules as the canvas.

### Totals and units

A total is computed from the filtered rows and never stored. **Count** counts rows rather than adding field values. A sum, average, minimum or maximum only uses numeric cells; an empty value is skipped. If the contributing rows do not share one unit, the table marks the total as mixed instead of presenting a comparable sum. A deduction area contributes a negative value.

### Edit a takeoff table in Excel (CSV)

Select a saved takeoff table in the workspace **Schedules** view and choose **Export CSV…** from the header's **More actions** menu. It writes a UTF-8 file with a BOM and the delimiter that matches the app language: English uses commas and points, Swedish uses semicolons and decimal commas. The first column is **ID** and the second **Typ** (**item** or **space**); every visible takeoff table column follows as `Label [key]`, where the key is the built-in field name or `custom:<field id>`. Numbers stay numeric. Text that starts with `=`, `+`, `-`, `@`, a tab or a carriage return is prefixed with an apostrophe so Excel treats it as text; GridScalr removes exactly that guard on import.

![Import takeoff table CSV dialog with a changed row, before and after values and an apply action](screenshots/schedule-csv.png)

- Only a takeoff table whose **Rows** is **One row per item** is a round-trip export. A **Grouped** takeoff table exports its groups and subtotals read-only and cannot be imported.
- **Import CSV…** is enabled for a one-row-per-item takeoff table. Pick the file; GridScalr detects the delimiter and BOM and shows a dry run before anything is written.
- The dry run names the changed rows with their before and after values, the unchanged rows, unknown fields, unknown IDs, duplicate IDs, wrong row types, invalid values, read-only columns and takeoff table rows that are not in the file. A row with any invalid value is rejected and never applied.
- **Apply** updates only existing measurements and spaces through their stable ID. It never creates a measurement, space, field or takeoff table. A multi-row import is one undo step. If the project changes while the preview is open, the apply is refused and you open the import again.
- The import updates a measurement's label, room and tag, a space's name, room number, floor, usage and status, and every custom field value. Reference and derived columns (page, layer, category, space, count type, symbol status, value, unit, area and timestamps) are listed as read-only in the dry run and are not imported.
- A custom choice is imported by its exact option id or label. A multi-choice field is exported as labels separated by semicolons and imported the same way. A yes/no field accepts `true`/`false`, `yes`/`no`, `ja`/`nej`, `1`/`0`. A semicolon file accepts a decimal comma.
- Limits: one file, UTF-8, at most 10 MB and 20 000 data rows. An over-limit file is refused with a message before anything is applied. A CSV cell is never evaluated as a spreadsheet formula.
- There is no XLSX import or takeoff table XLSX export yet. See [Known limitations](limitations.md).

The placed table, the drawing-PDF table output and the CSV round-trip ship since Drift Slice 1 (schema 28) and are unchanged by the unified workspace, which stores no new project data. XLSX output and CSV import for other project data remain outside this slice.

## Draw and annotate

Use the pen, line, arrow, rectangle, ellipse, highlight, cloud, callout, stamp, delta, and text tools. Drawing items are added to the active **drawing layer**. Drawing layers render below measurement layers, so measurement labels stay readable.

Hold `Shift` while drawing lines, arrows, rectangles, or ellipses to constrain angles or proportions. The same angle constraint applies when you drag an endpoint of a line or arrow, or a vertex of a pipe/duct, to reshape it.

**Rectangle** and **Ellipse** share one button in the tool rail. Click it (or long-press or right-click it), or choose **Shapes** in the context bar, to pick filled or outline-only, colour, stroke width and solid or dashed. Outline-only is the default for new shapes: it has no fill and is hit only along its outline, so you can click the objects it encloses. Filled shapes keep a clickable interior. Select a rectangle or ellipse to switch fill on or off and change its outline style in Properties.

Each custom colour picker has a pipette button. Click it, then click a colour on the drawing to reuse that colour for the selected item, layer, line type or tool. `Esc` cancels the pick. Preset colour swatches in the dialogs choose a common colour directly.

### Revision cloud

Choose **Revision cloud** (`D`) and click each corner. Close the shape on the first point or press `Enter`.

Click the cloud button in the tool rail (or long-press or right-click it), or choose **Variants** in the context bar, to pick **Cloud** or **Cloud + text**, and one of the fill presets: **No fill**, **Blue**, **Orange**, **Green**, or **Red**. Form and fill are independent, so Red + Cloud + text and Red + Cloud are both available without separate tools. The default is **Cloud** with no text box and no fill. The context bar also has quick **Text box** and **Fill** controls. The cloud can be reshaped with its vertex handles. Double-click the cloud, use **Edit text…** in Properties, or right-click it to edit its text box.

Every cloud gets an attached text box with a leader arrow to the cloud edge. Select the cloud and drag the round label handle, or drag inside the text box, to move the box independently. When the whole cloud is moved, the box keeps its relative position.

Double-click the text box, use **Edit text…** in Properties, or right-click the cloud to open the inline editor. It edits the cloud text in place with font size, text colour, bold, underline, left/center/right alignment, **Cancel**, and **Done**, just like the Text tool. Drag the square handle at the lower-right corner of the editor to resize the text box; the fixed width and height are then shown in Properties. Empty width/height means automatic sizing.

Clouds use the current drawing colour and line weight. Use **Fill** in Properties to add a translucent background colour, then set **Fill opacity** to roughly 20–30% so the drawing and text underneath stay readable. Hatch patterns are not available yet. Scallop size follows the cloud size automatically; set an exact **Scallop size** in Properties if you want smaller or larger arcs. The text box is optional. Its font size, width, and height can be changed in the context bar and Properties; leave the width or height empty for automatic sizing.

### Callout

Click the Callout button (or long-press or right-click it) to choose the leader colour: Blue, Orange, Green, Red, Violet, or Graphite. The text colour is changed separately in the inline editor.

Choose **Callout** (`N`). Click the object the callout should point at, then click where the text box should sit. The inline editor opens immediately with size, text colour, bold, underline, alignment, Cancel, and Done. The leader ends in a filled arrow exactly at the target.

Double-click the text box, use **Edit text…** in Properties, or right-click the callout to edit it inline later. Drag the box itself or its vertex handle to move the text independently, or drag the square handle at the lower-right corner of the inline editor to resize the box. Font size and optional text box width/height are available in Properties; empty width/height means automatic sizing. Wrapped lines follow the measured text box width, so resizing the box changes where the lines break.

### Stamp

Click the Stamp button (or long-press or right-click it) to pick a project status preset, or choose **Custom…**. The preset list uses the status colours. A placed stamp can still get an individual colour override in Properties.

Choose **Stamp** (`S`) and select a preset in the context bar, its **Variants** popover or the tool flyout. Click the plan to place it. **Custom…** lets you type a one-off status, and double-clicking or right-clicking a placed stamp edits only that stamp, not the preset list.

Stamp colours follow common statuses: **APPROVED** is green, **NOT APPROVED** is red, **FOR INFORMATION** is blue, **INSPECTED** is violet, and **REVISED** is orange. The same colours are recognised for **GODKÄND**, **EJ GODKÄND**, **FÖR KÄNNEDOM**, **BESIKTIGAD**, and **REVIDERAD**. Custom statuses keep the current stamp colour. Stamps use a bold, letter-spaced label.

Project stamp presets are managed under **Settings → Project settings → Stamps**. App defaults for new projects are stored locally on the computer; new projects inherit them, while each project keeps its own list.

### Arrow

Click the Arrow button (or long-press or right-click it), or choose **Variants** in the context bar, to pick **Single** or **Double** arrowheads and a colour preset. The same head and colour controls are available in the context bar and Properties.

### Revision delta

Choose **Revision delta** (`Y`), enter the revision number or letter in the context bar, and click to place the triangle. Double-click or right-click the delta to edit its revision text. An optional date can be entered as its label in Properties.

### Text notes

Choose **Text** (`T`) and click the plan. The inline editor accepts multiple lines:

- `Enter` commits the text.
- `Shift+Enter` inserts a line break.
- `Esc` cancels the edit.
- Clicking outside the editor also commits.

The floating strip beside the editor sets font size, colour, rotation, bold, underline, and left/center/right alignment. Text notes and annotation boxes are drawn at the same weight on the canvas and in exports; bold text uses the bold export font. Double-click an existing text note with the Select or Text tool to reopen it.

### Text boxes

Choose **Text box** (`Shift+T`) and drag a rectangle. The text wraps to the box width, so several boxes can form columns without manual line breaks.

- `Enter` inserts a line break. `Ctrl/Cmd+Enter`, the done button, or clicking outside commits the text.
- `Esc` cancels the edit.
- The strip sets font size, colour, bold, italic, underline and left/center/right alignment for the whole box.
- Select a range inside the editor and use the same strip controls to format only that range. The editor shows the formatting live while you type. Bold, italic, underline, size and colour are stored per run, so one word can stand out without changing the rest of the box.
- Click the same control again on the selection to remove the formatting.
- Text boxes are transparent by default. Turn on **White background** in Properties when the text needs to sit on a solid fill; text colour and font size are also editable there.
- Drag the box handles to resize it; the text reflows. If the text becomes taller than the box, a red dashed outline warns you and the text is never silently clipped.
- Double-click an existing text box with the Select tool to reopen it.
- Older text boxes without formatted ranges open exactly as before and are upgraded when you edit them.

Text boxes are useful for function descriptions, notes over drawings and multi-column text on a sheet.

### Pipes, ducts and line types

Choose **Pipe / duct** (`F`) and click the vertices of the run. Segments stay horizontal or vertical unless you hold `Shift` for a free angle, or the segment starts or ends on an explicit snap target such as an endpoint, midpoint, intersection or rail row. The ortho guide itself now projects onto a nearby rail row, so a vertical drop lands at the current x on that row and a horizontal run at the pointer's y; the segment stays straight instead of jumping to the raw pointer angle. An explicit port or symbol snap can still end a segment at any angle when no target lies on the guide. `Enter` or a double-click finishes the run; `Esc` cancels it.

Right-click a pipe or line near a rail row and choose **Connect to channel** to place one connection dot at the exact wire/row intersection on the wire's own drawing layer. The action marks one crossing at a time and is one undo step, so a cable that crosses five rows can connect to only the rows that are real connections. Right-click within the hit tolerance of a polyline's first or last vertex and choose **Continue line here** to draw more segments into the same item with a shared joint; finishing is one undo step and `Esc` leaves the original unchanged.

The context bar selects the media class: supply air, extract air, exhaust air, outdoor air, heating flow/return, district heating flow/return, domestic water, cooling, control cable and bus. The class sets the colour, width and dash at creation. Open **Line options** in the context bar to choose the line type from a dropdown, pick a colour swatch, set the stroke width, or switch between solid and dashed. The Line tool has the same menu without the line-type selector. A one-off colour, weight or dashed pipe therefore does not need a new media class. Use **Edit line types…** to pick a row in the table and rename it, recolour it (preset swatches or a custom colour with the pipette), reweight it, switch between solid and dashed, or add and remove media classes in the editor card. Existing runs keep their stored style, so editing or deleting a class never restyles an old drawing.

When visible objects extend past the sheet’s drawing area, the context bar shows **Outside drawing area**. Click it to scale and centre every unlocked, visible item inside the area. The fit is one undoable change; locked items are left where they are.

### I/O rails

Choose **Symbol** (`B`), open the **Special** tab and pick **I/O rail**, then drag horizontally. The rail is created with five rows, `PLC/DI/AI/DU/AU`, and editable legends. Double-click the rail, use **Edit rail…** in Properties, or right-click it to open the rail dialog.

- Load the `PLC/DI/AI/DU/AU` or `M-Bus/DUC/DI/AI/DU/AU` preset.
- Rename rows and edit their legends.
- Add, remove and reorder rows with the arrow buttons.
- Show or hide the left badges and the legend line.

Rail rows are snap targets for pipes and control cables. Connection dots are ordinary small filled ellipses; a cable can cross a row without connecting, so the dots are placed explicitly. Right-click a pipe or line near a row and choose **Connect to channel** to mark the exact crossing with one dot on the wire's own drawing layer, or right-click near either end of a wire and choose **Continue line here** to extend the same item to the next row. Each action is one undo step, and crossings you did not mark stay clean.

### Resize and rotate

Select a text note, arrow, rectangle, ellipse, or other drawing item to reveal handles.

- Drag a corner or edge handle to resize. Text and stamp corner handles scale the font size; symbol corner handles scale the sign plate.
- Drag the round handle above the selection to rotate. Hold `Shift` to snap to 15° increments.
- With two or more items selected, a group box with corner handles appears. Drag a corner to scale the whole selection uniformly. Text and labels scale with it; line weights, opacity and rotation stay unchanged.
- Line, arrow, pen, and highlight rotation is baked into their points; text, rectangles, and ellipses store a rotation angle.
- Measurement geometry stays vertex-editable from its points. Rectangle and ellipse quick areas expose their two opposite defining points and have no rotation handle.

Each drag or inline edit is one undo step.

## Images

Use **File → Import → Import image…** to add a PNG or JPEG. `Ctrl/Cmd+V` also inserts an image when the clipboard contains one; when it does not, the same shortcut pastes markups.

- Images are embedded in the project, so the `.gridscalr` file stays portable.
- Each image is limited to 20 MB and 4000 px on its longest side. Larger images are proportionally downscaled.
- PNG transparency is preserved. JPEG files are re-encoded at quality 0.85 when resizing or size reduction is needed.
- A new image is placed on the current page and on a visible, unlocked drawing layer.
- Choose **Background** mode to place the image above the PDF but below every markup, or **Annotation** mode to use normal layer order.
- Properties exposes opacity, rotation, layer, visibility, lock state, duplicate, and delete. Corner handles resize proportionally; side handles change one dimension.
- Images follow the same visibility and locking rules as other items.

![An embedded inspection photo selected on the plan with image properties](screenshots/images.png)

## Symbols

Press `B` or choose the **Symbol** tool in the tool rail; the left panel switches to the symbol library. The library has three tabs — **Signs**, **Schematic** and **Special** — and searches English and Swedish names, ids and keywords. **Special** holds operation-card tools such as the I/O rail. For example **Fire extinguisher**, **brandsläckare**, **tilluftsdon**, **värmebatteri** or **undercentral**.

**Signs** contains the 52 facility signs:

- Categories: **Fire protection**, **Evacuation & safety**, **HVAC & plumbing**, **Electrical & controls**, **Building elements**, and **Waste & environment**.
- Select a tile, choose the status for the next placement in the context bar, then click the drawing.
- Plate colour is fixed by category: red for fire equipment, green for evacuation and safety, blue for HVAC, yellow with a black pictogram for electrical, violet for building elements, and olive for waste.
- A small corner marker shows the inspection status: Approved, Not approved, Action required, Missing, or no marker for Not assessed.
- Change status in Properties or directly from the **Status** column in the Markups list. The status is included in the Markups CSV.
- Signs are classic plates with filled vector pictograms, placed at 24 pt by default.

**Schematic** contains 156 stroke-only equipment symbols for operation cards:

- Categories: **Instruments**, **Valves**, **Pumps**, **Heat exchangers**, **Ventilation**, **Heating**, **District heating**, **Cooling**, **Domestic water**, **Control & electrical**, and **General**.
- Symbols are stroke-only line art with a fixed 0.7 pt stroke at every size, placed at 40 pt by default, in near-black unless you give the symbol its own colour: select a schematic symbol and set **Colour** in Properties to recolour that one symbol, on screen and in the drawing PDF. The thick flow arrow uses a 1.2 pt stroke. They are exported as vectors in the drawing PDF.
- Each symbol has a suggested tag prefix such as `FF`, `VVX` or `GT`. Enter any free text in **Tag** in Properties; the tag follows the symbol and its offset can be adjusted. Nothing is numbered automatically.
- Ports mark pipe, duct and cable connection points for snapping and review. Schematic symbols do not draw their own pipe or duct connection stubs; draw the pipe or duct line yourself and snap it to a port on the symbol body.
- Ventilation includes **Silencer**, **Drain silencer** with two full dividers and **Exhaust silencer** with two broken dividers that meet the top and bottom walls.
- **Compressor, vacuum pump** is the circle with two opposing chords.
- Connection dots, arrows, references and tag holders live in **General**. **Flow arrow** is a small chevron you can place and rotate on a pipe to show flow direction; **Flow arrow, thick** is the same chevron with a heavier stroke. They are symbols, so they follow the drawing layer and the same visibility and export rules as other symbols.
- District heating includes the inline **District heating energy meter** and the standalone **District heating meter, panel** with a bezelled display and two indicator dots. The panel has no pipe ports and is placed freely.
- Valves include **Valve with motor actuator** (M) and **Valve with hydraulic actuator** (H), with the actuator type drawn in the box above the valve body. The simpler **Motorized valve** remains available.
- **Y-strainer** is a flanged Y fitting with a screen and a small blow-down valve. **Diverter valve** is a flanged circle with a branch outlet. **Y-type strainer** is a flanged Y fitting with a cleaning plug. All three sit in **Valves**.
- Actuated valve variants use a box above the valve: **Solenoid valve, S box**, **Pilot gate valve** (P), **Weight gate valve** (W) and **Powered valve** (empty box). **Self-draining valve** has a downward drain arrow instead of an actuator box.
- Further valve bodies include **Closed gate valve** (filled), **Hand-operated globe valve** and **Globe valve** (centre dot), **Rotary valve** (circle), **Needle valve** (needle through the centre) and **Control valve with diaphragm actuator** (dome).
- Additional variants include **Plug or cock valve** (L lever), **Flanged valve**, **Flanged valve 2** (centre dot) and **Angle valve, hand-operated** (90° body).
- Angle variants include **Angle globe valve** (centre dot) and **Angle valve** (90° body), plus **Relief valve** with a spring and **Angle blowdown valve** with a slanted T branch.
- **Spring gate valve** has a spring above the standard body. **Self-operating release valve** is a diagonally half-filled circle.
- The expansion vessel is a domed cylinder with a bottom connection. It is available as the standard **Expansion vessel**, **Expansion vessel, large** and **Expansion vessel, small**, placing at 40, 56 and 26 pt by default. All three can still be resized.
- Heating also includes **Tank 2** (closed pitched top), **Tank 3** (open top with a bottom step), **Tank 4** (closed with a top neck and bottom step) and **Open tank** (open with a flat bottom). Each has a bottom connection port.
- **Vertical vessel** is a tall cylinder with domed ends. **Dished ends vessel** has a domed top, a dished bottom and two legs. Both have a bottom connection port.

- Symbols are drawing objects. They do not appear in quantity totals.
- Select a symbol and use its rotation handle; hold `Shift` to snap to 15°. Rotation is also available in Properties.
- The symbol name appears as the Markups label. You can still give an item a custom label.
- The status marker is a small white-ringed badge in the corner; it is visible on both the dark canvas and white paper.

Built-in symbols are original vector interpretations inspired by common Swedish and European facility and schematic practice. They are not certified SS-EN ISO 7010 material, are not reproductions of SS-EN ISO 14617, IEC 60617 or another named schematic standard, and were not traced from an external sign or icon set. No standard document or commercial symbol library is bundled with the app. The generated design-review catalogue can be opened from `artifacts/symbol-catalog.html` after running `npm run symbols:catalog`.

![Searchable symbol library with a selected fire extinguisher, Markups grouped by category and inspection status](screenshots/symbols.png)

## Layers

Open the **Layers** tab in the left panel. The panel always shows the layers of the open page: a layer created on that page or used by at least one item on it. A layer that only exists on another page appears when that page is opened.

- Drawing layers and measurement layers each have their own section with a header, a count and an action strip at the bottom.
- **Eye** shows or hides a layer on the current page.
- **Lock** prevents moving, editing, and deleting its items on the current page.
- Click the colour swatch to change the layer colour. Press and drag the row itself, for example its name or the space beside it, to move the layer. A press on the swatch, the chevron or a row button keeps that control's own action instead of starting a drag.
- Double-click anywhere on a layer row, or press `F2` on the focused row, to rename it inline.
- Drag a layer row within its group to reorder it. `Alt` + `Up` / `Down` moves the focused layer one step among its siblings and `Alt` + `Home` / `End` moves it to the first or last sibling; each move is announced and is one undo step.
- Use the search field to filter by layer name, item label, kind or room. A matching item is revealed inside its layer, which expands automatically and lists only the matching items. Filtering narrows the list without changing the saved order, and a drag while filtered keeps the layers it did not show in their existing slots. A search keeps the group path of every match open.
- Use the expand-all and collapse-all buttons beside the search field to open or close every layer and group at once.
- Use the chevron to expand a layer and list its items on the current page, newest first. The same chevron opens and closes a group's nested layers. `ArrowRight` and `ArrowLeft` do the same from the keyboard.
- `Ctrl`/`Cmd`-click, `Shift`-click or plain click selects whole layer rows, and every selected row is tinted. Right-click one of several selected rows for **Hide selected**, **Show selected**, **Lock selected**, **Unlock selected** and **Delete selected**; the action applies to the whole selection as one undo step.
- Click **Duplicate** in the layer menu to copy a layer. A group is copied with its whole subtree, including every nested layer and item, and the copy gets fresh layer and item IDs.
- Deleting a group deletes its whole subtree. The confirmation names the number of nested layers and items first, so a folder can never disappear with unexplained content.
- Click an item to jump to its page and select it. `Ctrl`/`Cmd`-click adds it to the current selection and `Shift`-click selects the range between the last clicked item and the current one, so Properties and the right-click menu can edit several items at once.
- Drag an item row onto another layer row of the same kind to move it there, for example between two measurement layers. A valid target highlights and labels **Move here**; a drawing layer or a locked layer refuses the drop and states why, and a hidden target is labelled **Move to hidden layer**. Locked items cannot be dragged, `Esc` cancels a drag, and the move is one undo step that keeps the item's ID, page, geometry, category, room and custom fields. The moved item is selected and its new layer opens.
- `Shift+F10` or the Menu key opens the layer menu from the focused layer row, or the item menu (including **Move to layer**) from a focused item row. `Enter` or `Space` makes the focused layer the target layer.
- Pages, Layers and Markups share the same focus, selection, drag and keyboard conventions. The shared model is described in **Keyboard shortcuts** and **Architecture**.
- Right-click a layer for layer actions, or right-click an item for copy, cut, duplicate, visibility, lock, move and delete.
- Use the **+** button at the bottom of the drawing-layer section to add a drawing layer on the current page, and the **+** in the measurement-layer section to add a measurement layer. The **trash** button beside it deletes the selected layers, including a whole multi-selection.
- Move the selected item to another layer from Properties, the item menu, or by dragging its Layers row onto the target layer.

![Page-scoped measurement layers expanded with the current page's areas, lengths and counts](screenshots/layers.png)

The two sections follow the active theme. In the light themes, Light and Light
Gray, the rows and the action strip use the palette's own inset surface, and
Medium Gray keeps the surface it has always had.

![The Layers panel in the Light Green theme with the expanded measurement layer section](screenshots/layers-light-green.png)

A page with no layers shows **No layers on Page N yet** with the create-layer buttons. Layers keep their name, colour and order across pages; only visibility, lock and the item list are page-scoped. Page-scoped visibility is used by hit-testing, snapping, quantities, Markups CSV and every PDF export.

### Layer groups

A group is an ordinary layer that other layers are nested under. There is no separate folder object and no second layer list.

- Drag a layer onto the middle of another layer row to nest it there, or press `Alt` + `Right` to nest the focused layer under the layer above it. A drop line shows where a row will land and the target group is highlighted while the pointer is over it. The held rows are dimmed and ringed, and the line follows the pointer at the landing position.
- Press `Alt` + `Left`, or use **Move out of group** in the layer menu, to move a layer back out of its group.
- Nesting stays inside one kind: drawing layers group with drawing layers and measurement layers with measurement layers. Dropping a drawing layer onto a measurement layer is refused with a message, and a layer can never be nested inside itself or one of its own nested layers.
- Nested layers are indented and show a folder icon with a count of everything inside. Collapse the group to hide its nested rows; the items of a collapsed group are hidden too.
- Grouping does not restack layers. The group orders the Layers panel and the exported optional-content structure, but paint order is unchanged, so nesting a layer never moves it in front of or behind another layer on the drawing.
- **Visibility and locking are inherited.** A hidden group hides every nested layer, and a locked group locks them. An inherited state is written on the row as **Hidden by “Group”** or **Locked by “Group”**, with the full reason in the tooltip, and the eye and lock buttons for that row are disabled until the group itself changes. A nested layer can still hide or lock itself on top of that.
- A group may hold items of its own as well as nested layers. Deleting a group removes both.
- Groups keep their page scope independent of their nested layers. A layer created on page 1 can sit under a group created on page 3, and a group hidden only on page 2 hides its nested layers only on that page. Because the panel shows only the open page's layers, a group appears whenever any of its nested layers has content on that page.

Measurement layers and drawing layers stay separate. The **Layer** picker in the context bar shows which layer receives new items. If the active layer is hidden or locked on the current page, the picker shows a warning. Choosing a tool automatically switches to a visible, unlocked layer of the matching kind; if none exists, a new layer is created on the current page.

Hidden items do not render, hit-test, or export. Locked items stay visible and exportable but cannot be moved, edited, or deleted. The same rules apply to a hidden or locked group and everything nested in it.

## Select and edit

Use the Select tool (`V`) to:

- Click one markup.
- `Shift`/`Ctrl`/`Cmd`-click to add or remove markups.
- Drag on empty canvas to marquee-select everything inside the box.
- Move selected items together.

Properties shows the selection and offers bulk actions:

- Move all selected items of one kind to another layer.
- Set a common colour and line weight.
- Hide or show the selection.
- Lock or unlock the selection.
- Duplicate or delete the selection.

When every selected item is a measurement, Properties also offers:

- Setting one category or one room. Leave the room field empty and choose **Apply** to clear rooms.
- Setting **Add** or **Deduct** when every selected measurement is an area.
- Setting one object type when every selected measurement is a count.

Locked measurements are skipped by bulk edits and reported in a toast. Every bulk action is one undo step, even across layers.

### Clipboard

The internal clipboard supports `Ctrl/Cmd+C`, `X`, and `V`, and `Ctrl/Cmd+D` duplicates the selection. Pasting on another page keeps the original PDF coordinates; pasting on the same page offsets the copy by 12 pt. Duplicate uses the same offset. The clipboard is in memory only and is not shared with the operating system.

### Find and navigate measurements

Open **View → Markups list…**, click the **Markups** button at the bottom of the tool rail, or press `Ctrl/Cmd+L` for a docked, searchable table of every measurement and drawing across the project. The table stays open while you navigate the drawing. Clicking a row selects the item and zooms to it, capped at four times Fit page; a markup that is already visible is left in place. Ctrl/Cmd-click toggles single rows and Shift-click selects a range; the table and the canvas share one selection.

- Filter by **All pages** or **Current page**, measurements/drawings/symbols/counts, measurement or symbol category, count type, or the search field. The search also matches **Created** and **Modified** dates.
- Use **Columns** to show or hide table columns, including **Count type**, **Status**, **Created** and **Modified**. Name is always visible.
- When at least one visible row belongs to an imported page, the table adds a compact **Imported** column with the shortened source project ID; hover it for the source revision and import time. The column is derived from the current rows and is not saved in a view, so a project without imported pages shows no extra column.
- Use **Group by** to create collapsible groups by category, room, count type, page, layer, or **Building → Floor → Room**. **Count schedule** groups counts by type and room. Building and floor come from **Pages → right-click → Set location…**. Symbols group by their symbol category in the Category group. The expand-all and collapse-all buttons above the table open or close every group at once.
- The Markups table is sorted and grouped rather than user-ordered, so it follows the shared focus, selection, filter and collapse conventions but has no drag handle or drop line.
- Click a sortable column heading to sort, click again to reverse, and a third time to return to the default page/layer/name order.
- Click a row to go to its page and select the markup. `ArrowUp` / `ArrowDown` / `Home` / `End` move focus between rows, `Shift`+click selects a range, and `Shift+F10` or the Menu key opens the row menu.
- Double-click a name, press `F2`, or use the rename button to edit the label inline.
- Change the layer from the row picker, change symbol status from its status picker, and use the eye and lock controls for per-item visibility and locking. When several rows are selected, these cell edits apply to the whole selection.
- Right-click a row or the selection for copy, cut, duplicate, hide/show, lock/unlock, move to layer, set category, set room, set status, and delete. Right-clicking an unselected row selects it first.
- **Select all** selects every row matching the current filter. **Export CSV** writes the Markups CSV for the whole project, not only the visible view, and includes both timestamps.
- Close the panel with its close button, the tool rail button, or `Ctrl/Cmd+L`. The panel remembers its height between sessions.

### Markups views

A view stores the visible columns, page/type/category/count-type filters, search text, grouping and sort order. Views belong to the project, so a colleague who opens the same `.gridscalr` file gets the same set-up.

- Start from **All markups**, configure the table, then choose **More view options → Save as new view…**.
- Choose the view from the **Markups view** selector to apply it. Favourite views appear first under **Favourite views**; pin or unpin the active view with the star button. Favourites are a local convenience for this machine and are not written to the project file, so they do not travel with a `.gridscalr` package.
- After changing a saved view, the amber dot marks unsaved changes. Click the check button to update the view.
- **More view options → Manage views…** renames or removes saved views. Removing the active view returns the table to All markups.
- Applying another view while there are unsaved changes asks before discarding them.

## Highlight modes

Click the Cloud, Highlight, Callout, Stamp, Arrow, Line or Pipe / duct button (or long-press or right-click it), or choose **Variants** in the context bar, for additional variants. The small corner triangle shows that alternatives exist. The **Highlight** tool (`G`) also exposes the same three modes in the context bar:

- **Pen** – the original freehand highlighter.
- **Rectangle** – drag a translucent highlight box.
- **Polygon** – click a translucent highlight area and close it with `Enter` or the first point.

The Highlight variants menu also includes the shared colour palette, so the stroke and fill colour can be chosen before drawing. Existing projects keep their freehand highlights; new highlights use the selected mode.

## Order

Open the **Order** view in the **Takeoff workspace** (**View → Order…**, `Ctrl/Cmd+Alt+Q`, or the workspace **Order** tab) to summarise the measurements currently included by the filters. The former standalone Order dialog is retired; the legacy menu entry and shortcut open this view. Order is the procurement view: it applies waste and rounding to the visible takeoff and never stores a second copy of the numbers. The objects and their waste, rounding and pieces are defined in **Takeoff workspace → Definitions → Objects**.

The view has a filter rail, the live summary table with gross, deduction, net, waste and order quantity, and a details inspector with the selected row's trace. Each row covers one category, room, and measurement type; count rows also carry the count type, so doors, windows and sockets stay separate. Category and room headers provide subtotals, and a total row summarises each measurement type.

- Filter by current or all pages, one category, a room substring, or any combination of measurement layers. Filters are session-only and reset with the workspace state; nothing is saved to the project.
- Hidden items and hidden layers are excluded by default and reported in a note. Locked items are included.
- **Include hidden items and layers** counts them in the live view.
- Area deductions are subtracted inside the same category and room only. If a deduction exceeds its gross area, the net is clamped to zero and the row shows a warning.
- Length and area values use the project units, including yd². Counts always use pcs and are grouped by count type.
- Measurements without a scale are excluded and counted in a note.
- Measurements outside takeoff are reported with a **Show** action that opens the Markups **Outside takeoff** list; they can be put back in takeoff from Markups in one undo step (locked items are skipped).

Quantities are derived from the current items every time the data changes and are never stored in the project file. Select a row to see its breakdown and included sources in the **Row basis** inspector; **Not counted — why** groups exclusions by reason.

### Waste and rounding

Set project defaults under **Takeoff workspace → Definitions → Objects**:

- **Waste** is a percentage of net, from 0 to 100.
- **Rounding step** controls how order quantities round up. A step of 0 means no rounding.
- A measured object can override either value in the same list. Leave a field empty to inherit the project default.
- Rounding always goes up. Counts always round to whole pcs even when another step is configured.
- Order quantity is never lower than net.

### Export quantity reports

Use **Export CSV…**, **Export Excel…** or **Export PDF…** in the Order view header, or **File → Export → Quantities to CSV / Quantities to Excel… / Quantity report (PDF)**.

Reports cover every page and every category, exclude hidden items and hidden layers, and include locked items. Order view filters do not affect the exported report. Reports are generated on demand and never stored in the project file.

- CSV is UTF-8 with BOM and CRLF line endings. By default the delimiter and decimal mark follow the app language: English uses commas and points, Swedish uses semicolons and decimal commas for Excel. Choose **Interchange (RFC 4180)** in Preferences for commas and points in scripts and other tools. Length and area keep three decimals and counts stay whole numbers. Count rows include a `count_type` column.
- The Excel workbook contains **Summary**, **By category**, **By room**, **By page**, **Markups** and **Source notes** sheets. It is generated from the same item data as the CSV and PDF exports, applies the same visibility rules and never becomes a second source of truth.
- The PDF report is A4 portrait with category sections, subtotals, totals, repeated table headers, page numbers, a hidden-item notice, and a warning for clamped deductions.

## Save and export

### Save

- **File → Save** (`Ctrl/Cmd+S`) writes a `.gridscalr` project file. If there are no unsaved changes, Save does not rewrite the file.
- **File → Save as…** (`Ctrl/Cmd+Shift+S`) writes to a new path and keeps working there.
- **File → Save a copy…** writes a backup copy without changing the open project or its saved state. The copy stores document links relative to its own folder, so it stays usable on its own; any pending derived excerpt PDFs are written into the copy's own drawings folder. Use it before a risky edit or before moving a project.
- **File → Maintenance → Back up now…** writes an on-demand backup in the local app data folder.
- **File → Maintenance → Backup manager…** lists every backup for the open project with its time, size and the project path it was written from. **Restore as copy** is the default and opens the selected backup as unsaved work. **Replace open project** is offered only when the project is saved; it binds the backup to the current path after a separate confirmation, and nothing is written until you save. **Delete selected** and **Delete all** ask for confirmation and never touch the project file or a drawing.
- Relative drawing links in a backup are resolved from the project path recorded with that backup and, when that folder no longer exists, from the folder of the project open in the window. Drawings that cannot be found are listed before the restore starts: **Locate drawings…** asks for each one and the load still verifies its checksum. A stale absolute path is reported, never loaded in place of the recorded relative link, and cancelling leaves the open project unchanged.

A desktop save is conditional against the file version GridScalr loaded. If another program, a second window or a cloud client changed the project file on disk, GridScalr opens a conflict dialog instead of overwriting it:

- **Save as conflicted copy** is the default. It writes `<project> (conflicted copy YYYY-MM-DD HHMM).gridscalr` next to the original, leaves the disk file untouched and keeps your project open.
- **Compare with disk version** opens a read-only comparison of your in-memory project and the parsed disk project. It lists page and item counts plus the changed, added and removed markups, changed pages and quantity fields such as pieces per object and volume depth. Nothing is merged or written. If the disk file exists but is not a readable project, the dialog falls back to the file summary and says so.
- **Reload from disk** discards the in-memory version and opens the disk file after confirmation.
- **Overwrite** writes your version over the disk file. This is an explicit danger action.
- **Cancel** keeps editing without writing.

A conflicted copy is an ordinary file beside the project. **File → Maintenance → Conflicted copies…** lists every copy in the open project's folder with its name, time and size. The same dialog is reachable from the project status popover in the status bar, where the copy count is shown when there is at least one.

- **Open as project** loads the selected copy in this window as its own project. The original project file is never written; the copy keeps its own path, so a later Save writes to the copy.
- **Compare with open project** opens the same read-only revision comparison as the save conflict dialog. It lists changed pages and markups and never merges or writes anything.
- **Delete selected** asks for confirmation and removes exactly that one file. The original project file and every other copy stay unchanged.

Discovery only matches the documented name for the open project, in the open project's folder. A file with a similar name is ignored, and a symbolic link is never followed. GridScalr never deletes a copy automatically, and it refuses to delete the open project's own file. If the original project file is missing from disk, the last remaining copy is treated as the only version of the project and cannot be deleted; save a copy from **File** first. If you move or rename the project, copies created under the old name stay in the old folder and are not listed.

There is no automatic merge and no cleanup policy: copies are ordinary files that you manage, and deleting one is permanent.

GridScalr also keeps rolling backups per project in the app data folder. The number kept is a preference from 2 to 10 in **Preferences → Data** (default 3), and a new limit applies on the next successful save. Backups rotate on each successful save and are never added to recent files or package files. Restoring a backup opens it as an unsaved copy, so choose **File → Save as…** to keep it; **Replace open project** in the backup manager is the explicit alternative.

After every desktop write, GridScalr reads the file back and verifies the bytes before it marks the project saved. If the file was deleted on disk, Save treats it as a conflict instead of recreating it silently. The browser fallback still downloads the project and cannot perform a conditional write.

Saving is atomic. GridScalr writes and flushes a temporary file next to the project and then replaces the project file in one rename. If writing or replacing fails, the previous file is left unchanged and the error message says so. A crash during a save therefore leaves either the old project or the new one, never neither. An interrupted save can leave a hidden `.tmp` file next to the project; the project file itself is intact. GridScalr removes such stale save files, and stale package-extraction folders from the same folder, after the next successful project load. A temporary file that a live process still owns is left alone, and a `.previous-` folder that holds a replaced version is never removed.

The source PDF or TIF is never overwritten. Every save and export resolves real paths, including symlinks and junctions, before comparing the destination with the source documents. A protected file is refused even when it is reached through another spelling or a link, including a second PDF or TIF in a multi-document project.

The status bar shows whether the project is **Saved**, has **Unsaved changes**, or is **Not saved to a file** yet. It also warns when a source drawing is missing or has changed on disk, and it shows whether autosave is **on**, **off** or **paused**.

Click the saved/unsaved chip to open the project status popover. It shows the time of the last save, the time of the last automatic backup, the autosave state and interval, how many validation warnings are pending, and whether a recovery record is available. It also shows the number of conflicted copies beside the project when there is at least one. The popover is a summary, not a history log, and it never writes anything by itself. It offers **Backup now**, **Review recovery…**, **Open project doctor…** and **Manage conflicted copies…**, and while autosave is on it also offers **Pause autosave for this session** or **Resume autosave**. An action that cannot run in the current state, such as **Backup now** in the browser fallback or **Review recovery…** with no stored record, is disabled with the reason in its tooltip. The popover reads the current store, the autosave preference, the recovery summary and the validation result when it opens; it does not poll the disk or refresh on a timer. The separate source-status chip is unchanged.

![Project status popover with the last save, last backup, autosave state, pending validation warnings and the recovery record](screenshots/status-popover.png)

Autosave keeps recovery snapshots in a local IndexedDB database (with a localStorage fallback only when IndexedDB is unavailable). Each snapshot is scoped to one project and one app instance, so two open projects cannot overwrite each other's recovery. Recovery storage has a byte budget of **64 MiB per project and 256 MiB for all projects on this computer**, in addition to the two-autosave and ten-checkpoint count limits. The newest autosave and the newest checkpoint of every project are always kept; older records are pruned oldest first when a write would exceed the budget. A project whose snapshot alone is larger than 64 MiB keeps those two newest records and no others. A full or unavailable store shows a persistent **Recovery storage full** or **Autosave failing** chip in the status bar; clicking it opens the recovery center so old records can be deleted. Save the project to a file first, then free space; autosave resumes after the next change.

Autosave is on by default. It writes at most one recovery snapshot every 15 seconds after a change. Open **Settings → Preferences… → Data** to turn it off, to choose a 30- or 60-second interval, or to **Pause for this session**. The project status popover in the status bar offers the same **Pause autosave for this session** and **Resume autosave** actions without opening Preferences. A pause lasts until you close and reopen GridScalr. Turning autosave off or pausing stops periodic snapshots immediately; it never saves the project file. Structural checkpoints are still written before page, source and import operations, and the unsaved-changes prompt still protects work whenever you close or replace a project. A longer interval writes less often, so more of your most recent work is at risk if the app crashes.

Closing the window with the title-bar X, **File → Quit** (`Ctrl/Cmd+Q`), or Alt+F4 asks before discarding unsaved changes. Discarding removes this session's recovery snapshot and releases the project lock.

### Recovery center and open-elsewhere

**Recovery center** on the welcome screen and **Settings → Preferences… → Data → Open recovery center…** open the same dialog. It has **Autosaves** and **Checkpoints** tabs and lists every autosave and structural checkpoint GridScalr stores on this computer, grouped by project and app instance. The top of the dialog shows how much of the 256 MiB recovery budget is in use, and every project shows its own stored size. Each record shows its label, save time, serialized size, the project name and path (**Not saved to a file yet** when the project has no file) and whether its base file hash still matches the file on disk. Switching tabs clears the selection so a stale record cannot be restored or deleted by accident. Nothing is restored automatically.

- An **autosave** is unsaved work written after a change while a project is open. Saving the project removes that session's autosave record.
- A **checkpoint** is a labelled snapshot written before a structural action, such as **Before deleting page 12** or **Before replacing the source Plan.pdf**. Checkpoints stay until they are deleted or rotated out.
- A record is labelled **based on the current file**, **based on an older file version**, **base file version unknown**, **project file is missing** or **unsaved project**. The center compares the base file SHA-256 stored with the record against the current file on disk.
- Select one record and choose **Restore selected** or **Delete selected**. **Restore** opens that one snapshot as unsaved work and replaces the project open in the window; if that project has unsaved changes, GridScalr asks before replacing it. **Delete** removes only the selected record after confirmation. Other snapshots, checkpoints, app instances, project files and drawings are never touched.
- A record based on an older, unknown or missing file version shows a warning in the center and asks for a second confirmation before it is restored.
- GridScalr keeps the newest autosave and the newest checkpoint for every project and prunes the oldest records first, so the 64 MiB per-project and 256 MiB total budgets hold even for very large projects. Deleting records from the center frees space immediately and needs no other cleanup.
- When no records are stored, the center explains the difference between an autosave and a checkpoint and does not offer a restore action.

![Recovery center listing autosaves and checkpoints with their time, size and base-version state](screenshots/recovery-center.png)

Before a structural action GridScalr writes a labelled checkpoint to the same local store: **Before deleting page 12**, **Before duplicating page 4**, **Before adding…**, **Before importing…**, **Before changing page 2 paper to A2** and **Before adding sheet…**. Up to ten checkpoints per project are kept, and the byte budget above applies to them together with the autosaves.

In the desktop app, opening a project also checks for a sidecar lock file named `<project>.gridscalr.lock`. The lock records the app instance, project ID, open time, a 30-second heartbeat, the project hash, a coarse host label (`Desktop · Windows`, `Browser · Linux`) and the app version. It never contains a user name, computer name or project content.

- If another live instance has the project open, GridScalr offers **Open view-only** (the default), **Take over** and **Cancel**. Choose **Take over** only when the other session is finished; the other instance becomes view-only on its next heartbeat or save attempt.
- A lock without a heartbeat for more than five minutes, or a corrupt lock, is information only and never blocks opening. A stale-lock banner offers **Clear stale lock**.
- The lock is advisory. Cloud clients and sleeping laptops make it unreliable; the conditional save described above is the actual protection. A crash can leave a stale lock for up to five minutes.

#### View-only sessions

A view-only session is a true inspection mode. The banner and the status bar say **View-only**, and no command changes the project:

- Pan, zoom, page navigation, search, the reference pane and selecting an item to read its Properties keep working. Search still reads the PDF text layer and any OCR text already stored in the project; running OCR again is disabled because it would store a page index in the project.
- Export, package and **File → Save a copy…** keep working. A normal Save and Save As are refused.
- The **Takeoff workspace** opens readable in a view-only session: every view and row can be navigated, searched and filtered, and help stays available, while editing controls are disabled with the view-only reason and Order exports follow the normal read-only rules. The dock preview stays readable too.
- Drawing and measurement tools, inline editors, drag, resize, rotate, vertex edits, bulk edits, item commands, layer and category changes, page changes, property fields, delete and paste are disabled. Their menu entries, context menus and shortcuts are disabled or ignored too.
- **Take over to edit** in the banner re-checks the project lock before enabling editing. If another live window still owns the project, the session stays view-only and explains why. A stale, corrupt or missing lock is replaced and editing starts immediately.
- Taking over is explicit. Nothing enables editing silently, and a view-only session never overwrites the project file.

While a desktop project is open, GridScalr checks the project file stamp every few seconds when the window is visible. If the file changed outside the app, a non-blocking banner offers **Reload from disk**. Reload asks before discarding unsaved changes. The browser fallback has no sidecar lock, file watcher or view-only enforcement; it keeps the scoped IndexedDB recovery store only.

### Share a project package

**File → Send & share → Share project package…** is the share action for a project. It writes the project and its drawings as one standard ZIP named `<project>.gridscalr.zip`. The package is a transport container; the `.gridscalr` format is unchanged, and the recipient opens it with **File → Send & share → Open package…** or by extracting the project and its `documents/` folder. The flattened drawing PDF stays the deterministic drawing export, while the package is what carries the editable project to another computer.

![Share project package dialog with optional exports and TIF scans](screenshots/package.png)

- The package contains `README.txt`, `manifest.json`, the project file and the referenced PDFs under `documents/`.
- Absolute document paths from your computer are removed. PDFs are linked through `documents/`.
- Each managed drawing is included once, even when several page or document records share the same copy. Packaging does not change the live reference or managed-copy mode.
- A managed copy's original source path is cleared inside the package, so a folder name from your computer does not travel. Its original checksum stays as provenance.
- A colour TIF document travels as its derived cache under `derived/` in the package, and its original scan is then never included; the manifest lists the cache with its own kind so you can see which form the package carries. An embedded TIF may still include its original scan under `source-scans/`, which is optional and off by default.
- Quantity CSV, Excel and PDF reports and a flattened drawing PDF are optional and off by default. Select them in the package dialog when the recipient needs the output.
- `manifest.json` records the package format version, app version, creation time, project schema, project checksum, and the size and SHA-256 of every included file. The manifest version is independent of the project schema.
- If a referenced drawing is missing, packaging stops and lists the missing files. If a drawing no longer matches the checksum stored in the project, choose **Cancel** and relink, or **Use current drawings** to update only the copy inside the package. The open project is never changed.
- The dialog shows the expected uncompressed size while you choose the optional exports. GridScalr refuses a package larger than the 2 GiB uncompressed limit, and a destination without room for the package plus a 64 MiB reserve, before it writes anything.
- The output file is subject to the same source-drawing guard as every other export.

**File → Send & share → Open package…** verifies the manifest and every checksum before a fresh extraction opens the project. The package is extracted to `<package folder>/<project name>/`. If that folder exists, open the existing extraction (including any edits made there) or replace it with a fresh one; you can also choose another folder. Cancel removes temporary files and leaves the package untouched. The extracted copy can be edited; the package file itself is not modified.

You can also unzip the package yourself and open the `.gridscalr` file with **File → Open project…**. Keep the `documents/` folder next to the project file so the relative links resolve.

Packages are not encrypted and are not cryptographically signed; the checksums detect corruption and accidental changes. Share project package and Open package require the desktop app and are disabled in the browser fallback.

### Send by e-mail

**File → Send & share → Send by e-mail…** opens the same drawing-export dialog as **Drawing PDF…**, then opens a new, unsent draft in your local mail client with `<project>-markups.pdf` attached. Page range, crop, visible layers, labels, the calibration line, the legend, optional reader layers and review annotations follow the same rules; hidden items and hidden layers are never attached.

The PDF is written to an app-owned `mail-outbox` folder inside the app cache before the client is launched, and the attachment is always that copy, never a source drawing. The folder keeps the ten most recent attachments; older ones are pruned. Above 20 MB GridScalr warns and offers **Continue**, **Export to disk instead** or **Cancel**.

- Windows uses Simple MAPI through the default MAPI client, usually Outlook, and falls back to `outlook.exe /a` when Simple MAPI is unavailable.
- macOS creates a visible Mail.app draft. macOS may ask for permission to control Mail the first time.
- Linux uses `xdg-email --attach` and falls back to `thunderbird -compose attachment=…`.

If no client opens, GridScalr names the saved PDF and offers **Show file**, so a failed launch is never silent. Webmail in a browser is not supported because a `mailto:` link cannot attach a file. Send by e-mail is desktop-only and disabled in the browser fallback.

### Export

**File → Export** contains:

- **Drawing PDF…** – opens the drawing export dialog. Choose whole pages or a selected area, current page / all pages / a page range, visible layers, labels, the calibration line, an optional legend, and optional reader layers or review annotations. The export writes `<project>-markups.pdf`.
  **Selected area** enters a one-off crop mode. Drag a rectangle, adjust it with the handles, then press `Enter` or **Use area**. `Esc` cancels. The crop is stored relative to the page and applied to every selected page.

  A layer hidden on every page is listed but disabled. A layer hidden on one page is skipped there and still exported where it is visible. Hidden items are always excluded; locked items are exported.

  **Legend** adds a separate A4 page at the end of the export.

  **Optional layers (OCG)** is off by default. When enabled, every exported visible layer becomes a real PDF optional-content group that compatible readers can toggle. The flattened drawing is unchanged. A layer hidden on a page is wrapped only where it is visible, but a reader toggles the group for the whole file, so switching it off hides that layer on every page of the export. A layer group is written as a nested folder in the reader's layer list, using the standard ISO array form that Firefox's pdf.js engine nests. A folder label cannot be toggled, so a group that also holds items shows the folder plus a selectable entry with the same layer name; that entry switches only the group's own items, while its nested layers keep their own entries. A hidden group or hidden ancestor removes its whole subtree from the export, and a group with nothing visible is never written. Hidden layers and hidden items are never exported, with or without OCG.

  **Review annotations** is off by default. When enabled, visible items also get standard PDF annotations (`Square`, `Circle`, `Line`, `PolyLine`, `Polygon` or a `Text` sticky note) with a rectangle, colour, contents and the author **GridScalr**. They are a review artifact for other PDF readers, not an editable GridScalr project: GridScalr does not attach appearance streams, does not encode item data for round-tripping, does not replace or hide the flattened artwork and cannot import annotations edited elsewhere. Locked items are annotated and hidden items are not.
- **View as PNG** – exports the rendered page and markup layers at the current view.
- **Markups to CSV** – exports page, type, layer, label, computed value, unit, details, PDF-coordinate vertices, symbol name, symbol category, and inspection status.
- **Quantities to CSV** – writes `<project>-quantities.csv` for spreadsheets and procurement tools.
- **Quantities to Excel…** – writes `<project>-quantities.xlsx` with summary, category, room, page, markup and source-notes sheets.
- **Quantity report (PDF)** – writes `<project>-quantities.pdf`.
- **Project to JSON** – exports the project payload without requiring a `.gridscalr` extension.

All export formats exclude hidden items and hidden layers. Locked items are still exported. Selection handles, hover states, and vertex markers are editing aids and are never included in an export.

### Print a sheet

**File → Export → Print…** opens the same drawing-export dialog as **Drawing PDF…**: page range, selected area, visible layers, labels, the calibration line, the legend, optional reader layers and review annotations. GridScalr builds that PDF, writes it into an app-owned `print-outbox/` folder in the app cache, and opens it in the PDF reader associated with `.pdf` files. The reader owns the operating system's print dialog, where you choose the printer, the paper and the copy count. GridScalr never selects a printer and never prints silently.

Set the reader's page scaling to **100 %** or **Actual size**, not **Fit to page**. The app cannot control that setting: if the reader scales the sheet, the printed drawing's physical scale is the reader's, not GridScalr's. For an A3 sheet at 1:100, print at 100 % on A3 paper and measure a known dimension against a ruler; the printer's stated tolerance still applies. The same applies at any paper size — an A4 sheet printed at 100 % on A4 should measure true; the export carries no paper-size setting of its own, so the paper in the printer must match the sheet. On Windows the app reports when no PDF reader is associated with `.pdf` files, and macOS and Linux use their own associated reader. Printing is desktop-only and disabled in the browser fallback.

The temporary PDF is kept long enough for the reader to load it. It is removed when the reader cannot be opened and when the app next starts; the outbox keeps only the newest few copies.

## Settings

Settings is split in two. **Preferences** are stored on this computer and never change the project file; **Project settings** are stored in the `.gridscalr` file and travel with it.

### Preferences

Open **Settings → Preferences…**. The dialog groups app-level choices by category:

- **General** – the interface language: **System**, **English** or **Svenska**, and the theme: **System**, **Default (steel)**, **Medium Gray**, **Light**, **Light Gray**, **Dark Gray**, **Navy** or **Slate**. Both choices are stored on this computer and apply immediately, without restarting the app. **System** follows the OS light/dark preference. The theme changes the interface and canvas surround only; drawing content and PDF exports keep their colours. **CSV format** chooses **Locale (Excel)** for the language's delimiter and decimal mark, or **Interchange (RFC 4180)** for commas and points in scripts and other tools.
- **Workspace** – expand both panels or reset the panel widths, collapsed state and tool-rail layout. GridScalr has a fixed three-column workspace; it does not support floating or docked panels.
- **Layers** – default colours for new measurement and drawing layers. The measurement default is signal red (`#f70808`) and the drawing default is orange (`#f2a93b`). Each field shows its colour swatch, the readable hex value, the picker and the pipette; changes save immediately. Existing layers keep their colour.
- **Stamps** – the stamp presets that new projects start with. **Use the project's presets as defaults** copies the open project's list into the app defaults.
- **Data** – autosave, rolling backups, recovery snapshots and the recent-file list.
  **Autosave recovery** turns snapshots on or off, sets the **Write at most every** interval to 15, 30 or 60 seconds, and offers **Pause for this session**. The current state is explained below the controls. **Rolling backups** sets **Backups kept per project** from 2 to 10 (default 3); the new limit applies on the next successful save, and **Open backup manager…** opens the manager for the open project.
  **Open recovery center…** lists every stored autosave and structural checkpoint, where one selected record can be restored or deleted and the storage total and per-project size are shown. **Clear recovery data** removes every stored recovery snapshot and structural checkpoint, and **Clear recent files** removes the recent-file list. These remove local convenience data only; project files and source drawings are never touched. Missing recent files are marked and can be removed one at a time.
- **Diagnostics** – **Enable the performance panel** turns on the opt-in recorder and its movable panel. It is off until you enable it, and closing the panel turns the recording off again. The panel is described under [The app feels slow](#the-app-feels-slow).

![Preferences dialog on the Data category with autosave controls, rolling backup retention and the recovery center action](screenshots/preferences-data.png)

### Project settings

Open **Settings → Project settings…** (`Ctrl/Cmd+,`) or press the **Project settings** button in the Properties header.

The dialog uses the same category menu as Preferences:

- **Project** – the project name shown in the title row, reports, exports and suggested file names, plus the approximate project data size, embedded image and OCR contributions, item and page counts, and the live status of every source drawing. Renaming the project does not change the `.gridscalr` file name; use **File → Save as…** for that. A drawing that is missing or whose checksum changed on disk is marked here and in the status bar before an export fails, together with whether it is a reference or a managed copy.
- **Report** – optional facility, client, project number, revision, author, date, report title and notes shown on the quantity PDF and in the Excel summary. Each metadata field has a short helper explaining where its value appears; **Notes** is limited to 2000 characters. **Choose logo…** embeds a PNG or JPEG inside the project file; **Remove logo** deletes the embedded copy.
- **Measurements** – the current page's calibration or manual scale and lock state, length and area units, **Smart length labels**, project label size and compact area labels. Change the page scale from the page scale chip in the status bar. **Smart length labels** shows metric lengths under 1 m in the selected unit and longer values in metres; quantity reports keep the selected project unit. Compact area labels show `P 14.48 m` instead of `Perimeter 14.48 m`; individual measurements can override the label size in Properties.
- **Display** – show grid overlay, show scale reference, snap to geometry, snap distance, and one **Takeoff settings** link row that opens the **Takeoff workspace** at **Definitions → Objects**. Snapping targets corners, endpoints, midpoints and intersections within the chosen screen-pixel distance. The **Canvas** popover in the context bar provides quick access to the same units and guides.
- **Stamps** – the project's own stamp presets, plus **Load app defaults into project** to copy the preferences list.

Takeoff data lives in the **Takeoff workspace**: **Definitions** holds **Objects** (default category, waste percentage, rounding step, measured and counted objects), **Fields** (custom fields and field sets) and **Key figures** (visibility and sources); **Schedules** holds the saved takeoff tables, templates and placement.

Project settings are stored in the `.gridscalr` file and are undoable while the project is open. Preferences, panel layout, layer colours and app stamp defaults are stored locally and are not part of the project.

## Help

- **Help** opens a chapter rail with five topics — **Quick start**,
  **Workflows**, **User guide**, **Keyboard shortcuts** and **About** — that
  switch the reading pane with the keyboard (arrow keys, Home and End). The
  Help window uses a larger 1000×700 reading surface with a bounded text
  measure and clamps to smaller viewports. **Quick start** opens a short
  workflow. Swedish users get the Swedish quick start, user guide, workflows
  and keyboard shortcuts, with the same structure as the English help.
- **Help → Workflows** opens the task-oriented guides for operations technicians and technical property managers.
- **Help → User guide** (`F1`) opens this guide inside the app.
- **Help → Keyboard shortcuts** (`?`) opens the shortcut reference.
- **Help → Diagnostics → Copy diagnostics** copies a report with the app version, project schema, platform, WebView version, build mode, viewport, autosave state, recovery storage use (total and per project, without names or paths) and anonymised project statistics (documents, pages, layers, items by kind, categories, count types, embedded data size). It never includes the project name, drawing names, labels or file paths. The last few runtime events are included; see [Troubleshooting](#troubleshooting).
- **Help → Diagnostics → Report a problem…** shows the same diagnostics in a
  read-only block next to the issue tracker link. **Refresh** regenerates the
  diagnostics, **Copy diagnostics** copies the block, and **Copy issue link**
  copies the issue URL; the **Attach diagnostics** checkbox (on by default)
  decides whether that copy includes the diagnostics after the link. Both copy
  actions report success or failure with a toast, and nothing is sent over the
  network by the dialog.
- **Help → Diagnostics → Performance panel** opens the opt-in performance panel. It is off until it is enabled in **Preferences → Diagnostics**, and closing the panel stops the recording. The panel is described under [The app feels slow](#the-app-feels-slow).
- **Help → About GridScalr** (or the **About** topic in Help) shows the installed version and project schema, and credits the developer, John Pålsson, with his LinkedIn profile (`linkedin.com/in/johnpalsson`) as plain selectable text.

The help content is bundled with the application. It does not use the network. Use the search field in the reading pane to filter the current topic; results are capped at 12 and a query with no matches explains that instead of hiding the pane. The table of contents under the chapter rail jumps between sections of the current topic. Screenshots can be clicked to open them at full size.

## Project files

A `.gridscalr` file is UTF-8 JSON. It contains document references, per-page calibrations and locations, settings, categories, saved Markups views, layers, markup items including vector symbols and statuses, and embedded images. Referenced PDFs are not embedded; a TIF's converted PDF is a rebuildable cache beside the project because the scan cannot be read directly at render time.

New sheets are added after the existing pages by default and can be inserted at a chosen position. Deleting a page is a separate, explicit action: that page's items and page state are removed, later pages keep their stable IDs, and the operation cannot be undone.

Schema version 34 is the current format. Schema 34 adds additive ordered subgroups to a project tool set (`ToolSet.groups`, each `{ id, name, order }`) and optional subgroup membership on a tool (`ToolChestTool.groupId`); its 33 → 34 migration adds nothing, group copies remap ids with fresh ids while preserving membership and `copiedFrom`, duplicate, missing and cross-set group references are reported by the project doctor and preserved rather than silently remapped or dropped, and an older build refuses a schema 34 file instead of dropping the new data. Schema 33 added the additive `rawSvg` asset and Tool Chest resource kind: bounded opaque raw SVG source bytes in the existing base64 data channel, content-addressed by the SHA-256 of the decoded bytes with trusted intrinsic width and height, never mixed with normalized `svg` artwork and never parsed or inserted into the browser interface or DOM. Its 32 → 33 migration adds nothing, so older projects behave exactly as before and an older build refuses a schema 33 file instead of dropping the new data. A sanitizer-rejected `.svg` file can be stored as rawSvg only after the explicit per-file confirmation of **Use raw raster fallback…**; the desktop app's bounded native Rust renderer inspects and rasterizes the bytes on a background worker at quantized sizes (up to 4096 px / 16 megapixels), so canvas, PNG and PDF output is raster and PDF embeds a raster image at up to 300 DPI. Raw markup is never sent to the WebView, an image element or a browser SVG engine; the browser fallback disables the fallback action with a visible explanation and refuses raw export, while supported vector SVGs keep their true-vector path. Raw fallback tools can be saved, copied, exchanged in `.gridscalr-tools` version 2 and packaged with the project, and their raw payloads stay out of undo snapshots while being restored through the runtime payload map. Schema 32 extended normalized sanitized SVG artwork with optional local `clipPath` definitions and references; its 31 → 32 migration adds nothing. Schema 31 added the persisted shapes for image, SVG, field-set and selection Tool Chest tools, content-addressed project asset fields (`kind`, `sha256`) and normalized sanitized SVG artwork; its 30 → 31 migration adds nothing. The image, SVG, field-set and selection tool flows use those persisted snapshot shapes. Schema 30 added the optional project tool chest (`toolChest`) for **Tool Chest** sets and the optional `dynamicText` token record on text-bearing items, and its 29 → 30 migration added neither. It keeps the label sizing and inside-area label locks from schema 16, the per-page OCR data from schema 17, the radius/diameter/arc kinds from schema 18, the angle, slope and volume measurements with an optional `depth` from schema 19, the project count-type definitions and count quantity from schema 20, the reusable count presets and count-type Markups views from schema 21, the optional report metadata and report-logo reference from schema 22, and operation-card sheet documents, line types, polylines and rails from schema 23. Schema 24 adds the explicit page list with stable page IDs, page insert/reorder/duplicate/delete, empty projects and superseded sources after **Replace source…**. Schema 25 adds the explicit reference/managed-copy storage mode with original-path provenance, plus optional `provenance` on imported page records (source project and revision identity, source page ID, import time and app version). Schema 26 adds an optional `parentId` on a layer for grouped layers, with inherited visibility and locking. The Layers panel shows the hierarchy as a tree, the canvas, hit-testing, quantities and every export apply the inherited state, and the optional-content export writes the visible hierarchy as nested folders. The migration from schema 25 adds no field and generates no ID: every existing layer becomes a root, every layer, item, page and document ID is preserved, and a project without `parentId` loads and behaves exactly as before. Older projects load normally and are migrated when opened; a schema 24 project becomes reference mode without any file being moved. A layer `parentId` that is missing, loops or links two different kinds is reported by the project doctor, never silently dropped or reparented. Missing or malformed optional provenance is dropped with a load-report entry, never guessed. Schema 27 makes a TIF document's embedded PDF optional: the derived PDF may instead be named by a `derivedPdf` cache marker that records the source scan checksum, the converter version, the page count of the derived PDF and the cache file path in the sibling `<project>.derived/` folder. The cache is built on import and on save, reused on open only while that key still matches, and rebuilt from the scan when it is missing or stale. A schema 26 project keeps its embedded PDF byte for byte and renders exactly as before, and the migration adds no field. A marker that no longer matches its source, a malformed marker and a TIF document with no derived PDF at all are reported by the project doctor rather than guessed at. Schema 28 is the frozen 1.0 format and starts the drift data foundation. It stores custom field definitions and field sets, a building/floor/room/zone register, live schedule definitions, schedule placements on a drawing and the visible summary key figures. A measurement may link to a space and carry typed custom values, and a category or count type may carry an optional summary role. The schema 27 → 28 migration adds only empty arrays and the four default summary key figures: it does not turn existing room text into spaces, assign summary roles or give items custom values. The field editor, Properties **Fields** section, space register, takeoff table builder, takeoff dock/workspace and placed table shipped with Drift Slice 1 and later slices; a placed table is drawn from its definition at render time and nothing is copied onto the item. The schedule CSV round-trip shipped with the same slice; XLSX and CSV import for other project data remain outside it. Schema 28 was therefore the format 1.0.0 shipped on; 1.1.0 followed on the same schema without migration, and the unified Takeoff workspace adds no schema change. Schema 29 adds stored takeoff templates — by-value snapshots of categories, count types, fields, field sets, takeoff tables, key-figure sources and quantity defaults, each with its own snapshot format version — and an optional per-item exclusion from takeoff quantities. An excluded item still appears on the drawing and in drawing exports; it simply contributes to no quantity, order quantity, takeoff table, summary key figure or derived room area. The schema 28 → 29 migration adds an empty template list and counts every item, so older projects behave exactly as before, and an older build refuses a schema 29 file with a clear message instead of dropping the new data. Schema 30 keeps the same promise: it adds the optional project tool chest and pre-resolved `dynamicText` records, neither of which is invented by the 29 → 30 migration.

## Keyboard and mouse

The full list is in **Help → Keyboard shortcuts** and in [shortcuts.md](shortcuts.md). Common actions:

- `V` select, `H` pan, `K` calibrate, `L` length, `A` area, `C` count.
- `P` pen, `I` line, `U` arrow, `R` rectangle, `O` ellipse, `G` highlight, `T` text.
- `B` opens the symbol library.
- `Enter` finishes a shape; `Esc` cancels a draft, clears the selection, or returns to Select.
- `Ctrl/Cmd+Z` undo, `Ctrl/Cmd+Shift+Z` redo.
- `Ctrl/Cmd+0` fit page, `Ctrl/Cmd+1` actual size.
- `Ctrl/Cmd+L` opens or closes the Markups list.
- `Ctrl/Cmd+Alt+T` opens or closes Tool Chest; `Esc` disarms a tool or closes the panel.
- `Ctrl/Cmd+Alt+S` toggles the Takeoff dock, `Ctrl/Cmd+Alt+W` opens the Takeoff workspace, `Ctrl/Cmd+Alt+Q` opens its Order view, and `Ctrl/Cmd+Alt+R` opens Spaces.
- `PageUp` / `PageDown` change page.
- `Space` + drag pans temporarily.

## Troubleshooting

### The app feels slow

Open **Preferences → Diagnostics** and enable the performance panel, or choose **Help → Diagnostics → Performance panel**. It floats above the drawing, can be dragged by its header, and reports:

- **Frame now** – how long the last frame took: green below 20 ms, amber from 20 ms, red from 50 ms.
- **Worst (30 s)** – the slowest frame of the last 30 seconds and how long ago it happened, so a stall can be tied to what you were doing.
- **Blocked** – how much time the interface spent unable to answer input in the last two seconds, and the long tasks that caused it.
- **Heap** – the working set against the documented 2 GB budget. This row exists on Windows only; macOS and Linux do not expose it.
- **Project** – page, item and embedded-data counts, so a number is always read against the project it came from.

The sparkline shows 30 seconds of frame time with a mark under every page render, undo, save and autosave. **Show details** adds a table of named spans — serialising the project, shell rendering, canvas redraw, PDF rasterisation, operator-list building, thumbnails, autosave and project open — with count, p50, p95 and max.

**Hold** freezes the last window so a spike can be read; **Copy summary** copies the same technical block, which is also appended to **Copy diagnostics**. It carries counts, durations and sizes only, never a project name, item label or drawing path, so it is safe to attach to a public issue. The panel is a support aid rather than a benchmark: nothing is recorded while it is closed, nothing is uploaded, and nothing is written to the project file.

### The scale looks wrong

Check that the page is calibrated or has the correct manual `1:N` ratio, and that the page scale is not locked. Applying a scale to all pages skips locked pages.

### A measurement is missing from quantities

Hidden items, hidden layers, and measurements without a scale are excluded by default. Check the quantity notice and enable **Include hidden items and layers** only when you deliberately want them counted.

### A PDF cannot be exported

Encrypted source PDFs cannot be flattened without their owner password. GridScalr shows a warning instead of writing a partial file.

### A TIF is rejected

GridScalr reads stripped or tiled TIFFs with no compression, PackBits, LZW, Deflate, CCITT Group 3 or Group 4, and JPEG-in-TIFF, in greyscale, RGB(A), YCbCr or CMYK. Palette colour, JPEG 2000, tiled JPEG, tiled CCITT, per-strip old-style JPEG without a complete stream, horizontal differencing on 1-, 2- or 4-bit samples, YCCK colour, planar channels, signed or floating-point samples, a tile grid over 65 536 tiles and unusually large colour pages are rejected. The message names the reason. Save the scan as a stripped or tiled LZW or Deflate TIFF, as a CCITT G4 TIFF, as a JPEG TIFF, or as a PDF.

A very large colour set can still reach the 256 MB project limit even though the derived PDF is cached beside the project, because pages, items, images and OCR stay in the file. GridScalr warns when the derived cache reaches 160 MB or when the file plus its cache approaches 256 MB. If a project with colour scans becomes slow to save, split it into one project per building or floor. See **TIF drawings** for the size budget and the recovery path.

### Recent files do not open in the browser

Browser development mode uses the file picker and downloads. Native paths, recent files, and atomic save require the desktop app.

### The window fails to start

Restart the app and make sure Microsoft Edge WebView2 is up to date. On Linux, check the Tauri prerequisites in the README. The boot screen can show technical details for a bug report.

### Autosave is failing

When the recovery snapshot cannot be written, the status bar shows a persistent **Autosave failing** chip until an autosave succeeds again. If the local store is full, the chip reads **Recovery storage full** and opens the recovery center when clicked, so old records can be deleted. The project stays open and saving to a file still works; free local storage or close other browser tabs, then continue editing. Use **Help → Diagnostics → Copy diagnostics** to include the message and recent events in a bug report. Autosave never stores drawing content in the log; paths and names are stripped.

### Something failed without a message

Runtime errors are recorded in a local, rolling log of the last 80 events (no drawing content, labels or paths). **Help → Diagnostics → Copy diagnostics** includes the most recent entries so a maintainer can see what happened after startup. The log is stored on this computer only and is never uploaded.

### An error dialog mentions a file path

A failed file operation keeps the technical detail on screen because it helps troubleshooting, and that detail can include a folder or drawing name. When the message contains an absolute path, the dialog offers **Copy sanitized details**, which copies the same message with paths replaced by `<path>` and keeps the error code. **Help → Diagnostics → Copy diagnostics** never includes paths.
