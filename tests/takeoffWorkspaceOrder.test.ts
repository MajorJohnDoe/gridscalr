// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  quantityPanelState,
  resetQuantityPanelFilters,
  unmountQuantities,
} from "../src/features/quantities";
import { openTakeoffWorkspace } from "../src/features/takeoffWorkspace";
import { currentLocale, setLanguagePreference, t, type MessageKey } from "../src/i18n";
import { layersForKind } from "../src/model/layers";
import { store } from "../src/state/store";
import { closeActiveModal } from "../src/ui/dialogs";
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
const select = (key: MessageKey): HTMLSelectElement =>
  view().querySelector<HTMLSelectElement>(`select[aria-label="${t(key)}"]`)!;
const roomInput = (): HTMLInputElement =>
  view().querySelector<HTMLInputElement>(`input[aria-label="${t("quantity.filterRoomAria")}"]`)!;
function setSelect(key: MessageKey, value: string): void {
  const node = select(key);
  node.value = value;
  node.dispatchEvent(new Event("change", { bubbles: true }));
}
function setRoom(value: string): void {
  const node = roomInput();
  node.value = value;
  node.dispatchEvent(new Event("change", { bubbles: true }));
}
function toggleHidden(): void {
  view().querySelector<HTMLButtonElement>('button[role="switch"]')!.click();
}
function layerInput(name: string): HTMLInputElement {
  const row = [...view().querySelectorAll<HTMLElement>(".quantity-layer-list .check-row")].find(
    (node) => node.textContent?.replace(/\s+/g, " ").trim() === name,
  );
  if (!row) throw new Error(`missing measurement layer ${name}`);
  return row.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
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

describe("takeoff workspace Beställning", () => {
  it("mounts the existing quantities panel, summary, notices and no trace controls", () => {
    store.setProject(makeOrderProject(), null);
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace({ view: "order" })).toBe(true);

    expect(view().hidden).toBe(false);
    expect(view().querySelector(".tws-order-host > .quantity-panel")).toBeTruthy();
    expect(view().querySelector(".quantity-kpis")).toBeTruthy();
    expect(view().querySelector(".quantity-filters")).toBeTruthy();
    expect(view().querySelector(".quantity-table")).toBeTruthy();
    // The trace inspector is L4b, so no trace buttons are rendered.
    expect(view().querySelector(".quantity-kpi-trace, .quantity-order-trace")).toBeNull();
    expect(view().querySelector(".quantity-table tbody button")).toBeNull();
    expect(kpis()).toHaveLength(4);
    expect([kpiText(0), kpiText(1), kpiText(2), kpiText(3)]).toEqual(["1m²", "1m²", "2", "1m"]);
    expect(rows()).toHaveLength(2);
    expect(rows().map((row) => row.textContent)).toEqual([
      expect.stringContaining("Floor"),
      expect.stringContaining("Wall"),
    ]);
    expect(rows()[0].textContent).toContain("Office");
    expect(rows()[1].textContent).toContain("Kitchen");

    const notice = view().querySelector<HTMLElement>(".quantity-notice")!;
    expect(notice.getAttribute("role")).toBe("status");
    expect(notice.textContent).toContain(t("quantity.hiddenExcluded", { count: 1 }));
    expect(notice.textContent).toContain(t("quantity.uncalibratedExcluded", { count: 1 }));
    expect(notice.textContent).toContain(t("quantity.takeoffExcluded", { count: 1 }));

    toggleHidden();
    expect(kpiText(3)).toBe("1.5m");
    expect(rows().map((row) => row.lastElementChild?.textContent)).toEqual(["1", "2"]);
    const hiddenNotice = view().querySelector<HTMLElement>(".quantity-notice")!;
    expect(hiddenNotice.textContent).toContain(t("quantity.hiddenIncludedWarning"));
    expect(hiddenNotice.textContent).not.toContain(t("quantity.hiddenExcluded", { count: 1 }));
    expect(hiddenNotice.textContent).toContain(t("quantity.takeoffExcluded", { count: 1 }));
    toggleHidden();
    expect(kpiText(3)).toBe("1m");
  });

  it("updates derived summary live for page, category, room, layers and reset without writing", () => {
    const project = makeOrderProject();
    store.setProject(project, null);
    const before = {
      revision: store.revision,
      dirty: store.dirty,
      project: JSON.stringify(store.project),
    };
    mounted = mountWorkspace();
    openTakeoffWorkspace({ view: "order" });
    const floor = project.categories.find((entry) => entry.name === "Floor")!;
    const firstLayer = layersForKind(project, "measure")[0];
    const secondLayer = layersForKind(project, "measure")[1];

    setSelect("quantity.filterPage", "all");
    expect(kpiText(3)).toBe("3m");
    expect(rows()).toHaveLength(2);

    layerInput(firstLayer.name).click();
    expect(layerInput(firstLayer.name).checked).toBe(false);
    expect(layerInput(secondLayer.name).checked).toBe(true);
    expect(kpiText(3)).toBe("2m");
    expect(kpiText(2)).toBe("1");
    expect(kpiText(1)).toBe("0");
    expect(rows()).toHaveLength(1);
    expect(rows()[0].textContent).toContain("Kitchen");
    layerInput(firstLayer.name).click();
    expect(layerInput(firstLayer.name).checked).toBe(true);
    expect(kpiText(3)).toBe("3m");
    expect(rows()).toHaveLength(2);

    setSelect("quantity.filterPage", "current");
    expect(kpiText(3)).toBe("1m");
    setSelect("quantity.filterCategory", floor.id);
    expect(kpiText(2)).toBe("1");
    expect(kpiText(3)).toBe("0");
    expect(kpiText(1)).toBe("1m²");
    expect(rows()[0].textContent).toContain("Office");

    setSelect("quantity.filterCategory", "");
    setRoom("Office");
    expect(kpiText(2)).toBe("1");
    expect(kpiText(3)).toBe("0");
    expect(kpiText(1)).toBe("1m²");
    expect(view().querySelector(".quantity-notice")).toBeNull();
    setRoom("Kitchen");
    expect(kpiText(2)).toBe("1");
    expect(kpiText(3)).toBe("1m");
    expect(kpiText(1)).toBe("0");
    expect(rows()[0].textContent).toContain("Kitchen");

    view().querySelector<HTMLButtonElement>(".quantity-filter-actions .btn")!.click();
    expect(kpiText(2)).toBe("2");
    expect(kpiText(3)).toBe("1m");
    expect(kpiText(1)).toBe("1m²");
    expect(roomInput().value).toBe("");
    expect(select("quantity.filterCategory").value).toBe("");
    expect(select("quantity.filterPage").value).toBe("current");
    expect([store.revision, store.dirty]).toEqual([before.revision, before.dirty]);
    expect(JSON.stringify(store.project)).toBe(before.project);
  });

  it("mounts and unmounts the quantities panel across views, close, filters and identity reset", () => {
    const project = makeOrderProject("project_a");
    store.setProject(project, null);
    const showExcluded = vi.fn();
    mounted = mountWorkspace({ showTakeoffExcludedMarkups: showExcluded });
    expect(openTakeoffWorkspace({ view: "order" })).toBe(true);
    expect(quantityPanelState.activeContainer).toBeTruthy();
    expect(quantityPanelState.onShowTakeoffExcluded).toBeTypeOf("function");

    const floor = project.categories.find((entry) => entry.name === "Floor")!;
    setSelect("quantity.filterCategory", floor.id);
    setRoom("Office");
    expect(rows()).toHaveLength(1);

    tab(mounted.host, "schedules").click();
    expect(quantityPanelState.activeContainer).toBeNull();
    expect(quantityPanelState.onShowTakeoffExcluded).toBeNull();
    expect(view().querySelector(".quantity-panel")).toBeNull();
    tab(mounted.host, "order").click();
    expect(quantityPanelState.activeContainer).toBeTruthy();
    expect(select("quantity.filterCategory").value).toBe(floor.id);
    expect(roomInput().value).toBe("Office");
    expect(rows()).toHaveLength(1);

    (tws(mounted.host).querySelector(".tws-back") as HTMLButtonElement).click();
    expect(mounted.host.hidden).toBe(true);
    expect(quantityPanelState.activeContainer).toBeNull();
    expect(quantityPanelState.onShowTakeoffExcluded).toBeNull();
    expect(openTakeoffWorkspace()).toBe(true);
    expect(tab(mounted.host, "order").getAttribute("aria-selected")).toBe("true");
    expect(roomInput().value).toBe("Office");
    expect(rows()).toHaveLength(1);

    store.setProject(makeOrderProject("project_b"), null);
    expect(mounted.controller.session.view).toBe("schedules");
    expect(quantityPanelState.activeContainer).toBeNull();
    tab(mounted.host, "order").click();
    expect(quantityPanelState.activeContainer).toBeTruthy();
    expect(roomInput().value).toBe("");
    expect(select("quantity.filterCategory").value).toBe("");
    expect(select("quantity.filterPage").value).toBe("current");
    expect(kpiText(2)).toBe("2");
    expect(kpiText(3)).toBe("1m");
  });

  it("relabels Beställning on language change and keeps the quantities panel and filter alive", async () => {
    store.setProject(makeOrderProject(), null);
    mounted = mountWorkspace();
    openTakeoffWorkspace({ view: "order" });
    setRoom("Office");
    expect(rows()).toHaveLength(1);

    await setLanguagePreference("sv");
    expect(tab(mounted.host, "order").getAttribute("aria-selected")).toBe("true");
    expect(tws(mounted.host).querySelector("#tws-heading-order")?.textContent).toBe("Beställning");
    expect(
      mounted.host.querySelector<HTMLButtonElement>("#tws-order-export-csv")?.textContent,
    ).toBe("Exportera CSV…");
    expect(
      mounted.host.querySelector<HTMLButtonElement>("#tws-order-export-xlsx")?.textContent,
    ).toBe("Exportera Excel…");
    expect(
      mounted.host.querySelector<HTMLButtonElement>("#tws-order-export-pdf")?.textContent,
    ).toBe("Exportera PDF…");
    expect(quantityPanelState.activeContainer).toBeTruthy();
    expect(roomInput().value).toBe("Office");
    expect(rows()).toHaveLength(1);

    await setLanguagePreference("en");
    expect(roomInput().value).toBe("Office");
    expect(rows()).toHaveLength(1);
  });
});
