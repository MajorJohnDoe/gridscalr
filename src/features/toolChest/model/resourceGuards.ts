import { normalizeSha256, type AssetKind } from "../../../model/assets";
import type { ContentResource, ImageAsset } from "../../../model/types";
import { imageResourceFromAsset, isUsableImageResource } from "./imageTool";
import { isRawSvgAsset, isUsableRawSvgResource, rawSvgResourceFromAsset } from "./rawSvgTool";
import { isNormalizedSvgAsset, isUsableSvgResource, svgResourceFromAsset } from "./svgTool";

/**
 * Shared SVG/image Tool Chest resource guards and synchronous conversion.
 * Pure model code so selection tools, resource lookup and placement agree on
 * the kind/usability rules instead of carrying private copies.
 */

/** True when a resource matches `kind`, has a valid hash and passes its kind's guard. */
export function isUsableToolResource(
  resource: ContentResource | null | undefined,
  kind: AssetKind,
): resource is ContentResource {
  if (!resource || resource.kind !== kind) return false;
  if (!normalizeSha256(resource.sha256)) return false;
  if (kind === "rawSvg") return isUsableRawSvgResource(resource);
  if (kind === "svg") return isUsableSvgResource(resource);
  return isUsableImageResource(resource);
}

/** True for a usable normalized SVG or raw fallback SVG resource. */
export function isUsableSvgFamilyResource(
  resource: ContentResource | null | undefined,
): resource is ContentResource {
  if (!resource) return false;
  if (resource.kind === "rawSvg") return isUsableRawSvgResource(resource);
  return resource.kind === "svg" && isUsableSvgResource(resource);
}

/** Synchronous project-asset-to-resource conversion, or null when unusable. */
export function contentResourceFromAssetSync(
  asset: ImageAsset | null | undefined,
): ContentResource | null {
  if (!asset) return null;
  const resource = isRawSvgAsset(asset)
    ? rawSvgResourceFromAsset(asset)
    : isNormalizedSvgAsset(asset)
      ? svgResourceFromAsset(asset)
      : imageResourceFromAsset(asset);
  if (!resource || !normalizeSha256(resource.sha256)) return null;
  return isUsableToolResource(resource, resource.kind) ? resource : null;
}
