import { base64ToBytes, bytesToBase64 } from "../../../io/base64";
import { sha256Hex } from "../../../io/platform";
import {
  ASSET_MIME_BY_KIND,
  assetKindForMime,
  assetKindMatchesMime,
  canonicalJson,
  isAssetKind,
  isAssetMime,
  isSha256Hex,
  normalizeSha256,
  type AssetKind,
} from "../../../model/assets";
import {
  RAW_SVG_MAX_BYTES,
  RAW_SVG_MAX_INTRINSIC_SIDE,
  RAW_SVG_DATA_URL_PREFIX,
  rawSvgDataUrlByteLength,
} from "../../../model/rawSvg";
import { SVG_MAX_BYTES, type SvgArtwork } from "../../../model/svgArtwork";
import { isValidSvgArtwork, validateSvgArtwork } from "../../../model/svgArtworkValidation";
import type { ContentResource, ImageAsset } from "../../../model/types";

/**
 * Content-addressed resource hashing and conversion (ADR 0019, ADR 0021). The
 * hash is SHA-256 over the final stored bytes: decoded PNG/JPEG bytes, the
 * canonical JSON of normalized SVG artwork, or the decoded RAW source bytes for
 * schema 33 rawSvg resources.
 */

export function resourceContentBytes(
  resource: Pick<ContentResource, "kind" | "data" | "svg">,
): Uint8Array {
  if (resource.kind === "svg") {
    return new TextEncoder().encode(canonicalJson(resource.svg ?? null));
  }
  if (typeof resource.data !== "string" || !resource.data) return new Uint8Array();
  if (resource.kind === "rawSvg" && !resource.data.startsWith(RAW_SVG_DATA_URL_PREFIX)) {
    return new Uint8Array();
  }
  return base64ToBytes(resource.data);
}

export async function hashCodeBytes(bytes: Uint8Array): Promise<string> {
  return sha256Hex(bytes);
}

export async function computeResourceHash(
  resource: Pick<ContentResource, "kind" | "data" | "svg">,
): Promise<string> {
  return sha256Hex(resourceContentBytes(resource));
}

export function assetContentBytes(
  asset: Pick<ImageAsset, "mime" | "kind" | "data" | "svg">,
): Uint8Array {
  const kind = asset.kind && isAssetKind(asset.kind) ? asset.kind : assetKindForMime(asset.mime);
  if (kind === "svg") {
    return new TextEncoder().encode(canonicalJson(asset.svg ?? null));
  }
  if (typeof asset.data !== "string" || !asset.data) return new Uint8Array();
  if (kind === "rawSvg" && !asset.data.startsWith(RAW_SVG_DATA_URL_PREFIX)) {
    return new Uint8Array();
  }
  return base64ToBytes(asset.data);
}

export async function assetContentHash(
  asset: Pick<ImageAsset, "mime" | "kind" | "data" | "svg">,
): Promise<string> {
  return sha256Hex(assetContentBytes(asset));
}

export function contentResourceFromAsset(
  asset: ImageAsset,
  fallbackHash?: string,
): ContentResource | undefined {
  const hash =
    normalizeSha256(asset.sha256) ?? (fallbackHash ? normalizeSha256(fallbackHash) : null);
  if (!hash) return undefined;
  const kind: AssetKind | null =
    asset.kind && isAssetKind(asset.kind) ? asset.kind : assetKindForMime(asset.mime);
  if (!kind || !isAssetMime(asset.mime) || !assetKindMatchesMime(kind, asset.mime))
    return undefined;
  const resource: ContentResource = {
    sha256: hash,
    kind,
    mime: asset.mime,
    name: asset.name,
    width: asset.width,
    height: asset.height,
    byteSize: asset.byteSize,
  };
  if (kind === "svg") {
    if (asset.svg) resource.svg = structuredClone(asset.svg);
  } else if (asset.data) {
    resource.data = asset.data;
  }
  return resource;
}

export function imageAssetFromResource(resource: ContentResource, id: string): ImageAsset {
  const asset: ImageAsset = {
    id,
    name: resource.name,
    kind: resource.kind,
    mime: resource.mime,
    sha256: resource.sha256,
    width: resource.width,
    height: resource.height,
    byteSize: resource.byteSize,
    data: resource.kind === "svg" ? "" : (resource.data ?? ""),
  };
  if (resource.kind === "svg" && resource.svg) asset.svg = structuredClone(resource.svg);
  return asset;
}

export interface ParseContentResourceOptions {
  /** Reject a byteSize that does not match the actual canonical/decoded bytes. */
  strictByteSize?: boolean;
}

/**
 * Strictly parses one stored/exchanged resource record; null on any violation.
 * `byteSize` is always derived from the actual canonical/decoded content so a
 * lying declaration can never bypass budgets or manifest totals.
 */
export function parseContentResource(
  value: unknown,
  options: ParseContentResourceOptions = {},
): ContentResource | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (!isSha256Hex(raw.sha256)) return null;
  if (!isAssetKind(raw.kind)) return null;
  if (!isAssetMime(raw.mime) || !assetKindMatchesMime(raw.kind, raw.mime)) return null;
  const name =
    typeof raw.name === "string" && raw.name.trim()
      ? raw.name.trim().slice(0, 260)
      : raw.kind === "svg" || raw.kind === "rawSvg"
        ? "Artwork.svg"
        : raw.kind === "png"
          ? "Image.png"
          : "Image.jpg";
  const width = raw.width;
  const height = raw.height;
  const byteSize = raw.byteSize;
  if (
    typeof width !== "number" ||
    !Number.isFinite(width) ||
    width <= 0 ||
    typeof height !== "number" ||
    !Number.isFinite(height) ||
    height <= 0 ||
    typeof byteSize !== "number" ||
    !Number.isFinite(byteSize) ||
    byteSize < 0
  ) {
    return null;
  }
  if (raw.kind === "rawSvg") {
    if (
      !Number.isInteger(width) ||
      width > RAW_SVG_MAX_INTRINSIC_SIDE ||
      !Number.isInteger(height) ||
      height > RAW_SVG_MAX_INTRINSIC_SIDE
    ) {
      return null;
    }
  }
  const resource: ContentResource = {
    sha256: raw.sha256,
    kind: raw.kind,
    mime: raw.mime,
    name,
    width,
    height,
    byteSize: Math.round(byteSize),
  };
  if (raw.kind === "svg") {
    if (!isValidSvgArtwork(raw.svg)) return null;
    resource.svg = structuredClone(raw.svg);
  } else if (raw.kind === "rawSvg") {
    if (raw.svg !== undefined) return null;
    if (typeof raw.data !== "string") return null;
    if (rawSvgDataUrlByteLength(raw.data) === null) return null;
    resource.data = raw.data;
  } else {
    if (typeof raw.data !== "string") return null;
    const prefix = raw.kind === "png" ? "data:image/png;base64," : "data:image/jpeg;base64,";
    if (!raw.data.startsWith(prefix) || raw.data.length <= prefix.length) return null;
    resource.data = raw.data;
  }
  let actualByteSize: number;
  try {
    actualByteSize = resourceContentBytes(resource).byteLength;
  } catch {
    // Malformed base64 data (or any decode failure) is an invalid resource,
    // never an unhandled import or library-load crash.
    return null;
  }
  if (raw.kind === "rawSvg" && (actualByteSize < 1 || actualByteSize > RAW_SVG_MAX_BYTES)) {
    return null;
  }
  if (options.strictByteSize && Math.round(byteSize) !== actualByteSize) return null;
  resource.byteSize = actualByteSize;
  return resource;
}

/** Verifies the stored hash matches the resource content. */
export async function verifyResourceHash(resource: ContentResource): Promise<boolean> {
  return (await computeResourceHash(resource)) === normalizeSha256(resource.sha256);
}

/** Builds a resource from raw bytes for tests and future import flows. */
export async function contentResourceFromBytes(input: {
  bytes: Uint8Array;
  kind: "png" | "jpeg";
  name: string;
  width: number;
  height: number;
}): Promise<ContentResource> {
  const sha256 = await sha256Hex(input.bytes);
  const mime = ASSET_MIME_BY_KIND[input.kind];
  const prefix = input.kind === "png" ? "data:image/png;base64," : "data:image/jpeg;base64,";
  return {
    sha256,
    kind: input.kind,
    mime,
    name: input.name,
    width: input.width,
    height: input.height,
    byteSize: input.bytes.byteLength,
    data: `${prefix}${bytesToBase64(input.bytes)}`,
  };
}

/** Builds a content-addressed schema 33 rawSvg resource from raw source bytes. */
export async function contentResourceFromRawSvg(input: {
  bytes: Uint8Array;
  name: string;
  width: number;
  height: number;
}): Promise<ContentResource> {
  if (input.bytes.byteLength < 1) throw new Error("rawSvgInvalidData");
  if (input.bytes.byteLength > RAW_SVG_MAX_BYTES) throw new Error("rawSvgTooLarge");
  const width = Math.round(input.width);
  const height = Math.round(input.height);
  if (
    !Number.isFinite(input.width) ||
    input.width <= 0 ||
    !Number.isFinite(input.height) ||
    input.height <= 0 ||
    width < 1 ||
    width > RAW_SVG_MAX_INTRINSIC_SIDE ||
    height < 1 ||
    height > RAW_SVG_MAX_INTRINSIC_SIDE
  ) {
    throw new Error("invalidRawSvgSize");
  }
  const sha256 = await sha256Hex(input.bytes);
  const data = `${RAW_SVG_DATA_URL_PREFIX}${bytesToBase64(input.bytes)}`;
  return {
    sha256,
    kind: "rawSvg",
    mime: "image/svg+xml",
    name: input.name.trim().slice(0, 260) || "Artwork.svg",
    width,
    height,
    byteSize: input.bytes.byteLength,
    data,
  };
}

/** Builds a content-addressed SVG resource from normalized artwork. */
export async function contentResourceFromSvg(input: {
  name: string;
  artwork: SvgArtwork;
}): Promise<ContentResource> {
  const codes = validateSvgArtwork(input.artwork);
  if (codes.includes("invalidSvgArtworkSize")) throw new Error("invalidSvgArtworkSize");
  if (codes.length) throw new Error("invalidSvgArtwork");
  const bytes = new TextEncoder().encode(canonicalJson(input.artwork));
  if (bytes.byteLength > SVG_MAX_BYTES) throw new Error("invalidSvgArtworkSize");
  const sha256 = await sha256Hex(bytes);
  return {
    sha256,
    kind: "svg",
    mime: "image/svg+xml",
    name: input.name,
    width: input.artwork.viewBox.width,
    height: input.artwork.viewBox.height,
    byteSize: bytes.byteLength,
    svg: structuredClone(input.artwork),
  };
}
