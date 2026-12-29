// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import {
  cancelActiveSpaceLinkFlow,
  isSpaceLinkFlowActive,
  spaceLinkFlowCanvasClick,
} from "../src/features/spaceLinkFlow";
import { t } from "../src/i18n";
import { formatNumber } from "../src/i18n/format";
import { addLayer, setLayerVisibleOnPage } from "../src/model/layers";
import { store } from "../src/state/store";
import { pageIdFor } from "./helpers/pages";
import {
  cancelFlow,
  cleanupFlowTest,
  clickFlowCandidate,
  confirmFlow,
  flowCandidate,
  flowFixture,
  flowPanel,
  flowRowAction,
  flowSquare,
  key,
  mountFlowSpaces,
} from "./helpers/spaceLinkFlow";
import { area, toasts } from "./helpers/takeoffWorkspace";

afterEach(() => {
  cleanupFlowTest();
});

describe("drawing-side space link/unlink flow", () => {
  it("opens a movable panel from the Utrymmen row, handles selection, drag/clamp and cancels with focus restored", () => {
    const { project, kitchen, slab, second } = flowFixture();
    const { host } = mountFlowSpaces(project);
    const before = { revision: store.revision, json: JSON.stringify(store.project) };
    store.setTool("area");
    flowRowAction(kitchen.id, "link").click();
    expect(host.hidden).toBe(true);
    expect(isSpaceLinkFlowActive()).toBe(true);
    expect(document.body.classList.contains("space-link-flow-active")).toBe(true);
    expect(store.ui.activeTool).toBe("select");
    const root = flowPanel();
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
    expect(flowCandidate(slab.id)!.disabled).toBe(false);
    expect(flowCandidate(second.id)!.getAttribute("aria-pressed")).toBe("false");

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

    clickFlowCandidate(slab.id);
    expect(flowCandidate(slab.id)!.getAttribute("aria-pressed")).toBe("true");
    expect(flowCandidate(slab.id)!.classList.contains("is-selected")).toBe(true);
    expect(document.activeElement).toBe(flowCandidate(slab.id));
    expect(flowPanel().querySelector(".space-link-flow-live")?.textContent).toBe(
      t("spaceLinkFlow.selectedCount", { count: 1 }),
    );
    expect(flowPanel().querySelector(".space-link-flow-confirm")!.hasAttribute("disabled")).toBe(
      false,
    );
    expect(flowPanel().querySelector(".space-link-flow-selected-list")?.textContent).toContain(
      "Slab",
    );
    expect(flowPanel().querySelector(".space-link-flow-selected-list")?.textContent).toContain(
      "1 m²",
    );

    key(flowCandidate(slab.id)!, "ArrowDown");
    expect(document.activeElement).toBe(flowCandidate(second.id));
    clickFlowCandidate(second.id);
    expect(flowPanel().querySelectorAll(".space-link-flow-selected-row")).toHaveLength(2);
    const removeSecond = flowPanel().querySelector<HTMLButtonElement>(
      `[aria-label="${t("spaceLinkFlow.removeAria", { label: "Second" })}"]`,
    )!;
    removeSecond.focus();
    removeSecond.click();
    expect(flowPanel().querySelectorAll(".space-link-flow-selected-row")).toHaveLength(1);
    const removeSlab = flowPanel().querySelector<HTMLButtonElement>(
      `[aria-label="${t("spaceLinkFlow.removeAria", { label: "Slab" })}"]`,
    )!;
    expect(removeSlab.getAttribute("title")).toBe(t("spaceLinkFlow.removeAria", { label: "Slab" }));
    expect(document.activeElement).toBe(removeSlab);

    const header = flowPanel().querySelector<HTMLElement>(".space-link-flow-header")!;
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
    expect(flowPanel().style.left).toBe("8px");
    expect(flowPanel().style.top).toBe("8px");
    header.dispatchEvent(
      new PointerEvent("pointermove", {
        bubbles: true,
        clientX: 99999,
        clientY: 99999,
        pointerId: 1,
      }),
    );
    expect(parseFloat(flowPanel().style.left)).toBeLessThanOrEqual(window.innerWidth - 360 - 8);
    expect(parseFloat(flowPanel().style.top)).toBeLessThanOrEqual(window.innerHeight - 480 - 8);
    header.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 1 }));
    const originalWidth = window.innerWidth;
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 320 });
    window.dispatchEvent(new Event("resize"));
    expect(parseFloat(flowPanel().style.left)).toBe(8);
    Object.defineProperty(window, "innerWidth", { configurable: true, value: originalWidth });
    window.dispatchEvent(new Event("resize"));

    window.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
    );
    expect(document.querySelector(".space-link-flow-panel")).toBeNull();
    expect(isSpaceLinkFlowActive()).toBe(false);
    expect(host.hidden).toBe(false);
    expect(document.body.classList.contains("space-link-flow-active")).toBe(false);
    expect(store.ui.activeTool).toBe("area");
    expect({ revision: store.revision, json: JSON.stringify(store.project) }).toEqual(before);
    expect(toasts()).toHaveLength(0);
    expect(document.activeElement).toBe(flowRowAction(kitchen.id, "link"));
    expect(
      document.querySelector(`[data-space-id="${kitchen.id}"]`)?.getAttribute("aria-selected"),
    ).toBe("true");
  });

  it("explains invalid targets, disabled candidates and warnings without mutating", () => {
    const { project, kitchen, slab, hall } = flowFixture();
    const hiddenLayer = addLayer(project, "measure", "Hidden");
    setLayerVisibleOnPage(hiddenLayer, pageIdFor(1), false);
    const hidden = area(
      project,
      "item_hidden",
      { label: "Hidden", points: flowSquare(700) },
      hiddenLayer.id,
    );
    const locked = area(project, "item_locked", {
      label: "Locked",
      locked: true,
      points: flowSquare(300),
    });
    const excluded = area(project, "item_excluded", {
      label: "Excluded",
      excludedFromTakeoff: true,
      points: flowSquare(1000),
    });
    const noScale = area(project, "item_noscale", { label: "No scale", points: flowSquare(1200) });
    delete noScale.scale;
    const linked = area(project, "item_linked", {
      label: "Linked",
      spaceId: kitchen.id,
      points: flowSquare(1400),
    });
    const alreadyOther = area(project, "item_other", {
      label: "Other",
      spaceId: hall.id,
      points: flowSquare(1600),
    });
    area(project, "item_line", {
      label: "Line",
      kind: "length",
      points: [
        { x: 500, y: 500 },
        { x: 600, y: 500 },
      ],
    });
    mountFlowSpaces(project);
    flowRowAction(kitchen.id, "link").click();
    const root = flowPanel();
    expect(flowCandidate(locked.id)!.disabled).toBe(true);
    expect(flowCandidate(locked.id)!.textContent).toContain(t("spaceLinkFlow.reason.locked"));
    expect(flowCandidate(hidden.id)!.disabled).toBe(true);
    expect(flowCandidate(hidden.id)!.textContent).toContain(t("spaceLinkFlow.reason.hidden"));
    expect(flowCandidate(linked.id)!.disabled).toBe(true);
    expect(flowCandidate(linked.id)!.textContent).toContain(
      t("takeoffWorkspace.spaces.inspector.alreadyLinked"),
    );
    expect(flowCandidate(excluded.id)!.disabled).toBe(false);
    expect(flowCandidate(excluded.id)!.textContent).toContain(
      t("takeoffWorkspace.spaces.inspector.flagExcluded"),
    );
    expect(flowCandidate(noScale.id)!.disabled).toBe(false);
    expect(flowCandidate(noScale.id)!.textContent).toContain(
      t("takeoffWorkspace.spaces.inspector.flagNoScale"),
    );
    expect(flowCandidate(alreadyOther.id)!.textContent).toContain(
      t("takeoffWorkspace.spaces.inspector.movedContext", { name: "Hall" }),
    );
    expect(flowCandidate(slab.id)!.textContent).toContain(
      t("spaces.areaValue", { area: formatNumber(1, 2) }),
    );

    const live = () => flowPanel().querySelector(".space-link-flow-live")?.textContent;
    spaceLinkFlowCanvasClick({ x: 50, y: 50 });
    expect(flowCandidate(slab.id)!.getAttribute("aria-pressed")).toBe("true");
    expect(live()).toBe(t("spaceLinkFlow.selectedCount", { count: 1 }));
    spaceLinkFlowCanvasClick({ x: 50, y: 50 });
    expect(flowCandidate(slab.id)!.getAttribute("aria-pressed")).toBe("false");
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
    cancelFlow();
    expect(
      store.project!.layers.flatMap((l) => l.items).find((i) => i.id === slab.id)?.spaceId,
    ).toBeUndefined();
    expect(
      store.project!.layers.flatMap((l) => l.items).find((i) => i.id === slab.id)?.locked,
    ).toBeUndefined();
  });

  it("confirms multiple links in one undo step with warnings and returns to the target space", () => {
    const { project, kitchen, hall, slab, second } = flowFixture();
    const excluded = area(project, "item_excluded", {
      label: "Excluded",
      excludedFromTakeoff: true,
    });
    const noScale = area(project, "item_noscale", { label: "No scale" });
    delete noScale.scale;
    const { host } = mountFlowSpaces(project, hall.id);
    expect(
      document
        .querySelector<HTMLElement>(`[data-space-id="${hall.id}"]`)
        ?.getAttribute("aria-selected"),
    ).toBe("true");
    const revision = store.revision;
    flowRowAction(kitchen.id, "link").click();
    for (const id of [slab.id, second.id, excluded.id, noScale.id]) clickFlowCandidate(id);
    expect(store.revision).toBe(revision);
    confirmFlow();
    expect(store.revision).toBe(revision + 1);
    for (const item of [slab, second, excluded, noScale]) {
      expect(
        store.project!.layers.flatMap((l) => l.items).find((entry) => entry.id === item.id)
          ?.spaceId,
      ).toBe(kitchen.id);
    }
    expect(host.hidden).toBe(false);
    expect(document.querySelector(".space-link-flow-panel")).toBeNull();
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

  it("cancels through the controller entry point without touching the project", () => {
    const { project, kitchen, slab } = flowFixture();
    mountFlowSpaces(project);
    flowRowAction(kitchen.id, "link").click();
    clickFlowCandidate(slab.id);
    const before = { revision: store.revision, json: JSON.stringify(store.project) };
    cancelActiveSpaceLinkFlow();
    expect(isSpaceLinkFlowActive()).toBe(false);
    expect({ revision: store.revision, json: JSON.stringify(store.project) }).toEqual(before);
  });
});
