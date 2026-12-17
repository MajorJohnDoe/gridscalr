import {
  LOCAL_SET_RESOURCE_MAX_BYTES,
  LOCAL_TOOL_STORE_MAX_BYTES,
  THUMBNAIL_CACHE_MAX_BYTES,
} from "../../../model/assets";
import type { ContentResource, ToolSet } from "../../../model/types";
import type { ThumbnailRecord } from "./libraryPort";
import { collectSetsAssetHashes, resourcesByHash } from "./resources";

/**
 * Pure byte-budget and LRU rules for the computer library (ADR 0019). The
 * IndexedDB repository and the manager storage view both call these helpers so
 * limits are enforced once and are easy to test without a database.
 */

export interface BudgetUsage {
  totalBytes: number;
  maxBytes: number;
  remainingBytes: number;
  ratio: number;
  exceeded: boolean;
}

export function budgetUsage(totalBytes: number, maxBytes: number): BudgetUsage {
  const total = Math.max(0, totalBytes);
  return {
    totalBytes: total,
    maxBytes,
    remainingBytes: Math.max(0, maxBytes - total),
    ratio: maxBytes > 0 ? Math.min(1, total / maxBytes) : total > 0 ? 1 : 0,
    exceeded: total > maxBytes,
  };
}

export function totalResourceBytes(resources: readonly ContentResource[]): number {
  let total = 0;
  for (const resource of resources) {
    if (typeof resource.byteSize === "number" && Number.isFinite(resource.byteSize)) {
      total += Math.max(0, resource.byteSize);
    }
  }
  return total;
}

/** Unique content bytes referenced by one set's tools. */
export function setResourceBytes(set: ToolSet, resources: readonly ContentResource[]): number {
  const byHash = resourcesByHash(resources);
  let total = 0;
  for (const hash of collectSetsAssetHashes([set])) {
    total += Math.max(0, byHash.get(hash)?.byteSize ?? 0);
  }
  return total;
}

export function perSetResourceBytes(
  sets: readonly ToolSet[],
  resources: readonly ContentResource[],
): Array<{ setId: string; bytes: number }> {
  return sets.map((set) => ({ setId: set.id, bytes: setResourceBytes(set, resources) }));
}

export interface LibraryBudgetViolation {
  code: "storeBudget" | "setBudget";
  setId?: string;
  bytes: number;
  maxBytes: number;
}

/**
 * Checks the stored resource total and each set's unique referenced resource
 * bytes. Returns the first deterministic violation or null when within budget.
 */
export function checkResourceBudgets(
  sets: readonly ToolSet[],
  resources: readonly ContentResource[],
): LibraryBudgetViolation | null {
  const total = totalResourceBytes(resources);
  if (total > LOCAL_TOOL_STORE_MAX_BYTES) {
    return {
      code: "storeBudget",
      bytes: total,
      maxBytes: LOCAL_TOOL_STORE_MAX_BYTES,
    };
  }
  const byHash = resourcesByHash(resources);
  for (const set of sets) {
    let bytes = 0;
    for (const hash of collectSetsAssetHashes([set])) {
      bytes += Math.max(0, byHash.get(hash)?.byteSize ?? 0);
    }
    if (bytes > LOCAL_SET_RESOURCE_MAX_BYTES) {
      return {
        code: "setBudget",
        setId: set.id,
        bytes,
        maxBytes: LOCAL_SET_RESOURCE_MAX_BYTES,
      };
    }
  }
  return null;
}

/** Sorts thumbnails least-recently-used first, deterministic by hash tie-break. */
export function sortThumbnailsByRecency(records: readonly ThumbnailRecord[]): ThumbnailRecord[] {
  return [...records].sort((left, right) => {
    if (left.useSeq !== right.useSeq) return left.useSeq - right.useSeq;
    const time = left.lastUsedAt.localeCompare(right.lastUsedAt);
    if (time !== 0) return time;
    return left.assetHash.localeCompare(right.assetHash);
  });
}

export interface ThumbnailEvictionPlan {
  /** Records to remove before storing the incoming thumbnail. */
  evict: ThumbnailRecord[];
  /** False when the incoming record alone exceeds the cache limit. */
  accepted: boolean;
  /** Total bytes of cache records kept after eviction plus the incoming one. */
  keptBytes: number;
}

/**
 * LRU selection for a thumbnail write: replaces an existing record for the same
 * asset hash and evicts the oldest other records until the incoming record
 * fits in `maxBytes`. An incoming record larger than the cache is refused.
 */
export function planThumbnailEviction(
  records: readonly ThumbnailRecord[],
  incoming: ThumbnailRecord,
  maxBytes: number = THUMBNAIL_CACHE_MAX_BYTES,
): ThumbnailEvictionPlan {
  const incomingBytes = Math.max(0, incoming.byteSize);
  if (incomingBytes > maxBytes) {
    return { evict: [], accepted: false, keptBytes: totalThumbnailBytes(records) };
  }
  const others = records.filter((record) => record.assetHash !== incoming.assetHash);
  let keptBytes = incomingBytes + totalThumbnailBytes(others);
  const evict: ThumbnailRecord[] = [];
  for (const candidate of sortThumbnailsByRecency(others)) {
    if (keptBytes <= maxBytes) break;
    evict.push(candidate);
    keptBytes -= Math.max(0, candidate.byteSize);
  }
  return { evict, accepted: true, keptBytes };
}

/** Current cache records that must be evicted to fit `maxBytes`. */
export function planThumbnailPrune(
  records: readonly ThumbnailRecord[],
  maxBytes: number = THUMBNAIL_CACHE_MAX_BYTES,
): { evict: ThumbnailRecord[]; keptBytes: number } {
  let keptBytes = totalThumbnailBytes(records);
  const evict: ThumbnailRecord[] = [];
  for (const candidate of sortThumbnailsByRecency(records)) {
    if (keptBytes <= maxBytes) break;
    evict.push(candidate);
    keptBytes -= Math.max(0, candidate.byteSize);
  }
  return { evict, keptBytes };
}

export function totalThumbnailBytes(records: readonly ThumbnailRecord[]): number {
  return records.reduce(
    (total, record) =>
      total +
      (typeof record.byteSize === "number" && Number.isFinite(record.byteSize)
        ? Math.max(0, record.byteSize)
        : 0),
    0,
  );
}
