import { canonicalJson, normalizeSha256 } from "../../../model/assets";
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

function normalizeAssetHash(asset: Pick<ImageAsset, "sha256">): string {
  return normalizeSha256(asset.sha256) ?? "";
}

/**
 * Adds missing content-addressed resources to a project's assets map in the
 * caller's mutation (one undo step), deduping against existing hashes.
 */
export function addProjectResources(
  project: Project,
  resources: readonly ContentResource[],
  newAssetId: (resource: ContentResource) => string,
): ImageAsset[] {
  const plan = planProjectResourceImport(project, resources);
  // A matched pre-31 asset may lack its content address; record the final-byte
  // hash and kind so every later lookup deduplicates by hash alone.
  for (const asset of plan.existing) {
    const resource = resources.find(
      (candidate) =>
        (candidate.kind !== "svg" &&
          candidate.data &&
          asset.mime === candidate.mime &&
          asset.data === candidate.data) ||
        (candidate.kind === "svg" &&
          candidate.svg !== undefined &&
          asset.mime === "image/svg+xml" &&
          asset.svg !== undefined &&
          canonicalJson(asset.svg) === canonicalJson(candidate.svg)) ||
        normalizeAssetHash(asset) === normalizeAssetHash(candidate),
    );
    if (!resource) continue;
    if (normalizeAssetHash(asset) !== resource.sha256) asset.sha256 = resource.sha256;
    if (asset.kind !== resource.kind) asset.kind = resource.kind;
    if (resource.kind === "svg" && resource.svg && !asset.svg) {
      asset.svg = structuredClone(resource.svg);
    }
  }
  const added: ImageAsset[] = [];
  for (const resource of plan.missing) {
    const id = newAssetId(resource);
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
