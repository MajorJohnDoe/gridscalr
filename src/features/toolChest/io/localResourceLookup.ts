import { normalizeSha256, type AssetKind } from "../../../model/assets";
import type { ContentResource } from "../../../model/types";
import { initializeLocalLibrary, localLibrarySnapshotView } from "./localLibrary";
import { indexDbAvailable } from "./toolLibraryDb";

/**
 * Read-only content-addressed lookup over the in-memory computer library
 * snapshot. It never clones the whole resource layer: callers that need a
 * record clone only that matched record, and existence/missing checks read
 * the snapshot reference directly. The index is cached per snapshot array so
 * rendering a large image set does not scan or clone the library per tile.
 */

interface ResourceIndexCache {
  length: number;
  index: Map<string, ContentResource>;
}

const indexCache = new WeakMap<readonly ContentResource[], ResourceIndexCache>();

function localResourceIndex(): Map<string, ContentResource> {
  const view = localLibrarySnapshotView();
  if (!view.initialized && indexDbAvailable()) void initializeLocalLibrary();
  const resources = view.resources;
  const cached = indexCache.get(resources);
  if (cached && cached.length === resources.length) return cached.index;
  const index = new Map<string, ContentResource>();
  for (const resource of resources) {
    const key = normalizeSha256(resource.sha256);
    if (!key || index.has(key)) continue;
    index.set(key, resource);
  }
  indexCache.set(resources, { length: resources.length, index });
  return index;
}

/**
 * Returns the stored snapshot record for a content hash and optional kind.
 * The returned object is read-only by convention; copy before mutating.
 */
export function findLocalImageResource(hash: string, kind?: AssetKind): ContentResource | null {
  const key = normalizeSha256(hash);
  if (!key) return null;
  const resource = localResourceIndex().get(key);
  if (!resource || (kind && resource.kind !== kind)) return null;
  return resource;
}

export function localImageResourceExists(hash: string, kind?: AssetKind): boolean {
  return findLocalImageResource(hash, kind) !== null;
}
