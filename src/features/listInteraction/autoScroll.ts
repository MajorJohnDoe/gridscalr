/**
 * Edge auto-scroll for a pointer-held list row.
 *
 * The shared reorder controller owns the plan and the insertion line; this
 * helper owns only the frame loop that scrolls a vertical list or a horizontal
 * row while the pointer rests near an edge. The callback redraws the line after
 * each scroll step, so the two axes cannot drift apart.
 *
 * Kept separate from the controller because the frame loop is the one part of
 * the drag that is identical for every list and every orientation.
 */

const EDGE = 44;
const MAX_SPEED = 18;

export class ListAutoScroller {
  private frame: number | null = null;
  private speed = 0;
  private horizontal = false;

  constructor(private readonly onStep: () => void) {}

  /** Recomputes the scroll speed for the pointer; stops away from every edge. */
  update(scroll: HTMLElement | null, horizontal: boolean, x: number, y: number): void {
    if (!scroll) {
      this.stop();
      return;
    }
    this.horizontal = horizontal;
    const rect = scroll.getBoundingClientRect();
    const before = horizontal ? rect.left + EDGE - x : rect.top + EDGE - y;
    const after = horizontal ? x - (rect.right - EDGE) : y - (rect.bottom - EDGE);
    if (before > 0) this.speed = -Math.min(MAX_SPEED, Math.ceil(before / 2) + 3);
    else if (after > 0) this.speed = Math.min(MAX_SPEED, Math.ceil(after / 2) + 3);
    else this.speed = 0;
    if (this.speed && this.frame === null && typeof requestAnimationFrame === "function") {
      this.frame = requestAnimationFrame(() => this.step(scroll));
    }
  }

  stop(): void {
    this.speed = 0;
    if (this.frame !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(this.frame);
    }
    this.frame = null;
  }

  private step(scroll: HTMLElement): void {
    if (!this.speed) {
      this.frame = null;
      return;
    }
    if (this.horizontal) scroll.scrollLeft += this.speed;
    else scroll.scrollTop += this.speed;
    this.onStep();
    this.frame = requestAnimationFrame(() => this.step(scroll));
  }
}
