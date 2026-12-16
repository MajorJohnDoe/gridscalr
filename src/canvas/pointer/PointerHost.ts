import type {
  AreaShape,
  InspectionStatus,
  ItemKind,
  Layer,
  MarkupItem,
  PageId,
  Point,
} from "../../model/types";
import type { LabelHit } from "../editors";
import type { ToolId } from "../../state/store";
import type { Draft } from "../draftRenderer";
import type { LabelLayout } from "../../model/labelLayout";
import type { GestureKind } from "../../features/gestureRender";
import type { Viewport } from "../viewport";

/**
 * The scene facts and commands the pointer controller needs. `CanvasView`
 * implements this interface; the controller never receives the CanvasView
 * instance itself.
 */
export interface ToolChestDropRef {
  source: "project" | "local" | "starter";
  setId: string;
  toolId: string;
}

/** Canvas seams App hands to the feature (wiring only; logic lives in it). */
export interface ToolChestCanvasHooks {
  ghost?: (page: Point) => Draft | null;
  place?: (page: Point) => boolean;
  drop?: (ref: ToolChestDropRef | null, page: Point) => boolean | Promise<boolean> | void;
}

export interface PointerHost {
  isReadOnly(): boolean;
  /** The open project is view-only: inspect and navigate, never edit. */
  isViewOnly(): boolean;
  viewport(): Viewport;

  cropActive(): boolean;
  draft(): Draft | null;
  setDraft(draft: Draft | null): void;
  cropCursor(): string | null;

  setHostCursor(cursor: string): void;
  drawContent(): void;
  drawInteraction(): void;
  /** A pan or zoom started; the canvas may reuse its previous content raster. */
  beginViewGesture(kind: GestureKind): void;
  /** The gesture ended or was cancelled; the canvas redraws when it settles. */
  endViewGesture(kind: GestureKind): void;
  clearHover(): void;
  snapPoint(point: Point, excludeItemId?: string): Point;
  snapPolylinePoint(point: Point): Point;
  constrainPolyline(last: Point, point: Point, free: boolean): Point;
  clearSnap(): void;
  viewZoom(): number;
  finishDraft(): void;
  finishCallout(page: Point): void;
  createItem(
    kind: ItemKind,
    points: Point[],
    options?: {
      text?: string;
      areaShape?: AreaShape;
      highlightShape?: "stroke" | "rectangle" | "polygon";
      symbolId?: string;
      status?: InspectionStatus;
    },
  ): { layerId: string; itemId: string } | null;
  runCalibration(p1: Point, p2: Point): Promise<void>;
  startTextTool(page: Point): void;
  commitEditors(): void;
  focusCanvas(): void;
  cropPointerDown(page: Point, event: PointerEvent): void;
  cropPointerMove(page: Point): void;
  cropPointerUp(): void;
  cropPointerLeave(): void;
  finishPen(): void;
  finishQuickArea(): void;
  finishShape(): void;
  labelResizeAt(item: MarkupItem, screen: Point): boolean;
  pageLabelLayouts(): Map<string, LabelLayout>;
  toScreen(point: Point): Point;
  cancelDraft(): void;
  touchNavigationBlocked(): boolean;
  activeTool(): ToolId;
  viewPage(): number;
  viewPageId(): PageId | null;
  toPage(screen: Point): Point;
  calibrationLabelHit(screen: Point): boolean;
  editCalibration(): Promise<void> | void;
  measurementLabelHit(screen: Point): LabelHit | null;
  isLocked(item: MarkupItem, layer: Layer): boolean;
  selectItem(layerId: string, itemId: string): void;
  promptVolumeDepth(ref: { layerId: string; itemId: string } | null): void;
  startLabelEdit(hit: LabelHit): void;
  editSheetFieldAt(page: number, screen: Point): void;
  startTextEdit(item: MarkupItem, layer: Layer): void;
  startTextBoxEdit(item: MarkupItem, layer: Layer): void;
  editRail(item: MarkupItem): void;
  editSchedule(item: MarkupItem): void;
  startCloudTextEdit(item: MarkupItem, layer: Layer): void;
  startCalloutTextEdit(item: MarkupItem, layer: Layer): void;
  editItemText(item: MarkupItem): Promise<void> | void;
  zoomAt(screen: Point, factor: number): void;
  cancelGesture(): void;
  openContextMenu(clientX: number, clientY: number): void;
  /**
   * Verktygslådan copy-mode ghost for an armed tool at the (already snapped)
   * page point, or null when no copy tool is armed. Optional so read-only
   * canvases need not implement it.
   */
  toolChestGhost?(page: Point): Draft | null;
  /** Places an armed copy-mode tool; true when the pointer-down was consumed. */
  placeToolChestCopy?(page: Point): boolean;
  /** Handles a Tile dragged from the Tool Chest and dropped on the canvas. */
  dropToolChest?(ref: ToolChestDropRef | null, page: Point): boolean | Promise<boolean> | void;
}
