import { t } from "../../../i18n";
import type {
  Project,
  ScheduleDefinition,
  ScheduleFieldRef,
  ScheduleFilter,
  ScheduleTotal,
} from "../../../model/types";
import { measurementRows } from "../sources/measurements";
import { spaceRows } from "../sources/spaces";
import { scheduleDraftFor, scheduleDraftProblems } from "./definition";
import { fieldResolves, resolveColumns, scheduleFieldInfo, scheduleRefs } from "./fields";
import { sortScheduleRows } from "./sort";
import { computeTotals } from "./totals";
import type {
  ScheduleCell,
  ScheduleDisplayEntry,
  ScheduleGroup,
  ScheduleResult,
  ScheduleRow,
} from "./types";

/**
 * Schedule computation order (plan §7.1): filter, map to rows, sort stably,
 * group and subtotal, total, then limit for a preview. Visibility is applied by
 * the source. The full set stays in `rows`; only `limitedRows` is shortened.
 */

export interface ComputeScheduleOptions {
  /** Panel-level filters combined with the definition's own filters. */
  extra?: ScheduleFilter;
  /** Preview row limit. The panel passes none and virtualises instead. */
  limit?: number;
  /** Session-only exact filters on computed field text. */
  fieldFilters?: Readonly<Record<string, string>>;
  /** Session-only free-text search across computed row values. */
  search?: string;
  /** Session-only grouping override; null removes grouping, undefined keeps saved. */
  groupBy?: ScheduleFieldRef | null;
  /** Session-only hidden column ids; at least one resolved column stays visible. */
  hiddenColumnIds?: readonly string[];
}

const EMPTY_CELL: ScheduleCell = { text: "", value: null, invalid: true };

function buildGroups(
  rows: readonly ScheduleRow[],
  groupBy: ScheduleFieldRef,
  totals: readonly ScheduleTotal[] | undefined,
  labelOf: (field: ScheduleFieldRef) => string,
  invalidFields: ReadonlySet<string>,
): ScheduleGroup[] {
  const groups = new Map<string, ScheduleGroup>();
  for (const row of rows) {
    const label = row.values[groupBy]?.text.trim() || t("schedules.value.unassigned");
    const key = `${groupBy}:${label.toLocaleLowerCase()}`;
    const group = groups.get(key);
    if (group) group.rows.push(row);
    else groups.set(key, { key, label, rows: [row], subtotals: [] });
  }
  const list = [...groups.values()];
  for (const group of list) {
    group.subtotals = computeTotals(group.rows, totals, labelOf, invalidFields);
  }
  return list;
}

export function computeSchedule(
  project: Project,
  definition: ScheduleDefinition,
  options: ComputeScheduleOptions = {},
): ScheduleResult {
  const allColumns = resolveColumns(project, definition);
  const hidden = new Set(options.hiddenColumnIds ?? []);
  let columns = allColumns.filter((column) => !hidden.has(column.column.id));
  if (!columns.length && allColumns.length) columns = [allColumns[0]];
  const refs = scheduleRefs(definition);
  const invalid = new Set<string>();
  for (const ref of refs) {
    if (scheduleFieldInfo(project, definition.source, ref).invalid) invalid.add(ref);
  }
  const savedGroupBy = definition.groupBy;
  let groupBy: ScheduleFieldRef | undefined;
  if (options.groupBy === undefined) groupBy = savedGroupBy;
  else if (options.groupBy === null) groupBy = undefined;
  else {
    groupBy = fieldResolves(project, definition.source, options.groupBy)
      ? options.groupBy
      : savedGroupBy;
  }
  const extraRefs = new Set<string>();
  if (groupBy) extraRefs.add(groupBy);
  for (const field of Object.keys(options.fieldFilters ?? {})) extraRefs.add(field);
  const search = (options.search ?? "").trim().toLocaleLowerCase();
  if (search) {
    for (const column of definition.columns) extraRefs.add(column.field);
  }
  const sourceRows =
    definition.source === "spaces"
      ? spaceRows(project, definition, options.extra, extraRefs)
      : measurementRows(project, definition, options.extra, extraRefs);
  const fieldFilters = Object.entries(options.fieldFilters ?? {});
  const rows = sourceRows.filter((row) => {
    for (const [field, expected] of fieldFilters) {
      const actual = (row.values[field]?.text ?? "").trim().toLocaleLowerCase();
      if (actual !== expected.trim().toLocaleLowerCase()) return false;
    }
    if (!search) return true;
    for (const cell of Object.values(row.values)) {
      if (cell.text.toLocaleLowerCase().includes(search)) return true;
    }
    return false;
  });
  const sorted = sortScheduleRows(rows, definition.sort ?? []);
  const labelOf = (field: ScheduleFieldRef): string => {
    const column = allColumns.find((entry) => entry.field === field);
    return column?.label ?? scheduleFieldInfo(project, definition.source, field).label;
  };
  const groups = groupBy ? buildGroups(sorted, groupBy, definition.totals, labelOf, invalid) : [];
  const groupLabel = new Map<string, string>();
  for (const group of groups) {
    for (const row of group.rows) groupLabel.set(row.rowId, group.label);
  }
  for (const row of sorted) {
    row.cells = columns.map((column) => row.values[column.field] ?? EMPTY_CELL);
    row.groupPath = groupBy ? [groupLabel.get(row.rowId) ?? ""] : [];
  }
  const totals = computeTotals(sorted, definition.totals, labelOf, invalid);
  const limit = options.limit !== undefined ? Math.max(0, options.limit) : null;
  return {
    scheduleId: definition.id,
    source: definition.source,
    rowMode: groupBy ? definition.rowMode : "items",
    columns,
    rows: sorted,
    groups,
    totals,
    invalidFields: [...invalid],
    problems: scheduleDraftProblems(project, scheduleDraftFor(definition)),
    rowCount: sorted.length,
    limitedRows: limit === null ? sorted : sorted.slice(0, limit),
    limit,
  };
}

/** The flat list a panel virtualises: group headers, and rows in items mode. */
export function scheduleDisplayEntries(result: ScheduleResult): ScheduleDisplayEntry[] {
  if (result.rowMode === "grouped" && result.groups.length) {
    return result.groups.map((group) => ({ type: "group", group }));
  }
  if (!result.groups.length) {
    return result.rows.map((row) => ({ type: "row", row }));
  }
  const entries: ScheduleDisplayEntry[] = [];
  for (const group of result.groups) {
    entries.push({ type: "group", group });
    for (const row of group.rows) entries.push({ type: "row", row });
  }
  return entries;
}
