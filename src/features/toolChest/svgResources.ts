import { normalizeSha256 } from "../../model/assets";
import type { ContentResource, Project, ToolChestTool } from "../../model/types";
import { store } from "../../state/store";
import { findLocalImageResource } from "./io/localResourceLookup";
import {
  hasUsableSvgAsset,
  isUsableSvgResource,
  svgResourceFromAsset,
  svgToolResourceRef,
  type SvgToolResourceRef,
} from "./model/svgTool";
import { rawSvgToolResourceMissing, resolveRawSvgToolResource } from "./rawSvgResources";
import type { ToolChestSource } from "./model/sourceFilter";

/**
 * Home-scoped SVG resource lookup (ADR 0020, matching the Phase 2B split;
 * schema 33 rawSvg resources follow ADR 0021 and delegate to
 * `rawSvgResources.ts`): project sets read `project.assets` only and never
 * touch the local resource layer; computer sets use the read-only by-hash local
 * snapshot index and clone only the matched record. A missing or malformed
 * reference resolves to null so callers degrade safely. Normalized `svg` and
 * raw fallback `rawSvg` lookups stay distinct.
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

function localSvgResourceForRef(
  ref: SvgToolResourceRef,
  localResources?: readonly ContentResource[],
): ContentResource | null {
  if (localResources) {
    for (const resource of localResources) {
      if (normalizeSha256(resource.sha256) !== ref.assetHash) continue;
      if (resource.kind !== "svg" || !isUsableSvgResource(resource)) continue;
      return structuredClone(resource);
    }
    return null;
  }
  const resource = findLocalImageResource(ref.assetHash, "svg");
  if (!resource || !isUsableSvgResource(resource)) return null;
  return structuredClone(resource);
}

function localSvgResourceExists(
  ref: SvgToolResourceRef,
  localResources?: readonly ContentResource[],
): boolean {
  if (localResources) {
    return localResources.some(
      (resource) =>
        normalizeSha256(resource.sha256) === ref.assetHash && isUsableSvgResource(resource),
    );
  }
  const resource = findLocalImageResource(ref.assetHash, "svg");
  return Boolean(resource && isUsableSvgResource(resource));
}

function projectSvgResourceExists(project: Project | null, ref: SvgToolResourceRef): boolean {
  if (!project) return false;
  return Object.values(project.assets ?? {}).some(
    (asset) => normalizeSha256(asset.sha256) === ref.assetHash && hasUsableSvgAsset(asset),
  );
}

export function resolveSvgToolResource(
  tool: ToolChestTool,
  home: ToolChestSource,
  project: Project | null = store.project,
  localResources?: readonly ContentResource[],
): ContentResource | null {
  if (!svgToolResourceRef(tool)) {
    return resolveRawSvgToolResource(tool, home, project, localResources);
  }
  const ref = svgToolResourceRef(tool);
  if (!ref) return null;
  return home === "project"
    ? projectSvgResourceForRef(project, ref)
    : localSvgResourceForRef(ref, localResources);
}

export function svgToolResourceMissing(
  tool: ToolChestTool,
  home: ToolChestSource,
  project: Project | null = store.project,
  localResources?: readonly ContentResource[],
): boolean {
  if (!svgToolResourceRef(tool)) return rawSvgToolResourceMissing(tool, home, project);
  const ref = svgToolResourceRef(tool);
  if (!ref) return true;
  return home === "project"
    ? !projectSvgResourceExists(project, ref)
    : !localSvgResourceExists(ref, localResources);
}
