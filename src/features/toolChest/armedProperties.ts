import type { ItemKind, MarkupItem, ToolPayload } from "../../model/types";
import { store } from "../../state/store";
import type { DrawStyle } from "../../state/types";
import { resolvePlacementCategoryId, resolvePlacementCountType, type ArmPlan } from "./model/place";
import { canvasToolFor } from "./model/tool";
import { state } from "./state";

/**
 * Applies a properties-mode tool's stored settings as session defaults and
 * patches the non-session settings (rotation, tag, label/box configuration)
 * onto the item the armed canvas tool creates. Copy-mode tools keep their
 * snapshot and existing baseline behavior.
 */

export function applyArmPlan(plan: ArmPlan, propertiesMode: boolean): void {
  const project = store.project;
  if (plan.categoryId) {
    // A tool saved in another project may carry a dangling category id; place
    // it under the receiving project's default instead of leaving stale state.
    const categoryId = project
      ? resolvePlacementCategoryId(project, plan.categoryId)
      : plan.categoryId;
    store.setMeasureCategory(categoryId ?? null);
  }
  if (plan.room !== undefined) store.setMeasureRoom(plan.room);
  if (plan.countType) {
    store.setMeasureCountType(
      project ? resolvePlacementCountType(project, plan.countType) : plan.countType,
    );
  }
  if (plan.countQuantity !== undefined) store.setMeasureCountQuantity(plan.countQuantity);
  if (plan.areaMode) store.setMeasureAreaMode(plan.areaMode);
  if (plan.areaShape) store.setMeasureAreaShape(plan.areaShape);
  if (plan.symbolId && plan.canvasTool === "symbol") store.selectSymbol(plan.symbolId);
  if (plan.symbolStatus !== undefined) store.setSymbolStatus(plan.symbolStatus);
  if (plan.stampText) store.setStampText(plan.stampText);
  if (propertiesMode && plan.deltaText !== undefined) store.setDeltaText(plan.deltaText);
  if (propertiesMode && plan.lineTypeId) store.setLineType(plan.lineTypeId);

  const canvasTool = plan.canvasTool;
  const stylePatch: Partial<DrawStyle> = {};
  if (plan.color) stylePatch.color = plan.color;
  if (plan.strokeWidth !== undefined) stylePatch.strokeWidth = plan.strokeWidth;
  if (plan.fontSize !== undefined) stylePatch.fontSize = plan.fontSize;
  if (propertiesMode) {
    if ((canvasTool === "stamp" || canvasTool === "delta") && plan.fillColor) {
      stylePatch.color = plan.fillColor;
    }
    if (canvasTool === "rect" || canvasTool === "ellipse") {
      stylePatch.shapeFill = plan.fillColor ? "filled" : "outline";
      stylePatch.dashed = plan.lineStyle === "dashed";
    }
    if (plan.opacity !== undefined) stylePatch.fillOpacity = plan.opacity;
  }
  if (Object.keys(stylePatch).length) store.setStyle(stylePatch);
  if (plan.highlightShape) store.setHighlightShape(plan.highlightShape);
  if (plan.arrowHeads) store.setArrowHeads(plan.arrowHeads);

  if (propertiesMode) {
    if (plan.cloudFill) store.setCloudFill(plan.cloudFill);
    if (canvasTool === "line" || canvasTool === "polyline") {
      const patch: { color?: string; widthPt?: number; dashed?: boolean } = {
        dashed: plan.lineStyle === "dashed",
      };
      if (plan.color) patch.color = plan.color;
      if (plan.strokeWidth !== undefined) patch.widthPt = plan.strokeWidth;
      store.setLineStyle(patch);
    }
  }
}

/** The stored payload of an armed properties tool that matches `kind`, or null. */
export function armedPropertiesFor(kind: ItemKind): ToolPayload | null {
  const armed = state.armed;
  if (!armed || armed.tool.mode !== "properties") return null;
  const payload = armed.tool.payload;
  if (!payload) return null;
  const toolKind: string | null =
    payload.itemKind ??
    payload.measurementKind ??
    payload.itemTemplate?.kind ??
    canvasToolFor(armed.tool);
  return toolKind === kind ? payload : null;
}

/** Applies stored non-session properties to a newly created item before insert. */
export function applyArmedPropertiesToItem(item: MarkupItem): void {
  const payload = armedPropertiesFor(item.kind);
  if (!payload) return;
  if (payload.rotation !== undefined) item.rotation = payload.rotation;
  if (payload.color) item.color = payload.color;
  if (payload.strokeWidth !== undefined) item.strokeWidth = payload.strokeWidth;
  if (payload.fillColor) item.fillColor = payload.fillColor;
  if (payload.opacity !== undefined) item.opacity = payload.opacity;
  if (payload.lineStyle === "dashed") item.lineStyle = "dashed";
  else if (payload.lineStyle === "solid") delete item.lineStyle;
  if (payload.textColor) item.textColor = payload.textColor;
  if (payload.textBold === true) item.textBold = true;
  if (payload.textItalic === true) item.textItalic = true;
  if (payload.textUnderline === true) item.textUnderline = true;
  if (payload.textAlign) item.textAlign = payload.textAlign;
  if (payload.cloudRadius !== undefined) item.cloudRadius = payload.cloudRadius;
  if (payload.textBoxWidth !== undefined) item.textBoxWidth = payload.textBoxWidth;
  if (payload.textBoxHeight !== undefined) item.textBoxHeight = payload.textBoxHeight;
  if (payload.textBackground) item.textBackground = payload.textBackground;
  if (payload.textOffset) item.textOffset = { ...payload.textOffset };
  if (payload.labelOffset) item.labelOffset = { ...payload.labelOffset };
  if (payload.labelAnchor) item.labelAnchor = { ...payload.labelAnchor };
  if (payload.labelSize !== undefined) item.labelSize = payload.labelSize;
  if (payload.labelFit) item.labelFit = payload.labelFit;
  if (payload.padding !== undefined) item.padding = payload.padding;
  if (payload.rows) item.rows = structuredClone(payload.rows);
  if (payload.rowSpacing !== undefined) item.rowSpacing = payload.rowSpacing;
  if (payload.showBadges === false) item.showBadges = false;
  if (payload.showLegend === false) item.showLegend = false;
  if (payload.depth !== undefined) item.depth = payload.depth;
  if (payload.symbolSize !== undefined) item.symbolSize = payload.symbolSize;
  if (payload.tag) item.tag = payload.tag;
}
