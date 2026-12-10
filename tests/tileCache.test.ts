import { describe, expect, it } from "vitest";
import {
  CROP_RASTER_LIMITS,
  TILE_BYTES_PER_PIXEL,
  TILE_CSS_SIZE,
  buildTilePlan,
  clampedRasterRect,
  cropRectForView,
  deviceAlignedRect,
  distanceFromViewport,
  effectiveRasterScale,
  rasterScaleIsCapped,
  requestedRasterScale,
  resolveRasterCrop,
  selectEvictions,
  supportsTileCache,
  tileByteSize,
  tileKey,
  visibleFirstOrder,
  zoomBucket,
  type TileCacheEntryMeta,
} from "../src/features/tileCache";

const crop = { x: 0, y: 0, width: 600, height: 400 };
const visible = { x: 0, y: 0, width: 600, height: 400 };

function plan(overrides: Partial<Parameters<typeof buildTilePlan>[0]> = {}) {
  return buildTilePlan({
    pageId: "page-1",
    pageNumber: 1,
    zoom: 1,
    dpr: 1,
    crop,
    visible,
    ...overrides,
  });
}

function entry(key: string, x: number, lastUsed = 0): TileCacheEntryMeta {
  return { key, bytes: 4, rect: { x, y: 0, width: 512, height: 512 }, lastUsed, bucket: 0 };
}

describe("tile grid", () => {
  it("covers the raster with page-anchored tiles", () => {
    const result = plan();
    expect(result.scale).toBe(1);
    expect(result.width).toBe(600);
    expect(result.height).toBe(400);
    expect(result.columns).toBe(2);
    expect(result.rows).toBe(1);
    expect(result.tiles).toHaveLength(2);
    expect(result.tiles[0]).toMatchObject({ column: 0, row: 0, x: 0, y: 0 });
    expect(result.tiles[1]).toMatchObject({ column: 1, row: 0, x: 512, y: 0 });
    const right = Math.max(...result.tiles.map((tile) => tile.x + tile.width));
    const bottom = Math.max(...result.tiles.map((tile) => tile.y + tile.height));
    expect(right).toBeGreaterThanOrEqual(result.width);
    expect(bottom).toBeGreaterThanOrEqual(result.height);
  });

  it("uses one device tile size at the exact render scale", () => {
    const result = plan({ zoom: 2, dpr: 2 });
    expect(result.scale).toBe(4);
    expect(result.width).toBe(2400);
    expect(result.height).toBe(1600);
    expect(result.tiles[0].width).toBe(1024);
    expect(result.tiles[0].rect.width).toBe(1024 / 4);
    expect(result.columns).toBe(3);
  });

  it("still covers the crop when it starts inside a tile", () => {
    const result = plan({ crop: { x: 300, y: 200, width: 600, height: 400 } });
    expect(result.tiles[0].x).toBeLessThan(0);
    expect(result.tiles[0].y).toBeLessThan(0);
    const right = Math.max(...result.tiles.map((tile) => tile.x + tile.width));
    const bottom = Math.max(...result.tiles.map((tile) => tile.y + tile.height));
    expect(right).toBeGreaterThanOrEqual(result.width);
    expect(bottom).toBeGreaterThanOrEqual(result.height);
  });

  it("reuses every tile when a pan stays inside the rendered columns", () => {
    const before = plan();
    const after = plan({ crop: { x: 128, y: 0, width: 600, height: 400 } });
    const beforeKeys = new Set(before.tiles.map((tile) => tileKey(before, tile)));
    expect(after.tiles.every((tile) => beforeKeys.has(tileKey(after, tile)))).toBe(true);
  });

  it("renders only the newly exposed column after a longer pan", () => {
    const before = plan();
    const after = plan({ crop: { x: 600, y: 0, width: 600, height: 400 } });
    const beforeKeys = new Set(before.tiles.map((tile) => tileKey(before, tile)));
    const fresh = after.tiles.filter((tile) => !beforeKeys.has(tileKey(after, tile)));
    expect(fresh).toHaveLength(1);
    expect(fresh[0].column).toBe(2);
  });

  it("keeps one signature for the page at a given scale", () => {
    const a = plan();
    const b = plan({ crop: { x: 300, y: 100, width: 600, height: 400 } });
    expect(a.signature).toBe(b.signature);
    expect(tileKey(a, a.tiles[0])).toBe(tileKey(b, b.tiles[0]));
  });

  it("changes the signature when the render scale changes", () => {
    expect(plan().signature).not.toBe(plan({ zoom: 2 }).signature);
    expect(plan().signature).not.toBe(plan({ dpr: 2 }).signature);
  });
});

describe("device-aligned raster origin (F-150)", () => {
  // The packaged Linux WebKitGTK window measured 832 × 773: zoom 3 differed on
  // 2.483 % of pixels, and zoom 6 had a half-pixel origin (0.896 %, max 156,
  // zero after the fix); only zoom 1 was already whole-device.
  const f150Crop = {
    x: 356.8333333333333,
    y: 192.16666666666666,
    width: 477.3333333333333,
    height: 457.66666666666674,
  };

  it("expands a fractional crop to a whole device origin", () => {
    const scale = 3;
    const aligned = deviceAlignedRect(f150Crop, scale);
    expect(aligned.x * scale).toBeCloseTo(Math.round(aligned.x * scale), 9);
    expect(aligned.y * scale).toBeCloseTo(Math.round(aligned.y * scale), 9);
    expect(aligned.x).toBeLessThanOrEqual(f150Crop.x);
    expect(aligned.y).toBeLessThanOrEqual(f150Crop.y);
    expect(aligned.x + aligned.width).toBeGreaterThanOrEqual(f150Crop.x + f150Crop.width);
    expect(aligned.y + aligned.height).toBeGreaterThanOrEqual(f150Crop.y + f150Crop.height);
  });

  it("keeps every tile on the same device phase as the full-page crop", () => {
    const scale = 3;
    const crop = deviceAlignedRect(f150Crop, scale);
    const plan = buildTilePlan({
      pageId: "page-1",
      pageNumber: 1,
      zoom: 3,
      dpr: 1,
      crop,
      visible: { x: 0, y: 0, width: 832, height: 773 },
    });
    const fullOrigin = Math.round(crop.x * scale);
    for (const tile of plan.tiles) {
      // The tile destination is exactly where its page-space origin sits in the
      // composition, with no half-pixel rounding left over.
      expect(tile.x).toBe(Math.round((tile.rect.x - crop.x) * scale));
      expect(tile.rect.x * scale).toBeCloseTo(Math.round(tile.rect.x * scale), 9);
      // A page point maps to the same composition pixel through both paths.
      const pageX = tile.rect.x + tile.rect.width / 2;
      const tileDestination = tile.x + (pageX * scale - Math.round(tile.rect.x * scale));
      const fullDestination = pageX * scale - fullOrigin;
      expect(tileDestination).toBeCloseTo(fullDestination, 6);
    }
  });

  it("resolves one scale for alignment and rendering at a cap-bound geometry", () => {
    // The issue's recorded geometry: page 3200 × 2400, viewport 1440 × 900,
    // zoom 1, DPR 2, pan (−2000, −1000). The 8 M pixel crop cap binds.
    const view = {
      pageSize: { width: 3200, height: 2400 },
      zoom: 1,
      dpr: 2,
      panX: -2000,
      panY: -1000,
      viewportWidth: 1440,
      viewportHeight: 900,
    };
    const requested = requestedRasterScale(view.zoom, view.dpr);
    const { rect, scale } = resolveRasterCrop(view, { margin: 300 });
    expect(scale).toBeLessThan(requested);
    // The origin is a whole device pixel at the shared scale, so the viewport
    // PDF.js builds for this rect starts on the device grid.
    expect(rect.x * scale).toBeCloseTo(Math.round(rect.x * scale), 9);
    expect(rect.y * scale).toBeCloseTo(Math.round(rect.y * scale), 9);
    // The renderer must keep that scale; it is the cap for the expanded rect.
    expect(effectiveRasterScale(rect, requested)).toBeGreaterThanOrEqual(scale - 1e-9);
    // Asking the renderer for the resolved scale keeps it unchanged, so its
    // PDF.js viewport origin (rect × scale) stays a whole device pixel.
    expect(effectiveRasterScale(rect, scale)).toBeCloseTo(scale, 9);

    // The pre-expansion alignment is the old bug: it aligned at the raw rect's
    // scale, then the renderer recomputed from the expanded rect and left the
    // origin fractional (0.215 px in x, 0.5 px in y on this geometry).
    const raw = clampedRasterRect(
      cropRectForView(
        view.pageSize,
        view.zoom,
        view.panX,
        view.panY,
        view.viewportWidth,
        view.viewportHeight,
        300,
      ),
      view.pageSize.width,
      view.pageSize.height,
    );
    const pre = deviceAlignedRect(raw, effectiveRasterScale(raw, requested));
    const rendererScale = effectiveRasterScale(pre, requested);
    expect(pre.x * rendererScale).not.toBeCloseTo(Math.round(pre.x * rendererScale), 6);
    expect(pre.y * rendererScale).not.toBeCloseTo(Math.round(pre.y * rendererScale), 6);
  });

  it("documents the fractional lattice phase at the second recorded cap-bound geometry", () => {
    // Documentation of the phase, not the regression guard for the one-path
    // rule (that guard is the controller's zero-tile assertions in
    // tests/rasterController.test.ts, which fail on the old path). This test
    // passes on pre-#450 behaviour too: it records *why* a cap-bound view
    // cannot share the lattice phase.
    // Page 2400 × 1800, viewport 1920 × 1080, zoom 1, DPR 2: the 8 M pixel cap
    // binds and the tile lattice's zoom × dpr phase is fractional.
    const view = {
      pageSize: { width: 2400, height: 1800 },
      zoom: 1,
      dpr: 2,
      panX: -319.7,
      panY: -350.4,
      viewportWidth: 1920,
      viewportHeight: 1080,
    };
    const requested = requestedRasterScale(view.zoom, view.dpr);
    const { rect, scale } = resolveRasterCrop(view, { margin: 300 });
    expect(rasterScaleIsCapped(scale, requested)).toBe(true);
    // The capped path is aligned…
    expect(rect.x * scale).toBeCloseTo(Math.round(rect.x * scale), 9);
    expect(rect.y * scale).toBeCloseTo(Math.round(rect.y * scale), 9);
    // …but the lattice at zoom × dpr starts on a fractional device pixel, so a
    // tiled comparison against this crop cannot match. The controller therefore
    // uses one path for this view.
    expect(rect.x * requested).not.toBeCloseTo(Math.round(rect.x * requested), 6);
  });

  it("never returns a crop whose device pixels exceed the caps (seeded sweep, #454)", () => {
    // Deterministic LCG so the sweep is reproducible without a fixture file.
    let seed = 0x454_454;
    const next = () => {
      seed = (seed * 1_103_515_245 + 12_345) & 0x7fff_ffff;
      return seed / 0x7fff_ffff;
    };
    for (let i = 0; i < 4000; i += 1) {
      const pageWidth = 400 + next() * 5600;
      const pageHeight = 400 + next() * 4600;
      const zoom = 0.2 + next() * 5.8;
      const view = {
        pageSize: { width: pageWidth, height: pageHeight },
        zoom,
        dpr: 0.5 + next() * 3.5,
        panX: -(next() * pageWidth * zoom),
        panY: -(next() * pageHeight * zoom),
        viewportWidth: 320 + next() * 2200,
        viewportHeight: 240 + next() * 1600,
      };
      const { rect, scale } = resolveRasterCrop(view, { margin: 300 });
      const widthPx = Math.ceil(rect.width * scale);
      const heightPx = Math.ceil(rect.height * scale);
      expect(widthPx, `case ${i}`).toBeLessThanOrEqual(CROP_RASTER_LIMITS.maxDimension);
      expect(heightPx, `case ${i}`).toBeLessThanOrEqual(CROP_RASTER_LIMITS.maxDimension);
      expect(widthPx * heightPx, `case ${i}`).toBeLessThanOrEqual(CROP_RASTER_LIMITS.maxPixels);
    }
  });

  it("keeps the requested scale when the caps do not bind", () => {
    const view = {
      pageSize: { width: 2000, height: 1500 },
      zoom: 1.3,
      dpr: 1,
      panX: -499.3,
      panY: -401.2,
      viewportWidth: 800,
      viewportHeight: 600,
    };
    const requested = requestedRasterScale(view.zoom, view.dpr);
    const { rect, scale } = resolveRasterCrop(view, { margin: 300 });
    expect(scale).toBeCloseTo(requested, 9);
    expect(rasterScaleIsCapped(scale, requested)).toBe(false);
    expect(rect.x * scale).toBeCloseTo(Math.round(rect.x * scale), 9);
    expect(rect.y * scale).toBeCloseTo(Math.round(rect.y * scale), 9);
  });

  it("leaves an already aligned crop unchanged and tolerates a bad scale", () => {
    const aligned = { x: 512, y: 256, width: 600, height: 400 };
    expect(deviceAlignedRect(aligned, 2)).toEqual(aligned);
    expect(deviceAlignedRect(aligned, 0)).toEqual(aligned);
    expect(deviceAlignedRect(aligned, Number.NaN)).toEqual(aligned);
  });
});

describe("zoom buckets", () => {
  it("gives the same bucket to a small zoom change", () => {
    expect(zoomBucket(1)).toBe(0);
    expect(zoomBucket(1.01)).toBe(zoomBucket(1));
    expect(zoomBucket(2)).toBe(12);
    expect(zoomBucket(4)).toBe(24);
  });

  it("keeps the bucket stable for a non-finite or unusable zoom", () => {
    expect(zoomBucket(0)).toBe(0);
    expect(zoomBucket(Number.NaN)).toBe(0);
    expect(zoomBucket(-2)).toBe(0);
  });
});

describe("visible-first ordering", () => {
  it("starts with the tile under the viewport centre", () => {
    const result = plan({
      crop: { x: 0, y: 0, width: 1200, height: 1200 },
      visible: { x: 512, y: 512, width: 512, height: 512 },
    });
    const ordered = visibleFirstOrder(result.tiles);
    expect(ordered[0]).toMatchObject({ column: 1, row: 1 });
    expect(distanceFromViewport(ordered[0], result.visible)).toBe(0);
    expect(ordered[ordered.length - 1].distance).toBeGreaterThan(0);
  });
});

describe("byte-bounded eviction", () => {
  it("counts RGBA bytes for one tile", () => {
    expect(tileByteSize(512, 512)).toBe(512 * 512 * TILE_BYTES_PER_PIXEL);
    expect(TILE_CSS_SIZE).toBe(512);
  });

  it("evicts the farthest tiles from the viewport first", () => {
    const keys = selectEvictions(
      [entry("near", 0), entry("middle", 600), entry("far", 1200)],
      8,
      new Set(),
      { x: 0, y: 0, width: 512, height: 512 },
    );
    expect(keys).toEqual(["far"]);
  });

  it("never evicts a tile the current plan needs", () => {
    const keys = selectEvictions(
      [entry("near", 0), entry("middle", 600), entry("far", 1200)],
      8,
      new Set(["far"]),
      { x: 0, y: 0, width: 512, height: 512 },
    );
    expect(keys).toEqual(["middle"]);
  });

  it("does nothing while the cache fits the budget", () => {
    expect(selectEvictions([entry("a", 0)], 4, new Set(), visible)).toEqual([]);
  });
});

describe("capability check", () => {
  it("requires both createImageBitmap and OffscreenCanvas", () => {
    const fn = () => undefined;
    expect(supportsTileCache({ createImageBitmap: fn, OffscreenCanvas: fn })).toBe(true);
    expect(supportsTileCache({ createImageBitmap: fn })).toBe(false);
    expect(supportsTileCache({ OffscreenCanvas: fn })).toBe(false);
    expect(supportsTileCache({})).toBe(false);
  });
});
