// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { pageToScreen } from "../src/canvas/viewport";
import {
  configureSpaceLinkFlowHost,
  registerSpaceLinkFlowCanvas,
  startSpaceLinkFlow,
} from "../src/features/spaceLinkFlow";
import { THEME_CHANGED_EVENT } from "../src/theme/theme";
import { t } from "../src/i18n";
import { store } from "../src/state/store";
import { makeCanvasHarness } from "./helpers/canvasPointer";
import {
  cleanupFlowTest,
  clickFlowCandidate,
  flowCandidate,
  flowFixture,
  flowPanel,
  flowRowAction,
  mountFlowSpaces,
  pressFlowKey,
} from "./helpers/spaceLinkFlow";

afterEach(() => {
  cleanupFlowTest();
});

describe("space link/unlink flow tool lock and navigation", () => {
  it("locks the tool rail with a notice and restores the previous tool on cancel and confirm", () => {
    const { project, kitchen, slab } = flowFixture("project_flow_tools");
    const { host } = mountFlowSpaces(project);
    const rail = document.createElement("aside");
    rail.className = "tool-rail";
    const panButton = document.createElement("button");
    panButton.className = "tool-btn";
    panButton.dataset.tool = "pan";
    const areaButton = document.createElement("button");
    areaButton.className = "tool-btn";
    areaButton.dataset.tool = "area";
    rail.append(panButton, areaButton);
    document.body.append(rail);
    store.setTool("area");
    const layersBefore = project.layers.length;
    const leftTabBefore = store.ui.leftTab;
    flowRowAction(kitchen.id, "link").click();
    expect(panButton.getAttribute("aria-disabled")).toBe("true");
    expect(areaButton.getAttribute("aria-disabled")).toBe("true");

    const down = new PointerEvent("pointerdown", { bubbles: true, cancelable: true });
    panButton.dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true);
    expect(store.ui.activeTool).toBe("select");
    expect(flowPanel().querySelector(".space-link-flow-live")?.textContent).toBe(
      t("spaceLinkFlow.notice.toolLocked"),
    );
    areaButton.click();
    expect(store.ui.activeTool).toBe("select");
    expect(project.layers.length).toBe(layersBefore);
    expect(store.ui.leftTab).toBe(leftTabBefore);

    store.setTool("pan");
    expect(store.ui.activeTool).toBe("select");
    expect(flowPanel().querySelector(".space-link-flow-live")?.textContent).toBe(
      t("spaceLinkFlow.notice.toolLocked"),
    );
    pressFlowKey(window, { key: "Escape" });
    expect(store.ui.activeTool).toBe("area");
    expect(panButton.hasAttribute("aria-disabled")).toBe(false);
    expect(areaButton.hasAttribute("aria-disabled")).toBe(false);

    flowRowAction(kitchen.id, "link").click();
    clickFlowCandidate(slab.id);
    flowPanel().querySelector<HTMLButtonElement>(".space-link-flow-confirm")!.click();
    expect(store.ui.activeTool).toBe("area");
    expect(host.hidden).toBe(false);
  });

  it("invalidates canvas overlays on theme, resize and page changes while active", () => {
    const { project, kitchen } = flowFixture("project_flow_overlay");
    mountFlowSpaces(project);
    flowRowAction(kitchen.id, "link").click();
    const redraw = vi.fn();
    const unregister = registerSpaceLinkFlowCanvas(redraw);
    redraw.mockClear();
    window.dispatchEvent(new CustomEvent(THEME_CHANGED_EVENT, { detail: "light-green" }));
    expect(redraw).toHaveBeenCalledTimes(1);
    window.dispatchEvent(new Event("resize"));
    expect(redraw).toHaveBeenCalledTimes(2);
    store.setPage(2);
    expect(redraw.mock.calls.length).toBeGreaterThanOrEqual(3);
    unregister();
  });

  it("keeps Space-drag, middle-drag and wheel navigation while the flow stays active", () => {
    const { project, kitchen, slab } = flowFixture("project_flow_navigation");
    const suspend = vi.fn();
    const restore = vi.fn();
    configureSpaceLinkFlowHost({ suspendWorkspace: suspend, restoreWorkspace: restore });
    const harness = makeCanvasHarness({ project, view: { zoom: 1, panX: 0, panY: 0 } });
    document.body.append(harness.canvas);
    store.setTool("area");
    store.setSelection(null);
    expect(startSpaceLinkFlow(kitchen.id, "link")).toBe(true);
    expect(suspend).toHaveBeenCalledTimes(1);

    const spaceKey = pressFlowKey(window, { key: " ", code: "Space" });
    expect(spaceKey.defaultPrevented).toBe(false);
    harness.controller.setSpaceDown(true);
    harness.pointer("pointerdown", { clientX: 100, clientY: 100 });
    harness.pointer("pointermove", { clientX: 140, clientY: 130 });
    harness.pointer("pointerup", { clientX: 140, clientY: 130 });
    harness.controller.setSpaceDown(false);
    expect(store.ui.panX).toBe(40);
    expect(store.ui.panY).toBe(30);
    expect(flowCandidate(slab.id)!.getAttribute("aria-pressed")).toBe("false");
    harness.setView({
      page: 1,
      zoom: store.ui.zoom,
      panX: store.ui.panX,
      panY: store.ui.panY,
    });

    const panBefore = store.ui.panX;
    harness.pointer("pointerdown", { clientX: 100, clientY: 100, button: 1 });
    harness.pointer("pointermove", { clientX: 125, clientY: 100, button: 1 });
    harness.pointer("pointerup", { clientX: 125, clientY: 100, button: 1 });
    expect(store.ui.panX).toBe(panBefore + 25);
    harness.setView({
      page: 1,
      zoom: store.ui.zoom,
      panX: store.ui.panX,
      panY: store.ui.panY,
    });

    const zoomBefore = store.ui.zoom;
    harness.wheel({ clientX: 200, clientY: 200, deltaY: -120, ctrlKey: true });
    expect(store.ui.zoom).toBeGreaterThan(zoomBefore);

    const target = pageToScreen(harness.view, { x: 50, y: 50 });
    harness.pointer("pointerdown", { clientX: target.x, clientY: target.y });
    harness.pointer("pointerup", { clientX: target.x, clientY: target.y });
    expect(flowCandidate(slab.id)!.getAttribute("aria-pressed")).toBe("true");
    expect(store.ui.selection).toEqual([]);

    pressFlowKey(window, { key: "Escape" });
    expect(restore).toHaveBeenCalledWith({
      cancelled: true,
      spaceId: kitchen.id,
      mode: "link",
    });
    expect(store.ui.activeTool).toBe("area");
  });
});
