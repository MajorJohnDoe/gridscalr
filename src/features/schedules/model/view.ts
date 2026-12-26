import { t, type MessageKey } from "../../../i18n";
import { countTypeLabel } from "../../../model/countTypes";
import { pageDisplayName, pageNumber } from "../../../model/pages";
import {
  SCHEDULE_VIEW_FILTER_KEYS,
  SCHEDULE_VIEW_MISSING_SPACE,
  cloneScheduleViewState,
  type ScheduleViewFilterKey,
  type ScheduleViewState,
} from "../../../model/scheduleView";
import type {
  Project,
  ScheduleDefinition,
  ScheduleFieldRef,
  ScheduleFilter,
  SpaceKind,
} from "../../../model/types";
import { resolveColumns, scheduleFieldsForSource } from "./fields";
import type { ComputeScheduleOptions } from "./compute";

export { SCHEDULE_VIEW_MISSING_SPACE };

/**
 * Pure session-view resolution for a saved schedule: derives filter options
 * from the project's current data, normalizes stale session selections and
 * maps the overlays onto the existing compute/cache pipeline.
 */

export interface ScheduleViewFilterOption {
  value: string;
  label: string;
}

export interface ScheduleViewFilterControl {
  key: ScheduleViewFilterKey;
  label: string;
  options: ScheduleViewFilterOption[];
}

export interface ScheduleViewGroupOption {
  value: string;
  label: string;
}

export interface ScheduleViewColumnOption {
  id: string;
  field: string;
  label: string;
}

export interface ResolvedScheduleView {
  filters: ScheduleViewFilterControl[];
  filterValues: Partial<Record<ScheduleViewFilterKey, string>>;
  groupOptions: ScheduleViewGroupOption[];
  /** Effective value for the grouping select, `""` when ungrouped. */
  groupByValue: string;
  /** Effective grouping field, or null when the table is ungrouped. */
  effectiveGroupBy: string | null;
  columns: ScheduleViewColumnOption[];
  hiddenColumnIds: string[];
  search: string;
  computeOptions: ComputeScheduleOptions;
  /** True when any session overlay differs from the saved definition. */
  active: boolean;
}

function filterLabel(key: ScheduleViewFilterKey): string {
  switch (key) {
    case "pageId":
      return t("schedules.filter.page");
    case "categoryId":
      return t("schedules.filter.category");
    case "spaceId":
      return t("schedules.filter.space");
    case "countTypeId":
      return t("schedules.filter.countType");
    case "floor":
      return t("schedules.field.floor");
    case "kind":
      return t("spaces.kind");
    case "status":
      return t("schedules.field.status");
    case "usage":
      return t("schedules.field.usage");
  }
}

function uniqueValues(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const trimmed = value.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
  }
  return result;
}

function spaceKindText(kind: string): string {
  return t(`fields.spaceKind.${kind}` as MessageKey);
}

function measurementControls(project: Project): ScheduleViewFilterControl[] {
  const controls: ScheduleViewFilterControl[] = [];
  const add = (key: ScheduleViewFilterKey, options: ScheduleViewFilterOption[]): void => {
    if (options.length) controls.push({ key, label: filterLabel(key), options });
  };
  add(
    "pageId",
    project.pages.map((page) => ({
      value: page.id,
      label:
        pageDisplayName(project, page.id) ||
        t("schedules.pageOnly", { page: pageNumber(project, page.id) }),
    })),
  );
  add(
    "categoryId",
    project.categories.map((category) => ({ value: category.id, label: category.name })),
  );
  add("spaceId", [
    ...project.spaces.map((space) => ({
      value: space.id,
      label: space.number ? `${space.number} ${space.name}` : space.name,
    })),
    { value: SCHEDULE_VIEW_MISSING_SPACE, label: t("schedules.filter.missingSpace") },
  ]);
  add(
    "countTypeId",
    project.countTypes.map((type) => ({
      value: type.id,
      label: countTypeLabel(project, type.id),
    })),
  );
  return controls;
}

function spaceControls(project: Project): ScheduleViewFilterControl[] {
  const controls: ScheduleViewFilterControl[] = [];
  const add = (key: ScheduleViewFilterKey, options: ScheduleViewFilterOption[]): void => {
    if (options.length) controls.push({ key, label: filterLabel(key), options });
  };
  const options = (values: readonly string[]): ScheduleViewFilterOption[] =>
    uniqueValues(values).map((value) => ({ value, label: value }));
  add("floor", options(project.spaces.map((space) => space.floor ?? "")));
  const kinds: SpaceKind[] = [];
  for (const space of project.spaces) {
    if (!kinds.includes(space.kind)) kinds.push(space.kind);
  }
  add(
    "kind",
    kinds.map((kind) => ({ value: kind, label: spaceKindText(kind) })),
  );
  add("status", options(project.spaces.map((space) => space.status ?? "")));
  add("usage", options(project.spaces.map((space) => space.usage ?? "")));
  return controls;
}

function scheduleFilterControls(
  project: Project,
  schedule: Pick<ScheduleDefinition, "source">,
): ScheduleViewFilterControl[] {
  return schedule.source === "spaces" ? spaceControls(project) : measurementControls(project);
}

function buildExtraFilter(
  schedule: Pick<ScheduleDefinition, "source">,
  filters: Partial<Record<ScheduleViewFilterKey, string>>,
): ScheduleFilter {
  const extra: ScheduleFilter = {};
  if (schedule.source !== "measurements") return extra;
  if (filters.pageId) extra.pageIds = [filters.pageId];
  if (filters.categoryId) extra.categoryIds = [filters.categoryId];
  if (filters.spaceId) extra.spaceIds = [filters.spaceId];
  if (filters.countTypeId) extra.countTypes = [filters.countTypeId];
  return extra;
}

function buildFieldFilters(
  schedule: Pick<ScheduleDefinition, "source">,
  filters: Partial<Record<ScheduleViewFilterKey, string>>,
): Record<string, string> {
  const fieldFilters: Record<string, string> = {};
  if (schedule.source !== "spaces") return fieldFilters;
  if (filters.floor) fieldFilters.floor = filters.floor;
  if (filters.kind) fieldFilters.kind = spaceKindText(filters.kind);
  if (filters.status) fieldFilters.status = filters.status;
  if (filters.usage) fieldFilters.usage = filters.usage;
  return fieldFilters;
}

export function resolveScheduleView(
  project: Project,
  schedule: ScheduleDefinition,
  input: Partial<ScheduleViewState> | null | undefined,
): ResolvedScheduleView {
  const state = cloneScheduleViewState(input);
  const filters = scheduleFilterControls(project, schedule);
  const allowed = new Map(
    filters.map((control) => [control.key, new Set(control.options.map((entry) => entry.value))]),
  );
  const filterValues: Partial<Record<ScheduleViewFilterKey, string>> = {};
  for (const key of SCHEDULE_VIEW_FILTER_KEYS) {
    const value = state.filters[key];
    if (value && allowed.get(key)?.has(value)) filterValues[key] = value;
  }

  const fields = scheduleFieldsForSource(project, schedule.source);
  const validGroupRefs = new Set(fields.map((field) => field.ref));
  const groupOptions: ScheduleViewGroupOption[] = fields.map((field) => ({
    value: field.ref,
    label: field.label,
  }));
  if (schedule.groupBy && !validGroupRefs.has(schedule.groupBy)) {
    groupOptions.push({
      value: schedule.groupBy,
      label: t("schedules.invalidField", { field: schedule.groupBy }),
    });
  }
  const savedGroup = schedule.groupBy ?? null;
  let groupOverride: ScheduleFieldRef | null | undefined;
  let effectiveGroupBy: string | null;
  if (state.groupBy === undefined) {
    groupOverride = undefined;
    effectiveGroupBy = savedGroup;
  } else if (state.groupBy === null) {
    if (savedGroup === null) {
      groupOverride = undefined;
      effectiveGroupBy = null;
    } else {
      groupOverride = null;
      effectiveGroupBy = null;
    }
  } else if (validGroupRefs.has(state.groupBy)) {
    if (state.groupBy === savedGroup) {
      groupOverride = undefined;
      effectiveGroupBy = savedGroup;
    } else {
      groupOverride = state.groupBy;
      effectiveGroupBy = state.groupBy;
    }
  } else {
    groupOverride = undefined;
    effectiveGroupBy = savedGroup;
  }

  const resolvedColumns = resolveColumns(project, schedule);
  const columns: ScheduleViewColumnOption[] = resolvedColumns.map((entry) => ({
    id: entry.column.id,
    field: entry.field,
    label: entry.label,
  }));
  let hiddenColumnIds = state.hiddenColumnIds.filter((id) =>
    columns.some((column) => column.id === id),
  );
  if (columns.length && hiddenColumnIds.length >= columns.length) {
    const keep = columns[0].id;
    hiddenColumnIds = hiddenColumnIds.filter((id) => id !== keep);
  }

  const extra = buildExtraFilter(schedule, filterValues);
  const fieldFilters = buildFieldFilters(schedule, filterValues);
  const search = state.search.trim();
  const computeOptions: ComputeScheduleOptions = {};
  if (Object.keys(extra).length) computeOptions.extra = extra;
  if (Object.keys(fieldFilters).length) computeOptions.fieldFilters = fieldFilters;
  if (search) computeOptions.search = state.search;
  if (groupOverride !== undefined) computeOptions.groupBy = groupOverride;
  if (hiddenColumnIds.length) computeOptions.hiddenColumnIds = hiddenColumnIds;

  const active =
    Object.keys(extra).length > 0 ||
    Object.keys(fieldFilters).length > 0 ||
    search.length > 0 ||
    groupOverride !== undefined ||
    hiddenColumnIds.length > 0;

  return {
    filters,
    filterValues,
    groupOptions,
    groupByValue: effectiveGroupBy ?? "",
    effectiveGroupBy,
    columns,
    hiddenColumnIds,
    search: state.search,
    computeOptions,
    active,
  };
}
