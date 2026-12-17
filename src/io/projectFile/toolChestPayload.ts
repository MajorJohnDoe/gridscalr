import { canonicalColor } from "../../model/color";
import { clampLabelSize } from "../../model/label";
import { isLabelFitPosition } from "../../model/labelLayout";
import { defaultColorForItem, isMeasurementKind } from "../../model/layers";
import { dynamicTokenNames, isDynamicTokenKey, supportsDynamicText } from "../../model/toolChest";
import type {
  DynamicText,
  ItemKind,
  MarkupItem,
  ToolItemTemplate,
  ToolPayload,
} from "../../model/types";
import { ITEM_KINDS, isPoint, normalizeTextRuns } from "./shared";
import { normalizeRailRows } from "./rail";
import { normalizePhase2Payload } from "./toolChestResources";

/**
 * Schema 30 tool-payload normalization: the allow-listed style/preset
 * fields and the copy-mode item template. Split from `toolChest.ts` to
 * keep each file within budget; the rules are documented there.
 */

type Report = (code: string) => void;

const TEXT_MAX_LENGTH = 2000;

function trimmed(value: unknown, maxLength: number): string {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function validTime(value: unknown): string {
  return typeof value === "string" && !Number.isNaN(Date.parse(value))
    ? value
    : "2026-01-01T00:00:00.000Z";
}

function finiteNumber(value: unknown, min: number, max: number): number | undefined {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(min, Math.min(max, value))
    : undefined;
}

function positiveNumber(value: unknown, min: number, max: number): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? Math.max(min, Math.min(max, value))
    : undefined;
}

/** Normalizes one `dynamicText` record; only text-bearing kinds may carry one. */
export function normalizeDynamicText(
  value: unknown,
  kind: ItemKind,
  report?: Report,
): DynamicText | undefined {
  if (value === undefined) return undefined;
  if (!supportsDynamicText(kind) || typeof value !== "object" || value === null) {
    report?.("droppedDynamicText");
    return undefined;
  }
  const raw = value as Partial<DynamicText>;
  const template = typeof raw.template === "string" ? raw.template.slice(0, TEXT_MAX_LENGTH) : "";
  if (!template.trim()) {
    report?.("droppedDynamicText");
    return undefined;
  }
  if (dynamicTokenNames(template).some((name) => !isDynamicTokenKey(name))) {
    report?.("repairedDynamicText");
  }
  return {
    template,
    resolved: typeof raw.resolved === "string" ? raw.resolved.slice(0, TEXT_MAX_LENGTH) : template,
    resolvedAt: validTime(raw.resolvedAt),
  };
}

export function normalizeItemTemplate(
  value: unknown,
  report?: Report,
  options: { allowImage?: boolean } = {},
): ToolItemTemplate | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const raw = value as Partial<MarkupItem>;
  if (
    !raw.kind ||
    !ITEM_KINDS.has(raw.kind) ||
    raw.kind === "schedule" ||
    (raw.kind === "image" && options.allowImage !== true)
  ) {
    report?.("droppedToolItemTemplate");
    return undefined;
  }
  if (!Array.isArray(raw.points) || !raw.points.every(isPoint) || raw.points.length === 0) {
    report?.("droppedToolItemTemplate");
    return undefined;
  }
  const kind = raw.kind;
  const measure = isMeasurementKind(kind);
  const colorFallback =
    kind === "textbox" ? "#1a2024" : kind === "image" ? "#7aa2f7" : defaultColorForItem(kind);
  const template: ToolItemTemplate = {
    kind,
    points: raw.points.slice(0, 500).map((point) => ({ x: point.x, y: point.y })),
    color: canonicalColor(raw.color) ?? colorFallback,
    strokeWidth: finiteNumber(raw.strokeWidth, 0.1, 100) ?? 2,
  };
  const fillColor = canonicalColor(raw.fillColor);
  if (fillColor) template.fillColor = fillColor;
  const opacity = finiteNumber(raw.opacity, 0, 1);
  if (opacity !== undefined) template.opacity = opacity;
  if (typeof raw.text === "string") template.text = raw.text.slice(0, TEXT_MAX_LENGTH);
  if (typeof raw.label === "string") template.label = raw.label.slice(0, 200);
  const fontSize = finiteNumber(raw.fontSize, 0.5, 300);
  if (fontSize !== undefined) template.fontSize = fontSize;
  if (typeof raw.rotation === "number" && Number.isFinite(raw.rotation)) {
    template.rotation = ((raw.rotation % 360) + 360) % 360;
  }
  if (typeof raw.categoryId === "string" && raw.categoryId.trim()) {
    template.categoryId = raw.categoryId.trim().slice(0, 120);
  }
  if (typeof raw.room === "string" && raw.room.trim())
    template.room = raw.room.trim().slice(0, 120);
  if (raw.areaMode === "subtract") template.areaMode = "subtract";
  else if (raw.areaMode === "add") template.areaMode = "add";
  if (raw.areaShape === "rectangle" || raw.areaShape === "ellipse" || raw.areaShape === "polygon") {
    template.areaShape = raw.areaShape;
  }
  const depth = finiteNumber(raw.depth, 0.001, 1_000_000);
  if (depth !== undefined) template.depth = depth;
  if (raw.lineStyle === "dashed" || raw.lineStyle === "solid") template.lineStyle = raw.lineStyle;
  if (typeof raw.countType === "string" && raw.countType.trim()) {
    template.countType = raw.countType.trim().slice(0, 80);
  }
  const countQuantity = finiteNumber(raw.countQuantity, 1, 100000);
  if (countQuantity !== undefined) template.countQuantity = Math.round(countQuantity);
  if (typeof raw.symbolId === "string" && raw.symbolId.trim()) {
    template.symbolId = raw.symbolId.trim().slice(0, 120);
  }
  const symbolSize = finiteNumber(raw.symbolSize, 1, 1000);
  if (symbolSize !== undefined) template.symbolSize = symbolSize;
  if (
    raw.status === "approved" ||
    raw.status === "not-approved" ||
    raw.status === "action-required" ||
    raw.status === "missing"
  ) {
    template.status = raw.status;
  }
  if (typeof raw.tag === "string" && raw.tag.trim()) template.tag = raw.tag.trim().slice(0, 40);
  if (isPoint(raw.tagOffset)) template.tagOffset = { ...raw.tagOffset };
  if (
    raw.highlightShape === "rectangle" ||
    raw.highlightShape === "polygon" ||
    raw.highlightShape === "stroke"
  ) {
    template.highlightShape = raw.highlightShape;
  }
  if (raw.arrowHeads === "both" || raw.arrowHeads === "end") template.arrowHeads = raw.arrowHeads;
  const textColor = canonicalColor(raw.textColor);
  if (textColor) template.textColor = textColor;
  if (raw.textBackground === "white") template.textBackground = "white";
  if (raw.textBold === true) template.textBold = true;
  if (raw.textItalic === true) template.textItalic = true;
  if (raw.textUnderline === true) template.textUnderline = true;
  if (raw.textAlign === "left" || raw.textAlign === "center" || raw.textAlign === "right") {
    template.textAlign = raw.textAlign;
  }
  if (kind === "textbox") template.runs = normalizeTextRuns(raw.runs);
  if (kind === "cloud") {
    const cloudRadius = positiveNumber(raw.cloudRadius, 2, 40);
    if (cloudRadius !== undefined) template.cloudRadius = cloudRadius;
    if (isPoint(raw.textOffset)) template.textOffset = { ...raw.textOffset };
  }
  if (kind === "callout" || kind === "cloud") {
    const width = positiveNumber(raw.textBoxWidth, 20, 2000);
    if (width !== undefined) template.textBoxWidth = width;
    const height = positiveNumber(raw.textBoxHeight, 15, 2000);
    if (height !== undefined) template.textBoxHeight = height;
  }
  if (kind === "textbox") {
    const padding = finiteNumber(raw.padding, 0, 40);
    if (padding !== undefined) template.padding = padding;
  }
  if (kind === "polyline" && typeof raw.lineTypeId === "string" && raw.lineTypeId.trim()) {
    template.lineTypeId = raw.lineTypeId.trim().slice(0, 120);
  }
  if (kind === "rail") {
    template.rows = normalizeRailRows(raw.rows);
    const rowSpacing = finiteNumber(raw.rowSpacing, 2, 60);
    if (rowSpacing !== undefined) template.rowSpacing = rowSpacing;
    if (raw.showBadges === false) template.showBadges = false;
    if (raw.showLegend === false) template.showLegend = false;
  }
  if (measure) {
    if (isPoint(raw.labelOffset)) template.labelOffset = { ...raw.labelOffset };
    if (isPoint(raw.labelAnchor)) template.labelAnchor = { ...raw.labelAnchor };
    if (typeof raw.labelSize === "number" && Number.isFinite(raw.labelSize)) {
      template.labelSize = clampLabelSize(raw.labelSize);
    }
  }
  if (kind === "area" && isLabelFitPosition(raw.labelFit)) template.labelFit = raw.labelFit;
  template.dynamicText = normalizeDynamicText(raw.dynamicText, kind, report);
  return template;
}

export function normalizePayload(value: unknown, report?: Report): ToolPayload | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const raw = value as ToolPayload;
  const payload: ToolPayload = {};
  if (
    typeof raw.itemKind === "string" &&
    ITEM_KINDS.has(raw.itemKind as ItemKind) &&
    raw.itemKind !== "image" &&
    raw.itemKind !== "schedule"
  ) {
    payload.itemKind = raw.itemKind;
  }
  if (typeof raw.measurementKind === "string" && ITEM_KINDS.has(raw.measurementKind as ItemKind)) {
    payload.measurementKind = raw.measurementKind;
  }
  if (trimmed(raw.categoryId, 120)) payload.categoryId = trimmed(raw.categoryId, 120);
  if (trimmed(raw.room, 120)) payload.room = trimmed(raw.room, 120);
  if (raw.areaMode === "add" || raw.areaMode === "subtract") payload.areaMode = raw.areaMode;
  if (raw.areaShape === "polygon" || raw.areaShape === "rectangle" || raw.areaShape === "ellipse") {
    payload.areaShape = raw.areaShape;
  }
  const depth = finiteNumber(raw.depth, 0.001, 1_000_000);
  if (depth !== undefined) payload.depth = depth;
  if (trimmed(raw.countType, 80)) payload.countType = trimmed(raw.countType, 80);
  const countQuantity = finiteNumber(raw.countQuantity, 1, 100000);
  if (countQuantity !== undefined) payload.countQuantity = Math.round(countQuantity);
  if (trimmed(raw.symbolId, 120)) payload.symbolId = trimmed(raw.symbolId, 120);
  const symbolSize = finiteNumber(raw.symbolSize, 1, 1000);
  if (symbolSize !== undefined) payload.symbolSize = symbolSize;
  if (
    raw.status === "approved" ||
    raw.status === "not-approved" ||
    raw.status === "action-required" ||
    raw.status === "missing"
  ) {
    payload.status = raw.status;
  }
  if (trimmed(raw.tag, 40)) payload.tag = trimmed(raw.tag, 40);
  if (trimmed(raw.lineTypeId, 120)) payload.lineTypeId = trimmed(raw.lineTypeId, 120);
  const color = canonicalColor(raw.color);
  if (color) payload.color = color;
  const strokeWidth = finiteNumber(raw.strokeWidth, 0.1, 100);
  if (strokeWidth !== undefined) payload.strokeWidth = strokeWidth;
  const fillColor = canonicalColor(raw.fillColor);
  if (fillColor) payload.fillColor = fillColor;
  const opacity = finiteNumber(raw.opacity, 0, 1);
  if (opacity !== undefined) payload.opacity = opacity;
  const fontSize = finiteNumber(raw.fontSize, 0.5, 300);
  if (fontSize !== undefined) payload.fontSize = fontSize;
  const textColor = canonicalColor(raw.textColor);
  if (textColor) payload.textColor = textColor;
  if (raw.textBold === true) payload.textBold = true;
  if (raw.textItalic === true) payload.textItalic = true;
  if (raw.textUnderline === true) payload.textUnderline = true;
  if (raw.textAlign === "left" || raw.textAlign === "center" || raw.textAlign === "right") {
    payload.textAlign = raw.textAlign;
  }
  if (raw.lineStyle === "solid" || raw.lineStyle === "dashed") payload.lineStyle = raw.lineStyle;
  if (raw.arrowHeads === "end" || raw.arrowHeads === "both") payload.arrowHeads = raw.arrowHeads;
  if (
    raw.highlightShape === "stroke" ||
    raw.highlightShape === "rectangle" ||
    raw.highlightShape === "polygon"
  ) {
    payload.highlightShape = raw.highlightShape;
  }
  const cloudRadius = positiveNumber(raw.cloudRadius, 2, 40);
  if (cloudRadius !== undefined) payload.cloudRadius = cloudRadius;
  const textBoxWidth = positiveNumber(raw.textBoxWidth, 20, 2000);
  if (textBoxWidth !== undefined) payload.textBoxWidth = textBoxWidth;
  const textBoxHeight = positiveNumber(raw.textBoxHeight, 15, 2000);
  if (textBoxHeight !== undefined) payload.textBoxHeight = textBoxHeight;
  if (raw.textBackground === "white" || raw.textBackground === "none") {
    payload.textBackground = raw.textBackground;
  }
  if (isPoint(raw.textOffset)) payload.textOffset = { ...raw.textOffset };
  if (isPoint(raw.labelOffset)) payload.labelOffset = { ...raw.labelOffset };
  if (isPoint(raw.labelAnchor)) payload.labelAnchor = { ...raw.labelAnchor };
  if (typeof raw.labelSize === "number" && Number.isFinite(raw.labelSize)) {
    payload.labelSize = clampLabelSize(raw.labelSize);
  }
  if (isLabelFitPosition(raw.labelFit)) payload.labelFit = raw.labelFit;
  const padding = finiteNumber(raw.padding, 0, 40);
  if (padding !== undefined) payload.padding = padding;
  if (raw.rows !== undefined) payload.rows = normalizeRailRows(raw.rows);
  const rowSpacing = finiteNumber(raw.rowSpacing, 2, 60);
  if (rowSpacing !== undefined) payload.rowSpacing = rowSpacing;
  if (raw.showBadges === false) payload.showBadges = false;
  if (raw.showLegend === false) payload.showLegend = false;
  if (typeof raw.rotation === "number" && Number.isFinite(raw.rotation)) {
    payload.rotation = ((raw.rotation % 360) + 360) % 360;
  }
  if (typeof raw.textTemplate === "string" && raw.textTemplate.trim()) {
    payload.textTemplate = raw.textTemplate.slice(0, TEXT_MAX_LENGTH);
  }
  payload.itemTemplate = normalizeItemTemplate(raw.itemTemplate, report);
  normalizePhase2Payload(
    raw,
    payload,
    (templateRaw, templateReport, allowImage) =>
      normalizeItemTemplate(templateRaw, templateReport, { allowImage }),
    report,
  );
  return Object.keys(payload).length ? payload : undefined;
}
