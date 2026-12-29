import { areaOutline, areaShapeOf } from "../../model/area";
import { itemLocalToPage } from "../../model/geometry";
import { pageIdAt } from "../../model/pages";
import type { MarkupItem, Point, Project, SelectionRef } from "../../model/types";
import { hexAlpha } from "../../canvas/geometry";
import { canvasAccent } from "../../canvas/themeAccent";
import { store } from "../../state/store";
import {
  SPACE_LINK_FLOW_BLOCKED,
  SPACE_LINK_FLOW_HOVER,
  hitSpaceLinkTarget,
  spaceLinkFlowEntry,
  spaceLinkFlowVisual,
  type SpaceLinkFlowMode,
} from "./model";

/**
 * Canvas side of the flow: reduced-opacity area highlights over the drawing,
 * hover feedback and the redraw registry. Ordinary selection chrome is skipped
 * by the interaction renderer while a flow source is active.
 */

export interface SpaceLinkFlowCanvasSource {
  mode: SpaceLinkFlowMode;
  spaceId: string;
  selectedRefs: readonly SelectionRef[];
}

export interface SpaceLinkFlowPalette {
  accent: string;
  danger: string;
  warning: string;
}

export interface SpaceLinkFlowOverlayContext {
  page: number;
  zoom: number;
  toScreen: (point: Point) => Point;
  cursor?: Point | null;
}

export interface SpaceLinkFlowOverlaySource {
  project: Project;
  mode: SpaceLinkFlowMode;
  spaceId: string;
  selectedRefs: readonly SelectionRef[];
}

const redrawers = new Set<() => void>();
let current: SpaceLinkFlowCanvasSource | null = null;

export function registerSpaceLinkFlowCanvas(redraw: () => void): () => void {
  redrawers.add(redraw);
  return () => redrawers.delete(redraw);
}

export function setSpaceLinkFlowCanvasSource(source: SpaceLinkFlowCanvasSource | null): void {
  current = source;
}

export function invalidateSpaceLinkFlowCanvases(): void {
  for (const redraw of [...redrawers]) redraw();
}

function traceArea(ctx: CanvasRenderingContext2D, item: MarkupItem, toScreen: (p: Point) => Point) {
  ctx.beginPath();
  const outline = areaOutline(item.points, areaShapeOf(item));
  outline.forEach((point, index) => {
    const screen = toScreen(itemLocalToPage(item, point));
    if (index === 0) ctx.moveTo(screen.x, screen.y);
    else ctx.lineTo(screen.x, screen.y);
  });
  ctx.closePath();
}

function paintArea(
  ctx: CanvasRenderingContext2D,
  item: MarkupItem,
  toScreen: (point: Point) => Point,
  color: string,
  fillAlpha: number,
  strokeAlpha: number,
  dash: readonly number[] | null,
  lineWidth: number,
): void {
  ctx.save();
  traceArea(ctx, item, toScreen);
  ctx.fillStyle = hexAlpha(color, fillAlpha);
  ctx.fill();
  ctx.strokeStyle = hexAlpha(color, strokeAlpha);
  ctx.lineWidth = lineWidth;
  ctx.setLineDash([...(dash ?? [])]);
  ctx.stroke();
  ctx.restore();
}

export function drawSpaceLinkFlowOverlay(
  ctx: CanvasRenderingContext2D,
  context: SpaceLinkFlowOverlayContext,
  source: SpaceLinkFlowOverlaySource,
  palette: SpaceLinkFlowPalette,
): void {
  const pageId = pageIdAt(source.project, context.page);
  if (!pageId) return;
  const visual = spaceLinkFlowVisual(source.mode);
  const modeColor = visual.colorToken === "--danger" ? palette.danger : palette.accent;
  for (const ref of source.selectedRefs) {
    const entry = spaceLinkFlowEntry(source.project, source.spaceId, source.mode, ref);
    if (entry.reason === "missing" || entry.flags.includes("hidden")) continue;
    if (entry.pageId !== pageId || !entry.ref.itemId) continue;
    const found = findVisibleArea(source.project, ref);
    if (!found) continue;
    if (entry.reason === null) {
      paintArea(
        ctx,
        found,
        context.toScreen,
        modeColor,
        visual.fillAlpha,
        visual.strokeAlpha,
        visual.dash,
        2.2,
      );
    } else {
      paintArea(
        ctx,
        found,
        context.toScreen,
        palette.warning,
        SPACE_LINK_FLOW_BLOCKED.fillAlpha,
        SPACE_LINK_FLOW_BLOCKED.strokeAlpha,
        SPACE_LINK_FLOW_BLOCKED.dash,
        1.8,
      );
    }
  }
  const cursor = context.cursor;
  if (!cursor) return;
  const hit = hitSpaceLinkTarget(source.project, pageId, cursor, 7 / context.zoom);
  if (!hit || hit.item.kind !== "area") return;
  const ref: SelectionRef = { layerId: hit.layer.id, itemId: hit.item.id };
  if (
    source.selectedRefs.some(
      (entry) => entry.itemId === ref.itemId && entry.layerId === ref.layerId,
    )
  )
    return;
  const entry = spaceLinkFlowEntry(source.project, source.spaceId, source.mode, ref);
  if (entry.flags.includes("hidden")) return;
  if (entry.eligible) {
    paintArea(
      ctx,
      hit.item,
      context.toScreen,
      modeColor,
      SPACE_LINK_FLOW_HOVER.fillAlpha,
      SPACE_LINK_FLOW_HOVER.strokeAlpha,
      visual.dash,
      1.6,
    );
  } else {
    paintArea(
      ctx,
      hit.item,
      context.toScreen,
      palette.warning,
      SPACE_LINK_FLOW_BLOCKED.fillAlpha,
      SPACE_LINK_FLOW_BLOCKED.strokeAlpha,
      SPACE_LINK_FLOW_BLOCKED.dash,
      1.6,
    );
  }
}

function findVisibleArea(project: Project, ref: SelectionRef): MarkupItem | null {
  for (const layer of project.layers) {
    if (layer.id !== ref.layerId) continue;
    const item = layer.items.find((entry) => entry.id === ref.itemId);
    if (!item || item.kind !== "area") return null;
    return item;
  }
  return null;
}

export function drawSpaceLinkFlowInteraction(
  ctx: CanvasRenderingContext2D,
  context: Omit<SpaceLinkFlowOverlayContext, "cursor">,
): boolean {
  if (!current) return false;
  const project = store.project;
  if (!project) return false;
  const palette = canvasAccent();
  drawSpaceLinkFlowOverlay(
    ctx,
    { ...context, cursor: store.ui.cursor },
    { project, mode: current.mode, spaceId: current.spaceId, selectedRefs: current.selectedRefs },
    palette,
  );
  return true;
}
