import { normalizeSha256 } from "../../model/assets";
import { makeId } from "../../model/ids";
import type { ContentResource, ImageAsset, MarkupItem, Point, Project } from "../../model/types";
import { resolveSvgToolResource } from "./svgResources";
import { imageAssetFromResource } from "./io/resourceHash";
import {
  SVG_ITEM_COLOR,
  buildPlacedSvgItem,
  createArmedSvgState,
  effectiveSvgSettings,
  svgPlacementPoints,
  type ArmedSvgState,
} from "./model/svgPlacement";
import type { Draft } from "../../canvas/draftRenderer";
import { isUsableRawSvgResource } from "./model/rawSvgTool";
import { findProjectAssetForResource, isUsableSvgResource } from "./model/svgTool";
import type { ToolChestSource } from "./model/sourceFilter";
import type { ArmedTool } from "./model/armed";
import {
  backfillPlacedRawSvgAsset,
  prepareRawSvgPlacement,
  rawSvgGhostInput,
} from "./placingRawSvg";

/**
 * SVG tool placement helpers (ADR 0020; schema 33 raw fallback via
 * `placingRawSvg.ts`): resolves the home-scoped artwork, builds the
 * independent annotation image item and registers a missing project SVG asset
 * in the same mutation (one undo step).
 */

export function createSvgArmedState(
  tool: NonNullable<ArmedTool["tool"]>,
  source: ToolChestSource,
  project: Project,
): ArmedSvgState | undefined {
  if (tool.type !== "svg") return undefined;
  const resource = resolveSvgToolResource(tool, source, project);
  return createArmedSvgState(tool, resource ?? undefined);
}

export interface PreparedSvgPlacement {
  item: MarkupItem;
  newAsset?: ImageAsset;
}

export function prepareSvgPlacement(
  armed: ArmedTool,
  project: Project,
  anchor: Point,
  pageId: string,
  now: string,
): PreparedSvgPlacement | null {
  if (armed.tool.type !== "svg") return null;
  const svgState = armed.svg ?? createArmedSvgState(armed.tool);
  const resource = svgState.resource;
  if (!resource) return null;
  const settings = effectiveSvgSettings(svgState);
  if (resource.kind === "rawSvg") {
    return prepareRawSvgPlacement({ resource, settings, project, anchor, pageId, now });
  }
  if (!isUsableSvgResource(resource) || !resource.svg) return null;
  const existing = findProjectAssetForResource(project.assets, resource);
  const assetId = existing?.id ?? makeId("img");
  const item = buildPlacedSvgItem({
    assetId,
    anchor,
    pageId,
    now,
    newId: makeId("item"),
    settings,
    label: resource.name,
  });
  const newAsset = existing ? undefined : imageAssetFromResource(resource, assetId);
  return { item, ...(newAsset ? { newAsset } : {}) };
}

/** Records the canonical hash/artwork on a reused project SVG asset. */
export function backfillPlacedSvgAsset(project: Project, item: MarkupItem, armed: ArmedTool): void {
  if (item.kind !== "image" || !item.image || armed.tool.type !== "svg") return;
  const resource = armed.svg?.resource;
  if (!resource) return;
  if (resource.kind === "rawSvg") {
    backfillPlacedRawSvgAsset(project, item, resource);
    return;
  }
  const existing = project.assets[item.image.assetId];
  if (!existing) return;
  if (normalizeSha256(existing.sha256) !== normalizeSha256(resource.sha256)) {
    existing.sha256 = resource.sha256;
  }
  if (existing.kind !== resource.kind) existing.kind = resource.kind;
  if (resource.kind === "svg" && resource.svg && !existing.svg) {
    existing.svg = structuredClone(resource.svg);
  }
}

function usableSvgResource(
  resource: ContentResource | null | undefined,
): resource is ContentResource {
  if (!resource) return false;
  if (resource.kind === "rawSvg") return isUsableRawSvgResource(resource);
  return resource.kind === "svg" && isUsableSvgResource(resource);
}

/** Ghost draft for an armed SVG tool (vector or raw raster fallback). */
export function buildSvgGhostDraft(
  armed: ArmedTool,
  anchor: Point,
): Extract<Draft, { kind: "toolChestSvg" }> | null {
  if (armed.tool.type !== "svg") return null;
  const svg = armed.svg ?? createArmedSvgState(armed.tool);
  const settings = effectiveSvgSettings(svg);
  const points = svgPlacementPoints(anchor, settings);
  const resource = svg.resource;
  const rawSvg = rawSvgGhostInput(resource, armed.tool.id, settings);
  const artwork = usableSvgResource(resource) && resource.kind === "svg" ? resource.svg : undefined;
  return {
    kind: "toolChestSvg",
    points,
    cursor: anchor,
    ...(artwork ? { artwork } : {}),
    ...(rawSvg ? { rawSvg } : {}),
    defaultColor: SVG_ITEM_COLOR,
    opacity: settings.opacity,
    rotation: settings.rotation,
  };
}
