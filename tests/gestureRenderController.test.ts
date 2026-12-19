// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GestureRenderController, type GestureRenderHost } from "../src/features/gestureRender";

function harness(): GestureRenderController {
  const host: GestureRenderHost = {
    canvas: document.createElement("canvas"),
    context: {} as CanvasRenderingContext2D,
    dpr: () => 1,
    viewport: () => ({ zoom: 1, panX: 0, panY: 0 }),
    contentKey: () => "page-a:1",
    onSettle: () => undefined,
  };
  return new GestureRenderController(host);
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("gesture render invalidation", () => {
  it("stays inactive after a content change clears a wheel settle", () => {
    const controller = harness();
    controller.begin("wheel");
    expect(controller.isActive).toBe(true);

    // A content change during the idle window drops the raster and the pending
    // settle. The host then draws the items for real and calls afterRedraw.
    controller.invalidate();
    controller.afterRedraw();

    expect(controller.isActive).toBe(false);
    expect(controller.paint()).toBe(false);
    vi.advanceTimersByTime(1000);
    expect(controller.isActive).toBe(false);
  });

  it("reuses a new gesture after invalidation", () => {
    const controller = harness();
    controller.begin("wheel");
    controller.invalidate();
    controller.afterRedraw();

    controller.begin("pointer");
    expect(controller.isActive).toBe(true);
  });
});

describe("gesture render lifecycle signal", () => {
  it("stays in progress through a refresh frame and reports begin and settle edges", () => {
    const context = {
      setTransform: vi.fn(),
      clearRect: vi.fn(),
      drawImage: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      scale: vi.fn(),
      imageSmoothingEnabled: true,
      imageSmoothingQuality: "low",
    } as unknown as CanvasRenderingContext2D;
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context);
    const changes: boolean[] = [];
    const settled = vi.fn();
    const controller = new GestureRenderController({
      canvas: document.createElement("canvas"),
      context,
      dpr: () => 1,
      viewport: () => ({ zoom: 1, panX: 0, panY: 0 }),
      contentKey: () => "page:1",
      onSettle: settled,
      onGestureChange: (active) => changes.push(active),
    });
    controller.begin("pointer");
    expect(controller.isGestureInProgress).toBe(true);
    expect(changes).toEqual([true]);
    expect(controller.paint()).toBe(true);
    vi.advanceTimersByTime(150);
    expect(controller.paint()).toBe(false);
    expect(controller.isActive).toBe(false);
    expect(controller.isGestureInProgress).toBe(true);
    expect(changes).toEqual([true]);
    controller.afterRedraw();
    expect(controller.isActive).toBe(true);
    expect(controller.paint()).toBe(true);
    controller.end("pointer");
    expect(controller.isGestureInProgress).toBe(false);
    expect(changes).toEqual([true, false]);
    expect(settled).toHaveBeenCalledTimes(1);
    getContext.mockRestore();
  });
});

describe("gesture render refresh-frame settle", () => {
  it("notifies settle after a refresh-frame redraw even when no later raster paints", () => {
    const context = {
      setTransform: vi.fn(),
      clearRect: vi.fn(),
      drawImage: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      scale: vi.fn(),
      imageSmoothingEnabled: true,
      imageSmoothingQuality: "low",
    } as unknown as CanvasRenderingContext2D;
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context);
    const settled = vi.fn();
    const controller = new GestureRenderController({
      canvas: document.createElement("canvas"),
      context,
      dpr: () => 1,
      viewport: () => ({ zoom: 1, panX: 0, panY: 0 }),
      contentKey: () => "page:1",
      onSettle: settled,
    });
    controller.begin("pointer");
    expect(controller.paint()).toBe(true);
    vi.advanceTimersByTime(150);
    expect(controller.paint()).toBe(false);
    controller.afterRedraw();
    expect(controller.isActive).toBe(true);
    controller.end("pointer");
    expect(controller.isGestureInProgress).toBe(false);
    expect(settled).toHaveBeenCalledTimes(1);
    getContext.mockRestore();
  });
});
