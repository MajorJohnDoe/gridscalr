/**
 * Raw SVG raster controller (ADR 0021, Phase 3): canvas lookup with immediate
 * preview, settled sharp bucket, gesture reuse and latest-wins coalescing per
 * (asset, default colour), plus exact export/thumbnail renders and the shared
 * session cache. Every async path resolves an outcome; nothing rejects.
 */

import {
  RAW_SVG_PREVIEW_BUCKET,
  RAW_SVG_RASTER_CACHE_BYTES,
  RAW_SVG_RASTER_SETTLE_MS,
  RAW_SVG_RASTER_UNAVAILABLE_CODE,
  RAW_SVG_RENDER_TIMEOUT_MS,
  displayRasterTarget,
  normalizeRawSvgDefaultColor,
  rawSvgRasterGroupKey,
  rawSvgRasterKey,
  rawSvgSourceFromFields,
  type RawSvgAssetSource,
} from "./model";
import { defaultRawSvgRasterClient } from "./ipc";
import { RawSvgRenderScheduler } from "./scheduler";
import type {
  RawSvgDisplayLookupRequest,
  RawSvgNotice,
  RawSvgRasterControllerOptions,
  RawSvgRenderOutcome,
  RawSvgRenderRequest,
} from "./types";
import type { RawSvgRasterBitmap, RawSvgRasterEntry, RawSvgRasterStats } from "./cache";

interface PendingSharp {
  key: string;
  source: RawSvgAssetSource;
  color: string;
  bucket: number;
  timer: ReturnType<typeof setTimeout> | null;
  ready: Set<() => void>;
}

interface DisplayGroup {
  pendingSharp: PendingSharp | null;
}

async function defaultDecodePng(bytes: Uint8Array): Promise<RawSvgRasterBitmap | null> {
  if (typeof createImageBitmap !== "function" || typeof Blob !== "function") return null;
  const blob = new Blob([new Uint8Array(bytes).buffer], { type: "image/png" });
  return createImageBitmap(blob);
}

function positiveOption(value: number | undefined, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : fallback;
}

export class RawSvgRasterController {
  private readonly scheduler: RawSvgRenderScheduler;
  private readonly settleMs: number;
  private readonly groups = new Map<string, DisplayGroup>();
  private readonly gestureOwners = new Set<object>();

  constructor(options: RawSvgRasterControllerOptions = {}) {
    this.settleMs = positiveOption(options.settleMs, RAW_SVG_RASTER_SETTLE_MS);
    this.scheduler = new RawSvgRenderScheduler({
      client: options.client ?? defaultRawSvgRasterClient,
      decodePng: options.decodePng ?? defaultDecodePng,
      budgetBytes: Math.max(
        0,
        typeof options.budgetBytes === "number" && Number.isFinite(options.budgetBytes)
          ? options.budgetBytes
          : RAW_SVG_RASTER_CACHE_BYTES,
      ),
      timeoutMs: positiveOption(options.timeoutMs, RAW_SVG_RENDER_TIMEOUT_MS),
      onNotice: options.onNotice,
    });
  }

  subscribeNotices(listener: (notice: RawSvgNotice) => void): () => void {
    return this.scheduler.subscribeNotices(listener);
  }

  stats(): RawSvgRasterStats {
    return this.scheduler.stats();
  }

  peek(key: string): RawSvgRasterEntry | null {
    return this.scheduler.peek(key);
  }

  /**
   * Synchronous canvas lookup: returns a cached bitmap and schedules preview
   * (immediate) plus the sharp bucket (after the settle debounce). During a
   * gesture no new render is requested; the cached raster is reused.
   */
  lookupDisplay(request: RawSvgDisplayLookupRequest): RawSvgRasterBitmap | null {
    const source = rawSvgSourceFromFields(request);
    const color = normalizeRawSvgDefaultColor(request.color);
    if (!source || !color) return null;
    const target = displayRasterTarget({
      widthPt: request.widthPt,
      heightPt: request.heightPt,
      zoom: request.zoom,
      dpr: request.dpr,
    });
    const groupKey = rawSvgRasterGroupKey(source.sha256, color);
    if (!groupKey) return null;
    const group = this.groupFor(groupKey);
    const key = rawSvgRasterKey(source.sha256, target.targetWidth, target.targetHeight, color);
    const found = this.scheduler.findDisplayCache(source.sha256, color, target.bucket);
    if (found.sharp) {
      this.cancelPendingSharp(group);
      this.scheduler.supersedeSharp(groupKey, "");
      return found.sharp.bitmap;
    }
    const underlay = found.underlay;
    if (request.gesture || this.isGestureActive()) {
      if (group.pendingSharp) {
        if (group.pendingSharp.key !== key) this.cancelPendingSharp(group);
        else this.pausePendingSharp(group);
      }
      return underlay?.bitmap ?? null;
    }
    if (!key) return underlay?.bitmap ?? null;
    if (this.scheduler.isFailed(key)) return underlay?.bitmap ?? null;
    if (!this.scheduler.isAvailable()) {
      this.scheduler.recordDisplayFailure(
        key,
        { code: RAW_SVG_RASTER_UNAVAILABLE_CODE, detail: "" },
        source.sha256,
        color,
      );
      return underlay?.bitmap ?? null;
    }
    if (!underlay) this.schedulePreview(groupKey, source, color, request.onReady);
    if (target.bucket === RAW_SVG_PREVIEW_BUCKET) {
      this.cancelPendingSharp(group);
      this.scheduler.supersedeSharp(groupKey, key);
    } else {
      this.scheduleSharp(group, groupKey, source, color, target.bucket, request.onReady);
    }
    return underlay?.bitmap ?? null;
  }

  /** Exact raster for PDF/PNG export and thumbnails; never rejects. */
  renderRaster(request: RawSvgRenderRequest): Promise<RawSvgRenderOutcome> {
    const source = rawSvgSourceFromFields(request);
    if (!source) {
      return Promise.resolve({
        ok: false,
        failure: { code: "rawSvgInvalidAsset", detail: "" },
      });
    }
    const color = normalizeRawSvgDefaultColor(request.color);
    if (!color) {
      return Promise.resolve({
        ok: false,
        failure: { code: "svgInvalidColor", detail: "" },
      });
    }
    const key = rawSvgRasterKey(source.sha256, request.targetWidth, request.targetHeight, color);
    if (!key) {
      return Promise.resolve({
        ok: false,
        failure: { code: "svgOutputTooLarge", detail: "target" },
      });
    }
    const cached = this.scheduler.getCachedExact(key);
    if (cached) return Promise.resolve({ ok: true, entry: cached });
    return this.scheduler.requestExact(
      key,
      source,
      request.targetWidth,
      request.targetHeight,
      color,
    );
  }

  /** Marks one canvas view gesture active until its matching end edge. */
  setGestureActive(owner: object, active: boolean): void {
    const wasActive = this.gestureOwners.size > 0;
    if (active) this.gestureOwners.add(owner);
    else this.gestureOwners.delete(owner);
    const isActive = this.gestureOwners.size > 0;
    if (wasActive === isActive) return;
    if (isActive) {
      this.scheduler.setDisplayPaused(true);
      this.pausePendingSharpTimers();
      return;
    }
    this.scheduler.setDisplayPaused(false);
    this.resumePendingSharpTimers();
  }

  /** True while any canvas view gesture is still in progress. */
  isGestureActive(): boolean {
    return this.gestureOwners.size > 0;
  }

  /** Drops cached bitmaps, pending timers, jobs, failures and notice state. */
  clear(): void {
    this.cancelAllPendingSharp();
    this.groups.clear();
    this.gestureOwners.clear();
    this.scheduler.clear();
  }

  /** Marks the current display view stale and clears retryable failures. */
  invalidateView(): void {
    this.cancelAllPendingSharp();
    this.groups.clear();
    this.scheduler.invalidateDisplay();
  }

  /** Clears failure marks so an explicit view/selection can retry. */
  retryRaster(sha256?: string): void {
    this.scheduler.retryRaster(sha256);
  }

  private groupFor(key: string): DisplayGroup {
    let group = this.groups.get(key);
    if (!group) {
      group = { pendingSharp: null };
      this.groups.set(key, group);
    }
    return group;
  }

  private schedulePreview(
    groupKey: string,
    source: RawSvgAssetSource,
    color: string,
    onReady?: () => void,
  ): void {
    const key = rawSvgRasterKey(
      source.sha256,
      RAW_SVG_PREVIEW_BUCKET,
      RAW_SVG_PREVIEW_BUCKET,
      color,
    );
    if (!key || this.scheduler.isFailed(key)) return;
    this.scheduler.enqueueDisplay(
      "preview",
      key,
      source,
      RAW_SVG_PREVIEW_BUCKET,
      color,
      groupKey,
      onReady,
    );
  }

  private scheduleSharp(
    group: DisplayGroup,
    groupKey: string,
    source: RawSvgAssetSource,
    color: string,
    bucket: number,
    onReady?: () => void,
  ): void {
    const key = rawSvgRasterKey(source.sha256, bucket, bucket, color);
    if (!key || this.scheduler.isFailed(key)) return;
    if (this.scheduler.hasJob(key)) {
      this.cancelPendingSharp(group);
      this.scheduler.attachReady(key, onReady);
      return;
    }
    if (group.pendingSharp?.key === key) {
      if (onReady) group.pendingSharp.ready.add(onReady);
      return;
    }
    this.scheduler.supersedeSharp(groupKey, key);
    this.cancelPendingSharp(group);
    const pending: PendingSharp = {
      key,
      source,
      color,
      bucket,
      timer: null,
      ready: new Set(onReady ? [onReady] : []),
    };
    group.pendingSharp = pending;
    this.armPendingSharp(groupKey, group, pending);
  }

  private armPendingSharp(groupKey: string, group: DisplayGroup, pending: PendingSharp): void {
    if (pending.timer !== null || this.isGestureActive()) return;
    pending.timer = setTimeout(() => {
      pending.timer = null;
      if (group.pendingSharp !== pending) return;
      if (this.isGestureActive()) return;
      group.pendingSharp = null;
      if (this.scheduler.isFailed(pending.key)) return;
      if (this.scheduler.peek(pending.key)) {
        for (const callback of pending.ready) this.callReady(callback);
        return;
      }
      this.scheduler.enqueueDisplay(
        "sharp",
        pending.key,
        pending.source,
        pending.bucket,
        pending.color,
        groupKey,
      );
      for (const callback of pending.ready) this.scheduler.attachReady(pending.key, callback);
    }, this.settleMs);
  }

  private callReady(callback?: () => void): void {
    if (!callback) return;
    try {
      callback();
    } catch {
      // A paint listener must not break display scheduling.
    }
  }

  private pausePendingSharp(group: DisplayGroup): void {
    const pending = group.pendingSharp;
    if (!pending || pending.timer === null) return;
    clearTimeout(pending.timer);
    pending.timer = null;
  }

  private cancelPendingSharp(group: DisplayGroup): void {
    this.pausePendingSharp(group);
    group.pendingSharp = null;
  }

  private pausePendingSharpTimers(): void {
    for (const group of this.groups.values()) this.pausePendingSharp(group);
  }

  private resumePendingSharpTimers(): void {
    for (const [groupKey, group] of this.groups) {
      if (group.pendingSharp) this.armPendingSharp(groupKey, group, group.pendingSharp);
    }
  }

  private cancelAllPendingSharp(): void {
    for (const group of this.groups.values()) this.cancelPendingSharp(group);
  }
}

/** Shared session controller used by canvas, ghosts, thumbnails and export. */
export const rawSvgRasterController = new RawSvgRasterController();

export type { RawSvgRasterBitmap, RawSvgRasterEntry, RawSvgRasterStats } from "./cache";
export type {
  RawSvgDisplayLookupRequest,
  RawSvgNotice,
  RawSvgRasterControllerOptions,
  RawSvgRenderOutcome,
  RawSvgRenderRequest,
} from "./types";
