/**
 * Session-only view overlays for a takeoff schedule: quick filters, row
 * search, grouping override and column visibility. These shapes are shared by
 * the workspace session and the schedule engine and are never persisted.
 */

export type ScheduleViewFilterKey =
  "pageId" | "categoryId" | "spaceId" | "countTypeId" | "floor" | "kind" | "status" | "usage";

export const SCHEDULE_VIEW_FILTER_KEYS: readonly ScheduleViewFilterKey[] = [
  "pageId",
  "categoryId",
  "spaceId",
  "countTypeId",
  "floor",
  "kind",
  "status",
  "usage",
];

/**
 * Session-only `spaceId` option selecting measurements that have no valid
 * linked space. It is never written to a schedule definition; the view maps
 * it into a compute filter and the source resolves valid space links.
 */
export const SCHEDULE_VIEW_MISSING_SPACE = "__schedule_missing_space__";

export interface ScheduleViewState {
  filters: Partial<Record<ScheduleViewFilterKey, string>>;
  search: string;
  /** `undefined` follows the saved definition; `null` removes grouping. */
  groupBy?: string | null;
  hiddenColumnIds: string[];
}

export function createScheduleViewState(): ScheduleViewState {
  return { filters: {}, search: "", hiddenColumnIds: [] };
}

function trimmedString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function sanitizedIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const ids: string[] = [];
  for (const entry of value) {
    const id = trimmedString(entry);
    if (id && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

/** Defensive copy; invalid fields fall back to the session defaults. */
export function cloneScheduleViewState(value: unknown): ScheduleViewState {
  const next = createScheduleViewState();
  if (!value || typeof value !== "object") return next;
  const state = value as Partial<ScheduleViewState>;
  if (state.filters && typeof state.filters === "object") {
    const filters = state.filters as Record<string, unknown>;
    for (const key of SCHEDULE_VIEW_FILTER_KEYS) {
      const selected = trimmedString(filters[key]);
      if (selected) next.filters[key] = selected;
    }
  }
  if (typeof state.search === "string") next.search = state.search;
  if (state.groupBy === null) next.groupBy = null;
  else if (typeof state.groupBy === "string") {
    const field = state.groupBy.trim();
    if (field) next.groupBy = field;
  }
  next.hiddenColumnIds = sanitizedIds(state.hiddenColumnIds);
  return next;
}
