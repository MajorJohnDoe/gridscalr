/**
 * Single-flight raw SVG render scheduler: one backend render globally, latest-
 * wins display jobs per (asset, colour), durable export waiters, structured
 * failures/notices and the bounded raster cache. Display timing lives in the
 * controller; this module owns jobs, caching, timeout execution and state.
 */

import {
  RAW_SVG_RASTER_UNAVAILABLE_CODE,
  RAW_SVG_RENDERER_VERSION,
  type RawSvgAssetSource,
  type RawSvgRasterFailure,
} from "./model";
import { normalizeRawSvgError } from "./ipc";
import { RawSvgRasterCache, type RawSvgRasterEntry, type RawSvgRasterStats } from "./cache";
import { executeRenderJob } from "./jobExecution";
import type {
  RawSvgNotice,
  RawSvgRenderOutcome,
  RawSvgRenderSchedulerOptions,
  RenderJob,
  SchedulerJobKind,
} from "./types";

export class RawSvgRenderScheduler {
  private readonly cache: RawSvgRasterCache;
  private readonly noticeListeners = new Set<(notice: RawSvgNotice) => void>();
  private readonly jobsByKey = new Map<string, RenderJob>();
  private readonly queue: RenderJob[] = [];
  private readonly failures = new Map<string, RawSvgRasterFailure>();
  private active: RenderJob | null = null;
  private generation = 0;
  private displayEpoch = 0;
  private displayPaused = false;
  private unavailableNotified = false;

  constructor(private readonly options: RawSvgRenderSchedulerOptions) {
    this.cache = new RawSvgRasterCache(options.budgetBytes);
    if (options.onNotice) this.noticeListeners.add(options.onNotice);
  }

  subscribeNotices(listener: (notice: RawSvgNotice) => void): () => void {
    this.noticeListeners.add(listener);
    return () => this.noticeListeners.delete(listener);
  }
  stats(): RawSvgRasterStats {
    return this.cache.stats();
  }
  peek(key: string): RawSvgRasterEntry | null {
    return this.cache.peek(key);
  }

  /** Exact cached entry (counts a cache hit/miss and touches LRU). */
  getCachedExact(key: string): RawSvgRasterEntry | null {
    return this.cache.get(key);
  }
  isAvailable(): boolean {
    try {
      return this.options.client.available();
    } catch {
      return false;
    }
  }

  isFailed(key: string): boolean {
    return this.failures.has(key);
  }
  hasJob(key: string): boolean {
    return this.jobsByKey.has(key);
  }

  attachReady(key: string, onReady?: () => void): void {
    if (onReady) this.jobsByKey.get(key)?.ready.add(onReady);
  }

  setDisplayPaused(paused: boolean): void {
    if (this.displayPaused === paused) return;
    this.displayPaused = paused;
    if (!paused) {
      this.pump();
      return;
    }
    for (const job of [...this.jobsByKey.values()]) {
      if (job.displayGroup === null || job.durable || job.started) continue;
      job.superseded = true;
      job.cancelled = true;
      this.removeQueuedJob(job);
    }
  }

  findDisplayCache(
    sha256: string,
    defaultColor: string,
    bucket: number,
  ): { sharp: RawSvgRasterEntry | null; underlay: RawSvgRasterEntry | null } {
    return this.cache.findDisplay(sha256, defaultColor, bucket);
  }

  /** Records a display render failure and emits one non-blocking notice. */
  recordDisplayFailure(
    key: string,
    failure: RawSvgRasterFailure,
    sha256: string,
    defaultColor: string,
  ): void {
    this.recordFailure(key, failure, sha256, defaultColor, true);
  }

  enqueueDisplay(
    kind: "preview" | "sharp",
    key: string,
    source: RawSvgAssetSource,
    bucket: number,
    color: string,
    groupKey: string,
    onReady?: () => void,
  ): void {
    const existing = this.jobsByKey.get(key);
    if (existing) {
      if (onReady) existing.ready.add(onReady);
      return;
    }
    const job = this.makeJob(kind, key, source, bucket, bucket, color, groupKey, false, onReady);
    this.jobsByKey.set(key, job);
    this.queue.push(job);
    this.pump();
  }

  /** Latest-wins: supersedes other sharp display jobs for the same group. */
  supersedeSharp(groupKey: string, keepKey: string): void {
    for (const job of [...this.jobsByKey.values()]) {
      if (job.displayGroup !== groupKey || job.kind !== "sharp" || job.key === keepKey) {
        continue;
      }
      if (job.durable) continue;
      job.superseded = true;
      if (!job.started) {
        job.cancelled = true;
        this.removeQueuedJob(job);
      } else if (this.jobsByKey.get(job.key) === job) {
        this.jobsByKey.delete(job.key);
      }
    }
  }

  /** Queues (or joins) a durable exact render for export. Never rejects. */
  requestExact(
    key: string,
    source: RawSvgAssetSource,
    targetWidth: number,
    targetHeight: number,
    color: string,
  ): Promise<RawSvgRenderOutcome> {
    if (!this.isAvailable()) {
      return Promise.resolve({
        ok: false,
        failure: { code: RAW_SVG_RASTER_UNAVAILABLE_CODE, detail: "" },
      });
    }
    this.failures.delete(key);
    return new Promise((resolve) => {
      const existing = this.jobsByKey.get(key);
      if (existing) {
        existing.durable = true;
        existing.waiters.push(resolve);
        this.pump();
        return;
      }
      const job = this.makeJob("export", key, source, targetWidth, targetHeight, color, null, true);
      job.waiters.push(resolve);
      this.jobsByKey.set(key, job);
      this.queue.push(job);
      this.pump();
    });
  }

  /** Drops the cache, marks every job stale and resolves pending waiters. */
  clear(): void {
    this.displayEpoch += 1;
    this.cache.clear();
    this.failures.clear();
    this.unavailableNotified = false;
    const jobs = new Set<RenderJob>();
    if (this.active) jobs.add(this.active);
    for (const job of this.jobsByKey.values()) jobs.add(job);
    for (const job of this.queue) jobs.add(job);
    this.jobsByKey.clear();
    this.queue.length = 0;
    this.active = null;
    this.displayPaused = false;
    for (const job of jobs) {
      job.cancelled = true;
      job.superseded = true;
      this.resolveWaiters(job, {
        ok: false,
        failure: { code: "svgRenderFailed", detail: "cancelled" },
      });
      job.ready.clear();
    }
  }

  /** Marks prior display jobs stale and clears retryable failures. */
  invalidateDisplay(): void {
    this.displayEpoch += 1;
    this.failures.clear();
    this.unavailableNotified = false;
    for (const job of [...this.jobsByKey.values()]) {
      if (job.displayGroup === null || job.durable) continue;
      job.superseded = true;
      if (!job.started) {
        job.cancelled = true;
        this.removeQueuedJob(job);
      } else if (this.jobsByKey.get(job.key) === job) {
        this.jobsByKey.delete(job.key);
      }
    }
  }

  retryRaster(sha256?: string): void {
    if (!sha256) {
      this.failures.clear();
      this.unavailableNotified = false;
      return;
    }
    const hash = sha256.trim().toLowerCase();
    for (const key of [...this.failures.keys()]) {
      if (key.startsWith(`${hash}|`)) this.failures.delete(key);
    }
    if (hash) this.unavailableNotified = false;
  }

  private makeJob(
    kind: SchedulerJobKind,
    key: string,
    source: RawSvgAssetSource,
    targetWidth: number,
    targetHeight: number,
    color: string,
    groupKey: string | null,
    durable: boolean,
    onReady?: () => void,
  ): RenderJob {
    this.generation += 1;
    return {
      key,
      sha256: source.sha256,
      defaultColor: color,
      renderer: RAW_SVG_RENDERER_VERSION,
      ipc: {
        data: source.data,
        sha256: source.sha256,
        targetWidth,
        targetHeight,
        defaultColor: color,
      },
      targetWidth,
      targetHeight,
      kind,
      displayGroup: groupKey,
      displayEpoch: this.displayEpoch,
      generation: this.generation,
      durable: durable || kind === "export",
      superseded: false,
      cancelled: false,
      started: false,
      ready: new Set(onReady ? [onReady] : []),
      waiters: [],
    };
  }

  private removeQueuedJob(job: RenderJob): void {
    const index = this.queue.indexOf(job);
    if (index >= 0) this.queue.splice(index, 1);
    if (this.jobsByKey.get(job.key) === job) this.jobsByKey.delete(job.key);
  }

  private pump(): void {
    if (this.active) return;
    let bestIndex = -1;
    let bestPriority = -1;
    for (let index = 0; index < this.queue.length; index += 1) {
      const job = this.queue[index];
      if (job.cancelled) continue;
      if (this.displayPaused && job.displayGroup !== null && !job.durable) continue;
      const priority = job.durable ? 3 : job.kind === "preview" ? 2 : 1;
      if (priority > bestPriority) {
        bestPriority = priority;
        bestIndex = index;
      }
    }
    if (bestIndex < 0) return;
    const [job] = this.queue.splice(bestIndex, 1);
    if (job.cancelled) {
      this.pump();
      return;
    }
    this.active = job;
    job.started = true;
    void this.runJob(job);
  }

  private isStale(job: RenderJob): boolean {
    if (job.cancelled || job.superseded) return true;
    return job.displayGroup !== null && !job.durable && job.displayEpoch !== this.displayEpoch;
  }

  private async runJob(job: RenderJob): Promise<void> {
    try {
      const result = await executeRenderJob(job, {
        client: this.options.client,
        decodePng: this.options.decodePng,
        timeoutMs: this.options.timeoutMs,
        isStale: () => this.isStale(job),
      });
      if (result.kind === "stale") {
        this.finishJob(job);
        return;
      }
      if (result.kind === "failure") {
        this.failJob(job, result.failure);
        return;
      }
      const entry: RawSvgRasterEntry = {
        key: job.key,
        sha256: job.sha256,
        targetWidth: job.targetWidth,
        targetHeight: job.targetHeight,
        defaultColor: job.defaultColor,
        renderer: job.renderer,
        width: result.width,
        height: result.height,
        bytes: result.width * result.height * 4,
        bitmap: result.bitmap,
        png: result.png,
        lastUsed: 0,
      };
      this.cache.put(entry);
      this.resolveWaiters(job, { ok: true, entry });
      this.callJobReady(job);
      this.finishJob(job);
    } catch (error) {
      if (this.isStale(job)) this.finishJob(job);
      else this.failJob(job, normalizeRawSvgError(error));
    }
  }

  private failJob(job: RenderJob, failure: RawSvgRasterFailure): void {
    this.recordFailure(job.key, failure, job.sha256, job.defaultColor, job.displayGroup !== null);
    this.resolveWaiters(job, { ok: false, failure });
    this.finishJob(job);
  }

  private recordFailure(
    key: string,
    failure: RawSvgRasterFailure,
    sha256: string,
    defaultColor: string,
    notify: boolean,
  ): void {
    if (this.failures.has(key)) return;
    this.failures.set(key, failure);
    if (!notify) return;
    if (failure.code === RAW_SVG_RASTER_UNAVAILABLE_CODE) {
      if (this.unavailableNotified) return;
      this.unavailableNotified = true;
    }
    const notice: RawSvgNotice = { key, sha256, defaultColor, failure };
    for (const listener of this.noticeListeners) {
      try {
        listener(notice);
      } catch {
        // A status listener must not break the queue.
      }
    }
  }

  private callJobReady(job: RenderJob): void {
    const callbacks = [...job.ready];
    job.ready.clear();
    for (const callback of callbacks) {
      try {
        callback();
      } catch {
        // A paint listener must not break the queue.
      }
    }
  }

  private resolveWaiters(job: RenderJob, outcome: RawSvgRenderOutcome): void {
    for (const waiter of job.waiters.splice(0)) waiter(outcome);
  }

  private finishJob(job: RenderJob): void {
    if (this.jobsByKey.get(job.key) === job) this.jobsByKey.delete(job.key);
    if (this.active === job) this.active = null;
    job.ready.clear();
    this.pump();
  }
}
