/**
 * PNG view-export preparation: awaits every visible raw SVG item's display
 * bucket (quantized by the current zoom/DPR) and fails explicitly if one cannot
 * be produced, never exporting a placeholder or black rectangle.
 */

import type { Project } from "../../model/types";
import {
  RAW_SVG_RASTER_INVALID_ASSET_CODE,
  displayRasterTarget,
  normalizeRawSvgDefaultColor,
  rawSvgRasterKey,
  type RawSvgAssetSource,
} from "./model";
import { collectVisibleRawSvgItems } from "./items";
import { rawSvgRasterController } from "./controller";
import { rawSvgExportFailureMessage, type RawSvgExportFailure } from "./messages";

interface PreparedGroup {
  source: RawSvgAssetSource;
  targetWidth: number;
  targetHeight: number;
  color: string;
  names: string[];
}

export async function prepareRawSvgPageRasters(
  project: Project | null,
  pageId: string | null,
  view: { zoom: number; dpr: number },
  controller: Pick<typeof rawSvgRasterController, "renderRaster"> = rawSvgRasterController,
): Promise<void> {
  if (!project || !pageId) return;
  const items = collectVisibleRawSvgItems(project, { pageIds: new Set([pageId]) });
  if (!items.length) return;
  const failures: RawSvgExportFailure[] = [];
  const groups = new Map<string, PreparedGroup>();
  for (const entry of items) {
    if (!entry.source) {
      failures.push({ name: entry.name, code: RAW_SVG_RASTER_INVALID_ASSET_CODE });
      continue;
    }
    const color = normalizeRawSvgDefaultColor(entry.defaultColor);
    if (!color) {
      failures.push({ name: entry.name, code: "svgInvalidColor" });
      continue;
    }
    const target = displayRasterTarget({
      widthPt: entry.widthPt,
      heightPt: entry.heightPt,
      zoom: view.zoom,
      dpr: view.dpr,
    });
    const key = rawSvgRasterKey(
      entry.source.sha256,
      target.targetWidth,
      target.targetHeight,
      color,
    );
    if (!key) {
      failures.push({ name: entry.name, code: "svgOutputTooLarge", detail: "target" });
      continue;
    }
    const existing = groups.get(key);
    if (existing) {
      existing.names.push(entry.name);
      continue;
    }
    groups.set(key, {
      source: entry.source,
      targetWidth: target.targetWidth,
      targetHeight: target.targetHeight,
      color,
      names: [entry.name],
    });
  }
  const results = await Promise.all(
    [...groups.values()].map(async (group) => ({
      group,
      outcome: await controller.renderRaster({
        sha256: group.source.sha256,
        data: group.source.data,
        width: group.source.width,
        height: group.source.height,
        targetWidth: group.targetWidth,
        targetHeight: group.targetHeight,
        color: group.color,
      }),
    })),
  );
  for (const { group, outcome } of results) {
    if (outcome.ok) continue;
    for (const name of group.names) {
      failures.push({
        name,
        code: outcome.failure.code,
        detail: outcome.failure.detail,
      });
    }
  }
  if (failures.length) throw new Error(rawSvgExportFailureMessage(failures));
}
