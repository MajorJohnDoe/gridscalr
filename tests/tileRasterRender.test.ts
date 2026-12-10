// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import type { PDFPageProxy } from "pdfjs-dist";
import {
  CROP_RASTER_LIMITS,
  effectiveRasterScale,
  renderPageRaster,
} from "../src/features/tileCache";

interface CloneOptions {
  scale: number;
  offsetX: number;
  offsetY: number;
}

/** A minimal PDFPageProxy stand-in recording the viewport the renderer built. */
function fakePage(width: number, height: number) {
  const captured: { viewport?: CloneOptions; canvas?: HTMLCanvasElement } = {};
  const base = {
    width,
    height,
    clone(options: CloneOptions) {
      captured.viewport = options;
      return options;
    },
  };
  const page = {
    getViewport: () => base,
    render: (args: { canvas: HTMLCanvasElement; viewport: CloneOptions }) => {
      captured.canvas = args.canvas;
      return { promise: Promise.resolve(), cancel: () => undefined };
    },
  } as unknown as PDFPageProxy;
  return { page, captured };
}

describe("renderPageRaster resolved scale (#454)", () => {
  it("uses an explicit resolved scale verbatim and never recomputes a second one", () => {
    const { page, captured } = fakePage(4000, 3000);
    const rect = { x: 100.25, y: 50.5, width: 1000, height: 800 };
    // The cap-derived scale for this rect at requested 3 would be quite
    // different; the resolved 0.5 must reach PDF.js unchanged.
    const result = renderPageRaster(page, rect, 3, { scale: 0.5 });
    expect(result.scale).toBe(0.5);
    expect(captured.viewport).toEqual({
      scale: 0.5,
      offsetX: -100.25 * 0.5,
      offsetY: -50.5 * 0.5,
    });
    expect(result.canvas.width).toBe(Math.ceil(1000 * 0.5));
    expect(result.canvas.height).toBe(Math.ceil(800 * 0.5));
    expect(effectiveRasterScale(rect, 3)).not.toBeCloseTo(0.5, 9);
  });

  it("clamps the canvas to the caps even when the resolved scale would exceed them", () => {
    const { page, captured } = fakePage(4000, 3000);
    const result = renderPageRaster(page, { x: 0, y: 0, width: 3000, height: 2000 }, 1, {
      scale: 2,
    });
    // The viewport still uses the verbatim scale (no second scale is computed)…
    expect(captured.viewport?.scale).toBe(2);
    // …but the canvas itself can never exceed the caps.
    expect(result.canvas.width).toBeLessThanOrEqual(CROP_RASTER_LIMITS.maxDimension);
    expect(result.canvas.height).toBeLessThanOrEqual(CROP_RASTER_LIMITS.maxDimension);
    expect(result.canvas.width * result.canvas.height).toBeLessThanOrEqual(
      CROP_RASTER_LIMITS.maxPixels,
    );
  });

  it("derives the capped scale itself when no resolved scale is supplied", () => {
    const { page } = fakePage(4000, 3000);
    const rect = { x: 0, y: 0, width: 3000, height: 2000 };
    const result = renderPageRaster(page, rect, 4);
    expect(result.scale).toBeCloseTo(effectiveRasterScale(rect, 4), 12);
    expect(result.canvas.width * result.canvas.height).toBeLessThanOrEqual(
      CROP_RASTER_LIMITS.maxPixels,
    );
  });
});
