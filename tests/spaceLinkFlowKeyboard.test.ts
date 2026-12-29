// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { pageToScreen } from "../src/canvas/viewport";
import { mountDialog } from "../src/features/dialogHost";
import {
  configureSpaceLinkFlowHost,
  disposeSpaceLinkFlow,
  isSpaceLinkFlowActive,
  registerSpaceLinkFlowCanvas,
  startSpaceLinkFlow,
} from "../src/features/spaceLinkFlow";
import { THEME_CHANGED_EVENT } from "../src/theme/theme";
import { registerTransientOverlay } from "../src/features/transientOverlay";
import {
  openTakeoffWorkspace,
  type TakeoffWorkspaceController,
} from "../src/features/takeoffWorkspace";
import { t } from "../src/i18n";
import type { Project } from "../src/model/types";
import { store } from "../src/state/store";
import { makeCanvasHarness } from "./helpers/canvasPointer";
import { area, makeWorkspaceProject, mountWorkspace, room } from "./helpers/takeoffWorkspace";

let mounted: TakeoffWorkspaceController | null = null;
let host: HTMLElement | null = null;

function fixture(id = "project_flow_keys") {
  const project = makeWorkspaceProject(id);
  project.spaces = [];
  project.layers.forEach((layer) => {
    layer.items = [];
  });
  const kitchen = room(project, "space_kitchen", "Kitchen");
  const slab = area(project, "item_slab", { label: "Slab" });
  const second = area(project, "item_second", {
    label: "Second",
    points: [
      { x: 150, y: 0 },
      { x: 250, y: 0 },
      { x: 250, y: 100 },
      { x: 150, y: 100 },
    ],
  });
  return { project, kitchen, slab, second };
}

function mountSpaces(project: Project) {
  store.setProject(project, null);
  const workspace = mountWorkspace();
  host = workspace.host;
  mounted = workspace.controller;
  expect(openTakeoffWorkspace({ view: "spaces" })).toBe(true);
}

function panel(): HTMLElement {
  const node = document.querySelector<HTMLElement>(".space-link-flow-panel");
  if (!node) throw new Error("flow panel is not open");
  return node;
}

function candidate(id: string): HTMLButtonElement {
  return panel().querySelector<HTMLButtonElement>(`[data-space-link-candidate="${id}"]`)!;
}

function rowLink(spaceId: string): HTMLButtonElement {
  return document.querySelector<HTMLButtonElement>(
    `[data-space-id="${spaceId}"] .space-link-action`,
  )!;
}

function press(target: EventTarget, init: KeyboardEventInit): KeyboardEvent {
  const event = new KeyboardEvent("keydown", {
    bubbles: true,
    cancelable: true,
    ...init,
  });
  target.dispatchEvent(event);
  return event;
}

afterEach(() => {
  disposeSpaceLinkFlow();
  configureSpaceLinkFlowHost({});
  mounted?.dispose();
  mounted = null;
  host = null;
  store.setReadOnly(false);
  store.closeProject();
  document.body.classList.remove("space-link-flow-active");
  for (const child of [...document.body.children]) {
    if (child.classList.contains("toast-stack")) child.replaceChildren();
    else child.remove();
  }
});

describe("space link/unlink flow keyboard ownership and tools", () => {
  it("yields to transient menus, dialogs, modals and editable targets before owning Escape", () => {
    const { project, kitchen } = fixture();
    mountSpaces(project);
    rowLink(kitchen.id).click();

    const menuRoot = document.createElement("div");
    menuRoot.className = "menu-root";
    const menuItem = document.createElement("button");
    menuItem.type = "button";
    menuRoot.append(menuItem);
    document.body.append(menuRoot);
    menuItem.focus();
    let closedMenu = 0;
    const handle = registerTransientOverlay(menuRoot, () => {
      closedMenu += 1;
      handle.unregister();
      menuRoot.remove();
    });
    const arrow = press(menuItem, { key: "ArrowDown" });
    expect(arrow.defaultPrevented).toBe(false);
    const menuEscape = press(menuItem, { key: "Escape" });
    expect(menuEscape.defaultPrevented).toBe(true);
    expect(closedMenu).toBe(1);
    expect(document.querySelector(".menu-root")).toBeNull();
    expect(isSpaceLinkFlowActive()).toBe(true);
    expect(panel()).toBeTruthy();

    const input = document.createElement("input");
    document.body.append(input);
    input.focus();
    const typed = press(input, { key: "a" });
    expect(typed.defaultPrevented).toBe(false);
    const inputEscape = press(input, { key: "Escape" });
    expect(inputEscape.defaultPrevented).toBe(false);
    expect(isSpaceLinkFlowActive()).toBe(true);
    input.remove();

    const composing = new KeyboardEvent("keydown", {
      key: "a",
      bubbles: true,
      cancelable: true,
      isComposing: true,
    });
    window.dispatchEvent(composing);
    expect(composing.defaultPrevented).toBe(false);
    expect(isSpaceLinkFlowActive()).toBe(true);

    const layer = document.createElement("div");
    layer.className = "dialog-layer";
    const dialog = document.createElement("div");
    dialog.className = "dlg";
    dialog.tabIndex = -1;
    const inside = document.createElement("button");
    inside.type = "button";
    dialog.append(inside);
    layer.append(dialog);
    document.body.append(layer);
    let closedDialog = 0;
    mountDialog({ layer, modal: dialog, dragHandle: dialog }, () => {
      closedDialog += 1;
    });
    inside.focus();
    press(inside, { key: "Escape" });
    expect(closedDialog).toBe(1);
    expect(isSpaceLinkFlowActive()).toBe(true);

    const layerOutside = document.createElement("div");
    layerOutside.className = "dialog-layer";
    const dialogOutside = document.createElement("div");
    dialogOutside.className = "dlg";
    dialogOutside.tabIndex = -1;
    const insideOutside = document.createElement("button");
    insideOutside.type = "button";
    dialogOutside.append(insideOutside);
    layerOutside.append(dialogOutside);
    document.body.append(layerOutside);
    let closedOutside = 0;
    mountDialog({ layer: layerOutside, modal: dialogOutside, dragHandle: dialogOutside }, () => {
      closedOutside += 1;
    });
    panel().focus();
    press(panel(), { key: "Escape" });
    expect(closedOutside).toBe(1);
    expect(isSpaceLinkFlowActive()).toBe(true);

    const modal = document.createElement("div");
    modal.setAttribute("aria-modal", "true");
    document.body.append(modal);
    const modalKey = press(window, { key: "a" });
    expect(modalKey.defaultPrevented).toBe(false);
    const modalEscape = press(window, { key: "Escape" });
    expect(modalEscape.defaultPrevented).toBe(false);
    expect(isSpaceLinkFlowActive()).toBe(true);
    modal.remove();

    press(window, { key: "Escape" });
    expect(isSpaceLinkFlowActive()).toBe(false);
    expect(panelOrNull()).toBeNull();
    expect(host!.hidden).toBe(false);
  });

  it("blocks app shortcuts inside the panel while keeping navigation, Tab and activation", () => {
    const { project, kitchen, slab } = fixture();
    mountSpaces(project);
    rowLink(kitchen.id).click();
    const root = panel();
    root.focus();
    const before = {
      revision: store.revision,
      json: JSON.stringify(store.project),
      selection: JSON.stringify(store.ui.selection),
    };
    const blocked: KeyboardEventInit[] = [
      { key: "n", ctrlKey: true, code: "KeyN" },
      { key: "o", ctrlKey: true, code: "KeyO" },
      { key: "x", ctrlKey: true, code: "KeyX" },
      { key: "d", ctrlKey: true, code: "KeyD" },
      { key: "e", ctrlKey: true, code: "KeyE" },
      { key: "w", ctrlKey: true, altKey: true, code: "KeyW" },
      { key: "f", ctrlKey: true, shiftKey: true, code: "KeyF" },
    ];
    for (const init of blocked) {
      const event = press(root, init);
      expect(event.defaultPrevented, `blocked ${init.key}`).toBe(true);
      expect(isSpaceLinkFlowActive()).toBe(true);
      expect(panel()).toBe(root);
      expect(host!.hidden).toBe(true);
      expect(store.ui.activeTool).toBe("select");
      expect(store.revision).toBe(before.revision);
      expect(JSON.stringify(store.project)).toBe(before.json);
      expect(JSON.stringify(store.ui.selection)).toBe(before.selection);
    }
    const allowed: KeyboardEventInit[] = [
      { key: "z", ctrlKey: true, code: "KeyZ" },
      { key: "z", ctrlKey: true, shiftKey: true, code: "KeyZ" },
      { key: "y", ctrlKey: true, code: "KeyY" },
      { key: "=", ctrlKey: true, code: "Equal" },
      { key: "-", ctrlKey: true, code: "Minus" },
      { key: "0", ctrlKey: true, code: "Digit0" },
      { key: "1", ctrlKey: true, code: "Digit1" },
      { key: "s", ctrlKey: true, code: "KeyS" },
    ];
    for (const init of allowed) {
      const event = press(root, init);
      expect(event.defaultPrevented, `allowed ${init.key}`).toBe(false);
      expect(isSpaceLinkFlowActive()).toBe(true);
    }
    const candidateButton = candidate(slab.id);
    candidateButton.focus();
    for (const init of [
      { key: "Tab", code: "Tab" },
      { key: "Tab", code: "Tab", shiftKey: true },
      { key: "Enter", code: "Enter" },
      { key: " ", code: "Space" },
    ]) {
      expect(press(candidateButton, init).defaultPrevented).toBe(false);
    }
    expect(press(candidateButton, { key: "ArrowDown", code: "ArrowDown" }).defaultPrevented).toBe(
      true,
    );
    expect(document.activeElement).toBe(candidate("item_second"));
    candidate(slab.id).focus();
    candidateButton.click();
  });

  it("locks the tool rail with a notice and restores the previous tool on cancel and confirm", () => {
    const { project, kitchen, slab } = fixture();
    mountSpaces(project);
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
    rowLink(kitchen.id).click();
    expect(panButton.getAttribute("aria-disabled")).toBe("true");
    expect(areaButton.getAttribute("aria-disabled")).toBe("true");

    const down = new PointerEvent("pointerdown", { bubbles: true, cancelable: true });
    panButton.dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true);
    expect(store.ui.activeTool).toBe("select");
    expect(panel().querySelector(".space-link-flow-live")?.textContent).toBe(
      t("spaceLinkFlow.notice.toolLocked"),
    );
    areaButton.click();
    expect(store.ui.activeTool).toBe("select");
    expect(project.layers.length).toBe(layersBefore);
    expect(store.ui.leftTab).toBe(leftTabBefore);

    store.setTool("pan");
    expect(store.ui.activeTool).toBe("select");
    expect(panel().querySelector(".space-link-flow-live")?.textContent).toBe(
      t("spaceLinkFlow.notice.toolLocked"),
    );
    press(window, { key: "Escape" });
    expect(isSpaceLinkFlowActive()).toBe(false);
    expect(store.ui.activeTool).toBe("area");
    expect(panButton.hasAttribute("aria-disabled")).toBe(false);
    expect(areaButton.hasAttribute("aria-disabled")).toBe(false);

    rowLink(kitchen.id).click();
    candidate(slab.id).click();
    panel().querySelector<HTMLButtonElement>(".space-link-flow-confirm")!.click();
    expect(isSpaceLinkFlowActive()).toBe(false);
    expect(store.ui.activeTool).toBe("area");
    expect(host!.hidden).toBe(false);
  });

  it("invalidates canvas overlays on theme, resize and page changes while active", () => {
    const { project, kitchen } = fixture();
    mountSpaces(project);
    rowLink(kitchen.id).click();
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
    const { project, kitchen, slab } = fixture();
    const suspend = vi.fn();
    const restore = vi.fn();
    configureSpaceLinkFlowHost({ suspendWorkspace: suspend, restoreWorkspace: restore });
    const harness = makeCanvasHarness({ project, view: { zoom: 1, panX: 0, panY: 0 } });
    document.body.append(harness.canvas);
    store.setTool("area");
    store.setSelection(null);
    expect(startSpaceLinkFlow(kitchen.id, "link")).toBe(true);
    expect(suspend).toHaveBeenCalledTimes(1);

    const spaceKey = press(window, { key: " ", code: "Space" });
    expect(spaceKey.defaultPrevented).toBe(false);
    harness.controller.setSpaceDown(true);
    harness.pointer("pointerdown", { clientX: 100, clientY: 100 });
    harness.pointer("pointermove", { clientX: 140, clientY: 130 });
    harness.pointer("pointerup", { clientX: 140, clientY: 130 });
    harness.controller.setSpaceDown(false);
    expect(store.ui.panX).toBe(40);
    expect(store.ui.panY).toBe(30);
    expect(candidate(slab.id).getAttribute("aria-pressed")).toBe("false");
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
    expect(candidate(slab.id).getAttribute("aria-pressed")).toBe("true");
    expect(store.ui.selection).toEqual([]);

    press(window, { key: "Escape" });
    expect(restore).toHaveBeenCalledWith({ cancelled: true, spaceId: kitchen.id, mode: "link" });
    expect(store.ui.activeTool).toBe("area");
  });
});

function panelOrNull(): HTMLElement | null {
  return document.querySelector<HTMLElement>(".space-link-flow-panel");
}
