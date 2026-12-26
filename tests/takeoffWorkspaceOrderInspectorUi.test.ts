// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  quantityPanelState,
  refreshQuantitiesPanel,
  resetQuantityPanelFilters,
  unmountQuantities,
} from "../src/features/quantities";
import {
  buildTakeoffOrderTrace,
  isTakeoffWorkspaceOpen,
  openTakeoffWorkspace,
  quantityRowKey,
} from "../src/features/takeoffWorkspace";
import { currentLocale, setLanguagePreference, t } from "../src/i18n";
import { calculateQuantities } from "../src/model/quantity";
import { store } from "../src/state/store";
import { closeActiveModal } from "../src/ui/dialogs";
import { pageIdFor } from "./helpers/pages";
import { makeOrderProject } from "./helpers/takeoffWorkspaceOrder";
import { key, mountWorkspace, panel, tab, type MountedWorkspace } from "./helpers/takeoffWorkspace";

class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;

let mounted: MountedWorkspace | null = null;

const view = (): HTMLElement => panel(mounted!.host, "order");
const inspector = (): HTMLElement =>
  view().querySelector<HTMLElement>('[data-tws-mount="order-inspector"]')!;
const region = (): HTMLElement => inspector().querySelector<HTMLElement>(".takeoff-trace-region")!;
const rows = (): HTMLElement[] => [
  ...view().querySelectorAll<HTMLElement>(".quantity-table tbody tr"),
];
const selectedRows = (): HTMLElement[] =>
  rows().filter((row) => row.getAttribute("aria-selected") === "true");
const kpis = (): HTMLButtonElement[] => [
  ...view().querySelectorAll<HTMLButtonElement>(".quantity-kpi-trace"),
];
const roomInput = (): HTMLInputElement =>
  view().querySelector<HTMLInputElement>(`input[aria-label="${t("quantity.filterRoomAria")}"]`)!;
function setRoom(value: string): void {
  const input = roomInput();
  input.value = value;
  input.dispatchEvent(new Event("change", { bubbles: true }));
}
function action(name: string): HTMLButtonElement | null {
  return region().querySelector<HTMLButtonElement>(`[data-order-action="${name}"]`);
}
function expectTraceActions(...names: string[]): void {
  expect(region().querySelector(".tws-order-insp-actions")).toBeTruthy();
  const buttons = [...region().querySelectorAll<HTMLButtonElement>("[data-order-action]")];
  expect(buttons.length).toBeGreaterThan(0);
  for (const button of buttons) {
    expect(button.type).toBe("button");
    expect(
      (button.getAttribute("aria-label") ?? button.textContent ?? "").trim().length,
    ).toBeGreaterThan(0);
    if (button.disabled) {
      expect(button.title.length).toBeGreaterThan(0);
      const reasonId = button.getAttribute("aria-describedby");
      expect(reasonId).toBeTruthy();
      expect(document.getElementById(reasonId!)).toBeTruthy();
    }
  }
  for (const name of names) expect(action(name)).toBeTruthy();
}

afterEach(async () => {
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
  if (currentLocale() !== "en") await setLanguagePreference("en");
});

describe("Beställning row selection and trace inspector UI", () => {
  it("selects rows by click/Enter/Space and shows breakdown, reasons, samples and truthful actions", () => {
    const project = makeOrderProject();
    store.setProject(project, null);
    const navigateToItem = vi.fn();
    mounted = mountWorkspace({
      navigateToItem,
      showTakeoffExcludedMarkups: vi.fn(),
    });
    expect(openTakeoffWorkspace({ view: "order" })).toBe(true);
    const before = {
      revision: store.revision,
      dirty: store.dirty,
      project: JSON.stringify(store.project),
    };
    expect(view().querySelectorAll(".takeoff-trace-region")).toHaveLength(1);
    expect(selectedRows()).toHaveLength(0);
    expect(region().textContent).toContain(t("takeoffWorkspace.order.inspector.emptyNoRow"));
    expect(rows().every((row) => row.getAttribute("aria-selected") === "false")).toBe(true);
    expect(rows().every((row) => row.tabIndex === 0)).toBe(true);

    rows()[1].click();
    expect(rows()[1].getAttribute("aria-selected")).toBe("true");
    expect(rows()[1].classList.contains("is-selected")).toBe(true);
    expect(rows()[0].getAttribute("aria-selected")).toBe("false");
    expect(document.activeElement).toBe(rows()[1]);
    expect(inspector().hidden).toBe(false);
    const text = region().textContent ?? "";
    expect(text).toContain("Wall · Kitchen");
    for (const labelKey of [
      "quantity.gross",
      "quantity.deduct",
      "quantity.net",
      "takeoffWorkspace.order.inspector.wastePercent",
      "takeoffWorkspace.order.inspector.wasteAmount",
      "takeoffWorkspace.order.inspector.roundingStep",
      "takeoffWorkspace.order.inspector.orderTitle",
      "quantity.table.items",
      "takeoffWorkspace.order.inspector.sourceNote",
    ] as const) {
      expect(text).toContain(t(labelKey));
    }
    expect(text).toContain(t("takeoffWorkspace.order.inspector.includedCount", { count: 1 }));
    expect(text).toContain(t("takeoffDialog.trace.reason.hidden"));
    expect(text).toContain(t("takeoffDialog.trace.reason.excluded"));
    expect(text).toContain(t("takeoffDialog.trace.reason.filtered"));
    expect(region().querySelector('[data-order-reason="hidden"]')).toBeTruthy();
    expect(region().querySelector('[data-order-reason="excluded"]')).toBeTruthy();
    const filters = {
      page: pageIdFor(1),
      layerIds: null,
      categoryId: null,
      room: "",
      includeHidden: false,
    };
    const summary = calculateQuantities(project, filters);
    const wall = summary.rows.find((row) => row.categoryName === "Wall" && row.room === "Kitchen")!;
    const modelTrace = buildTakeoffOrderTrace({
      project,
      summary,
      filters,
      selectedRowKey: quantityRowKey(wall),
      kpiTrace: null,
    })!;
    const hidden = modelTrace.trace.excluded.find((group) => group.reason === "hidden")!;
    expect(text).toContain(
      t("takeoffWorkspace.inspector.excluded.samples", { names: hidden.sampleNames.join(", ") }),
    );
    expectTraceActions("reveal", "properties", "edit-object", "restore", "show");
    expect(action("reveal")!.disabled).toBe(false);
    expect(action("properties")!.disabled).toBe(false);
    expect(action("edit-object")!.disabled).toBe(false);
    expect(action("restore")!.disabled).toBe(false);
    expect(action("show")!.getAttribute("aria-label")).toBe(
      t("takeoffDialog.trace.showInMarkupsAria", { count: 1 }),
    );
    expect(mounted.controller.session.orderSelectedRowKey).toBe(quantityRowKey(wall));
    expect(mounted.controller.session.orderKpiTrace).toBeNull();
    expect(navigateToItem).not.toHaveBeenCalled();
    expect([store.revision, store.dirty]).toEqual([before.revision, before.dirty]);
    expect(JSON.stringify(store.project)).toBe(before.project);

    rows()[0].focus();
    key(rows()[0], "Enter");
    expect(rows()[0].getAttribute("aria-selected")).toBe("true");
    expect(rows()[1].getAttribute("aria-selected")).toBe("false");
    expect(region().textContent).toContain("Floor · Office");
    expect(region().textContent).toContain(t("takeoffWorkspace.order.inspector.excludedNone"));
    expectTraceActions("reveal", "properties", "edit-object");
    expect(action("reveal")!.disabled).toBe(false);
    expect(action("properties")!.disabled).toBe(false);
    expect(action("edit-object")!.disabled).toBe(false);
    expect(action("restore")).toBeNull();
    expect(action("show")).toBeNull();
    rows()[1].focus();
    key(rows()[1], " ");
    expect(rows()[1].getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(rows()[1]);
    expect(navigateToItem).not.toHaveBeenCalled();
    expectTraceActions("reveal", "properties", "edit-object", "restore", "show");
    expect(JSON.stringify(store.project)).toBe(before.project);
  });

  it("routes KPI and row trace affordances into the single inspector region", () => {
    store.setProject(makeOrderProject(), null);
    mounted = mountWorkspace({ showTakeoffExcludedMarkups: vi.fn() });
    openTakeoffWorkspace({ view: "order" });
    expect(kpis()).toHaveLength(4);
    expect(view().querySelectorAll(".quantity-order-trace").length).toBeGreaterThan(0);

    kpis()[0].click();
    expect(view().querySelectorAll(".takeoff-trace-region")).toHaveLength(1);
    expect(selectedRows()).toHaveLength(0);
    expect(region().textContent).toContain(t("quantity.kpi.netArea"));
    expect(region().textContent).toContain(t("takeoffWorkspace.order.inspector.totalScope"));
    expect(region().querySelector(".takeoff-trace-breakdown")).toBeTruthy();
    expect(region().textContent).toContain(
      t("takeoffWorkspace.order.inspector.includedCount", { count: 1 }),
    );
    expect(mounted.controller.session.orderKpiTrace).toEqual({ kind: "areaNet" });
    expectTraceActions("reveal", "properties");
    expect(action("edit-object")).toBeNull();

    rows()[1].click();
    expect(region().textContent).toContain("Wall · Kitchen");
    const traceButton = rows()[1].querySelector<HTMLButtonElement>(".quantity-order-trace")!;
    traceButton.focus();
    traceButton.click();
    expect(rows()[1].getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(rows()[1]);
    expect(region().textContent).toContain("Wall · Kitchen");
    expect(region().textContent).not.toContain(t("quantity.kpi.netArea"));
    expect(mounted.controller.session.orderKpiTrace).toBeNull();
    expectTraceActions("reveal", "properties", "edit-object", "restore", "show");

    kpis()[1].click();
    expect(region().textContent).toContain(t("quantity.kpi.orderArea"));
    expect(rows()[1].getAttribute("aria-selected")).toBe("true");
    expect(mounted.controller.session.orderKpiTrace).toEqual({ kind: "areaOrder" });
    expect(view().querySelectorAll(".takeoff-trace-region")).toHaveLength(1);
    expectTraceActions("reveal", "properties");
    expect(action("edit-object")).toBeNull();
  });

  it("revalidates selection across filters, preserves focus/scroll and clears stale state", () => {
    const project = makeOrderProject();
    store.setProject(project, null);
    mounted = mountWorkspace();
    openTakeoffWorkspace({ view: "order" });
    const wrap = view().querySelector<HTMLElement>(".quantity-table-wrap")!;
    wrap.scrollTop = 42;
    rows()[1].click();
    expect(rows()[1].getAttribute("aria-selected")).toBe("true");
    setRoom("Kitchen");
    expect(rows()).toHaveLength(1);
    expect(rows()[0].getAttribute("aria-selected")).toBe("true");
    expect(region().textContent).toContain("Wall · Kitchen");
    expect(document.activeElement).toBe(rows()[0]);
    const nextWrap = view().querySelector<HTMLElement>(".quantity-table-wrap")!;
    expect(nextWrap.scrollTop).toBe(42);

    setRoom("Office");
    expect(rows()).toHaveLength(1);
    expect(rows()[0].textContent).toContain("Floor");
    expect(selectedRows()).toHaveLength(0);
    expect(region().textContent).toContain(t("takeoffWorkspace.order.inspector.emptyNoRow"));
    expect(mounted.controller.session.orderSelectedRowKey).toBeNull();

    setRoom("No such room");
    expect(rows()).toHaveLength(0);
    expect(view().querySelector(".takeoff-trace-region")!.textContent).toContain(
      t("takeoffWorkspace.order.inspector.emptyFiltered"),
    );
    expect(action("clear")!.disabled).toBe(false);
    expect(action("clear")!.getAttribute("aria-label")).toBe(
      t("takeoffDialog.trace.clearFiltersAria"),
    );
    setRoom("");
    expect(rows()).toHaveLength(2);
    expect(selectedRows()).toHaveLength(0);
  });

  it("keeps selected row/trace across language, tabs, close/reopen and resets on identity", async () => {
    store.setProject(makeOrderProject("project_order_lang"), null);
    mounted = mountWorkspace();
    openTakeoffWorkspace({ view: "order" });
    rows()[1].click();
    expect(mounted.controller.session.orderSelectedRowKey).toBeTruthy();
    await setLanguagePreference("sv");
    expect(rows()).toHaveLength(2);
    expect(rows()[1].getAttribute("aria-selected")).toBe("true");
    expect(region().textContent).toContain("Wall · Kitchen");
    expect(region().textContent).toContain(t("takeoffWorkspace.order.inspector.orderTitle"));
    expect(region().textContent).toContain(t("quantity.gross"));
    expect(region().textContent).toContain(t("takeoffWorkspace.inspector.actions.reveal"));
    expect(region().textContent).toContain(t("takeoffWorkspace.inspector.actions.properties"));
    expect(action("restore")!.getAttribute("aria-label")).toBe(
      t("takeoffDialog.trace.restoreAria", { count: 1 }),
    );
    expect(tab(mounted.host, "order").getAttribute("aria-selected")).toBe("true");
    expect(quantityPanelState.activeContainer).toBeTruthy();
    await setLanguagePreference("en");

    tab(mounted.host, "schedules").click();
    tab(mounted.host, "order").click();
    expect(rows()[1].getAttribute("aria-selected")).toBe("true");
    expect(region().textContent).toContain("Wall · Kitchen");

    (mounted.host.querySelector(".tws-back") as HTMLButtonElement).click();
    expect(isTakeoffWorkspaceOpen()).toBe(false);
    expect(openTakeoffWorkspace()).toBe(true);
    expect(rows()[1].getAttribute("aria-selected")).toBe("true");
    expect(region().textContent).toContain("Wall · Kitchen");

    store.setProject(makeOrderProject("project_order_new"), null);
    expect(mounted.controller.session.orderSelectedRowKey).toBeNull();
    expect(mounted.controller.session.orderKpiTrace).toBeNull();
    expect(openTakeoffWorkspace({ view: "order" })).toBe(true);
    expect(selectedRows()).toHaveLength(0);
    expect(region().textContent).toContain(t("takeoffWorkspace.order.inspector.emptyNoRow"));
  });

  it("refreshes the live inspector through the public hook without writing", () => {
    store.setProject(makeOrderProject(), null);
    mounted = mountWorkspace();
    openTakeoffWorkspace({ view: "order" });
    rows()[1].click();
    const before = { revision: store.revision, dirty: store.dirty };
    const scrollTop = 17;
    const wrap = view().querySelector<HTMLElement>(".quantity-table-wrap")!;
    wrap.scrollTop = scrollTop;
    rows()[1].focus();
    refreshQuantitiesPanel();
    expect(rows()[1].getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(rows()[1]);
    expect(view().querySelector<HTMLElement>(".quantity-table-wrap")!.scrollTop).toBe(scrollTop);
    expect(region().textContent).toContain("Wall · Kitchen");
    expect([store.revision, store.dirty]).toEqual([before.revision, before.dirty]);
    expect(isTakeoffWorkspaceOpen()).toBe(true);
  });
});
