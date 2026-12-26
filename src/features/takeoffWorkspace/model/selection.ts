import type { ScheduleDisplayEntry } from "../../schedules";

/**
 * Pure row-selection resolution for the workspace Mängdscheman table. Group,
 * subtotal and footer rows are never selectable; only rendered data rows count.
 * Collapsed groups hide their rows, so a hidden selection falls back to the
 * first visible data row or clears when every row is hidden.
 */

function collapsedKeySet(
  value: readonly string[] | ReadonlySet<string> | null | undefined,
): Set<string> {
  const keys = new Set<string>();
  if (!value) return keys;
  const entries = value instanceof Set ? value : Array.isArray(value) ? value : [];
  for (const entry of entries) {
    if (typeof entry !== "string") continue;
    const key = entry.trim();
    if (key) keys.add(key);
  }
  return keys;
}

/** Ordered data-row ids currently displayed by the table (groups excluded). */
export function takeoffWorkspaceSelectableRowIds(
  entries: readonly ScheduleDisplayEntry[] | null | undefined,
  collapsedGroupKeys?: readonly string[] | ReadonlySet<string> | null,
): string[] {
  const collapsed = collapsedKeySet(collapsedGroupKeys);
  const ids: string[] = [];
  const seen = new Set<string>();
  let hidden = false;
  for (const entry of Array.isArray(entries) ? entries : []) {
    if (!entry || typeof entry !== "object") continue;
    if (entry.type === "group") {
      const key = typeof entry.group?.key === "string" ? entry.group.key.trim() : "";
      hidden = Boolean(key && collapsed.has(key));
      continue;
    }
    if (entry.type !== "row" || hidden) continue;
    const id = typeof entry.row?.rowId === "string" ? entry.row.rowId.trim() : "";
    if (!id || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
  }
  return ids;
}

/**
 * Keeps the first selected id still present in the display, otherwise defaults
 * to the first selectable data row, or null when no data row is visible.
 */
export function resolveTakeoffWorkspaceRowSelection(
  entries: readonly ScheduleDisplayEntry[] | null | undefined,
  selectedRowIds: unknown,
  collapsedGroupKeys?: readonly string[] | ReadonlySet<string> | null,
): string | null {
  const selectable = takeoffWorkspaceSelectableRowIds(entries, collapsedGroupKeys);
  if (!selectable.length) return null;
  const available = new Set(selectable);
  const candidates = Array.isArray(selectedRowIds) ? selectedRowIds : [selectedRowIds];
  for (const candidate of candidates) {
    if (typeof candidate !== "string") continue;
    const id = candidate.trim();
    if (id && available.has(id)) return id;
  }
  return selectable[0] ?? null;
}
