import {
  assetKindForMime,
  assetKindMatchesMime,
  isAssetKind,
  normalizeSha256,
  type AssetKind,
} from "../../model/assets";
import { resolveSelection } from "../../model/selection";
import type {
  ContentResource,
  ImageAsset,
  Project,
  SelectionRef,
  ToolChestTool,
} from "../../model/types";
import { resourceFromImageAsset } from "./io/imageToolIntake";
import { findLocalImageResource } from "./io/localResourceLookup";
import { assetContentHash, contentResourceFromSvg } from "./io/resourceHash";
import type { ArmedSelectionState, ArmedTool } from "./model/armed";
import { imageResourceFromAsset, isUsableImageResource } from "./model/imageTool";
import { isUsableRawSvgResource, rawSvgResourceFromAsset } from "./model/rawSvgTool";
import {
  findProjectAssetForSelectionResource,
  type SelectionResourceResolution,
} from "./model/selectionPlacement";
import {
  analyzeSelectionComposition,
  isValidSelectionSnapshot,
  selectionSnapshotResourceRefs,
  selectionToolSummary,
  type SelectionCompositionResult,
} from "./model/selectionTool";
import { isUsableSvgResource, svgArtworkFromAsset, svgResourceFromAsset } from "./model/svgTool";

/**
 * Content-addressed resource resolution for selection compositions. Pre-31
 * project assets carry embedded bytes without a `sha256`/`kind`; saving or
 * placing them hashes the final bytes asynchronously, compares the computed
 * hash and lets the same mutation backfill/reuse the existing asset instead of
 * duplicating it or falsely reporting a missing resource.
 */

export type SelectionAssetResolution =
  { ok: true; resource: ContentResource } | { ok: false; reason: "invalid" };

function isRawSvgAsset(asset: { kind?: string }): boolean {
  return asset.kind === "rawSvg";
}

function isNormalizedSvgAsset(asset: { mime?: string; kind?: string }): boolean {
  return asset.kind === "svg" || (asset.kind === undefined && asset.mime === "image/svg+xml");
}

function usable(resource: ContentResource | null | undefined, kind: AssetKind): boolean {
  if (!resource || resource.kind !== kind) return false;
  if (!normalizeSha256(resource.sha256)) return false;
  if (kind === "rawSvg") return isUsableRawSvgResource(resource);
  return kind === "svg" ? isUsableSvgResource(resource) : isUsableImageResource(resource);
}

function resourceForAssetSync(asset: ImageAsset): ContentResource | null {
  const resource = isRawSvgAsset(asset)
    ? rawSvgResourceFromAsset(asset)
    : isNormalizedSvgAsset(asset)
      ? svgResourceFromAsset(asset)
      : imageResourceFromAsset(asset);
  if (!resource || !normalizeSha256(resource.sha256)) return null;
  return usable(resource, resource.kind) ? resource : null;
}

function assetSupportsKind(asset: ImageAsset, kind: AssetKind): boolean {
  if (asset.kind !== undefined) {
    if (!isAssetKind(asset.kind)) return false;
    return asset.kind === kind && assetKindMatchesMime(asset.kind, asset.mime);
  }
  return assetKindForMime(asset.mime) === kind;
}

/** Resolves one project asset to a usable resource, hashing legacy bytes when needed. */
export async function resolveSelectionAssetResource(
  asset: ImageAsset,
): Promise<SelectionAssetResolution> {
  if (normalizeSha256(asset.sha256)) {
    const sync = resourceForAssetSync(asset);
    return sync ? { ok: true, resource: sync } : { ok: false, reason: "invalid" };
  }
  if (isRawSvgAsset(asset)) {
    try {
      const hash = await assetContentHash(asset);
      const resource = rawSvgResourceFromAsset(asset, hash);
      return resource ? { ok: true, resource } : { ok: false, reason: "invalid" };
    } catch {
      return { ok: false, reason: "invalid" };
    }
  }
  if (isNormalizedSvgAsset(asset)) {
    const artwork = svgArtworkFromAsset(asset);
    if (!artwork) return { ok: false, reason: "invalid" };
    try {
      const resource = await contentResourceFromSvg({ name: asset.name, artwork });
      return isUsableSvgResource(resource)
        ? { ok: true, resource }
        : { ok: false, reason: "invalid" };
    } catch {
      return { ok: false, reason: "invalid" };
    }
  }
  const kind = assetKindForMime(asset.mime);
  if (kind !== "png" && kind !== "jpeg") return { ok: false, reason: "invalid" };
  if (
    !Number.isFinite(asset.width) ||
    asset.width <= 0 ||
    !Number.isFinite(asset.height) ||
    asset.height <= 0
  ) {
    return { ok: false, reason: "invalid" };
  }
  const resource = await resourceFromImageAsset(asset);
  return resource && isUsableImageResource(resource)
    ? { ok: true, resource }
    : { ok: false, reason: "invalid" };
}

export function projectSelectionResourceSync(
  project: Project | null,
  assetHash: string,
  assetKind: AssetKind,
): SelectionResourceResolution {
  if (!project) return { ok: false, reason: "missing" };
  const key = normalizeSha256(assetHash);
  if (!key) return { ok: false, reason: "missing" };
  const matching = Object.values(project.assets ?? {}).filter(
    (asset) => normalizeSha256(asset.sha256) === key,
  );
  if (!matching.length) return { ok: false, reason: "missing" };
  for (const asset of matching) {
    const resource = resourceForAssetSync(asset);
    if (resource && resource.kind === assetKind && resource.sha256 === key) {
      return { ok: true, resource };
    }
  }
  return { ok: false, reason: "invalid" };
}

/** Resolves a project resource, hashing compatible hashless legacy assets as needed. */
export async function projectSelectionResourceAsync(
  project: Project | null,
  assetHash: string,
  assetKind: AssetKind,
): Promise<SelectionResourceResolution> {
  const sync = projectSelectionResourceSync(project, assetHash, assetKind);
  if (sync.ok || sync.reason === "invalid") return sync;
  if (!project) return sync;
  const key = normalizeSha256(assetHash);
  if (!key) return { ok: false, reason: "missing" };
  let invalidCandidate = false;
  for (const asset of Object.values(project.assets ?? {})) {
    if (normalizeSha256(asset.sha256)) continue;
    if (!assetSupportsKind(asset, assetKind)) continue;
    const resolved = await resolveSelectionAssetResource(asset);
    if (!resolved.ok) {
      invalidCandidate = true;
      continue;
    }
    if (resolved.resource.kind === assetKind && resolved.resource.sha256 === key) {
      return { ok: true, resource: resolved.resource };
    }
  }
  return invalidCandidate ? { ok: false, reason: "invalid" } : { ok: false, reason: "missing" };
}

function projectHasHashlessCandidate(project: Project | null, kind: AssetKind): boolean {
  if (!project) return false;
  return Object.values(project.assets ?? {}).some(
    (asset) => !normalizeSha256(asset.sha256) && assetSupportsKind(asset, kind),
  );
}

export function localSelectionResourceSync(
  assetHash: string,
  assetKind: AssetKind,
): SelectionResourceResolution {
  const key = normalizeSha256(assetHash);
  if (!key) return { ok: false, reason: "missing" };
  const resource = findLocalImageResource(key);
  if (!resource) return { ok: false, reason: "missing" };
  if (resource.kind !== assetKind || !usable(resource, assetKind)) {
    return { ok: false, reason: "invalid" };
  }
  return { ok: true, resource };
}

/** Resolves a selection tool resource in its owning home (sync hashed lookup). */
export function resolveSelectionToolResource(
  tool: ToolChestTool,
  home: "project" | "local",
  assetHash: string,
  assetKind: AssetKind,
  project: Project | null,
): ContentResource | null {
  if (tool.type !== "selection") return null;
  const resolution =
    home === "project"
      ? projectSelectionResourceSync(project, assetHash, assetKind)
      : localSelectionResourceSync(assetHash, assetKind);
  return resolution.ok ? resolution.resource : null;
}

/** True when a valid selection tool references a resource provably missing from its home. */
export function selectionToolResourceMissing(
  tool: ToolChestTool,
  home: "project" | "local",
  project: Project | null,
): boolean {
  if (tool.type !== "selection" || !selectionToolSummary(tool)) return false;
  const snapshot = tool.payload?.selection;
  if (!snapshot) return false;
  const refs = selectionSnapshotResourceRefs(snapshot);
  if (home === "local") {
    return refs.some((ref) => !localSelectionResourceSync(ref.assetHash, ref.assetKind).ok);
  }
  return refs.some((ref) => {
    const sync = projectSelectionResourceSync(project, ref.assetHash, ref.assetKind);
    if (sync.ok) return false;
    if (sync.reason === "invalid") return true;
    // A pre-31 hashless asset may match after async hashing: do not show a false missing badge.
    return !projectHasHashlessCandidate(project, ref.assetKind);
  });
}

/** Async composition analysis that resolves hashless legacy image/SVG assets. */
export async function analyzeSelectionCompositionAsync(
  project: Project,
  refs: readonly SelectionRef[],
): Promise<SelectionCompositionResult> {
  const resolved = resolveSelection(project, [...refs]);
  const resolvedResources = new Map<string, ContentResource>();
  const invalidAssetIds = new Set<string>();
  for (const entry of resolved) {
    if (entry.item.kind !== "image" || !entry.item.image) continue;
    const assetId = entry.item.image.assetId;
    if (resolvedResources.has(assetId) || invalidAssetIds.has(assetId)) continue;
    const asset = project.assets?.[assetId];
    if (!asset) continue;
    if (resourceForAssetSync(asset)) continue;
    const resolution = await resolveSelectionAssetResource(asset);
    if (resolution.ok) resolvedResources.set(assetId, resolution.resource);
    else invalidAssetIds.add(assetId);
  }
  return analyzeSelectionComposition(project, refs, { resolvedResources, invalidAssetIds });
}

/** Resolves and caches the snapshot resources for an armed selection tool. */
export async function createSelectionArmedState(
  tool: ToolChestTool,
  home: "project" | "local",
  project: Project,
): Promise<ArmedSelectionState | undefined> {
  if (tool.type !== "selection") return undefined;
  const snapshot = tool.payload?.selection;
  if (!snapshot || !isValidSelectionSnapshot(snapshot)) return undefined;
  const resources: Record<string, ContentResource> = {};
  const invalidHashes: string[] = [];
  for (const ref of selectionSnapshotResourceRefs(snapshot)) {
    const resolution =
      home === "project"
        ? await projectSelectionResourceAsync(project, ref.assetHash, ref.assetKind)
        : localSelectionResourceSync(ref.assetHash, ref.assetKind);
    if (resolution.ok) resources[ref.assetHash] = resolution.resource;
    else if (resolution.reason === "invalid") invalidHashes.push(ref.assetHash);
  }
  return { resources, invalidHashes };
}

/** Resolver used by synchronous placement; revalidates the owning home and legacy bytes. */
export function resolveArmedSelectionResource(
  armed: ArmedTool,
  project: Project,
  assetHash: string,
  assetKind: AssetKind,
): SelectionResourceResolution {
  const key = normalizeSha256(assetHash) ?? assetHash;
  if (armed.source === "local") return localSelectionResourceSync(key, assetKind);
  const current = projectSelectionResourceSync(project, key, assetKind);
  if (current.ok || current.reason === "invalid") return current;
  const cached = armed.selection?.resources[key];
  if (
    cached &&
    usable(cached, assetKind) &&
    findProjectAssetForSelectionResource(project, cached)
  ) {
    return { ok: true, resource: cached };
  }
  if (armed.selection?.invalidHashes.includes(key)) return { ok: false, reason: "invalid" };
  return { ok: false, reason: "missing" };
}
