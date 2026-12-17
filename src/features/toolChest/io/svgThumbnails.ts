import { normalizeSha256 } from "../../../model/assets";
import { viewBoxToRectMatrix, buildSvgScene } from "../../../model/svgScene";
import { svgArtworkToDataUrl } from "../../../model/svgMarkup";
import type { ContentResource } from "../../../model/types";
import { drawSvgScene } from "../../../canvas/items/svgArtwork";
import { isUsableSvgResource } from "../model/svgTool";
import type { ThumbnailCachePort, ThumbnailRecord } from "../model/libraryPort";
import { selectThumbnailCache } from "./thumbnailCache";

/**
 * Sanitized-SVG tile thumbnails (ADR 0020). The preview is rendered from the
 * normalized artwork through the shared vector scene on a 96 px canvas and
 * cached by content hash in the existing evictable 32 MiB thumbnail store.
 * When no 2D canvas is available, the fallback is a safe data URL serialized
 * from the normalized primitives — never raw source markup or the source file.
 */

export const SVG_THUMBNAIL_MAX_SIDE_PX = 96;
const THUMBNAIL_COLOR = "#7aa2f7";

const memoryThumbnails = new Map<string, string>();
const MEMORY_LIMIT = 128;

export interface SvgThumbnailLookupOptions {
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

export function clearSvgThumbnailMemoryForTests(): void {
  memoryThumbnails.clear();
}

function fallbackDataUrl(resource: ContentResource): string | null {
  if (!isUsableSvgResource(resource) || !resource.svg) return null;
  return svgArtworkToDataUrl(resource.svg, { defaultColor: THUMBNAIL_COLOR });
}

/** Renders a small preview from the sanitized artwork (PNG or safe data URL). */
export async function generateSvgThumbnail(resource: ContentResource): Promise<string | null> {
  if (!isUsableSvgResource(resource) || !resource.svg) return null;
  const artwork = resource.svg;
  try {
    if (typeof document !== "undefined") {
      const viewBox = artwork.viewBox;
      const scale = Math.min(
        SVG_THUMBNAIL_MAX_SIDE_PX / viewBox.width,
        SVG_THUMBNAIL_MAX_SIDE_PX / viewBox.height,
      );
      const width = Math.max(1, Math.round(viewBox.width * scale));
      const height = Math.max(1, Math.round(viewBox.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      if (context) {
        const scene = buildSvgScene(artwork, {
          matrix: viewBoxToRectMatrix(viewBox, { x: 0, y: 0, width, height }),
          defaultColor: THUMBNAIL_COLOR,
        });
        drawSvgScene(context, scene);
        const dataUrl = canvas.toDataURL("image/png");
        if (dataUrl.startsWith("data:image/png;base64,")) return dataUrl;
      }
    }
  } catch {
    // A missing canvas/toDataURL degrades to the sanitized SVG data URL.
  }
  return fallbackDataUrl(resource);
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

/** Returns a cached SVG thumbnail, generating and caching one lazily. */
export async function cachedSvgThumbnail(
  resource: ContentResource,
  options: SvgThumbnailLookupOptions = {},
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
  const generate = options.generate ?? generateSvgThumbnail;
  let generated: string | null;
  try {
    generated = await generate(resource);
  } catch {
    generated = null;
  }
  if (!generated) generated = fallbackDataUrl(resource);
  if (!generated) return null;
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
