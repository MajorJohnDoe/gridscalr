import { layerKindForItem } from "../../../model/layers";
import { pageScale } from "../../../model/calibration";
import type { MarkupItem, Point, Project, ToolChestTool } from "../../../model/types";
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
  /** Session defaults the arm applies before activating the canvas tool. */
  categoryId?: string | null;
  room?: string;
  countType?: string;
  countQuantity?: number;
  areaMode?: "add" | "subtract";
  areaShape?: "polygon" | "rectangle" | "ellipse";
  symbolId?: string;
  symbolStatus?: "approved" | "not-approved" | "action-required" | "missing" | null;
  stampText?: string;
  color?: string;
  strokeWidth?: number;
  fontSize?: number;
  highlightShape?: "stroke" | "rectangle" | "polygon";
  arrowHeads?: "end" | "both";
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
  if (payload.symbolId) plan.symbolId = payload.symbolId;
  if (payload.status) plan.symbolStatus = payload.status;
  if (payload.color) plan.color = payload.color;
  if (payload.strokeWidth !== undefined) plan.strokeWidth = payload.strokeWidth;
  if (payload.fontSize !== undefined) plan.fontSize = payload.fontSize;
  if (payload.highlightShape) plan.highlightShape = payload.highlightShape;
  if (payload.arrowHeads) plan.arrowHeads = payload.arrowHeads;
  if (payload.textTemplate) {
    plan.stampText = templateHasTokens(payload.textTemplate)
      ? dynamicTextForPlacement(payload.textTemplate, values, "").text
      : payload.textTemplate;
  } else if (payload.itemTemplate?.text && tool.type === "stamp") {
    plan.stampText = payload.itemTemplate.text;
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
  item.id = newId;
  item.pageId = pageId;
  item.points = points;
  item.createdAt = now;
  item.updatedAt = now;
  item.visible = true;
  item.locked = false;
  item.scale =
    layerKindForItem(item.kind) === "measure" ? (pageScale(project, pageId) ?? null) : null;
  if (item.categoryId && !project.categories.some((c) => c.id === item.categoryId)) {
    item.categoryId =
      project.categories.find((c) => c.id === project.settings.quantity.defaultCategoryId)?.id ??
      project.categories[0]?.id;
  }
  if (
    item.kind === "count" &&
    item.countType &&
    !project.countTypes.some((c) => c.id === item.countType)
  ) {
    item.countType = "other";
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
