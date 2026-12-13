import type {
  CustomValue,
  FieldDefinition,
  FieldSet,
  ScheduleDefinition,
  Space,
  SummarySettings,
  TakeoffTemplate,
} from "./driftTypes";

export type {
  CustomValue,
  FieldAppliesTo,
  FieldDefinition,
  FieldOption,
  FieldScope,
  FieldSet,
  FieldType,
  FieldValidation,
  ScheduleColumn,
  ScheduleColumnFormat,
  ScheduleCustomFilter,
  ScheduleCustomFilterOp,
  ScheduleDefinition,
  ScheduleFieldRef,
  ScheduleFilter,
  ScheduleRowMode,
  ScheduleSort,
  ScheduleSource,
  ScheduleTotal,
  ScheduleTotalOp,
  Space,
  SpaceAreaMode,
  SpaceKind,
  SummaryCard,
  SummaryCardId,
  SummarySettings,
  TakeoffTemplate,
  TakeoffTemplateSnapshot,
} from "./driftTypes";

/** Schema 29 supersedes the frozen schema 28 format; a later bump needs a deterministic migration from 29. */
export const SCHEMA_VERSION = 29 as const;

/**
 * How a source drawing is stored. `reference` points at the original file.
 * `managed` points at a copy inside the project's drawings folder.
 */
export type DocumentStorageMode = "reference" | "managed";

/** Stable page identity. Display page numbers are derived from the page order. */
export type PageId = string;

export type LengthUnit = "mm" | "cm" | "m" | "in" | "ft" | "yd";
export type AreaUnit = "mm2" | "cm2" | "m2" | "in2" | "ft2" | "yd2";
export type LayerKind = "measure" | "draw";

export type MeasurementKind =
  "length" | "area" | "count" | "radius" | "diameter" | "arc" | "angle" | "slope" | "volume";
export type CountType = string;
export type CountGlyph = "door" | "window" | "radiator" | "fixture" | "other";
export type SignSymbolCategory = "fire" | "egress" | "hvac" | "electrical" | "building" | "waste";

/** Categories shared by the facility signs and the schematic equipment sets. */
export type SchematicSymbolCategory =
  | "instrument"
  | "valve"
  | "pump"
  | "exchanger"
  | "ventilation"
  | "heating"
  | "district-heating"
  | "cooling"
  | "domestic-water"
  | "control"
  | "general";

export type SymbolCategory = SignSymbolCategory | SchematicSymbolCategory;
export type SymbolSet = "sign" | "schematic";
export type InspectionStatus = "approved" | "not-approved" | "action-required" | "missing";
export type AreaMode = "add" | "subtract";
/** Polygon is the original click-by-click area. Rectangle and ellipse use two opposite points. */
export type AreaShape = "polygon" | "rectangle" | "ellipse";
export type HighlightShape = "stroke" | "rectangle" | "polygon";
export type ArrowHeads = "end" | "both";
export type TextAlign = "left" | "center" | "right";
/** Where an area label is locked inside its measured area. */
export type LabelFitPosition = "center" | "top-left" | "top-right" | "bottom-right" | "bottom-left";
/** Stroke pattern for measurement and drawing lines. Missing means solid. */
export type LineStyle = "solid" | "dashed";
export type DrawingKind =
  | "pen"
  | "line"
  | "arrow"
  | "rect"
  | "ellipse"
  | "highlight"
  | "text"
  | "image"
  | "cloud"
  | "callout"
  | "stamp"
  | "delta"
  | "symbol"
  | "textbox"
  | "polyline"
  | "rail"
  | "schedule";
export type ItemKind = MeasurementKind | DrawingKind;

/** Background images sit above the PDF and below every markup. Annotation images follow layer order. */
export type ImageMode = "background" | "annotation";

export interface ImageAsset {
  id: string;
  name: string;
  mime: "image/png" | "image/jpeg";
  /** Natural pixel size after any downscaling. */
  width: number;
  height: number;
  /** Encoded byte size of the embedded image. */
  byteSize: number;
  /** data:image/png;base64,... or data:image/jpeg;base64,... */
  data: string;
}

export interface ImageRef {
  assetId: string;
  mode: ImageMode;
}

export interface Point {
  x: number;
  y: number;
}

/** One count type available in the project. Order is display order. */
export interface CountTypeDef {
  /** Stable id stored on count items. Never reused. */
  id: CountType;
  /** Editable display name, unique per project, case-insensitive. */
  label: string;
  /** One of the built-in count glyphs. */
  glyph: CountGlyph;
  /** Schema 28: optional role used by the summary cards. Never inferred. */
  summaryRole?: CountSummaryRole;
}

export type CountSummaryRole = "door" | "window" | "fixture" | "other";

/** Reusable count settings: type, category, room and default pieces. */
export interface CountPreset {
  id: string;
  countType: CountType;
  categoryId: string;
  room: string;
  quantity: number;
}

export interface ScaleSnapshot {
  /** PDF points that represent one metre in the real world. */
  pointsPerMeter: number;
  sourceUnit: LengthUnit;
}

export interface ReferenceCalibration {
  id: string;
  /** Older project files omit this and are normalized to "reference". */
  source?: "reference";
  p1: Point;
  p2: Point;
  knownLength: number;
  unit: LengthUnit;
  pointsPerMeter: number;
  createdAt: string;
}

export interface ManualCalibration {
  id: string;
  source: "manual";
  /** The N in a 1:N drawing scale. */
  ratio: number;
  pointsPerMeter: number;
  createdAt: string;
}

export type Calibration = ReferenceCalibration | ManualCalibration;

/** One formatted range inside a text box. Missing fields fall back to the box style. */
export interface TextRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  /** Absolute size in PDF points. Missing uses the box size. */
  size?: number;
  /** Text colour. Missing uses the box text colour. */
  color?: string;
}

export interface MarkupItem {
  id: string;
  /** Stable project page. Never a display page number. */
  pageId: PageId;
  kind: ItemKind;
  points: Point[];
  color: string;
  strokeWidth: number;
  /**
   * Fill colour for filled shapes, clouds and schedules; for schematic symbols
   * only, the glyph colour override from #112. Deliberate keep (#485, user
   * decision): the normalizer preserves it for every kind so the Properties
   * colour command survives reload; creation never sets it for symbols.
   */
  fillColor?: string;
  opacity?: number;
  text?: string;
  label?: string;
  fontSize?: number;
  /** Clockwise rotation in degrees. Used by text, rectangles, ellipses, images and symbols. */
  rotation?: number;
  /** Hidden items stay in the project but are not drawn or exported. Defaults to true. */
  visible?: boolean;
  /** Locked items remain visible and exportable, but cannot be edited. Defaults to false. */
  locked?: boolean;
  /** Schema 29: excluded from takeoff quantities only. Still renders, hit-tests and exports. Missing/false means counted. */
  excludedFromTakeoff?: boolean;
  /** Measurement scale captured when the item was created. */
  scale?: ScaleSnapshot | null;
  /** Measurements only. References a category in the project. */
  categoryId?: string;
  /** Measurements only. Trimmed free text, omitted when empty. */
  room?: string;
  /** Schema 28: area measurements only. Links this measurement to a space. */
  spaceId?: string;
  /** Schema 28: measurement-scope custom values keyed by field id. */
  custom?: Record<string, CustomValue>;
  /** Schedule items only: the definition this placement renders. */
  scheduleId?: string;
  /** Schedule items only: first visible row, 0-based. */
  rowStart?: number;
  /** Schedule items only: maximum visible rows. Missing means all rows. */
  rowLimit?: number;
  /** Schedule items only: draw the header row. Missing means true. */
  showHeader?: boolean;
  /** Schedule items only: draw defined totals. Missing means false. */
  showTotals?: boolean;
  /** Areas only. Defaults to add. */
  areaMode?: AreaMode;
  /** Areas and volumes. Missing means polygon. */
  areaShape?: AreaShape;
  /** Volumes only. Depth in the project length unit. */
  depth?: number;
  /** Length measurements only. Missing means solid. */
  lineStyle?: LineStyle;
  /** Count items only. */
  countType?: CountType;
  /** Count items only. Pieces represented by this object. Missing means 1. */
  countQuantity?: number;
  /** Symbols only: stable built-in symbol id. */
  symbolId?: string;
  /** Symbols only: plate size in PDF points. Missing means the 24 pt default. */
  symbolSize?: number;
  /** Symbols only: inspection state shown in the Markups list and on the plan. */
  status?: InspectionStatus;
  /** Symbols only: free-text designation. Never numbered automatically. */
  tag?: string;
  /** Symbols only: tag position relative to the symbol anchor, in PDF points. */
  tagOffset?: Point;
  /** Highlights only. Missing means the original freehand stroke. */
  highlightShape?: HighlightShape;
  /** Arrows only. Missing means a single head at the end point. */
  arrowHeads?: ArrowHeads;
  /** Cloud text labels only: offset from the cloud centre in PDF points. */
  textOffset?: Point;
  /** Measurements only: manual offset for the value label, in PDF points. */
  labelOffset?: Point;
  /** Measurements only: manual leader connection point in PDF coordinates. */
  labelAnchor?: Point;
  /** Measurements only: label text size in PDF points. Missing uses the project size. */
  labelSize?: number;
  /** Areas only: keep the label inside the area at this position and fit its size. */
  labelFit?: LabelFitPosition;
  /** Clouds only: fixed scallop radius in PDF points. Missing means automatic. */
  cloudRadius?: number;
  /** Callout and cloud text boxes only: fixed box width in PDF points. */
  textBoxWidth?: number;
  /** Callout and cloud text boxes only: fixed box height in PDF points. */
  textBoxHeight?: number;
  /** Text colour for annotation text boxes. Missing uses the default light text. */
  textColor?: string;
  /** Text boxes only. Missing means transparent. */
  textBackground?: "none" | "white";
  /** Text boxes only: inner padding in PDF points. Missing means 4 pt. */
  padding?: number;
  /** Text boxes only: optional formatted ranges. `text` remains the plain fallback. */
  runs?: TextRun[];
  /** Polyline only: the project line type used at creation. */
  lineTypeId?: string;
  /** Rails only: editable row labels and legends. */
  rows?: RailRow[];
  /** Rails only: distance between rows in PDF points. Missing means 5 mm. */
  rowSpacing?: number;
  /** Rails only: draw rounded labels on the left. Missing means true. */
  showBadges?: boolean;
  /** Rails only: draw a legend line below the rail. Missing means true. */
  showLegend?: boolean;
  /** Text, callout and cloud text: bold weight. Missing means regular. */
  textBold?: boolean;
  /** Text, callout and cloud text: italic style. Missing means upright. */
  textItalic?: boolean;
  /** Text, callout and cloud text: underline. Missing means no underline. */
  textUnderline?: boolean;
  /** Text, callout and cloud text alignment. Missing means left for notes and centred for callouts and clouds. */
  textAlign?: TextAlign;
  /** Images only. References an embedded asset and selects the draw mode. */
  image?: ImageRef;
  createdAt: string;
  updatedAt: string;
}

export interface SelectionRef {
  layerId: string;
  itemId: string;
}

export interface LayerPageState {
  /** Overrides the layer default on this page. */
  visible?: boolean;
  /** Overrides the layer default on this page. */
  locked?: boolean;
}

export interface Layer {
  id: string;
  name: string;
  kind: LayerKind;
  visible: boolean;
  locked: boolean;
  opacity: number;
  color: string;
  items: MarkupItem[];
  /** Page-specific visibility and lock overrides, keyed by stable page ID. */
  pageState?: Record<PageId, LayerPageState>;
  /** The page where the layer was created. Keeps empty layers discoverable. */
  homePageId?: PageId;
  /**
   * Parent layer from schema 26. Absent means a root layer. A hierarchy groups
   * layers and inherits visibility and locking; it never changes paint order.
   */
  parentId?: string;
}

export interface OcrWord {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  confidence?: number;
}

/** Rebuildable OCR text for one scanned page. Stored because OCR is expensive. */
export interface OcrPage {
  text: string;
  words: OcrWord[];
  engine: "tesseract";
  /** Plus-separated Tesseract language codes, for example "eng+swe". */
  languages: string;
  generatedAt: string;
  /** Source document checksum and 1-based source page at the time of OCR. */
  documentSha256: string;
  sourcePage: number;
  width: number;
  height: number;
}

export interface PageState {
  calibration?: Calibration;
  /** Only valid when the page has a calibration. */
  scaleLocked?: boolean;
  /** Optional user-facing page title, for example "Window count". */
  name?: string;
  /** Optional building or property name used by Markups grouping. */
  building?: string;
  /** Optional floor or storey name used by Markups grouping. */
  floor?: string;
  /** Optional local OCR index for a scanned page. */
  ocr?: OcrPage;
}

export type MarkupsColumnId =
  | "name"
  | "type"
  | "page"
  | "layer"
  | "value"
  | "countType"
  | "category"
  | "room"
  | "status"
  | "created"
  | "modified"
  | "visible"
  | "locked";

export type MarkupsPageFilter = "all" | "current";
export type MarkupsTypeFilter = "all" | "measure" | "draw" | "symbol" | "count";
export type MarkupsTakeoffFilter = "all" | "included" | "excluded";
export type MarkupsGroupField =
  "category" | "room" | "countType" | "page" | "layer" | "building" | "floor";

export interface MarkupsSort {
  column: MarkupsColumnId;
  direction: "asc" | "desc";
}

/** A reusable Markups table configuration stored in the project file. */
export interface MarkupsView {
  id: string;
  name: string;
  columns: MarkupsColumnId[];
  pageFilter: MarkupsPageFilter;
  typeFilter: MarkupsTypeFilter;
  /** null means every category. Drawings have no category. */
  categoryId: string | null;
  /** null means every symbol category. Applies to symbol items. */
  symbolCategory: SymbolCategory | null;
  /** null means every count type. A value shows only counts of that type. */
  countType: string | null;
  /** Takeoff dimension; missing means `all` (pre-schema-29 views). Omit `all`. */
  takeoffState?: MarkupsTakeoffFilter;
  search: string;
  groupBy: MarkupsGroupField[];
  sort: MarkupsSort | null;
}

export type DocumentKind = "pdf" | "tiff" | "template";

export interface RailRow {
  id: string;
  label: string;
  legend?: string;
}

/** A project-level media class for schematic pipes, ducts and cables. */
export interface LineType {
  id: string;
  name: string;
  color: string;
  widthPt: number;
  style: "solid" | "dashed";
}

export type SheetPaperSize = "A3" | "A2";

/** A page created from a built-in sheet template, with its user-entered values. */
export interface SheetTemplateRef {
  id: string;
  version: number;
  paper: SheetPaperSize;
  fields: Record<string, string>;
}

/**
 * Schema 27: the rebuildable derived-PDF cache for a TIF document.
 *
 * A cache is an artifact, never a source of truth. It is valid only while its
 * key — the source TIF checksum, the converter version and the page count —
 * still matches the document; a mismatch means "rebuild", never "trust it".
 * A TIF document carries either this marker or `embeddedPdf`, never both.
 */
export interface DerivedPdfCacheRef {
  /** SHA-256 of the source TIF the derived PDF was built from. */
  sourceSha256: string;
  /** Converter version that produced the derived PDF. */
  converterVersion: number;
  /** Page count of the derived PDF held by the cache. */
  pageCount: number;
  /** Cache file path, relative to the project folder. */
  relativePath: string;
}

/** Provenance for a document that GridScalr derived itself, such as a converted TIF. */
export interface DocumentSourceInfo {
  format: "tiff";
  /** X and Y resolution in dots per inch, as read from the TIFF. */
  dpi: [number, number];
  originalName: string;
  /**
   * True when every page kept its compressed source strips (CCITT G3/G4 or
   * JPEG-in-TIFF). Such a derived PDF is about the size of the scan itself, so
   * it stays embedded and never acquires a cache entry (ADR 0015).
   */
  passthrough?: boolean;
}

export interface DocumentRef {
  /** Stable id. Page numbers map onto documents in array order. */
  id: string;
  kind: DocumentKind;
  name: string;
  path: string | null;
  relativePath: string | null;
  /** Hash of the source file. For a TIF this is the original .tif, not the derived PDF. */
  sha256: string;
  /** Page count in the source document. */
  pageCount: number;
  /** 1-based source pages explicitly removed from the project. */
  excludedPages?: number[];
  sizeBytes: number;
  /**
   * Only for kind "tiff": base64 encoded PDF derived from the TIFF. Optional
   * from schema 27, where a `derivedPdf` cache may hold the derived PDF
   * instead. A document keeps its embedded bytes until a cache is built.
   */
  embeddedPdf?: string;
  /** Only for kind "tiff" and schema 27 onward: the rebuildable cache marker. */
  derivedPdf?: DerivedPdfCacheRef;
  /** Only for kind "tiff". */
  source?: DocumentSourceInfo;
  /** Only for kind "template". */
  template?: SheetTemplateRef;
  /**
   * Explicit source storage mode. Missing values load as `reference` through
   * the schema 24 → 25 migration.
   */
  storage?: DocumentStorageMode;
  /** Original source path when `storage` is `managed`; provenance for relinking. */
  originalPath?: string | null;
  /** SHA-256 of the original source at copy time. */
  originalSha256?: string;
  /**
   * Provenance for a duplicated page: the source document and its source-local
   * page number. This is not a project page reference.
   */
  copiedFrom?: { documentId: string; page: number };
  /**
   * True when every project page was moved to a replacement source document.
   * The reference is kept so unmatched pages can still render until an
   * explicit cleanup removes them.
   */
  superseded?: boolean;
}

export interface ProjectSettings {
  lengthUnit: LengthUnit;
  areaUnit: AreaUnit;
  /** Show cm below 1 m and metres above 1 m on lengths and labels. */
  smartLengthUnits: boolean;
  /** Primary measurement-label size in PDF points. */
  labelSize: number;
  /** Draw area labels as "P 14.48 m" instead of "Perimeter 14.48 m". */
  compactAreaLabels: boolean;
  showGrid: boolean;
  showCalibration: boolean;
  snapToGeometry: boolean;
  /** Markup snap distance in screen pixels. Defaults to 8. */
  snapTolerancePx: number;
  /** Reusable stamp labels. New projects inherit the app defaults. */
  stampPresets: string[];
  quantity: QuantitySettings;
  /** Schema 28: which summary KPI cards are visible. */
  summary: SummarySettings;
}

/** A user-defined grouping label for measurements. Order in the project is report order. */
export interface Category {
  /** Stable id such as "cat_3f9a". Never reused. */
  id: string;
  /** Editable display name, unique per project, case-insensitive. */
  name: string;
  /** Overrides the project waste percentage. Reserved for milestone 2B. */
  wastePercent?: number;
  /** Overrides the project rounding step. Reserved for milestone 2B. */
  roundingStep?: number;
  /** Schema 28: optional role used by the summary cards. Never inferred. */
  summaryRole?: CategorySummaryRole;
}

export type CategorySummaryRole = "wall" | "floor" | "ceiling" | "roof" | "other";

export interface QuantitySettings {
  /** Always references a category in the project. */
  defaultCategoryId: string;
  /** 0-100. Project default, used when the category has no override. */
  wastePercent: number;
  /** 0 means no rounding. Otherwise a step in the row's own unit. */
  roundingStep: number;
}

export interface ProjectMetadata {
  /** Property or facility name. */
  facility: string;
  /** Client or organisation receiving the report. */
  client: string;
  projectNumber: string;
  revision: string;
  preparedBy: string;
  /** ISO date (YYYY-MM-DD) or an empty string. */
  reportDate: string;
  notes: string;
  /** Optional title shown on the quantity report instead of the project name. */
  reportTitle: string;
}

/**
 * Optional provenance for a page imported from another project.
 * Additive in schema 25; older files simply omit it.
 */
export interface PageProvenance {
  /** Stable ID of the source project. */
  sourceProjectId: string;
  /** SHA-256 of the source project file at import time. */
  sourceRevisionSha256: string;
  /** Byte size of the source project file at import time. */
  sourceRevisionSize: number;
  /** ISO modification time, or null when the platform did not provide it. */
  sourceRevisionModifiedAt: string | null;
  /** Stable page ID inside the source project. */
  sourcePageId: PageId;
  /** ISO timestamp of the import. */
  importedAt: string;
  /** GridScalr version that performed the import. */
  appVersion: string;
}

/**
 * One page in the project order. The same source page may appear more than once
 * (duplicate/insert); identity is `id`, order is the array position.
 */
export interface PageRecord {
  id: PageId;
  documentId: string;
  /** 1-based page inside the source document. */
  localPage: number;
  state: PageState;
  /** Optional provenance for an imported page. */
  provenance?: PageProvenance;
}

export interface Project {
  schemaVersion: typeof SCHEMA_VERSION;
  id: string;
  name: string;
  /** Source documents referenced by page records. */
  documents: DocumentRef[];
  settings: ProjectSettings;
  /** Ordered category list. At least one category always exists. */
  categories: Category[];
  /** Ordered count-type definitions. Always contains the `other` fallback. */
  countTypes: CountTypeDef[];
  /** Reusable Count tool presets stored in the project. */
  countPresets: CountPreset[];
  /** Media classes for schematic polylines. Order is picker order. */
  lineTypes: LineType[];
  /** Schema 28: custom field definitions, in display order. */
  fieldDefinitions: FieldDefinition[];
  /** Schema 28: named subsets of field definitions. */
  fieldSets: FieldSet[];
  /** Schema 28: building, floor, room and zone register. */
  spaces: Space[];
  /** Schema 28: live schedule definitions. */
  schedules: ScheduleDefinition[];
  /** Schema 29: stored takeoff templates (snapshots by value). Absent means none. */
  takeoffTemplates?: TakeoffTemplate[];
  /** Embedded image payloads keyed by asset id. Items reference these by id. */
  assets: Record<string, ImageAsset>;
  /** Canonical page order. Array position is the display page number. */
  pages: PageRecord[];
  /** Saved Markups table configurations. Order is display order. */
  markupsViews: MarkupsView[];
  /** Optional procurement metadata shown on reports. */
  metadata: ProjectMetadata;
  /** Optional report logo, referencing an embedded image asset. */
  reportLogoAssetId: string | null;
  layers: Layer[];
  activeLayerId: string;
  createdAt: string;
  updatedAt: string;
}

export interface PageSize {
  width: number;
  height: number;
}

export interface RecentEntry {
  kind: "pdf" | "project";
  path: string;
  name: string;
  at: string;
}

export interface AppViewState {
  page: number;
  zoom: number;
  panX: number;
  panY: number;
}
