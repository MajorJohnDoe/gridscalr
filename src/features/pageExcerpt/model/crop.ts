export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type CropHandle = "nw" | "ne" | "sw" | "se";

export const CROP_HANDLES: readonly CropHandle[] = ["nw", "ne", "sw", "se"];
export const MIN_CROP_WIDTH = 16;

function clamp(value: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.min(max, Math.max(min, value));
}

function validSize(width: number, height: number): boolean {
  return Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0;
}

/** Largest frame with `aspect` (width / height) centered on the source page. */
export function largestCenteredCrop(
  sourceWidth: number,
  sourceHeight: number,
  aspect: number,
): CropRect {
  if (!validSize(sourceWidth, sourceHeight) || !Number.isFinite(aspect) || aspect <= 0) {
    return { x: 0, y: 0, width: 0, height: 0 };
  }
  const width = Math.min(sourceWidth, sourceHeight * aspect);
  const height = width / aspect;
  return {
    x: (sourceWidth - width) / 2,
    y: (sourceHeight - height) / 2,
    width,
    height,
  };
}

/** Clamps a rectangle to the source page without changing its aspect ratio. */
export function clampCrop(
  rect: CropRect,
  sourceWidth: number,
  sourceHeight: number,
  aspect?: number,
): CropRect {
  if (!validSize(sourceWidth, sourceHeight)) return { x: 0, y: 0, width: 0, height: 0 };
  let width = Math.min(Math.max(rect.width, 0), sourceWidth);
  let height = Math.min(Math.max(rect.height, 0), sourceHeight);
  if (aspect && Number.isFinite(aspect) && aspect > 0) {
    width = Math.min(width, sourceHeight * aspect);
    height = width / aspect;
  }
  const x = clamp(rect.x, 0, sourceWidth - width);
  const y = clamp(rect.y, 0, sourceHeight - height);
  return { x, y, width, height };
}

/**
 * Changes the frame's aspect ratio around the same center and area, then
 * clamps it to the source page.
 */
export function refitCropAspect(
  rect: CropRect,
  sourceWidth: number,
  sourceHeight: number,
  aspect: number,
): CropRect {
  if (!validSize(sourceWidth, sourceHeight) || !Number.isFinite(aspect) || aspect <= 0) {
    return { x: 0, y: 0, width: 0, height: 0 };
  }
  if (rect.width <= 0 || rect.height <= 0) {
    return largestCenteredCrop(sourceWidth, sourceHeight, aspect);
  }
  const centerX = rect.x + rect.width / 2;
  const centerY = rect.y + rect.height / 2;
  const area = rect.width * rect.height;
  let width = Math.sqrt(area * aspect);
  let height = width / aspect;
  const maxWidth = Math.min(sourceWidth, sourceHeight * aspect);
  const maxHeight = maxWidth / aspect;
  if (width > maxWidth) {
    width = maxWidth;
    height = maxHeight;
  }
  return {
    x: clamp(centerX - width / 2, 0, sourceWidth - width),
    y: clamp(centerY - height / 2, 0, sourceHeight - height),
    width,
    height,
  };
}

export function moveCrop(
  rect: CropRect,
  dx: number,
  dy: number,
  sourceWidth: number,
  sourceHeight: number,
): CropRect {
  const width = Math.min(rect.width, sourceWidth);
  const height = Math.min(rect.height, sourceHeight);
  return {
    x: clamp(rect.x + dx, 0, sourceWidth - width),
    y: clamp(rect.y + dy, 0, sourceHeight - height),
    width,
    height,
  };
}

function handleAt(rect: CropRect, handle: CropHandle): { x: number; y: number } {
  const west = handle === "nw" || handle === "sw";
  const north = handle === "nw" || handle === "ne";
  return {
    x: west ? rect.x : rect.x + rect.width,
    y: north ? rect.y : rect.y + rect.height,
  };
}

/**
 * Resizes from one corner while the opposite corner stays fixed. The pointer
 * is in source viewport coordinates; the frame always keeps its aspect ratio
 * and stays inside the source page.
 */
export function resizeCropToPointer(
  rect: CropRect,
  handle: CropHandle,
  pointerX: number,
  pointerY: number,
  sourceWidth: number,
  sourceHeight: number,
  aspect: number,
  minWidth = MIN_CROP_WIDTH,
): CropRect {
  if (!validSize(sourceWidth, sourceHeight) || !Number.isFinite(aspect) || aspect <= 0) {
    return rect;
  }
  const west = handle === "nw" || handle === "sw";
  const north = handle === "nw" || handle === "ne";
  const anchorX = west ? rect.x + rect.width : rect.x;
  const anchorY = north ? rect.y + rect.height : rect.y;
  const maxWidthByX = west ? anchorX : sourceWidth - anchorX;
  const maxHeightByY = north ? anchorY : sourceHeight - anchorY;
  const maxWidth = Math.max(0, Math.min(maxWidthByX, maxHeightByY * aspect));
  if (maxWidth <= 0) return rect;
  const corner = handleAt(rect, handle);
  const widthFromX = west ? anchorX - pointerX : pointerX - anchorX;
  const heightFromY = north ? anchorY - pointerY : pointerY - anchorY;
  // Follow the axis the pointer moved most, so dragging one edge straight
  // inward shrinks the frame instead of being held by the other edge.
  const movedX = Math.abs(pointerX - corner.x);
  const movedY = Math.abs(pointerY - corner.y);
  const wantedWidth = movedX >= movedY ? widthFromX : heightFromY * aspect;
  const minimum = Math.min(Math.max(minWidth, 1), maxWidth);
  const width = clamp(wantedWidth, minimum, maxWidth);
  const height = width / aspect;
  const x = west ? anchorX - width : anchorX;
  const y = north ? anchorY - height : anchorY;
  return clampCrop({ x, y, width, height }, sourceWidth, sourceHeight, aspect);
}

/** Keyboard resize: move the focused corner by a source-space step. */
export function resizeCropByStep(
  rect: CropRect,
  handle: CropHandle,
  dx: number,
  dy: number,
  sourceWidth: number,
  sourceHeight: number,
  aspect: number,
  minWidth = MIN_CROP_WIDTH,
): CropRect {
  const corner = handleAt(rect, handle);
  return resizeCropToPointer(
    rect,
    handle,
    corner.x + dx,
    corner.y + dy,
    sourceWidth,
    sourceHeight,
    aspect,
    minWidth,
  );
}

export function cropHandlePoint(rect: CropRect, handle: CropHandle): { x: number; y: number } {
  return handleAt(rect, handle);
}
