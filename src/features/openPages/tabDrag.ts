import { t } from "../../i18n";
import { ListReorderController, LiveRegion } from "../listInteraction";

/**
 * Drag reorder for the session-only open-page tabs.
 *
 * The shared list reorder controller owns the pointer gesture, the insertion
 * line and the touch long-press; this wrapper supplies the tab rows and turns
 * a drop into one session reorder. It never touches the project, so the page
 * order, `PageId`s and the file are unchanged. A single tab has nothing to
 * reorder and starts no drag.
 */

export interface TabDragEntry {
  pageId: string;
}

export class TabDragController {
  private entries: readonly TabDragEntry[] = [];
  private readonly drag: ListReorderController;
  private readonly announcer = new LiveRegion("open-pages-announcer");

  constructor(onReorder: (pageId: string, insertionIndex: number) => void) {
    this.drag = new ListReorderController({
      rowSelector: ".open-page-tab",
      rowId: (row) => row.dataset.pageId ?? null,
      entries: () => this.entries.map((entry) => ({ id: entry.pageId })),
      canReorder: () => this.entries.length > 1,
      onMove: (ids, insertionIndex, changesOrder) => {
        const pageId = ids[0];
        if (!pageId) return;
        const fromIndex = this.entries.findIndex((entry) => entry.pageId === pageId);
        onReorder(pageId, insertionIndex);
        if (!changesOrder || fromIndex < 0) return;
        const total = this.entries.length;
        const position = Math.min(
          total,
          insertionIndex > fromIndex ? insertionIndex : insertionIndex + 1,
        );
        this.announcer.announce(t("openPages.reordered", { position, total }));
      },
      // Keyboard movement is the tab menu's Move left and Move right; the
      // controller's Alt+Arrow route is deliberately not bound here. Pointer
      // drops are announced by this wrapper's live region.
      announce: () => "",
      orientation: "horizontal",
      touchLongPressMs: 500,
      dropLineClass: "open-pages-drop-line",
    });
  }

  /** Rebinds the row after a render; the tablist element is replaced. */
  bind(list: HTMLElement, scroll: HTMLElement, entries: readonly TabDragEntry[]): void {
    this.entries = entries;
    this.drag.bindList(list, scroll);
  }

  afterRender(): void {
    this.drag.afterRender();
  }

  detach(): void {
    this.drag.detach();
    this.announcer.destroy();
  }
}
