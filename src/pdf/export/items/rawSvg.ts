import { degrees, type PDFPage } from "pdf-lib";
import type { PageViewport } from "pdfjs-dist";
import {
  RAW_SVG_EXPORT_DPI,
  exportRasterTarget,
  normalizeRawSvgDefaultColor,
  rawSvgAssetSource,
  rawSvgRasterKey,
} from "../../../features/rawSvgRaster";
import { expandRect } from "../../../model/geometry";
import { imageOpacity } from "../../../model/images";
import { resolveItemColor } from "../../../model/layers";
import type { MarkupItem, Project } from "../../../model/types";
import { clamp, itemRectCorners, pdfRectFromCorners } from "../geometry";
import type { ExportImages } from "../types";

/**
 * PDF adapter for schema 33 raw SVG items (ADR 0021): raw fallback is always a
 * raster image, embedded from the exact 300 DPI-capped PNG bytes under a key
 * shared with `embedImages`. Normalized SVG vector export is a separate path.
 */

export function rawSvgEmbeddedImageKey(rasterKey: string): string {
  return `rawSvg:${rasterKey}`;
}

export function rawSvgItemEmbeddedKey(project: Project, item: MarkupItem): string | null {
  if (item.kind !== "image" || !item.image || item.points.length < 2) return null;
  const asset = project.assets[item.image.assetId];
  if (!asset || asset.kind !== "rawSvg") return null;
  const source = rawSvgAssetSource(asset);
  const color = normalizeRawSvgDefaultColor(resolveItemColor(item));
  if (!source || !color) return null;
  const rect = expandRect(item.points[0], item.points[1]);
  const target = exportRasterTarget(rect.width, rect.height, RAW_SVG_EXPORT_DPI, {
    width: source.width,
    height: source.height,
  });
  const key = rawSvgRasterKey(source.sha256, target.targetWidth, target.targetHeight, color);
  return key ? rawSvgEmbeddedImageKey(key) : null;
}

export function drawRawSvgImageItem(
  page: PDFPage,
  viewport: PageViewport,
  project: Project,
  item: MarkupItem,
  layerOpacity: number,
  images: ExportImages,
): void {
  if (item.kind !== "image" || !item.image || item.points.length < 2) return;
  const key = rawSvgItemEmbeddedKey(project, item);
  if (!key) return;
  const image = images.get(key);
  if (!image) return;
  const rect = pdfRectFromCorners(viewport, itemRectCorners(item));
  page.drawImage(image, {
    x: rect.x,
    y: rect.y,
    width: rect.width,
    height: rect.height,
    rotate: degrees(rect.angle),
    opacity: clamp(layerOpacity * imageOpacity(item), 0, 1),
  });
}
