/**
 * Raw SVG raster controller (ADR 0021, Phase 3): canvas lookup with immediate
 * preview, settled sharp bucket, gesture reuse and coalescing per asset, colour
 * and placement, plus exact export/thumbnail renders and the shared session
 * cache. Every async path resolves an outcome; nothing rejects.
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
import { SharpPendingQueue } from "./pendingSharp";
import { RawSvgRenderScheduler } from "./scheduler";
import type {
  RawSvgDisplayLookupRequest,
  RawSvgNotice,
  RawSvgRasterControllerOptions,
  RawSvgRenderOutcome,
  RawSvgRenderRequest,
} from "./types";
import type { RawSvgRasterBitmap, RawSvgRasterEntry, RawSvgRasterStats } from "./cache";

async function defaultDecodePng(bytes: Uint8Array): Promise<RawSvgRasterBitmap | null> {
  if (typeof createImageBitmap !== "function" || typeof Blob !== "function") return null;
  const blob = new Blob([new Uint8Array(bytes).buffer], { type: "image/png" });
  return createImageBitmap(blob);
}

function positiveOption(value: number | undefined, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : fallback;
}

interface CachedLookupSource {
  data: unknown;
  width: unknown;
  height: unknown;
  source: RawSvgAssetSource | null;
}

export class RawSvgRasterController {
  private readonly scheduler: RawSvgRenderScheduler;
  private readonly pending: SharpPendingQueue;
  private readonly gestureOwners = new Set<object>();
  private readonly lookupSources = new Map<string, CachedLookupSource>();

  constructor(options: RawSvgRasterControllerOptions = {}) {
    const settleMs = positiveOption(options.settleMs, RAW_SVG_RASTER_SETTLE_MS);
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
    this.pending = new SharpPendingQueue({
      scheduler: this.scheduler,
      settleMs,
      isGestureActive: () => this.isGestureActive(),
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
   * gesture no render starts; pending display work stays deferred until settle.
   */
  lookupDisplay(request: RawSvgDisplayLookupRequest): RawSvgRasterBitmap | null {
    const source = this.sourceFromRequest(request);
    const color = normalizeRawSvgDefaultColor(request.color);
    if (!source || !color || !request.placementKey) return null;
    const target = displayRasterTarget({
      widthPt: request.widthPt,
      heightPt: request.heightPt,
      zoom: request.zoom,
      dpr: request.dpr,
      intrinsicWidth: source.width,
      intrinsicHeight: source.height,
    });
    const groupKey = rawSvgRasterGroupKey(source.sha256, color);
    if (!groupKey) return null;
    const placementKey = request.placementKey;
    const key = rawSvgRasterKey(source.sha256, target.targetWidth, target.targetHeight, color);
    const found = this.scheduler.findDisplayCache(source.sha256, color, target.bucket);
    if (found.sharp) {
      this.pending.releasePlacement(placementKey);
      return found.sharp.bitmap;
    }
    const underlay = found.underlay;
    if (request.gesture && !this.isGestureActive()) {
      this.pending.pauseAll();
      return underlay?.bitmap ?? null;
    }
    this.pending.beginLookup(groupKey, placementKey);
    if (!key) {
      this.pending.releasePlacement(placementKey);
      return underlay?.bitmap ?? null;
    }
    if (this.scheduler.isFailed(key)) {
      this.pending.dropPlacement(placementKey);
      this.pending.dropPreview(placementKey);
      return underlay?.bitmap ?? null;
    }
    if (!this.scheduler.isAvailable()) {
      this.pending.dropPlacement(placementKey);
      this.pending.dropPreview(placementKey);
      this.scheduler.recordDisplayFailure(
        key,
        { code: RAW_SVG_RASTER_UNAVAILABLE_CODE, detail: "" },
        source.sha256,
        color,
      );
      return underlay?.bitmap ?? null;
    }
    if (!underlay) {
      this.schedulePreview(groupKey, source, color, placementKey, request.onReady);
    } else {
      this.pending.dropPreview(placementKey);
    }
    if (target.bucket === RAW_SVG_PREVIEW_BUCKET) {
      this.pending.dropPlacement(placementKey);
    } else {
      this.pending.schedule(groupKey, source, color, target.bucket, placementKey, request.onReady);
    }
    return underlay?.bitmap ?? null;
  }

  /** Exact raster for PDF/PNG export and thumbnails; never rejects. */
  renderRaster(request: RawSvgRenderRequest): Promise<RawSvgRenderOutcome> {
    const source = this.sourceFromRequest(request);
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
      this.pending.pauseAll();
      return;
    }
    this.scheduler.setDisplayPaused(false);
    this.pending.resumeAll();
  }

  /** True while any canvas view gesture is still in progress. */
  isGestureActive(): boolean {
    return this.gestureOwners.size > 0;
  }

  /** Drops cached bitmaps, pending timers, jobs, failures and notice state. */
  clear(): void {
    this.pending.clear();
    this.gestureOwners.clear();
    this.lookupSources.clear();
    this.scheduler.clear();
  }

  /** Marks the current display view stale and clears retryable failures. */
  invalidateView(): void {
    this.pending.clear();
    this.scheduler.invalidateDisplay();
  }

  /** Clears failure marks so an explicit view/selection can retry. */
  retryRaster(sha256?: string): void {
    this.scheduler.retryRaster(sha256);
  }

  /** Caches validated source records per asset hash so redraws scan base64 once. */
  private sourceFromRequest(request: {
    sha256: string;
    data: string;
    width: number;
    height: number;
  }): RawSvgAssetSource | null {
    const key = request.sha256.trim().toLowerCase();
    const cached = this.lookupSources.get(key);
    if (
      cached &&
      cached.data === request.data &&
      cached.width === request.width &&
      cached.height === request.height
    ) {
      return cached.source;
    }
    const source = rawSvgSourceFromFields(request);
    if (key) {
      this.lookupSources.set(key, {
        data: request.data,
        width: request.width,
        height: request.height,
        source,
      });
      if (this.lookupSources.size > 16) {
        const oldest = this.lookupSources.keys().next().value;
        if (oldest) this.lookupSources.delete(oldest);
      }
    }
    return source;
  }

  private schedulePreview(
    groupKey: string,
    source: RawSvgAssetSource,
    color: string,
    placementKey: string,
    onReady?: () => void,
  ): void {
    const key = rawSvgRasterKey(
      source.sha256,
      RAW_SVG_PREVIEW_BUCKET,
      RAW_SVG_PREVIEW_BUCKET,
      color,
    );
    if (!key || this.scheduler.isFailed(key)) {
      this.pending.dropPreview(placementKey);
      return;
    }
    this.pending.registerPreview(groupKey, placementKey, key);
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
