import type {
  QuantityRow,
  QuantitySummary,
  QuantityType,
  QuantityFilters,
} from "../../../model/quantity";
import { buildLayerHierarchy } from "../../../model/layerHierarchy";
import { findItem, itemIsLocked, itemIsVisible } from "../../../model/layers";
import type { PageId, Project, SelectionRef } from "../../../model/types";
import { findQuantityRow, quantityRowKey, type QuantityTraceRequest } from "../../quantities";
import { traceQuantity, type QuantityTraceResult } from "../../schedules";

/**
 * Quantity report export kinds owned by the existing App export action. The
 * Beställning view only forwards these kinds to the host; export and IO stay
 * in the existing export flow.
 */
export const TAKEOFF_QUANTITY_EXPORT_KINDS = [
  "quantity-csv",
  "quantity-xlsx",
  "quantity-pdf",
] as const;

export type TakeoffQuantityExportKind = (typeof TAKEOFF_QUANTITY_EXPORT_KINDS)[number];

/** KPI trace scopes that can outlive a summary object across filter changes. */
export const TAKEOFF_ORDER_KPI_TRACE_KINDS = [
  "areaNet",
  "areaOrder",
  "lengthOrder",
  "rows",
  "typeTotal",
] as const;
export type TakeoffOrderKpiTraceKind = (typeof TAKEOFF_ORDER_KPI_TRACE_KINDS)[number];

export interface TakeoffOrderKpiTrace {
  kind: TakeoffOrderKpiTraceKind;
  /** Set only for a per-quantity-type total trace. */
  type?: QuantityType;
}

export interface TakeoffOrderSelectionState {
  selectedRowKey: string | null;
  kpiTrace: TakeoffOrderKpiTrace | null;
}

const QUANTITY_TYPES: readonly QuantityType[] = [
  "length",
  "area",
  "count",
  "angle",
  "slope",
  "volume",
];

function isQuantityType(value: unknown): value is QuantityType {
  return typeof value === "string" && (QUANTITY_TYPES as readonly string[]).includes(value);
}

export function sanitizeTakeoffOrderRowKey(value: unknown): string | null {
  return typeof value === "string" && value ? value : null;
}

export function sanitizeTakeoffOrderKpiTrace(value: unknown): TakeoffOrderKpiTrace | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  if (
    typeof record.kind !== "string" ||
    !(TAKEOFF_ORDER_KPI_TRACE_KINDS as readonly string[]).includes(record.kind)
  ) {
    return null;
  }
  const kind = record.kind as TakeoffOrderKpiTraceKind;
  if (kind === "typeTotal") {
    return isQuantityType(record.type) ? { kind, type: record.type } : null;
  }
  return { kind };
}

/** Maps a production quantities-panel trace click to a session-stable KPI scope. */
export function takeoffOrderKpiTraceFromRequest(
  request: QuantityTraceRequest,
): TakeoffOrderKpiTrace | null {
  switch (request.kind) {
    case "row":
      return null;
    case "typeTotal":
      return { kind: "typeTotal", type: request.total.type };
    case "areaNet":
    case "areaOrder":
    case "lengthOrder":
    case "rows":
      return { kind: request.kind };
  }
}

/** Required `summary.totals` type for a type-backed KPI trace; rows has none. */
function kpiTotalType(trace: TakeoffOrderKpiTrace): QuantityType | null {
  if (trace.kind === "rows") return null;
  if (trace.kind === "typeTotal") return trace.type ?? null;
  return trace.kind === "lengthOrder" ? "length" : "area";
}

/**
 * Drops a KPI trace whose required total type is gone after filters/project
 * changes: areaNet/areaOrder need an area total, lengthOrder a length total,
 * typeTotal its recorded type. Rows needs no total.
 */
export function revalidateTakeoffOrderKpiTrace(
  summary: Pick<QuantitySummary, "totals">,
  trace: TakeoffOrderKpiTrace | null | undefined,
): TakeoffOrderKpiTrace | null {
  const clean = sanitizeTakeoffOrderKpiTrace(trace);
  if (!clean) return null;
  if (clean.kind === "rows") return clean;
  const type = kpiTotalType(clean);
  if (!type) return null;
  return summary.totals.some((total) => total.type === type) ? clean : null;
}

/** Reconstructs the exact production `QuantityTraceRequest` for a KPI scope. */
export function takeoffOrderTraceRequest(
  summary: QuantitySummary,
  trace: TakeoffOrderKpiTrace | null | undefined,
): QuantityTraceRequest | null {
  const kpi = revalidateTakeoffOrderKpiTrace(summary, trace);
  if (!kpi) return null;
  if (kpi.kind === "rows") return { kind: "rows" };
  const type = kpiTotalType(kpi);
  if (!type) return null;
  const total = summary.totals.find((entry) => entry.type === type);
  if (!total) return null;
  return { kind: kpi.kind, total };
}

/** Same request→trace mapping as the legacy dialog's `traceForRequest`. */
function traceOrderRequest(
  project: Project,
  request: QuantityTraceRequest,
  filters: QuantityFilters,
  totals: QuantitySummary["totals"],
): QuantityTraceResult | null {
  switch (request.kind) {
    case "row":
      return traceQuantity(project, { kind: "orderRow", row: request.row, filters });
    case "typeTotal":
      return traceQuantity(project, { kind: "orderTotal", total: request.total, filters });
    case "rows":
      return traceQuantity(project, { kind: "orderAll", filters });
    case "areaNet":
    case "areaOrder":
    case "lengthOrder": {
      const total =
        request.total ??
        totals.find((entry) => entry.type === (request.kind === "lengthOrder" ? "length" : "area"));
      // Never mislabel a missing-total KPI as an all-orders trace.
      return total ? traceQuantity(project, { kind: "orderTotal", total, filters }) : null;
    }
  }
}

export interface TakeoffOrderTraceInput {
  project: Project;
  summary: QuantitySummary;
  filters: QuantityFilters;
  selectedRowKey: string | null;
  kpiTrace: TakeoffOrderKpiTrace | null;
}

export interface TakeoffOrderTrace {
  scope: "row" | "kpi";
  row: QuantityRow | null;
  kpiTrace: TakeoffOrderKpiTrace | null;
  trace: QuantityTraceResult;
  filters: QuantityFilters;
  type: QuantityType | null;
  unit: string;
  /** Included source count derived from the one trace result. */
  includedCount: number;
}

/**
 * Builds the single Beställning trace view for the selected row or KPI trace,
 * reusing `traceQuantity` with the exact filters that produced the summary.
 * KPI trace takes precedence until a row is selected again; stale selection
 * returns null instead of inventing a row.
 */
export function buildTakeoffOrderTrace(input: TakeoffOrderTraceInput): TakeoffOrderTrace | null {
  const { project, summary, filters } = input;
  const kpi = input.kpiTrace ? revalidateTakeoffOrderKpiTrace(summary, input.kpiTrace) : null;
  if (kpi) {
    const request = takeoffOrderTraceRequest(summary, kpi);
    if (request) {
      const trace = traceOrderRequest(project, request, filters, summary.totals);
      if (trace) {
        const kpiType = kpiTotalType(kpi);
        const total = kpiType ? summary.totals.find((entry) => entry.type === kpiType) : undefined;
        const type: QuantityType | null = total?.type ?? kpiType;
        return {
          scope: "kpi",
          row: null,
          kpiTrace: kpi,
          trace,
          filters,
          type,
          unit: total?.unit ?? trace.breakdown?.unit ?? "",
          includedCount: trace.included.length || trace.includedEntityIds.length,
        };
      }
    }
  }
  const row = findQuantityRow(summary.rows, input.selectedRowKey);
  if (!row) return null;
  const trace = traceQuantity(project, { kind: "orderRow", row, filters });
  return {
    scope: "row",
    row,
    kpiTrace: null,
    trace,
    filters,
    type: row.type,
    unit: row.unit,
    includedCount: trace.included.length || trace.includedEntityIds.length,
  };
}

export type TakeoffOrderActionReason =
  "multiple" | "noVisible" | "locked" | "missing" | "staleObject";

export interface TakeoffOrderItemTarget {
  pageId: PageId;
  layerId: string;
  itemId: string;
}

export interface TakeoffOrderDrawingAction {
  target: TakeoffOrderItemTarget | null;
  enabled: boolean;
  reason: TakeoffOrderActionReason | null;
}

export interface TakeoffOrderObjectAction {
  visible: boolean;
  targetId: string | null;
  label: string | null;
  kind: "category" | "countType" | null;
  enabled: boolean;
  reason: TakeoffOrderActionReason | null;
}

export interface TakeoffOrderTraceActions {
  reveal: TakeoffOrderDrawingAction;
  properties: TakeoffOrderDrawingAction;
  editObject: TakeoffOrderObjectAction;
}

/** Whether a category or count-type object target still exists in the project. */
export function takeoffOrderObjectTargetExists(
  project: Project,
  targetId: string | null | undefined,
  kind: TakeoffOrderObjectAction["kind"],
): boolean {
  if (!targetId) return false;
  if (kind === "category") return project.categories.some((entry) => entry.id === targetId);
  if (kind === "countType") return project.countTypes.some((entry) => entry.id === targetId);
  return false;
}

function disabledDrawing(reason: TakeoffOrderActionReason): TakeoffOrderDrawingAction {
  return { target: null, enabled: false, reason };
}

/**
 * Resolves the single live, visible, unlocked item behind a trace result.
 * Multiple candidates, missing/hidden/locked targets or a missing page leave
 * both drawing actions disabled with a truthful reason.
 */
export function takeoffOrderDrawingAction(
  project: Project,
  result: Pick<QuantityTraceResult, "included">,
): TakeoffOrderDrawingAction {
  const seen = new Set<string>();
  const refs: SelectionRef[] = [];
  for (const ref of result.included) {
    const key = `${ref.layerId}\u0000${ref.itemId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    refs.push(ref);
  }
  if (!refs.length) return disabledDrawing("missing");
  if (refs.length > 1) return disabledDrawing("multiple");
  const ref = refs[0];
  const found = findItem(project, ref.itemId);
  if (!found || found.layer.id !== ref.layerId) return disabledDrawing("missing");
  const { layer, item } = found;
  if (!project.pages.some((page) => page.id === item.pageId)) return disabledDrawing("missing");
  const hierarchy = buildLayerHierarchy(project.layers);
  if (!itemIsVisible(item, layer, hierarchy)) return disabledDrawing("noVisible");
  if (itemIsLocked(item, layer, hierarchy)) return disabledDrawing("locked");
  return {
    target: { pageId: item.pageId, layerId: layer.id, itemId: item.id },
    enabled: true,
    reason: null,
  };
}

/** Resolves the Definitioner · Objekt category/count-type row for a selected row. */
export function takeoffOrderObjectAction(
  project: Project,
  row: QuantityRow | null,
): TakeoffOrderObjectAction {
  const hidden: TakeoffOrderObjectAction = {
    visible: false,
    targetId: null,
    label: null,
    kind: null,
    enabled: false,
    reason: null,
  };
  if (!row) return hidden;
  const countRow = row.type === "count";
  const targetId = countRow ? (row.countTypeId ?? "") : row.categoryId;
  if (!targetId) return hidden;
  const kind = countRow ? "countType" : "category";
  const exists = takeoffOrderObjectTargetExists(project, targetId, kind);
  const label = countRow
    ? row.countTypeLabel?.trim() ||
      project.countTypes.find((entry) => entry.id === targetId)?.label ||
      targetId
    : row.categoryName?.trim() ||
      project.categories.find((entry) => entry.id === targetId)?.name ||
      targetId;
  return {
    visible: true,
    targetId,
    label,
    kind,
    enabled: exists,
    reason: exists ? null : "staleObject",
  };
}

/** Action availability projection for one Beställning trace view. */
export function takeoffOrderTraceActions(
  project: Project,
  view: Pick<TakeoffOrderTrace, "row" | "trace">,
): TakeoffOrderTraceActions {
  const drawing = takeoffOrderDrawingAction(project, view.trace);
  return {
    reveal: drawing,
    properties: drawing,
    editObject: takeoffOrderObjectAction(project, view.row),
  };
}

export { quantityRowKey };
