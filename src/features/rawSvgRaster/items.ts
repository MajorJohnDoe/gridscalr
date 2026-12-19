/**
 * Visible raw SVG project-item scan shared by PNG preparation and PDF export
 * (ADR 0021, Phase 3). Follows the ordinary image-item visibility rules: hidden
 * items/layers and zero-opacity layers are skipped, optional viewport bounds
 * cull offscreen items like the canvas, locked items and selected layers remain
 * eligible, and background-mode raw items still follow annotation rendering.
 */

import { expandRect, itemBounds, type Bounds } from "../../model/geometry";
import { itemIsVisible, resolveItemColor } from "../../model/layers";
import { buildLayerHierarchy } from "../../model/layerHierarchy";
import type { ImageAsset, MarkupItem, Project } from "../../model/types";
import { rawSvgAssetSource, type RawSvgAssetSource } from "./model";

export interface RawSvgProjectItem {
  item: MarkupItem;
  asset: ImageAsset;
  source: RawSvgAssetSource | null;
  name: string;
  widthPt: number;
  heightPt: number;
  defaultColor: string;
}

export interface RawSvgProjectScan {
  pageIds: ReadonlySet<string>;
  layerIds?: ReadonlySet<string>;
  /** Optional page-space viewport bounds; matches canvas item culling. */
  visible?: Bounds;
}

function boundsOverlap(a: Bounds, b: Bounds): boolean {
  return a.min.x <= b.max.x && a.max.x >= b.min.x && a.min.y <= b.max.y && a.max.y >= b.min.y;
}

/** Collects visible raw SVG image items on the requested pages/layers. */
export function collectVisibleRawSvgItems(
  project: Project | null | undefined,
  scan: RawSvgProjectScan,
): RawSvgProjectItem[] {
  if (!project) return [];
  const hierarchy = buildLayerHierarchy(project.layers);
  const items: RawSvgProjectItem[] = [];
  for (const layer of project.layers) {
    if (scan.layerIds && !scan.layerIds.has(layer.id)) continue;
    if (layer.opacity <= 0) continue;
    for (const item of layer.items) {
      if (item.kind !== "image" || !item.image || item.points.length < 2) continue;
      if (!scan.pageIds.has(item.pageId) || !itemIsVisible(item, layer, hierarchy)) continue;
      if (scan.visible && !boundsOverlap(itemBounds(item), scan.visible)) continue;
      const asset = project.assets?.[item.image.assetId];
      if (!asset || asset.kind !== "rawSvg") continue;
      const rect = expandRect(item.points[0], item.points[1]);
      const name = asset.name.trim() || item.label?.trim() || "Artwork.svg";
      items.push({
        item,
        asset,
        source: rawSvgAssetSource(asset),
        name,
        widthPt: rect.width,
        heightPt: rect.height,
        defaultColor: resolveItemColor(item),
      });
    }
  }
  return items;
}
