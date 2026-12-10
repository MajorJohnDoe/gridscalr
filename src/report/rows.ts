import { itemIsVisible } from "../model/layers";
import { buildLayerHierarchy } from "../model/layerHierarchy";
import { itemKindLabel, itemMetrics } from "../model/measure";
import {
  inspectionStatusLabel,
  symbolCategoryLabel,
  symbolCategoryOf,
  symbolName,
} from "../features/schematics";
import type { MarkupItem, Project } from "../model/types";
import { pageNumber } from "../model/pages";
import { categoryForItem, normalizeRoom } from "../model/categories";
import type { QuantityReport } from "./reportModel";
import type { QuantityFilters, QuantityRow } from "../model/quantity";
import { t, translate, type MessageKey } from "../i18n";

export const QUANTITY_COLUMNS = [
  "category",
  "room",
  "quantity_type",
  "count_type",
  "unit",
  "gross",
  "deduction",
  "net",
  "waste_percent",
  "waste_quantity",
  "rounding_step",
  "order_quantity",
  "item_count",
] as const;

const QUANTITY_COLUMN_KEYS: Record<(typeof QUANTITY_COLUMNS)[number], MessageKey> = {
  category: "report.column.category",
  room: "report.column.room",
  quantity_type: "report.column.quantityType",
  count_type: "report.column.countType",
  unit: "report.column.unit",
  gross: "report.column.gross",
  deduction: "report.column.deduction",
  net: "report.column.net",
  waste_percent: "report.column.wastePercent",
  waste_quantity: "report.column.wasteQuantity",
  rounding_step: "report.column.roundingStep",
  order_quantity: "report.column.orderQuantity",
  item_count: "report.column.itemCount",
};

export const QUANTITY_CSV_COLUMNS = QUANTITY_COLUMNS.map((id) =>
  translate("en", QUANTITY_COLUMN_KEYS[id]),
);

export const MARKUP_COLUMN_KEYS: MessageKey[] = [
  "report.markup.page",
  "report.markup.type",
  "report.markup.layer",
  "report.markup.label",
  "report.markup.value",
  "report.markup.unit",
  "report.markup.details",
  "report.markup.points",
  "report.markup.symbol",
  "report.markup.symbolCategory",
  "report.markup.status",
  "report.markup.created",
  "report.markup.modified",
];

export const MARKUP_COLUMNS = MARKUP_COLUMN_KEYS.map((key) => translate("en", key));
export const MARKUP_CSV_COLUMNS = MARKUP_COLUMN_KEYS.map((key) => translate("en", key));

/** A table cell keeps both the display string and the underlying numeric value. */
export interface ReportCell {
  text: string;
  value: string | number;
}

export type ReportTable = ReportCell[][];

function textCell(value: string): ReportCell {
  return { text: value, value };
}

function numberCell(text: string, value: number): ReportCell {
  return { text, value };
}

function fixed3(value: number): string {
  if (!Number.isFinite(value)) return "0.000";
  const fixed = Math.abs(value) < 0.0005 ? 0 : value;
  return fixed.toFixed(3);
}

function round3(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((Math.abs(value) < 0.0005 ? 0 : value) * 1000) / 1000;
}

function measuredText(value: number, row: QuantityRow): string {
  if (row.type === "count") return String(Math.round(value));
  if (row.type === "angle" || row.type === "slope") return value.toFixed(1);
  return fixed3(value);
}

function measuredNumber(value: number, row: QuantityRow): number {
  if (row.type === "count") return Math.round(value);
  if (row.type === "angle" || row.type === "slope") return Math.round(value * 10) / 10;
  return round3(value);
}

function localizedHeader(keys: readonly MessageKey[]): ReportCell[] {
  return keys.map((key) => textCell(t(key)));
}

function quantityRow(row: QuantityRow): ReportCell[] {
  return [
    textCell(row.categoryName),
    textCell(row.room),
    textCell(row.type),
    textCell(row.countTypeLabel ?? ""),
    textCell(row.unit),
    numberCell(measuredText(row.gross, row), measuredNumber(row.gross, row)),
    numberCell(measuredText(row.deduction, row), measuredNumber(row.deduction, row)),
    numberCell(measuredText(row.net, row), measuredNumber(row.net, row)),
    numberCell(fixed3(row.wastePercent), round3(row.wastePercent)),
    numberCell(fixed3(row.wasteQuantity), round3(row.wasteQuantity)),
    numberCell(fixed3(row.roundingStep), round3(row.roundingStep)),
    numberCell(measuredText(row.orderQuantity, row), measuredNumber(row.orderQuantity, row)),
    numberCell(String(row.items), row.items),
  ];
}

/** Quantity rows shared by the CSV, PDF and XLSX exports. */
export function quantityTable(report: QuantityReport): ReportTable {
  return [
    localizedHeader(QUANTITY_COLUMNS.map((id) => QUANTITY_COLUMN_KEYS[id])),
    ...report.summary.rows.map(quantityRow),
  ];
}

function markupRow(project: Project, item: MarkupItem, layerName: string): ReportCell[] {
  const metrics = itemMetrics(item, project);
  const isSymbol = item.kind === "symbol";
  return [
    textCell(String(pageNumber(project, item.pageId))),
    textCell(itemKindLabel(item.kind)),
    textCell(layerName),
    textCell(item.label ?? ""),
    textCell(metrics?.primary ?? item.text ?? ""),
    textCell(metrics?.unit ?? ""),
    textCell(metrics?.secondary ?? ""),
    textCell(item.points.map((point) => `${point.x.toFixed(2)} ${point.y.toFixed(2)}`).join("; ")),
    textCell(isSymbol ? symbolName(item.symbolId) : ""),
    textCell(isSymbol ? symbolCategoryLabel(symbolCategoryOf(item.symbolId)) : ""),
    textCell(isSymbol ? inspectionStatusLabel(item.status) : ""),
    textCell(item.createdAt ?? ""),
    textCell(item.updatedAt ?? ""),
  ];
}

/**
 * Visible markups on visible layers, shared by the markup CSV and XLSX
 * exports. With filters (the quantity export scope "as shown"), the same
 * page, layer, category, room and hidden rules as the quantity summary
 * narrow the rows, so the XLSX markups sheet matches its summary sheets.
 */
export function markupTable(project: Project, filters?: QuantityFilters): ReportTable {
  const rows: ReportTable = [localizedHeader(MARKUP_COLUMN_KEYS)];
  const hierarchy = buildLayerHierarchy(project.layers);
  const roomFilter = filters?.room ? filters.room.toLowerCase() : "";
  for (const layer of project.layers) {
    if (filters?.layerIds && !filters.layerIds.includes(layer.id)) continue;
    for (const item of layer.items) {
      if (filters?.page && filters.page !== "all" && item.pageId !== filters.page) continue;
      if (filters?.categoryId && categoryForItem(project, item)?.id !== filters.categoryId) {
        continue;
      }
      if (
        roomFilter &&
        !(normalizeRoom(item.room ?? "") ?? "").toLowerCase().includes(roomFilter)
      ) {
        continue;
      }
      if (filters?.includeHidden !== true && !itemIsVisible(item, layer, hierarchy)) continue;
      rows.push(markupRow(project, item, layer.name));
    }
  }
  return rows;
}
