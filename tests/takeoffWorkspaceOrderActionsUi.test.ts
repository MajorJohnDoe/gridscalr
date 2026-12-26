// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  quantityPanelState,
  resetQuantityPanelFilters,
  unmountQuantities,
} from "../src/features/quantities";
import {
  buildTakeoffOrderTrace,
  isTakeoffWorkspaceOpen,
  openTakeoffWorkspace,
  quantityRowKey,
} from "../src/features/takeoffWorkspace";
import { renderOrderTraceBody } from "../src/features/takeoffWorkspace/ui/orderInspectorTrace";
import { t } from "../src/i18n";
import { layersForKind } from "../src/model/layers";
import { calculateQuantities, type QuantityFilters } from "../src/model/quantity";
import { store } from "../src/state/store";
import { closeActiveModal } from "../src/ui/dialogs";
import { pageIdFor } from "./helpers/pages";
import { makeOrderProject } from "./helpers/takeoffWorkspaceOrder";
import {
  mountWorkspace,
  nextFrame,
  panel,
  tab,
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
const action = (name: string): HTMLButtonElement =>
  region().querySelector<HTMLButtonElement>(`[data-order-action="${name}"]`)!;
function selectRow(category: string, room: string): void {
  rows()
    .find((row) => row.textContent?.includes(category) && row.textContent?.includes(room))!
    .click();
}
function selectFilter(label: string, value: string): void {
  const select = view().querySelector<HTMLSelectElement>(`select[aria-label="${label}"]`)!;
  select.value = value;
  select.dispatchEvent(new Event("change", { bubbles: true }));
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

describe("Beställning drawing and object actions", () => {
  it("routes reveal, properties and edit-object for one live included item", async () => {
    const project = makeOrderProject();
    const floor = project.categories.find((entry) => entry.name === "Floor")!;
    const layerId = layersForKind(project, "measure")[0].id;
    store.setProject(project, null);
    const navigateToItem = vi.fn();
    const openProperties = vi.fn();
    const before = {
      revision: store.revision,
      dirty: store.dirty,
      project: JSON.stringify(store.project),
    };
    mounted = mountWorkspace({ navigateToItem, openProperties });
    expect(openTakeoffWorkspace({ view: "order" })).toBe(true);

    selectRow("Floor", "Office");
    const reveal = action("reveal");
    const properties = action("properties");
    const edit = action("edit-object");
    expect(reveal.disabled).toBe(false);
    expect(properties.disabled).toBe(false);
    expect(edit.disabled).toBe(false);
    expect(reveal.type).toBe("button");
    expect(properties.type).toBe("button");
    expect(reveal.tabIndex).toBe(0);
    reveal.focus();
    expect(document.activeElement).toBe(reveal);
    expect(reveal.textContent).toContain(t("takeoffWorkspace.inspector.actions.reveal"));
    expect(properties.textContent).toContain(t("takeoffWorkspace.inspector.actions.properties"));
    expect(edit.textContent).toContain(
      t("takeoffSettings.inspector.editObject", { name: floor.name }),
    );

    reveal.click();
    expect(navigateToItem).toHaveBeenCalledWith(pageIdFor(1), layerId, "item_floor_office");
    expect(isTakeoffWorkspaceOpen()).toBe(false);
    expect(mounted.host.hidden).toBe(true);

    expect(openTakeoffWorkspace({ view: "order" })).toBe(true);
    expect(
      rows()
        .find((row) => row.textContent?.includes("Floor"))!
        .getAttribute("aria-selected"),
    ).toBe("true");
    action("properties").click();
    expect(openProperties).toHaveBeenCalledWith(pageIdFor(1), layerId, "item_floor_office");
    expect(isTakeoffWorkspaceOpen()).toBe(false);

    expect(openTakeoffWorkspace({ view: "order" })).toBe(true);
    action("edit-object").click();
    await nextFrame();
    expect(isTakeoffWorkspaceOpen()).toBe(true);
    expect(tab(mounted.host, "definitions").getAttribute("aria-selected")).toBe("true");
    expect(
      mounted.host.querySelector(`[data-defs-section="objects"]`)?.getAttribute("aria-pressed"),
    ).toBe("true");
    const editRow = mounted.host.querySelector<HTMLElement>(`[data-edit-for="${floor.id}"]`);
    expect(editRow?.hidden).toBe(false);
    expect(document.activeElement?.getAttribute("aria-label")).toBe(
      t("category.nameAria", { name: floor.name }),
    );
    expect(document.activeElement?.closest(`[data-edit-for="${floor.id}"]`)).toBe(editRow);
    expect([store.revision, store.dirty]).toEqual([before.revision, before.dirty]);
    expect(JSON.stringify(store.project)).toBe(before.project);
  });

  it("disables drawing actions with localized reasons for multiple and locked targets", () => {
    const project = makeOrderProject();
    project.layers
      .flatMap((layer) => layer.items)
      .find((item) => item.id === "item_floor_office")!.locked = true;
    store.setProject(project, null);
    const navigateToItem = vi.fn();
    const openProperties = vi.fn();
    mounted = mountWorkspace({ navigateToItem, openProperties });
    expect(openTakeoffWorkspace({ view: "order" })).toBe(true);
    selectFilter(t("quantity.filterPage"), "all");

    selectRow("Wall", "Kitchen");
    let reveal = action("reveal");
    let properties = action("properties");
    expect(reveal.disabled).toBe(true);
    expect(properties.disabled).toBe(true);
    expect(reveal.title).toBe(t("takeoffWorkspace.order.inspector.reason.multiple"));
    const multipleId = reveal.getAttribute("aria-describedby")!;
    expect(document.getElementById(multipleId)?.textContent).toBe(
      t("takeoffWorkspace.order.inspector.reason.multiple"),
    );
    expect(action("edit-object").disabled).toBe(false);
    reveal.click();
    properties.click();
    expect(navigateToItem).not.toHaveBeenCalled();
    expect(openProperties).not.toHaveBeenCalled();

    selectRow("Floor", "Office");
    reveal = action("reveal");
    properties = action("properties");
    expect(reveal.disabled).toBe(true);
    expect(properties.disabled).toBe(true);
    expect(reveal.title).toBe(t("takeoffWorkspace.order.inspector.reason.locked"));
    const lockedId = reveal.getAttribute("aria-describedby")!;
    expect(document.getElementById(lockedId)?.textContent).toBe(
      t("takeoffWorkspace.order.inspector.reason.locked"),
    );
    reveal.click();
    properties.click();
    expect(navigateToItem).not.toHaveBeenCalled();
    expect(openProperties).not.toHaveBeenCalled();
    expect(quantityPanelState.page).toBe("all");
  });

  it("disables drawing actions with noVisible reason when a hidden item is included in the trace", () => {
    const project = makeOrderProject();
    project.layers
      .flatMap((layer) => layer.items)
      .find((item) => item.id === "item_floor_office")!.visible = false;
    store.setProject(project, null);
    const navigateToItem = vi.fn();
    mounted = mountWorkspace({ navigateToItem });
    expect(openTakeoffWorkspace({ view: "order" })).toBe(true);
    const hiddenSwitch = view().querySelector<HTMLButtonElement>(
      `button[aria-label="${t("quantity.includeHidden")}"]`,
    )!;
    hiddenSwitch.click();
    selectRow("Floor", "Office");
    const reveal = action("reveal");
    expect(reveal.disabled).toBe(true);
    expect(reveal.title).toBe(t("takeoffWorkspace.order.inspector.reason.noVisible"));
    const reasonId = reveal.getAttribute("aria-describedby")!;
    expect(document.getElementById(reasonId)?.textContent).toBe(
      t("takeoffWorkspace.order.inspector.reason.noVisible"),
    );
    reveal.click();
    expect(navigateToItem).not.toHaveBeenCalled();
  });

  it("disables missing targets and stale object deep-links with localized reasons and no handlers", () => {
    const project = makeOrderProject();
    const filters: QuantityFilters = {
      page: "all",
      layerIds: null,
      categoryId: null,
      room: "",
      includeHidden: false,
    };
    const summary = calculateQuantities(project, filters);
    const floor = summary.rows.find(
      (row) => row.categoryName === "Floor" && row.room === "Office",
    )!;
    const trace = buildTakeoffOrderTrace({
      project,
      summary,
      filters,
      selectedRowKey: quantityRowKey(floor),
      kpiTrace: null,
    })!;
    const layerId = trace.trace.included[0].layerId;
    const missingTrace = {
      ...trace,
      trace: {
        ...trace.trace,
        included: [{ layerId, itemId: "item_missing" }],
      },
    };
    const onReveal = vi.fn();
    const onOpenProperties = vi.fn();
    const host = document.createElement("div");
    document.body.append(host);
    renderOrderTraceBody(host, project, missingTrace, { onReveal, onOpenProperties });
    for (const [name, handler] of [
      ["reveal", onReveal],
      ["properties", onOpenProperties],
    ] as const) {
      const button = host.querySelector<HTMLButtonElement>(`[data-order-action="${name}"]`)!;
      expect(button.disabled).toBe(true);
      expect(button.title).toBe(t("takeoffWorkspace.order.inspector.reason.missing"));
      const reason = host.querySelector<HTMLElement>(
        `[id="${button.getAttribute("aria-describedby")}"]`,
      );
      expect(reason?.textContent).toBe(button.title);
      button.click();
      expect(handler).not.toHaveBeenCalled();
    }
    expect(host.querySelector('[data-order-action="edit-object"]')).toBeNull();

    const staleHost = document.createElement("div");
    document.body.append(staleHost);
    const onEditObject = vi.fn();
    renderOrderTraceBody(
      staleHost,
      project,
      {
        ...trace,
        row: { ...trace.row!, categoryId: "cat_gone", categoryName: "Gone" },
      },
      { onEditObject },
    );
    const edit = staleHost.querySelector<HTMLButtonElement>('[data-order-action="edit-object"]')!;
    expect(edit.disabled).toBe(true);
    expect(edit.title).toBe(t("takeoffWorkspace.order.inspector.reason.staleObject"));
    expect(
      staleHost.querySelector<HTMLElement>(`[id="${edit.getAttribute("aria-describedby")}"]`)
        ?.textContent,
    ).toBe(edit.title);
    edit.click();
    expect(onEditObject).not.toHaveBeenCalled();
  });
});
