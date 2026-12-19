/**
 * Schema 33 raw SVG raster pipeline (ADR 0021, Phase 3): pure sizing, bucket
 * quantization, export DPI caps, cache keys, LRU planning, PNG validation and
 * asset guards. No DOM, Tauri or feature imports.
 */

import { normalizeSha256 } from "../../model/assets";
import {
  RAW_SVG_BUCKETS,
  RAW_SVG_DEFAULT_COLOR_PATTERN,
  RAW_SVG_EXPORT_DPI,
  RAW_SVG_MAX_INTRINSIC_SIDE,
  RAW_SVG_MAX_PIXELS,
  RAW_SVG_MAX_PNG_BYTES,
  RAW_SVG_MAX_SIDE,
  RAW_SVG_PREVIEW_BUCKET,
  RAW_SVG_RASTER_CACHE_BYTES,
  RAW_SVG_RENDERER_VERSION,
  RAW_SVG_RENDER_TIMEOUT_MS,
  rawSvgDataUrlByteLength,
} from "../../model/rawSvg";
import type { ImageAsset } from "../../model/types";

export {
  RAW_SVG_BUCKETS,
  RAW_SVG_EXPORT_DPI,
  RAW_SVG_MAX_PIXELS,
  RAW_SVG_MAX_PNG_BYTES,
  RAW_SVG_MAX_SIDE,
  RAW_SVG_PREVIEW_BUCKET,
  RAW_SVG_RASTER_CACHE_BYTES,
  RAW_SVG_RENDERER_VERSION,
  RAW_SVG_RENDER_TIMEOUT_MS,
};

/** Display sharp-render debounce after the view settles. */
export const RAW_SVG_RASTER_SETTLE_MS = 120;
/** A 4096² RGBA bitmap is the single-entry maximum; the cache holds two. */
export const RAW_SVG_RASTER_SINGLE_ENTRY_BYTES = RAW_SVG_MAX_PIXELS * 4;
export const RAW_SVG_RASTER_UNAVAILABLE_CODE = "rawSvgRendererUnavailable";
export const RAW_SVG_RASTER_INVALID_ASSET_CODE = "rawSvgInvalidAsset";
export const RAW_SVG_RASTER_TIMEOUT_CODE = "svgRenderTimeout";

export interface RawSvgAssetSource {
  sha256: string;
  data: string;
  width: number;
  height: number;
}

export interface RawSvgRasterTarget {
  targetWidth: number;
  targetHeight: number;
}

export interface RawSvgDisplayTarget extends RawSvgRasterTarget {
  bucket: number;
}

export interface RawSvgIntrinsicSize {
  width: number;
  height: number;
}

export interface RawSvgDisplayInput {
  widthPt: number;
  heightPt: number;
  zoom: number;
  dpr: number;
  /** Intrinsic CSS-pixel size of the SVG source, used for aspect-aware bucket sizing. */
  intrinsicWidth: number;
  intrinsicHeight: number;
}

/** Item or draft placement in page points and the resolved render colour. */
export interface RawSvgRasterLookupInput {
  sha256: string;
  data: string;
  width: number;
  height: number;
  widthPt: number;
  heightPt: number;
  color: string;
  /** Stable placement identity; repeated canvases share it, different items differ. */
  placementKey: string;
}

export interface RawSvgRasterFailure {
  code: string;
  detail: string;
}

export interface RawSvgRasterCacheMeta {
  key: string;
  bytes: number;
  lastUsed: number;
}

export interface RawSvgRenderIpcRequest {
  data: string;
  sha256: string;
  targetWidth: number;
  targetHeight: number;
  defaultColor: string;
}

export interface RawSvgRasterClient {
  available(): boolean;
  render(request: RawSvgRenderIpcRequest): Promise<Uint8Array>;
}

function finiteNonNegative(value: number): number {
  if (value === Number.POSITIVE_INFINITY) return value;
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function desiredRasterSide(value: number): number {
  if (value === Number.POSITIVE_INFINITY) return value;
  return Number.isFinite(value) && value > 0 ? Math.max(1, Math.ceil(value)) : 1;
}

function finitePositiveOrDefault(value: number, fallback: number): number {
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function roundedIntrinsicSide(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const rounded = Math.round(value);
  return rounded >= 1 && rounded <= RAW_SVG_MAX_INTRINSIC_SIDE ? rounded : null;
}

/** Validates a raw SVG source record without parsing or decoding markup. */
export function rawSvgSourceFromFields(input: {
  sha256: unknown;
  data: unknown;
  width: unknown;
  height: unknown;
}): RawSvgAssetSource | null {
  const sha256 = normalizeSha256(input.sha256);
  if (!sha256 || typeof input.data !== "string") return null;
  if (rawSvgDataUrlByteLength(input.data) === null) return null;
  const width = roundedIntrinsicSide(input.width);
  const height = roundedIntrinsicSide(input.height);
  if (width === null || height === null) return null;
  return { sha256, data: input.data, width, height };
}

interface CachedAssetSource {
  data: unknown;
  sha256: unknown;
  byteSize: unknown;
  width: unknown;
  height: unknown;
  source: RawSvgAssetSource | null;
}

const assetSourceCache = new WeakMap<ImageAsset, CachedAssetSource>();

function validateRawSvgAssetSource(asset: ImageAsset): RawSvgAssetSource | null {
  if (typeof asset.data !== "string") return null;
  const decoded = rawSvgDataUrlByteLength(asset.data);
  if (decoded === null) return null;
  if (
    typeof asset.byteSize !== "number" ||
    !Number.isFinite(asset.byteSize) ||
    asset.byteSize !== decoded
  ) {
    return null;
  }
  const sha256 = normalizeSha256(asset.sha256);
  if (!sha256) return null;
  const width = roundedIntrinsicSide(asset.width);
  const height = roundedIntrinsicSide(asset.height);
  if (width === null || height === null) return null;
  return { sha256, data: asset.data, width, height };
}

/** Validates a project image asset as a renderable schema 33 raw SVG. */
export function rawSvgAssetSource(asset: ImageAsset | null | undefined): RawSvgAssetSource | null {
  if (!asset || asset.kind !== "rawSvg" || asset.mime !== "image/svg+xml") return null;
  const cached = assetSourceCache.get(asset);
  if (
    cached &&
    cached.data === asset.data &&
    cached.sha256 === asset.sha256 &&
    cached.byteSize === asset.byteSize &&
    cached.width === asset.width &&
    cached.height === asset.height
  ) {
    return cached.source;
  }
  const source = validateRawSvgAssetSource(asset);
  assetSourceCache.set(asset, {
    data: asset.data,
    sha256: asset.sha256,
    byteSize: asset.byteSize,
    width: asset.width,
    height: asset.height,
    source,
  });
  return source;
}

/** Canonical lowercase `#rrggbb` for the render request default colour. */
export function normalizeRawSvgDefaultColor(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const color = value.trim().toLowerCase();
  return RAW_SVG_DEFAULT_COLOR_PATTERN.test(color) ? color : null;
}

/** Smallest render bucket (longest side) that covers the required pixels. */
export function selectRawSvgBucket(requiredPx: number): number {
  if (requiredPx === Number.POSITIVE_INFINITY) return RAW_SVG_MAX_SIDE;
  const need = Number.isFinite(requiredPx) ? Math.max(0, requiredPx) : 0;
  for (const bucket of RAW_SVG_BUCKETS) if (bucket >= need) return bucket;
  return RAW_SVG_MAX_SIDE;
}

/**
 * Display target box from the placed page-point rectangle, viewport zoom and
 * DPR. The box is square; the native command preserves SVG intrinsic aspect.
 */
export function displayRasterTarget(input: RawSvgDisplayInput): RawSvgDisplayTarget {
  const width = finiteNonNegative(input.widthPt);
  const height = finiteNonNegative(input.heightPt);
  const zoom = finitePositiveOrDefault(input.zoom, 1);
  const dpr = finitePositiveOrDefault(input.dpr, 1);
  const intrinsicWidth = finitePositiveOrDefault(input.intrinsicWidth, 1);
  const intrinsicHeight = finitePositiveOrDefault(input.intrinsicHeight, 1);
  const intrinsicLong = Math.max(intrinsicWidth, intrinsicHeight);
  const unit = zoom * dpr;
  const need = Math.ceil(
    Math.max(
      width * unit * (intrinsicLong / intrinsicWidth),
      height * unit * (intrinsicLong / intrinsicHeight),
    ),
  );
  const bucket = Number.isFinite(need) ? selectRawSvgBucket(need) : RAW_SVG_MAX_SIDE;
  return { targetWidth: bucket, targetHeight: bucket, bucket };
}

/** Fitted output dimensions the native command will return for one box. */
export function fittedRasterDimensions(
  intrinsicWidth: number,
  intrinsicHeight: number,
  targetWidth: number,
  targetHeight: number,
): RawSvgRasterTarget | null {
  if (
    ![intrinsicWidth, intrinsicHeight, targetWidth, targetHeight].every(
      (value) => Number.isFinite(value) && value > 0,
    )
  ) {
    return null;
  }
  const scale = Math.min(targetWidth / intrinsicWidth, targetHeight / intrinsicHeight);
  const width = Math.max(1, Math.round(intrinsicWidth * scale));
  const height = Math.max(1, Math.round(intrinsicHeight * scale));
  if (
    width > RAW_SVG_MAX_SIDE ||
    height > RAW_SVG_MAX_SIDE ||
    width * height > RAW_SVG_MAX_PIXELS
  ) {
    return null;
  }
  return { targetWidth: width, targetHeight: height };
}

/** Uniformly fits a desired pixel box into the 4096 side / 16 MP caps. */
export function capRasterBox(width: number, height: number): RawSvgRasterTarget {
  const desiredW = desiredRasterSide(width);
  const desiredH = desiredRasterSide(height);
  if (desiredW === Number.POSITIVE_INFINITY || desiredH === Number.POSITIVE_INFINITY) {
    if (desiredW === Number.POSITIVE_INFINITY && desiredH === Number.POSITIVE_INFINITY) {
      return { targetWidth: RAW_SVG_MAX_SIDE, targetHeight: RAW_SVG_MAX_SIDE };
    }
    return desiredW === Number.POSITIVE_INFINITY
      ? { targetWidth: RAW_SVG_MAX_SIDE, targetHeight: 1 }
      : { targetWidth: 1, targetHeight: RAW_SVG_MAX_SIDE };
  }
  let scale = 1;
  if (desiredW > RAW_SVG_MAX_SIDE) scale = Math.min(scale, RAW_SVG_MAX_SIDE / desiredW);
  if (desiredH > RAW_SVG_MAX_SIDE) scale = Math.min(scale, RAW_SVG_MAX_SIDE / desiredH);
  const scaledW = desiredW * scale;
  const scaledH = desiredH * scale;
  const pixels = scaledW * scaledH;
  if (pixels > RAW_SVG_MAX_PIXELS) {
    scale *= Math.sqrt(RAW_SVG_MAX_PIXELS / pixels);
  }
  const targetWidth = Math.min(RAW_SVG_MAX_SIDE, Math.max(1, Math.floor(desiredW * scale)));
  const targetHeight = Math.min(RAW_SVG_MAX_SIDE, Math.max(1, Math.floor(desiredH * scale)));
  return { targetWidth, targetHeight };
}

/**
 * PDF export target box at the 300 DPI cap, bounded by the hard caps. With an
 * intrinsic SVG size the box preserves that aspect while covering both placed
 * pixel axes, so a stretched placement keeps at least its required resolution.
 */
export function exportRasterTarget(
  widthPt: number,
  heightPt: number,
  dpi: number = RAW_SVG_EXPORT_DPI,
  intrinsic?: RawSvgIntrinsicSize,
): RawSvgRasterTarget {
  const resolvedDpi = finitePositiveOrDefault(dpi, RAW_SVG_EXPORT_DPI);
  const width = finiteNonNegative(widthPt);
  const height = finiteNonNegative(heightPt);
  const placedW = Math.max(1, Math.ceil((width / 72) * resolvedDpi));
  const placedH = Math.max(1, Math.ceil((height / 72) * resolvedDpi));
  const intrinsicW = intrinsic ? finitePositiveOrDefault(intrinsic.width, 0) : 0;
  const intrinsicH = intrinsic ? finitePositiveOrDefault(intrinsic.height, 0) : 0;
  if (intrinsicW <= 0 || intrinsicH <= 0) return capRasterBox(placedW, placedH);
  const scale = Math.max(placedW / intrinsicW, placedH / intrinsicH);
  return capRasterBox(
    Math.max(1, Math.ceil(intrinsicW * scale)),
    Math.max(1, Math.ceil(intrinsicH * scale)),
  );
}

/** Flat cache key: sha256|targetWxH|defaultColor|renderer version. */
export function rawSvgRasterKey(
  sha256: string,
  targetWidth: number,
  targetHeight: number,
  defaultColor: string,
  renderer: string = RAW_SVG_RENDERER_VERSION,
): string | null {
  const hash = normalizeSha256(sha256);
  const color = normalizeRawSvgDefaultColor(defaultColor);
  if (!hash || !color || !renderer) return null;
  if (!Number.isInteger(targetWidth) || !Number.isInteger(targetHeight)) return null;
  if (
    targetWidth < 1 ||
    targetHeight < 1 ||
    targetWidth > RAW_SVG_MAX_SIDE ||
    targetHeight > RAW_SVG_MAX_SIDE
  ) {
    return null;
  }
  if (targetWidth * targetHeight > RAW_SVG_MAX_PIXELS) return null;
  return `${hash}|${targetWidth}x${targetHeight}|${color}|${renderer}`;
}

/** Coalescing group key for one asset and resolved default colour. */
export function rawSvgRasterGroupKey(
  sha256: string,
  defaultColor: string,
  renderer: string = RAW_SVG_RENDERER_VERSION,
): string | null {
  const hash = normalizeSha256(sha256);
  const color = normalizeRawSvgDefaultColor(defaultColor);
  if (!hash || !color || !renderer) return null;
  return `${hash}|${color}|${renderer}`;
}

/** RGBA byte accounting for one decoded bitmap. */
export function rasterByteSize(width: number, height: number): number {
  const w = Number.isFinite(width) ? Math.max(0, Math.floor(width)) : 0;
  const h = Number.isFinite(height) ? Math.max(0, Math.floor(height)) : 0;
  return w * h * 4;
}

/**
 * LRU keys to evict so the incoming entry fits `budgetBytes`. Kept keys and
 * the incoming key are never returned; any overshoot is bounded by the kept
 * and incoming entries themselves.
 */
export function selectRasterCacheEvictions(
  entries: readonly RawSvgRasterCacheMeta[],
  incoming: { key: string; bytes: number },
  budgetBytes: number,
  keep: ReadonlySet<string> = new Set(),
): string[] {
  const budget = Number.isFinite(budgetBytes) ? Math.max(0, budgetBytes) : 0;
  const incomingBytes = Number.isFinite(incoming.bytes) ? Math.max(0, incoming.bytes) : 0;
  const keptBytes = entries
    .filter((entry) => entry.key !== incoming.key && keep.has(entry.key))
    .reduce((total, entry) => total + Math.max(0, entry.bytes), 0);
  const others = entries.filter((entry) => entry.key !== incoming.key && !keep.has(entry.key));
  let bytes =
    keptBytes +
    incomingBytes +
    others.reduce((total, entry) => total + Math.max(0, entry.bytes), 0);
  if (bytes <= budget) return [];
  const ordered = [...others].sort(
    (left, right) => left.lastUsed - right.lastUsed || left.key.localeCompare(right.key),
  );
  const evict: string[] = [];
  for (const entry of ordered) {
    if (bytes <= budget) break;
    evict.push(entry.key);
    bytes -= Math.max(0, entry.bytes);
  }
  return evict;
}
