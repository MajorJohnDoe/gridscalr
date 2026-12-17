import { CLOUD_FILL_PRESETS, type CloudFillPreset } from "../../../model/cloud";
import { isMeasurementKind, layerKindForItem } from "../../../model/layers";
import { pageScale } from "../../../model/calibration";
import type {
  ArrowHeads,
  HighlightShape,
  LabelFitPosition,
  LineStyle,
  MarkupItem,
  Point,
  Project,
  RailRow,
  TextAlign,
  ToolChestTool,
} from "../../../model/types";
import type { TokenValues } from "./tokens";
import { dynamicTextForPlacement, templateHasTokens } from "./tokens";
import { canvasToolFor } from "./tool";

/**
 * Placement planning. Copy mode builds a fresh independent item from the
 * stored snapshot, translated so its anchor (first point) lands on the
 * click point, with dynamic tokens resolved to a snapshot. Properties mode
 * never builds an item here — the controller arms the matching canvas tool
 * with the stored settings as session defaults, so the normal drawing
 * flows (ghost, snapping, drag, target layer) apply unchanged.
 */

export type { ToolId } from "../../../state/store";

export interface ArmPlan {
  canvasTool: ReturnType<typeof canvasToolFor>;
  /** Session defaults and stored settings the arm applies for the canvas tool. */
  categoryId?: string | null;
  room?: string;
  countType?: string;
  countQuantity?: number;
  areaMode?: "add" | "subtract";
  areaShape?: "polygon" | "rectangle" | "ellipse";
  depth?: number;
  symbolId?: string;
  symbolSize?: number;
  symbolStatus?: "approved" | "not-approved" | "action-required" | "missing" | null;
  tag?: string;
  lineTypeId?: string;
  lineStyle?: LineStyle;
  textOffset?: Point;
  labelOffset?: Point;
  labelAnchor?: Point;
  labelSize?: number;
  labelFit?: LabelFitPosition;
  padding?: number;
  rows?: RailRow[];
  rowSpacing?: number;
  showBadges?: boolean;
  showLegend?: boolean;
  color?: string;
  strokeWidth?: number;
  fillColor?: string;
  opacity?: number;
  fontSize?: number;
  textColor?: string;
  textBold?: boolean;
  textItalic?: boolean;
  textUnderline?: boolean;
  textAlign?: TextAlign;
  arrowHeads?: ArrowHeads;
  highlightShape?: HighlightShape;
  cloudRadius?: number;
  textBoxWidth?: number;
  textBoxHeight?: number;
  textBackground?: "none" | "white";
  rotation?: number;
  stampText?: string;
  deltaText?: string;
  cloudFill?: CloudFillPreset;
}

export function armPlanFor(tool: ToolChestTool, values: TokenValues): ArmPlan {
  const payload = tool.payload ?? {};
  const plan: ArmPlan = { canvasTool: canvasToolFor(tool) };
  if (payload.categoryId) plan.categoryId = payload.categoryId;
  if (payload.room !== undefined) plan.room = payload.room;
  if (payload.countType) plan.countType = payload.countType;
  if (payload.countQuantity !== undefined) plan.countQuantity = payload.countQuantity;
  if (payload.areaMode) plan.areaMode = payload.areaMode;
  if (payload.areaShape) plan.areaShape = payload.areaShape;
  if (payload.depth !== undefined) plan.depth = payload.depth;
  if (payload.symbolId) plan.symbolId = payload.symbolId;
  if (payload.symbolSize !== undefined) plan.symbolSize = payload.symbolSize;
  if (payload.status) plan.symbolStatus = payload.status;
  if (payload.tag) plan.tag = payload.tag;
  if (payload.lineTypeId) plan.lineTypeId = payload.lineTypeId;
  if (payload.lineStyle) plan.lineStyle = payload.lineStyle;
  if (payload.textOffset) plan.textOffset = { ...payload.textOffset };
  if (payload.labelOffset) plan.labelOffset = { ...payload.labelOffset };
  if (payload.labelAnchor) plan.labelAnchor = { ...payload.labelAnchor };
  if (payload.labelSize !== undefined) plan.labelSize = payload.labelSize;
  if (payload.labelFit) plan.labelFit = payload.labelFit;
  if (payload.padding !== undefined) plan.padding = payload.padding;
  if (payload.rows) plan.rows = structuredClone(payload.rows);
  if (payload.rowSpacing !== undefined) plan.rowSpacing = payload.rowSpacing;
  if (payload.showBadges === false) plan.showBadges = false;
  if (payload.showLegend === false) plan.showLegend = false;
  if (payload.color) plan.color = payload.color;
  if (payload.strokeWidth !== undefined) plan.strokeWidth = payload.strokeWidth;
  if (payload.fillColor) plan.fillColor = payload.fillColor;
  if (payload.opacity !== undefined) plan.opacity = payload.opacity;
  if (payload.fontSize !== undefined) plan.fontSize = payload.fontSize;
  if (payload.textColor) plan.textColor = payload.textColor;
  if (payload.textBold === true) plan.textBold = true;
  if (payload.textItalic === true) plan.textItalic = true;
  if (payload.textUnderline === true) plan.textUnderline = true;
  if (payload.textAlign) plan.textAlign = payload.textAlign;
  if (payload.highlightShape) plan.highlightShape = payload.highlightShape;
  if (payload.arrowHeads) plan.arrowHeads = payload.arrowHeads;
  if (payload.cloudRadius !== undefined) plan.cloudRadius = payload.cloudRadius;
  if (payload.textBoxWidth !== undefined) plan.textBoxWidth = payload.textBoxWidth;
  if (payload.textBoxHeight !== undefined) plan.textBoxHeight = payload.textBoxHeight;
  if (payload.textBackground) plan.textBackground = payload.textBackground;
  if (payload.rotation !== undefined) plan.rotation = payload.rotation;
  const kind = payload.itemKind ?? payload.itemTemplate?.kind;
  if (kind === "cloud") {
    const fill = payload.fillColor?.toLowerCase();
    plan.cloudFill = (CLOUD_FILL_PRESETS.find((preset) => preset.color?.toLowerCase() === fill)
      ?.id ?? "none") as CloudFillPreset;
  }
  const tokenText = payload.textTemplate
    ? templateHasTokens(payload.textTemplate)
      ? dynamicTextForPlacement(payload.textTemplate, values, "").text
      : payload.textTemplate
    : payload.itemTemplate?.text;
  if (tokenText !== undefined) {
    if (kind === "delta") plan.deltaText = tokenText;
    else if (kind === "stamp" || tool.type === "stamp") plan.stampText = tokenText;
  }
  return plan;
}

export function translatedCopyPoints(tool: ToolChestTool, anchor: Point): Point[] | null {
  const template = tool.payload?.itemTemplate;
  if (!template || template.points.length === 0) return null;
  const first = template.points[0];
  const dx = anchor.x - first.x;
  const dy = anchor.y - first.y;
  return template.points.map((point) => ({ x: point.x + dx, y: point.y + dy }));
}

/** Resolves a stored category id against the receiving project, falling back to its default. */
export function resolvePlacementCategoryId(
  project: Project,
  categoryId: string,
): string | undefined {
  if (project.categories.some((category) => category.id === categoryId)) return categoryId;
  return (
    project.categories.find(
      (category) => category.id === project.settings.quantity.defaultCategoryId,
    )?.id ?? project.categories[0]?.id
  );
}

/** Resolves a stored count-type id against the receiving project, falling back to `other`. */
export function resolvePlacementCountType(project: Project, countType: string): string {
  if (project.countTypes.some((entry) => entry.id === countType)) return countType;
  if (project.countTypes.some((entry) => entry.id === "other")) return "other";
  return project.countTypes[0]?.id ?? "other";
}

/**
 * Builds the independent item a copy-mode placement inserts. Returns null
 * when the tool has no usable snapshot (properties tools place through the
 * canvas tools instead). Resolution of measurement categories/count types
 * against the receiving project happens here so a tool saved in one project
 * still places sensibly in another.
 */
export function buildPlacedCopyItem(
  project: Project,
  tool: ToolChestTool,
  anchor: Point,
  pageId: string,
  values: TokenValues,
  now: string,
  newId: string,
): MarkupItem | null {
  const template = tool.payload?.itemTemplate;
  if (!template) return null;
  const points = translatedCopyPoints(tool, anchor);
  if (!points) return null;
  const item = structuredClone(template) as MarkupItem;
  const payload = tool.payload ?? {};
  if (!item.visible) item.visible = true;
  item.locked = false;
  delete item.excludedFromTakeoff;
  item.id = newId;
  item.pageId = pageId;
  item.points = points;
  item.createdAt = now;
  item.updatedAt = now;
  if (payload.color) item.color = payload.color;
  if (payload.strokeWidth !== undefined) item.strokeWidth = payload.strokeWidth;
  if (payload.fillColor) item.fillColor = payload.fillColor;
  if (payload.opacity !== undefined) item.opacity = payload.opacity;
  if (payload.fontSize !== undefined) item.fontSize = payload.fontSize;
  if (payload.textColor) item.textColor = payload.textColor;
  if (payload.textBold === true) item.textBold = true;
  if (payload.textItalic === true) item.textItalic = true;
  if (payload.textUnderline === true) item.textUnderline = true;
  if (payload.textAlign) item.textAlign = payload.textAlign;
  if (payload.lineStyle) item.lineStyle = payload.lineStyle;
  if (payload.arrowHeads) item.arrowHeads = payload.arrowHeads;
  if (payload.highlightShape) item.highlightShape = payload.highlightShape;
  if (payload.rotation !== undefined) item.rotation = payload.rotation;
  if (payload.cloudRadius !== undefined) item.cloudRadius = payload.cloudRadius;
  if (payload.textBoxWidth !== undefined) item.textBoxWidth = payload.textBoxWidth;
  if (payload.textBoxHeight !== undefined) item.textBoxHeight = payload.textBoxHeight;
  if (payload.textBackground) item.textBackground = payload.textBackground;
  if (payload.lineTypeId) item.lineTypeId = payload.lineTypeId;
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
  if (payload.symbolId) item.symbolId = payload.symbolId;
  if (payload.symbolSize !== undefined) item.symbolSize = payload.symbolSize;
  if (payload.status) item.status = payload.status;
  if (payload.tag) item.tag = payload.tag;
  if (payload.categoryId) item.categoryId = payload.categoryId;
  if (payload.room !== undefined && isMeasurementKind(item.kind)) item.room = payload.room;
  if (payload.countType) item.countType = payload.countType;
  if (payload.countQuantity !== undefined) item.countQuantity = payload.countQuantity;
  if (payload.areaMode) item.areaMode = payload.areaMode;
  if (payload.areaShape) item.areaShape = payload.areaShape;
  if (payload.depth !== undefined) item.depth = payload.depth;
  item.scale =
    layerKindForItem(item.kind) === "measure" ? (pageScale(project, pageId) ?? null) : null;
  if (item.categoryId) {
    item.categoryId = resolvePlacementCategoryId(project, item.categoryId);
  }
  if (item.kind === "count" && item.countType) {
    item.countType = resolvePlacementCountType(project, item.countType);
  }
  const tokenTemplate =
    tool.payload?.textTemplate ?? template.dynamicText?.template ?? item.dynamicText?.template;
  if (tokenTemplate && templateHasTokens(tokenTemplate)) {
    const placed = dynamicTextForPlacement(tokenTemplate, values, now);
    item.text = placed.text;
    item.dynamicText = placed.dynamicText;
    if (item.runs && item.kind === "textbox") item.runs = [{ text: placed.text }];
  }
  return item;
}
