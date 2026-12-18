import type { ImageAsset, Project } from "../../model/types";

/**
 * Normalized SVG assets never serialize raw markup; their `svg` artwork is the
 * source. Schema 33 `rawSvg` assets keep their bounded opaque data URL
 * verbatim (ADR 0021); only non-rawSvg SVG assets are cleared.
 */
function sanitizeSvgAssets(assets: Record<string, ImageAsset>): Record<string, ImageAsset> {
  let changed = false;
  const next: Record<string, ImageAsset> = {};
  for (const [id, asset] of Object.entries(assets)) {
    if (asset.mime === "image/svg+xml" && asset.kind !== "rawSvg" && asset.data !== "") {
      changed = true;
      next[id] = { ...asset, data: "" };
    } else {
      next[id] = asset;
    }
  }
  return changed ? next : assets;
}

export function serializeProject(project: Project): string {
  const assets = sanitizeSvgAssets(project.assets);
  return JSON.stringify(
    {
      ...project,
      ...(assets !== project.assets ? { assets } : {}),
      updatedAt: new Date().toISOString(),
    },
    null,
    2,
  );
}
