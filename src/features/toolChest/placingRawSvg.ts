import { normalizeSha256 } from "../../model/assets";
import { makeId } from "../../model/ids";
import type { ContentResource, ImageAsset, MarkupItem, Point, Project } from "../../model/types";
import type { RawSvgRasterLookupInput } from "../rawSvgRaster";
import { imageAssetFromResource } from "./io/resourceHash";
import { isUsableRawSvgResource } from "./model/rawSvgTool";
import { findProjectAssetForResource } from "./model/svgTool";
import { SVG_ITEM_COLOR, buildPlacedSvgItem, type SvgToolSettings } from "./model/svgPlacement";

/**
 * Raw SVG fallback placement helpers (ADR 0021, Phase 4): builds the ordinary
 * annotation image item, registers an existing local rawSvg resource as a
 * project asset in the caller's mutation (one undo step) and supplies the
 * armed/default `#7aa2f7` colour for the raster ghost/render lookup. Never
 * touches raw markup.
 */

export interface PreparedRawSvgPlacement {
  item: MarkupItem;
  newAsset?: ImageAsset;
}

export function prepareRawSvgPlacement(input: {
  resource: ContentResource | null;
  settings: SvgToolSettings;
  project: Project;
  anchor: Point;
  pageId: string;
  now: string;
}): PreparedRawSvgPlacement | null {
  const resource = input.resource;
  if (!isUsableRawSvgResource(resource)) return null;
  const existing = findProjectAssetForResource(input.project.assets, resource);
  const assetId = existing?.id ?? makeId("img");
  const item = buildPlacedSvgItem({
    assetId,
    anchor: input.anchor,
    pageId: input.pageId,
    now: input.now,
    newId: makeId("item"),
    settings: input.settings,
    label: resource.name,
  });
  const newAsset = existing ? undefined : imageAssetFromResource(resource, assetId);
  return { item, ...(newAsset ? { newAsset } : {}) };
}

/** Records canonical hash/data on a reused project rawSvg asset. */
export function backfillPlacedRawSvgAsset(
  project: Project,
  item: MarkupItem,
  resource: ContentResource,
): void {
  if (item.kind !== "image" || !item.image || !isUsableRawSvgResource(resource)) return;
  const existing = project.assets[item.image.assetId];
  if (!existing) return;
  if (normalizeSha256(existing.sha256) !== normalizeSha256(resource.sha256)) {
    existing.sha256 = resource.sha256;
  }
  if (existing.kind !== resource.kind) existing.kind = resource.kind;
  if (resource.data && !existing.data) existing.data = resource.data;
}

/** Ghost raster lookup input for an armed raw fallback tool with default colour. */
export function rawSvgGhostInput(
  resource: ContentResource | null | undefined,
  toolId: string,
  settings: Pick<SvgToolSettings, "widthPt" | "heightPt">,
): RawSvgRasterLookupInput | undefined {
  if (!isUsableRawSvgResource(resource)) return undefined;
  return {
    sha256: resource.sha256,
    data: resource.data,
    width: resource.width,
    height: resource.height,
    widthPt: settings.widthPt,
    heightPt: settings.heightPt,
    color: SVG_ITEM_COLOR,
    placementKey: `ghost:${toolId}`,
  };
}
