/**
 * Runs one raw SVG render request: one client IPC call with the 15 s timeout,
 * structured error normalization, PNG validation, decode and stale checks.
 * Never rejects; the caller resolves waiters and updates the cache.
 */

import {
  RAW_SVG_RASTER_SINGLE_ENTRY_BYTES,
  RAW_SVG_RASTER_TIMEOUT_CODE,
  type RawSvgRasterClient,
  type RawSvgRasterFailure,
  type RawSvgRenderIpcRequest,
} from "./model";
import { normalizeRawSvgError } from "./ipc";
import { validateRasterPng } from "./png";
import { releaseRasterBitmap, type RawSvgRasterBitmap } from "./cache";

export interface RenderExecutionJob {
  ipc: RawSvgRenderIpcRequest;
  targetWidth: number;
  targetHeight: number;
}

export interface RenderExecutionDeps {
  client: RawSvgRasterClient;
  decodePng: (bytes: Uint8Array) => Promise<RawSvgRasterBitmap | null>;
  timeoutMs: number;
  isStale: () => boolean;
}

export type RenderExecutionResult =
  | {
      kind: "success";
      width: number;
      height: number;
      bitmap: RawSvgRasterBitmap | null;
      png: Uint8Array;
    }
  | { kind: "failure"; failure: RawSvgRasterFailure }
  | { kind: "stale" };

export async function executeRenderJob(
  job: RenderExecutionJob,
  deps: RenderExecutionDeps,
): Promise<RenderExecutionResult> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    let renderPromise: Promise<Uint8Array>;
    try {
      renderPromise = Promise.resolve(deps.client.render(job.ipc));
    } catch (error) {
      renderPromise = Promise.reject(error);
    }
    const renderResult = renderPromise.then(
      (bytes) => ({ kind: "ok" as const, bytes }),
      (error) => ({ kind: "error" as const, error }),
    );
    const timeoutResult = new Promise<{ kind: "timeout" }>((resolve) => {
      timer = setTimeout(() => resolve({ kind: "timeout" }), deps.timeoutMs);
    });
    const result = await Promise.race([renderResult, timeoutResult]);
    if (timer !== null) clearTimeout(timer);
    if (deps.isStale()) return { kind: "stale" };
    if (result.kind === "timeout") {
      return { kind: "failure", failure: { code: RAW_SVG_RASTER_TIMEOUT_CODE, detail: "" } };
    }
    if (result.kind === "error") {
      return { kind: "failure", failure: normalizeRawSvgError(result.error) };
    }
    const valid = validateRasterPng(result.bytes, {
      targetWidth: job.targetWidth,
      targetHeight: job.targetHeight,
    });
    if (!valid.ok) {
      return { kind: "failure", failure: { code: "svgRenderFailed", detail: valid.detail } };
    }
    let bitmap: RawSvgRasterBitmap | null = null;
    try {
      bitmap = await deps.decodePng(result.bytes);
    } catch {
      return { kind: "failure", failure: { code: "svgRenderFailed", detail: "decode" } };
    }
    if (deps.isStale()) {
      releaseRasterBitmap(bitmap);
      return { kind: "stale" };
    }
    if (bitmap) {
      const width = (bitmap as { width?: unknown }).width;
      const height = (bitmap as { height?: unknown }).height;
      if (
        typeof width !== "number" ||
        typeof height !== "number" ||
        !Number.isFinite(width) ||
        !Number.isFinite(height) ||
        Math.round(width) !== valid.width ||
        Math.round(height) !== valid.height
      ) {
        releaseRasterBitmap(bitmap);
        return { kind: "failure", failure: { code: "svgRenderFailed", detail: "decode" } };
      }
    }
    if (valid.width * valid.height * 4 > RAW_SVG_RASTER_SINGLE_ENTRY_BYTES) {
      releaseRasterBitmap(bitmap);
      return { kind: "failure", failure: { code: "svgRenderFailed", detail: "cache" } };
    }
    return {
      kind: "success",
      width: valid.width,
      height: valid.height,
      bitmap,
      png: result.bytes,
    };
  } catch (error) {
    if (deps.isStale()) return { kind: "stale" };
    return { kind: "failure", failure: normalizeRawSvgError(error) };
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
}
