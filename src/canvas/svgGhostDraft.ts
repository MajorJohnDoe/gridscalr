import { expandRect, midpoint } from "../model/geometry";
import { buildSvgScene, rotationAroundMatrix, viewBoxToRectMatrix } from "../model/svgScene";
import { multiplyMatrix } from "../model/svgTransform";
import type { SvgArtwork } from "../model/svgArtwork";
import type { Point } from "../model/types";
import { drawSvgScene } from "./items/svgArtwork";

/**
 * SVG tool ghost preview (ADR 0020): draws the shared normalized-vector scene
 * at the pointer with the tool's rotation and opacity, or a neutral dashed
 * outline when the artwork is unavailable. Never uses raw markup or a bitmap.
 */

export interface SvgGhostScene {
  /** Screen-space item corners (toScreen already applied). */
  points: Point[];
  artwork?: SvgArtwork;
  /** Native raster bitmap for a raw SVG fallback tool; never raw markup. */
  raster?: CanvasImageSource | null;
  defaultColor?: string;
  opacity: number;
  rotation: number;
  styleColor: string;
  strokeWidth: number;
  zoom: number;
}

export function drawSvgGhostDraft(ctx: CanvasRenderingContext2D, draft: SvgGhostScene): void {
  if (draft.points.length < 2) return;
  const [first, second] = draft.points;
  const rect = expandRect(first, second);
  const center = midpoint(first, second);
  if (draft.raster) {
    ctx.save();
    ctx.globalAlpha *= Math.max(0, Math.min(1, draft.opacity));
    ctx.translate(center.x, center.y);
    ctx.rotate((draft.rotation * Math.PI) / 180);
    ctx.translate(-center.x, -center.y);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(draft.raster, rect.x, rect.y, rect.width, rect.height);
    ctx.restore();
    return;
  }
  ctx.save();
  if (draft.artwork) {
    const matrix = multiplyMatrix(
      rotationAroundMatrix(center, draft.rotation),
      viewBoxToRectMatrix(draft.artwork.viewBox, rect),
    );
    const scene = buildSvgScene(draft.artwork, {
      matrix,
      defaultColor: draft.defaultColor ?? "#7aa2f7",
      opacity: draft.opacity,
    });
    if (scene) {
      drawSvgScene(ctx, scene);
      ctx.restore();
      return;
    }
  }
  ctx.globalAlpha = Math.max(0, Math.min(1, draft.opacity)) * 0.55;
  ctx.strokeStyle = draft.styleColor;
  ctx.lineWidth = Math.max(1, draft.strokeWidth * draft.zoom);
  ctx.setLineDash([5, 4]);
  ctx.strokeRect(rect.x, rect.y, rect.width, rect.height);
  ctx.restore();
}
