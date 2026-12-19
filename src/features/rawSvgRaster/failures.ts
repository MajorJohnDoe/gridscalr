/**
 * Retryable raw SVG render failures and non-blocking notices, split from the
 * scheduler so each module stays small (ADR 0021, Phase 3).
 */

import { RAW_SVG_RASTER_UNAVAILABLE_CODE, type RawSvgRasterFailure } from "./model";
import type { RawSvgNotice } from "./types";

export class RawSvgFailureTracker {
  private readonly failures = new Map<string, RawSvgRasterFailure>();
  private readonly listeners = new Set<(notice: RawSvgNotice) => void>();
  private unavailableNotified = false;

  constructor(onNotice?: (notice: RawSvgNotice) => void) {
    if (onNotice) this.listeners.add(onNotice);
  }

  subscribe(listener: (notice: RawSvgNotice) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  isFailed(key: string): boolean {
    return this.failures.has(key);
  }

  clearAll(): void {
    this.failures.clear();
    this.unavailableNotified = false;
  }

  clearKey(key: string): void {
    this.failures.delete(key);
  }

  retry(sha256?: string): void {
    if (!sha256) {
      this.clearAll();
      return;
    }
    const hash = sha256.trim().toLowerCase();
    for (const key of [...this.failures.keys()]) {
      if (key.startsWith(`${hash}|`)) this.failures.delete(key);
    }
    if (hash) this.unavailableNotified = false;
  }

  record(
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
    for (const listener of this.listeners) {
      try {
        listener(notice);
      } catch {
        // A status listener must not break the queue.
      }
    }
  }
}
