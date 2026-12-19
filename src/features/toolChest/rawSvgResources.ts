import { normalizeSha256 } from "../../model/assets";
import type { ContentResource, Project, ToolChestTool } from "../../model/types";
import { store } from "../../state/store";
import { findLocalImageResource } from "./io/localResourceLookup";
import {
  isUsableRawSvgResource,
  rawSvgResourceFromAsset,
  rawSvgToolResourceRef,
} from "./model/rawSvgTool";
import type { ToolChestSource } from "./model/sourceFilter";

/**
 * Home-scoped raw SVG fallback resource lookup (ADR 0021, Phase 4). Project
 * tools read `project.assets` only; computer tools read the local snapshot
 * index and clone only the matched record. A missing or malformed reference
 * resolves to null so callers can refuse placement without partial writes or
 * black rendering.
 */

export function projectRawSvgResourceByHash(
  project: Project | null,
  hash: string,
): ContentResource | null {
  const key = normalizeSha256(hash);
  if (!project || !key) return null;
  for (const asset of Object.values(project.assets ?? {})) {
    if (normalizeSha256(asset.sha256) !== key) continue;
    const resource = rawSvgResourceFromAsset(asset);
    if (resource && isUsableRawSvgResource(resource)) return resource;
  }
  return null;
}

export function projectHasRawSvgAsset(project: Project | null, hash: string): boolean {
  return projectRawSvgResourceByHash(project, hash) !== null;
}

export function localRawSvgResourceByHash(
  hash: string,
  localResources?: readonly ContentResource[],
): ContentResource | null {
  const key = normalizeSha256(hash);
  if (!key) return null;
  if (localResources) {
    for (const resource of localResources) {
      if (normalizeSha256(resource.sha256) !== key) continue;
      if (resource.kind !== "rawSvg") continue;
      if (isUsableRawSvgResource(resource)) return structuredClone(resource);
    }
    return null;
  }
  const resource = findLocalImageResource(key, "rawSvg");
  if (!resource || !isUsableRawSvgResource(resource)) return null;
  return structuredClone(resource);
}

function localRawSvgResourceExists(hash: string): boolean {
  const key = normalizeSha256(hash);
  if (!key) return false;
  const resource = findLocalImageResource(key, "rawSvg");
  return Boolean(resource && isUsableRawSvgResource(resource));
}

export function resolveRawSvgResourceRef(
  hash: string,
  home: ToolChestSource,
  project: Project | null,
  localResources?: readonly ContentResource[],
): ContentResource | null {
  return home === "project"
    ? projectRawSvgResourceByHash(project, hash)
    : localRawSvgResourceByHash(hash, localResources);
}

export function resolveRawSvgToolResource(
  tool: ToolChestTool,
  home: ToolChestSource,
  project: Project | null = store.project,
  localResources?: readonly ContentResource[],
): ContentResource | null {
  const ref = rawSvgToolResourceRef(tool);
  if (!ref) return null;
  return resolveRawSvgResourceRef(ref.assetHash, home, project, localResources);
}

export function rawSvgToolResourceMissing(
  tool: ToolChestTool,
  home: ToolChestSource,
  project: Project | null = store.project,
): boolean {
  const ref = rawSvgToolResourceRef(tool);
  if (!ref) return true;
  return home === "project"
    ? !projectHasRawSvgAsset(project, ref.assetHash)
    : !localRawSvgResourceExists(ref.assetHash);
}
