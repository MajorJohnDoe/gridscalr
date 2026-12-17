import { normalizeSha256 } from "../../model/assets";
import { makeId } from "../../model/ids";
import type { ImageAsset, MarkupItem, Point, Project } from "../../model/types";
import { resolveImageToolResource } from "./imageResources";
import { imageAssetFromResource } from "./io/resourceHash";
import {
  buildPlacedImageItem,
  createArmedImageState,
  effectiveImageSettings,
  type ArmedImageState,
} from "./model/imagePlacement";
import { findProjectAssetForResource, isUsableImageResource } from "./model/imageTool";
import type { ToolChestSource } from "./model/sourceFilter";
import type { ArmedTool } from "./model/armed";

/**
 * Image-tool placement helpers split from `placing.ts` to keep that controller
 * within the module budget. Builds the independent image item and, when the
 * resource is not registered yet, the matching project asset for the same
 * mutation (one undo step).
 */

export function createImageArmedState(
  tool: NonNullable<ArmedTool["tool"]>,
  source: ToolChestSource,
  project: Project,
): ArmedImageState | undefined {
  if (tool.type !== "image") return undefined;
  return createArmedImageState(tool, resolveImageToolResource(tool, source, project) ?? undefined);
}

export interface PreparedImagePlacement {
  item: MarkupItem;
  newAsset?: ImageAsset;
}

export function prepareImagePlacement(
  armed: ArmedTool,
  project: Project,
  anchor: Point,
  pageId: string,
  now: string,
): PreparedImagePlacement | null {
  if (armed.tool.type !== "image") return null;
  const imageState = armed.image ?? createArmedImageState(armed.tool);
  const resource = imageState.resource;
  if (!resource || !isUsableImageResource(resource)) return null;
  const existing = findProjectAssetForResource(project.assets, resource);
  const assetId = existing?.id ?? makeId("img");
  const item = buildPlacedImageItem({
    assetId,
    anchor,
    pageId,
    now,
    newId: makeId("item"),
    settings: effectiveImageSettings(imageState),
    label: resource.name,
  });
  const newAsset = existing ? undefined : imageAssetFromResource(resource, assetId);
  return { item, ...(newAsset ? { newAsset } : {}) };
}

/** Records the final-byte hash on a reused legacy project asset during placement. */
export function backfillPlacedImageAsset(
  project: Project,
  item: MarkupItem,
  armed: ArmedTool,
): void {
  if (item.kind !== "image" || !item.image || armed.tool.type !== "image") return;
  const existing = project.assets[item.image.assetId];
  const resource = armed.image?.resource;
  if (!existing || !resource) return;
  if (normalizeSha256(existing.sha256) !== normalizeSha256(resource.sha256)) {
    existing.sha256 = resource.sha256;
    if (existing.kind !== resource.kind) existing.kind = resource.kind;
  }
}
