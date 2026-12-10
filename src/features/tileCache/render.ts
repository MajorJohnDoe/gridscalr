/**
 * The render adapter: one PDF.js raster for a page-space rect, with the same
 * clipped viewport and density cap that `PdfRenderer.renderCrop()` used before
 * the tile cache. The tile controller and the full-page fallback share it, so a
 * tile and the crop it replaces describe exactly the same pixels.
 */

import type { PDFPageProxy } from "pdfjs-dist";
import {
  CROP_RASTER_LIMITS,
  clampedRasterRect,
  effectiveRasterScale,
  type RasterLimits,
  type TileRect,
} from "./crop";

export type { RasterLimits } from "./crop";

export interface RasterTask {
  promise: Promise<void>;
  cancel(): void;
}

export interface PageRaster {
  canvas: HTMLCanvasElement;
  rect: TileRect;
  scale: number;
  task: RasterTask;
}

export interface PageRasterOptions {
  /** Caps for this raster; a display level passes its own pair. */
  limits?: RasterLimits;
  /**
   * A scale already resolved by `resolveRasterCrop()`. It is used verbatim so
   * the viewport origin stays on the device grid the crop was aligned to; the
   * renderer must not recompute a second scale from the expanded rect (F-150).
   */
  scale?: number;
}

/**
 * Renders `rect` (page coordinates) into a fresh canvas. The rect is clamped to
 * the page and, unless an explicit scale is supplied, the requested scale is
 * capped exactly like the pre-tile `renderCrop()`, so a tile never asks PDF.js
 * for a different density. A display level passes its own limits, because one
 * whole-page bitmap may use more pixels than a crop.
 */
export function renderPageRaster(
  page: PDFPageProxy,
  requestedRect: TileRect,
  requestedScale: number,
  options: PageRasterOptions = {},
): PageRaster {
  const base = page.getViewport({ scale: 1 });
  const pageWidth = base.width;
  const pageHeight = base.height;

  const { x, y, width, height } = clampedRasterRect(requestedRect, pageWidth, pageHeight);
  const limits = options.limits ?? CROP_RASTER_LIMITS;
  const resolved = options.scale;
  const scale =
    resolved !== undefined && Number.isFinite(resolved) && resolved > 0
      ? Math.max(0.05, resolved)
      : effectiveRasterScale({ x, y, width, height }, requestedScale, limits);

  const canvas = document.createElement("canvas");
  // Hard cap guarantee (#454): an explicit resolved scale is used verbatim for
  // the viewport, but the ceiling of `rect × scale` can still land a few
  // pixels over a cap when the bounded alignment loop exhausts its passes.
  // Clamp the canvas dimensions themselves (never a second scale): the
  // viewport and its device-aligned origin are unchanged, and at most the
  // few over-cap edge pixels of the expanded margin are not painted.
  let canvasWidth = Math.max(1, Math.ceil(width * scale));
  let canvasHeight = Math.max(1, Math.ceil(height * scale));
  if (canvasWidth > limits.maxDimension) canvasWidth = limits.maxDimension;
  if (canvasHeight > limits.maxDimension) canvasHeight = limits.maxDimension;
  if (canvasWidth * canvasHeight > limits.maxPixels) {
    const shrink = Math.sqrt(limits.maxPixels / (canvasWidth * canvasHeight));
    canvasWidth = Math.max(1, Math.floor(canvasWidth * shrink));
    canvasHeight = Math.max(1, Math.floor(canvasHeight * shrink));
    while (canvasWidth * canvasHeight > limits.maxPixels) {
      if (canvasWidth >= canvasHeight) canvasWidth -= 1;
      else canvasHeight -= 1;
    }
  }
  canvas.width = canvasWidth;
  canvas.height = canvasHeight;

  const viewport = base.clone({
    scale,
    offsetX: -x * scale,
    offsetY: -y * scale,
  });
  const task = page.render({
    canvas,
    viewport,
    background: "#ffffff",
    intent: "display",
  }) as unknown as RasterTask;
  return { canvas, rect: { x, y, width, height }, scale, task };
}
