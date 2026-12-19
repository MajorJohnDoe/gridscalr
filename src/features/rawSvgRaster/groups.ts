/**
 * Shared raw SVG render planning for PNG view export and PDF embedding
 * (ADR 0021, Phase 3): validation, colour/target keying, grouping and failure
 * aggregation live once so both export paths cannot drift.
 */

import type { RawSvgRenderOutcome, RawSvgRenderRequest } from "./types";
import {
  RAW_SVG_RASTER_INVALID_ASSET_CODE,
  normalizeRawSvgDefaultColor,
  rawSvgRasterKey,
  type RawSvgAssetSource,
  type RawSvgRasterTarget,
} from "./model";
import type { RawSvgProjectItem } from "./items";
import type { RawSvgExportFailure } from "./messages";

export interface RawSvgRenderGroup {
  key: string;
  source: RawSvgAssetSource;
  targetWidth: number;
  targetHeight: number;
  color: string;
  names: string[];
}

export interface RawSvgRenderPlan {
  groups: RawSvgRenderGroup[];
  failures: RawSvgExportFailure[];
}

export interface RawSvgRenderedGroup {
  group: RawSvgRenderGroup;
  outcome: RawSvgRenderOutcome;
}

export interface RawSvgGroupRenderer {
  renderRaster(request: RawSvgRenderRequest): Promise<RawSvgRenderOutcome>;
}

/** Validates visible raw SVG items and groups exact render targets by key. */
export function planRawSvgRenderGroups(
  items: readonly RawSvgProjectItem[],
  targetFor: (entry: RawSvgProjectItem, source: RawSvgAssetSource) => RawSvgRasterTarget,
): RawSvgRenderPlan {
  const failures: RawSvgExportFailure[] = [];
  const groups = new Map<string, RawSvgRenderGroup>();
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
    const target = targetFor(entry, entry.source);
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
      key,
      source: entry.source,
      targetWidth: target.targetWidth,
      targetHeight: target.targetHeight,
      color,
      names: [entry.name],
    });
  }
  return { groups: [...groups.values()], failures };
}

/** Runs every planned group once and aggregates structured render failures. */
export async function renderRawSvgGroups(
  groups: readonly RawSvgRenderGroup[],
  renderer: RawSvgGroupRenderer,
): Promise<{ rendered: RawSvgRenderedGroup[]; failures: RawSvgExportFailure[] }> {
  const rendered = await Promise.all(
    groups.map(async (group) => ({
      group,
      outcome: await renderer.renderRaster({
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
  const failures: RawSvgExportFailure[] = [];
  for (const { group, outcome } of rendered) {
    if (outcome.ok) continue;
    for (const name of group.names) {
      failures.push({ name, code: outcome.failure.code, detail: outcome.failure.detail });
    }
  }
  return { rendered, failures };
}
