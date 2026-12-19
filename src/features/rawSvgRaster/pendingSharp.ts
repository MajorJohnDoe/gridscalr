/**
 * Sharp-bucket pending timers keyed by target bucket and placement identity.
 * Different placements of one asset/colour can schedule independent sharp
 * buckets while a single placement's target change cancels its older stale work.
 */

import { rawSvgRasterKey, type RawSvgAssetSource } from "./model";
import type { RawSvgRenderScheduler } from "./scheduler";

interface PendingSharp {
  key: string;
  source: RawSvgAssetSource;
  color: string;
  bucket: number;
  timer: ReturnType<typeof setTimeout> | null;
  ready: Set<() => void>;
  placements: Set<string>;
}

interface DisplayGroup {
  pending: Map<string, PendingSharp>;
  intents: Map<string, string>;
}

export interface SharpPendingQueueOptions {
  scheduler: RawSvgRenderScheduler;
  settleMs: number;
  isGestureActive: () => boolean;
}

export class SharpPendingQueue {
  private readonly groups = new Map<string, DisplayGroup>();

  constructor(private readonly options: SharpPendingQueueOptions) {}

  /** Schedules (or joins) one placement's sharp bucket after the debounce. */
  schedule(
    groupKey: string,
    source: RawSvgAssetSource,
    color: string,
    bucket: number,
    placementKey: string,
    onReady?: () => void,
  ): void {
    const key = rawSvgRasterKey(source.sha256, bucket, bucket, color);
    if (!key || this.options.scheduler.isFailed(key)) return;
    const group = this.groupFor(groupKey);
    const previous = group.intents.get(placementKey);
    if (previous && previous !== key) {
      group.intents.delete(placementKey);
      this.releaseTarget(groupKey, group, previous, placementKey);
    }
    group.intents.set(placementKey, key);
    if (this.options.scheduler.hasJob(key)) {
      const pending = group.pending.get(key);
      if (pending) {
        this.dropPending(group, pending);
        for (const callback of pending.ready) {
          this.options.scheduler.attachReady(key, callback);
        }
      }
      this.options.scheduler.attachReady(key, onReady);
      return;
    }
    const existing = group.pending.get(key);
    if (existing) {
      existing.placements.add(placementKey);
      if (onReady) existing.ready.add(onReady);
      this.arm(groupKey, group, existing);
      return;
    }
    const pending: PendingSharp = {
      key,
      source,
      color,
      bucket,
      timer: null,
      ready: new Set(onReady ? [onReady] : []),
      placements: new Set([placementKey]),
    };
    group.pending.set(key, pending);
    this.arm(groupKey, group, pending);
  }

  /** Drops a placement's sharp intent (for example when it moves to preview). */
  dropPlacement(groupKey: string, placementKey: string): void {
    const group = this.groups.get(groupKey);
    if (!group) return;
    const previous = group.intents.get(placementKey);
    if (!previous) return;
    group.intents.delete(placementKey);
    this.releaseTarget(groupKey, group, previous, placementKey);
    if (!group.intents.size && !group.pending.size) this.groups.delete(groupKey);
  }

  pauseAll(): void {
    for (const group of this.groups.values()) {
      for (const pending of group.pending.values()) {
        if (pending.timer === null) continue;
        clearTimeout(pending.timer);
        pending.timer = null;
      }
    }
  }

  resumeAll(): void {
    for (const [groupKey, group] of this.groups) {
      for (const pending of group.pending.values()) this.arm(groupKey, group, pending);
    }
  }

  clear(): void {
    this.pauseAll();
    this.groups.clear();
  }

  private groupFor(key: string): DisplayGroup {
    let group = this.groups.get(key);
    if (!group) {
      group = { pending: new Map(), intents: new Map() };
      this.groups.set(key, group);
    }
    return group;
  }

  private releaseTarget(
    groupKey: string,
    group: DisplayGroup,
    oldKey: string,
    placementKey: string,
  ): void {
    const pending = group.pending.get(oldKey);
    if (pending) {
      pending.placements.delete(placementKey);
      if (!pending.placements.size) this.dropPending(group, pending);
    }
    let stillWanted = false;
    for (const intentKey of group.intents.values()) {
      if (intentKey === oldKey) {
        stillWanted = true;
        break;
      }
    }
    if (!stillWanted) this.options.scheduler.cancelSharpDisplay(groupKey, oldKey);
  }

  private dropPending(group: DisplayGroup, pending: PendingSharp): void {
    if (pending.timer !== null) clearTimeout(pending.timer);
    pending.timer = null;
    if (group.pending.get(pending.key) === pending) group.pending.delete(pending.key);
  }

  private arm(groupKey: string, group: DisplayGroup, pending: PendingSharp): void {
    if (pending.timer !== null || this.options.isGestureActive()) return;
    pending.timer = setTimeout(() => {
      pending.timer = null;
      if (group.pending.get(pending.key) !== pending) return;
      if (this.options.isGestureActive()) return;
      group.pending.delete(pending.key);
      if (this.options.scheduler.isFailed(pending.key)) return;
      if (this.options.scheduler.peek(pending.key)) {
        for (const callback of pending.ready) this.callReady(callback);
        return;
      }
      this.options.scheduler.enqueueDisplay(
        "sharp",
        pending.key,
        pending.source,
        pending.bucket,
        pending.color,
        groupKey,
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
