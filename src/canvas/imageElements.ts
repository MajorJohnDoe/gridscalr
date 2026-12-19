import type { ImageAsset } from "../model/types";

/**
 * PNG/JPEG element cache shared by the canvas scenes. Raw SVG assets are
 * explicitly refused so raw markup can never reach `new Image().src`; the raw
 * fallback draws only native-rendered PNG bitmaps through its own adapter.
 */
export class ImageElementCache {
  private readonly cache = new Map<string, HTMLImageElement>();
  private readonly loading = new Set<string>();
  private readonly failed = new Set<string>();

  element(asset: ImageAsset, onReady: () => void): HTMLImageElement | null {
    if (asset.kind === "rawSvg" || asset.mime === "image/svg+xml") return null;
    if (this.failed.has(asset.id)) return null;
    const cached = this.cache.get(asset.id);
    if (cached) return cached.complete && cached.naturalWidth > 0 ? cached : null;
    if (this.loading.has(asset.id)) return null;
    const image = new Image();
    this.loading.add(asset.id);
    image.onload = () => {
      this.loading.delete(asset.id);
      this.failed.delete(asset.id);
      onReady();
    };
    image.onerror = () => {
      this.loading.delete(asset.id);
      this.cache.delete(asset.id);
      this.failed.add(asset.id);
      onReady();
    };
    image.src = asset.data;
    this.cache.set(asset.id, image);
    return null;
  }

  clear(): void {
    this.cache.clear();
    this.loading.clear();
    this.failed.clear();
  }
}
