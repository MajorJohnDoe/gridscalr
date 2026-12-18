import type { ItemKind, LayerKind, ToolChestTool, ToolType } from "../../../model/types";
import { selectionSnapshotLayerKind } from "./selectionTool";
import type { ToolId } from "../../../state/store";

/**
 * Tool-type metadata: the badge shown on a tile, the layer kind a placement
 * targets and the canvas tool a properties-mode arm activates. Type is a
 * badge, never a rail category — sets mix types freely.
 */

export interface ToolTypeMeta {
  labelKey:
    | "toolChest.type.measure"
    | "toolChest.type.count"
    | "toolChest.type.symbol"
    | "toolChest.type.stamp"
    | "toolChest.type.text"
    | "toolChest.type.shape"
    | "toolChest.type.templateRef"
    | "toolChest.type.image"
    | "toolChest.type.svg"
    | "toolChest.type.fieldSet"
    | "toolChest.type.selection";
  badgeIcon: string;
  layerKind: LayerKind | null;
}

export const TOOL_TYPE_META: Record<ToolType, ToolTypeMeta> = {
  measure: { labelKey: "toolChest.type.measure", badgeIcon: "ruler", layerKind: "measure" },
  count: { labelKey: "toolChest.type.count", badgeIcon: "count", layerKind: "measure" },
  symbol: { labelKey: "toolChest.type.symbol", badgeIcon: "symbol", layerKind: "draw" },
  stamp: { labelKey: "toolChest.type.stamp", badgeIcon: "stamp", layerKind: "draw" },
  text: { labelKey: "toolChest.type.text", badgeIcon: "text", layerKind: "draw" },
  shape: { labelKey: "toolChest.type.shape", badgeIcon: "rect", layerKind: "draw" },
  templateRef: { labelKey: "toolChest.type.templateRef", badgeIcon: "grid", layerKind: null },
  image: { labelKey: "toolChest.type.image", badgeIcon: "image", layerKind: "draw" },
  svg: { labelKey: "toolChest.type.svg", badgeIcon: "pen", layerKind: "draw" },
  fieldSet: { labelKey: "toolChest.type.fieldSet", badgeIcon: "grid", layerKind: null },
  selection: { labelKey: "toolChest.type.selection", badgeIcon: "copy", layerKind: "draw" },
};

const MEASUREMENT_TOOL_IDS: ReadonlySet<string> = new Set([
  "length",
  "area",
  "count",
  "radius",
  "diameter",
  "arc",
  "angle",
  "slope",
  "volume",
]);

/** The canvas tool a properties-mode arm activates for this tool. */
export function canvasToolFor(tool: ToolChestTool): ToolId | null {
  const payload = tool.payload;
  const templateKind = payload?.itemKind ?? payload?.itemTemplate?.kind;
  switch (tool.type) {
    case "measure": {
      const kind = payload?.measurementKind;
      return kind && MEASUREMENT_TOOL_IDS.has(kind) ? (kind as ToolId) : "length";
    }
    case "count":
      return "count";
    case "symbol":
      return "symbol";
    case "stamp":
      return "stamp";
    case "text":
      return textKindToTool(templateKind) ?? "text";
    case "shape":
      return shapeKindToTool(templateKind) ?? "line";
    case "image":
    case "svg":
      return "image";
    case "selection":
      return "select";
    case "templateRef":
    case "fieldSet":
      return null;
  }
}

function textKindToTool(kind: ItemKind | undefined): ToolId | null {
  switch (kind) {
    case "text":
    case "textbox":
    case "cloud":
    case "callout":
    case "delta":
      return kind;
    case "length":
    case "area":
    case "count":
    case "radius":
    case "diameter":
    case "arc":
    case "angle":
    case "slope":
    case "volume":
    case "pen":
    case "line":
    case "arrow":
    case "rect":
    case "ellipse":
    case "highlight":
    case "polyline":
    case "rail":
    case "stamp":
    case "symbol":
    case "image":
    case "schedule":
    case undefined:
      return null;
  }
}

function shapeKindToTool(kind: ItemKind | undefined): ToolId | null {
  switch (kind) {
    case "pen":
    case "line":
    case "arrow":
    case "rect":
    case "ellipse":
    case "highlight":
    case "polyline":
    case "cloud":
    case "rail":
      return kind;
    case "length":
    case "area":
    case "count":
    case "radius":
    case "diameter":
    case "arc":
    case "angle":
    case "slope":
    case "volume":
    case "text":
    case "textbox":
    case "callout":
    case "stamp":
    case "delta":
    case "symbol":
    case "image":
    case "schedule":
    case undefined:
      return null;
  }
}

/** Layer kind a copy-mode placement targets (the template item's own kind). */
export function layerKindForTool(tool: ToolChestTool): LayerKind | null {
  if (tool.type === "templateRef" || tool.type === "fieldSet") return null;
  if (tool.type === "selection") {
    return (
      selectionSnapshotLayerKind(tool.payload?.selection) ?? TOOL_TYPE_META.selection.layerKind
    );
  }
  const kind = tool.payload?.itemKind ?? tool.payload?.itemTemplate?.kind;
  if (kind) {
    switch (kind) {
      case "length":
      case "area":
      case "count":
      case "radius":
      case "diameter":
      case "arc":
      case "angle":
      case "slope":
      case "volume":
        return "measure";
      case "pen":
      case "line":
      case "arrow":
      case "rect":
      case "ellipse":
      case "highlight":
      case "text":
      case "image":
      case "cloud":
      case "callout":
      case "stamp":
      case "delta":
      case "symbol":
      case "textbox":
      case "polyline":
      case "rail":
      case "schedule":
        return "draw";
    }
  }
  return TOOL_TYPE_META[tool.type].layerKind;
}
