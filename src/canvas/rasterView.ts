import type { PageSize } from "../model/types";

/** The page and pixel density a raster was rendered for. */
export interface RenderedView {
  page: number;
  zoom: number;
  dpr: number;
  pageId?: string | null;
  contentKey?: string;
}

interface RasterResultView {
  pageNumber: number;
  rect: { x: number; y: number; width: number; height: number };
}

/** True when `raster` covers `view` (both in page units) with a small slack. */
export function rasterCovers(
  raster: { rect: { x: number; y: number; width: number; height: number } } | null,
  view: { x: number; y: number; width: number; height: number },
): boolean {
  if (!raster) return false;
  const rect = raster.rect;
  const slack = 0.5;
  return (
    rect.x <= view.x + slack &&
    rect.y <= view.y + slack &&
    rect.x + rect.width >= view.x + view.width - slack &&
    rect.y + rect.height >= view.y + view.height - slack
  );
}

/**
 * The part of the viewport that lies over the page, in page units. Clamping to
 * the page matters: at the fit view the viewport is wider than the drawing, and
 * the empty margin beside the sheet must not count as uncovered content.
 */
export function visiblePageRect(
  pageSize: PageSize,
  zoom: number,
  panX: number,
  panY: number,
  width: number,
  height: number,
): { x: number; y: number; width: number; height: number } {
  if (!Number.isFinite(zoom) || zoom <= 0) return { x: 0, y: 0, width: 0, height: 0 };
  const left = Math.max(0, -panX / zoom);
  const top = Math.max(0, -panY / zoom);
  const right = Math.min(pageSize.width, (width - panX) / zoom);
  const bottom = Math.min(pageSize.height, (height - panY) / zoom);
  return {
    x: left,
    y: top,
    width: Math.max(0, right - left),
    height: Math.max(0, bottom - top),
  };
}

/**
 * True when the raster still describes this page, source, zoom and pixel
 * density, and its crop contains the visible page area.
 */
export function rasterMatchesView(
  raster: RasterResultView | null,
  rendered: RenderedView | null,
  page: number,
  zoom: number,
  dpr: number,
  view: { x: number; y: number; width: number; height: number },
  pageId?: string | null,
  contentKey?: string,
): boolean {
  if (!raster || !rendered) return false;
  if (rendered.page !== page || rendered.zoom !== zoom || rendered.dpr !== dpr) return false;
  if (pageId !== undefined && rendered.pageId !== pageId) return false;
  if (contentKey !== undefined && rendered.contentKey !== contentKey) return false;
  if (raster.pageNumber !== page) return false;
  return rasterCovers(raster, view);
}

export interface RasterViewSnapshot {
  page: number;
  pageId: string | null;
  zoom: number;
  panX: number;
  panY: number;
  dpr: number;
  width: number;
  height: number;
  contentKey: string;
}

export interface RasterViewSource {
  page(): number;
  pageId(): string | null;
  zoom(): number;
  panX(): number;
  panY(): number;
  dpr(): number;
  width(): number;
  height(): number;
  contentKey?: () => string;
}

export function rasterViewSnapshot(source: RasterViewSource): RasterViewSnapshot {
  return {
    page: source.page(),
    pageId: source.pageId(),
    zoom: source.zoom(),
    panX: source.panX(),
    panY: source.panY(),
    dpr: source.dpr(),
    width: source.width(),
    height: source.height(),
    contentKey: source.contentKey?.() ?? "",
  };
}

export function sameRasterView(a: RasterViewSnapshot | null, b: RasterViewSnapshot): boolean {
  return (
    a !== null &&
    a.page === b.page &&
    a.pageId === b.pageId &&
    a.zoom === b.zoom &&
    a.panX === b.panX &&
    a.panY === b.panY &&
    a.dpr === b.dpr &&
    a.width === b.width &&
    a.height === b.height &&
    a.contentKey === b.contentKey
  );
}
