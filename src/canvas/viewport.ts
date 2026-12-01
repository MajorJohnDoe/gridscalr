import type { Bounds } from "../model/geometry";
import type { PageSize, Point } from "../model/types";

/** Page, zoom and pan in screen pixels. Shared by the primary and reference views. */
export interface Viewport {
  page: number;
  zoom: number;
  panX: number;
  panY: number;
}

export const MIN_ZOOM = 0.03;
export const MAX_ZOOM = 40;
export const FIT_PADDING = 42;

export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return 1;
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom));
}

export function pageToScreen(viewport: Viewport, point: Point): Point {
  return {
    x: point.x * viewport.zoom + viewport.panX,
    y: point.y * viewport.zoom + viewport.panY,
  };
}

export function screenToPage(viewport: Viewport, point: Point): Point {
  return {
    x: (point.x - viewport.panX) / viewport.zoom,
    y: (point.y - viewport.panY) / viewport.zoom,
  };
}

/** Zooms around a screen point, keeping the page point under the cursor fixed. */
export function zoomAt(viewport: Viewport, screen: Point, factor: number): Viewport {
  const zoom = clampZoom(viewport.zoom * factor);
  const page = screenToPage(viewport, screen);
  return {
    page: viewport.page,
    zoom,
    panX: screen.x - page.x * zoom,
    panY: screen.y - page.y * zoom,
  };
}

/**
 * Places a fixed page point under a moving screen point at a new zoom. Used by
 * two-finger pan and pinch gestures so the point under the fingers stays put.
 */
export function viewForGesture(
  viewport: Viewport,
  anchorPage: Point,
  screen: Point,
  zoom: number,
): Viewport {
  const nextZoom = clampZoom(zoom);
  return {
    page: viewport.page,
    zoom: nextZoom,
    panX: screen.x - anchorPage.x * nextZoom,
    panY: screen.y - anchorPage.y * nextZoom,
  };
}

/** Fits a page inside a viewport with padding, centred on both axes. */
export function fitPageViewport(
  size: PageSize,
  width: number,
  height: number,
  padding = FIT_PADDING,
): Viewport {
  const viewportWidth = Number.isFinite(width) ? Math.max(0, width) : 0;
  const viewportHeight = Number.isFinite(height) ? Math.max(0, height) : 0;
  const pageWidth = Number.isFinite(size.width) && size.width > 0 ? size.width : 1;
  const pageHeight = Number.isFinite(size.height) && size.height > 0 ? size.height : 1;
  const requestedPadding = Number.isFinite(padding) ? Math.max(0, padding) : 0;
  const maxPadding = Math.max(0, (Math.min(viewportWidth, viewportHeight) - 1) / 2);
  const safePadding = Math.min(requestedPadding, maxPadding);
  const availableWidth = Math.max(0, viewportWidth - safePadding * 2);
  const availableHeight = Math.max(0, viewportHeight - safePadding * 2);
  const zoom = clampZoom(Math.min(availableWidth / pageWidth, availableHeight / pageHeight));
  return {
    page: 1,
    zoom,
    panX: (viewportWidth - pageWidth * zoom) / 2,
    panY: (viewportHeight - pageHeight * zoom) / 2,
  };
}

/**
 * Page-space rectangle currently covered by a viewport, expanded by a screen
 * margin. Rendering uses it to skip items that cannot touch the canvas.
 */
export function visiblePageBounds(
  viewport: Viewport,
  width: number,
  height: number,
  margin = 0,
): Bounds {
  const topLeft = screenToPage(viewport, { x: -margin, y: -margin });
  const bottomRight = screenToPage(viewport, { x: width + margin, y: height + margin });
  return {
    min: { x: Math.min(topLeft.x, bottomRight.x), y: Math.min(topLeft.y, bottomRight.y) },
    max: { x: Math.max(topLeft.x, bottomRight.x), y: Math.max(topLeft.y, bottomRight.y) },
  };
}

/** Page point at the centre of a viewport. */
export function viewportCenter(viewport: Viewport, width: number, height: number): Point {
  return {
    x: (width / 2 - viewport.panX) / viewport.zoom,
    y: (height / 2 - viewport.panY) / viewport.zoom,
  };
}

/**
 * Copies the page and zoom of one viewport and centres the same page point in a
 * second viewport. Used by the split view when the two panes have different
 * sizes.
 */
export function syncViewport(
  source: Viewport,
  sourceSize: PageSize,
  targetSize: PageSize,
): Viewport {
  const center = viewportCenter(source, sourceSize.width, sourceSize.height);
  return {
    page: source.page,
    zoom: source.zoom,
    panX: targetSize.width / 2 - center.x * source.zoom,
    panY: targetSize.height / 2 - center.y * source.zoom,
  };
}
