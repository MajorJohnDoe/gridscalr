/**
 * PNG header and output-cap validation for raw SVG native render responses
 * (ADR 0021). Reads only the signature and IHDR; decoded pixels are separate.
 */

import {
  RAW_SVG_MAX_PIXELS,
  RAW_SVG_MAX_PNG_BYTES,
  RAW_SVG_MAX_SIDE,
  type RawSvgRasterTarget,
} from "./model";

export interface PngDimensions {
  width: number;
  height: number;
}

function isPngSignature(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 24) return false;
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  for (let index = 0; index < signature.length; index += 1) {
    if (bytes[index] !== signature[index]) return false;
  }
  return true;
}

function readUint32Be(bytes: Uint8Array, offset: number): number {
  return (((bytes[offset] << 24) |
    (bytes[offset + 1] << 16) |
    (bytes[offset + 2] << 8) |
    bytes[offset + 3]) >>>
    0) as number;
}

/** Reads the IHDR width/height from a PNG header, or null when malformed. */
export function parsePngDimensions(bytes: Uint8Array): PngDimensions | null {
  if (!isPngSignature(bytes)) return null;
  if (readUint32Be(bytes, 8) !== 13) return null;
  if (bytes[12] !== 0x49 || bytes[13] !== 0x48 || bytes[14] !== 0x44 || bytes[15] !== 0x52) {
    return null;
  }
  const width = readUint32Be(bytes, 16);
  const height = readUint32Be(bytes, 20);
  if (!width || !height) return null;
  return { width, height };
}

export type RawSvgPngValidation =
  { ok: true; width: number; height: number } | { ok: false; detail: string };

/** Validates a native render PNG response against bytes, caps and target box. */
export function validateRasterPng(
  bytes: Uint8Array,
  target: RawSvgRasterTarget,
  options: { maxBytes?: number } = {},
): RawSvgPngValidation {
  const maxBytes = options.maxBytes ?? RAW_SVG_MAX_PNG_BYTES;
  if (!(bytes instanceof Uint8Array) || bytes.byteLength < 1) {
    return { ok: false, detail: "png-bytes" };
  }
  if (bytes.byteLength > maxBytes) return { ok: false, detail: "png-size" };
  const dims = parsePngDimensions(bytes);
  if (!dims) return { ok: false, detail: "png-header" };
  if (
    dims.width > RAW_SVG_MAX_SIDE ||
    dims.height > RAW_SVG_MAX_SIDE ||
    dims.width * dims.height > RAW_SVG_MAX_PIXELS
  ) {
    return { ok: false, detail: "png-dimensions" };
  }
  if (
    !Number.isFinite(target.targetWidth) ||
    !Number.isFinite(target.targetHeight) ||
    dims.width > target.targetWidth ||
    dims.height > target.targetHeight
  ) {
    return { ok: false, detail: "png-target" };
  }
  return { ok: true, width: dims.width, height: dims.height };
}
