// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  quantityPanelState,
  resetQuantityPanelFilters,
  unmountQuantities,
} from "../src/features/quantities";
import { runTakeoffOrderRestore } from "../src/features/takeoffWorkspace/controllerOrder";
import { isTakeoffWorkspaceOpen, openTakeoffWorkspace } from "../src/features/takeoffWorkspace";
import { t } from "../src/i18n";
import { layersForKind } from "../src/model/layers";
import { store } from "../src/state/store";
import { closeActiveModal } from "../src/ui/dialogs";
import { makeOrderProject } from "./helpers/takeoffWorkspaceOrder";
import { mountWorkspace, panel, tab, type MountedWorkspace } from "./helpers/takeoffWorkspace";

class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;

let mounted: MountedWorkspace | null = null;
const view = (): HTMLElement => panel(mounted!.host, "order");
const region = (): HTMLElement => view().querySelector<HTMLElement>(".takeoff-trace-region")!;
const rows = (): HTMLElement[] => [
  ...view().querySelectorAll<HTMLElement>(".quantity-table tbody tr"),
];
const roomInput = (): HTMLInputElement =>
  view().querySelector<HTMLInputElement>(`input[aria-label="${t("quantity.filterRoomAria")}"]`)!;
const groupAction = (reason: string, action: string): HTMLButtonElement =>
  region().querySelector<HTMLButtonElement>(
    `[data-order-reason="${reason}"] [data-order-action="${action}"]`,
  )!;
function selectWallRow(): void {
  rows()
    .find((row) => row.textContent?.includes("Wall"))!
    .click();
}
function setRoom(value: string): void {
  const input = roomInput();
  input.value = value;
  input.dispatchEvent(new Event("change", { bubbles: true }));
}
function excludedWall(project: ReturnType<typeof makeOrderProject>) {
  return project.layers
    .flatMap((layer) => layer.items)
    .find((item) => item.id === "item_excluded_wall")!;
}
function toastCount(): number {
  return document.querySelectorAll(".toast-stack .toast").length;
}
function snapshot() {
  return {
    revision: store.revision,
    dirty: store.dirty,
    canUndo: store.canUndo,
    project: JSON.stringify(store.project),
  };
}

afterEach(() => {
  closeActiveModal();
  mounted?.controller.dispose();
  mounted = null;
  unmountQuantities();
  resetQuantityPanelFilters();
  store.setReadOnly(false);
  store.closeProject();
  document.querySelectorAll(".dialog-layer, .popover").forEach((node) => node.remove());
  for (const child of [...document.body.children]) {
    if (child.classList.contains("toast-stack")) child.replaceChildren();
    else child.remove();
  }
});

describe("Beställning trace group actions", () => {
  it("restores outside-takeoff rows in one mutation, one undo step and a success toast", () => {
    const project = makeOrderProject();
    store.setProject(project, null);
    mounted = mountWorkspace();
    openTakeoffWorkspace({ view: "order" });
    selectWallRow();
    const excluded = excludedWall(project);
    expect(excluded.excludedFromTakeoff).toBe(true);
    const before = snapshot();
    const liveRegion = region();
    const restore = groupAction("excluded", "restore");
    expect(restore.disabled).toBe(false);
    expect(restore.getAttribute("aria-label")).toBe(
      t("takeoffDialog.trace.restoreAria", { count: 1 }),
    );
    restore.focus();
    restore.click();
    expect(excluded.excludedFromTakeoff).toBeUndefined();
    expect(store.revision).toBe(before.revision + 1);
    expect(store.canUndo).toBe(true);
    expect(toastCount()).toBe(1);
    expect(document.querySelector(".toast-stack")?.textContent).toContain(
      t("app.itemsIncludedInTakeoff", { count: 1 }),
    );
    expect(region()).toBe(liveRegion);
    expect(document.activeElement).toBe(liveRegion);
    expect(
      rows()
        .find((row) => row.textContent?.includes("Wall"))!
        .getAttribute("aria-selected"),
    ).toBe("true");
    expect(region().textContent).not.toContain(t("takeoffDialog.trace.reason.excluded"));
    store.undo();
    expect(excludedWall(store.project!).excludedFromTakeoff).toBe(true);
    expect(region().textContent).toContain(t("takeoffDialog.trace.reason.excluded"));
    expect(region()).toBe(liveRegion);
  });

  it("adds no undo step or toast when restore changes nothing (locked item skipped)", () => {
    const project = makeOrderProject();
    excludedWall(project).locked = true;
    store.setProject(project, null);
    mounted = mountWorkspace();
    openTakeoffWorkspace({ view: "order" });
    selectWallRow();
    const before = snapshot();
    const restore = groupAction("excluded", "restore");
    expect(restore.disabled).toBe(false);
    restore.click();
    expect(excludedWall(store.project!).excludedFromTakeoff).toBe(true);
    expect(store.revision).toBe(before.revision);
    expect(store.canUndo).toBe(before.canUndo);
    expect(toastCount()).toBe(0);
  });

  it("ignores restore with no refs or an empty mutation without undo step or toast", () => {
    const project = makeOrderProject();
    store.setProject(project, null);
    const before = snapshot();
    expect(runTakeoffOrderRestore([])).toBe(0);
    const layer = layersForKind(project, "measure")[0];
    const refs = [{ layerId: layer.id, itemId: "item_excluded_wall" }];
    store.setReadOnly(true);
    expect(runTakeoffOrderRestore(refs)).toBe(0);
    store.setReadOnly(false);
    expect([store.revision, store.dirty, store.canUndo]).toEqual([
      before.revision,
      before.dirty,
      before.canUndo,
    ]);
    expect(JSON.stringify(store.project)).toBe(before.project);
    expect(toastCount()).toBe(0);
  });

  it("closes the workspace and invokes the host Markups preset from an excluded group", () => {
    const project = makeOrderProject();
    store.setProject(project, null);
    const showExcluded = vi.fn(() => {
      expect(isTakeoffWorkspaceOpen()).toBe(false);
      expect(mounted!.host.hidden).toBe(true);
    });
    mounted = mountWorkspace({ showTakeoffExcludedMarkups: showExcluded });
    openTakeoffWorkspace({ view: "order" });
    const before = snapshot();
    selectWallRow();
    const show = groupAction("excluded", "show");
    expect(show.disabled).toBe(false);
    expect(show.getAttribute("aria-label")).toBe(
      t("takeoffDialog.trace.showInMarkupsAria", { count: 1 }),
    );
    show.click();
    expect(showExcluded).toHaveBeenCalledTimes(1);
    expect(isTakeoffWorkspaceOpen()).toBe(false);
    expect(JSON.stringify(store.project)).toBe(before.project);
  });

  it("resets session filters from a filtered group and refreshes rail, table and inspector", () => {
    const project = makeOrderProject();
    store.setProject(project, null);
    mounted = mountWorkspace();
    openTakeoffWorkspace({ view: "order" });
    setRoom("Kitchen");
    selectWallRow();
    expect(rows()).toHaveLength(1);
    expect(roomInput().value).toBe("Kitchen");
    const liveRegion = region();
    const clear = groupAction("filtered", "clear");
    expect(clear.disabled).toBe(false);
    const before = snapshot();
    clear.focus();
    clear.click();
    expect(roomInput().value).toBe("");
    expect(rows()).toHaveLength(2);
    expect(
      rows()
        .find((row) => row.textContent?.includes("Wall"))!
        .getAttribute("aria-selected"),
    ).toBe("true");
    expect(region().textContent).toContain("Wall · Kitchen");
    expect(region()).toBe(liveRegion);
    expect(document.activeElement).toBe(groupAction("filtered", "clear"));
    expect(quantityPanelState.room).toBe("");
    expect([store.revision, store.dirty]).toEqual([before.revision, before.dirty]);
    expect(JSON.stringify(store.project)).toBe(before.project);
    expect(toastCount()).toBe(0);
  });

  it("resets session filters from the filtered-empty inspector without writing", () => {
    const project = makeOrderProject();
    store.setProject(project, null);
    mounted = mountWorkspace();
    openTakeoffWorkspace({ view: "order" });
    setRoom("No such room");
    expect(rows()).toHaveLength(0);
    expect(region().textContent).toContain(t("takeoffWorkspace.order.inspector.emptyFiltered"));
    const clear = region().querySelector<HTMLButtonElement>('[data-order-action="clear"]')!;
    expect(clear.disabled).toBe(false);
    expect(clear.getAttribute("aria-label")).toBe(t("takeoffDialog.trace.clearFiltersAria"));
    const before = snapshot();
    clear.focus();
    clear.click();
    expect(roomInput().value).toBe("");
    expect(rows()).toHaveLength(2);
    expect(quantityPanelState.room).toBe("");
    expect(document.activeElement).toBe(region());
    expect([store.revision, store.dirty]).toEqual([before.revision, before.dirty]);
    expect(JSON.stringify(store.project)).toBe(before.project);
    expect(toastCount()).toBe(0);
  });

  it("keeps navigation/filter actions active in view-only while restore is disabled with reason", () => {
    const project = makeOrderProject();
    store.setProject(project, null);
    store.setReadOnly(true);
    const showExcluded = vi.fn();
    mounted = mountWorkspace({ showTakeoffExcludedMarkups: showExcluded });
    openTakeoffWorkspace({ view: "order" });
    setRoom("Kitchen");
    selectWallRow();
    const before = snapshot();
    const restore = groupAction("excluded", "restore");
    expect(restore.disabled).toBe(true);
    expect(restore.title).toBe(t("viewOnly.disabled"));
    expect(restore.getAttribute("aria-describedby")).toBe("tws-view-only-reason");
    expect(document.getElementById("tws-view-only-reason")).toBeTruthy();
    expect(
      region().querySelector<HTMLButtonElement>('[data-order-action="reveal"]')!.disabled,
    ).toBe(false);
    expect(
      region().querySelector<HTMLButtonElement>('[data-order-action="properties"]')!.disabled,
    ).toBe(false);
    expect(
      region().querySelector<HTMLButtonElement>('[data-order-action="edit-object"]')!.disabled,
    ).toBe(false);
    restore.click();
    expect(excludedWall(store.project!).excludedFromTakeoff).toBe(true);
    expect(store.revision).toBe(before.revision);
    expect(toastCount()).toBe(0);

    expect(groupAction("filtered", "clear").disabled).toBe(false);
    groupAction("filtered", "clear").click();
    expect(roomInput().value).toBe("");
    expect(rows()).toHaveLength(2);
    expect(view().querySelector<HTMLButtonElement>(".quantity-notice-action")!.disabled).toBe(
      false,
    );
    expect(rows()[1].getAttribute("aria-selected")).toBe("true");
    selectWallRow();
    expect(groupAction("excluded", "show").disabled).toBe(false);
    groupAction("excluded", "show").click();
    expect(showExcluded).toHaveBeenCalledTimes(1);
    expect([store.revision, store.dirty]).toEqual([before.revision, before.dirty]);
    expect(JSON.stringify(store.project)).toBe(before.project);
    expect(toastCount()).toBe(0);
    expect(tab(mounted.host, "schedules").disabled).toBe(false);
  });
});
