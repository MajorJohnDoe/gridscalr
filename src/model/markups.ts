import { makeId } from "./calibration";
import { ALL_SYMBOL_CATEGORIES } from "./symbols";
import type {
  MarkupsColumnId,
  MarkupsGroupField,
  MarkupsPageFilter,
  MarkupsSort,
  MarkupsTakeoffFilter,
  MarkupsTypeFilter,
  MarkupsView,
  SymbolCategory,
} from "./types";
import { t, translate, type MessageKey } from "../i18n";

export const MARKUPS_COLUMN_IDS: MarkupsColumnId[] = [
  "name",
  "type",
  "page",
  "layer",
  "value",
  "countType",
  "category",
  "room",
  "status",
  "created",
  "modified",
  "visible",
  "locked",
];

export const DEFAULT_MARKUPS_COLUMNS: MarkupsColumnId[] = [...MARKUPS_COLUMN_IDS];

export const MARKUPS_COLUMN_LABELS: Record<MarkupsColumnId, string> = Object.fromEntries(
  MARKUPS_COLUMN_IDS.map((id) => [id, translate("en", `markups.column.${id}` as MessageKey)]),
) as Record<MarkupsColumnId, string>;

export function markupsColumnLabel(id: MarkupsColumnId): string {
  return t(`markups.column.${id}` as MessageKey);
}

export function markupsGroupPresetLabel(preset: MarkupsGroupPreset): string {
  const key = preset.id.replace(/-([a-z])/g, (_match, letter: string) => letter.toUpperCase());
  return t(`markups.groupPreset.${key}` as MessageKey);
}

export const MARKUPS_GROUP_FIELDS: MarkupsGroupField[] = [
  "category",
  "room",
  "countType",
  "page",
  "layer",
  "building",
  "floor",
];

export interface MarkupsGroupPreset {
  id: string;
  label: string;
  fields: MarkupsGroupField[];
}

export const MARKUPS_GROUP_PRESETS: MarkupsGroupPreset[] = [
  { id: "none", label: translate("en", "markups.groupPreset.none"), fields: [] },
  { id: "category", label: translate("en", "markups.groupPreset.category"), fields: ["category"] },
  { id: "room", label: translate("en", "markups.groupPreset.room"), fields: ["room"] },
  {
    id: "count-type",
    label: translate("en", "markups.groupPreset.countType"),
    fields: ["countType", "room"],
  },
  { id: "page", label: translate("en", "markups.groupPreset.page"), fields: ["page"] },
  { id: "layer", label: translate("en", "markups.groupPreset.layer"), fields: ["layer"] },
  {
    id: "category-room",
    label: translate("en", "markups.groupPreset.categoryRoom"),
    fields: ["category", "room"],
  },
  {
    id: "building-floor-room",
    label: translate("en", "markups.groupPreset.buildingFloorRoom"),
    fields: ["building", "floor", "room"],
  },
  {
    id: "building-floor-category",
    label: translate("en", "markups.groupPreset.buildingFloorCategory"),
    fields: ["building", "floor", "category"],
  },
];

export interface MarkupsViewSettings {
  columns: MarkupsColumnId[];
  pageFilter: MarkupsPageFilter;
  typeFilter: MarkupsTypeFilter;
  categoryId: string | null;
  symbolCategory: SymbolCategory | null;
  countType: string | null;
  /** Takeoff state dimension; `all` is the default and means no restriction. */
  takeoffState: MarkupsTakeoffFilter;
  search: string;
  groupBy: MarkupsGroupField[];
  sort: MarkupsSort | null;
}

/** Tolerates views stored before the takeoff dimension existed: missing means `all`. */
export function normalizeMarkupsTakeoffState(value: unknown): MarkupsTakeoffFilter {
  return value === "included" || value === "excluded" ? value : "all";
}

/**
 * Stable id of the built-in "Outside takeoff" preset. It is a UI constant,
 * never written to the project: applying it only sets session settings, and
 * the project gains a view only when the user explicitly saves one.
 */
export const BUILT_IN_TAKEOFF_EXCLUDED_VIEW_ID = "__builtin_takeoff_excluded";

/** Session settings for the built-in outside-takeoff preset, over the defaults. */
export function takeoffExcludedPresetSettings(
  base: MarkupsViewSettings = defaultMarkupsViewSettings(),
): MarkupsViewSettings {
  return { ...base, takeoffState: "excluded" };
}

export function defaultMarkupsViewSettings(): MarkupsViewSettings {
  return {
    columns: [...DEFAULT_MARKUPS_COLUMNS],
    pageFilter: "all",
    typeFilter: "all",
    categoryId: null,
    symbolCategory: null,
    countType: null,
    takeoffState: "all",
    search: "",
    groupBy: [],
    sort: null,
  };
}

export function settingsForView(view: MarkupsView): MarkupsViewSettings {
  return {
    columns: normalizeMarkupsColumns(view.columns),
    pageFilter: view.pageFilter,
    typeFilter: view.typeFilter,
    categoryId: view.categoryId,
    symbolCategory: view.symbolCategory,
    countType: view.countType,
    takeoffState: normalizeMarkupsTakeoffState(view.takeoffState),
    search: view.search,
    groupBy: [...view.groupBy],
    sort: view.sort ? { ...view.sort } : null,
  };
}

export function viewFromSettings(
  id: string,
  name: string,
  settings: MarkupsViewSettings,
): MarkupsView {
  const takeoffState = normalizeMarkupsTakeoffState(settings.takeoffState);
  return {
    id,
    name,
    columns: [...settings.columns],
    pageFilter: settings.pageFilter,
    typeFilter: settings.typeFilter,
    categoryId: settings.categoryId,
    symbolCategory: settings.symbolCategory,
    countType: settings.countType,
    // `all` is the implicit default, so stored views stay byte-identical to
    // pre-schema-29 views until a user actually filters by takeoff state.
    ...(takeoffState === "all" ? {} : { takeoffState }),
    search: settings.search,
    groupBy: [...settings.groupBy],
    sort: settings.sort ? { ...settings.sort } : null,
  };
}

export function markupsSettingsEqual(a: MarkupsViewSettings, b: MarkupsViewSettings): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function markupsGroupPresetFor(fields: MarkupsGroupField[]): MarkupsGroupPreset | null {
  return (
    MARKUPS_GROUP_PRESETS.find(
      (preset) =>
        preset.fields.length === fields.length && preset.fields.every((f, i) => f === fields[i]),
    ) ?? null
  );
}

function normalizeColumns(value: unknown): MarkupsColumnId[] {
  if (!Array.isArray(value)) return [...DEFAULT_MARKUPS_COLUMNS];
  const known = new Set(MARKUPS_COLUMN_IDS);
  const seen = new Set<MarkupsColumnId>();
  const columns: MarkupsColumnId[] = ["name"];
  seen.add("name");
  for (const entry of value) {
    if (typeof entry !== "string") continue;
    const id = entry as MarkupsColumnId;
    if (!known.has(id) || seen.has(id)) continue;
    seen.add(id);
    columns.push(id);
  }
  return columns;
}

export function normalizeMarkupsColumns(value: unknown): MarkupsColumnId[] {
  return normalizeColumns(value);
}

function normalizeGroupBy(value: unknown): MarkupsGroupField[] {
  const known = new Set(MARKUPS_GROUP_FIELDS);
  const seen = new Set<MarkupsGroupField>();
  const fields: MarkupsGroupField[] = [];
  if (!Array.isArray(value)) return fields;
  for (const entry of value) {
    if (typeof entry !== "string") continue;
    const field = entry as MarkupsGroupField;
    if (!known.has(field) || seen.has(field)) continue;
    seen.add(field);
    fields.push(field);
  }
  return fields;
}

function normalizeSort(value: unknown): MarkupsSort | null {
  if (typeof value !== "object" || value === null) return null;
  const raw = value as Partial<MarkupsSort>;
  if (!raw.column || !MARKUPS_COLUMN_IDS.includes(raw.column)) return null;
  return { column: raw.column, direction: raw.direction === "desc" ? "desc" : "asc" };
}

function normalizeSearch(value: unknown): string {
  return typeof value === "string" ? value.trim().slice(0, 200) : "";
}

function normalizeSymbolCategory(value: unknown): SymbolCategory | null {
  return typeof value === "string" && ALL_SYMBOL_CATEGORIES.includes(value as SymbolCategory)
    ? (value as SymbolCategory)
    : null;
}

/** Normalizes project-stored views and drops anything that no longer exists. */
export function normalizeMarkupsViews(
  value: unknown,
  categoryIds: ReadonlySet<string>,
  countTypeIds: ReadonlySet<string> = new Set(),
  report?: (code: string) => void,
): MarkupsView[] {
  if (!Array.isArray(value)) return [];
  const views: MarkupsView[] = [];
  const names = new Set<string>();
  const ids = new Set<string>();
  for (const entry of value) {
    if (typeof entry !== "object" || entry === null) continue;
    const raw = entry as Partial<MarkupsView>;
    const name =
      typeof raw.name === "string" ? raw.name.replace(/\s+/g, " ").trim().slice(0, 60) : "";
    if (!name) continue;
    const nameKey = name.toLocaleLowerCase();
    if (names.has(nameKey)) continue;
    let id = typeof raw.id === "string" && raw.id ? raw.id : makeId("view");
    if (ids.has(id)) id = makeId("view");
    const columns = normalizeColumns(raw.columns);
    const pageFilter: MarkupsPageFilter = raw.pageFilter === "current" ? "current" : "all";
    const typeFilter: MarkupsTypeFilter =
      raw.typeFilter === "measure" ||
      raw.typeFilter === "draw" ||
      raw.typeFilter === "symbol" ||
      raw.typeFilter === "count"
        ? raw.typeFilter
        : "all";
    const categoryId =
      typeof raw.categoryId === "string" && categoryIds.has(raw.categoryId) ? raw.categoryId : null;
    if (typeof raw.categoryId === "string" && categoryId === null) {
      report?.("repairedMarkupsViewCategory");
    }
    const symbolCategory = normalizeSymbolCategory(raw.symbolCategory);
    const countType =
      typeof raw.countType === "string" && countTypeIds.has(raw.countType) ? raw.countType : null;
    if (typeof raw.countType === "string" && countType === null) {
      report?.("repairedMarkupsViewCountType");
    }
    const takeoffState = normalizeMarkupsTakeoffState(raw.takeoffState);
    views.push({
      id,
      name,
      columns,
      pageFilter,
      typeFilter,
      categoryId: symbolCategory ? null : categoryId,
      symbolCategory,
      countType,
      ...(takeoffState === "all" ? {} : { takeoffState }),
      search: normalizeSearch(raw.search),
      groupBy: normalizeGroupBy(raw.groupBy),
      sort: normalizeSort(raw.sort),
    });
    names.add(nameKey);
    ids.add(id);
    if (views.length >= 40) break;
  }
  return views;
}

export function uniqueMarkupsViewName(
  views: readonly MarkupsView[],
  requested: string,
  ignoreId?: string,
): string {
  const base = requested.replace(/\s+/g, " ").trim().slice(0, 60) || t("markups.untitledView");
  const used = new Set(
    views.filter((view) => view.id !== ignoreId).map((view) => view.name.toLocaleLowerCase()),
  );
  if (!used.has(base.toLocaleLowerCase())) return base;
  let index = 2;
  while (used.has(`${base} (${index})`.toLocaleLowerCase())) index += 1;
  return `${base} (${index})`.slice(0, 60);
}

export interface MarkupGroup<T> {
  /** Unique path key used for collapse state. */
  key: string;
  field: MarkupsGroupField;
  /** Display label. Empty source values become "Unassigned". */
  value: string;
  count: number;
  rows: T[];
  children: MarkupGroup<T>[];
}

/**
 * Groups already-sorted rows into a collapsible hierarchy. The callback owns
 * the human label for each field; nested keys include the parent path so two
 * rooms with the same name on different floors collapse independently.
 */
export function groupMarkupRows<T>(
  rows: T[],
  fields: MarkupsGroupField[],
  valueFor: (row: T, field: MarkupsGroupField) => string,
): MarkupGroup<T>[] {
  if (!fields.length || !rows.length) return [];
  return buildGroups(rows, fields, valueFor, "");
}

function buildGroups<T>(
  rows: T[],
  fields: MarkupsGroupField[],
  valueFor: (row: T, field: MarkupsGroupField) => string,
  parentKey: string,
): MarkupGroup<T>[] {
  const field = fields[0];
  const map = new Map<string, { label: string; rows: T[] }>();
  for (const row of rows) {
    const label = valueFor(row, field).trim() || "Unassigned";
    const key = label.toLocaleLowerCase();
    const entry = map.get(key);
    if (entry) entry.rows.push(row);
    else map.set(key, { label, rows: [row] });
  }
  const rest = fields.slice(1);
  return [...map.entries()].map(([valueKey, group]) => {
    const key = `${parentKey}/${field}:${valueKey}`;
    return {
      key,
      field,
      value: group.label,
      count: group.rows.length,
      rows: group.rows,
      children: rest.length ? buildGroups(group.rows, rest, valueFor, key) : [],
    };
  });
}

/**
 * Favourite Markups views are a local view preference, not project data, so
 * they never change the schema. Stored IDs are pruned against the views that
 * still exist; the picker then keeps project order, so two machines that pin
 * the same views show the same list.
 */
export function normalizePinnedViewIds(value: unknown, views: readonly MarkupsView[]): string[] {
  if (!Array.isArray(value)) return [];
  const known = new Set(views.map((view) => view.id));
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const entry of value) {
    if (typeof entry !== "string" || !known.has(entry) || seen.has(entry)) continue;
    seen.add(entry);
    ids.push(entry);
  }
  return ids;
}

export function togglePinnedView(pinned: readonly string[], viewId: string): string[] {
  return pinned.includes(viewId) ? pinned.filter((id) => id !== viewId) : [...pinned, viewId];
}

export interface MarkupsViewPickerOrder {
  pinned: MarkupsView[];
  others: MarkupsView[];
}

/** Splits the project's views into favourites first, then the rest. */
export function orderViewsForPicker(
  views: readonly MarkupsView[],
  pinnedIds: readonly string[],
): MarkupsViewPickerOrder {
  const pinned = new Set(pinnedIds);
  return {
    pinned: views.filter((view) => pinned.has(view.id)),
    others: views.filter((view) => !pinned.has(view.id)),
  };
}

/** Every group key in a hierarchy, including collapsed children. */
export function collectGroupKeys<T>(groups: readonly MarkupGroup<T>[]): string[] {
  const keys: string[] = [];
  const walk = (list: readonly MarkupGroup<T>[]): void => {
    for (const group of list) {
      keys.push(group.key);
      if (group.children.length) walk(group.children);
    }
  };
  walk(groups);
  return keys;
}
