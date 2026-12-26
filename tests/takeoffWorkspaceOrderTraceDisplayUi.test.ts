// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  mountQuantities,
  quantityPanelState,
  resetQuantityPanelFilters,
  unmountQuantities,
} from "../src/features/quantities";
import {
  buildTakeoffOrderTrace,
  openTakeoffWorkspace,
  type TakeoffOrderTrace,
} from "../src/features/takeoffWorkspace";
import { renderOrderTraceBody } from "../src/features/takeoffWorkspace/ui/orderInspectorTrace";
import { t } from "../src/i18n";
import { calculateQuantities } from "../src/model/quantity";
import { store } from "../src/state/store";
import { closeActiveModal } from "../src/ui/dialogs";
import { makeOrderProject } from "./helpers/takeoffWorkspaceOrder";
import {
  key,
  makeWorkspaceProject,
  mountWorkspace,
  panel,
  type MountedWorkspace,
} from "./helpers/takeoffWorkspace";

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

describe("Beställning trace inspector display states", () => {
  it("revalidates KPI traces on filter changes and shows empty filtered states", () => {
    store.setProject(makeOrderProject(), null);
    mounted = mountWorkspace();
    openTakeoffWorkspace({ view: "order" });
    const before = {
      revision: store.revision,
      dirty: store.dirty,
      project: JSON.stringify(store.project),
    };
    expect(view().querySelectorAll(".takeoff-trace-region")).toHaveLength(1);
    kpis()[3].click();
    expect(mounted.controller.session.orderKpiTrace).toEqual({ kind: "lengthOrder" });
    expect(region().textContent).toContain(t("quantity.kpi.orderLength"));
    expect(region().textContent).toContain(t("takeoffWorkspace.order.inspector.totalScope"));
    expect(region().querySelector('[data-order-action="reveal"]')).toBeTruthy();
    expect(region().querySelector('[data-order-action="properties"]')).toBeTruthy();
    expect(region().querySelector('[data-order-action="edit-object"]')).toBeNull();

    setRoom("Office");
    expect(mounted.controller.session.orderKpiTrace).toBeNull();
    expect(region().textContent).toContain(t("takeoffWorkspace.order.inspector.emptyNoRow"));
    setRoom("No such room");
    expect(rows()).toHaveLength(0);
    expect(region().textContent).toContain(t("takeoffWorkspace.order.inspector.emptyFiltered"));
    expect(view().querySelectorAll(".takeoff-trace-region")).toHaveLength(1);

    setRoom("");
    kpis()[2].click();
    expect(region().textContent).toContain(t("quantity.kpi.rows"));
    expect(mounted.controller.session.orderKpiTrace).toEqual({ kind: "rows" });
    expect([store.revision, store.dirty]).toEqual([before.revision, before.dirty]);
    expect(JSON.stringify(store.project)).toBe(before.project);
  });

  it("renders every trace reason label, count and sample plus empty trace states", () => {
    const project = makeOrderProject();
    const filters = {
      page: "all" as const,
      layerIds: null,
      categoryId: null,
      room: "",
      includeHidden: false,
    };
    const summary = calculateQuantities(project, filters);
    const base = buildTakeoffOrderTrace({
      project,
      summary,
      filters,
      selectedRowKey: null,
      kpiTrace: { kind: "rows" },
    })!;
    const reasons = [
      "hidden",
      "excluded",
      "filtered",
      "missingScale",
      "clamped",
      "missingSource",
    ] as const;
    const labelKeys = {
      hidden: "takeoffDialog.trace.reason.hidden",
      excluded: "takeoffDialog.trace.reason.excluded",
      filtered: "takeoffDialog.trace.reason.filtered",
      missingScale: "takeoffDialog.trace.reason.missingScale",
      clamped: "takeoffDialog.trace.reason.clamped",
      missingSource: "takeoffDialog.trace.reason.missingSource",
    } as const;
    const trace: TakeoffOrderTrace = {
      ...base,
      includedCount: 0,
      trace: {
        ...base.trace,
        excluded: reasons.map((reason, index) => ({
          reason,
          refs: [],
          entityIds: reason === "missingSource" ? [] : [`item_${index}`],
          sampleNames: reason === "missingSource" ? [] : [`Sample ${index}`],
        })),
      },
    };
    const host = document.createElement("div");
    renderOrderTraceBody(host, project, trace, { readOnly: false });
    const drawingActions = [
      ...host.querySelectorAll<HTMLButtonElement>(
        '[data-order-action="reveal"], [data-order-action="properties"]',
      ),
    ];
    expect(drawingActions.length).toBeGreaterThan(0);
    for (const button of drawingActions) {
      expect(button.type).toBe("button");
      expect(button.disabled).toBe(true);
      expect(button.title.length).toBeGreaterThan(0);
      const reasonId = button.getAttribute("aria-describedby")!;
      expect(host.querySelector(`[id="${reasonId}"]`)?.textContent).toBe(button.title);
    }
    expect(host.querySelector('[data-order-action="edit-object"]')).toBeNull();
    expect(host.textContent).toContain(t("takeoffWorkspace.order.inspector.includedNone"));
    expect(host.querySelectorAll(".takeoff-trace-group")).toHaveLength(reasons.length);
    reasons.forEach((reason, index) => {
      const group = host.querySelector<HTMLElement>(`[data-order-reason="${reason}"]`)!;
      expect(group).toBeTruthy();
      expect(group.textContent).toContain(t(labelKeys[reason]));
      if (reason === "missingSource") {
        expect(group.querySelector(".tws-order-group-count")).toBeNull();
        expect(group.querySelector(".takeoff-trace-group-examples")).toBeNull();
      } else {
        expect(group.textContent).toContain(t("takeoffDialog.trace.groupCount", { count: 1 }));
        expect(group.textContent).toContain(
          t("takeoffWorkspace.inspector.excluded.samples", { names: `Sample ${index}` }),
        );
      }
    });

    const clean = document.createElement("div");
    renderOrderTraceBody(
      clean,
      project,
      {
        ...trace,
        includedCount: 1,
        trace: { ...trace.trace, excluded: [] },
      },
      { readOnly: false },
    );
    expect(clean.textContent).toContain(
      t("takeoffWorkspace.order.inspector.includedCount", { count: 1 }),
    );
    expect(clean.textContent).toContain(t("takeoffWorkspace.order.inspector.excludedNone"));
    expect(clean.textContent).toContain(t("takeoffWorkspace.order.inspector.sourceNote"));
    expect(clean.querySelector('[data-order-action="restore"]')).toBeNull();
    expect(clean.querySelector('[data-order-action="show"]')).toBeNull();
    expect(clean.querySelector('[data-order-action="clear"]')).toBeNull();
  });

  it("keeps rows selectable and inspector readable in view-only with truthful disabled restore", () => {
    const project = makeOrderProject("project_order_ro");
    store.setProject(project, null);
    store.setReadOnly(true);
    const showExcluded = vi.fn();
    mounted = mountWorkspace({ showTakeoffExcludedMarkups: showExcluded });
    expect(openTakeoffWorkspace({ view: "order" })).toBe(true);
    const before = {
      revision: store.revision,
      dirty: store.dirty,
      project: JSON.stringify(store.project),
    };
    expect(mounted.host.querySelector<HTMLElement>(".tws-viewonly")!.hidden).toBe(false);
    rows()[1].focus();
    key(rows()[1], "Enter");
    expect(rows()[1].getAttribute("aria-selected")).toBe("true");
    expect(region().textContent).toContain("Wall · Kitchen");
    expect(region().textContent).toContain(t("quantity.gross"));
    expect(region().querySelector(".tws-order-insp-actions")).toBeTruthy();
    const restore = region().querySelector<HTMLButtonElement>('[data-order-action="restore"]')!;
    expect(restore.disabled).toBe(true);
    expect(restore.title).toBe(t("viewOnly.disabled"));
    expect(restore.getAttribute("aria-describedby")).toBe("tws-view-only-reason");
    expect(document.getElementById("tws-view-only-reason")).toBeTruthy();
    const reveal = region().querySelector<HTMLButtonElement>('[data-order-action="reveal"]')!;
    expect(reveal.disabled).toBe(false);
    expect(
      region().querySelector<HTMLButtonElement>('[data-order-action="edit-object"]')!.disabled,
    ).toBe(false);
    expect(view().querySelector<HTMLButtonElement>(".quantity-notice-action")!.disabled).toBe(
      false,
    );
    expect(document.querySelectorAll(".toast-stack .toast")).toHaveLength(0);

    setRoom("Kitchen");
    expect(rows()).toHaveLength(1);
    expect(rows()[0].getAttribute("aria-selected")).toBe("true");
    expect(region().textContent).toContain("Wall · Kitchen");
    expect(
      region().querySelector<HTMLButtonElement>('[data-order-action="restore"]')!.disabled,
    ).toBe(true);
    expect(showExcluded).not.toHaveBeenCalled();
    expect([store.revision, store.dirty]).toEqual([before.revision, before.dirty]);
    expect(JSON.stringify(store.project)).toBe(before.project);
  });

  it("uses neutral no-rows copy for an empty project with default filters", () => {
    const project = makeWorkspaceProject("project_empty_order");
    for (const layer of project.layers) layer.items = [];
    store.setProject(project, null);
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace({ view: "order" })).toBe(true);
    expect(rows()).toHaveLength(0);
    const text = region().textContent ?? "";
    expect(text).toContain(t("takeoffWorkspace.order.inspector.emptyNoRows"));
    expect(text).not.toContain(t("takeoffWorkspace.order.inspector.emptyFiltered"));
    expect(view().querySelectorAll(".takeoff-trace-region")).toHaveLength(1);
  });

  it("keeps the same trace live region and overline across inspector rerenders", () => {
    store.setProject(makeOrderProject(), null);
    mounted = mountWorkspace();
    openTakeoffWorkspace({ view: "order" });
    const overline = view().querySelector<HTMLElement>(".tws-order-insp-overline")!;
    const liveRegion = region();
    expect(liveRegion.getAttribute("aria-live")).toBe("polite");
    expect(liveRegion.getAttribute("aria-atomic")).toBe("false");
    expect(liveRegion.tabIndex).toBe(-1);
    expect(liveRegion.classList.contains("takeoff-trace-region")).toBe(true);

    rows()[1].click();
    expect(region()).toBe(liveRegion);
    expect(view().querySelector<HTMLElement>(".tws-order-insp-overline")).toBe(overline);
    kpis()[0].click();
    expect(region()).toBe(liveRegion);
    expect(view().querySelector<HTMLElement>(".tws-order-insp-overline")).toBe(overline);
    setRoom("Office");
    expect(region()).toBe(liveRegion);
    expect(liveRegion.getAttribute("aria-live")).toBe("polite");
    expect(liveRegion.getAttribute("aria-atomic")).toBe("false");
    expect(liveRegion.tabIndex).toBe(-1);
    expect(liveRegion.classList.contains("takeoff-trace-region")).toBe(true);
    expect(liveRegion.querySelector(".tws-order-title-row")).toBeTruthy();
  });

  it("leaves legacy inline mountQuantities unchanged without selection or trace hooks", () => {
    const project = makeOrderProject();
    store.setProject(project, null);
    const host = document.createElement("div");
    document.body.append(host);
    mountQuantities(host);
    expect(host.querySelector(".quantity-kpis")).toBeTruthy();
    expect(host.querySelector(".quantity-table")).toBeTruthy();
    expect(host.querySelector(".quantity-kpi-trace, .quantity-order-trace")).toBeNull();
    expect(host.querySelectorAll("[data-order-row-key]")).toHaveLength(0);
    const legacyRows = [...host.querySelectorAll<HTMLElement>(".quantity-table tbody tr")];
    expect(legacyRows).toHaveLength(2);
    expect(legacyRows.every((row) => row.getAttribute("aria-selected") === null)).toBe(true);
    expect(legacyRows.every((row) => !row.classList.contains("is-interactive"))).toBe(true);
    expect(quantityPanelState.rowSelection).toBeNull();
    expect(quantityPanelState.onSummaryRendered).toBeNull();
    expect(quantityPanelState.onTraceQuantity).toBeNull();
    legacyRows[0].click();
    expect(legacyRows[0].getAttribute("aria-selected")).toBeNull();
    unmountQuantities();
  });
});
