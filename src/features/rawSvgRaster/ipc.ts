/**
 * Native raw SVG renderer bridge (ADR 0021, Phase 3). The browser fallback has
 * no command: `available()` is false and callers receive a clean structured
 * result instead of throwing. Responses stay binary PNG bytes; raw markup never
 * reaches a DOM element.
 */

import { invoke } from "@tauri-apps/api/core";
import { isTauri } from "../../io/platform";
import {
  RAW_SVG_RASTER_INVALID_ASSET_CODE,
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

/** Default client: desktop-only command, browser fallback reports unavailable. */
export const defaultRawSvgRasterClient: RawSvgRasterClient = {
  available: () => isTauri,
  render: (request) => renderRawSvgPng(request),
};

/** True when a request failed because the browser fallback has no renderer command. */
export function isRendererUnavailableFailure(failure: RawSvgRasterFailure): boolean {
  return failure.code === RAW_SVG_RASTER_UNAVAILABLE_CODE;
}

/** True for a malformed raw SVG asset/request record. */
export function isInvalidAssetFailure(failure: RawSvgRasterFailure): boolean {
  return failure.code === RAW_SVG_RASTER_INVALID_ASSET_CODE;
}
