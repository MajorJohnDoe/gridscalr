// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import type { PDFPageProxy } from "pdfjs-dist";
import { renderSourcePreview } from "../src/features/pageExcerpt/io/preview";

function fakePage(width: number, height: number): PDFPageProxy {
  const viewport = (scale: number) => ({
    width: width * scale,
    height: height * scale,
    scale,
    clone(options: { scale?: number } = {}) {
      return viewport(options.scale ?? scale);
    },
  });
  return {
    getViewport(options: { scale?: number } = {}) {
      return viewport(options.scale ?? 1);
    },
    render() {
      return { promise: Promise.resolve(), cancel: () => undefined };
    },
  } as unknown as PDFPageProxy;
}

describe("page excerpt preview cap", () => {
  it("keeps a hard 2048 px cap for very large pages", async () => {
    for (const [width, height] of [
      [10000, 5000],
      [5000, 12288],
      [100, 50],
    ]) {
      const preview = await renderSourcePreview(fakePage(width, height)).promise;
      expect(preview.canvas.width).toBeLessThanOrEqual(2048);
      expect(preview.canvas.height).toBeLessThanOrEqual(2048);
      expect(preview.canvas.width).toBeGreaterThan(0);
      expect(preview.canvas.height).toBeGreaterThan(0);
      expect(preview.width).toBe(width);
      expect(preview.height).toBe(height);
      if (width > 4000) {
        expect(Math.max(preview.canvas.width, preview.canvas.height)).toBe(2048);
      }
    }
    const small = await renderSourcePreview(fakePage(100, 50)).promise;
    expect(small.canvas.width).toBe(200);
    expect(small.canvas.height).toBe(100);
  });
});
