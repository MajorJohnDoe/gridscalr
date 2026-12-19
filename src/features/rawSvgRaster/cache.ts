/**
 * Byte-bounded LRU cache for decoded raw SVG rasters (ADR 0021, Phase 3).
 * Entries hold the decoded bitmap/canvas and the validated PNG bytes; the
 * accounted size is decoded RGBA (`w * h * 4`). Evicted bitmaps are closed.
 */

import {
  RAW_SVG_BUCKETS,
  RAW_SVG_RASTER_CACHE_BYTES,
  RAW_SVG_RENDERER_VERSION,
  selectRasterCacheEvictions,
  type RawSvgRasterCacheMeta,
} from "./model";

export type RawSvgRasterBitmap = ImageBitmap | HTMLCanvasElement;

export interface RawSvgRasterEntry {
  key: string;
  sha256: string;
  targetWidth: number;
  targetHeight: number;
  defaultColor: string;
  renderer: string;
  width: number;
  height: number;
  bytes: number;
  bitmap: RawSvgRasterBitmap | null;
  png: Uint8Array;
  lastUsed: number;
}

export interface RawSvgRasterStats {
  bytes: number;
  budgetBytes: number;
  entries: number;
  hits: number;
  misses: number;
}

export function releaseRasterBitmap(bitmap: RawSvgRasterBitmap | null): void {
  if (!bitmap) return;
  const close = (bitmap as { close?: unknown }).close;
  if (typeof close === "function") {
    try {
      (close as () => void).call(bitmap);
    } catch {
      // An already-closed bitmap is harmless.
    }
  }
}

export class RawSvgRasterCache {
  private readonly entries = new Map<string, RawSvgRasterEntry>();
  private readonly bucketSet = new Set<number>(RAW_SVG_BUCKETS);
  /** Entries looked up/requested since the last insertion; never evicted by that put. */
  private readonly protectedKeys = new Set<string>();
  private totalBytes = 0;
  private clock = 0;
  private hits = 0;
  private misses = 0;

  constructor(private readonly budgetBytes: number = RAW_SVG_RASTER_CACHE_BYTES) {}

  stats(): RawSvgRasterStats {
    return {
      bytes: this.totalBytes,
      budgetBytes: this.budgetBytes,
      entries: this.entries.size,
      hits: this.hits,
      misses: this.misses,
    };
  }

  peek(key: string): RawSvgRasterEntry | null {
    return this.entries.get(key) ?? null;
  }

  has(key: string): boolean {
    return this.entries.has(key);
  }

  get(key: string): RawSvgRasterEntry | null {
    const entry = this.entries.get(key);
    if (!entry) {
      this.misses += 1;
      return null;
    }
    this.hits += 1;
    this.touch(entry);
    this.protectedKeys.add(entry.key);
    return entry;
  }

  /**
   * Finds the best display entry for one asset/colour at a bucket: an exact or
   * larger bucket is sharp enough, otherwise the largest smaller bucket is the
   * underlay. Touches the chosen entry and counts a hit only for a sharp match.
   */
  findDisplay(
    sha256: string,
    defaultColor: string,
    bucket: number,
  ): { sharp: RawSvgRasterEntry | null; underlay: RawSvgRasterEntry | null } {
    let exact: RawSvgRasterEntry | null = null;
    let higher: RawSvgRasterEntry | null = null;
    let lower: RawSvgRasterEntry | null = null;
    for (const entry of this.entries.values()) {
      if (
        entry.bitmap === null ||
        entry.sha256 !== sha256 ||
        entry.defaultColor !== defaultColor ||
        entry.renderer !== RAW_SVG_RENDERER_VERSION ||
        entry.targetWidth !== entry.targetHeight ||
        !this.bucketSet.has(entry.targetWidth)
      ) {
        continue;
      }
      if (entry.targetWidth === bucket) exact = entry;
      else if (entry.targetWidth > bucket && (!higher || entry.targetWidth < higher.targetWidth)) {
        higher = entry;
      } else if (entry.targetWidth < bucket && (!lower || entry.targetWidth > lower.targetWidth)) {
        lower = entry;
      }
    }
    if (exact ?? higher) {
      const sharp = (exact ?? higher)!;
      this.hits += 1;
      this.touch(sharp);
      this.protectedKeys.add(sharp.key);
      return { sharp, underlay: null };
    }
    this.misses += 1;
    if (lower) {
      this.touch(lower);
      this.protectedKeys.add(lower.key);
    }
    return { sharp: null, underlay: lower };
  }

  put(entry: RawSvgRasterEntry): void {
    const previous = this.entries.get(entry.key);
    const metas: RawSvgRasterCacheMeta[] = [...this.entries.values()].map((existing) => ({
      key: existing.key,
      bytes: existing.bytes,
      lastUsed: existing.lastUsed,
    }));
    const keep = new Set(this.protectedKeys);
    keep.add(entry.key);
    const evict = selectRasterCacheEvictions(
      metas,
      { key: entry.key, bytes: entry.bytes },
      this.budgetBytes,
      keep,
    );
    for (const key of evict) this.remove(key);
    if (previous) {
      this.totalBytes -= previous.bytes;
      this.entries.delete(entry.key);
      if (previous.bitmap !== entry.bitmap) releaseRasterBitmap(previous.bitmap);
    }
    this.entries.set(entry.key, entry);
    this.totalBytes += entry.bytes;
    this.touch(entry);
    this.protectedKeys.clear();
  }

  remove(key: string): void {
    const entry = this.entries.get(key);
    if (!entry) return;
    this.entries.delete(key);
    this.protectedKeys.delete(key);
    this.totalBytes -= entry.bytes;
    releaseRasterBitmap(entry.bitmap);
  }

  clear(): void {
    for (const key of [...this.entries.keys()]) this.remove(key);
    this.entries.clear();
    this.protectedKeys.clear();
    this.totalBytes = 0;
    this.hits = 0;
    this.misses = 0;
  }

  private touch(entry: RawSvgRasterEntry): void {
    this.clock += 1;
    entry.lastUsed = this.clock;
  }
}
