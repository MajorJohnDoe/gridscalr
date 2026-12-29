// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { pageToScreen } from "../src/canvas/viewport";
import {
  cancelActiveSpaceLinkFlow,
  configureSpaceLinkFlowHost,
  isSpaceLinkFlowActive,
  startSpaceLinkFlow,
} from "../src/features/spaceLinkFlow";
import { t } from "../src/i18n";
import { store } from "../src/state/store";
import { makeCanvasHarness } from "./helpers/canvasPointer";
import {
  cleanupFlowTest,
  flowCandidate,
  flowFixture,
  flowPanel,
  flowSquare,
} from "./helpers/spaceLinkFlow";
import { area } from "./helpers/takeoffWorkspace";

afterEach(() => {
  vi.useRealTimers();
  cleanupFlowTest();
});

function pointOnCanvas(harness: ReturnType<typeof makeCanvasHarness>, x: number, y: number) {
  return pageToScreen(harness.view, { x, y });
}

describe("space link/unlink flow canvas pointer integration", () => {
  it("toggles with mouse clicks while keeping pan/zoom and suppressing double-click and context menu", () => {
    const { project, kitchen, slab, second } = flowFixture();
    const suspend = vi.fn();
    const restore = vi.fn();
    configureSpaceLinkFlowHost({ suspendWorkspace: suspend, restoreWorkspace: restore });
    const harness = makeCanvasHarness({ project, view: { zoom: 1, panX: 0, panY: 0 } });
    document.body.append(harness.canvas);
    store.setSelection({
      layerId: project.layers.find((layer) => layer.kind === "measure")!.id,
      itemId: second.id,
    });
    const ordinarySelection = JSON.stringify(store.ui.selection);
    expect(startSpaceLinkFlow(kitchen.id, "link")).toBe(true);
    expect(suspend).toHaveBeenCalledTimes(1);
    harness.pointer("pointerdown", { clientX: 50, clientY: 50 });
    harness.pointer("pointerup", { clientX: 50, clientY: 50 });
    expect(JSON.stringify(store.ui.selection)).toBe(ordinarySelection);
    expect(flowCandidate(slab.id)!.getAttribute("aria-pressed")).toBe("true");
    expect(
      store.project!.layers.flatMap((layer) => layer.items).find((item) => item.id === slab.id)
        ?.spaceId,
    ).toBeUndefined();

    const dbl = new MouseEvent("dblclick", { bubbles: true, cancelable: true });
    harness.canvas.dispatchEvent(dbl);
    expect(dbl.defaultPrevented).toBe(true);
    const menu = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
    harness.canvas.dispatchEvent(menu);
    expect(menu.defaultPrevented).toBe(true);

    harness.pointer("pointerdown", { clientX: 10, clientY: 10, button: 1 });
    harness.pointer("pointermove", { clientX: 60, clientY: 70, button: 1 });
    harness.pointer("pointerup", { clientX: 60, clientY: 70, button: 1 });
    expect(store.ui.panX).toBe(50);
    expect(store.ui.panY).toBe(60);
    expect(flowCandidate(slab.id)!.getAttribute("aria-pressed")).toBe("true");
    expect(flowCandidate(second.id)!.getAttribute("aria-pressed")).toBe("false");

    const zoomBefore = store.ui.zoom;
    harness.wheel({ clientX: 200, clientY: 200, deltaY: -120, ctrlKey: true });
    expect(store.ui.zoom).toBeGreaterThan(zoomBefore);
    expect(flowCandidate(slab.id)!.getAttribute("aria-pressed")).toBe("true");

    cancelActiveSpaceLinkFlow();
    expect(restore).toHaveBeenCalledWith({
      cancelled: true,
      spaceId: kitchen.id,
      mode: "link",
    });
    expect(isSpaceLinkFlowActive()).toBe(false);
  });

  it("treats one touch as a release tap and cancels the tap on movement or a second finger", () => {
    const { project, kitchen, slab, second } = flowFixture("project_flow_touch");
    const harness = makeCanvasHarness({ project, view: { zoom: 1, panX: 0, panY: 0 } });
    document.body.append(harness.canvas);
    store.setSelection({
      layerId: project.layers.find((layer) => layer.kind === "measure")!.id,
      itemId: second.id,
    });
    const ordinarySelection = JSON.stringify(store.ui.selection);
    expect(startSpaceLinkFlow(kitchen.id, "link")).toBe(true);
    const slabPoint = pointOnCanvas(harness, 50, 50);
    const openMenu = harness.host.openContextMenu as ReturnType<typeof vi.fn>;
    const selectedCount = (count: number) =>
      flowPanel().querySelector(".space-link-flow-live")?.textContent ===
      t("spaceLinkFlow.selectedCount", { count });

    vi.useFakeTimers();
    harness.pointer("pointerdown", {
      pointerId: 1,
      pointerType: "touch",
      clientX: slabPoint.x,
      clientY: slabPoint.y,
    });
    vi.advanceTimersByTime(700);
    expect(flowCandidate(slab.id)!.getAttribute("aria-pressed")).toBe("false");
    expect(harness.controller.longPressFired).toBe(false);
    expect(openMenu).not.toHaveBeenCalled();
    harness.pointer("pointerup", {
      pointerId: 1,
      pointerType: "touch",
      clientX: slabPoint.x,
      clientY: slabPoint.y,
    });
    expect(harness.controller.longPressFired).toBe(false);
    expect(flowCandidate(slab.id)!.getAttribute("aria-pressed")).toBe("true");
    expect(selectedCount(1)).toBe(true);
    expect(JSON.stringify(store.ui.selection)).toBe(ordinarySelection);

    harness.pointer("pointerdown", {
      pointerId: 2,
      pointerType: "touch",
      clientX: slabPoint.x,
      clientY: slabPoint.y,
    });
    harness.pointer("pointerup", {
      pointerId: 2,
      pointerType: "touch",
      clientX: slabPoint.x,
      clientY: slabPoint.y,
    });
    expect(flowCandidate(slab.id)!.getAttribute("aria-pressed")).toBe("false");
    expect(selectedCount(0)).toBe(true);

    harness.pointer("pointerdown", {
      pointerId: 3,
      pointerType: "touch",
      clientX: slabPoint.x,
      clientY: slabPoint.y,
    });
    harness.pointer("pointermove", {
      pointerId: 3,
      pointerType: "touch",
      clientX: slabPoint.x + 12,
      clientY: slabPoint.y,
    });
    harness.pointer("pointerup", {
      pointerId: 3,
      pointerType: "touch",
      clientX: slabPoint.x + 12,
      clientY: slabPoint.y,
    });
    expect(flowCandidate(slab.id)!.getAttribute("aria-pressed")).toBe("false");
    expect(store.ui.panX).toBe(0);

    harness.pointer("pointerdown", {
      pointerId: 4,
      pointerType: "touch",
      clientX: slabPoint.x,
      clientY: slabPoint.y,
    });
    harness.pointer("pointermove", {
      pointerId: 4,
      pointerType: "touch",
      clientX: slabPoint.x + 4,
      clientY: slabPoint.y + 4,
    });
    harness.pointer("pointerup", {
      pointerId: 4,
      pointerType: "touch",
      clientX: slabPoint.x + 4,
      clientY: slabPoint.y + 4,
    });
    expect(flowCandidate(slab.id)!.getAttribute("aria-pressed")).toBe("true");
    expect(selectedCount(1)).toBe(true);
    expect(JSON.stringify(store.ui.selection)).toBe(ordinarySelection);

    cancelActiveSpaceLinkFlow();
  });

  it("keeps selection and notice unchanged during two-finger pan and pinch over measurements", () => {
    const { project, kitchen, slab, second } = flowFixture("project_flow_gesture");
    const harness = makeCanvasHarness({ project, view: { zoom: 1, panX: 0, panY: 0 } });
    document.body.append(harness.canvas);
    expect(startSpaceLinkFlow(kitchen.id, "link")).toBe(true);
    const first = pointOnCanvas(harness, 50, 50);
    const secondPoint = pointOnCanvas(harness, 200, 50);
    const selectionBefore = JSON.stringify(store.ui.selection);
    const liveBefore = flowPanel().querySelector(".space-link-flow-live")?.textContent;

    harness.pointer("pointerdown", {
      pointerId: 10,
      pointerType: "touch",
      clientX: first.x,
      clientY: first.y,
    });
    harness.pointer("pointerdown", {
      pointerId: 11,
      pointerType: "touch",
      clientX: secondPoint.x,
      clientY: secondPoint.y,
    });
    harness.pointer("pointermove", {
      pointerId: 10,
      pointerType: "touch",
      clientX: first.x + 30,
      clientY: first.y + 10,
    });
    harness.pointer("pointermove", {
      pointerId: 11,
      pointerType: "touch",
      clientX: secondPoint.x + 30,
      clientY: secondPoint.y + 10,
    });
    harness.pointer("pointerup", {
      pointerId: 10,
      pointerType: "touch",
      clientX: first.x + 30,
      clientY: first.y + 10,
    });
    harness.pointer("pointerup", {
      pointerId: 11,
      pointerType: "touch",
      clientX: secondPoint.x + 30,
      clientY: secondPoint.y + 10,
    });
    expect(store.ui.panX).not.toBe(0);
    expect(flowCandidate(slab.id)!.getAttribute("aria-pressed")).toBe("false");
    expect(flowCandidate(second.id)!.getAttribute("aria-pressed")).toBe("false");
    expect(selectedCount(0)).toBe(true);
    expect(flowPanel().querySelector(".space-link-flow-live")?.textContent).toBe(liveBefore);
    expect(JSON.stringify(store.ui.selection)).toBe(selectionBefore);

    const zoomBefore = store.ui.zoom;
    harness.pointer("pointerdown", {
      pointerId: 12,
      pointerType: "touch",
      clientX: first.x,
      clientY: first.y,
    });
    harness.pointer("pointerdown", {
      pointerId: 13,
      pointerType: "touch",
      clientX: secondPoint.x,
      clientY: secondPoint.y,
    });
    harness.pointer("pointermove", {
      pointerId: 12,
      pointerType: "touch",
      clientX: first.x - 20,
      clientY: first.y,
    });
    harness.pointer("pointermove", {
      pointerId: 13,
      pointerType: "touch",
      clientX: secondPoint.x + 20,
      clientY: secondPoint.y,
    });
    harness.pointer("pointerup", {
      pointerId: 12,
      pointerType: "touch",
      clientX: first.x - 20,
      clientY: first.y,
    });
    harness.pointer("pointerup", {
      pointerId: 13,
      pointerType: "touch",
      clientX: secondPoint.x + 20,
      clientY: secondPoint.y,
    });
    expect(store.ui.zoom).toBeGreaterThan(zoomBefore);
    expect(flowCandidate(slab.id)!.getAttribute("aria-pressed")).toBe("false");
    expect(flowCandidate(second.id)!.getAttribute("aria-pressed")).toBe("false");
    expect(selectedCount(0)).toBe(true);
    expect(flowPanel().querySelector(".space-link-flow-live")?.textContent).toBe(liveBefore);
    expect(JSON.stringify(store.ui.selection)).toBe(selectionBefore);

    cancelActiveSpaceLinkFlow();

    function selectedCount(count: number): boolean {
      return (
        flowPanel().querySelector(".space-link-flow-live")?.textContent ===
        t("spaceLinkFlow.selectedCount", { count })
      );
    }
  });

  it("ignores clicks on non-area measurements and reports the empty area notice", () => {
    const { project, kitchen, slab } = flowFixture("project_flow_not_area");
    area(project, "item_line", {
      label: "Line",
      kind: "length",
      points: [
        { x: 500, y: 500 },
        { x: 600, y: 500 },
      ],
    });
    const harness = makeCanvasHarness({ project, view: { zoom: 1, panX: 0, panY: 0 } });
    document.body.append(harness.canvas);
    expect(startSpaceLinkFlow(kitchen.id, "link")).toBe(true);
    const slabPoint = pointOnCanvas(harness, 50, 50);
    harness.pointer("pointerdown", { clientX: slabPoint.x, clientY: slabPoint.y });
    harness.pointer("pointerup", { clientX: slabPoint.x, clientY: slabPoint.y });
    expect(flowCandidate(slab.id)!.getAttribute("aria-pressed")).toBe("true");
    const linePoint = pointOnCanvas(harness, 550, 500);
    harness.pointer("pointerdown", { clientX: linePoint.x, clientY: linePoint.y });
    harness.pointer("pointerup", { clientX: linePoint.x, clientY: linePoint.y });
    expect(flowPanel().querySelector(".space-link-flow-live")?.textContent).toBe(
      t("spaces.problem.notArea"),
    );
    expect(flowCandidate(slab.id)!.getAttribute("aria-pressed")).toBe("true");
    expect(flowSquare(0)).toHaveLength(4);
    cancelActiveSpaceLinkFlow();
  });
});
