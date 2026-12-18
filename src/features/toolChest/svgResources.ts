import { normalizeSha256 } from "../../model/assets";
import type { ContentResource, Project, ToolChestTool } from "../../model/types";
import { store } from "../../state/store";
import { findLocalImageResource } from "./io/localResourceLookup";
import {
  isUsableRawSvgResource,
  rawSvgResourceFromAsset,
  rawSvgToolResourceRef,
  type RawSvgToolResourceRef,
} from "./model/rawSvgTool";
import {
  isUsableSvgResource,
  svgResourceFromAsset,
  svgToolResourceRef,
  type SvgToolResourceRef,
} from "./model/svgTool";
import type { ToolChestSource } from "./model/sourceFilter";

/**
 * Home-scoped SVG resource lookup (ADR 0020, matching the Phase 2B split;
 * schema 33 rawSvg resources follow ADR 0021): project sets read
 * `project.assets` only and never touch the local resource layer; computer
 * sets use the read-only by-hash local snapshot index and clone only the
 * matched record. A missing or malformed reference resolves to null so callers
 * degrade safely. Normalized `svg` and raw fallback `rawSvg` lookups stay
 * distinct.
 */

type SvgToolAnyRef = SvgToolResourceRef | RawSvgToolResourceRef;

function projectSvgResourceForRef(
  project: Project | null,
  ref: SvgToolAnyRef,
): ContentResource | null {
  if (!project) return null;
  for (const asset of Object.values(project.assets ?? {})) {
    if (normalizeSha256(asset.sha256) !== ref.assetHash) continue;
    if (ref.assetKind === "rawSvg") {
      const resource = rawSvgResourceFromAsset(asset);
      if (resource && isUsableRawSvgResource(resource)) return resource;
      continue;
    }
    const resource = svgResourceFromAsset(asset);
    if (resource && resource.kind === "svg" && isUsableSvgResource(resource)) return resource;
  }
  return null;
}

function usableRefResource(resource: ContentResource, kind: SvgToolAnyRef["assetKind"]): boolean {
  if (resource.kind !== kind) return false;
  return kind === "rawSvg" ? isUsableRawSvgResource(resource) : isUsableSvgResource(resource);
}

function svgToolRef(tool: ToolChestTool): SvgToolAnyRef | null {
  return svgToolResourceRef(tool) ?? rawSvgToolResourceRef(tool);
}

export function resolveSvgToolResource(
  tool: ToolChestTool,
  home: ToolChestSource,
  project: Project | null = store.project,
  localResources?: readonly ContentResource[],
): ContentResource | null {
  const ref = svgToolRef(tool);
  if (!ref) return null;
  if (home === "project") return projectSvgResourceForRef(project, ref);
  if (localResources) {
    for (const resource of localResources) {
      if (normalizeSha256(resource.sha256) !== ref.assetHash) continue;
      if (resource.kind !== ref.assetKind) continue;
      if (usableRefResource(resource, ref.assetKind)) return structuredClone(resource);
    }
    return null;
  }
  const resource = findLocalImageResource(ref.assetHash, ref.assetKind);
  if (!resource || !usableRefResource(resource, ref.assetKind)) return null;
  return structuredClone(resource);
}

export function svgToolResourceMissing(
  tool: ToolChestTool,
  home: ToolChestSource,
  project: Project | null = store.project,
): boolean {
  const ref = svgToolRef(tool);
  if (!ref) return true;
  if (home === "project") return projectSvgResourceForRef(project, ref) === null;
  const resource = findLocalImageResource(ref.assetHash, ref.assetKind);
  return !resource || !usableRefResource(resource, ref.assetKind);
}
