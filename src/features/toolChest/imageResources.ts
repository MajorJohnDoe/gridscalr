import { normalizeSha256 } from "../../model/assets";
import type { ContentResource, Project, ToolChestTool } from "../../model/types";
import { store } from "../../state/store";
import { getLocalLibraryResources } from "./io/localLibrary";
import {
  imageResourceFromAsset,
  imageToolResourceRef,
  isUsableImageResource,
} from "./model/imageTool";
import type { ToolChestSource } from "./model/sourceFilter";

/**
 * Resolves an image tool's content hash against its own home. Project sets
 * read `project.assets`; computer sets read the local resource layer. A
 * missing or malformed reference resolves to null so callers can degrade
 * safely instead of drawing a placeholder rectangle or crashing.
 */

export function resolveImageToolResource(
  tool: ToolChestTool,
  home: ToolChestSource,
  project: Project | null = store.project,
  localResources: readonly ContentResource[] = getLocalLibraryResources(),
): ContentResource | null {
  const ref = imageToolResourceRef(tool);
  if (!ref) return null;
  if (home === "project") {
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
  for (const resource of localResources) {
    if (normalizeSha256(resource.sha256) !== ref.assetHash) continue;
    if (resource.kind !== ref.assetKind) continue;
    if (isUsableImageResource(resource)) return resource;
  }
  return null;
}

export function imageToolResourceMissing(tool: ToolChestTool, home: ToolChestSource): boolean {
  return resolveImageToolResource(tool, home) === null;
}
