import { normalizeSha256 } from "../../../model/assets";
import {
  RAW_SVG_PREVIEW_BUCKET,
  RAW_SVG_RENDERER_VERSION,
  RAW_SVG_THUMBNAIL_SIDE,
} from "../../../model/rawSvg";
import type { ContentResource } from "../../../model/types";
import { rawSvgRasterController, rawSvgSourceFromFields } from "../../rawSvgRaster";
import { isUsableRawSvgResource } from "../model/rawSvgTool";
import type { ThumbnailCachePort, ThumbnailRecord } from "../model/libraryPort";
import { selectThumbnailCache } from "./thumbnailCache";

/**
 * Raw SVG fallback tile thumbnails (ADR 0021, Phase 3): a 96 px PNG data URL
 * derived from the controller's 256 px preview at the fixed preview colour,
 * cached in the existing evictable 32 MiB thumbnail store keyed by asset hash
 * and renderer string. Raw markup never enters the DOM or an Image element.
 */

const RAW_SVG_THUMBNAIL_COLOR = "#7aa2f7";
const memoryThumbnails = new Map<string, string>();
const MEMORY_LIMIT = 128;

export type RawSvgThumbnailRender = (
  resource: ContentResource,
) => Promise<CanvasImageSource | null>;

export interface RawSvgThumbnailOptions {
  cache?: ThumbnailCachePort;
  render?: RawSvgThumbnailRender;
  generate?: (resource: ContentResource) => Promise<string | null>;
  now?: () => string;
  renderer?: string;
}

function remember(memoryKey: string, dataUrl: string): void {
  if (memoryThumbnails.size >= MEMORY_LIMIT) {
    const oldest = memoryThumbnails.keys().next().value;
    if (oldest) memoryThumbnails.delete(oldest);
  }
  memoryThumbnails.set(memoryKey, dataUrl);
}

export function clearRawSvgThumbnailMemoryForTests(): void {
  memoryThumbnails.clear();
}

async function renderPreviewBitmap(resource: ContentResource): Promise<CanvasImageSource | null> {
  const source = rawSvgSourceFromFields({
    sha256: resource.sha256,
    data: resource.data,
    width: resource.width,
    height: resource.height,
  });
  if (!source) return null;
  const outcome = await rawSvgRasterController.renderRaster({
    sha256: source.sha256,
    data: source.data,
    width: source.width,
    height: source.height,
    targetWidth: RAW_SVG_PREVIEW_BUCKET,
    targetHeight: RAW_SVG_PREVIEW_BUCKET,
    color: RAW_SVG_THUMBNAIL_COLOR,
  });
  return outcome.ok ? outcome.entry.bitmap : null;
}

/** Downscales the 256 px preview bitmap to a 96 px PNG data URL. */
export async function generateRawSvgThumbnail(
  resource: ContentResource,
  options: { render?: RawSvgThumbnailRender } = {},
): Promise<string | null> {
  if (!isUsableRawSvgResource(resource) || typeof document === "undefined") return null;
  try {
    const bitmap = await (options.render ?? renderPreviewBitmap)(resource);
    if (!bitmap) return null;
    const dimensions = bitmap as unknown as { width?: unknown; height?: unknown };
    const width = Number(dimensions.width);
    const height = Number(dimensions.height);
    if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) {
      return null;
    }
    const scale = Math.min(1, RAW_SVG_THUMBNAIL_SIDE / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/png");
    return dataUrl.startsWith("data:image/png;base64,") ? dataUrl : null;
  } catch {
    return null;
  }
}

function thumbnailRecord(
  hash: string,
  dataUrl: string,
  renderer: string,
  now: () => string,
  useSeq: number,
): ThumbnailRecord {
  return {
    assetHash: hash,
    dataUrl,
    byteSize: new TextEncoder().encode(dataUrl).byteLength,
    lastUsedAt: now(),
    useSeq,
    renderer,
  };
}

/**
 * Returns a cached raw SVG thumbnail, regenerating when missing or stored for a
 * different renderer version. A failed render leaves the tile placeholder and
 * stores nothing; an unavailable cache never blocks the panel.
 */
export async function cachedRawSvgThumbnail(
  resource: ContentResource,
  options: RawSvgThumbnailOptions = {},
): Promise<string | null> {
  const hash = normalizeSha256(resource.sha256);
  if (!hash || !isUsableRawSvgResource(resource)) return null;
  const renderer = options.renderer ?? RAW_SVG_RENDERER_VERSION;
  const memoryKey = `${hash}|${renderer}`;
  const cached = memoryThumbnails.get(memoryKey);
  if (cached) return cached;
  const cache = options.cache ?? selectThumbnailCache();
  try {
    const hit = await cache.get(hash);
    if (hit && hit.renderer === renderer && hit.dataUrl) {
      remember(memoryKey, hit.dataUrl);
      return hit.dataUrl;
    }
  } catch {
    // An unavailable or corrupt thumbnail cache degrades to generation.
  }
  const generate =
    options.generate ??
    ((entry: ContentResource) => generateRawSvgThumbnail(entry, { render: options.render }));
  let generated: string | null;
  try {
    generated = await generate(resource);
  } catch {
    generated = null;
  }
  if (!generated) return null;
  remember(memoryKey, generated);
  try {
    const records = await cache.list();
    const useSeq = records.reduce((maximum, record) => Math.max(maximum, record.useSeq), 0) + 1;
    await cache.put(
      thumbnailRecord(
        hash,
        generated,
        renderer,
        options.now ?? (() => new Date().toISOString()),
        useSeq,
      ),
    );
  } catch {
    // The cache is best-effort; the thumbnail still renders this session.
  }
  return generated;
}
