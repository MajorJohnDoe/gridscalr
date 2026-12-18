import { CLOUD_FILL_OPACITY, cloudFillColor, type CloudFillPreset } from "../../model/cloud";
import { t } from "../../i18n";
import { formatDate } from "../../i18n/format";
import { isMeasurementKind } from "../../model/layers";
import { measurementCategory, normalizeRoom } from "../../model/categories";
import type { MarkupItem, Project } from "../../model/types";
import { store } from "../../state/store";
import { loadDisplayName } from "./io/localLibrary";
import type { ArmedBaseline, ArmedTool } from "./state";
import { state } from "./state";
import { templateNeedsUser } from "./model/tokens";
import { selectionToolUserTemplate } from "./model/selectionTool";
import { clearImageOverrides, imageOverrideKeys } from "./model/imagePlacement";
import { clearSvgOverrides, svgOverrideKeys } from "./model/svgPlacement";

/**
 * Temporary overrides while a Tool Chest tool is armed. Arming applies the
 * tool's settings as session defaults and captures them as the baseline; any
 * later context-bar change is an override for the next placement only. Reset
 * restores the baseline, and placement copies overrides onto the new item
 * without ever writing them back to the tool.
 */

export type ToolChestOverrideKey =
  | "category"
  | "room"
  | "countType"
  | "countQuantity"
  | "area"
  | "symbol"
  | "status"
  | "stampText"
  | "deltaText"
  | "style"
  | "highlightShape"
  | "arrowHeads"
  | "lineType"
  | "cloud"
  | "token"
  | "imageRotation"
  | "imageOpacity"
  | "imageMode"
  | "imageSize"
  | "svgRotation"
  | "svgOpacity"
  | "svgSize";

export function captureArmedBaseline(): ArmedBaseline {
  const ui = store.ui;
  return {
    measureCategoryId: ui.measureCategoryId,
    measureRoom: ui.measureRoom,
    measureCountType: ui.measureCountType,
    measureCountQuantity: ui.measureCountQuantity,
    measureAreaMode: ui.measureAreaMode,
    measureAreaShape: ui.measureAreaShape,
    symbolId: ui.symbolId,
    symbolStatus: ui.symbolStatus,
    stampText: ui.stampText,
    deltaText: ui.deltaText,
    style: { ...ui.style },
    highlightShape: ui.highlightShape,
    arrowHeads: ui.arrowHeads,
    lineTypeId: ui.lineTypeId,
    lineStyle: { ...ui.lineStyle },
    cloudText: ui.cloudText,
    cloudFill: ui.cloudFill,
  };
}

export function armedNeedsUser(armed: ArmedTool | null): boolean {
  if (!armed) return false;
  if (selectionToolUserTemplate(armed.tool)) return true;
  const template =
    armed.tool.payload?.textTemplate ?? armed.tool.payload?.itemTemplate?.dynamicText?.template;
  return Boolean(template && templateNeedsUser(template));
}

export function armedTokenUser(armed: ArmedTool | null): string {
  if (!armed) return "";
  return armed.userOverride ?? loadDisplayName();
}

export function setArmedTokenUser(value: string): void {
  const armed = state.armed;
  if (!armed) return;
  const saved = loadDisplayName();
  armed.userOverride = value === saved ? undefined : value;
  const template =
    armed.tool.payload?.textTemplate ??
    armed.tool.payload?.itemTemplate?.dynamicText?.template ??
    selectionToolUserTemplate(armed.tool) ??
    undefined;
  if (
    template &&
    armedNeedsUser(armed) &&
    store.ui.activeTool === "stamp" &&
    templateHasTokensForOverride(template)
  ) {
    store.setStampText(resolveForOverride(template, armed.userOverride));
  }
}

function templateHasTokensForOverride(template: string): boolean {
  return /\{([^{}]+)\}/.test(template);
}

function resolveForOverride(template: string, user: string | undefined): string {
  const now = new Date();
  return template.replace(/\{([^{}]+)\}/g, (whole, raw: string) => {
    const key = raw.trim();
    if (key === "user") return user ?? loadDisplayName();
    if (key === "date") return formatDate(now);
    if (key === "time") return formatDate(now, { hour: "2-digit", minute: "2-digit" });
    return whole;
  });
}

export function armedOverrideKeys(armed: ArmedTool | null): ToolChestOverrideKey[] {
  if (!armed?.baseline) return [];
  const b = armed.baseline;
  const ui = store.ui;
  const keys: ToolChestOverrideKey[] = [];
  if (ui.measureCategoryId !== b.measureCategoryId) keys.push("category");
  if (ui.measureRoom !== b.measureRoom) keys.push("room");
  if (ui.measureCountType !== b.measureCountType) keys.push("countType");
  if (ui.measureCountQuantity !== b.measureCountQuantity) keys.push("countQuantity");
  if (ui.measureAreaMode !== b.measureAreaMode || ui.measureAreaShape !== b.measureAreaShape) {
    keys.push("area");
  }
  if (ui.symbolId !== b.symbolId) keys.push("symbol");
  if (ui.symbolStatus !== b.symbolStatus) keys.push("status");
  if (ui.stampText !== b.stampText) keys.push("stampText");
  if (ui.deltaText !== b.deltaText) keys.push("deltaText");
  if (JSON.stringify(ui.style) !== JSON.stringify(b.style)) keys.push("style");
  if (ui.highlightShape !== b.highlightShape) keys.push("highlightShape");
  if (ui.arrowHeads !== b.arrowHeads) keys.push("arrowHeads");
  if (
    ui.lineTypeId !== b.lineTypeId ||
    ui.lineStyle.color !== b.lineStyle.color ||
    ui.lineStyle.widthPt !== b.lineStyle.widthPt ||
    ui.lineStyle.dashed !== b.lineStyle.dashed
  ) {
    keys.push("lineType");
  }
  if (ui.cloudText !== b.cloudText || ui.cloudFill !== b.cloudFill) keys.push("cloud");
  if (armedNeedsUser(armed)) {
    const baselineUser = armed.baselineUser ?? "";
    const current = armed.userOverride ?? loadDisplayName();
    if (current !== baselineUser) keys.push("token");
  }
  for (const key of imageOverrideKeys(armed)) keys.push(key);
  for (const key of svgOverrideKeys(armed)) keys.push(key);
  return keys;
}

export function hasArmedOverrides(armed: ArmedTool | null): boolean {
  return armedOverrideKeys(armed).length > 0;
}

export function resetArmedOverrides(armed: ArmedTool | null = state.armed): void {
  if (!armed?.baseline) return;
  const b = armed.baseline;
  store.setMeasureCategory(b.measureCategoryId);
  store.setMeasureRoom(b.measureRoom);
  store.setMeasureCountType(b.measureCountType);
  store.setMeasureCountQuantity(b.measureCountQuantity);
  store.setMeasureAreaMode(b.measureAreaMode);
  store.setMeasureAreaShape(b.measureAreaShape);
  store.ui.symbolId = b.symbolId;
  store.setSymbolStatus(b.symbolStatus);
  store.setStampText(b.stampText);
  store.setDeltaText(b.deltaText);
  store.setStyle({ ...b.style });
  store.setHighlightShape(b.highlightShape);
  store.setArrowHeads(b.arrowHeads);
  store.setLineType(b.lineTypeId);
  store.setLineStyle({ ...b.lineStyle });
  store.setCloudText(b.cloudText);
  store.setCloudFill(b.cloudFill as CloudFillPreset);
  clearImageOverrides(armed);
  clearSvgOverrides(armed);
  const saved = loadDisplayName();
  armed.userOverride = (armed.baselineUser ?? "") === saved ? undefined : armed.baselineUser;
}

/** Applies only temporary overrides onto a copy-mode placement item. */
export function applyArmedOverridesToItem(
  armed: ArmedTool,
  project: Project,
  item: MarkupItem,
): void {
  if (!armed.baseline) return;
  const b = armed.baseline;
  const ui = store.ui;
  if (ui.measureCategoryId !== b.measureCategoryId) {
    const category = measurementCategory(project, ui.measureCategoryId);
    if (category) item.categoryId = category.id;
  }
  if (ui.measureRoom !== b.measureRoom && isMeasurementKind(item.kind)) {
    const room = normalizeRoom(ui.measureRoom);
    if (room) item.room = room;
    else delete item.room;
  }
  if (ui.measureCountType !== b.measureCountType && item.kind === "count") {
    item.countType = project.countTypes.some((entry) => entry.id === ui.measureCountType)
      ? ui.measureCountType
      : "other";
  }
  if (ui.measureCountQuantity !== b.measureCountQuantity && item.kind === "count") {
    if (ui.measureCountQuantity > 1) item.countQuantity = ui.measureCountQuantity;
    else delete item.countQuantity;
  }
  if (ui.measureAreaMode !== b.measureAreaMode && item.kind === "area") {
    item.areaMode = ui.measureAreaMode;
  }
  if (ui.measureAreaShape !== b.measureAreaShape && item.kind === "area") {
    item.areaShape = ui.measureAreaShape;
  }
  if (ui.symbolId !== b.symbolId && item.kind === "symbol") item.symbolId = ui.symbolId;
  if (ui.symbolStatus !== b.symbolStatus && item.kind === "symbol") {
    if (ui.symbolStatus) item.status = ui.symbolStatus;
    else delete item.status;
  }
  if (ui.stampText !== b.stampText && (item.kind === "stamp" || item.kind === "delta")) {
    item.text = ui.stampText;
    if (item.dynamicText) {
      item.dynamicText = {
        ...item.dynamicText,
        resolved: ui.stampText,
        resolvedAt: item.updatedAt,
      };
    }
  }
  if (ui.deltaText !== b.deltaText && item.kind === "delta") item.text = ui.deltaText;
  if (JSON.stringify(ui.style) !== JSON.stringify(b.style)) {
    const colorChanged = ui.style.color !== b.style.color;
    if (colorChanged) item.color = ui.style.color;
    if (ui.style.strokeWidth !== b.style.strokeWidth) item.strokeWidth = ui.style.strokeWidth;
    if (ui.style.fontSize !== b.style.fontSize) item.fontSize = ui.style.fontSize;
    const shapeLike = item.kind === "rect" || item.kind === "ellipse";
    if (shapeLike) {
      if (ui.style.shapeFill !== b.style.shapeFill) {
        if (ui.style.shapeFill === "filled") {
          item.fillColor = ui.style.color;
          item.opacity = ui.style.fillOpacity;
        } else {
          delete item.fillColor;
          delete item.opacity;
        }
      } else {
        if (colorChanged && item.fillColor !== undefined) item.fillColor = ui.style.color;
        if (ui.style.fillOpacity !== b.style.fillOpacity && ui.style.shapeFill === "filled") {
          item.opacity = ui.style.fillOpacity;
        }
      }
      if (ui.style.dashed !== b.style.dashed) {
        if (ui.style.dashed) item.lineStyle = "dashed";
        else delete item.lineStyle;
      }
    }
    if (colorChanged && (item.kind === "stamp" || item.kind === "delta")) {
      item.fillColor = ui.style.color;
    }
    if (ui.style.fillOpacity !== b.style.fillOpacity) {
      if (item.kind === "stamp" || item.kind === "delta") {
        item.opacity = ui.style.fillOpacity;
      }
      const highlightShape =
        ui.highlightShape !== b.highlightShape
          ? ui.highlightShape
          : (item.highlightShape ?? ui.highlightShape);
      if (item.kind === "highlight" && highlightShape !== "stroke") {
        item.opacity = Math.max(0.18, ui.style.fillOpacity);
      }
    }
  }
  if (ui.highlightShape !== b.highlightShape && item.kind === "highlight") {
    item.highlightShape = ui.highlightShape;
  }
  if (ui.arrowHeads !== b.arrowHeads && item.kind === "arrow") {
    item.arrowHeads = ui.arrowHeads;
  }
  const lineTypeChanged = ui.lineTypeId !== b.lineTypeId;
  const lineColorChanged = ui.lineStyle.color !== b.lineStyle.color;
  const lineWidthChanged = ui.lineStyle.widthPt !== b.lineStyle.widthPt;
  const lineDashedChanged = ui.lineStyle.dashed !== b.lineStyle.dashed;
  if (
    (lineTypeChanged || lineColorChanged || lineWidthChanged || lineDashedChanged) &&
    (item.kind === "polyline" || item.kind === "line")
  ) {
    const definition = lineTypeChanged
      ? project.lineTypes.find((entry) => entry.id === ui.lineTypeId)
      : undefined;
    const styleUnchanged =
      ui.lineStyle.color === b.lineStyle.color &&
      ui.lineStyle.widthPt === b.lineStyle.widthPt &&
      ui.lineStyle.dashed === b.lineStyle.dashed;
    if (lineTypeChanged) {
      if (item.kind === "polyline") item.lineTypeId = ui.lineTypeId;
      if (definition && styleUnchanged) {
        item.color = definition.color;
        item.strokeWidth = definition.widthPt;
        if (definition.style === "dashed") item.lineStyle = "dashed";
        else delete item.lineStyle;
      } else {
        item.color = ui.lineStyle.color;
        item.strokeWidth = ui.lineStyle.widthPt;
        if (ui.lineStyle.dashed) item.lineStyle = "dashed";
        else delete item.lineStyle;
      }
    } else {
      if (lineColorChanged) item.color = ui.lineStyle.color;
      if (lineWidthChanged) item.strokeWidth = ui.lineStyle.widthPt;
      if (lineDashedChanged) {
        if (ui.lineStyle.dashed) item.lineStyle = "dashed";
        else delete item.lineStyle;
      }
    }
  }
  if (ui.cloudText !== b.cloudText && item.kind === "cloud") {
    if (ui.cloudText) {
      if (!item.text?.trim()) item.text = t("reference.revision");
    } else {
      delete item.text;
    }
  }
  if (ui.cloudFill !== b.cloudFill && item.kind === "cloud") {
    const preset = cloudFillColor(ui.cloudFill as CloudFillPreset);
    if (preset) {
      item.fillColor = preset;
      item.color = preset;
      item.opacity = CLOUD_FILL_OPACITY;
    } else {
      delete item.fillColor;
      if (item.opacity === CLOUD_FILL_OPACITY) delete item.opacity;
    }
  }
}
