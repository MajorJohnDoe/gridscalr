import {
  assetKindForMime,
  assetKindMatchesMime,
  isAssetKind,
  normalizeSha256,
} from "../../../model/assets";
import { IMAGE_POINTS_PER_PIXEL, imageOpacity } from "../../../model/images";
import { SVG_ID_PATTERN, type SvgArtwork } from "../../../model/svgArtwork";
import { isValidSvgArtwork } from "../../../model/svgArtworkValidation";
import type {
  ContentResource,
  ImageAsset,
  MarkupItem,
  ToolChestTool,
  ToolPayload,
} from "../../../model/types";
import {
  IMAGE_TOOL_MAX_SIZE_PT,
  IMAGE_TOOL_MIN_SIZE_PT,
  clampImageToolOpacity,
  clampImageToolRotation,
  clampImageToolSize,
  findProjectAssetForResource,
} from "./imageTool";

/**
 * Phase 2C sanitized-SVG tool rules (ADR 0020). Pure model code: validates
 * content-addressed SVG references and normalized artwork, builds SVG tool
 * payloads and planned placement defaults, and converts selected SVG items
 * without touching storage or the DOM.
 */

export interface SvgToolResourceRef {
  assetHash: string;
  assetKind: "svg";
}

export interface BuildSvgToolOptions {
  id: string;
  name: string;
  now: string;
  widthPt?: number;
  heightPt?: number;
  opacity?: number;
  rotation?: number;
}

function finitePositive(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

/** True when an asset kind/mime pair names normalized sanitized SVG artwork (never rawSvg). */
export function isNormalizedSvgAsset(
  asset: { mime?: string; kind?: string } | null | undefined,
): boolean {
  if (!asset) return false;
  if (asset.kind !== undefined) return asset.kind === "svg";
  return asset.mime === "image/svg+xml";
}

/** True when an asset carries structurally valid normalized SVG artwork. */
export function svgArtworkFromAsset(asset: ImageAsset | null | undefined): SvgArtwork | null {
  if (!asset || asset.mime !== "image/svg+xml") return null;
  if (asset.kind !== undefined && asset.kind !== "svg") return null;
  if (asset.svg !== undefined && isValidSvgArtwork(asset.svg)) return asset.svg;
  return null;
}

/** Converts a project asset to a validated SVG ContentResource, or null. */
export function svgResourceFromAsset(asset: ImageAsset): ContentResource | null {
  const artwork = svgArtworkFromAsset(asset);
  if (!artwork) return null;
  const explicitKind = asset.kind && isAssetKind(asset.kind) ? asset.kind : null;
  const kind =
    explicitKind && assetKindMatchesMime(explicitKind, asset.mime)
      ? explicitKind
      : assetKindForMime(asset.mime);
  const hash = normalizeSha256(asset.sha256);
  if (kind !== "svg" || !hash) return null;
  const width = finitePositive(asset.width) ? asset.width : artwork.viewBox.width;
  const height = finitePositive(asset.height) ? asset.height : artwork.viewBox.height;
  const resource: ContentResource = {
    sha256: hash,
    kind: "svg",
    mime: "image/svg+xml",
    name: asset.name.trim() || "Artwork.svg",
    width: Math.max(1, width),
    height: Math.max(1, height),
    byteSize: Math.max(0, asset.byteSize),
    svg: structuredClone(artwork),
  };
  return isUsableSvgResource(resource) ? resource : null;
}

/** True when an asset would convert to a usable SVG resource, without cloning artwork. */
export function hasUsableSvgAsset(asset: ImageAsset | null | undefined): boolean {
  if (!asset || svgArtworkFromAsset(asset) === null) return false;
  const explicitKind = asset.kind && isAssetKind(asset.kind) ? asset.kind : null;
  const kind =
    explicitKind && assetKindMatchesMime(explicitKind, asset.mime)
      ? explicitKind
      : assetKindForMime(asset.mime);
  if (kind !== "svg" || !normalizeSha256(asset.sha256)) return false;
  const artwork = asset.svg!;
  const width = finitePositive(asset.width) ? asset.width : artwork.viewBox.width;
  const height = finitePositive(asset.height) ? asset.height : artwork.viewBox.height;
  return finitePositive(width) && finitePositive(height);
}

/** True when a resource is a usable sanitized SVG with matching artwork/hash. */
export function isUsableSvgResource(
  resource:
    | Pick<ContentResource, "kind" | "mime" | "sha256" | "width" | "height" | "svg">
    | null
    | undefined,
): resource is ContentResource & { svg: SvgArtwork } {
  if (!resource) return false;
  if (resource.kind !== "svg" || resource.mime !== "image/svg+xml") return false;
  if (!normalizeSha256(resource.sha256)) return false;
  if (!finitePositive(resource.width) || !finitePositive(resource.height)) return false;
  return resource.svg !== undefined && isValidSvgArtwork(resource.svg);
}

/** Extracts a valid SVG content reference from an SVG tool payload. */
export function svgToolResourceRef(tool: ToolChestTool): SvgToolResourceRef | null {
  if (tool.type !== "svg") return null;
  const payload = tool.payload;
  if (!payload) return null;
  const assetHash = normalizeSha256(payload.assetHash);
  if (!assetHash || payload.assetKind !== "svg") return null;
  return { assetHash, assetKind: "svg" };
}

/** Default placed size in PDF points: viewBox at the existing 96 DPI convention. */
export function svgResourceDefaultSize(
  artwork: Pick<SvgArtwork, "viewBox"> | Pick<ContentResource, "svg">,
): { widthPt: number; heightPt: number } {
  const viewBox = "viewBox" in artwork ? artwork.viewBox : artwork.svg?.viewBox;
  const width = viewBox?.width ?? 24;
  const height = viewBox?.height ?? 24;
  return {
    widthPt: clampImageToolSize(width * IMAGE_POINTS_PER_PIXEL, IMAGE_TOOL_MIN_SIZE_PT),
    heightPt: clampImageToolSize(height * IMAGE_POINTS_PER_PIXEL, IMAGE_TOOL_MIN_SIZE_PT),
  };
}

/** Builds a copy-mode SVG tool that references an existing resource hash. */
export function buildSvgToolFromResource(
  resource: ContentResource,
  options: BuildSvgToolOptions,
): ToolChestTool | null {
  const assetHash = normalizeSha256(resource.sha256);
  if (!assetHash || !isUsableSvgResource(resource) || !resource.svg) return null;
  const defaults = svgResourceDefaultSize(resource.svg);
  const widthPt = clampImageToolSize(options.widthPt, defaults.widthPt);
  const heightPt = clampImageToolSize(options.heightPt, defaults.heightPt);
  const payload: ToolPayload = {
    assetHash,
    assetKind: "svg",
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

/** Builds the payload snapshot of a selected SVG image item. */
export function svgPayloadFromItem(
  item: MarkupItem,
  resource: Pick<ContentResource, "sha256" | "kind"> & { svg?: SvgArtwork },
): ToolPayload | null {
  const assetHash = normalizeSha256(resource.sha256);
  if (
    item.kind !== "image" ||
    !item.image ||
    !assetHash ||
    resource.kind !== "svg" ||
    !resource.svg ||
    !isValidSvgArtwork(resource.svg)
  ) {
    return null;
  }
  const natural = svgResourceDefaultSize(resource.svg);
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
    assetKind: "svg",
    widthPt,
    heightPt,
    opacity: imageOpacity(item),
  };
  const rotation = clampImageToolRotation(item.rotation);
  if (rotation !== 0) payload.rotation = rotation;
  return payload;
}

export function buildSvgToolFromItem(
  item: MarkupItem,
  resource: Pick<ContentResource, "sha256" | "kind"> & { svg?: SvgArtwork },
  options: Pick<BuildSvgToolOptions, "id" | "name" | "now">,
): ToolChestTool | null {
  const payload = svgPayloadFromItem(item, resource);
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
export { IMAGE_TOOL_MAX_SIZE_PT, IMAGE_TOOL_MIN_SIZE_PT, SVG_ID_PATTERN };
