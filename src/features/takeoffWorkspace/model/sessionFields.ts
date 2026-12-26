import { cloneScheduleViewState, type ScheduleViewState } from "../../../model/scheduleView";

/**
 * Pure field sanitizers and defaults for the workspace session state.
 * Nothing here reads project data, writes storage or touches the DOM.
 */

export type TakeoffObjectsKindFilter = "all" | "measured" | "counted";

export interface TakeoffObjectsFilter {
  search: string;
  kind: TakeoffObjectsKindFilter;
}

export function createTakeoffObjectsFilter(): TakeoffObjectsFilter {
  return { search: "", kind: "all" };
}

export function isTakeoffObjectsKindFilter(value: unknown): value is TakeoffObjectsKindFilter {
  return value === "all" || value === "measured" || value === "counted";
}

export function cloneTakeoffObjectsFilter(value: unknown): TakeoffObjectsFilter {
  if (!value || typeof value !== "object") return createTakeoffObjectsFilter();
  const source = value as Partial<TakeoffObjectsFilter>;
  return {
    search: typeof source.search === "string" ? source.search : "",
    kind: isTakeoffObjectsKindFilter(source.kind) ? source.kind : "all",
  };
}

export type TakeoffFieldsScopeFilter = "all" | "measurement" | "space";

export interface TakeoffFieldsFilter {
  search: string;
  scope: TakeoffFieldsScopeFilter;
}

export function createTakeoffFieldsFilter(): TakeoffFieldsFilter {
  return { search: "", scope: "all" };
}

export function isTakeoffFieldsScopeFilter(value: unknown): value is TakeoffFieldsScopeFilter {
  return value === "all" || value === "measurement" || value === "space";
}

export function cloneTakeoffFieldsFilter(value: unknown): TakeoffFieldsFilter {
  if (!value || typeof value !== "object") return createTakeoffFieldsFilter();
  const source = value as Partial<TakeoffFieldsFilter>;
  return {
    search: typeof source.search === "string" ? source.search : "",
    scope: isTakeoffFieldsScopeFilter(source.scope) ? source.scope : "all",
  };
}

export function sanitizeSessionRowIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const ids: string[] = [];
  for (const entry of value) {
    if (typeof entry !== "string") continue;
    const id = entry.trim();
    if (id && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

export function sanitizeSessionScheduleId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const id = value.trim();
  return id ? id : null;
}

export function createSessionRecord<T>(): Record<string, T> {
  return Object.create(null) as Record<string, T>;
}

export function sessionOwnValue<T>(record: Record<string, T>, key: string): T | undefined {
  return Object.hasOwn(record, key) ? record[key] : undefined;
}

export function sanitizeSessionScheduleViews(value: unknown): Record<string, ScheduleViewState> {
  const result = createSessionRecord<ScheduleViewState>();
  if (!value || typeof value !== "object") return result;
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    const id = sanitizeSessionScheduleId(key);
    if (!id || !entry || typeof entry !== "object") continue;
    result[id] = cloneScheduleViewState(entry);
  }
  return result;
}

export function sanitizeSessionCollapsedGroups(value: unknown): Record<string, string[]> {
  const result = createSessionRecord<string[]>();
  if (!value || typeof value !== "object") return result;
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    const id = sanitizeSessionScheduleId(key);
    if (!id || !Array.isArray(entry)) continue;
    const groups: string[] = [];
    for (const group of entry) {
      if (typeof group !== "string") continue;
      const trimmed = group.trim();
      if (trimmed && !groups.includes(trimmed)) groups.push(trimmed);
    }
    if (groups.length) result[id] = groups;
  }
  return result;
}
