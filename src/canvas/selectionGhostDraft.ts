import { normalizeColor } from "../model/color";
import { itemSelectionCorners } from "../model/geometry";
import type { MarkupItem, Point } from "../model/types";

/**
 * Canvas ghost renderers for Verktygslådan copy tools shared by the draft
 * renderer: the original single-template polyline ghost and the Phase 2E
 * composition outline ghost. Pure screen-space drawing, no storage access.
 */

export interface CopyGhostScene {
  toScreen: (point: Point) => Point;
  styleColor: string;
  strokeWidth: number;
  zoom: number;
}

export function drawToolChestGhostPath(
  ctx: CanvasRenderingContext2D,
  points: Point[],
  scene: CopyGhostScene,
): void {
  const screenPoints = points.map((point) => scene.toScreen(point));
  ctx.save();
  ctx.globalAlpha = 0.75;
  ctx.strokeStyle = scene.styleColor;
  ctx.lineWidth = Math.max(1, scene.strokeWidth * scene.zoom);
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  screenPoints.forEach((point, index) =>
    index === 0 ? ctx.moveTo(point.x, point.y) : ctx.lineTo(point.x, point.y),
  );
  if (screenPoints.length > 2) ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = "#f7fbfc";
  for (const point of screenPoints) {
    ctx.beginPath();
    ctx.arc(point.x, point.y, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

export function drawSelectionGhost(
  ctx: CanvasRenderingContext2D,
  items: readonly MarkupItem[],
  scene: CopyGhostScene,
): void {
  ctx.save();
  ctx.globalAlpha = 0.78;
  ctx.lineWidth = Math.max(1, 1.2 * scene.zoom);
  ctx.setLineDash([5, 4]);
  for (const item of items) {
    const color = normalizeColor(item.color, scene.styleColor);
    ctx.strokeStyle = color;
    const corners = itemSelectionCorners(item).map((point) => scene.toScreen(point));
    ctx.beginPath();
    corners.forEach((point, index) =>
      index === 0 ? ctx.moveTo(point.x, point.y) : ctx.lineTo(point.x, point.y),
    );
    ctx.closePath();
    ctx.stroke();
    if (item.points.length > 1) {
      ctx.beginPath();
      item.points.forEach((point, index) => {
        const screen = scene.toScreen(point);
        if (index === 0) ctx.moveTo(screen.x, screen.y);
        else ctx.lineTo(screen.x, screen.y);
      });
      ctx.stroke();
    }
  }
  ctx.restore();
}
