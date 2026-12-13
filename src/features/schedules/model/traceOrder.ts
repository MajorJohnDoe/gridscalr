import { categoryForItem, normalizeRoom } from "../../../model/categories";
import { countTypeFor } from "../../../model/countTypes";
import { itemIsVisible } from "../../../model/layers";
import { buildLayerHierarchy } from "../../../model/layerHierarchy";
import {
  quantityFilterMismatch,
  quantityTypeOf,
  type QuantityFilters,
  type QuantityRow,
  type QuantityType,
  type QuantityTypeTotal,
} from "../../../model/quantity";
import { isCountedInTakeoff } from "../../../model/takeoff";
import type { Layer, MarkupItem, Project } from "../../../model/types";
import { hasScale, TraceBuilder, type TraceBreakdown } from "./traceBuilder";

export function rowBreakdown(row: QuantityRow): TraceBreakdown {
  return {
    net: row.net,
    gross: row.gross,
    deduction: row.deduction,
    wastePct: row.wastePercent,
    wasteQuantity: row.wasteQuantity,
    roundingStep: row.roundingStep,
    order: row.orderQuantity,
    unit: row.unit,
  };
}

export function totalBreakdown(total: QuantityTypeTotal): TraceBreakdown {
  return {
    net: total.net,
    gross: total.gross,
    deduction: total.deduction,
    wastePct: total.net > 0 ? (total.wasteQuantity / total.net) * 100 : 0,
    wasteQuantity: total.wasteQuantity,
    roundingStep: 0,
    order: total.orderQuantity,
    unit: total.unit,
  };
}

/**
 * Order contexts (row, per-type total, all). The candidate pool is the items
 * of the traced quantity identity; the panel filters, visibility and the
 * takeoff predicate then classify each candidate, and a missing scale is
 * the last data reason before the clamp note.
 */
export function traceOrder(
  project: Project,
  identity: {
    types: readonly QuantityType[] | null;
    categoryId?: string;
    room?: string;
    countTypeId?: string;
  },
  filters: QuantityFilters,
): { builder: TraceBuilder; includedSubtract: { layer: Layer; item: MarkupItem }[] } {
  const builder = new TraceBuilder(project);
  const hierarchy = buildLayerHierarchy(project.layers);
  const includedSubtract: { layer: Layer; item: MarkupItem }[] = [];
  for (const layer of project.layers) {
    for (const item of layer.items) {
      const type = quantityTypeOf(item);
      if (!type) continue;
      if (identity.types && !identity.types.includes(type)) continue;
      const category = categoryForItem(project, item);
      if (!category) continue;
      if (identity.categoryId && category.id !== identity.categoryId) continue;
      const room = normalizeRoom(item.room ?? "") ?? "";
      if (identity.room !== undefined && room.toLowerCase() !== identity.room.toLowerCase()) {
        continue;
      }
      if (identity.countTypeId !== undefined) {
        const countTypeId = countTypeFor(project, item.countType)?.id ?? "";
        if (countTypeId !== identity.countTypeId) continue;
      }
      if (filters.includeHidden !== true && !itemIsVisible(item, layer, hierarchy)) {
        builder.exclude("hidden", layer, item);
        continue;
      }
      if (!isCountedInTakeoff(item)) {
        builder.exclude("excluded", layer, item);
        continue;
      }
      if (quantityFilterMismatch(item, layer, category.id, room, filters)) {
        builder.exclude("filtered", layer, item);
        continue;
      }
      if (needsScaleForType(type) && !hasScale(item, project)) {
        builder.exclude("missingScale", layer, item);
        continue;
      }
      builder.include(layer, item);
      if (item.areaMode === "subtract") includedSubtract.push({ layer, item });
    }
  }
  return { builder, includedSubtract };
}

function needsScaleForType(type: QuantityType): boolean {
  return type === "length" || type === "area" || type === "volume";
}

export function addClampGroup(
  builder: TraceBuilder,
  includedSubtract: { layer: Layer; item: MarkupItem }[],
  clamped: boolean,
): void {
  if (!clamped) return;
  for (const entry of includedSubtract) builder.exclude("clamped", entry.layer, entry.item);
}
