export interface ExcerptView {
  zoom: number;
  panX: number;
  panY: number;
}

export interface ViewPoint {
  x: number;
  y: number;
}

export const MIN_VIEW_ZOOM = 0.02;
export const MAX_VIEW_ZOOM = 16;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Fits the whole source page inside the stage, centered, with breathing room. */
export function fitView(
  sourceWidth: number,
  sourceHeight: number,
  stageWidth: number,
  stageHeight: number,
  padding = 28,
): ExcerptView {
  const width = Math.max(sourceWidth, 1);
  const height = Math.max(sourceHeight, 1);
  const availableWidth = Math.max(1, stageWidth - padding * 2);
  const availableHeight = Math.max(1, stageHeight - padding * 2);
  const zoom = clamp(
    Math.min(availableWidth / width, availableHeight / height),
    MIN_VIEW_ZOOM,
    MAX_VIEW_ZOOM,
  );
  return { zoom, panX: 0, panY: 0 };
}

/** Maps a source viewport point to stage pixels. Pan is zero when centered. */
export function sourceToStage(
  point: ViewPoint,
  sourceWidth: number,
  sourceHeight: number,
  stageWidth: number,
  stageHeight: number,
  view: ExcerptView,
): ViewPoint {
  return {
    x: stageWidth / 2 + view.panX + (point.x - sourceWidth / 2) * view.zoom,
    y: stageHeight / 2 + view.panY + (point.y - sourceHeight / 2) * view.zoom,
  };
}

/** Maps a stage pixel to source viewport coordinates. */
export function stageToSource(
  point: ViewPoint,
  sourceWidth: number,
  sourceHeight: number,
  stageWidth: number,
  stageHeight: number,
  view: ExcerptView,
): ViewPoint {
  return {
    x: (point.x - stageWidth / 2 - view.panX) / view.zoom + sourceWidth / 2,
    y: (point.y - stageHeight / 2 - view.panY) / view.zoom + sourceHeight / 2,
  };
}

export function panView(view: ExcerptView, dx: number, dy: number): ExcerptView {
  return { zoom: view.zoom, panX: view.panX + dx, panY: view.panY + dy };
}

/** Zooms by `factor` while keeping the source point under `stagePoint` fixed. */
export function zoomViewAt(
  view: ExcerptView,
  sourceWidth: number,
  sourceHeight: number,
  stageWidth: number,
  stageHeight: number,
  stagePoint: ViewPoint,
  factor: number,
): ExcerptView {
  if (!(factor > 0) || !Number.isFinite(factor)) return view;
  const source = stageToSource(
    stagePoint,
    sourceWidth,
    sourceHeight,
    stageWidth,
    stageHeight,
    view,
  );
  const zoom = clamp(view.zoom * factor, MIN_VIEW_ZOOM, MAX_VIEW_ZOOM);
  return {
    zoom,
    panX: stagePoint.x - stageWidth / 2 - (source.x - sourceWidth / 2) * zoom,
    panY: stagePoint.y - stageHeight / 2 - (source.y - sourceHeight / 2) * zoom,
  };
}

/** Two-finger pinch/pan: keeps `startSource` under the current midpoint. */
export function pinchView(
  startView: ExcerptView,
  startSource: ViewPoint,
  currentMidpoint: ViewPoint,
  scaleFactor: number,
  sourceWidth: number,
  sourceHeight: number,
  stageWidth: number,
  stageHeight: number,
): ExcerptView {
  if (!(scaleFactor > 0) || !Number.isFinite(scaleFactor)) return startView;
  const zoom = clamp(startView.zoom * scaleFactor, MIN_VIEW_ZOOM, MAX_VIEW_ZOOM);
  return {
    zoom,
    panX: currentMidpoint.x - stageWidth / 2 - (startSource.x - sourceWidth / 2) * zoom,
    panY: currentMidpoint.y - stageHeight / 2 - (startSource.y - sourceHeight / 2) * zoom,
  };
}
