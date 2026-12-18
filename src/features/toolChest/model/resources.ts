import {
  LOCAL_LIBRARY_MAX_SETS,
  assetKindForMime,
  canonicalJson,
  contentAssetKey,
  isAssetKind,
  isSha256Hex,
  normalizeSha256,
  type AssetKind,
} from "../../../model/assets";
import type {
  ContentResource,
  ImageAsset,
  Project,
  ToolChestTool,
  ToolSet,
} from "../../../model/types";
import { RAW_SVG_DATA_URL_PREFIX } from "../../../model/rawSvg";
import type { ThumbnailRecord } from "./libraryPort";

/**
 * Pure content-addressed resource helpers (ADR 0019): tool references,
 * dedup maps, refcounts, garbage-collection plans and size estimates. Nothing
 * here reads or writes storage; the IO repository applies these plans.
 */

/** Hashes a tool references: its own resource plus composition item resources. */
export function collectToolAssetHashes(tool: ToolChestTool): string[] {
  const hashes = new Set<string>();
  const records: unknown[] = [tool.payload];
  if (tool.payload?.selection && Array.isArray(tool.payload.selection.items)) {
    records.push(...tool.payload.selection.items);
  }
  for (const record of records) {
    if (typeof record !== "object" || record === null) continue;
    const raw = (record as { assetHash?: unknown }).assetHash;
    const key = normalizeSha256(raw);
    if (key) hashes.add(key);
  }
  return [...hashes].sort();
}

export function collectSetAssetHashes(set: ToolSet): string[] {
  const hashes = new Set<string>();
  for (const tool of set.tools ?? []) {
    for (const hash of collectToolAssetHashes(tool)) hashes.add(hash);
  }
  return [...hashes].sort();
}

export function collectSetsAssetHashes(sets: readonly ToolSet[]): string[] {
  const hashes = new Set<string>();
  for (const set of sets) {
    for (const hash of collectSetAssetHashes(set)) hashes.add(hash);
  }
  return [...hashes].sort();
}

export interface ResourceReferenceInspection {
  /** True when any tool or selection item carries a resource reference. */
  hasResourceReferences: boolean;
  /** True when a reference is missing a valid hash/kind pairing. */
  malformed: boolean;
  /** Valid referenced hashes, sorted and deduplicated. */
  referencedHashes: string[];
}

/**
 * Inspects resource references without dropping malformed values: exchange v1
 * rejection, clean export failure and repository/import validation share this.
 */
export function inspectSetResourceReferences(
  sets: readonly ToolSet[],
): ResourceReferenceInspection {
  let hasResourceReferences = false;
  let malformed = false;
  const hashes = new Set<string>();
  const record = (hash: unknown, kind: unknown, allowed?: readonly AssetKind[]): void => {
    hasResourceReferences = true;
    if (!isSha256Hex(hash) || !isAssetKind(kind) || (allowed && !allowed.includes(kind))) {
      malformed = true;
      return;
    }
    hashes.add(hash);
  };
  for (const set of sets) {
    for (const tool of set.tools ?? []) {
      const payload = tool.payload;
      if (tool.type === "image" || tool.type === "svg") {
        record(
          payload?.assetHash,
          payload?.assetKind,
          tool.type === "svg" ? ["svg", "rawSvg"] : ["png", "jpeg"],
        );
      } else if (payload?.assetHash !== undefined || payload?.assetKind !== undefined) {
        record(payload.assetHash, payload.assetKind);
      }
      const items = payload?.selection?.items;
      if (!Array.isArray(items)) continue;
      for (const rawItem of items) {
        if (typeof rawItem !== "object" || rawItem === null) continue;
        const item = rawItem as { kind?: unknown; assetHash?: unknown; assetKind?: unknown };
        if (item.assetHash !== undefined || item.assetKind !== undefined || item.kind === "image") {
          record(item.assetHash, item.assetKind);
        }
      }
    }
  }
  return { hasResourceReferences, malformed, referencedHashes: [...hashes].sort() };
}

/**
 * Returns the deterministic write failure when a set list references a
 * malformed resource or a hash absent from the available resources.
 */
export function resourceReferenceFailure(
  sets: readonly ToolSet[],
  available: readonly ContentResource[],
): "missingResource" | "corrupt" | null {
  const inspection = inspectSetResourceReferences(sets);
  if (inspection.malformed) return "corrupt";
  if (!inspection.hasResourceReferences) return null;
  const keys = new Set(resourcesByHash(available).keys());
  return inspection.referencedHashes.every((hash) => keys.has(hash)) ? null : "missingResource";
}

/** Dedup map keyed by lowercase content hash; the first record wins. */
export function resourcesByHash(
  resources: readonly ContentResource[],
): Map<string, ContentResource> {
  const map = new Map<string, ContentResource>();
  for (const resource of resources) {
    const key = normalizeSha256(resource.sha256);
    if (!key || map.has(key)) continue;
    map.set(key, resource);
  }
  return map;
}

export function resourcesForHashes(
  hashes: readonly string[],
  resources: readonly ContentResource[],
): ContentResource[] {
  const map = resourcesByHash(resources);
  const result: ContentResource[] = [];
  for (const hash of [...new Set(hashes.map((entry) => normalizeSha256(entry) ?? ""))].sort()) {
    const resource = map.get(hash);
    if (resource) result.push(resource);
  }
  return result;
}

/** Resources referenced by a set, sorted by hash. */
export function setResources(
  set: ToolSet,
  resources: readonly ContentResource[],
): ContentResource[] {
  return resourcesForHashes(collectSetAssetHashes(set), resources);
}

export function resourceFromImageAsset(asset: ImageAsset): ContentResource | undefined {
  const hash = normalizeSha256(asset.sha256);
  const kind: AssetKind | null =
    asset.kind && isAssetKind(asset.kind) ? asset.kind : assetKindForMime(asset.mime);
  if (!hash || !kind) return undefined;
  if (kind === "rawSvg" && (asset.mime !== "image/svg+xml" || !asset.data)) return undefined;
  const resource: ContentResource = {
    sha256: hash,
    kind,
    mime: asset.mime,
    name: asset.name,
    width: asset.width,
    height: asset.height,
    byteSize: asset.byteSize,
  };
  if (kind === "svg") {
    if (asset.svg) resource.svg = structuredClone(asset.svg);
  } else if (asset.data) {
    resource.data = asset.data;
  }
  return resource;
}

/** Project assets that carry a valid content hash, keyed by hash. */
export function projectResourcesByHash(project: Project): Map<string, ContentResource> {
  const map = new Map<string, ContentResource>();
  for (const asset of Object.values(project.assets ?? {})) {
    const resource = resourceFromImageAsset(asset);
    if (resource && !map.has(resource.sha256)) map.set(resource.sha256, resource);
  }
  return map;
}

/** Finds the first project asset with a matching SHA-256 (content address). */
export function projectAssetByHash(project: Project, hash: string): ImageAsset | undefined {
  const key = normalizeSha256(hash);
  if (!key) return undefined;
  return Object.values(project.assets ?? {}).find((asset) => normalizeSha256(asset.sha256) === key);
}

export interface ProjectResourcePlan {
  /** Assets already stored for the hash, reused without an id change. */
  existing: ImageAsset[];
  /** Resources with no matching project asset yet. */
  missing: ContentResource[];
}

/**
 * Content-addressed dedup planning for project asset import. A pre-31 asset
 * without a valid hash still matches a raster resource whose final bytes are
 * byte-for-byte identical, so reusing it through an image tool writes the hash
 * onto that asset instead of creating a duplicate.
 */
export function planProjectResourceImport(
  project: Project,
  resources: readonly ContentResource[],
): ProjectResourcePlan {
  const existingByHash = new Map<string, ImageAsset>();
  const hashlessAssets: ImageAsset[] = [];
  for (const asset of Object.values(project.assets ?? {})) {
    const key = normalizeSha256(asset.sha256);
    if (key && !existingByHash.has(key)) existingByHash.set(key, asset);
    else if (!key) hashlessAssets.push(asset);
  }
  const existing: ImageAsset[] = [];
  const missing: ContentResource[] = [];
  const seen = new Set<string>();
  const claimed = new Set<string>();
  for (const resource of resourcesByHash(resources).values()) {
    if (seen.has(resource.sha256)) continue;
    seen.add(resource.sha256);
    const match = existingByHash.get(normalizeSha256(resource.sha256) ?? "");
    if (match) {
      existing.push(match);
      continue;
    }
    const sameBytes =
      resource.kind === "svg" || !resource.data
        ? undefined
        : hashlessAssets.find(
            (asset) =>
              !claimed.has(asset.id) &&
              asset.mime === resource.mime &&
              typeof asset.data === "string" &&
              asset.data === resource.data,
          );
    const sameArtwork =
      resource.kind === "svg" && resource.svg
        ? hashlessAssets.find(
            (asset) =>
              !claimed.has(asset.id) &&
              (asset.kind === undefined || asset.kind === "svg") &&
              asset.mime === "image/svg+xml" &&
              asset.svg !== undefined &&
              canonicalJson(asset.svg) === canonicalJson(resource.svg),
          )
        : undefined;
    const sameLegacy = sameBytes ?? sameArtwork;
    if (sameLegacy) {
      claimed.add(sameLegacy.id);
      existing.push(sameLegacy);
    } else {
      missing.push(resource);
    }
  }
  return { existing, missing };
}

export interface ResourceGcPlan {
  referencedHashes: string[];
  unusedHashes: string[];
  unusedResources: ContentResource[];
  unusedBytes: number;
  unusedThumbnailHashes: string[];
  unusedThumbnailBytes: number;
}

/**
 * Deterministic refcount plan against all local sets. Only zero-referenced
 * resources and thumbnails are named for removal; referenced records are never
 * listed. The caller decides when to apply it (automatic after a confirmed
 * deletion or the explicit manager cleanup action).
 */
export function planResourceGc(input: {
  sets: readonly ToolSet[];
  resources: readonly ContentResource[];
  thumbnails?: readonly ThumbnailRecord[];
}): ResourceGcPlan {
  const referenced = collectSetsAssetHashes(input.sets);
  const referencedSet = new Set(referenced);
  const unusedResources: ContentResource[] = [];
  const unusedHashes: string[] = [];
  let unusedBytes = 0;
  const seen = new Set<string>();
  for (const resource of input.resources) {
    const key = normalizeSha256(resource.sha256);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    if (referencedSet.has(key)) continue;
    unusedResources.push(resource);
    unusedHashes.push(key);
    unusedBytes += Math.max(0, resource.byteSize);
  }
  const unusedThumbnailHashes: string[] = [];
  let unusedThumbnailBytes = 0;
  for (const thumbnail of input.thumbnails ?? []) {
    const key = normalizeSha256(thumbnail.assetHash);
    if (!key || referencedSet.has(key)) continue;
    unusedThumbnailHashes.push(key);
    unusedThumbnailBytes += Math.max(0, thumbnail.byteSize);
  }
  return {
    referencedHashes: referenced,
    unusedHashes,
    unusedResources,
    unusedBytes,
    unusedThumbnailHashes: [...new Set(unusedThumbnailHashes)].sort(),
    unusedThumbnailBytes,
  };
}

/** True when a local library exceeds the fixed 100-set limit. */
export function exceedsSetLimit(sets: readonly ToolSet[]): boolean {
  return sets.length > LOCAL_LIBRARY_MAX_SETS;
}

/** Rough serialized JSON bytes for one resource in a v2 tools file. */
export function resourceApproxPayloadBytes(resource: ContentResource): number {
  if (resource.kind === "svg") {
    const artwork = resource.svg ? JSON.stringify(resource.svg) : "";
    return artwork.length + 256;
  }
  const prefix =
    resource.kind === "png"
      ? "data:image/png;base64,"
      : resource.kind === "jpeg"
        ? "data:image/jpeg;base64,"
        : RAW_SVG_DATA_URL_PREFIX;
  const encoded = resource.data
    ? resource.data.length
    : prefix.length + Math.ceil(Math.max(0, resource.byteSize) / 3) * 4;
  return encoded + 256;
}

/** Normalizes an asset hash key for deterministic comparisons. */
export function assetHashKey(hash: string): string {
  return contentAssetKey(hash);
}
