import { categoryForItem } from "../../../model/categories";
import { findItem, isMeasurementKind } from "../../../model/layers";
import { itemKindLabel, itemLabel, itemMetrics } from "../../../model/measure";
import { pageNumber } from "../../../model/pages";
import type { Project, ScheduleDefinition, ScheduleSource } from "../../../model/types";
import { t, type MessageKey } from "../../../i18n";
import { scheduleFieldInfo, type ResolvedScheduleView, type ScheduleResult } from "../../schedules";
import { spaceMeasurements } from "../../spaces";
import type {
  ResolvedUnderlagRow,
  TakeoffRowUnderlagBasics,
  TakeoffRowUnderlagField,
  TakeoffRowUnderlagGrouping,
  TakeoffRowUnderlagIdentity,
} from "./underlagTypes";

/** Stable row-id parsing shared by underlag row resolution and link eligibility. */
export function parseStableRowId(
  rowId: string,
): { source: ScheduleSource; entityId: string } | null {
  if (rowId.startsWith("measurement:")) {
    const entityId = rowId.slice("measurement:".length).trim();
    return entityId ? { source: "measurements", entityId } : null;
  }
  if (rowId.startsWith("space:")) {
    const entityId = rowId.slice("space:".length).trim();
    return entityId ? { source: "spaces", entityId } : null;
  }
  return null;
}

/** Resolves the selected row id against the current result and the live project. */
export function resolveUnderlagRow(
  project: Project,
  schedule: ScheduleDefinition,
  rowId: string,
  result: Pick<ScheduleResult, "source" | "rows">,
): ResolvedUnderlagRow {
  const trimmed = rowId.trim();
  const row = result.rows.find((entry) => entry.rowId === trimmed) ?? null;
  const parsed = parseStableRowId(trimmed);
  const source = row ? result.source : (parsed?.source ?? schedule.source);
  const entityId = (row?.entityId ?? parsed?.entityId ?? trimmed).trim();
  const measurement = source === "measurements" ? (findItem(project, entityId) ?? null) : null;
  const space =
    source === "spaces" ? (project.spaces.find((entry) => entry.id === entityId) ?? null) : null;
  const links = source === "spaces" ? (spaceMeasurements(project).get(entityId) ?? []) : [];
  return { rowId: row?.rowId ?? trimmed, row, source, entityId, measurement, space, links };
}

function textOrNull(value: string | null | undefined): string | null {
  const trimmed = typeof value === "string" ? value.trim() : "";
  return trimmed ? trimmed : null;
}

function fieldValues(
  project: Project,
  schedule: ScheduleDefinition,
  row: ResolvedUnderlagRow["row"],
): TakeoffRowUnderlagField[] {
  if (!row) return [];
  return Object.entries(row.values).map(([field, cell]) => {
    const info = scheduleFieldInfo(project, schedule.source, field);
    return {
      field,
      label: info.label,
      text: cell?.text ?? "",
      value: typeof cell?.value === "number" ? cell.value : null,
      invalid: info.invalid || cell?.invalid === true,
    };
  });
}

/** Row identity keeps stable ids even when the source entity has been deleted. */
export function buildUnderlagIdentity(
  project: Project,
  ref: ResolvedUnderlagRow,
): TakeoffRowUnderlagIdentity {
  const live = ref.source === "measurements" ? Boolean(ref.measurement) : Boolean(ref.space);
  const pageId =
    ref.source === "measurements"
      ? (ref.measurement?.item.pageId ?? ref.row?.pageId ?? null)
      : (ref.space?.pageId ?? ref.row?.pageId ?? null);
  const measurement =
    ref.source === "measurements"
      ? {
          itemId: ref.measurement?.item.id ?? ref.entityId,
          layerId: ref.measurement?.layer.id ?? ref.row?.layerId ?? null,
          pageId: ref.measurement?.item.pageId ?? ref.row?.pageId ?? null,
          live: Boolean(ref.measurement),
        }
      : null;
  const space =
    ref.source === "spaces"
      ? { spaceId: ref.space?.id ?? ref.entityId, live: Boolean(ref.space) }
      : null;
  return {
    rowId: ref.rowId,
    source: ref.source,
    entityId: ref.entityId,
    inResult: Boolean(ref.row),
    resolution: live ? "resolved" : "stale",
    measurement,
    space,
    pageId,
    pageNumber: pageNumber(project, pageId),
  };
}

/** Display basics derived from live entities and existing model helpers. */
export function buildUnderlagBasics(
  project: Project,
  schedule: ScheduleDefinition,
  ref: ResolvedUnderlagRow,
  identity: TakeoffRowUnderlagIdentity,
): TakeoffRowUnderlagBasics {
  const fields = fieldValues(project, schedule, ref.row);
  if (ref.source === "measurements") {
    const item = ref.measurement?.item;
    const layer = ref.measurement?.layer;
    const metrics = item ? itemMetrics(item, project) : null;
    const category =
      item && isMeasurementKind(item.kind) ? categoryForItem(project, item) : undefined;
    const linkedSpace = item?.spaceId
      ? project.spaces.find((space) => space.id === item.spaceId)
      : undefined;
    const rowValue = ref.row?.values.value;
    const rowUnit = ref.row?.values.unit;
    const fallbackTitle =
      textOrNull(ref.row?.values.label?.text) ?? textOrNull(ref.row?.values.id?.text);
    return {
      title: item ? itemLabel(item, project) : (fallbackTitle ?? ""),
      pageId: identity.pageId,
      pageNumber: identity.pageNumber,
      layerId: layer?.id ?? ref.row?.layerId ?? null,
      layerName: layer?.name ?? textOrNull(ref.row?.values.layer?.text),
      categoryName: category?.name ?? textOrNull(ref.row?.values.category?.text),
      room: textOrNull(item?.room) ?? textOrNull(ref.row?.values.room?.text),
      linkedSpaceId: linkedSpace?.id ?? null,
      linkedSpaceName: linkedSpace?.name ?? null,
      itemKind: item?.kind ?? null,
      itemKindLabel: item ? itemKindLabel(item.kind) : null,
      spaceKind: null,
      spaceKindLabel: null,
      spaceNumber: null,
      unit: textOrNull(rowUnit?.text) ?? textOrNull(metrics?.unit),
      valueText: textOrNull(rowValue?.text) ?? textOrNull(metrics?.primary),
      value: rowValue?.value ?? null,
      fields,
    };
  }
  const space = ref.space;
  const rowArea = ref.row?.values.area;
  const fallbackName = textOrNull(ref.row?.values.name?.text);
  return {
    title: space ? space.name : (fallbackName ?? ""),
    pageId: identity.pageId,
    pageNumber: identity.pageNumber,
    layerId: null,
    layerName: null,
    categoryName: null,
    room: null,
    linkedSpaceId: null,
    linkedSpaceName: null,
    itemKind: null,
    itemKindLabel: null,
    spaceKind: space?.kind ?? null,
    spaceKindLabel: space ? t(`fields.spaceKind.${space.kind}` as MessageKey) : null,
    spaceNumber: textOrNull(space?.number) ?? textOrNull(ref.row?.values.number?.text),
    unit: null,
    valueText: textOrNull(rowArea?.text),
    value: rowArea?.value ?? null,
    fields,
  };
}

/** Effective grouping after session overlays plus the result's group path. */
export function buildUnderlagGrouping(
  project: Project,
  schedule: ScheduleDefinition,
  resolved: ResolvedScheduleView,
  row: ResolvedUnderlagRow["row"],
): TakeoffRowUnderlagGrouping {
  const field = resolved.effectiveGroupBy ?? null;
  if (!field) {
    return { field: null, fieldLabel: null, invalid: false, grouped: false, path: [], label: null };
  }
  const info = scheduleFieldInfo(project, schedule.source, field);
  const path = row?.groupPath ? [...row.groupPath] : [];
  return {
    field,
    fieldLabel: info.label,
    invalid: info.invalid,
    grouped: true,
    path,
    label: path[0] ?? null,
  };
}
