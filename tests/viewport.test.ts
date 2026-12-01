import { describe, expect, it } from "vitest";
import {
  clampZoom,
  fitPageViewport,
  pageToScreen,
  screenToPage,
  syncViewport,
  viewForGesture,
  viewportCenter,
  zoomAt,
  MAX_ZOOM,
  MIN_ZOOM,
  type Viewport,
} from "../src/canvas/viewport";

const view: Viewport = { page: 2, zoom: 1.5, panX: 40, panY: -20 };

describe("viewport transforms", () => {
  it("round-trips page and screen coordinates", () => {
    const page = { x: 123.25, y: 456.75 };
    const screen = pageToScreen(view, page);
    expect(screenToPage(view, screen)).toEqual(page);
  });

  it("keeps the page point under the cursor fixed while zooming", () => {
    const cursor = { x: 300, y: 200 };
    const before = screenToPage(view, cursor);
    const next = zoomAt(view, cursor, 1.25);
    const after = screenToPage(next, cursor);
    expect(after.x).toBeCloseTo(before.x, 6);
    expect(after.y).toBeCloseTo(before.y, 6);
    expect(next.zoom).toBeCloseTo(1.875);
    expect(next.page).toBe(view.page);
  });

  it("keeps an off-centre anchor stable across repeated zoom cycles", () => {
    const cursor = { x: 73, y: 521 };
    const anchor = screenToPage(view, cursor);
    let current = view;
    for (let index = 0; index < 500; index += 1) {
      current = zoomAt(current, cursor, 1.1);
      current = zoomAt(current, cursor, 1 / 1.1);
    }
    expect(current.zoom).toBeCloseTo(view.zoom, 12);
    expect(current.panX).toBeCloseTo(view.panX, 9);
    expect(current.panY).toBeCloseTo(view.panY, 9);
    expect(screenToPage(current, cursor).x).toBeCloseTo(anchor.x, 9);
    expect(screenToPage(current, cursor).y).toBeCloseTo(anchor.y, 9);
  });

  it("keeps the pinch anchor under the moving midpoint", () => {
    const anchor = screenToPage(view, { x: 200, y: 150 });
    const next = viewForGesture(view, anchor, { x: 260, y: 180 }, 2.25);
    expect(next.zoom).toBeCloseTo(2.25);
    expect(pageToScreen(next, anchor)).toEqual({ x: 260, y: 180 });
    expect(next.page).toBe(view.page);
  });

  it("clamps pinch zoom while preserving the anchor", () => {
    const anchor = screenToPage(view, { x: 100, y: 100 });
    const next = viewForGesture(view, anchor, { x: 100, y: 100 }, 1000);
    expect(next.zoom).toBe(MAX_ZOOM);
    expect(pageToScreen(next, anchor).x).toBeCloseTo(100);
    expect(pageToScreen(next, anchor).y).toBeCloseTo(100);
  });

  it("clamps zoom to the supported range", () => {
    expect(clampZoom(0)).toBe(MIN_ZOOM);
    expect(clampZoom(999)).toBe(MAX_ZOOM);
    expect(clampZoom(Number.NaN)).toBe(1);
  });

  it("preserves the cursor anchor at both zoom limits", () => {
    const cursor = { x: 23, y: 87 };
    const minimum = zoomAt(view, cursor, 0.0001);
    const maximum = zoomAt(view, cursor, 1000);
    expect(minimum.zoom).toBe(MIN_ZOOM);
    expect(maximum.zoom).toBe(MAX_ZOOM);
    for (const next of [minimum, maximum]) {
      expect(screenToPage(next, cursor).x).toBeCloseTo(screenToPage(view, cursor).x, 9);
      expect(screenToPage(next, cursor).y).toBeCloseTo(screenToPage(view, cursor).y, 9);
    }
  });

  it("fits a landscape page inside a portrait viewport", () => {
    const fitted = fitPageViewport({ width: 1000, height: 500 }, 800, 1000);
    expect(fitted.zoom).toBeCloseTo((800 - 84) / 1000);
    expect(fitted.panX).toBeCloseTo(42);
    expect(fitted.panY).toBeCloseTo((1000 - 500 * fitted.zoom) / 2);
  });

  it("fits safely when the viewport is smaller than the normal padding", () => {
    const fitted = fitPageViewport({ width: 100, height: 50 }, 40, 30);
    expect(fitted.zoom).toBeGreaterThanOrEqual(MIN_ZOOM);
    expect(fitted.zoom).toBeLessThanOrEqual(MAX_ZOOM);
    expect(Number.isFinite(fitted.panX)).toBe(true);
    expect(Number.isFinite(fitted.panY)).toBe(true);
    expect(fitted.panX).toBeCloseTo((40 - 100 * fitted.zoom) / 2);
    expect(fitted.panY).toBeCloseTo((30 - 50 * fitted.zoom) / 2);
  });

  it("copies pan and zoom when the target has the same size", () => {
    const synced = syncViewport(view, { width: 900, height: 600 }, { width: 900, height: 600 });
    expect(synced).toEqual(view);
  });

  it("centres the same page point when the target pane has another size", () => {
    const sourceSize = { width: 900, height: 600 };
    const targetSize = { width: 450, height: 600 };
    const synced = syncViewport(view, sourceSize, targetSize);
    const sourceCenter = viewportCenter(view, sourceSize.width, sourceSize.height);
    const targetCenter = viewportCenter(synced, targetSize.width, targetSize.height);
    expect(targetCenter.x).toBeCloseTo(sourceCenter.x, 6);
    expect(targetCenter.y).toBeCloseTo(sourceCenter.y, 6);
    expect(synced.zoom).toBe(view.zoom);
    expect(synced.page).toBe(view.page);
  });
});
