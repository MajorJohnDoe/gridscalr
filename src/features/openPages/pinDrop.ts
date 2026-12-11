import type { PageId } from "../../model/types";
import { PointerRowDrag } from "../listInteraction";
import { pinDropPage } from "./model";

/**
 * Pins a page by dragging its card from the Pages panel onto the open-pages
 * row. The shared `PointerRowDrag` owns the press threshold, the held-card
 * state and the click guard, so a plain click still previews and a drag inside
 * the Pages panel never pins. Binding happens on the stable panel surface, not
 * on a card, so the Pages panel may rebuild the card under the pointer without
 * breaking the gesture.
 *
 * A page drop has no insertion position, so the row itself is the target and
 * the drag draws no insertion line; the row's drop highlight is the feedback.
 */

export interface PinTabDropOptions {
  /** Stable Pages-panel ancestor; survives a panel rebuild during the drag. */
  source: HTMLElement;
  /** The open-pages row the card is dropped on. */
  row: () => HTMLElement | null;
  onDrop: (pageId: PageId) => void;
  /** Highlights the row while a page card is over it. */
  onTargetChange: (active: boolean) => void;
}

export class PinTabDrop {
  private readonly drag: PointerRowDrag;
  private pageId: PageId | null = null;
  private over = false;

  constructor(private readonly options: PinTabDropOptions) {
    this.drag = new PointerRowDrag({
      rowSelector: ".page-card",
      ignoreSelector: ".page-card-pin, input, select, textarea, a, [contenteditable='true']",
      canStart: () => Boolean(this.options.row()),
      onStart: (row) => {
        this.pageId = (row.dataset.pageId as PageId | undefined) ?? null;
        this.setTarget(false);
        return Boolean(this.pageId);
      },
      onMove: (x, y) => {
        this.setTarget(this.isOverRow(x, y));
        // No insertion line: the whole row is the drop target.
        return null;
      },
      onDrop: (x, y, _row, pointerType) => {
        // A drop only runs after the drag threshold, so `moved` is true here.
        const pageId = pinDropPage({
          pageId: this.pageId,
          moved: true,
          overRow: this.isOverRow(x, y),
          pointerType,
        });
        this.reset();
        if (pageId) this.options.onDrop(pageId);
      },
      onCancel: () => this.reset(),
      feedbackOptions: { lineClass: "pin-drop-line" },
    });
  }

  bind(): void {
    this.drag.bind(this.options.source);
  }

  dispose(): void {
    this.reset();
    this.drag.detach();
  }

  private isOverRow(clientX: number, clientY: number): boolean {
    const row = this.options.row();
    if (!row) return false;
    const rect = row.getBoundingClientRect();
    return (
      clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom
    );
  }

  private setTarget(active: boolean): void {
    if (this.over === active) return;
    this.over = active;
    this.options.onTargetChange(active);
  }

  private reset(): void {
    this.pageId = null;
    this.setTarget(false);
  }
}
