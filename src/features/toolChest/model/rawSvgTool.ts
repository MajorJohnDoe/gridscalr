import { normalizeSha256 } from "../../../model/assets";
import { IMAGE_POINTS_PER_PIXEL, imageOpacity } from "../../../model/images";
import {
  RAW_SVG_MAX_BYTES,
  RAW_SVG_MAX_INTRINSIC_SIDE,
  rawSvgDataUrlByteLength,
} from "../../../model/rawSvg";
import type {
  ContentResource,
  ImageAsset,
  MarkupItem,
  ToolChestTool,
  ToolPayload,
} from "../../../model/types";
import {
  clampImageToolOpacity,
  clampImageToolRotation,
  clampImageToolSize,
  findProjectAssetForResource,
  IMAGE_TOOL_MIN_SIZE_PT,
} from "./imageTool";

/**
 * Schema 33 raw SVG fallback tool rules (ADR 0021). Pure model code: validates
 * content-addressed rawSvg references and resources, resolves default placed
 * sizes and builds SVG tool payloads. Raw markup stays opaque; nothing here
 * parses, renders or inserts it into a DOM.
 */

/** Fixed fallback paint colour for raw SVG preview/thumbnails (Phase 3). */
export const RAW_SVG_TOOL_PREVIEW_COLOR = "#7aa2f7";

export interface RawSvgToolResourceRef {
  assetHash: string;
  assetKind: "rawSvg";
}

/**
 * In-memory source bytes carried from a sanitizer rejection to the explicit
 * per-file raw fallback confirmation. Never persisted or inserted into DOM.
 */
export interface RawSvgFallbackCandidate {
  name: string;
  bytes: Uint8Array;
}

/** Input/context rejection codes that can never become a raw fallback tool. */
const NON_FALLBACK_CODES = new Set([
  "unsupportedFile",
  "tooLarge",
  "readFailed",
  "projectRequired",
  "viewOnly",
  "noSets",
  "invalidArtwork",
]);

/** True for a sanitizer/content rejection that may offer explicit raw fallback. */
export function isRawSvgFallbackCode(code: string | undefined): boolean {
  return typeof code === "string" && code.length > 0 && !NON_FALLBACK_CODES.has(code);
}

/** Builds a bounded in-memory candidate for a rejected supported SVG file. */
export function rawSvgFallbackCandidate(
  name: string,
  bytes: Uint8Array,
): RawSvgFallbackCandidate | null {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength > RAW_SVG_MAX_BYTES) return null;
  return { name: name.trim().slice(0, 260) || "Artwork.svg", bytes };
}

/** True when an asset record carries the schema 33 rawSvg kind. */
export function isRawSvgAsset(asset: { kind?: string } | null | undefined): boolean {
  return asset?.kind === "rawSvg";
}

/** True when a tool payload is the schema 33 raw SVG fallback discriminant. */
export function isRawSvgTool(tool: ToolChestTool | null | undefined): boolean {
  return Boolean(tool && tool.type === "svg" && tool.payload?.assetKind === "rawSvg");
}

export interface BuildRawSvgToolOptions {
  id: string;
  name: string;
  now: string;
  widthPt?: number;
  heightPt?: number;
  opacity?: number;
  rotation?: number;
}

function validBoxDimension(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= RAW_SVG_MAX_INTRINSIC_SIDE
  );
}

/** Extracts a valid rawSvg content reference from an SVG tool payload. */
export function rawSvgToolResourceRef(tool: ToolChestTool): RawSvgToolResourceRef | null {
  if (tool.type !== "svg") return null;
  const payload = tool.payload;
  if (!payload) return null;
  const assetHash = normalizeSha256(payload.assetHash);
  if (!assetHash || payload.assetKind !== "rawSvg") return null;
  return { assetHash, assetKind: "rawSvg" };
}

/** True for a usable schema 33 rawSvg resource; never accepts normalized artwork. */
export function isUsableRawSvgResource(
  resource:
    | Pick<
        ContentResource,
        "kind" | "mime" | "sha256" | "width" | "height" | "byteSize" | "data" | "svg"
      >
    | null
    | undefined,
): resource is ContentResource & { kind: "rawSvg"; mime: "image/svg+xml"; data: string } {
  if (!resource) return false;
  if (resource.kind !== "rawSvg" || resource.mime !== "image/svg+xml") return false;
  if (!normalizeSha256(resource.sha256)) return false;
  if (!validBoxDimension(resource.width) || !validBoxDimension(resource.height)) return false;
  if (resource.svg !== undefined) return false;
  const decoded = rawSvgDataUrlByteLength(resource.data);
  return decoded !== null && decoded === resource.byteSize;
}

/** Converts a project rawSvg asset to a validated ContentResource, or null. */
export function rawSvgResourceFromAsset(
  asset: ImageAsset | null | undefined,
  fallbackHash?: string,
): ContentResource | null {
  if (!asset || asset.kind !== "rawSvg" || asset.mime !== "image/svg+xml") return null;
  const hash =
    normalizeSha256(asset.sha256) ?? (fallbackHash ? normalizeSha256(fallbackHash) : null);
  if (!hash) return null;
  const resource: ContentResource = {
    sha256: hash,
    kind: "rawSvg",
    mime: "image/svg+xml",
    name: asset.name.trim() || "Artwork.svg",
    width: Math.round(asset.width),
    height: Math.round(asset.height),
    byteSize: asset.byteSize,
    data: asset.data,
  };
  return isUsableRawSvgResource(resource) ? resource : null;
}

/** Default placed size in PDF points at the 96 DPI CSS-pixel convention. */
export function rawSvgResourceDefaultSize(resource: Pick<ContentResource, "width" | "height">): {
  widthPt: number;
  heightPt: number;
} {
  return {
    widthPt: clampImageToolSize(resource.width * IMAGE_POINTS_PER_PIXEL, IMAGE_TOOL_MIN_SIZE_PT),
    heightPt: clampImageToolSize(resource.height * IMAGE_POINTS_PER_PIXEL, IMAGE_TOOL_MIN_SIZE_PT),
  };
}

/** Builds a copy-mode SVG tool that references an existing rawSvg resource hash. */
export function buildRawSvgToolFromResource(
  resource: ContentResource,
  options: BuildRawSvgToolOptions,
): ToolChestTool | null {
  const assetHash = normalizeSha256(resource.sha256);
  if (!assetHash || !isUsableRawSvgResource(resource)) return null;
  const defaults = rawSvgResourceDefaultSize(resource);
  const widthPt = clampImageToolSize(options.widthPt, defaults.widthPt);
  const heightPt = clampImageToolSize(options.heightPt, defaults.heightPt);
  const payload: ToolPayload = {
    assetHash,
    assetKind: "rawSvg",
    widthPt,
    heightPt,
  };
  if (options.opacity !== undefined) payload.opacity = clampImageToolOpacity(options.opacity);
  const rotation = clampImageToolRotation(options.rotation);
  if (rotation !== 0) payload.rotation = rotation;
  return {
    id: options.id,
    name: options.name.trim().slice(0, 120),
    type: "svg",
    mode: "copy",
    payload,
    tags: [],
    favorite: false,
    createdAt: options.now,
    updatedAt: options.now,
  };
}

/** Builds the payload snapshot of a selected rawSvg image item. */
export function rawSvgPayloadFromItem(
  item: MarkupItem,
  resource: ContentResource,
): ToolPayload | null {
  const assetHash = normalizeSha256(resource.sha256);
  if (
    item.kind !== "image" ||
    !item.image ||
    !assetHash ||
    resource.kind !== "rawSvg" ||
    !isUsableRawSvgResource(resource)
  ) {
    return null;
  }
  const natural = rawSvgResourceDefaultSize(resource);
  const [first, second] = item.points;
  const widthPt =
    first && second && Math.abs(second.x - first.x) >= IMAGE_TOOL_MIN_SIZE_PT
      ? clampImageToolSize(Math.abs(second.x - first.x), natural.widthPt)
      : natural.widthPt;
  const heightPt =
    first && second && Math.abs(second.y - first.y) >= IMAGE_TOOL_MIN_SIZE_PT
      ? clampImageToolSize(Math.abs(second.y - first.y), natural.heightPt)
      : natural.heightPt;
  const payload: ToolPayload = {
    assetHash,
    assetKind: "rawSvg",
    widthPt,
    heightPt,
    opacity: imageOpacity(item),
  };
  const rotation = clampImageToolRotation(item.rotation);
  if (rotation !== 0) payload.rotation = rotation;
  return payload;
}

export function buildRawSvgToolFromItem(
  item: MarkupItem,
  resource: ContentResource,
  options: Pick<BuildRawSvgToolOptions, "id" | "name" | "now">,
): ToolChestTool | null {
  const payload = rawSvgPayloadFromItem(item, resource);
  if (!payload) return null;
  return {
    id: options.id,
    name: options.name.trim().slice(0, 120),
    type: "svg",
    mode: "copy",
    payload,
    tags: [],
    favorite: false,
    createdAt: options.now,
    updatedAt: options.now,
  };
}

export { findProjectAssetForResource };
