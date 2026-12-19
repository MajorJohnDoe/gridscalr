/**
 * Per-placement display intents for the raw SVG raster pipeline: debounced
 * sharp-bucket timers, immediate preview demand and stale-target cancellation.
 * Intents are keyed by placement identity across colours so a colour change
 * releases the old colour's pending/running preview and sharp work.
 */

import { rawSvgRasterKey, type RawSvgAssetSource } from "./model";
import type { RawSvgRenderScheduler } from "./scheduler";

interface PendingSharp {
  groupKey: string;
  key: string;
  source: RawSvgAssetSource;
  color: string;
  bucket: number;
  timer: ReturnType<typeof setTimeout> | null;
  ready: Set<() => void>;
  placements: Set<string>;
}

interface PlacementIntent {
  groupKey: string;
  sharpKey: string | null;
  previewKey: string | null;
}

export interface SharpPendingQueueOptions {
  scheduler: RawSvgRenderScheduler;
  settleMs: number;
  isGestureActive: () => boolean;
}

export class SharpPendingQueue {
  private readonly pending = new Map<string, PendingSharp>();
  private readonly intents = new Map<string, PlacementIntent>();

  constructor(private readonly options: SharpPendingQueueOptions) {}

  /** Releases old intents when a placement's asset or colour group changed. */
  beginLookup(groupKey: string, placementKey: string): void {
    const intent = this.intents.get(placementKey);
    if (!intent || intent.groupKey === groupKey) return;
    this.releasePlacement(placementKey);
    this.intents.set(placementKey, { groupKey, sharpKey: null, previewKey: null });
  }

  /** Schedules (or joins) one placement's sharp bucket after the debounce. */
  schedule(
    groupKey: string,
    source: RawSvgAssetSource,
    color: string,
    bucket: number,
    placementKey: string,
    onReady?: () => void,
  ): void {
    this.beginLookup(groupKey, placementKey);
    const key = rawSvgRasterKey(source.sha256, bucket, bucket, color);
    const intent = this.intentFor(groupKey, placementKey);
    if (!key || this.options.scheduler.isFailed(key)) {
      this.releaseSharp(groupKey, placementKey, intent);
      if (!intent.sharpKey && !intent.previewKey) this.intents.delete(placementKey);
      return;
    }
    if (intent.sharpKey && intent.sharpKey !== key) {
      this.releaseSharp(groupKey, placementKey, intent);
    }
    intent.sharpKey = key;
    if (this.options.scheduler.hasJob(key)) {
      const pending = this.pending.get(key);
      if (pending) {
        this.dropPending(pending);
        for (const callback of pending.ready) {
          this.options.scheduler.attachReady(key, callback);
        }
      }
      this.options.scheduler.attachReady(key, onReady);
      return;
    }
    const existing = this.pending.get(key);
    if (existing) {
      existing.placements.add(placementKey);
      if (onReady) existing.ready.add(onReady);
      this.arm(existing);
      return;
    }
    const pending: PendingSharp = {
      groupKey,
      key,
      source,
      color,
      bucket,
      timer: null,
      ready: new Set(onReady ? [onReady] : []),
      placements: new Set([placementKey]),
    };
    this.pending.set(key, pending);
    this.arm(pending);
  }

  /** Registers immediate preview demand for one placement. */
  registerPreview(groupKey: string, placementKey: string, key: string): void {
    this.beginLookup(groupKey, placementKey);
    const intent = this.intentFor(groupKey, placementKey);
    if (intent.previewKey && intent.previewKey !== key) {
      this.releasePreview(intent.groupKey, intent);
    }
    intent.previewKey = key;
  }

  /** Drops one placement's sharp intent (for example when it moves to preview). */
  dropPlacement(placementKey: string): void {
    const intent = this.intents.get(placementKey);
    if (!intent) return;
    this.releaseSharp(intent.groupKey, placementKey, intent);
    if (!intent.sharpKey && !intent.previewKey) this.intents.delete(placementKey);
  }

  /** Drops one placement's preview intent and cancels the job when nobody wants it. */
  dropPreview(placementKey: string): void {
    const intent = this.intents.get(placementKey);
    if (!intent) return;
    this.releasePreview(intent.groupKey, intent);
    if (!intent.sharpKey && !intent.previewKey) this.intents.delete(placementKey);
  }

  /** Releases every sharp and preview intent owned by one placement. */
  releasePlacement(placementKey: string): void {
    const intent = this.intents.get(placementKey);
    if (!intent) return;
    this.intents.delete(placementKey);
    this.releaseSharp(intent.groupKey, placementKey, intent);
    this.releasePreview(intent.groupKey, intent);
  }

  pauseAll(): void {
    for (const pending of this.pending.values()) {
      if (pending.timer === null) continue;
      clearTimeout(pending.timer);
      pending.timer = null;
    }
  }

  resumeAll(): void {
    for (const pending of this.pending.values()) this.arm(pending);
  }

  clear(): void {
    this.pauseAll();
    this.pending.clear();
    this.intents.clear();
  }

  private intentFor(groupKey: string, placementKey: string): PlacementIntent {
    let intent = this.intents.get(placementKey);
    if (!intent) {
      intent = { groupKey, sharpKey: null, previewKey: null };
      this.intents.set(placementKey, intent);
    }
    return intent;
  }

  private releaseSharp(groupKey: string, placementKey: string, intent: PlacementIntent): void {
    const oldKey = intent.sharpKey;
    if (!oldKey) return;
    intent.sharpKey = null;
    const pending = this.pending.get(oldKey);
    if (pending) {
      pending.placements.delete(placementKey);
      if (!pending.placements.size) this.dropPending(pending);
    }
    if (this.sharpStillWanted(oldKey)) return;
    this.options.scheduler.cancelDisplayJob("sharp", groupKey, oldKey);
  }

  private releasePreview(groupKey: string, intent: PlacementIntent): void {
    const oldKey = intent.previewKey;
    if (!oldKey) return;
    intent.previewKey = null;
    for (const other of this.intents.values()) {
      if (other.previewKey === oldKey) return;
    }
    this.options.scheduler.cancelDisplayJob("preview", groupKey, oldKey);
  }

  private sharpStillWanted(key: string): boolean {
    for (const intent of this.intents.values()) {
      if (intent.sharpKey === key) return true;
    }
    return false;
  }

  private dropPending(pending: PendingSharp): void {
    if (pending.timer !== null) clearTimeout(pending.timer);
    pending.timer = null;
    if (this.pending.get(pending.key) === pending) this.pending.delete(pending.key);
  }

  private arm(pending: PendingSharp): void {
    if (pending.timer !== null || this.options.isGestureActive()) return;
    pending.timer = setTimeout(() => {
      pending.timer = null;
      if (this.pending.get(pending.key) !== pending) return;
      if (this.options.isGestureActive()) return;
      this.pending.delete(pending.key);
      if (this.options.scheduler.isFailed(pending.key)) return;
      const cached = this.options.scheduler.peek(pending.key);
      if (cached?.bitmap) {
        for (const callback of pending.ready) this.callReady(callback);
        return;
      }
      this.options.scheduler.enqueueDisplay(
        "sharp",
        pending.key,
        pending.source,
        pending.bucket,
        pending.color,
        pending.groupKey,
      );
      for (const callback of pending.ready) {
        this.options.scheduler.attachReady(pending.key, callback);
      }
    }, this.options.settleMs);
  }

  private callReady(callback: () => void): void {
    try {
      callback();
    } catch {
      // A paint listener must not break display scheduling.
    }
  }
}
