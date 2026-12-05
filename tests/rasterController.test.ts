// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CanvasRasterController, type CanvasRasterHost } from "../src/canvas/raster";
import {
  clampedRasterRect,
  cropRectForView,
  rasterScaleIsCapped,
  requestedRasterScale,
  resolveRasterCrop,
} from "../src/features/tileCache";
import type { PageSize } from "../src/model/types";
import type { PdfRenderer, RenderResult } from "../src/pdf/pdfRenderer";

const PAGE: PageSize = { width: 2000, height: 1500 };
const VIEWPORT = { width: 800, height: 600 };
/** Matches CROP_MARGIN in src/canvas/raster.ts. */
const CROP_MARGIN = 300;
interface Raster {
  page: number;
  rect: { x: number; y: number; width: number; height: number };
  /** The scale the renderer actually used (the resolved one when supplied). */
  scale: number;
  /** The scale the controller asked for before the cap. */
  requested?: number;
}

interface Harness {
  state: {
    page: number;
    zoom: number;
    panX: number;
    panY: number;
    dpr: number;
    gesture: boolean;
  };
  renders: Raster[];
  /** Tiles handed to the renderer, in order. */
  tileRenders: Raster[];
  /** Whole-page level builds, in order. */
  levelBuilds: number[];
  controller: CanvasRasterController;
}

function harness(
  initial: Partial<Harness["state"]> = {},
  options: {
    levels?: boolean;
    pageSize?: PageSize;
    tiled?: boolean;
    viewport?: { width: number; height: number };
  } = {},
): Harness {
  const page = options.pageSize ?? PAGE;
  const viewport = options.viewport ?? VIEWPORT;
  const state = { page: 1, zoom: 1, panX: 0, panY: 0, dpr: 1, gesture: false, ...initial };
  const renders: Raster[] = [];
  const tileRenders: Raster[] = [];
  const levelBuilds: number[] = [];
  const renderer = {
    renderCrop: vi.fn(
      async (
        page: number,
        rect: RenderResult["rect"],
        requestedScale: number,
        resolvedScale?: number,
      ): Promise<RenderResult> => {
        // The coarse backdrop pass calls without a resolved scale; it is not a
        // view render, so keep it out of the count.
        const coarse = resolvedScale === undefined;
        const scale = resolvedScale ?? requestedScale;
        if (!coarse) renders.push({ page, rect: { ...rect }, scale, requested: requestedScale });
        return {
          pageNumber: page,
          rect: { ...rect },
          canvas: {} as HTMLCanvasElement,
          renderScale: scale,
        };
      },
    ),
    renderTileCanvas: vi.fn((pageNumber: number, rect: RenderResult["rect"], scale: number) => {
      tileRenders.push({ page: pageNumber, rect: { ...rect }, scale });
      return {
        promise: Promise.resolve(document.createElement("canvas")),
        cancel: () => undefined,
      };
    }),
    renderPageLevel: vi.fn(async (pageNumber: number, scale: number) => {
      levelBuilds.push(pageNumber);
      return {
        canvas: { width: Math.round(page.width * scale), height: Math.round(page.height * scale) },
        scale,
      } as unknown as HTMLCanvasElement;
    }),
    contentKey: "doc-test",
  } as unknown as PdfRenderer;
  const host: CanvasRasterHost = {
    renderer: () => renderer,
    pageSize: () => page,
    page: () => state.page,
    pageId: () => `page_${state.page}`,
    zoom: () => state.zoom,
    panX: () => state.panX,
    panY: () => state.panY,
    dpr: () => state.dpr,
    width: () => viewport.width,
    height: () => viewport.height,
    bounds: () => viewport as DOMRect,
    loading: () => document.createElement("div"),
    drawBase: () => undefined,
    gestureActive: () => state.gesture,
    onError: (error) => {
      throw error;
    },
  };
  const controller = new CanvasRasterController(host, {
    tiled: options.tiled === true,
    levels: options.levels !== false,
  });
  return { state, renders, tileRenders, levelBuilds, controller };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** Schedules and lets the pending timer and the render promise settle. */
async function flush(controller: CanvasRasterController): Promise<void> {
  controller.schedule();
  await vi.advanceTimersByTimeAsync(1000);
  // The level build resolves on a promise chain, not a timer.
  for (let index = 0; index < 6; index += 1) await Promise.resolve();
}

describe("CanvasRasterController cover check", () => {
  it("renders once and then skips every pan step inside the crop", async () => {
    // A view over the middle of the page, so the crop has its full margin.
    const { state, renders, controller } = harness({ panX: -500, panY: -400 });
    await flush(controller);
    expect(renders).toHaveLength(1);
    const crop = renders[0].rect;
    expect(crop.width).toBe(VIEWPORT.width + 600);
    expect(crop.height).toBe(VIEWPORT.height + 600);

    for (let step = 1; step <= 10; step += 1) {
      state.panX = -500 - step * 20;
      state.panY = -400 - step * 10;
      await flush(controller);
    }
    expect(renders).toHaveLength(1);
    controller.dispose();
  });

  it("renders again after a pan past the crop margin", async () => {
    const { state, renders, controller } = harness({ panX: -500, panY: -400 }, { levels: false });
    await flush(controller);
    state.panX = -2000;
    await flush(controller);
    expect(renders).toHaveLength(2);
    controller.dispose();
  });

  it("renders again when the zoom changes even though the crop still covers", async () => {
    const { state, renders, controller } = harness({ panX: -500, panY: -400 }, { levels: false });
    await flush(controller);
    state.zoom = 1.5;
    await flush(controller);
    expect(renders).toHaveLength(2);
    controller.dispose();
  });

  it("renders again on another page", async () => {
    const { state, renders, controller } = harness({ panX: -500, panY: -400 }, { levels: false });
    await flush(controller);
    state.page = 2;
    await flush(controller);
    expect(renders).toHaveLength(2);
    expect(renders[1].page).toBe(2);
    controller.dispose();
  });

  it("skips a pan while the fit view already shows the whole page", async () => {
    // The whole 2000 × 1500 page inside an 800 × 600 viewport at 0.3.
    const { state, renders, controller } = harness(
      { zoom: 0.3, panX: 100, panY: 75 },
      { levels: false },
    );
    await flush(controller);
    expect(renders).toHaveLength(1);
    state.panX = 140;
    await flush(controller);
    expect(renders).toHaveLength(1);
    controller.dispose();
  });

  it("clears the cover on reset", async () => {
    const { renders, controller } = harness({ panX: -500, panY: -400 }, { levels: false });
    await flush(controller);
    controller.reset();
    await flush(controller);
    expect(renders).toHaveLength(2);
    controller.dispose();
  });
});

describe("CanvasRasterController aligned crop (F-150)", () => {
  type View = Pick<Harness["state"], "zoom" | "dpr" | "panX" | "panY">;
  type Size = { width: number; height: number };
  const view = { panX: -499.3, panY: -401.2, zoom: 1.3 };

  function rawCrop(state: View, pageSize: Size = PAGE, viewport: Size = VIEWPORT) {
    return clampedRasterRect(
      cropRectForView(
        pageSize,
        state.zoom,
        state.panX,
        state.panY,
        viewport.width,
        viewport.height,
        CROP_MARGIN,
      ),
      pageSize.width,
      pageSize.height,
    );
  }

  it("hands the aligned crop and the resolved scale to the full-page renderer", async () => {
    const { state, renders, controller } = harness(view, { levels: false });
    await flush(controller);
    expect(renders).toHaveLength(1);
    const resolved = resolveRasterCrop(
      {
        pageSize: PAGE,
        zoom: state.zoom,
        dpr: state.dpr,
        panX: state.panX,
        panY: state.panY,
        viewportWidth: VIEWPORT.width,
        viewportHeight: VIEWPORT.height,
      },
      { margin: CROP_MARGIN },
    );
    const { rect, scale } = renders[0];
    expect(rect).toEqual(resolved.rect);
    // The controller passes the resolved scale through; the renderer does not
    // recompute a second one from the expanded rect.
    expect(scale).toBeCloseTo(resolved.scale, 9);
    expect(rect.x * scale).toBeCloseTo(Math.round(rect.x * scale), 9);
    expect(rect.y * scale).toBeCloseTo(Math.round(rect.y * scale), 9);
    // The unaligned crop would leave the grid; this is the regression guard.
    const raw = rawCrop(state);
    expect(raw.x * scale).not.toBeCloseTo(Math.round(raw.x * scale), 6);
    controller.dispose();
  });

  it("uses one path at the issue's cap-bound 3200 × 2400 geometry", async () => {
    // Page 3200 × 2400, viewport 1440 × 900, zoom 1, DPR 2, pan (−2000, −1000):
    // the 8 M pixel cap binds, so the tile lattice cannot share the capped
    // render's device phase. The controller must not start both paths.
    vi.stubGlobal("OffscreenCanvas", function OffscreenCanvas() {
      return undefined;
    });
    vi.stubGlobal("createImageBitmap", async (canvas: HTMLCanvasElement) => canvas);
    const pageSize = { width: 3200, height: 2400 };
    const viewport = { width: 1440, height: 900 };
    const state = { zoom: 1, dpr: 2, panX: -2000, panY: -1000 };
    const { renders, tileRenders, controller } = harness(state, {
      levels: false,
      tiled: true,
      pageSize,
      viewport,
    });
    await flush(controller);
    for (let index = 0; index < 20; index += 1) await Promise.resolve();

    const requested = requestedRasterScale(state.zoom, state.dpr);
    const resolved = resolveRasterCrop(
      {
        pageSize,
        zoom: state.zoom,
        dpr: state.dpr,
        panX: state.panX,
        panY: state.panY,
        viewportWidth: viewport.width,
        viewportHeight: viewport.height,
      },
      { margin: CROP_MARGIN },
    );
    expect(rasterScaleIsCapped(resolved.scale, requested)).toBe(true);
    // Exactly one path rendered the view, and it was the full-page one.
    expect(tileRenders).toHaveLength(0);
    expect(renders).toHaveLength(1);
    expect(renders[0].requested).toBeCloseTo(requested, 9);
    expect(renders[0].scale).toBeCloseTo(resolved.scale, 9);
    expect(renders[0].rect).toEqual(resolved.rect);
    // The crop origin is whole at the scale the renderer used.
    expect(renders[0].rect.x * renders[0].scale).toBeCloseTo(
      Math.round(renders[0].rect.x * renders[0].scale),
      9,
    );
    expect(renders[0].rect.y * renders[0].scale).toBeCloseTo(
      Math.round(renders[0].rect.y * renders[0].scale),
      9,
    );
    // The lattice phase the tiled path would have used is fractional.
    expect(resolved.rect.x * requested).not.toBeCloseTo(Math.round(resolved.rect.x * requested), 6);
    controller.dispose();
  });

  it("uses one path at the 1920 × 1080 DPR 2 lattice geometry", async () => {
    vi.stubGlobal("OffscreenCanvas", function OffscreenCanvas() {
      return undefined;
    });
    vi.stubGlobal("createImageBitmap", async (canvas: HTMLCanvasElement) => canvas);
    const pageSize = { width: 2400, height: 1800 };
    const viewport = { width: 1920, height: 1080 };
    const state = { zoom: 1, dpr: 2, panX: -319.7, panY: -350.4 };
    const { renders, tileRenders, controller } = harness(state, {
      levels: false,
      tiled: true,
      pageSize,
      viewport,
    });
    await flush(controller);
    for (let index = 0; index < 20; index += 1) await Promise.resolve();

    const resolved = resolveRasterCrop(
      {
        pageSize,
        zoom: state.zoom,
        dpr: state.dpr,
        panX: state.panX,
        panY: state.panY,
        viewportWidth: viewport.width,
        viewportHeight: viewport.height,
      },
      { margin: CROP_MARGIN },
    );
    expect(tileRenders).toHaveLength(0);
    expect(renders).toHaveLength(1);
    expect(renders[0].scale).toBeCloseTo(resolved.scale, 9);
    expect(renders[0].rect).toEqual(resolved.rect);
    controller.dispose();
  });

  it("hands the same aligned crop to the tile lattice when the caps do not bind", async () => {
    vi.stubGlobal("OffscreenCanvas", function OffscreenCanvas() {
      return undefined;
    });
    vi.stubGlobal("createImageBitmap", async (canvas: HTMLCanvasElement) => canvas);
    const { state, renders, tileRenders, controller } = harness(view, {
      levels: false,
      tiled: true,
    });
    await flush(controller);
    for (let index = 0; index < 20; index += 1) await Promise.resolve();
    const requested = requestedRasterScale(state.zoom, state.dpr);
    const resolved = resolveRasterCrop(
      {
        pageSize: PAGE,
        zoom: state.zoom,
        dpr: state.dpr,
        panX: state.panX,
        panY: state.panY,
        viewportWidth: VIEWPORT.width,
        viewportHeight: VIEWPORT.height,
      },
      { margin: CROP_MARGIN },
    );
    expect(rasterScaleIsCapped(resolved.scale, requested)).toBe(false);
    expect(tileRenders.length).toBeGreaterThan(0);
    expect(tileRenders[0].scale).toBeCloseTo(requested, 9);
    expect(renders).toHaveLength(0);
    expect(controller.current?.rect).toEqual(resolved.rect);
    controller.dispose();
  });
});

describe("CanvasRasterController display levels", () => {
  it("builds one whole-page level after the first sharp render", async () => {
    const { renders, levelBuilds, controller } = harness({ panX: -500, panY: -400 });
    await flush(controller);
    expect(renders).toHaveLength(1);
    expect(levelBuilds).toEqual([1]);
    expect(controller.levelStats()).toMatchObject({ builds: 1, levels: 1 });
    controller.dispose();
  });

  it("does not build a level while the pointer gesture is running", async () => {
    const { state, levelBuilds, controller } = harness({ panX: -500, panY: -400, gesture: true });
    await flush(controller);
    expect(levelBuilds).toEqual([]);
    state.gesture = false;
    await flush(controller);
    expect(levelBuilds.length).toBeGreaterThan(0);
    controller.dispose();
  });

  it("uses the level instead of a crop render after a pan past the margin", async () => {
    const { state, renders, controller } = harness({ panX: -500, panY: -400 });
    await flush(controller);
    expect(renders).toHaveLength(1);
    state.panX = -2000;
    await flush(controller);
    expect(renders).toHaveLength(1);
    expect(controller.underlay()).not.toBeNull();
    expect(controller.levelStats()?.hits).toBeGreaterThan(0);
    controller.dispose();
  });

  it("renders a new octave once and then serves a return from the level", async () => {
    const { state, renders, controller } = harness({ panX: -500, panY: -400 });
    await flush(controller);
    expect(renders).toHaveLength(1);

    state.zoom = 4;
    await flush(controller);
    expect(renders).toHaveLength(2);

    state.zoom = 1;
    await flush(controller);
    expect(renders).toHaveLength(2);
    expect(controller.underlay()).not.toBeNull();
    controller.dispose();
  });

  it("never builds a level whose page cannot fit the level caps", async () => {
    // 20 000 x 14 000 pt exceeds the 8192 px dimension cap at scale 1.
    const { state, renders, levelBuilds, controller } = harness(
      { panX: -500, panY: -400 },
      { pageSize: { width: 20000, height: 14000 } },
    );
    await flush(controller);
    expect(levelBuilds).toEqual([]);
    state.panX = -9000;
    await flush(controller);
    expect(renders.length).toBeGreaterThan(1);
    expect(controller.levelStats()?.levels).toBe(0);
    controller.dispose();
  });

  it("keeps levels across a reset so a page return is still free", async () => {
    const { state, renders, controller } = harness({ panX: -500, panY: -400 });
    await flush(controller);
    expect(renders).toHaveLength(1);
    controller.reset();
    expect(controller.current).toBeNull();
    state.panX = -1500;
    await flush(controller);
    expect(renders).toHaveLength(1);
    controller.dispose();
  });

  it("fills a gesture from the level and renders once on release", async () => {
    // 0.7 is inside octave 0 but is not the octave's own scale, so the level is
    // a stand-in during the gesture and the exact crop lands on release.
    const { state, renders, controller } = harness({ zoom: 0.7, panX: -500, panY: -400 });
    await flush(controller);
    const afterFirst = renders.length;
    state.gesture = true;
    // Pan towards the page edge so the crop no longer covers the view.
    state.panX = 0;
    await flush(controller);
    expect(renders.length).toBe(afterFirst);
    state.gesture = false;
    await flush(controller);
    expect(renders.length).toBe(afterFirst + 1);
    controller.dispose();
  });

  it("reports no underlay while an exact raster covers the view", async () => {
    const { controller } = harness({ panX: -500, panY: -400 });
    await flush(controller);
    expect(controller.underlay()).toBeNull();
    controller.dispose();
  });
});
