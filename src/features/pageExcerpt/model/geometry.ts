import type { CropRect } from "./crop";

export interface PdfBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type PdfMatrix = readonly [number, number, number, number, number, number];
export type ViewBox = readonly [number, number, number, number];

export interface PageGeometry {
  viewBox: ViewBox;
  width: number;
  height: number;
  transform: PdfMatrix;
}

export interface PdfBoundingBox {
  left: number;
  bottom: number;
  right: number;
  top: number;
}

export interface PdfPlacement {
  bbox: PdfBoundingBox;
  x: number;
  y: number;
  scale: number;
  angle: number;
}

function normalizeRotation(rotation: number): number {
  if (!Number.isFinite(rotation) || rotation % 90 !== 0) return 0;
  const normalized = rotation % 360;
  return normalized < 0 ? normalized + 360 : normalized;
}

function boxBounds(box: PdfBox): ViewBox {
  return [box.x, box.y, box.x + box.width, box.y + box.height];
}

/** PDF.js intersects MediaBox and CropBox; an empty intersection falls back to MediaBox. */
export function pageViewBox(mediaBox: PdfBox, cropBox?: PdfBox | null): ViewBox {
  const media = boxBounds(mediaBox);
  if (!cropBox) return media;
  const crop = boxBounds(cropBox);
  const same = crop.every((value, index) => value === media[index]);
  if (same) return media;
  const view: ViewBox = [
    Math.max(media[0], crop[0]),
    Math.max(media[1], crop[1]),
    Math.min(media[2], crop[2]),
    Math.min(media[3], crop[3]),
  ];
  if (view[2] > view[0] && view[3] > view[1]) return view;
  return media;
}

/**
 * Pure counterpart of PDF.js `page.getViewport({ scale: 1 })`, including page
 * rotation, crop-box offset and UserUnit, so crops drawn in the preview map
 * exactly to PDF coordinates when deriving the excerpt.
 */
export function pageGeometry(
  mediaBox: PdfBox,
  cropBox: PdfBox | null | undefined,
  rotation: number,
  userUnit = 1,
): PageGeometry {
  const viewBox = pageViewBox(mediaBox, cropBox);
  const [x0, y0, x1, y1] = viewBox;
  const unit = Number.isFinite(userUnit) && userUnit > 0 ? userUnit : 1;
  const centerX = (x0 + x1) / 2;
  const centerY = (y0 + y1) / 2;
  let rotateA: number;
  let rotateB: number;
  let rotateC: number;
  let rotateD: number;
  switch (normalizeRotation(rotation)) {
    case 180:
      rotateA = -1;
      rotateB = 0;
      rotateC = 0;
      rotateD = 1;
      break;
    case 90:
      rotateA = 0;
      rotateB = 1;
      rotateC = 1;
      rotateD = 0;
      break;
    case 270:
      rotateA = 0;
      rotateB = -1;
      rotateC = -1;
      rotateD = 0;
      break;
    default:
      rotateA = 1;
      rotateB = 0;
      rotateC = 0;
      rotateD = -1;
      break;
  }
  let offsetCanvasX: number;
  let offsetCanvasY: number;
  let width: number;
  let height: number;
  if (rotateA === 0) {
    offsetCanvasX = Math.abs(centerY - y0) * unit;
    offsetCanvasY = Math.abs(centerX - x0) * unit;
    width = (y1 - y0) * unit;
    height = (x1 - x0) * unit;
  } else {
    offsetCanvasX = Math.abs(centerX - x0) * unit;
    offsetCanvasY = Math.abs(centerY - y0) * unit;
    width = (x1 - x0) * unit;
    height = (y1 - y0) * unit;
  }
  const transform: PdfMatrix = [
    rotateA * unit,
    rotateB * unit,
    rotateC * unit,
    rotateD * unit,
    offsetCanvasX - rotateA * unit * centerX - rotateC * unit * centerY,
    offsetCanvasY - rotateB * unit * centerX - rotateD * unit * centerY,
  ];
  return { viewBox, width, height, transform };
}

/** Inverse of a PDF.js viewport transform: viewport point to PDF point. */
export function viewportToPdf(
  transform: PdfMatrix,
  u: number,
  v: number,
): { x: number; y: number } {
  const [a, b, c, d, e, f] = transform;
  const det = a * d - b * c;
  if (Math.abs(det) < 1e-12) throw new Error("singular-page-transform");
  const x = (d * (u - e) - c * (v - f)) / det;
  const y = (-b * (u - e) + a * (v - f)) / det;
  return { x, y };
}

export function cropToPdfBbox(crop: CropRect, transform: PdfMatrix): PdfBoundingBox {
  const corners = [
    viewportToPdf(transform, crop.x, crop.y),
    viewportToPdf(transform, crop.x + crop.width, crop.y),
    viewportToPdf(transform, crop.x, crop.y + crop.height),
    viewportToPdf(transform, crop.x + crop.width, crop.y + crop.height),
  ];
  const xs = corners.map((point) => point.x);
  const ys = corners.map((point) => point.y);
  return {
    left: Math.min(...xs),
    bottom: Math.min(...ys),
    right: Math.max(...xs),
    top: Math.max(...ys),
  };
}

/**
 * Placement for pdf-lib `drawPage`: embed the source page with `bbox`, then
 * draw it at `(x, y)` scaled by `scale` and rotated by `angle`. The crop's
 * top-left maps to the target page's top-left in PDF page space.
 */
export function pdfPlacement(
  crop: CropRect,
  targetWidth: number,
  transform: PdfMatrix,
): PdfPlacement {
  if (!(crop.width > 0) || !(crop.height > 0)) {
    throw new Error("empty-excerpt-crop");
  }
  const [ta, tb, tc, td, te, tf] = transform;
  const scale = targetWidth / crop.width;
  const bbox = cropToPdfBbox(crop, transform);
  const a = scale * ta;
  const b = -scale * tb;
  const c = scale * tc;
  const d = -scale * td;
  const e = scale * (te - crop.x);
  const f = scale * (crop.y + crop.height - tf);
  const x = a * bbox.left + c * bbox.bottom + e;
  const y = b * bbox.left + d * bbox.bottom + f;
  return {
    bbox,
    x,
    y,
    scale: Math.hypot(a, b),
    angle: (Math.atan2(b, a) * 180) / Math.PI,
  };
}
