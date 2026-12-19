import { describe, expect, it } from "vitest";
import {
  RAW_SVG_EXPORT_DPI,
  RAW_SVG_MAX_PIXELS,
  RAW_SVG_MAX_PNG_BYTES,
  RAW_SVG_MAX_SIDE,
  RAW_SVG_RASTER_CACHE_BYTES,
  RAW_SVG_RASTER_SINGLE_ENTRY_BYTES,
  RAW_SVG_RENDERER_VERSION,
  RAW_SVG_RASTER_SETTLE_MS,
  RAW_SVG_RASTER_TIMEOUT_CODE,
  RAW_SVG_RENDER_TIMEOUT_MS,
  RawSvgRasterCache,
  capRasterBox,
  displayRasterTarget,
  exportRasterTarget,
  fittedRasterDimensions,
  normalizeRawSvgDefaultColor,
  parsePngDimensions,
  rasterByteSize,
  rawSvgAssetSource,
  rawSvgRasterGroupKey,
  rawSvgRasterKey,
  rawSvgSourceFromFields,
  selectRasterCacheEvictions,
  selectRawSvgBucket,
  validateRasterPng,
  type RawSvgRasterBitmap,
  type RawSvgRasterCacheMeta,
  type RawSvgRasterEntry,
} from "../src/features/rawSvgRaster";
import { RAW_SVG_DATA_URL_PREFIX } from "../src/model/rawSvg";
import type { ImageAsset } from "../src/model/types";

const SVG_BYTES = new TextEncoder().encode(
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="12"></svg>',
);
const SVG_DATA = `${RAW_SVG_DATA_URL_PREFIX}${Buffer.from(SVG_BYTES).toString("base64")}`;
const HASH = "a".repeat(64);

function pngHeader(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(24);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  bytes[8] = 0;
  bytes[9] = 0;
  bytes[10] = 0;
  bytes[11] = 13;
  bytes.set([0x49, 0x48, 0x44, 0x52], 12);
  const write = (offset: number, value: number) => {
    bytes[offset] = (value >>> 24) & 255;
    bytes[offset + 1] = (value >>> 16) & 255;
    bytes[offset + 2] = (value >>> 8) & 255;
    bytes[offset + 3] = value & 255;
  };
  write(16, width);
  write(20, height);
  return bytes;
}

function rawAsset(overrides: Partial<ImageAsset> = {}): ImageAsset {
  return {
    id: "asset_raw",
    name: "Raw.svg",
    kind: "rawSvg",
    mime: "image/svg+xml",
    sha256: HASH,
    width: 24,
    height: 12,
    byteSize: SVG_BYTES.byteLength,
    data: SVG_DATA,
    ...overrides,
  };
}

describe("raw SVG display sizing and buckets", () => {
  it("quantizes the longest screen side × DPR to the smallest bucket and caps at 4096", () => {
    expect(
      displayRasterTarget({
        widthPt: 10,
        heightPt: 5,
        zoom: 1,
        dpr: 1,
        intrinsicWidth: 1,
        intrinsicHeight: 1,
      }),
    ).toEqual({
      targetWidth: 256,
      targetHeight: 256,
      bucket: 256,
    });
    expect(
      displayRasterTarget({
        widthPt: 100,
        heightPt: 200,
        zoom: 2,
        dpr: 1,
        intrinsicWidth: 1,
        intrinsicHeight: 1,
      }).bucket,
    ).toBe(512);
    expect(
      displayRasterTarget({
        widthPt: 128,
        heightPt: 10,
        zoom: 2,
        dpr: 1,
        intrinsicWidth: 1,
        intrinsicHeight: 1,
      }).bucket,
    ).toBe(256);
    expect(
      displayRasterTarget({
        widthPt: 128.1,
        heightPt: 10,
        zoom: 2,
        dpr: 1,
        intrinsicWidth: 1,
        intrinsicHeight: 1,
      }).bucket,
    ).toBe(512);
    expect(
      displayRasterTarget({
        widthPt: 300,
        heightPt: 10,
        zoom: 1,
        dpr: 2,
        intrinsicWidth: 1,
        intrinsicHeight: 1,
      }).bucket,
    ).toBe(1024);
    expect(
      displayRasterTarget({
        widthPt: 4000,
        heightPt: 10,
        zoom: 4,
        dpr: 2,
        intrinsicWidth: 1,
        intrinsicHeight: 1,
      }).bucket,
    ).toBe(4096);
    expect(selectRawSvgBucket(0)).toBe(256);
    expect(selectRawSvgBucket(256)).toBe(256);
    expect(selectRawSvgBucket(257)).toBe(512);
    expect(selectRawSvgBucket(Number.NaN)).toBe(256);
    expect(selectRawSvgBucket(1024)).toBe(1024);
    expect(selectRawSvgBucket(4097)).toBe(4096);
    expect(
      displayRasterTarget({
        widthPt: 300,
        heightPt: 300,
        zoom: 1,
        dpr: 1,
        intrinsicWidth: 1,
        intrinsicHeight: 1,
      }).bucket,
    ).toBe(512);
    expect(
      displayRasterTarget({
        widthPt: 300,
        heightPt: 300,
        zoom: 1,
        dpr: 1,
        intrinsicWidth: 1,
        intrinsicHeight: 1,
      }).targetWidth,
    ).toBe(512);
  });

  it("sizes stretched placements from intrinsic aspect and saturates extreme values", () => {
    expect(
      displayRasterTarget({
        widthPt: 100,
        heightPt: 800,
        zoom: 1,
        dpr: 1,
        intrinsicWidth: 400,
        intrinsicHeight: 100,
      }).bucket,
    ).toBe(4096);
    expect(
      displayRasterTarget({
        widthPt: 100,
        heightPt: 90,
        zoom: 1,
        dpr: 1,
        intrinsicWidth: 400,
        intrinsicHeight: 100,
      }).bucket,
    ).toBe(512);
    expect(selectRawSvgBucket(Number.POSITIVE_INFINITY)).toBe(4096);
    expect(
      displayRasterTarget({
        widthPt: Number.POSITIVE_INFINITY,
        heightPt: 10,
        zoom: 1,
        dpr: 1,
        intrinsicWidth: 1,
        intrinsicHeight: 1,
      }).bucket,
    ).toBe(4096);
  });

  it("preserves intrinsic aspect in fitted output dimensions and handles degenerate input", () => {
    expect(fittedRasterDimensions(200, 100, 512, 512)).toEqual({
      targetWidth: 512,
      targetHeight: 256,
    });
    expect(fittedRasterDimensions(100, 200, 512, 512)).toEqual({
      targetWidth: 256,
      targetHeight: 512,
    });
    expect(fittedRasterDimensions(10, 10, 4096, 256)).toEqual({
      targetWidth: 256,
      targetHeight: 256,
    });
    expect(fittedRasterDimensions(0, 10, 256, 256)).toBeNull();
    expect(fittedRasterDimensions(Number.NaN, 10, 256, 256)).toBeNull();
    expect(
      displayRasterTarget({
        widthPt: -5,
        heightPt: Number.NaN,
        zoom: 0,
        dpr: -1,
        intrinsicWidth: 1,
        intrinsicHeight: 1,
      }).bucket,
    ).toBe(256);
  });

  it("targets export rasters at 300 DPI and fits side and pixel caps uniformly", () => {
    expect(RAW_SVG_EXPORT_DPI).toBe(300);
    expect(exportRasterTarget(96, 48)).toEqual({ targetWidth: 400, targetHeight: 200 });
    expect(exportRasterTarget(100, 50)).toEqual({ targetWidth: 417, targetHeight: 209 });
    expect(exportRasterTarget(0, 0)).toEqual({ targetWidth: 1, targetHeight: 1 });
    expect(exportRasterTarget(Number.NaN, 10)).toEqual({ targetWidth: 1, targetHeight: 42 });

    const sideCapped = exportRasterTarget(2000, 1000);
    expect(Math.max(sideCapped.targetWidth, sideCapped.targetHeight)).toBe(RAW_SVG_MAX_SIDE);
    expect(sideCapped.targetWidth).toBeLessThanOrEqual(RAW_SVG_MAX_SIDE);
    expect(sideCapped.targetHeight).toBeLessThanOrEqual(RAW_SVG_MAX_SIDE);
    expect(sideCapped.targetWidth * sideCapped.targetHeight).toBeLessThanOrEqual(
      RAW_SVG_MAX_PIXELS,
    );
    expect(sideCapped.targetWidth / sideCapped.targetHeight).toBeCloseTo(2, 1);

    const pixelCapped = exportRasterTarget(50_000, 50_000);
    expect(pixelCapped.targetWidth).toBeLessThanOrEqual(RAW_SVG_MAX_SIDE);
    expect(pixelCapped.targetHeight).toBeLessThanOrEqual(RAW_SVG_MAX_SIDE);
    expect(pixelCapped.targetWidth * pixelCapped.targetHeight).toBeLessThanOrEqual(
      RAW_SVG_MAX_PIXELS,
    );
    expect(pixelCapped.targetWidth / pixelCapped.targetHeight).toBeCloseTo(1, 2);

    expect(capRasterBox(8192, 4096)).toEqual({ targetWidth: 4096, targetHeight: 2048 });
    expect(exportRasterTarget(100, 50, Number.NaN)).toEqual(exportRasterTarget(100, 50));
    expect(exportRasterTarget(1e308, 100).targetWidth).toBe(4096);
    expect(capRasterBox(Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY)).toEqual({
      targetWidth: 4096,
      targetHeight: 4096,
    });
    const stretched = exportRasterTarget(100, 800, 300, { width: 400, height: 100 });
    expect(stretched.targetWidth).toBe(4096);
    expect(stretched.targetHeight).toBeGreaterThan(1000);
    expect(stretched.targetWidth / stretched.targetHeight).toBeCloseTo(4, 1);
  });
});

describe("raw SVG cache keys and LRU rules", () => {
  it("normalizes default colours and builds exact cache/group keys", () => {
    expect(normalizeRawSvgDefaultColor("#AABBCC")).toBe("#aabbcc");
    expect(normalizeRawSvgDefaultColor(" #a1b2c3 ")).toBe("#a1b2c3");
    expect(normalizeRawSvgDefaultColor("#abc")).toBeNull();
    expect(normalizeRawSvgDefaultColor("black")).toBeNull();
    expect(normalizeRawSvgDefaultColor("#11223344")).toBeNull();

    expect(rawSvgRasterKey(HASH, 512, 512, "#AABBCC")).toBe(
      `${HASH}|512x512|#aabbcc|${RAW_SVG_RENDERER_VERSION}`,
    );
    expect(rawSvgRasterKey(HASH, 512, 512, "#aabbcc", "other-renderer")).toContain(
      "|other-renderer",
    );
    expect(rawSvgRasterKey(HASH, 512, 512, "#aabbcc")).not.toBe(
      rawSvgRasterKey(HASH, 512, 512, "#aabbcd"),
    );
    expect(rawSvgRasterKey("A".repeat(64), 256, 256, "#000000")).toMatch(/^a{64}\|/);
    expect(rawSvgRasterKey("not-a-hash", 256, 256, "#000000")).toBeNull();
    expect(rawSvgRasterKey(HASH, 0, 256, "#000000")).toBeNull();
    expect(rawSvgRasterKey(HASH, 4097, 256, "#000000")).toBeNull();
    expect(rawSvgRasterKey(HASH, 4096, 4097, "#000000")).toBeNull();
    expect(rawSvgRasterKey(HASH, 256, 256, "red")).toBeNull();
    expect(rawSvgRasterGroupKey(HASH, "#AABBCC")).toBe(
      `${HASH}|#aabbcc|${RAW_SVG_RENDERER_VERSION}`,
    );
    expect(RAW_SVG_RASTER_CACHE_BYTES).toBe(128 * 1024 * 1024);
    expect(RAW_SVG_RASTER_SINGLE_ENTRY_BYTES).toBe(64 * 1024 * 1024);
    expect(RAW_SVG_RASTER_SETTLE_MS).toBe(120);
    expect(RAW_SVG_RENDER_TIMEOUT_MS).toBe(15_000);
    expect(RAW_SVG_RASTER_TIMEOUT_CODE).toBe("svgRenderTimeout");
  });

  it("evicts least-recently-used entries to fit the budget and never evicts kept keys", () => {
    const entries: RawSvgRasterCacheMeta[] = [
      { key: "a", bytes: 100, lastUsed: 1 },
      { key: "b", bytes: 100, lastUsed: 4 },
      { key: "c", bytes: 100, lastUsed: 2 },
      { key: "d", bytes: 100, lastUsed: 3 },
    ];
    expect(selectRasterCacheEvictions(entries, { key: "new", bytes: 150 }, 550)).toEqual([]);
    expect(selectRasterCacheEvictions(entries, { key: "new", bytes: 150 }, 500)).toEqual(["a"]);
    expect(selectRasterCacheEvictions(entries, { key: "new", bytes: 150 }, 400)).toEqual([
      "a",
      "c",
    ]);
    expect(selectRasterCacheEvictions(entries, { key: "new", bytes: 350 }, 400)).toEqual([
      "a",
      "c",
      "d",
      "b",
    ]);
    expect(
      selectRasterCacheEvictions(entries, { key: "new", bytes: 350 }, 400, new Set(["a", "b"])),
    ).toEqual(["c", "d"]);
    expect(selectRasterCacheEvictions(entries, { key: "a", bytes: 400 }, 400)).toEqual([
      "c",
      "d",
      "b",
    ]);
    expect(selectRasterCacheEvictions([], { key: "x", bytes: 999 }, 100)).toEqual([]);
    expect(rasterByteSize(256, 512)).toBe(256 * 512 * 4);
    expect(rasterByteSize(-1, Number.NaN)).toBe(0);
  });
});

describe("raw SVG PNG response validation", () => {
  it("reads IHDR dimensions and rejects malformed, target-exceeding or over-cap responses", () => {
    expect(parsePngDimensions(pngHeader(320, 180))).toEqual({ width: 320, height: 180 });
    expect(parsePngDimensions(new Uint8Array(10))).toBeNull();
    expect(parsePngDimensions(new Uint8Array(24))).toBeNull();

    const target = { targetWidth: 512, targetHeight: 512 };
    expect(validateRasterPng(pngHeader(512, 256), target)).toEqual({
      ok: true,
      width: 512,
      height: 256,
    });
    expect(validateRasterPng(pngHeader(513, 256), target)).toEqual({
      ok: false,
      detail: "png-target",
    });
    expect(validateRasterPng(pngHeader(0, 256), target)).toEqual({
      ok: false,
      detail: "png-header",
    });
    const badSignature = pngHeader(10, 10);
    badSignature[0] = 0;
    expect(validateRasterPng(badSignature, target)).toEqual({
      ok: false,
      detail: "png-header",
    });
    const badChunk = pngHeader(10, 10);
    badChunk[12] = 0;
    expect(validateRasterPng(badChunk, target)).toEqual({ ok: false, detail: "png-header" });
    expect(validateRasterPng(pngHeader(4097, 1), target)).toEqual({
      ok: false,
      detail: "png-dimensions",
    });
    expect(validateRasterPng(pngHeader(10, 10), target, { maxBytes: 10 })).toEqual({
      ok: false,
      detail: "png-size",
    });
    expect(validateRasterPng(new Uint8Array(0), target)).toEqual({
      ok: false,
      detail: "png-bytes",
    });
    expect(RAW_SVG_MAX_PNG_BYTES).toBe(32 * 1024 * 1024);
  });
});

describe("raw SVG asset source guards", () => {
  it("accepts only a bounded schema 33 raw SVG asset with matching fields", () => {
    const source = rawSvgAssetSource(rawAsset());
    expect(source).toEqual({
      sha256: HASH,
      data: SVG_DATA,
      width: 24,
      height: 12,
    });
    expect(rawSvgAssetSource(rawAsset({ sha256: "A".repeat(64) }))?.sha256).toBe(HASH);
    expect(rawSvgAssetSource(rawAsset({ kind: "svg", data: "" }))).toBeNull();
    expect(rawSvgAssetSource(rawAsset({ mime: "image/png" }))).toBeNull();
    expect(rawSvgAssetSource(rawAsset({ sha256: "zz" }))).toBeNull();
    expect(rawSvgAssetSource(rawAsset({ byteSize: 1 }))).toBeNull();
    expect(rawSvgAssetSource(rawAsset({ data: "not-a-data-url" }))).toBeNull();
    expect(rawSvgAssetSource(rawAsset({ width: 0 }))).toBeNull();
    expect(rawSvgAssetSource(null)).toBeNull();

    const cachedAsset = rawAsset();
    const cachedSource = rawSvgAssetSource(cachedAsset);
    expect(rawSvgAssetSource(cachedAsset)).toBe(cachedSource);
    cachedAsset.width = 25;
    const updated = rawSvgAssetSource(cachedAsset);
    expect(updated).not.toBe(cachedSource);
    expect(updated?.width).toBe(25);
    cachedAsset.byteSize = 1;
    expect(rawSvgAssetSource(cachedAsset)).toBeNull();
    expect(
      rawSvgSourceFromFields({ sha256: HASH, data: SVG_DATA, width: 24.4, height: 12.6 }),
    ).toEqual({ sha256: HASH, data: SVG_DATA, width: 24, height: 13 });
    expect(
      rawSvgSourceFromFields({ sha256: HASH, data: SVG_DATA, width: 2_000_000, height: 1 }),
    ).toBeNull();
  });
});

describe("raw SVG raster cache retention", () => {
  const entry = (
    key: string,
    bytes: number,
    bitmap: RawSvgRasterBitmap | null,
  ): RawSvgRasterEntry => ({
    key,
    sha256: HASH,
    targetWidth: 256,
    targetHeight: 256,
    defaultColor: "#000000",
    renderer: RAW_SVG_RENDERER_VERSION,
    width: 16,
    height: 16,
    bytes,
    bitmap,
    png: new Uint8Array([1]),
    lastUsed: 0,
  });
  const bitmap = () => ({ close: () => undefined }) as unknown as RawSvgRasterBitmap;

  it("never evicts an entry looked up since the previous insertion and skips null bitmaps for display", () => {
    const cache = new RawSvgRasterCache(200);
    cache.put(entry("a", 100, bitmap()));
    cache.put(entry("b", 100, bitmap()));
    expect(cache.get("a")).not.toBeNull();
    cache.put(entry("c", 250, bitmap()));
    expect(cache.peek("a")).not.toBeNull();
    expect(cache.peek("b")).toBeNull();
    expect(cache.peek("c")).not.toBeNull();

    const displayCache = new RawSvgRasterCache(1024);
    const displayKey = rawSvgRasterKey(HASH, 256, 256, "#000000")!;
    displayCache.put(entry(displayKey, 100, null));
    expect(displayCache.findDisplay(HASH, "#000000", 256)).toEqual({
      sharp: null,
      underlay: null,
    });
    expect(displayCache.peek(displayKey)).not.toBeNull();
  });
});
