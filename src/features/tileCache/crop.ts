/**
 * The page-space crop and render scale shared by the tile cache and the
 * full-page raster.
 *
 * Both paths must start on one device grid (F-150). A cap can lower the render
 * scale below the requested one, so the crop is expanded to the device grid at
 * the scale the renderer will actually use, and that resolved scale is handed
 * to the renderer verbatim. The renderer never recomputes a second scale from
 * the expanded rect, because a different scale would leave the origin
 * fractional again.
 */

/** Page-space rectangle; the crop, the lattice and the cache all speak it. */
export interface TileRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Density caps for one PDF.js raster; a display level passes a larger pair. */
export interface RasterLimits {
  maxDimension: number;
  maxPixels: number;
}

/** The crop-path caps shared with `renderPageRaster()`. */
export const CROP_RASTER_LIMITS: RasterLimits = { maxDimension: 4096, maxPixels: 8_000_000 };

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** The device ratio a raster may use; mirrors the tile planner's clamp. */
export function clampDpr(dpr: number): number {
  if (!Number.isFinite(dpr)) return 1;
  return Math.max(0.5, Math.min(4, dpr));
}

/** The device scale a view asks for before any cap is applied. */
export function requestedRasterScale(zoom: number, dpr: number): number {
  return Math.max(0.05, zoom * clampDpr(dpr));
}

/**
 * The page-space crop a view asks for, clamped to the page and padded by
 * `margin` screen pixels so a short pan stays inside the raster. Shared by the
 * full-page render and the tile cache.
 */
export function cropRectForView(
  pageSize: { width: number; height: number },
  zoom: number,
  panX: number,
  panY: number,
  viewportWidth: number,
  viewportHeight: number,
  margin = 80,
): TileRect {
  const left = Math.max(0, (-panX - margin) / zoom);
  const top = Math.max(0, (-panY - margin) / zoom);
  const right = Math.min(pageSize.width, (viewportWidth - panX + margin) / zoom);
  const bottom = Math.min(pageSize.height, (viewportHeight - panY + margin) / zoom);
  const x = Math.max(0, Math.min(left, pageSize.width - 1));
  const y = Math.max(0, Math.min(top, pageSize.height - 1));
  return {
    x,
    y,
    width: Math.max(0.5, Math.min(pageSize.width - x, right - x)),
    height: Math.max(0.5, Math.min(pageSize.height - y, bottom - y)),
  };
}

/** Clamps a page-space rect exactly as the raster renderer does. */
export function clampedRasterRect(rect: TileRect, pageWidth: number, pageHeight: number): TileRect {
  const x = clamp(rect.x, 0, pageWidth - 0.5);
  const y = clamp(rect.y, 0, pageHeight - 0.5);
  return {
    x,
    y,
    width: clamp(rect.width, 0.5, pageWidth - x),
    height: clamp(rect.height, 0.5, pageHeight - y),
  };
}

/**
 * The scale a crop actually renders at: `requestedScale` reduced by the same
 * dimension and pixel caps `renderPageRaster()` applies.
 */
export function effectiveRasterScale(
  rect: TileRect,
  requestedScale: number,
  limits: RasterLimits = CROP_RASTER_LIMITS,
): number {
  let scale = Math.min(
    requestedScale,
    limits.maxDimension / Math.max(rect.width, 1),
    limits.maxDimension / Math.max(rect.height, 1),
  );
  if (rect.width * rect.height * scale * scale > limits.maxPixels) {
    scale = Math.sqrt(limits.maxPixels / (rect.width * rect.height));
  }
  return Math.max(0.05, scale);
}

/**
 * Expands a page-space raster rect outward to whole device pixels at `scale`.
 *
 * The tile lattice starts at `column × deviceSize`, so a tile's PDF.js origin is
 * already an integer device offset. The whole-page crop must start on the same
 * device grid: if it does not, its fractional origin rounds against the tile
 * composition and the whole page shifts by up to half a device pixel against
 * the tiled raster (F-150). Expanding instead of rounding keeps the rect
 * covering the view and never moves the page on screen, because the raster is
 * drawn from its own rect.
 */
export function deviceAlignedRect(rect: TileRect, scale: number): TileRect {
  if (!Number.isFinite(scale) || scale <= 0) return { ...rect };
  const left = Math.floor(rect.x * scale) / scale;
  const top = Math.floor(rect.y * scale) / scale;
  const right = Math.ceil((rect.x + rect.width) * scale) / scale;
  const bottom = Math.ceil((rect.y + rect.height) * scale) / scale;
  return { x: left, y: top, width: right - left, height: bottom - top };
}

export interface AlignedCropInput {
  pageSize: { width: number; height: number };
  zoom: number;
  dpr: number;
  panX: number;
  panY: number;
  viewportWidth: number;
  viewportHeight: number;
}

/** One crop and the scale both the alignment and the render use. */
export interface ResolvedRasterCrop {
  rect: TileRect;
  scale: number;
}

/** Smallest tolerated scale change between two alignment passes. */
const SCALE_SETTLED = 1e-9;

/**
 * The crop this view renders, expanded to a whole device-pixel origin at the
 * scale the crop will actually render at. The returned scale is passed to
 * `renderPageRaster()` verbatim.
 *
 * Expanding the crop grows the pixel count, which can lower the cap below the
 * scale used to expand it. Re-aligning at the clamped scale and clamping again
 * settles in one or two passes for a real viewport; the loop is bounded so a
 * pathological rect cannot spin. A final pixel-dimension clamp then guarantees
 * the caps for the returned `{ rect, scale }` pair even when the bounded loop
 * exhausts its passes: the last scale reduction can leave the origin a
 * fraction of a device pixel off the grid the expansion used, which is the
 * documented residual (#454). The renderer clamps its canvas dimensions to
 * the same caps again, so no raster can exceed them either way.
 */
export function resolveRasterCrop(
  input: AlignedCropInput,
  options: { margin?: number; limits?: RasterLimits } = {},
): ResolvedRasterCrop {
  const raw = clampedRasterRect(
    cropRectForView(
      input.pageSize,
      input.zoom,
      input.panX,
      input.panY,
      input.viewportWidth,
      input.viewportHeight,
      options.margin,
    ),
    input.pageSize.width,
    input.pageSize.height,
  );
  const limits = options.limits ?? CROP_RASTER_LIMITS;
  const requested = requestedRasterScale(input.zoom, input.dpr);
  let scale = effectiveRasterScale(raw, requested, limits);
  let rect = clampedRasterRect(
    deviceAlignedRect(raw, scale),
    input.pageSize.width,
    input.pageSize.height,
  );
  for (let pass = 0; pass < 8; pass += 1) {
    const capped = effectiveRasterScale(rect, requested, limits);
    if (capped >= scale - SCALE_SETTLED) break;
    scale = capped;
    rect = clampedRasterRect(
      deviceAlignedRect(raw, scale),
      input.pageSize.width,
      input.pageSize.height,
    );
  }
  // The bounded loop can still leave `ceil(rect × scale)` a few pixels over a
  // cap (the expansion adds up to a device pixel per side and the page clamp
  // can make the expanded size fractional again). Reduce the returned scale
  // until the device-pixel dimensions themselves fit; the loop bound only
  // guards floating-point dithering at an exact cap.
  for (let pass = 0; pass < 8; pass += 1) {
    const widthPx = Math.max(1, Math.ceil(rect.width * scale));
    const heightPx = Math.max(1, Math.ceil(rect.height * scale));
    if (
      widthPx <= limits.maxDimension &&
      heightPx <= limits.maxDimension &&
      widthPx * heightPx <= limits.maxPixels
    ) {
      break;
    }
    // A ratio computed from the ceiled pixel dims can stall: shrinking the
    // scale by a few parts per million leaves both ceilings unchanged. Solve
    // instead for the continuous dims with one pixel of headroom per side —
    // `ceil(a·f) ≤ a·f + 1`, so `(a·f + 1)(b·f + 1) ≤ maxPixels` (the positive
    // root of that quadratic) guarantees the ceiled product fits, and the
    // strict shrink below absorbs floating-point error at the exact cap.
    const a = rect.width * scale;
    const b = rect.height * scale;
    const byDimension = Math.min(limits.maxDimension / a, limits.maxDimension / b);
    const byPixels =
      a * b > 0
        ? (-(a + b) + Math.sqrt((a + b) * (a + b) + 4 * a * b * (limits.maxPixels - 1))) /
          (2 * a * b)
        : 1;
    scale *= Math.min(byDimension, byPixels) * (1 - 1e-9);
  }
  return { rect, scale };
}

/**
 * True when a cap lowered the render scale below the requested one. The tile
 * lattice is anchored at the requested scale, so a capped view cannot share its
 * device phase; the raster controller uses one path for that view instead of
 * comparing two rasters that cannot match (F-150 residual, #450).
 */
export function rasterScaleIsCapped(renderedScale: number, requestedScale: number): boolean {
  return renderedScale < requestedScale - Math.max(SCALE_SETTLED, requestedScale * SCALE_SETTLED);
}
