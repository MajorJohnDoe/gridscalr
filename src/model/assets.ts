import type { SvgArtwork } from "./svgArtwork";

/**
 * Schema 31 content-addressed asset/resource rules shared by project assets,
 * the local Tool Chest library, `.gridscalr-tools` version 2 files and the
 * project package. The model layer owns the closed kind/mime catalogues and
 * the byte budgets so features and IO never define a second copy.
 */

export type AssetKind = "png" | "jpeg" | "svg" | "rawSvg";
export type AssetMime = "image/png" | "image/jpeg" | "image/svg+xml";

export const ASSET_KINDS: readonly AssetKind[] = ["png", "jpeg", "svg", "rawSvg"];

export const ASSET_MIME_BY_KIND: Readonly<Record<AssetKind, AssetMime>> = {
  png: "image/png",
  jpeg: "image/jpeg",
  svg: "image/svg+xml",
  rawSvg: "image/svg+xml",
};

/**
 * Legacy inference for a mime without an explicit kind. Schema 33 adds the
 * explicit `rawSvg` kind; `image/svg+xml` without a kind still infers the
 * normalized `svg` value so pre-33 assets and resources stay readable. New
 * resources always carry their kind, and `assetKindMatchesMime` accepts both
 * SVG kinds for `image/svg+xml`.
 */
export const ASSET_KIND_BY_MIME: Readonly<Record<AssetMime, AssetKind>> = {
  "image/png": "png",
  "image/jpeg": "jpeg",
  "image/svg+xml": "svg",
};

/**
 * Storage budgets and exchange caps (ADR 0019). Existing image ingest limits
 * (20 MB / 4000 px) remain in `src/model/images.ts`, and the authoritative
 * project/package caps remain in `src/io/limits.ts` and `src-tauri`.
 */
export const LOCAL_TOOL_STORE_MAX_BYTES = 256 * 1024 * 1024;
export const LOCAL_SET_RESOURCE_MAX_BYTES = 64 * 1024 * 1024;
export const THUMBNAIL_CACHE_MAX_BYTES = 32 * 1024 * 1024;
export const TOOLS_FILE_V1_MAX_BYTES = 20 * 1024 * 1024;
export const TOOLS_FILE_V2_MAX_BYTES = 128 * 1024 * 1024;
export const LOCAL_LIBRARY_MAX_SETS = 100;
export const PACKAGE_WARNING_TOTAL_BYTES = 100 * 1024 * 1024;
export const PACKAGE_WARNING_LOCAL_SET_BYTES = 50 * 1024 * 1024;

export const SHA256_HEX_LENGTH = 64;
const SHA256_HEX_PATTERN = /^[0-9a-f]{64}$/;

export function isAssetKind(value: unknown): value is AssetKind {
  return typeof value === "string" && (ASSET_KINDS as readonly string[]).includes(value);
}

export function isAssetMime(value: unknown): value is AssetMime {
  return value === "image/png" || value === "image/jpeg" || value === "image/svg+xml";
}

export function assetMimeForKind(kind: AssetKind): AssetMime {
  return ASSET_MIME_BY_KIND[kind];
}

export function assetKindForMime(mime: unknown): AssetKind | null {
  return typeof mime === "string" && mime in ASSET_KIND_BY_MIME
    ? ASSET_KIND_BY_MIME[mime as AssetMime]
    : null;
}

export function assetKindMatchesMime(kind: unknown, mime: unknown): boolean {
  return isAssetKind(kind) && isAssetMime(mime) && ASSET_MIME_BY_KIND[kind] === mime;
}

/** True for a lowercase 64-character SHA-256 hex digest. */
export function isSha256Hex(value: unknown): value is string {
  return typeof value === "string" && SHA256_HEX_PATTERN.test(value);
}

/** Normalizes a stored hash for comparison without repairing an invalid value. */
export function normalizeSha256(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const lowered = value.trim().toLowerCase();
  return SHA256_HEX_PATTERN.test(lowered) ? lowered : null;
}

/** The content-addressed key for a resource or asset hash. */
export function contentAssetKey(sha256: string): string {
  return sha256.trim().toLowerCase();
}

/**
 * A content-addressed local resource record. Raster resources store the final
 * bytes as a data URL; normalized `svg` resources store primitives and no raw
 * markup; schema 33 `rawSvg` resources store the bounded raw SVG data URL as
 * opaque bytes for the native renderer (ADR 0021). `byteSize` is the byte
 * length represented by the stored content (decoded raw bytes for `rawSvg`).
 */
export interface ContentResourceDescriptor {
  sha256: string;
  kind: AssetKind;
  mime: AssetMime;
  name: string;
  width: number;
  height: number;
  byteSize: number;
}

export interface ContentResource extends ContentResourceDescriptor {
  /** PNG/JPEG data URL or schema 33 rawSvg data URL. Absent for normalized `svg`. */
  data?: string;
  /** Normalized sanitized artwork. Present for kind `svg` only. */
  svg?: SvgArtwork;
}

export function isSvgResource(
  resource: Pick<ContentResource, "kind" | "svg">,
): resource is Pick<ContentResource, "kind" | "svg"> & { svg: SvgArtwork } {
  return resource.kind === "svg" && resource.svg !== undefined;
}

/** Sorted-key JSON used for portable canonical hashing and comparisons. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .filter((key) => record[key] !== undefined)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

export function isValidContentResourceDescriptor(
  value: unknown,
): value is ContentResourceDescriptor {
  if (typeof value !== "object" || value === null) return false;
  const raw = value as Partial<ContentResourceDescriptor>;
  return (
    isSha256Hex(raw.sha256) &&
    isAssetKind(raw.kind) &&
    assetKindMatchesMime(raw.kind, raw.mime) &&
    typeof raw.name === "string" &&
    raw.name.trim().length > 0 &&
    typeof raw.width === "number" &&
    Number.isFinite(raw.width) &&
    raw.width > 0 &&
    typeof raw.height === "number" &&
    Number.isFinite(raw.height) &&
    raw.height > 0 &&
    typeof raw.byteSize === "number" &&
    Number.isFinite(raw.byteSize) &&
    raw.byteSize >= 0
  );
}
