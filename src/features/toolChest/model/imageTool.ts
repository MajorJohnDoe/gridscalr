import {
  assetKindMatchesMime,
  assetKindForMime,
  isAssetKind,
  normalizeSha256,
  type AssetKind,
} from "../../../model/assets";
import { normalizeDegrees } from "../../../model/geometry";
import { IMAGE_POINTS_PER_PIXEL, imageModeOf, imageOpacity } from "../../../model/images";
import type {
  ContentResource,
  ImageAsset,
  ImageMode,
  MarkupItem,
  ToolChestTool,
  ToolPayload,
} from "../../../model/types";

/**
 * Phase 2B PNG/JPEG image-tool rules (ADR 0019). Pure model code: builds and
 * validates image tool payloads, resolves content-addressed references and
 * converts stored resources without touching the DOM or storage.
 */

export const IMAGE_TOOL_MIN_SIZE_PT = 0.5;
export const IMAGE_TOOL_MAX_SIZE_PT = 1_000_000;

export interface ImageToolResourceRef {
  assetHash: string;
  assetKind: "png" | "jpeg";
}

export interface BuildImageToolOptions {
  id: string;
  name: string;
  now: string;
  widthPt?: number;
  heightPt?: number;
  imageMode?: ImageMode;
  opacity?: number;
  rotation?: number;
}

function finitePositive(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

export function clampImageToolSize(value: unknown, fallback: number): number {
  const numeric = typeof value === "number" && Number.isFinite(value) ? value : fallback;
  return Math.max(IMAGE_TOOL_MIN_SIZE_PT, Math.min(IMAGE_TOOL_MAX_SIZE_PT, numeric));
}

export function clampImageToolRotation(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? normalizeDegrees(value) : 0;
}

export function clampImageToolOpacity(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 1;
}

/** Natural raster size in PDF points at the existing 96 DPI image convention. */
export function imageResourceDefaultSize(resource: Pick<ContentResource, "width" | "height">) {
  return {
    widthPt: clampImageToolSize(resource.width * IMAGE_POINTS_PER_PIXEL, IMAGE_TOOL_MIN_SIZE_PT),
    heightPt: clampImageToolSize(resource.height * IMAGE_POINTS_PER_PIXEL, IMAGE_TOOL_MIN_SIZE_PT),
  };
}

/** Extracts a valid PNG/JPEG content reference from an image tool payload. */
export function imageToolResourceRef(tool: ToolChestTool): ImageToolResourceRef | null {
  if (tool.type !== "image") return null;
  const payload = tool.payload;
  if (!payload) return null;
  const assetHash = normalizeSha256(payload.assetHash);
  const assetKind = payload.assetKind;
  if (!assetHash || (assetKind !== "png" && assetKind !== "jpeg")) return null;
  return { assetHash, assetKind };
}

/** True when a resource is a usable raster PNG/JPEG with matching data bytes. */
export function isUsableImageResource(
  resource: Pick<ContentResource, "kind" | "mime" | "data" | "width" | "height"> | null | undefined,
): resource is ContentResource {
  if (!resource) return false;
  if (resource.kind !== "png" && resource.kind !== "jpeg") return false;
  if (!assetKindMatchesMime(resource.kind, resource.mime)) return false;
  if (!finitePositive(resource.width) || !finitePositive(resource.height)) return false;
  const prefix = resource.kind === "png" ? "data:image/png;base64," : "data:image/jpeg;base64,";
  return (
    typeof resource.data === "string" &&
    resource.data.startsWith(prefix) &&
    resource.data.length > prefix.length
  );
}

/** Converts a project asset into a validated raster ContentResource. */
export function imageResourceFromAsset(asset: ImageAsset): ContentResource | null {
  if (asset.kind === "rawSvg" || asset.mime === "image/svg+xml") return null;
  const explicitKind = asset.kind && isAssetKind(asset.kind) ? asset.kind : null;
  const kind: AssetKind | null =
    explicitKind && assetKindMatchesMime(explicitKind, asset.mime)
      ? explicitKind
      : assetKindForMime(asset.mime);
  if (kind !== "png" && kind !== "jpeg") return null;
  const hash = normalizeSha256(asset.sha256) ?? undefined;
  const resource: ContentResource = {
    sha256: hash ?? "",
    kind,
    mime: asset.mime,
    name: asset.name,
    width: asset.width,
    height: asset.height,
    byteSize: asset.byteSize,
    data: asset.data,
  };
  if (!isUsableImageResource(resource)) return null;
  return hash ? resource : { ...resource, sha256: "" };
}

/** Builds a copy-mode image tool that references an existing resource hash. */
export function buildImageToolFromResource(
  resource: ContentResource,
  options: BuildImageToolOptions,
): ToolChestTool | null {
  const assetHash = normalizeSha256(resource.sha256);
  if (!assetHash || !isUsableImageResource(resource)) return null;
  const assetKind = resource.kind as "png" | "jpeg";
  const defaults = imageResourceDefaultSize(resource);
  const widthPt = clampImageToolSize(options.widthPt, defaults.widthPt);
  const heightPt = clampImageToolSize(options.heightPt, defaults.heightPt);
  const imageMode: ImageMode = options.imageMode === "annotation" ? "annotation" : "background";
  const opacity = clampImageToolOpacity(options.opacity);
  const rotation = clampImageToolRotation(options.rotation);
  const payload: ToolPayload = {
    assetHash,
    assetKind,
    widthPt,
    heightPt,
    imageMode,
  };
  if (options.opacity !== undefined) payload.opacity = opacity;
  if (rotation !== 0) payload.rotation = rotation;
  return {
    id: options.id,
    name: options.name.trim().slice(0, 120),
    type: "image",
    mode: "copy",
    payload,
    tags: [],
    favorite: false,
    createdAt: options.now,
    updatedAt: options.now,
  };
}

/** Builds the payload snapshot of a selected image item for an image tool. */
export function imagePayloadFromItem(
  item: MarkupItem,
  resource: Pick<ContentResource, "sha256" | "kind"> &
    Partial<Pick<ContentResource, "width" | "height">>,
): ToolPayload | null {
  const assetHash = normalizeSha256(resource.sha256);
  const kind = resource.kind;
  if (item.kind !== "image" || !item.image || !assetHash || (kind !== "png" && kind !== "jpeg")) {
    return null;
  }
  const [first, second] = item.points;
  const defaultWidth =
    finitePositive(resource.width) && finitePositive(resource.height)
      ? resource.width * IMAGE_POINTS_PER_PIXEL
      : 72;
  const defaultHeight =
    finitePositive(resource.width) && finitePositive(resource.height)
      ? resource.height * IMAGE_POINTS_PER_PIXEL
      : 72;
  const widthPt =
    first && second && Math.abs(second.x - first.x) >= IMAGE_TOOL_MIN_SIZE_PT
      ? clampImageToolSize(Math.abs(second.x - first.x), defaultWidth)
      : clampImageToolSize(defaultWidth, 72);
  const heightPt =
    first && second && Math.abs(second.y - first.y) >= IMAGE_TOOL_MIN_SIZE_PT
      ? clampImageToolSize(Math.abs(second.y - first.y), defaultHeight)
      : clampImageToolSize(defaultHeight, 72);
  const payload: ToolPayload = {
    assetHash,
    assetKind: kind,
    widthPt,
    heightPt,
    imageMode: imageModeOf(item),
    opacity: imageOpacity(item),
  };
  const rotation = clampImageToolRotation(item.rotation);
  if (rotation !== 0) payload.rotation = rotation;
  return payload;
}

export function buildImageToolFromItem(
  item: MarkupItem,
  resource: ContentResource,
  options: Pick<BuildImageToolOptions, "id" | "name" | "now">,
): ToolChestTool | null {
  const payload = imagePayloadFromItem(item, resource);
  if (!payload) return null;
  return {
    id: options.id,
    name: options.name.trim().slice(0, 120),
    type: "image",
    mode: "copy",
    payload,
    tags: [],
    favorite: false,
    createdAt: options.now,
    updatedAt: options.now,
  };
}

/** Finds the project asset for a resource, including legacy hash-less matches. */
export function findProjectAssetForResource(
  assets: Record<string, ImageAsset> | undefined,
  resource: ContentResource,
): ImageAsset | undefined {
  const values = Object.values(assets ?? {});
  const hash = normalizeSha256(resource.sha256);
  if (hash) {
    const byHash = values.find((asset) => normalizeSha256(asset.sha256) === hash);
    if (byHash) return byHash;
  }
  if (resource.kind === "svg" || !resource.data) return undefined;
  return values.find(
    (asset) =>
      !normalizeSha256(asset.sha256) &&
      asset.mime === resource.mime &&
      asset.data === resource.data &&
      (asset.kind === undefined || asset.kind === resource.kind),
  );
}
