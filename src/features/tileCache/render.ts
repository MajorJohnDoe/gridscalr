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
} from "./model";

export type { RasterLimits } from "./model";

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

/**
 * Renders `rect` (page coordinates) into a fresh canvas. The rect is clamped to
 * the page and the requested scale is capped exactly like the pre-tile
 * `renderCrop()`, so a tile never asks PDF.js for a different density. A display
 * level passes its own limits, because one whole-page bitmap may use more pixels
 * than a crop.
 */
export function renderPageRaster(
  page: PDFPageProxy,
  requestedRect: TileRect,
  requestedScale: number,
  limits: RasterLimits = CROP_RASTER_LIMITS,
): PageRaster {
  const base = page.getViewport({ scale: 1 });
  const pageWidth = base.width;
  const pageHeight = base.height;

  const { x, y, width, height } = clampedRasterRect(requestedRect, pageWidth, pageHeight);
  const scale = effectiveRasterScale({ x, y, width, height }, requestedScale, limits);

  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(width * scale));
  canvas.height = Math.max(1, Math.ceil(height * scale));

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
