import type { AssetKind } from "./assets";
import type { CustomValue, FieldDefinition, FieldSet } from "./driftTypes";
import type {
  AreaMode,
  AreaShape,
  ArrowHeads,
  HighlightShape,
  ImageMode,
  InspectionStatus,
  ItemKind,
  LabelFitPosition,
  LineStyle,
  MarkupItem,
  Point,
  RailRow,
  TextAlign,
} from "./types";

/**
 * Schema 30 shared types for Verktygslådan (Tool Chest): the project's own
 * tool sets, the tools inside them and the optional dynamic-text record on
 * text-bearing items. These types live in the model layer because the
 * project file (`types.ts` via `Project.toolChest`), the normalizer in
 * `src/io/projectFile/`, the integrity validator and the
 * `src/features/toolChest/` feature all need one vocabulary — and ADR 0013
 * forbids model/io code from importing a feature. The feature's pure model
 * re-exports and extends these; it never defines a second shape.
 *
 * A tool is a value snapshot (a recipe), never a live link: placing it
 * creates an independent item, and copied sets are independent deep copies
 * whose only trace of origin is the optional `copiedFrom` provenance.
 * Phase 1 has no image or SVG tools; those types arrive in Phase 2.
 */

export type ToolChestStore = "project" | "local";

export type ToolType =
  | "measure"
  | "count"
  | "symbol"
  | "stamp"
  | "text"
  | "shape"
  | "templateRef"
  | "image"
  | "svg"
  | "fieldSet"
  | "selection";

/** Properties reuses style/settings; copy places the stored snapshot; apply runs a template. */
export type ToolMode = "properties" | "copy" | "apply";

export const TOOL_TYPES: readonly ToolType[] = [
  "measure",
  "count",
  "symbol",
  "stamp",
  "text",
  "shape",
  "templateRef",
  "image",
  "svg",
  "fieldSet",
  "selection",
];

/** Schema 31 tool types; a pre-31 file carrying one is counted and ignored. */
export const PHASE2_TOOL_TYPES: readonly ToolType[] = ["image", "svg", "fieldSet", "selection"];

/** Types defined by a content-addressed `assetHash` reference. */
export const RESOURCE_TOOL_TYPES: readonly ToolType[] = ["image", "svg"];

export function isPhase2ToolType(value: unknown): boolean {
  return typeof value === "string" && (PHASE2_TOOL_TYPES as readonly string[]).includes(value);
}

export function isResourceToolType(value: unknown): boolean {
  return typeof value === "string" && (RESOURCE_TOOL_TYPES as readonly string[]).includes(value);
}

export const TOOL_MODES: readonly ToolMode[] = ["properties", "copy", "apply"];

/** Closed catalogue of set icons. Unknown ids fall back to the default. */
export const TOOL_SET_ICONS: readonly string[] = [
  "toolbox",
  "star",
  "wrench",
  "briefcase",
  "ruler",
  "count",
  "symbol",
  "stamp",
  "text",
  "folder",
  "layers",
  "target",
];

export const DEFAULT_TOOL_SET_ICON = "toolbox";

/** Closed palette for an optional set colour. Invalid values are dropped, never black. */
export const TOOL_SET_COLORS: readonly string[] = [
  "#e30613",
  "#f2a93b",
  "#2f9e44",
  "#1971c2",
  "#7048e8",
  "#e64980",
  "#0ca678",
  "#f76707",
];

export const TOOL_SET_NAME_MAX_LENGTH = 80;
export const TOOL_NAME_MAX_LENGTH = 120;
export const TOOL_SET_TAG_MAX_LENGTH = 32;
export const TOOL_SET_MAX_SETS = 200;
export const TOOL_SET_MAX_TOOLS = 500;
export const TOOL_SET_MAX_TAGS = 12;
/** Schema 34: ordered subgroups inside one set. */
export const TOOL_SET_MAX_GROUPS = 50;
export const TOOL_GROUP_NAME_MAX_LENGTH = TOOL_SET_NAME_MAX_LENGTH;
export const TOOL_GROUP_ID_MAX_LENGTH = 120;

/** Canonical dynamic-token keys stored in templates; UI names are localized. */
export type DynamicTokenKey = "user" | "date" | "time";

export const DYNAMIC_TOKEN_KEYS: readonly DynamicTokenKey[] = ["user", "date", "time"];

/** Item kinds that may carry a `dynamicText` record (schema 30). */
export const DYNAMIC_TEXT_KINDS: readonly ItemKind[] = [
  "text",
  "textbox",
  "callout",
  "cloud",
  "stamp",
  "delta",
];

export function isToolType(value: unknown): value is ToolType {
  return typeof value === "string" && (TOOL_TYPES as readonly string[]).includes(value);
}

export function isToolMode(value: unknown): value is ToolMode {
  return typeof value === "string" && (TOOL_MODES as readonly string[]).includes(value);
}

export function isToolSetIcon(value: unknown): value is string {
  return typeof value === "string" && TOOL_SET_ICONS.includes(value);
}

export function isToolSetColor(value: unknown): value is string {
  return typeof value === "string" && TOOL_SET_COLORS.includes(value);
}

export function isDynamicTokenKey(value: unknown): value is DynamicTokenKey {
  return typeof value === "string" && (DYNAMIC_TOKEN_KEYS as readonly string[]).includes(value);
}

export function supportsDynamicText(kind: ItemKind): boolean {
  return DYNAMIC_TEXT_KINDS.includes(kind);
}

/** Every `{token}` occurrence in a stored template; names are the raw inner text. */
export function dynamicTokenNames(template: string): string[] {
  return [...template.matchAll(/\{([^{}]+)\}/g)].map((match) => match[1].trim());
}

/** True when the template carries at least one known canonical token. */
export function hasDynamicTokens(template: string): boolean {
  return dynamicTokenNames(template).some(isDynamicTokenKey);
}

/**
 * Schema 30: the remembered token template behind a resolved text snapshot.
 * `text` on the item remains the visible source of truth; rendering and
 * export read only that snapshot, never this record.
 */
export interface DynamicText {
  /** Canonical token template, for example `"Granskad av {user} · {date}"`. */
  template: string;
  /** The value resolved at placement (or at the last explicit refresh). */
  resolved: string;
  /** ISO timestamp of the last resolution. */
  resolvedAt: string;
}

/** Provenance only: a copy never keeps a live link to its origin. */
export interface ToolSetCopiedFrom {
  store: ToolChestStore;
  setId: string;
  revision: number;
  /** Export timestamp of a `.gridscalr-tools` file, when the copy came from one. */
  exportedAt?: string;
}

/** A takeoff-template reference: id + owner only, never a snapshot copy. */
export interface ToolTemplateRef {
  owner: "project" | "local" | "factory";
  templateId: string;
}

/**
 * A stored item snapshot for copy-mode tools, minus identity and placement
 * bookkeeping. Points keep the geometry relative to the original anchor
 * (the first point); placement translates them to the click point.
 */
export type ToolItemTemplate = Omit<MarkupItem, "id" | "pageId" | "createdAt" | "updatedAt">;

/** Schema 31: one composition item; image items carry a content-addressed resource. */
export type ToolSelectionItem = ToolItemTemplate & {
  assetHash?: string;
  assetKind?: AssetKind;
};

/**
 * Schema 31: by-value snapshot for a field-set tool (Phase 2D applies it).
 * It stores definitions, sets and default values, never live project links.
 */
export interface ToolFieldSetSnapshot {
  version: 1;
  name: string;
  fieldDefinitions: FieldDefinition[];
  fieldSets: FieldSet[];
  defaults: Record<string, CustomValue>;
}

/** Schema 31: composition snapshot for a selection tool (always copy mode). */
export interface ToolSelectionSnapshot {
  version: 1;
  anchor: Point;
  items: ToolSelectionItem[];
}

/** Stored intent for one tool. Every field is optional except what its type requires. */
export interface ToolPayload {
  /**
   * The underlying item/canvas kind a properties tool arms without storing
   * geometry (schema 30 payload field, additive and optional).
   */
  itemKind?: ItemKind;
  /** Measure tools: which measurement kind the properties arm uses. */
  measurementKind?: ItemKind;
  /** Measure/count tools: category id in the owning project, when known. */
  categoryId?: string;
  /** Measure/count tools: sticky room text. */
  room?: string;
  areaMode?: AreaMode;
  areaShape?: AreaShape;
  /** Volume tools: default depth in the project length unit. */
  depth?: number;
  /** Count tools. */
  countType?: string;
  countQuantity?: number;
  /** Symbol tools. */
  symbolId?: string;
  symbolSize?: number;
  status?: InspectionStatus;
  tag?: string;
  /** Line type for polyline tools. */
  lineTypeId?: string;
  /** Cloud/callout/text box/measurement/rail configuration shared with the snapshot. */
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
  // Style shared by every type.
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
  lineStyle?: LineStyle;
  arrowHeads?: ArrowHeads;
  highlightShape?: HighlightShape;
  cloudRadius?: number;
  textBoxWidth?: number;
  textBoxHeight?: number;
  textBackground?: "none" | "white";
  rotation?: number;
  /**
   * Canonical token template for text/stamp tools (schema 30), for example
   * `"Godkänd av {user} {date}"`. At placement it resolves into the
   * snapshot's `text` (and its `dynamicText` record); the template itself
   * stays on the tool so the next placement resolves fresh values.
   */
  textTemplate?: string;
  /** Copy-mode tools: the exact item snapshot to translate into place. */
  itemTemplate?: ToolItemTemplate;
  /** Schema 31: content-addressed resource reference for image and SVG tools. */
  assetHash?: string;
  /** Schema 31/33: `png`, `jpeg`, `svg` or `rawSvg`, matching the referenced resource. */
  assetKind?: AssetKind;
  /** Schema 31: default placed width/height in PDF points. */
  widthPt?: number;
  heightPt?: number;
  /** Schema 31: image decal draw mode. */
  imageMode?: ImageMode;
  /** Schema 31: field-set tool snapshot. */
  fieldSet?: ToolFieldSetSnapshot;
  /** Schema 31: composition snapshot for a selection tool. */
  selection?: ToolSelectionSnapshot;
}

/**
 * Schema 34: one ordered subgroup inside a tool set. `order` is lower first;
 * the stored array order breaks ties, and structural edits compact it to
 * `0..n-1`. A group belongs to exactly one set — its id is not a global key.
 */
export interface ToolGroup {
  /** Stable id, unique inside its set. Never reused for another group. */
  id: string;
  name: string;
  /** Display order inside the set; lower first. */
  order: number;
}

export interface ToolChestTool {
  /** Stable id. Never reused inside its set. */
  id: string;
  name: string;
  type: ToolType;
  mode: ToolMode;
  /**
   * Schema 34 optional subgroup id inside this tool's own set. Missing means
   * ungrouped ("Utan underkategori"). An unknown id is preserved and reported,
   * never remapped or dropped.
   */
  groupId?: string;
  payload?: ToolPayload;
  /** Only for `type: "templateRef"` (mode `apply`); stores no snapshot. */
  templateRef?: ToolTemplateRef;
  tags: string[];
  favorite: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ToolSet {
  /** Stable id. Never reused inside its home. */
  id: string;
  name: string;
  /** Icon id from `TOOL_SET_ICONS`. */
  icon: string;
  /** Optional colour from `TOOL_SET_COLORS`. */
  color?: string;
  tags: string[];
  description?: string;
  favorite: boolean;
  /** Display order in the set rail; lower first. */
  order: number;
  /** Bumped by every explicit change to the set or its tools. */
  revision: number;
  /**
   * Schema 34 optional ordered subgroups inside this set. Absent is the
   * canonical "no subgroups" form (empty arrays are not stored).
   */
  groups?: ToolGroup[];
  /** Provenance of a copy; absent on originals. Never a live link. */
  copiedFrom?: ToolSetCopiedFrom;
  updatedAt: string;
  tools: ToolChestTool[];
}

export interface ToolChest {
  version: 1;
  sets: ToolSet[];
}

/** The canonical empty chest; normalization omits the field instead of storing it. */
export const EMPTY_TOOL_CHEST: ToolChest = { version: 1, sets: [] };

/**
 * Appends a template-reference tool to an existing set, bumping the set
 * revision and timestamp. The reference stores id + owner only, never a
 * snapshot copy; callers own the surrounding undo step or local write.
 */
export function appendTemplateRefTool(
  set: ToolSet,
  ref: ToolTemplateRef,
  toolName: string,
  toolId: string,
  now: string,
): ToolChestTool {
  const tool: ToolChestTool = {
    id: toolId,
    name: toolName,
    type: "templateRef",
    mode: "apply",
    templateRef: { owner: ref.owner, templateId: ref.templateId },
    tags: [],
    favorite: false,
    createdAt: now,
    updatedAt: now,
  };
  set.tools.push(tool);
  set.revision += 1;
  set.updatedAt = now;
  return tool;
}

/** Anchor point of an item template: its first point. */
export function toolTemplateAnchor(template: ToolItemTemplate): Point {
  return template.points[0] ?? { x: 0, y: 0 };
}
