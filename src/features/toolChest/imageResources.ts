import { normalizeSha256 } from "../../model/assets";
import type { ContentResource, Project, ToolChestTool } from "../../model/types";
import { store } from "../../state/store";
import { findLocalImageResource } from "./io/localResourceLookup";
import {
  imageResourceFromAsset,
  imageToolResourceRef,
  isUsableImageResource,
  type ImageToolResourceRef,
} from "./model/imageTool";
import type { ToolChestSource } from "./model/sourceFilter";

/**
 * Resolves an image tool's content hash against its own home. Project sets
 * read `project.assets` only and never touch the local resource snapshot;
 * computer sets use a read-only by-hash lookup over the library snapshot,
 * cloning only the matched record when data is needed. A missing or
 * malformed reference resolves to null so callers can degrade safely.
 */

function projectResourceForRef(
  project: Project | null,
  ref: ImageToolResourceRef,
): ContentResource | null {
  if (!project) return null;
  for (const asset of Object.values(project.assets ?? {})) {
    if (normalizeSha256(asset.sha256) !== ref.assetHash) continue;
    const resource = imageResourceFromAsset(asset);
    if (resource && resource.kind === ref.assetKind && isUsableImageResource(resource)) {
      return resource;
    }
  }
  return null;
}

export function resolveImageToolResource(
  tool: ToolChestTool,
  home: ToolChestSource,
  project: Project | null = store.project,
  localResources?: readonly ContentResource[],
): ContentResource | null {
  const ref = imageToolResourceRef(tool);
  if (!ref) return null;
  if (home === "project") return projectResourceForRef(project, ref);
  if (localResources) {
    for (const resource of localResources) {
      if (normalizeSha256(resource.sha256) !== ref.assetHash) continue;
      if (resource.kind !== ref.assetKind) continue;
      if (isUsableImageResource(resource)) return resource;
    }
    return null;
  }
  const resource = findLocalImageResource(ref.assetHash, ref.assetKind);
  if (!resource || !isUsableImageResource(resource)) return null;
  return structuredClone(resource);
}

export function imageToolResourceMissing(
  tool: ToolChestTool,
  home: ToolChestSource,
  project: Project | null = store.project,
): boolean {
  const ref = imageToolResourceRef(tool);
  if (!ref) return true;
  if (home === "project") return projectResourceForRef(project, ref) === null;
  const resource = findLocalImageResource(ref.assetHash, ref.assetKind);
  return !resource || !isUsableImageResource(resource);
}
