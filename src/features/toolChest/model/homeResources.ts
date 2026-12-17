import type { ContentResource, ImageAsset, Project, ToolSet } from "../../../model/types";
import {
  collectSetAssetHashes,
  collectSetsAssetHashes,
  planProjectResourceImport,
  projectResourcesByHash,
  resourcesByHash,
  resourcesForHashes,
} from "./resources";

/**
 * Pure helpers bridging project assets and the local resource layer for
 * cross-home copies and imports (ADR 0019): project sets resolve resources
 * from `project.assets` by content hash; local sets resolve them from the
 * local library snapshot.
 */

export function resourcesForSetInHome(
  home: "project" | "local",
  set: ToolSet,
  project: Project | null,
  localResources: readonly ContentResource[],
): ContentResource[] {
  const hashes = collectSetAssetHashes(set);
  if (!hashes.length) return [];
  if (home === "project") {
    if (!project) return [];
    return resourcesForHashes(hashes, [...projectResourcesByHash(project).values()]);
  }
  return resourcesForHashes(hashes, localResources);
}

export function resourcesForImportedSets(
  plans: readonly ToolSet[],
  resources: readonly ContentResource[],
): ContentResource[] {
  return resourcesForHashes(collectSetsAssetHashes(plans), resources);
}

/**
 * Adds missing content-addressed resources to a project's assets map in the
 * caller's mutation (one undo step), deduping against existing hashes.
 */
export function addProjectResources(
  project: Project,
  resources: readonly ContentResource[],
  newAssetId: () => string,
): ImageAsset[] {
  const plan = planProjectResourceImport(project, resources);
  const added: ImageAsset[] = [];
  for (const resource of plan.missing) {
    const id = newAssetId();
    const asset: ImageAsset = {
      id,
      name: resource.name,
      kind: resource.kind,
      mime: resource.mime,
      sha256: resource.sha256,
      width: resource.width,
      height: resource.height,
      byteSize: resource.byteSize,
      data: resource.kind === "svg" ? "" : (resource.data ?? ""),
    };
    if (resource.kind === "svg" && resource.svg) asset.svg = structuredClone(resource.svg);
    project.assets[id] = asset;
    added.push(asset);
  }
  return added;
}

export function localResourceMap(resources: readonly ContentResource[]) {
  return resourcesByHash(resources);
}
