/**
 * Native raw SVG renderer bridge (ADR 0021, Phase 3). The browser fallback has
 * no command: `available()` is false and callers receive a clean structured
 * result instead of throwing. Responses stay binary PNG bytes; raw markup never
 * reaches a DOM element.
 */

import { invoke } from "@tauri-apps/api/core";
import { isTauri } from "../../io/platform";
import { RAW_SVG_MAX_INTRINSIC_SIDE, RAW_SVG_RENDER_TIMEOUT_MS } from "../../model/rawSvg";
import {
  RAW_SVG_RASTER_INVALID_ASSET_CODE,
  RAW_SVG_RASTER_TIMEOUT_CODE,
  RAW_SVG_RASTER_UNAVAILABLE_CODE,
  type RawSvgRasterClient,
  type RawSvgRasterFailure,
  type RawSvgRenderIpcRequest,
} from "./model";

function missingCommandMessage(message: string): boolean {
  return /command\b.*\bnot found|unknown command|not implemented/i.test(message);
}

/** Normalizes a Tauri invocation failure into a structured render failure. */
export function normalizeRawSvgError(error: unknown): RawSvgRasterFailure {
  if (typeof error === "object" && error !== null) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === "string" && code) {
      const detail = (error as { detail?: unknown }).detail;
      return { code, detail: typeof detail === "string" ? detail : "" };
    }
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && missingCommandMessage(message)) {
      return { code: RAW_SVG_RASTER_UNAVAILABLE_CODE, detail: "" };
    }
  }
  if (typeof error === "string" && missingCommandMessage(error)) {
    return { code: RAW_SVG_RASTER_UNAVAILABLE_CODE, detail: "" };
  }
  return { code: "svgRenderFailed", detail: "" };
}

/** Converts the binary IPC response to PNG bytes like `readFileBytes` does. */
export function pngBytesFromResponse(response: unknown): Uint8Array {
  if (response instanceof ArrayBuffer) return new Uint8Array(response);
  if (ArrayBuffer.isView(response)) {
    return new Uint8Array(response.buffer, response.byteOffset, response.byteLength);
  }
  if (Array.isArray(response) && response.every((byte) => Number.isInteger(byte))) {
    return Uint8Array.from(response as number[]);
  }
  throw new Error("svgRenderFailed:unexpectedResponse");
}

/** Invokes `svg_render_raw` and returns the PNG bytes. */
export async function renderRawSvgPng(request: RawSvgRenderIpcRequest): Promise<Uint8Array> {
  const response = await invoke<ArrayBuffer | ArrayBufferView | number[]>("svg_render_raw", {
    data: request.data,
    sha256: request.sha256,
    targetWidth: request.targetWidth,
    targetHeight: request.targetHeight,
    defaultColor: request.defaultColor,
  });
  return pngBytesFromResponse(response);
}

/** Trusted intrinsic dimensions returned by `svg_inspect_raw`. */
export interface RawSvgInfo {
  width: number;
  height: number;
  renderer: string;
}

export type RawSvgInspectOutcome =
  { ok: true; info: RawSvgInfo } | { ok: false; failure: RawSvgRasterFailure };

export interface RawSvgInspectClient {
  inspect(data: string, sha256: string): Promise<RawSvgInfo>;
}

export interface RawSvgInspectOptions {
  timeoutMs?: number;
  client?: RawSvgInspectClient;
}

/** Invokes `svg_inspect_raw` and returns trusted intrinsic CSS-pixel dimensions. */
export async function inspectRawSvgInfo(data: string, sha256: string): Promise<RawSvgInfo> {
  return invoke<RawSvgInfo>("svg_inspect_raw", { data, sha256 });
}

export const defaultRawSvgInspectClient: RawSvgInspectClient = {
  inspect: (data, sha256) => inspectRawSvgInfo(data, sha256),
};

/** Default client: desktop-only command, browser fallback reports unavailable. */
export const defaultRawSvgRasterClient: RawSvgRasterClient = {
  available: () => isTauri,
  render: (request) => renderRawSvgPng(request),
};

/** True when the native raw SVG renderer command is available (desktop app). */
export function rawSvgRendererAvailable(): boolean {
  try {
    return defaultRawSvgRasterClient.available();
  } catch {
    return false;
  }
}

function validInspectInfo(value: unknown): RawSvgInfo | null {
  if (typeof value !== "object" || value === null) return null;
  const raw = value as { width?: unknown; height?: unknown; renderer?: unknown };
  if (
    typeof raw.width !== "number" ||
    !Number.isInteger(raw.width) ||
    raw.width < 1 ||
    raw.width > RAW_SVG_MAX_INTRINSIC_SIDE ||
    typeof raw.height !== "number" ||
    !Number.isInteger(raw.height) ||
    raw.height < 1 ||
    raw.height > RAW_SVG_MAX_INTRINSIC_SIDE ||
    typeof raw.renderer !== "string" ||
    !raw.renderer.trim()
  ) {
    return null;
  }
  return { width: raw.width, height: raw.height, renderer: raw.renderer };
}

/**
 * Runs `svg_inspect_raw` with a bounded timeout and structured errors. Browser
 * fallback never invokes IPC and returns `rawSvgRendererUnavailable`. Nothing
 * here parses or inserts raw SVG markup.
 */
export async function inspectRawSvg(
  data: string,
  sha256: string,
  options: RawSvgInspectOptions = {},
): Promise<RawSvgInspectOutcome> {
  if (!rawSvgRendererAvailable()) {
    return { ok: false, failure: { code: RAW_SVG_RASTER_UNAVAILABLE_CODE, detail: "" } };
  }
  const timeoutMs =
    typeof options.timeoutMs === "number" &&
    Number.isFinite(options.timeoutMs) &&
    options.timeoutMs > 0
      ? options.timeoutMs
      : RAW_SVG_RENDER_TIMEOUT_MS;
  const client = options.client ?? defaultRawSvgInspectClient;
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    const result = await Promise.race([
      Promise.resolve()
        .then(() => client.inspect(data, sha256))
        .then(
          (value) => ({ kind: "ok" as const, value }),
          (error: unknown) => ({ kind: "error" as const, error }),
        ),
      new Promise<{ kind: "timeout" }>((resolve) => {
        timer = setTimeout(() => resolve({ kind: "timeout" }), timeoutMs);
      }),
    ]);
    if (timer !== null) clearTimeout(timer);
    if (result.kind === "timeout") {
      return { ok: false, failure: { code: RAW_SVG_RASTER_TIMEOUT_CODE, detail: "" } };
    }
    if (result.kind === "error") {
      return { ok: false, failure: normalizeRawSvgError(result.error) };
    }
    const info = validInspectInfo(result.value);
    if (!info) {
      const raw = result.value as { width?: unknown; height?: unknown } | null;
      const badSize = typeof raw?.width === "number" || typeof raw?.height === "number";
      return {
        ok: false,
        failure: { code: badSize ? "svgInvalidSize" : "svgRenderFailed", detail: "inspect" },
      };
    }
    return { ok: true, info };
  } catch (error) {
    if (timer !== null) clearTimeout(timer);
    return { ok: false, failure: normalizeRawSvgError(error) };
  }
}

/** True when a request failed because the browser fallback has no renderer command. */
export function isRendererUnavailableFailure(failure: RawSvgRasterFailure): boolean {
  return failure.code === RAW_SVG_RASTER_UNAVAILABLE_CODE;
}

/** True for a malformed raw SVG asset/request record. */
export function isInvalidAssetFailure(failure: RawSvgRasterFailure): boolean {
  return failure.code === RAW_SVG_RASTER_INVALID_ASSET_CODE;
}
