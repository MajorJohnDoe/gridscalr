import { normalizeSha256 } from "../../../model/assets";
import type { ContentResource } from "../../../model/types";
import { base64ToBytes } from "../../../io/base64";
import { isUsableImageResource } from "../model/imageTool";
import type { ThumbnailCachePort, ThumbnailRecord } from "../model/libraryPort";
import { selectThumbnailCache } from "./thumbnailCache";

/**
 * Resource-backed tile thumbnails for image tools. The generated preview is
 * cached by content hash in the existing evictable thumbnail store (32 MiB
 * LRU); the in-memory map is only a session fast path so repeated panel
 * renders do not touch IndexedDB. Generation failure falls back to the stored
 * resource without blocking the panel.
 */

export const IMAGE_THUMBNAIL_MAX_SIDE_PX = 96;

const memoryThumbnails = new Map<string, string>();
const MEMORY_LIMIT = 128;

export interface ThumbnailLookupOptions {
  cache?: ThumbnailCachePort;
  generate?: (resource: ContentResource) => Promise<string | null>;
  now?: () => string;
}

function remember(hash: string, dataUrl: string): void {
  if (memoryThumbnails.size >= MEMORY_LIMIT) {
    const oldest = memoryThumbnails.keys().next().value;
    if (oldest) memoryThumbnails.delete(oldest);
  }
  memoryThumbnails.set(hash, dataUrl);
}

export function clearImageThumbnailMemoryForTests(): void {
  memoryThumbnails.clear();
}

function bytesToBlob(dataUrl: string, mime: string): Blob {
  const bytes = base64ToBytes(dataUrl);
  return new Blob([new Uint8Array(bytes).buffer], { type: mime });
}

/** Renders a small PNG data URL from the stored raster bytes. */
export async function generateImageThumbnail(resource: ContentResource): Promise<string | null> {
  if (!isUsableImageResource(resource) || !resource.data) return null;
  if (typeof document === "undefined" || typeof createImageBitmap !== "function") return null;
  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(bytesToBlob(resource.data, resource.mime));
    const longest = Math.max(bitmap.width, bitmap.height);
    if (!longest) return null;
    const scale = Math.min(1, IMAGE_THUMBNAIL_MAX_SIDE_PX / longest);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/png");
    return dataUrl.startsWith("data:image/png;base64,") ? dataUrl : null;
  } catch {
    return null;
  } finally {
    bitmap?.close();
  }
}

function thumbnailRecord(
  hash: string,
  dataUrl: string,
  now: () => string,
  useSeq: number,
): ThumbnailRecord {
  return {
    assetHash: hash,
    dataUrl,
    byteSize: new TextEncoder().encode(dataUrl).byteLength,
    lastUsedAt: now(),
    useSeq,
  };
}

/**
 * Returns a cached thumbnail for a content resource, generating and storing
 * one lazily on a miss. A missing or blocked cache never blocks the preview.
 */
export async function cachedImageThumbnail(
  resource: ContentResource,
  options: ThumbnailLookupOptions = {},
): Promise<string | null> {
  const hash = normalizeSha256(resource.sha256);
  if (!hash) return null;
  const cached = memoryThumbnails.get(hash);
  if (cached) return cached;
  const cache = options.cache ?? selectThumbnailCache();
  try {
    const hit = await cache.get(hash);
    if (hit) {
      remember(hash, hit.dataUrl);
      return hit.dataUrl;
    }
  } catch {
    // An unavailable or corrupt thumbnail cache degrades to generation.
  }
  const generate = options.generate ?? generateImageThumbnail;
  let generated: string | null;
  try {
    generated = await generate(resource);
  } catch {
    generated = null;
  }
  if (!generated) return resource.data ?? null;
  remember(hash, generated);
  try {
    const records = await cache.list();
    const useSeq = records.reduce((maximum, record) => Math.max(maximum, record.useSeq), 0) + 1;
    await cache.put(
      thumbnailRecord(hash, generated, options.now ?? (() => new Date().toISOString()), useSeq),
    );
  } catch {
    // The cache is best-effort; the thumbnail still renders this session.
  }
  return generated;
}
