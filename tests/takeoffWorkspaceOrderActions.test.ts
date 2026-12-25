// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import * as takeoffWorkspaceWiring from "../src/app/takeoffWorkspaceWiring";
import {
  quantityPanelState,
  resetQuantityPanelFilters,
  unmountQuantities,
} from "../src/features/quantities";
import { isTakeoffWorkspaceOpen, openTakeoffWorkspace } from "../src/features/takeoffWorkspace";
import { t } from "../src/i18n";
import { store } from "../src/state/store";
import { closeActiveModal } from "../src/ui/dialogs";
import { createShell } from "../src/ui/shell";
import { makeOrderProject } from "./helpers/takeoffWorkspaceOrder";
import { mountWorkspace, panel, tab, tws, type MountedWorkspace } from "./helpers/takeoffWorkspace";

class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;

let mounted: MountedWorkspace | null = null;

const view = (): HTMLElement => panel(mounted!.host, "order");
const rows = (): HTMLElement[] => [
  ...view().querySelectorAll<HTMLElement>(".quantity-table tbody tr"),
];
const kpis = (): HTMLElement[] => [...view().querySelectorAll<HTMLElement>(".quantity-kpi-value")];
const kpiText = (index: number): string => kpis()[index]?.textContent ?? "";
const roomInput = (): HTMLInputElement =>
  view().querySelector<HTMLInputElement>(`input[aria-label="${t("quantity.filterRoomAria")}"]`)!;
const orderActions = (): HTMLElement =>
  mounted!.host.querySelector<HTMLElement>(".tws-order-actions")!;
const headActions = (): HTMLElement =>
  mounted!.host.querySelector<HTMLElement>("[data-tws-head-actions]")!;

afterEach(() => {
  closeActiveModal();
  takeoffWorkspaceWiring.dispose();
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

describe("takeoff workspace Beställning actions", () => {
  it("shows export header actions only in Beställning and forwards exact existing export kinds", () => {
    store.setProject(makeOrderProject(), null);
    const exportQuantity = vi.fn();
    mounted = mountWorkspace({ exportQuantity });
    const before = {
      revision: store.revision,
      dirty: store.dirty,
      project: JSON.stringify(store.project),
    };
    openTakeoffWorkspace();

    expect(headActions().hidden).toBe(false);
    expect(orderActions().hidden).toBe(true);
    tab(mounted.host, "order").click();
    expect(orderActions().hidden).toBe(false);
    expect(headActions().hidden).toBe(false);
    const labels = ["csv", "xlsx", "pdf"].map(
      (suffix) =>
        mounted!.host.querySelector<HTMLButtonElement>(`#tws-order-export-${suffix}`)!.textContent,
    );
    expect(labels).toEqual([
      t("takeoffWorkspace.order.exportCsv"),
      t("takeoffWorkspace.order.exportExcel"),
      t("takeoffWorkspace.order.exportPdf"),
    ]);
    for (const suffix of ["csv", "xlsx", "pdf"]) {
      const button = mounted.host.querySelector<HTMLButtonElement>(`#tws-order-export-${suffix}`)!;
      expect(button.disabled).toBe(false);
      button.click();
    }
    expect(exportQuantity.mock.calls).toEqual([
      ["quantity-csv"],
      ["quantity-xlsx"],
      ["quantity-pdf"],
    ]);
    tab(mounted.host, "spaces").click();
    expect(orderActions().hidden).toBe(true);
    expect(headActions().hidden).toBe(true);
    tab(mounted.host, "definitions").click();
    expect(orderActions().hidden).toBe(true);
    tab(mounted.host, "order").click();
    expect(orderActions().hidden).toBe(false);
    expect([store.revision, store.dirty]).toEqual([before.revision, before.dirty]);
    expect(JSON.stringify(store.project)).toBe(before.project);
  });

  it("shows existing notices and closes the workspace before invoking the Markups preset", () => {
    store.setProject(makeOrderProject(), null);
    let closedAtAction: Record<string, unknown> | null = null;
    const showExcluded = vi.fn(() => {
      closedAtAction = {
        hostHidden: mounted!.host.hidden,
        open: isTakeoffWorkspaceOpen(),
        activeContainer: quantityPanelState.activeContainer,
        orderPanel: view().querySelector(".quantity-panel"),
      };
    });
    mounted = mountWorkspace({ showTakeoffExcludedMarkups: showExcluded });
    openTakeoffWorkspace({ view: "order" });
    const notice = view().querySelector<HTMLElement>(".quantity-notice")!;
    expect(notice.textContent).toContain(t("quantity.takeoffExcluded", { count: 1 }));
    const show = notice.querySelector<HTMLButtonElement>(".quantity-notice-action")!;
    expect(show.getAttribute("aria-label")).toBe(t("quantity.takeoffExcludedShow", { count: 1 }));
    show.click();
    expect(showExcluded).toHaveBeenCalledTimes(1);
    expect(closedAtAction).toEqual({
      hostHidden: true,
      open: false,
      activeContainer: null,
      orderPanel: null,
    });
    expect(mounted.host.hidden).toBe(true);
    expect(isTakeoffWorkspaceOpen()).toBe(false);
  });

  it("opens read-only with active filters/export/help/navigation, no toast and live read-only updates", () => {
    store.setProject(makeOrderProject("project_ro"), null);
    store.setReadOnly(true);
    const before = {
      revision: store.revision,
      dirty: store.dirty,
      project: JSON.stringify(store.project),
    };
    const exportQuantity = vi.fn();
    const showExcluded = vi.fn();
    mounted = mountWorkspace({ exportQuantity, showTakeoffExcludedMarkups: showExcluded });
    expect(openTakeoffWorkspace({ view: "order" })).toBe(true);
    const root = tws(mounted.host);
    expect(root.querySelector<HTMLElement>(".tws-viewonly")!.hidden).toBe(false);
    expect(root.querySelector<HTMLElement>(".tws-viewonly .view-only-note")!.textContent).toBe(
      t("viewOnly.panelNote"),
    );
    expect(document.querySelectorAll(".toast-stack *")).toHaveLength(0);
    expect(
      [
        ...view().querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLButtonElement>(
          "input, select, button",
        ),
      ].every((control) => !control.disabled),
    ).toBe(true);
    expect(view().querySelector<HTMLButtonElement>(".quantity-notice-action")!.disabled).toBe(
      false,
    );
    expect(root.querySelector<HTMLButtonElement>(".tws-help-btn")!.disabled).toBe(false);
    expect(tab(mounted.host, "schedules").disabled).toBe(false);

    const room = roomInput();
    room.value = "Office";
    room.dispatchEvent(new Event("change", { bubbles: true }));
    expect(rows()).toHaveLength(1);
    expect(rows()[0].textContent).toContain("Office");
    expect(document.querySelectorAll(".toast-stack *")).toHaveLength(0);
    mounted.host.querySelector<HTMLButtonElement>("#tws-order-export-csv")!.click();
    expect(exportQuantity).toHaveBeenCalledWith("quantity-csv");
    expect(showExcluded).not.toHaveBeenCalled();
    expect([store.revision, store.dirty]).toEqual([before.revision, before.dirty]);
    expect(JSON.stringify(store.project)).toBe(before.project);

    store.setReadOnly(false);
    expect(root.querySelector<HTMLElement>(".tws-viewonly")!.hidden).toBe(true);
    expect(roomInput().value).toBe("Office");
    expect(kpiText(2)).toBe("1");
    expect(rows()).toHaveLength(1);
  });

  it("forwards exportAs and Markups from production wiring after closing the workspace", () => {
    store.setProject(makeOrderProject(), null);
    const before = { revision: store.revision, dirty: store.dirty };
    const root = document.createElement("div");
    document.body.append(root);
    const refs = createShell(root);
    const exportAs = vi.fn();
    let closedAtAction: Record<string, unknown> | null = null;
    const showTakeoffExcludedMarkups = vi.fn(() => {
      closedAtAction = {
        rootClass: root.classList.contains("is-takeoff-workspace"),
        hostHidden: refs.takeoffWorkspaceHost.hidden,
        open: isTakeoffWorkspaceOpen(),
        activeContainer: quantityPanelState.activeContainer,
      };
    });
    takeoffWorkspaceWiring.attach(refs, { exportAs, showTakeoffExcludedMarkups });
    expect(openTakeoffWorkspace({ view: "order" })).toBe(true);
    for (const suffix of ["csv", "xlsx", "pdf"]) {
      refs.takeoffWorkspaceHost
        .querySelector<HTMLButtonElement>(`#tws-order-export-${suffix}`)!
        .click();
    }
    expect(exportAs.mock.calls).toEqual([["quantity-csv"], ["quantity-xlsx"], ["quantity-pdf"]]);
    expect([store.revision, store.dirty]).toEqual([before.revision, before.dirty]);
    refs.takeoffWorkspaceHost.querySelector<HTMLButtonElement>(".quantity-notice-action")!.click();
    expect(showTakeoffExcludedMarkups).toHaveBeenCalledTimes(1);
    expect(closedAtAction).toEqual({
      rootClass: false,
      hostHidden: true,
      open: false,
      activeContainer: null,
    });
  });
});
