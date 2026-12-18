import type { ContentResource, ToolChestTool } from "../../../model/types";
import type { ArmedImageState } from "./imagePlacement";
import type { ArmedSvgState } from "./svgPlacement";
import type { ToolChestSource } from "./sourceFilter";

/** Session state of one armed tool plus the overrides captured at arm time. */
export interface ArmedSelectionState {
  /** Resolved composition item resources keyed by content hash. */
  resources: Record<string, ContentResource>;
  /** Content hashes whose existing home resource could not be read. */
  invalidHashes: string[];
}

export interface ArmedTool {
  source: ToolChestSource;
  setId: string;
  tool: ToolChestTool;
  repeat: boolean;
  /** Name entered at arm time for `{user}` when no display name is stored. */
  userOverride?: string;
  /** Session values applied by arming; temporary overrides compare against this. */
  baseline?: ArmedBaseline;
  /** Effective `{user}` value when the tool was armed. */
  baselineUser?: string;
  /** Image tools: baseline defaults, temporary overrides and resource snapshot. */
  image?: ArmedImageState;
  /** SVG tools: baseline defaults, temporary overrides, artwork and resource snapshot. */
  svg?: ArmedSvgState;
  /** Selection tools: resolved item resources for legacy hashless assets. */
  selection?: ArmedSelectionState;
}

export interface ArmedBaseline {
  measureCategoryId: string | null;
  measureRoom: string;
  measureCountType: string;
  measureCountQuantity: number;
  measureAreaMode: "add" | "subtract";
  measureAreaShape: "polygon" | "rectangle" | "ellipse";
  symbolId: string;
  symbolStatus: "approved" | "not-approved" | "action-required" | "missing" | null;
  stampText: string;
  deltaText: string;
  style: {
    color: string;
    strokeWidth: number;
    fillOpacity: number;
    fontSize: number;
    shapeFill: "outline" | "filled";
    dashed: boolean;
  };
  highlightShape: "stroke" | "rectangle" | "polygon";
  arrowHeads: "end" | "both";
  lineTypeId: string;
  lineStyle: { color: string; widthPt: number; dashed: boolean };
  cloudText: boolean;
  cloudFill: string;
}
