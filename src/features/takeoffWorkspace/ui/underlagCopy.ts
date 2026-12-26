import { t, type MessageKey } from "../../../i18n";
import type { AreaUnit } from "../../../model/types";
import { unitLabel } from "../../../model/units";
import type { TraceReason } from "../../schedules";
import type {
  TakeoffRowUnderlag,
  TakeoffRowUnderlagExcludedGroup,
  TakeoffRowUnderlagIncludedEntry,
} from "../model/underlag";
import { scheduleSourceLabel } from "./schedulesChrome";

/**
 * Localized copy and display projection for the Radens underlag inspector.
 * Every value comes from the pure underlag result (or existing model display
 * helpers); nothing here recomputes quantities, areas or visibility.
 */

export interface UnderlagKvRow {
  label: string;
  value: string;
  invalid: boolean;
}

const BASIC_FIELD_REFS = new Set([
  "label",
  "name",
  "value",
  "unit",
  "kind",
  "page",
  "layer",
  "category",
  "room",
  "space",
  "area",
  "areaSource",
  "number",
]);

function unitText(unit: string): string {
  return unitLabel(unit as AreaUnit);
}

function valueWithUnit(
  valueText: string | null | undefined,
  unit: string | null | undefined,
): string {
  const value = (valueText ?? "").trim();
  const rawUnit = (unit ?? "").trim();
  if (!value) return "";
  if (!rawUnit) return value;
  const labeled = unitText(rawUnit);
  return value.includes(labeled) ? value : `${value} ${labeled}`;
}

export function underlagSourceLabel(source: TakeoffRowUnderlag["source"]): string {
  return scheduleSourceLabel(source);
}

export function underlagSourceTone(source: TakeoffRowUnderlag["source"]): string {
  return source === "spaces" ? "is-local" : "is-accent";
}

export function underlagTitle(underlag: TakeoffRowUnderlag): string {
  const title = underlag.basics.title.trim();
  if (title) return title;
  const id = underlag.identity.entityId || underlag.identity.rowId || underlag.rowId;
  return t("takeoffWorkspace.inspector.staleTitle", { id });
}

function groupingFieldLabel(underlag: TakeoffRowUnderlag): string {
  const { grouping } = underlag;
  if (!grouping.field) return "";
  if (grouping.invalid) {
    return t("schedules.invalidField", { field: grouping.field });
  }
  return grouping.fieldLabel?.trim() ?? "";
}

export function underlagSubtitle(underlag: TakeoffRowUnderlag): string {
  const { basics, grouping, source } = underlag;
  const parts: string[] = [];
  const kind = source === "spaces" ? basics.spaceKindLabel : basics.itemKindLabel;
  if (kind?.trim()) parts.push(kind.trim());
  if (basics.pageNumber > 0) parts.push(t("schedules.pageOnly", { page: basics.pageNumber }));
  if (basics.categoryName?.trim()) {
    parts.push(t("takeoffWorkspace.inspector.partCategory", { value: basics.categoryName.trim() }));
  }
  if (basics.layerName?.trim()) {
    parts.push(t("takeoffWorkspace.inspector.partLayer", { value: basics.layerName.trim() }));
  }
  if (basics.room?.trim()) {
    parts.push(t("takeoffWorkspace.inspector.partRoom", { value: basics.room.trim() }));
  }
  if (basics.linkedSpaceName?.trim()) {
    parts.push(t("takeoffWorkspace.inspector.partSpace", { value: basics.linkedSpaceName.trim() }));
  }
  if (grouping.grouped) {
    const field = groupingFieldLabel(underlag);
    const path = grouping.path.filter((entry) => entry && entry.trim()).join(" › ");
    const value = path || grouping.label?.trim() || "";
    if (field && value) {
      parts.push(t("takeoffWorkspace.inspector.partGrouped", { field, value }));
    } else if (field) {
      parts.push(t("takeoffWorkspace.inspector.partGroupedNoValue", { field }));
    }
  }
  return parts.join(" · ");
}

function fieldValueText(underlag: TakeoffRowUnderlag): string {
  const { basics, source, spaceArea } = underlag;
  if (source === "spaces" && spaceArea) return "";
  const combined = valueWithUnit(basics.valueText, basics.unit);
  if (combined) return combined;
  return "";
}

export function underlagBasicsRows(underlag: TakeoffRowUnderlag): UnderlagKvRow[] {
  const { basics, source, spaceArea } = underlag;
  const rows: UnderlagKvRow[] = [];
  if (source === "spaces" && basics.spaceNumber?.trim()) {
    rows.push({
      label: t("spaces.number"),
      value: basics.spaceNumber.trim(),
      invalid: false,
    });
  }
  const value = fieldValueText(underlag);
  if (value) {
    rows.push({ label: t("schedules.field.value"), value, invalid: false });
  } else if (basics.unit?.trim() && !(source === "spaces" && spaceArea)) {
    const unit = unitText(basics.unit.trim());
    if (unit) rows.push({ label: t("schedules.field.unit"), value: unit, invalid: false });
  }
  for (const field of basics.fields) {
    if (BASIC_FIELD_REFS.has(field.field) && !field.field.startsWith("custom:")) continue;
    const text = field.text.trim();
    if (!text) continue;
    rows.push({
      label: field.invalid
        ? t("schedules.invalidField", { field: field.field })
        : field.label || field.field,
      value: text,
      invalid: field.invalid,
    });
  }
  return rows;
}

export function underlagIncludedValue(entry: TakeoffRowUnderlagIncludedEntry): string {
  return valueWithUnit(entry.valueText, entry.unit);
}

export function underlagExcludedReason(
  reason: TraceReason,
  scope: TakeoffRowUnderlagExcludedGroup["scope"],
): string {
  if (reason === "filtered" && scope === "schedule") {
    return t("takeoffWorkspace.inspector.excluded.reason.scheduleFiltered");
  }
  return t(`takeoffDialog.trace.reason.${reason}` as MessageKey);
}

function excludedCountLabel(
  count: number,
  scope: TakeoffRowUnderlagExcludedGroup["scope"],
  source: TakeoffRowUnderlag["source"],
): string {
  if (scope === "schedule" && source === "spaces") {
    return t("takeoffWorkspace.inspector.excluded.countSpaces", { count });
  }
  return t("takeoffWorkspace.inspector.excluded.countMeasurements", { count });
}

export function underlagExcludedGroupCount(
  group: TakeoffRowUnderlagExcludedGroup,
  scope: TakeoffRowUnderlagExcludedGroup["scope"],
  source: TakeoffRowUnderlag["source"],
): string {
  return excludedCountLabel(group.count, scope, source);
}

export function underlagExcludedTotalText(
  groups: readonly TakeoffRowUnderlagExcludedGroup[],
  scope: TakeoffRowUnderlagExcludedGroup["scope"],
  source: TakeoffRowUnderlag["source"],
): string {
  const total = groups.reduce((sum, group) => sum + Math.max(0, group.count || 0), 0);
  if (total <= 0) return "";
  return excludedCountLabel(total, scope, source);
}

export function underlagExcludedSamples(group: TakeoffRowUnderlagExcludedGroup): string {
  const names = group.sampleNames.filter((name) => name.trim());
  if (!names.length) return "";
  return t("takeoffWorkspace.inspector.excluded.samples", { names: names.join(", ") });
}

export function underlagFootnote(source: TakeoffRowUnderlag["source"]): string {
  return `${t("schedules.hiddenExcluded")} ${t("takeoffWorkspace.inspector.sourceLine", {
    source: underlagSourceLabel(source),
  })}`;
}
