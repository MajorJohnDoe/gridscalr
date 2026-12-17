import type { MarkupItem, ToolChestTool, ToolPayload, ToolType } from "../../../model/types";
import { templateHasTokens } from "./tokens";

import { imagePayloadFromItem } from "./imageTool";

/**
 * Builds a tool snapshot from a drawing item (the selection being saved).
 * Measurement and count items become properties presets (no geometry);
 * symbols and stamps keep their configured state; text and shape items keep
 * style plus, in copy mode, the exact geometry as an item template. Image
 * items become a copy-only content-addressed image tool when the caller
 * supplies the item's final-byte resource hash; placed schedules still return
 * null so the caller can explain instead of silently dropping them.
 */

export type SaveableItem = MarkupItem;

export function toolTypeForItem(item: MarkupItem): ToolType | null {
  switch (item.kind) {
    case "length":
    case "area":
    case "radius":
    case "diameter":
    case "arc":
    case "angle":
    case "slope":
    case "volume":
      return "measure";
    case "count":
      return "count";
    case "symbol":
      return "symbol";
    case "stamp":
      return "stamp";
    case "text":
    case "textbox":
    case "callout":
    case "cloud":
    case "delta":
      return "text";
    case "pen":
    case "line":
    case "arrow":
    case "rect":
    case "ellipse":
    case "highlight":
    case "polyline":
    case "rail":
      return "shape";
    case "image":
      return "image";
    case "schedule":
      return null; // Live tables are not tool material
  }
}

function styleOf(item: MarkupItem): ToolPayload {
  const payload: ToolPayload = {};
  if (item.color) payload.color = item.color;
  if (item.strokeWidth) payload.strokeWidth = item.strokeWidth;
  if (item.fillColor) payload.fillColor = item.fillColor;
  if (item.opacity !== undefined) payload.opacity = item.opacity;
  if (item.fontSize !== undefined) payload.fontSize = item.fontSize;
  if (item.textColor) payload.textColor = item.textColor;
  if (item.textBold) payload.textBold = true;
  if (item.textItalic) payload.textItalic = true;
  if (item.textUnderline) payload.textUnderline = true;
  if (item.textAlign) payload.textAlign = item.textAlign;
  if (item.lineStyle) payload.lineStyle = item.lineStyle;
  if (item.arrowHeads) payload.arrowHeads = item.arrowHeads;
  if (item.highlightShape) payload.highlightShape = item.highlightShape;
  if (item.rotation) payload.rotation = item.rotation;
  return payload;
}

/** Strips an item to its reusable snapshot (no identity, page or timestamps). */
export function itemTemplateOf(item: MarkupItem) {
  const {
    id: _id,
    pageId: _pageId,
    createdAt: _createdAt,
    updatedAt: _updatedAt,
    scale: _scale,
    custom: _custom,
    spaceId: _spaceId,
    image: _image,
    scheduleId: _scheduleId,
    excludedFromTakeoff: _excludedFromTakeoff,
    ...rest
  } = structuredClone(item);
  return rest;
}

export interface BuildToolOptions {
  id: string;
  name: string;
  mode: "properties" | "copy";
  now: string;
  /** Canonical token template overriding the item's plain text (stamp/text). */
  textTemplate?: string;
  /** Final-byte content reference for an image item; required for image tools. */
  imageResource?: { assetHash: string; assetKind: "png" | "jpeg" };
}

export function buildToolFromItem(
  item: MarkupItem,
  options: BuildToolOptions,
): ToolChestTool | null {
  const type = toolTypeForItem(item);
  if (!type) return null;
  if (type === "image") {
    if (options.mode !== "copy" || !options.imageResource) return null;
    const payload = imagePayloadFromItem(item, {
      sha256: options.imageResource.assetHash,
      kind: options.imageResource.assetKind,
    });
    if (!payload) return null;
    return {
      id: options.id,
      name: options.name,
      type: "image",
      mode: "copy",
      payload,
      tags: [],
      favorite: false,
      createdAt: options.now,
      updatedAt: options.now,
    };
  }
  const payload: ToolPayload = { ...styleOf(item), itemKind: item.kind };
  if (type === "measure") {
    payload.measurementKind = item.kind;
    if (item.categoryId) payload.categoryId = item.categoryId;
    if (item.room) payload.room = item.room;
    if (item.areaMode) payload.areaMode = item.areaMode;
    if (item.areaShape) payload.areaShape = item.areaShape;
    if (item.depth !== undefined) payload.depth = item.depth;
  } else if (type === "count") {
    if (item.countType) payload.countType = item.countType;
    if (item.categoryId) payload.categoryId = item.categoryId;
    if (item.room) payload.room = item.room;
    payload.countQuantity = item.countQuantity ?? 1;
  } else if (type === "symbol") {
    if (item.symbolId) payload.symbolId = item.symbolId;
    if (item.symbolSize !== undefined) payload.symbolSize = item.symbolSize;
    if (item.status) payload.status = item.status;
    if (item.tag) payload.tag = item.tag;
  }
  if (item.lineTypeId) payload.lineTypeId = item.lineTypeId;
  if (item.cloudRadius !== undefined) payload.cloudRadius = item.cloudRadius;
  if (item.textBoxWidth !== undefined) payload.textBoxWidth = item.textBoxWidth;
  if (item.textBoxHeight !== undefined) payload.textBoxHeight = item.textBoxHeight;
  if (item.textBackground) payload.textBackground = item.textBackground;
  if (item.textOffset) payload.textOffset = { ...item.textOffset };
  if (item.labelOffset) payload.labelOffset = { ...item.labelOffset };
  if (item.labelAnchor) payload.labelAnchor = { ...item.labelAnchor };
  if (item.labelSize !== undefined) payload.labelSize = item.labelSize;
  if (item.labelFit) payload.labelFit = item.labelFit;
  if (item.padding !== undefined) payload.padding = item.padding;
  if (item.rows) payload.rows = structuredClone(item.rows);
  if (item.rowSpacing !== undefined) payload.rowSpacing = item.rowSpacing;
  if (item.showBadges === false) payload.showBadges = false;
  if (item.showLegend === false) payload.showLegend = false;

  const plainStampText =
    item.text && (item.kind === "stamp" || item.kind === "delta") ? item.text : undefined;
  const templateText =
    options.textTemplate ??
    item.dynamicText?.template ??
    (item.text && templateHasTokens(item.text) ? item.text : undefined) ??
    plainStampText;
  if (templateText && (type === "stamp" || type === "text")) {
    payload.textTemplate = templateText;
  }

  const tool: ToolChestTool = {
    id: options.id,
    name: options.name,
    type,
    mode: options.mode,
    tags: [],
    favorite: false,
    createdAt: options.now,
    updatedAt: options.now,
  };
  if (options.mode === "copy") {
    payload.itemTemplate = itemTemplateOf(item);
    // A copy template may itself carry dynamic text; keep the template on
    // the payload too so placement can re-resolve fresh values.
    if (itemTemplateOf(item).dynamicText && !payload.textTemplate) {
      payload.textTemplate = item.dynamicText?.template;
    }
  }
  tool.payload = payload;
  return tool;
}
