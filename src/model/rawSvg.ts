/**
 * Schema 33 raw SVG fallback constants and pure field guards (ADR 0021).
 *
 * Raw SVG source bytes are opaque data in the project, local library,
 * exchange files and packages. Model code never parses or renders markup; it
 * only validates the bounded base64 data-URL channel and numeric fields (and
 * content-addressed hashing may decode the base64 bytes). Only the native Rust
 * renderer parses or converts the decoded markup (Phase 2+). Phase 2 pins
 * these constants against the Rust guard modules.
 */

export const RAW_SVG_MAX_BYTES = 2 * 1024 * 1024;
export const RAW_SVG_DATA_URL_PREFIX = "data:image/svg+xml;base64,";
export const RAW_SVG_DATA_URL_MAX_CHARS = 2_796_230;
export const RAW_SVG_MAX_REWRITTEN_BYTES = 4 * 1024 * 1024;
export const RAW_SVG_MAX_XML_NODES = 50_000;
export const RAW_SVG_MAX_DEPTH = 64;
export const RAW_SVG_MAX_RESOLVED_NODES = 50_000;
export const RAW_SVG_MAX_FILTER_PRIMITIVES = 8;
export const RAW_SVG_MAX_FILTER_WORK_UNITS = 8;
export const RAW_SVG_MAX_CONVOLVE_ORDER = 3;
export const RAW_SVG_MAX_FILTER_LAYER_FACTOR = 2;
export const RAW_SVG_MAX_ISOLATION_DEPTH = 8;
export const RAW_SVG_MAX_ISOLATED_LAYER_FACTOR = 4;
export const RAW_SVG_MAX_INTRINSIC_SIDE = 1_000_000;
export const RAW_SVG_MAX_EMBEDDED_IMAGE_SIDE = 4000;
export const RAW_SVG_MAX_EMBEDDED_IMAGE_PIXELS = 16_000_000;
export const RAW_SVG_MAX_IMAGE_NODES = 8;
export const RAW_SVG_MAX_HREF_CHAIN_DEPTH = 16;
export const RAW_SVG_MAX_HREF_TRAVERSALS = 4096;
export const RAW_SVG_MAX_SIDE = 4096;
export const RAW_SVG_MAX_PIXELS = 4096 * 4096;
export const RAW_SVG_MAX_PNG_BYTES = 32 * 1024 * 1024;
export const RAW_SVG_BUCKETS = [256, 512, 1024, 2048, 4096] as const;
export const RAW_SVG_PREVIEW_BUCKET = 256;
export const RAW_SVG_THUMBNAIL_SIDE = 96;
export const RAW_SVG_DEFAULT_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;
export const RAW_SVG_RASTER_CACHE_BYTES = 128 * 1024 * 1024;
export const RAW_SVG_EXPORT_DPI = 300;
export const RAW_SVG_RENDER_TIMEOUT_MS = 15_000;
export const RAW_SVG_RENDERER_VERSION = "resvg-0.51.0-liberation-2.1.5-1";

const BASE64_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const BASE64_PATTERN = /^[A-Za-z0-9+/]*={0,2}$/;

function base64DecodedLength(payload: string): number | null {
  if (!payload || payload.length % 4 !== 0) return null;
  if (!BASE64_PATTERN.test(payload)) return null;
  const padding = payload.endsWith("==") ? 2 : payload.endsWith("=") ? 1 : 0;
  if (payload.length - padding < 2) return null;
  // Standard base64 leaves unused trailing bits zero. Rejecting non-canonical
  // padding avoids a data URL whose decoded bytes differ across decoders.
  if (padding === 2) {
    const last = BASE64_ALPHABET.indexOf(payload[payload.length - 3]);
    if (last < 0 || (last & 0x0f) !== 0) return null;
  } else if (padding === 1) {
    const last = BASE64_ALPHABET.indexOf(payload[payload.length - 2]);
    if (last < 0 || (last & 0x03) !== 0) return null;
  }
  return (payload.length / 4) * 3 - padding;
}

/**
 * True for the exact raw SVG data-URL channel with a non-empty payload. This
 * prefix guard is the normalization boundary; base64 validity and the byte
 * caps are checked by `rawSvgDataUrlByteLength` for the doctor and adapters.
 */
export function isRawSvgDataString(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.startsWith(RAW_SVG_DATA_URL_PREFIX) &&
    value.length > RAW_SVG_DATA_URL_PREFIX.length
  );
}

/** Decoded raw byte length for a valid bounded raw SVG data URL, else null. */
export function rawSvgDataUrlByteLength(value: unknown): number | null {
  if (typeof value !== "string") return null;
  if (value.length > RAW_SVG_DATA_URL_MAX_CHARS) return null;
  if (!value.startsWith(RAW_SVG_DATA_URL_PREFIX)) return null;
  const decoded = base64DecodedLength(value.slice(RAW_SVG_DATA_URL_PREFIX.length));
  if (decoded === null || decoded < 1 || decoded > RAW_SVG_MAX_BYTES) return null;
  return decoded;
}

function validRoundedDimension(value: unknown): boolean {
  if (typeof value !== "number" || !Number.isFinite(value)) return false;
  const rounded = Math.round(value);
  return rounded >= 1 && rounded <= RAW_SVG_MAX_INTRINSIC_SIDE;
}

/**
 * Schema 33 rawSvg asset/resource field invariant: exact channel, bounded
 * standard base64, decoded length matching `byteSize` and intrinsic CSS-pixel
 * dimensions rounded into 1…1,000,000. Never parses the SVG markup.
 */
export function isValidRawSvgAssetFields(input: {
  data: unknown;
  byteSize: unknown;
  width: unknown;
  height: unknown;
}): boolean {
  const decoded = rawSvgDataUrlByteLength(input.data);
  if (decoded === null) return false;
  if (
    typeof input.byteSize !== "number" ||
    !Number.isFinite(input.byteSize) ||
    input.byteSize !== decoded
  ) {
    return false;
  }
  return validRoundedDimension(input.width) && validRoundedDimension(input.height);
}
