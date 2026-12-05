/**
 * Pure list-interaction rules shared by the Pages, Layers and Markups lists.
 *
 * Everything here works on ordered entries with stable string IDs, so the same
 * selection range, block move, insertion and collapse rules drive pointer
 * drags, keyboard moves and the tests. Nothing in this file touches the DOM,
 * the store or an i18n catalog.
 */

export interface ListEntry {
  id: string;
}

export type ListSelectMode = "replace" | "toggle" | "range";

export interface ListSelection {
  ids: string[];
  anchor: string | null;
}

export type ListMoveCommand = "up" | "down" | "home" | "end";

/**
 * Selection after clicking one row.
 *
 * - `replace` selects only the clicked row and becomes the new anchor;
 * - `toggle` adds or removes the row and anchors on it;
 * - `range` selects every row between the anchor and the clicked row.
 */
export function selectionAfterClick(
  entries: readonly ListEntry[],
  current: readonly string[],
  anchor: string | null,
  id: string,
  mode: ListSelectMode,
): ListSelection {
  if (mode === "toggle") {
    const ids = current.includes(id)
      ? current.filter((entry) => entry !== id)
      : entries.filter((entry) => current.includes(entry.id) || entry.id === id).map((e) => e.id);
    return { ids: ids.length ? ids : [id], anchor: id };
  }
  if (mode === "range" && anchor) {
    const from = entries.findIndex((entry) => entry.id === anchor);
    const to = entries.findIndex((entry) => entry.id === id);
    if (from >= 0 && to >= 0) {
      const [start, end] = from <= to ? [from, to] : [to, from];
      return { ids: entries.slice(start, end + 1).map((entry) => entry.id), anchor };
    }
  }
  return { ids: [id], anchor: id };
}

/** Selected IDs in list order, ignoring IDs that are no longer present. */
export function orderedSelection(
  entries: readonly ListEntry[],
  selected: ReadonlySet<string>,
): string[] {
  return entries.filter((entry) => selected.has(entry.id)).map((entry) => entry.id);
}

/**
 * The rows a drag moves: the whole selection when the grabbed row is part of
 * it, otherwise only the grabbed row.
 */
export function dragSet(
  entries: readonly ListEntry[],
  selected: ReadonlySet<string>,
  id: string,
): string[] {
  if (!selected.has(id)) return [id];
  return orderedSelection(entries, selected);
}

/** Drops IDs that left the list, for example after a delete. */
export function pruneSelection(
  entries: readonly ListEntry[],
  current: readonly string[],
): string[] {
  const present = new Set(entries.map((entry) => entry.id));
  return current.filter((id) => present.has(id));
}

/**
 * Insertion index for a keyboard move of the current selection, or null when
 * the selection cannot move that way. `up`/`down` step past the neighbouring
 * non-selected row so the block never collides with itself.
 */
export function keyboardInsertion(
  entries: readonly ListEntry[],
  selected: ReadonlySet<string>,
  command: ListMoveCommand,
): number | null {
  if (!selected.size) return null;
  if (command === "home") return 0;
  if (command === "end") return entries.length;
  let first = -1;
  let last = -1;
  entries.forEach((entry, index) => {
    if (!selected.has(entry.id)) return;
    if (first < 0) first = index;
    last = index;
  });
  if (first < 0) return null;
  return command === "up" ? Math.max(0, first - 1) : Math.min(entries.length, last + 2);
}

/**
 * Entries after moving every selected entry to an insertion index in the
 * current list. The selected block keeps its relative order, and the index is
 * recomputed once the block is taken out, so mouse and keyboard share one rule.
 */
export function moveEntries<T extends ListEntry>(
  entries: readonly T[],
  selected: ReadonlySet<string>,
  insertionIndex: number,
): T[] {
  const clamped = Math.max(0, Math.min(entries.length, Math.round(insertionIndex)));
  const moving = entries.filter((entry) => selected.has(entry.id));
  const remaining = entries.filter((entry) => !selected.has(entry.id));
  const selectedBefore = entries.slice(0, clamped).filter((entry) => selected.has(entry.id)).length;
  const insertAt = Math.max(0, Math.min(remaining.length, clamped - selectedBefore));
  return [...remaining.slice(0, insertAt), ...moving, ...remaining.slice(insertAt)];
}

/** True when moving the selected entries to the index changes the order. */
export function moveChangesOrder(
  entries: readonly ListEntry[],
  selected: ReadonlySet<string>,
  insertionIndex: number,
): boolean {
  const next = moveEntries(entries, selected, insertionIndex);
  return next.some((entry, index) => entry.id !== entries[index]?.id);
}

export interface RowSpan {
  top: number;
  bottom: number;
}

export interface ColumnSpan {
  left: number;
  right: number;
}

/**
 * Insertion index for a vertical pointer position over a list of row spans.
 * A pointer above the first midpoint lands before the first row, below the
 * last midpoint after the last row.
 */
export function insertionIndexAt(spans: readonly RowSpan[], clientY: number): number {
  for (let index = 0; index < spans.length; index += 1) {
    if (clientY < (spans[index].top + spans[index].bottom) / 2) return index;
  }
  return spans.length;
}

/**
 * Horizontal counterpart of `insertionIndexAt`, for a single row of columns
 * such as the open-page tabs. A pointer left of the first midpoint lands
 * before the first column, right of the last midpoint after the last column.
 */
export function horizontalInsertionIndexAt(spans: readonly ColumnSpan[], clientX: number): number {
  for (let index = 0; index < spans.length; index += 1) {
    if (clientX < (spans[index].left + spans[index].right) / 2) return index;
  }
  return spans.length;
}

/**
 * Index of the row under a vertical pointer position, or the nearest row when
 * the pointer sits between or beyond the spans. Used by lists that move a row
 * onto another row rather than to an insertion point.
 */
export function rowIndexAt(spans: readonly RowSpan[], clientY: number): number {
  if (!spans.length) return -1;
  let nearest = 0;
  let distance = Infinity;
  for (let index = 0; index < spans.length; index += 1) {
    const span = spans[index];
    if (clientY >= span.top && clientY <= span.bottom) return index;
    const middle = (span.top + span.bottom) / 2;
    const gap = Math.abs(clientY - middle);
    if (gap < distance) {
      distance = gap;
      nearest = index;
    }
  }
  return nearest;
}

/**
 * Landing boundary for a list that moves one row *onto* another row (a row
 * index, not an insertion point), such as the takeoff builder columns: a
 * downward move lands after the row under the pointer, an upward move before
 * it. Both render as a line between rows at the position the row will take.
 */
export function rowMoveGuideIndex(
  spans: readonly RowSpan[],
  clientY: number,
  startIndex: number,
): number {
  const index = rowIndexAt(spans, clientY);
  if (index < 0) return startIndex;
  return index > startIndex ? index + 1 : index;
}

/** A box in viewport coordinates, matching `getBoundingClientRect`. */
export interface RowBox {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface DropLinePlacement {
  /** Viewport y of the line's top edge. */
  top: number;
  left: number;
  width: number;
  /** False when the list itself is outside the viewport. */
  visible: boolean;
}

/** Height of the drawn line, so a clamped line stays fully on screen. */
export const DROP_LINE_HEIGHT = 3;
/** Horizontal inset from the list edge, keeping the line clear of the border. */
export const DROP_LINE_INSET = 7;

/**
 * Where the insertion line goes for a drop, in viewport coordinates.
 *
 * The boundary is the top of the row at `insertionIndex`, or the bottom of the
 * last row for a drop past the end. It is clamped into the part of the list
 * that the viewport shows, so a boundary that is currently scrolled out of
 * sight still draws a line at the nearest visible edge instead of disappearing.
 * An empty list draws the line at its top.
 */
export function dropLinePlacement(
  rows: readonly RowBox[],
  insertionIndex: number,
  list: RowBox,
  viewport: RowBox,
  inset = DROP_LINE_INSET,
): DropLinePlacement {
  const width = Math.max(0, list.right - list.left - inset * 2);
  const placement = {
    left: Math.round(list.left + inset),
    width: Math.round(width),
    visible: false,
  };
  if (list.bottom <= viewport.top || list.top >= viewport.bottom) {
    return { ...placement, top: Math.round(list.top), visible: false };
  }
  let boundary = list.top;
  if (rows.length) {
    const clamped = Math.max(0, Math.min(rows.length - 1, Math.round(insertionIndex)));
    boundary = insertionIndex >= rows.length ? rows[clamped].bottom : rows[clamped].top;
  }
  const lowest = Math.max(list.top, viewport.top);
  const highest = Math.min(list.bottom, viewport.bottom) - DROP_LINE_HEIGHT;
  const top = highest <= lowest ? lowest : Math.max(lowest, Math.min(highest, boundary));
  return { ...placement, top: Math.round(top), visible: true };
}

export interface HorizontalDropLinePlacement {
  /** Viewport x of the line's left edge. */
  left: number;
  top: number;
  height: number;
  /** False when the row itself is outside the viewport. */
  visible: boolean;
}

/**
 * Where the insertion line goes for a horizontal row of columns, in viewport
 * coordinates. It is the vertical counterpart of `dropLinePlacement`, used by
 * the open-page tab row, and clamps the line into the visible part of the row
 * so a column boundary scrolled out of sight still draws at the nearest edge.
 *
 * Deliberately kept as a mirror instead of one axis-generic helper: the span
 * and viewport types differ, and sharing the clamp made the geometry harder to
 * read. Keep the two in step by hand.
 */
export function horizontalDropLinePlacement(
  columns: readonly ColumnSpan[],
  insertionIndex: number,
  list: RowBox,
  viewport: RowBox,
  inset = DROP_LINE_INSET,
): HorizontalDropLinePlacement {
  const height = Math.max(0, list.bottom - list.top - inset * 2);
  const placement = {
    top: Math.round(list.top + inset),
    height: Math.round(height),
    visible: false,
  };
  if (list.right <= viewport.left || list.left >= viewport.right) {
    return { ...placement, left: Math.round(list.left), visible: false };
  }
  let boundary = list.left;
  if (columns.length) {
    const clamped = Math.max(0, Math.min(columns.length - 1, Math.round(insertionIndex)));
    boundary = insertionIndex >= columns.length ? columns[clamped].right : columns[clamped].left;
  }
  const leftmost = Math.max(list.left, viewport.left);
  const rightmost = Math.min(list.right, viewport.right) - DROP_LINE_HEIGHT;
  const left = rightmost <= leftmost ? leftmost : Math.max(leftmost, Math.min(rightmost, boundary));
  return { ...placement, left: Math.round(left), visible: true };
}

export interface MoveOutcome {
  /** 0-based index of the first moved entry after the change. */
  startIndex: number;
  count: number;
  total: number;
}

/** Where a planned move would place the selection, for announcements. */
export function moveOutcome(
  entries: readonly ListEntry[],
  selected: ReadonlySet<string>,
  insertionIndex: number,
): MoveOutcome {
  const next = moveEntries(entries, selected, insertionIndex);
  const startIndex = next.findIndex((entry) => selected.has(entry.id));
  return { startIndex: Math.max(0, startIndex), count: selected.size, total: next.length };
}

/** Case- and locale-aware query normalization shared by every list filter. */
// The rule lives in `model` so pure row models can reuse it without importing
// this feature surface. Re-exported here so existing callers keep one path.
export { matchesFilterText, normalizeFilterQuery } from "../../model/textFilter";

/** Collapse state after toggling one group key. */
export function toggleCollapsedKey(collapsed: ReadonlySet<string>, key: string): Set<string> {
  const next = new Set(collapsed);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  return next;
}

/** Collapse state that hides every given group key. */
export function collapseAllKeys(keys: Iterable<string>): Set<string> {
  return new Set(keys);
}

/** Collapse state with every group expanded. */
export function expandAllKeys(): Set<string> {
  return new Set();
}
