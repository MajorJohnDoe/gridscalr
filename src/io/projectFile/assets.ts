import { assetKindForMime, isAssetMime, type AssetKind } from "../../model/assets";
import { isRawSvgDataString } from "../../model/rawSvg";
import type { ImageAsset } from "../../model/types";
import { normalizeSvgArtwork } from "./svgArtwork";

type Report = (code: string) => void;

function defaultName(mime: string): string {
  if (mime === "image/png") return "Image.png";
  if (mime === "image/jpeg") return "Image.jpg";
  return "Artwork.svg";
}

function assetName(value: unknown, mime: string): string {
  return typeof value === "string" && value.trim() ? value.trim().slice(0, 260) : defaultName(mime);
}

function assetByteSize(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
}

function positiveDimension(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

/**
 * Normalizes the embedded project assets map. Schema 31 adds optional `kind`,
 * `sha256` and normalized `svg` artwork to the schema 5 image shape; schema 33
 * adds the explicit `rawSvg` kind (ADR 0021), whose bounded raw SVG data URL
 * is stored verbatim in `data` with no `svg` property and whose `width`/
 * `height` come from trusted intake. Pre-31 assets keep their existing fields
 * and have no hash. Invalid hash strings and preserved raw payload values are
 * left for the project doctor instead of being rewritten.
 */
export function normalizeAssets(value: unknown, report?: Report): Record<string, ImageAsset> {
  const assets: Record<string, ImageAsset> = {};
  if (typeof value !== "object" || value === null) return assets;
  for (const [id, entry] of Object.entries(value)) {
    if (!id || id === "__proto__" || id === "constructor" || id === "prototype") continue;
    if (typeof entry !== "object" || entry === null) continue;
    const raw = entry as Partial<ImageAsset> & { kind?: unknown; sha256?: unknown };
    const mime = isAssetMime(raw.mime) ? raw.mime : null;
    if (raw.kind === "rawSvg") {
      if (!mime) {
        report?.("droppedRawSvgAsset");
        continue;
      }
      if ((raw as { svg?: unknown }).svg !== undefined) report?.("repairedRawSvgAsset");
      if (mime === "image/svg+xml") {
        if (!isRawSvgDataString(raw.data)) {
          report?.("droppedRawSvgAssetData");
          continue;
        }
        const width = positiveDimension(raw.width);
        const height = positiveDimension(raw.height);
        if (width === null || height === null) {
          report?.("droppedRawSvgAssetSize");
          continue;
        }
        const asset: ImageAsset = {
          id,
          name: assetName(raw.name, mime),
          kind: "rawSvg",
          mime,
          width: Math.round(width),
          height: Math.round(height),
          byteSize: assetByteSize(raw.byteSize),
          data: raw.data,
        };
        if (typeof raw.sha256 === "string") asset.sha256 = raw.sha256;
        assets[id] = asset;
        continue;
      }
      // A rawSvg entry with a valid but wrong mime is preserved for the
      // doctor's existing invalidAssetKind; the rawSvg data and size drop
      // rules apply only to image/svg+xml. Invalid dimensions become 0 and a
      // non-string payload is cleared with a counted repair instead of
      // dropping the entry.
      const width =
        typeof raw.width === "number" && Number.isFinite(raw.width) ? Math.round(raw.width) : 0;
      const height =
        typeof raw.height === "number" && Number.isFinite(raw.height) ? Math.round(raw.height) : 0;
      if (raw.data !== undefined && typeof raw.data !== "string") {
        report?.("repairedRawSvgAsset");
      }
      const asset: ImageAsset = {
        id,
        name: assetName(raw.name, mime),
        kind: "rawSvg",
        mime,
        width,
        height,
        byteSize: assetByteSize(raw.byteSize),
        data: typeof raw.data === "string" ? raw.data : "",
      };
      if (typeof raw.sha256 === "string") asset.sha256 = raw.sha256;
      assets[id] = asset;
      continue;
    }
    if (!mime) continue;
    const svg = raw.svg !== undefined ? normalizeSvgArtwork(raw.svg, report) : undefined;
    let data: string;
    if (mime === "image/png" || mime === "image/jpeg") {
      if (typeof raw.data !== "string") continue;
      const prefix = mime === "image/png" ? "data:image/png;base64," : "data:image/jpeg;base64,";
      if (!raw.data.startsWith(prefix) || raw.data.length <= prefix.length) continue;
      data = raw.data;
    } else {
      if (!svg) {
        report?.("droppedAsset");
        continue;
      }
      // Normalized SVG artwork is the source; raw markup is never stored.
      if (raw.data !== undefined && raw.data !== "") report?.("repairedSvgAssetData");
      data = "";
    }
    const width =
      typeof raw.width === "number" && Number.isFinite(raw.width) && raw.width > 0
        ? raw.width
        : svg?.viewBox.width;
    const height =
      typeof raw.height === "number" && Number.isFinite(raw.height) && raw.height > 0
        ? raw.height
        : svg?.viewBox.height;
    if (
      typeof width !== "number" ||
      !Number.isFinite(width) ||
      width <= 0 ||
      typeof height !== "number" ||
      !Number.isFinite(height) ||
      height <= 0
    ) {
      continue;
    }
    const asset: ImageAsset = {
      id,
      name: assetName(raw.name, mime),
      mime,
      width: Math.round(width),
      height: Math.round(height),
      byteSize: assetByteSize(raw.byteSize),
      data,
    };
    if (typeof raw.kind === "string") {
      // Preserve an explicit value even when unknown so the doctor reports it.
      asset.kind = raw.kind as AssetKind;
    } else if (assetKindForMime(mime)) {
      // Pre-31 assets omit kind; kind is inferred from mime on read.
    }
    if (typeof raw.sha256 === "string") asset.sha256 = raw.sha256;
    if (svg) asset.svg = svg;
    assets[id] = asset;
  }
  return assets;
}
