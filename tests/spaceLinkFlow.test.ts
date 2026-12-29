// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cancelActiveSpaceLinkFlow,
  configureSpaceLinkFlowHost,
  disposeSpaceLinkFlow,
  isSpaceLinkFlowActive,
  spaceLinkFlowCanvasClick,
  startSpaceLinkFlow,
} from "../src/features/spaceLinkFlow";
import {
  openTakeoffWorkspace,
  type TakeoffWorkspaceController,
} from "../src/features/takeoffWorkspace";
import { t } from "../src/i18n";
import { formatNumber } from "../src/i18n/format";
import { addLayer, removeItem, setLayerVisibleOnPage } from "../src/model/layers";
import type { Project } from "../src/model/types";
import { store } from "../src/state/store";
import { pageIdFor } from "./helpers/pages";
import { makeCanvasHarness } from "./helpers/canvasPointer";
import {
  area,
  key,
  makeWorkspaceProject,
  mountWorkspace,
  room,
  toasts,
} from "./helpers/takeoffWorkspace";

let mounted: TakeoffWorkspaceController | null = null;
let host: HTMLElement | null = null;

function fixture(id = "project_flow") {
  const project = makeWorkspaceProject(id);
  project.spaces = [];
  project.layers.forEach((layer) => {
    layer.items = [];
  });
  const kitchen = room(project, "space_kitchen", "Kitchen");
  const hall = room(project, "space_hall", "Hall");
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
  return { project, kitchen, hall, slab, second };
}

function mountSpaces(project: Project, focusId?: string) {
  store.setProject(project, null);
  const workspace = mountWorkspace();
  host = workspace.host;
  mounted = workspace.controller;
  expect(openTakeoffWorkspace({ view: "spaces", ...(focusId ? { focusId } : {}) })).toBe(true);
  return workspace;
}

function panel(): HTMLElement {
  const node = document.querySelector<HTMLElement>(".space-link-flow-panel");
  if (!node) throw new Error("flow panel is not open");
  return node;
}

function candidate(id: string): HTMLButtonElement | null {
  return panel().querySelector<HTMLButtonElement>(`[data-space-link-candidate="${id}"]`);
}

function clickCandidate(id: string): void {
  const button = candidate(id)!;
  button.focus();
  button.click();
}

function confirm(): void {
  panel().querySelector<HTMLButtonElement>(".space-link-flow-confirm")!.click();
}

function cancel(): void {
  panel().querySelector<HTMLButtonElement>(".space-link-flow-cancel")!.click();
}

function rowLink(spaceId: string, mode: "link" | "unlink"): HTMLButtonElement {
  return document.querySelector<HTMLButtonElement>(
    `[data-space-id="${spaceId}"] ${mode === "link" ? ".space-link-action" : ".space-unlink-action"}`,
  )!;
}

function square(x: number) {
  return [
    { x, y: 0 },
    { x: x + 100, y: 0 },
    { x: x + 100, y: 100 },
    { x, y: 100 },
  ];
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

describe("drawing-side space link/unlink flow", () => {
  it("opens a movable panel from the Utrymmen row, handles selection, drag/clamp and cancels with focus restored", () => {
    const { project, kitchen, slab, second } = fixture();
    mountSpaces(project);
    const before = { revision: store.revision, json: JSON.stringify(store.project) };
    store.setTool("area");
    rowLink(kitchen.id, "link").click();
    expect(host!.hidden).toBe(true);
    expect(isSpaceLinkFlowActive()).toBe(true);
    expect(document.body.classList.contains("space-link-flow-active")).toBe(true);
    expect(store.ui.activeTool).toBe("select");
    const root = panel();
    expect(root.getAttribute("role")).toBe("dialog");
    expect(root.getAttribute("aria-modal")).toBe("false");
    expect(root.getAttribute("aria-labelledby")).toBe("space-link-flow-title");
    expect(root.querySelector("#space-link-flow-title")?.textContent).toBe(
      t("spaceLinkFlow.titleLink", { name: "Kitchen" }),
    );
    expect(root.querySelector(".space-link-flow-instruction")?.textContent).toBe(
      t("spaceLinkFlow.instructionLink"),
    );
    expect(root.querySelector(".space-link-flow-live")?.getAttribute("aria-live")).toBe("polite");
    expect(root.querySelector(".space-link-flow-live")?.textContent).toBe(
      t("spaceLinkFlow.selectedCount", { count: 0 }),
    );
    expect(root.textContent).toContain(t("spaceLinkFlow.legendLink"));
    expect(root.textContent).toContain(t("spaceLinkFlow.legendBlocked"));
    expect(document.activeElement).toBe(root);
    const confirmBtn = root.querySelector<HTMLButtonElement>(".space-link-flow-confirm")!;
    expect(confirmBtn.disabled).toBe(true);
    expect(confirmBtn.getAttribute("aria-describedby")).toBe("space-link-flow-confirm-reason");
    expect(root.querySelector("#space-link-flow-confirm-reason")?.textContent).toBe(
      t("spaceLinkFlow.reason.select"),
    );
    expect(candidate(slab.id)!.disabled).toBe(false);
    expect(candidate(second.id)!.getAttribute("aria-pressed")).toBe("false");

    const blocked = new KeyboardEvent("keydown", { key: "a", bubbles: true, cancelable: true });
    window.dispatchEvent(blocked);
    expect(blocked.defaultPrevented).toBe(true);
    expect(store.ui.activeTool).toBe("select");
    const allowed = new KeyboardEvent("keydown", {
      key: "PageDown",
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(allowed);
    expect(allowed.defaultPrevented).toBe(false);

    clickCandidate(slab.id);
    expect(candidate(slab.id)!.getAttribute("aria-pressed")).toBe("true");
    expect(candidate(slab.id)!.classList.contains("is-selected")).toBe(true);
    expect(document.activeElement).toBe(candidate(slab.id));
    expect(panel().querySelector(".space-link-flow-live")?.textContent).toBe(
      t("spaceLinkFlow.selectedCount", { count: 1 }),
    );
    expect(panel().querySelector(".space-link-flow-confirm")!.hasAttribute("disabled")).toBe(false);
    expect(panel().querySelector(".space-link-flow-selected-list")?.textContent).toContain("Slab");
    expect(panel().querySelector(".space-link-flow-selected-list")?.textContent).toContain("1 m²");

    key(candidate(slab.id)!, "ArrowDown");
    expect(document.activeElement).toBe(candidate(second.id));
    clickCandidate(second.id);
    expect(panel().querySelectorAll(".space-link-flow-selected-row")).toHaveLength(2);
    const removeSecond = panel().querySelector<HTMLButtonElement>(
      `[aria-label="${t("spaceLinkFlow.removeAria", { label: "Second" })}"]`,
    )!;
    removeSecond.focus();
    removeSecond.click();
    expect(panel().querySelectorAll(".space-link-flow-selected-row")).toHaveLength(1);
    expect(document.activeElement).toBe(panel());

    const header = panel().querySelector<HTMLElement>(".space-link-flow-header")!;
    header.dispatchEvent(
      new PointerEvent("pointerdown", {
        bubbles: true,
        clientX: 100,
        clientY: 30,
        pointerId: 1,
      }),
    );
    header.dispatchEvent(
      new PointerEvent("pointermove", {
        bubbles: true,
        clientX: -1000,
        clientY: -1000,
        pointerId: 1,
      }),
    );
    expect(panel().style.left).toBe("8px");
    expect(panel().style.top).toBe("8px");
    header.dispatchEvent(
      new PointerEvent("pointermove", {
        bubbles: true,
        clientX: 99999,
        clientY: 99999,
        pointerId: 1,
      }),
    );
    expect(parseFloat(panel().style.left)).toBeLessThanOrEqual(window.innerWidth - 360 - 8);
    expect(parseFloat(panel().style.top)).toBeLessThanOrEqual(window.innerHeight - 480 - 8);
    header.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 1 }));
    const originalWidth = window.innerWidth;
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 320 });
    window.dispatchEvent(new Event("resize"));
    expect(parseFloat(panel().style.left)).toBe(8);
    Object.defineProperty(window, "innerWidth", { configurable: true, value: originalWidth });
    window.dispatchEvent(new Event("resize"));

    window.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
    );
    expect(document.querySelector(".space-link-flow-panel")).toBeNull();
    expect(isSpaceLinkFlowActive()).toBe(false);
    expect(host!.hidden).toBe(false);
    expect(document.body.classList.contains("space-link-flow-active")).toBe(false);
    expect(store.ui.activeTool).toBe("area");
    expect({ revision: store.revision, json: JSON.stringify(store.project) }).toEqual(before);
    expect(toasts()).toHaveLength(0);
    expect(document.activeElement).toBe(rowLink(kitchen.id, "link"));
    expect(
      document.querySelector(`[data-space-id="${kitchen.id}"]`)?.getAttribute("aria-selected"),
    ).toBe("true");
  });

  it("explains when every measurement is already linked and allows cancel back", () => {
    const { project, kitchen, slab, second } = fixture("project_flow_no_eligible");
    slab.spaceId = kitchen.id;
    second.spaceId = kitchen.id;
    mountSpaces(project);
    rowLink(kitchen.id, "link").click();
    expect(panel().querySelector(".space-link-flow-no-eligible")?.textContent).toBe(
      t("spaceLinkFlow.noEligibleLink"),
    );
    expect(panel().querySelector(".space-link-flow-confirm-reason")?.textContent).toBe(
      t("spaceLinkFlow.reason.noEligibleLink"),
    );
    expect(candidate(slab.id)!.disabled).toBe(true);
    expect(candidate(second.id)!.disabled).toBe(true);
    expect(panel().querySelector(".space-link-flow-confirm")!.hasAttribute("disabled")).toBe(true);
    cancel();
    expect(host!.hidden).toBe(false);
    expect(document.querySelector(".space-link-flow-panel")).toBeNull();
    expect(document.activeElement).toBe(rowLink(kitchen.id, "link"));
    expect(
      document.querySelector(`[data-space-id="${kitchen.id}"]`)?.getAttribute("aria-selected"),
    ).toBe("true");
    expect(toasts()).toHaveLength(0);
  });

  it("explains invalid targets, disabled candidates and warnings without mutating", () => {
    const { project, kitchen, slab, hall } = fixture();
    const hiddenLayer = addLayer(project, "measure", "Hidden");
    setLayerVisibleOnPage(hiddenLayer, pageIdFor(1), false);
    const hidden = area(
      project,
      "item_hidden",
      { label: "Hidden", points: square(700) },
      hiddenLayer.id,
    );
    const locked = area(project, "item_locked", {
      label: "Locked",
      locked: true,
      points: square(300),
    });
    const excluded = area(project, "item_excluded", {
      label: "Excluded",
      excludedFromTakeoff: true,
      points: square(1000),
    });
    const noScale = area(project, "item_noscale", { label: "No scale", points: square(1200) });
    delete noScale.scale;
    const linked = area(project, "item_linked", {
      label: "Linked",
      spaceId: kitchen.id,
      points: square(1400),
    });
    const alreadyOther = area(project, "item_other", {
      label: "Other",
      spaceId: hall.id,
      points: square(1600),
    });
    area(project, "item_line", {
      label: "Line",
      kind: "length",
      points: [
        { x: 500, y: 500 },
        { x: 600, y: 500 },
      ],
    });
    mountSpaces(project);
    rowLink(kitchen.id, "link").click();
    const root = panel();
    expect(candidate(locked.id)!.disabled).toBe(true);
    expect(candidate(locked.id)!.textContent).toContain(t("spaceLinkFlow.reason.locked"));
    expect(candidate(hidden.id)!.disabled).toBe(true);
    expect(candidate(hidden.id)!.textContent).toContain(t("spaceLinkFlow.reason.hidden"));
    expect(candidate(linked.id)!.disabled).toBe(true);
    expect(candidate(linked.id)!.textContent).toContain(
      t("takeoffWorkspace.spaces.inspector.alreadyLinked"),
    );
    expect(candidate(excluded.id)!.disabled).toBe(false);
    expect(candidate(excluded.id)!.textContent).toContain(
      t("takeoffWorkspace.spaces.inspector.flagExcluded"),
    );
    expect(candidate(noScale.id)!.disabled).toBe(false);
    expect(candidate(noScale.id)!.textContent).toContain(
      t("takeoffWorkspace.spaces.inspector.flagNoScale"),
    );
    expect(candidate(alreadyOther.id)!.textContent).toContain(
      t("takeoffWorkspace.spaces.inspector.movedContext", { name: "Hall" }),
    );
    expect(candidate(slab.id)!.textContent).toContain(
      t("spaces.areaValue", { area: formatNumber(1, 2) }),
    );

    const live = () => panel().querySelector(".space-link-flow-live")?.textContent;
    spaceLinkFlowCanvasClick({ x: 50, y: 50 });
    expect(candidate(slab.id)!.getAttribute("aria-pressed")).toBe("true");
    expect(live()).toBe(t("spaceLinkFlow.selectedCount", { count: 1 }));
    spaceLinkFlowCanvasClick({ x: 50, y: 50 });
    expect(candidate(slab.id)!.getAttribute("aria-pressed")).toBe("false");
    spaceLinkFlowCanvasClick({ x: 350, y: 50 });
    expect(live()).toBe(t("spaceLinkFlow.reason.locked"));
    spaceLinkFlowCanvasClick({ x: 550, y: 500 });
    expect(live()).toBe(t("spaces.problem.notArea"));
    spaceLinkFlowCanvasClick({ x: 750, y: 50 });
    expect(live()).toBe(t("spaceLinkFlow.notice.empty"));
    spaceLinkFlowCanvasClick({ x: 1450, y: 50 });
    expect(live()).toBe(t("takeoffWorkspace.spaces.inspector.alreadyLinked"));
    expect(root.querySelector(".space-link-flow-confirm")!.hasAttribute("disabled")).toBe(true);
    expect(root.textContent).not.toContain(t("spaceLinkFlow.noEligibleLink"));
    cancel();
    expect(
      store.project!.layers.flatMap((l) => l.items).find((i) => i.id === slab.id)?.spaceId,
    ).toBeUndefined();
    expect(
      store.project!.layers.flatMap((l) => l.items).find((i) => i.id === slab.id)?.locked,
    ).toBeUndefined();
  });

  it("confirms multiple links in one undo step with warnings and returns to the target space", () => {
    const { project, kitchen, hall, slab, second } = fixture();
    const excluded = area(project, "item_excluded", {
      label: "Excluded",
      excludedFromTakeoff: true,
    });
    const noScale = area(project, "item_noscale", { label: "No scale" });
    delete noScale.scale;
    mountSpaces(project, hall.id);
    expect(
      document
        .querySelector<HTMLElement>(`[data-space-id="${hall.id}"]`)
        ?.getAttribute("aria-selected"),
    ).toBe("true");
    const revision = store.revision;
    rowLink(kitchen.id, "link").click();
    for (const id of [slab.id, second.id, excluded.id, noScale.id]) clickCandidate(id);
    expect(store.revision).toBe(revision);
    confirm();
    expect(store.revision).toBe(revision + 1);
    for (const item of [slab, second, excluded, noScale]) {
      expect(
        store.project!.layers.flatMap((l) => l.items).find((entry) => entry.id === item.id)
          ?.spaceId,
      ).toBe(kitchen.id);
    }
    expect(host!.hidden).toBe(false);
    expect(document.querySelector(".space-link-flow-panel")).toBeNull();
    expect(mounted!.session.view).toBe("spaces");
    expect(
      document
        .querySelector<HTMLElement>(`[data-space-id="${kitchen.id}"]`)
        ?.getAttribute("aria-selected"),
    ).toBe("true");
    expect(document.querySelector<HTMLInputElement>('[aria-label="Name"]')?.value).toBe("Kitchen");
    expect(document.activeElement).toBe(
      document.querySelector(`[data-space-id="${kitchen.id}"] .space-edit-btn`),
    );
    const messages = toasts().map((node) => node.textContent);
    expect(messages).toContain(t("spaceLinkFlow.doneLink", { count: 4, name: "Kitchen" }));
    expect(messages).toContain(t("spaceLinkFlow.warningExcluded", { count: 1 }));
    expect(messages).toContain(t("spaceLinkFlow.warningNoScale", { count: 1 }));
    store.undo();
    for (const item of [slab, second, excluded, noScale]) {
      expect(
        store.project!.layers.flatMap((l) => l.items).find((entry) => entry.id === item.id)
          ?.spaceId,
      ).toBeUndefined();
    }
    store.redo();
    expect(
      store.project!.layers.flatMap((l) => l.items).find((entry) => entry.id === slab.id)?.spaceId,
    ).toBe(kitchen.id);
  });

  it("revalidates selected stable IDs on confirm, skips stale measurements and unlinks from the row minus", () => {
    const { project, kitchen, slab, second } = fixture();
    mountSpaces(project);
    rowLink(kitchen.id, "link").click();
    clickCandidate(slab.id);
    clickCandidate(second.id);
    store.mutate((current) => {
      const layer = current.layers.find((entry) => entry.kind === "measure")!;
      removeItem(current, layer.id, second.id);
    }, "change");
    const revisionAfterRemove = store.revision;
    expect(panel().querySelector(".space-link-flow-skip-hint")?.textContent).toBe(
      t("spaceLinkFlow.skippedHint", { count: 1 }),
    );
    const selectedText = panel().querySelector(".space-link-flow-selected-list")?.textContent ?? "";
    expect(selectedText).toContain(t("spaces.problem.measurementNotFound"));
    confirm();
    expect(store.revision).toBe(revisionAfterRemove + 1);
    expect(
      store.project!.layers.flatMap((l) => l.items).find((entry) => entry.id === slab.id)?.spaceId,
    ).toBe(kitchen.id);
    expect(toasts().map((node) => node.textContent)).toContain(
      t("spaceLinkFlow.skipped", { count: 1 }),
    );

    const unlinkStart = store.revision;
    rowLink(kitchen.id, "unlink").click();
    expect(panel().dataset.mode).toBe("unlink");
    expect(panel().querySelector("#space-link-flow-title")?.textContent).toBe(
      t("spaceLinkFlow.titleUnlink", { name: "Kitchen" }),
    );
    expect(candidate(second.id)).toBeNull();
    clickCandidate(slab.id);
    confirm();
    expect(store.revision).toBe(unlinkStart + 1);
    expect(
      store.project!.layers.flatMap((l) => l.items).find((entry) => entry.id === slab.id)?.spaceId,
    ).toBeUndefined();
    expect(toasts().map((node) => node.textContent)).toContain(
      t("spaceLinkFlow.doneUnlink", { count: 1, name: "Kitchen" }),
    );
    store.undo();
    expect(
      store.project!.layers.flatMap((l) => l.items).find((entry) => entry.id === slab.id)?.spaceId,
    ).toBe(kitchen.id);
  });

  it("keeps the flow in sync across page changes, undo/redo, space deletion and project replacement", () => {
    const { project, kitchen, slab, hall } = fixture();
    const pageTwo = area(project, "item_page2", {
      label: "Page two",
      pageId: pageIdFor(2),
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 100 },
        { x: 0, y: 100 },
      ],
    });
    mountSpaces(project);
    rowLink(kitchen.id, "link").click();
    clickCandidate(slab.id);
    store.setPage(2);
    expect(
      panel().querySelector(".space-link-flow-candidates .space-link-flow-section-title")
        ?.textContent,
    ).toBe(t("spaceLinkFlow.candidatesTitle", { page: 2 }));
    expect(candidate(slab.id)).toBeNull();
    expect(panel().querySelector(".space-link-flow-selected-list")?.textContent).toContain("Slab");
    clickCandidate(pageTwo.id);
    store.setPage(1);
    expect(candidate(pageTwo.id)).toBeNull();
    expect(panel().querySelectorAll(".space-link-flow-selected-row")).toHaveLength(2);

    store.mutate((current) => {
      for (const item of current.layers.flatMap((layer) => layer.items)) {
        if (item.id === slab.id || item.id === pageTwo.id) item.locked = true;
      }
    }, "change");
    expect(panel().querySelector(".space-link-flow-confirm")!.hasAttribute("disabled")).toBe(true);
    expect(panel().querySelector("#space-link-flow-confirm-reason")?.textContent).toBe(
      t("spaceLinkFlow.reason.ineligibleSelection"),
    );
    store.undo();
    expect(panel().querySelector(".space-link-flow-confirm")!.hasAttribute("disabled")).toBe(false);

    store.mutate((current) => {
      current.spaces = current.spaces.filter((space) => space.id !== kitchen.id);
    }, "change");
    expect(panel().querySelector("#space-link-flow-title")?.textContent).toBe(
      t("spaceLinkFlow.titleSpaceMissing"),
    );
    expect(panel().querySelector(".space-link-flow-confirm")!.hasAttribute("disabled")).toBe(true);
    expect(panel().querySelector("#space-link-flow-confirm-reason")?.textContent).toBe(
      t("spaceLinkFlow.reason.spaceMissing"),
    );
    cancel();
    expect(host!.hidden).toBe(false);
    expect(document.querySelector(".space-link-flow-panel")).toBeNull();
    expect(store.project!.spaces.some((space) => space.id === hall.id)).toBe(true);
    expect(store.project!.spaces.some((space) => space.id === kitchen.id)).toBe(false);

    rowLink(hall.id, "link").click();
    expect(panel()).toBeTruthy();
    store.setProject(makeWorkspaceProject("project_flow_replaced"), null);
    expect(document.querySelector(".space-link-flow-panel")).toBeNull();
    expect(isSpaceLinkFlowActive()).toBe(false);
    expect(host!.hidden).toBe(true);
    expect(document.body.classList.contains("space-link-flow-active")).toBe(false);
  });

  it("integrates canvas pointer toggles with pan/zoom and suppresses double-click, context menu and long press", () => {
    vi.useFakeTimers();
    try {
      const { project, kitchen, slab, second } = fixture();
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
      expect(candidate(slab.id)!.getAttribute("aria-pressed")).toBe("true");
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
      expect(candidate(slab.id)!.getAttribute("aria-pressed")).toBe("true");
      expect(candidate(second.id)!.getAttribute("aria-pressed")).toBe("false");

      const zoomBefore = store.ui.zoom;
      harness.wheel({ clientX: 200, clientY: 200, deltaY: -120, ctrlKey: true });
      expect(store.ui.zoom).toBeGreaterThan(zoomBefore);
      expect(candidate(slab.id)!.getAttribute("aria-pressed")).toBe("true");

      harness.pointer("pointerdown", { clientX: 50, clientY: 50, pointerType: "touch" });
      vi.advanceTimersByTime(700);
      expect(harness.controller.longPressFired).toBe(false);
      harness.pointer("pointerup", { clientX: 50, clientY: 50, pointerType: "touch" });

      cancelActiveSpaceLinkFlow();
      expect(restore).toHaveBeenCalledWith({
        cancelled: true,
        spaceId: kitchen.id,
        mode: "link",
      });
      expect(isSpaceLinkFlowActive()).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});
