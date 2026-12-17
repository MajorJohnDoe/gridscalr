import { normalizeSha256 } from "../../model/assets";
import type { ContentResource, Project, ToolChestTool } from "../../model/types";
import { store } from "../../state/store";
import { findLocalImageResource } from "./io/localResourceLookup";
import { svgResourceFromAsset, svgToolResourceRef, type SvgToolResourceRef } from "./model/svgTool";
import { isUsableSvgResource } from "./model/svgTool";
import type { ToolChestSource } from "./model/sourceFilter";

/**
 * Home-scoped SVG resource lookup (ADR 0020, matching the Phase 2B split):
 * project sets read `project.assets` only and never touch the local resource
 * layer; computer sets use the read-only by-hash local snapshot index and
 * clone only the matched record. A missing or malformed reference resolves to
 * null so callers degrade safely.
 */

function projectSvgResourceForRef(
  project: Project | null,
  ref: SvgToolResourceRef,
): ContentResource | null {
  if (!project) return null;
  for (const asset of Object.values(project.assets ?? {})) {
    if (normalizeSha256(asset.sha256) !== ref.assetHash) continue;
    const resource = svgResourceFromAsset(asset);
    if (resource && resource.kind === "svg" && isUsableSvgResource(resource)) return resource;
  }
  return null;
}

export function resolveSvgToolResource(
  tool: ToolChestTool,
  home: ToolChestSource,
  project: Project | null = store.project,
  localResources?: readonly ContentResource[],
): ContentResource | null {
  const ref = svgToolResourceRef(tool);
  if (!ref) return null;
  if (home === "project") return projectSvgResourceForRef(project, ref);
  if (localResources) {
    for (const resource of localResources) {
      if (normalizeSha256(resource.sha256) !== ref.assetHash) continue;
      if (resource.kind !== "svg") continue;
      if (isUsableSvgResource(resource)) return structuredClone(resource);
    }
    return null;
  }
  const resource = findLocalImageResource(ref.assetHash, "svg");
  if (!resource || !isUsableSvgResource(resource)) return null;
  return structuredClone(resource);
}

export function svgToolResourceMissing(
  tool: ToolChestTool,
  home: ToolChestSource,
  project: Project | null = store.project,
): boolean {
  const ref = svgToolResourceRef(tool);
  if (!ref) return true;
  if (home === "project") return projectSvgResourceForRef(project, ref) === null;
  const resource = findLocalImageResource(ref.assetHash, "svg");
  return !resource || !isUsableSvgResource(resource);
}
