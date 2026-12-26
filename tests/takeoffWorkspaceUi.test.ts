// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { openTakeoffWorkspace } from "../src/features/takeoffWorkspace";
import { t } from "../src/i18n";
import { store } from "../src/state/store";
import { closeActiveModal } from "../src/ui/dialogs";
import {
  key,
  makeWorkspaceProject,
  mountWorkspace,
  panel,
  sectionButton,
  tab,
  tws,
  type MountedWorkspace,
} from "./helpers/takeoffWorkspace";

class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;

let mounted: MountedWorkspace | null = null;

afterEach(() => {
  closeActiveModal();
  mounted?.controller.dispose();
  mounted = null;
  store.setReadOnly(false);
  store.closeProject();
  document.querySelectorAll(".dialog-layer").forEach((node) => node.remove());
  for (const child of [...document.body.children]) {
    if (child.classList.contains("toast-stack")) child.replaceChildren();
    else child.remove();
  }
});

describe("takeoff workspace shell", () => {
  it("opens as a full-window view through the public entry without writing or losing the drawing state", () => {
    const project = makeWorkspaceProject();
    store.setProject(project, null);
    store.setPage(2);
    const layer = project.layers.find((entry) => entry.items.length > 0)!;
    const item = layer.items[0];
    store.setSelection({ layerId: layer.id, itemId: item.id });
    const before = {
      revision: store.revision,
      dirty: store.dirty,
      page: store.ui.page,
      selection: store.ui.selection.map((ref) => ({ ...ref })),
    };
    mounted = mountWorkspace();
    expect(mounted.host.hidden).toBe(true);

    expect(openTakeoffWorkspace()).toBe(true);
    expect(mounted.host.hidden).toBe(false);
    expect(mounted.toggles).toEqual([true]);
    expect(document.querySelector(".dlg, .modal")).toBeNull();

    const root = tws(mounted.host);
    expect(root.getAttribute("aria-labelledby")).toBe("tws-title");
    expect(root.querySelector("#tws-title")?.textContent).toBe(t("takeoffWorkspace.title"));
    const subtitle = root.querySelector(".tws-subtitle")?.textContent ?? "";
    expect(subtitle).toContain(project.name);
    expect(subtitle).toContain("2 pages");
    expect(subtitle).toContain("1 object");
    expect(root.querySelector(".tws-back")?.textContent?.trim()).toBe(t("takeoffWorkspace.back"));
    expect(root.querySelector("[data-tws-head-actions]")).toBeTruthy();
    expect(root.querySelector(".tws-gear")).toBeTruthy();
    expect(root.querySelectorAll('[role="tab"]')).toHaveLength(4);
    expect(root.querySelectorAll('[role="tabpanel"]')).toHaveLength(4);
    expect(tab(mounted.host, "schedules").getAttribute("aria-selected")).toBe("true");
    expect(panel(mounted.host, "schedules").hidden).toBe(false);
    expect(document.activeElement).toBe(tab(mounted.host, "schedules"));
    for (const view of ["schedules", "order", "spaces"]) {
      const viewPanel = panel(mounted.host, view);
      const rail = viewPanel.querySelector<HTMLElement>(`[data-tws-mount="${view}-rail"]`);
      const inspector = viewPanel.querySelector<HTMLElement>(
        `[data-tws-mount="${view}-inspector"]`,
      );
      expect(rail).toBeTruthy();
      expect(inspector).toBeTruthy();
      expect(viewPanel.querySelector(`[data-tws-mount="${view}-center"]`)).toBeTruthy();
      const label = tab(mounted.host, view).querySelector("span")?.textContent ?? "";
      expect(rail?.getAttribute("aria-label")).toBe(
        view === "order"
          ? t("takeoffWorkspace.order.filtersAria")
          : t("takeoffWorkspace.railAria", { view: label }),
      );
      expect(inspector?.getAttribute("aria-label")).toBe(
        t("takeoffWorkspace.inspectorAria", { view: label }),
      );
      expect(rail?.getAttribute("aria-label")).not.toBe(inspector?.getAttribute("aria-label"));
      if (view === "schedules") {
        expect(viewPanel.querySelector(".tws-sched-rail")).toBeTruthy();
        expect(viewPanel.textContent).not.toContain(t("takeoffWorkspace.view.placeholder"));
      } else if (view === "order" || view === "spaces") {
        expect(viewPanel.textContent).not.toContain(t("takeoffWorkspace.view.placeholder"));
      } else {
        expect(viewPanel.textContent).toContain(t("takeoffWorkspace.view.placeholder"));
      }
    }
    const definitionsPanel = panel(mounted.host, "definitions");
    expect(definitionsPanel.hidden).toBe(true);
    expect(definitionsPanel.querySelector('[data-tws-mount="definitions-rail"]')).toBeTruthy();
    expect(definitionsPanel.querySelector('[data-tws-mount="definitions-center"]')).toBeTruthy();
    expect(definitionsPanel.textContent).toContain(t("takeoffWorkspace.tab.definitions"));
    expect(definitionsPanel.textContent).not.toContain(t("takeoffWorkspace.view.placeholder"));
    expect(root.querySelector(".takeoff-objects")).toBeNull();
    expect(root.querySelector('[data-tws-tab="tables"]')).toBeNull();
    expect(root.querySelector(".tws-tabs")?.textContent).not.toContain("Schema");

    // Switching views and explicit targets is session-only and never mutates the project.
    tab(mounted.host, "order").click();
    expect(panel(mounted.host, "order").querySelector(".quantity-panel")).toBeTruthy();
    tab(mounted.host, "definitions").click();
    expect(panel(mounted.host, "definitions").hidden).toBe(false);
    openTakeoffWorkspace({ view: "definitions", section: "fields" });
    expect(mounted.controller.session.definitionsSection).toBe("fields");
    expect(store.revision).toBe(before.revision);
    expect(store.dirty).toBe(before.dirty);

    (root.querySelector(".tws-back") as HTMLButtonElement).click();
    expect(mounted.host.hidden).toBe(true);
    expect(mounted.toggles).toEqual([true, false]);
    expect(store.revision).toBe(before.revision);
    expect(store.dirty).toBe(before.dirty);
    expect(store.ui.page).toBe(before.page);
    expect(store.ui.selection).toEqual(before.selection);
  });

  it("keeps accessible tab semantics, keyboard navigation and the secondary Definitioner entry", () => {
    const project = makeWorkspaceProject();
    store.setProject(project, null);
    mounted = mountWorkspace();
    openTakeoffWorkspace();
    const root = tws(mounted.host);
    const tablist = root.querySelector<HTMLElement>(".tws-tabs")!;
    expect(tablist.getAttribute("role")).toBe("tablist");
    expect(tablist.getAttribute("aria-label")).toBe(t("takeoffWorkspace.tabsAria"));
    const tabs = [...root.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
    expect(tabs.map((entry) => entry.querySelector("span")?.textContent)).toEqual([
      t("takeoffWorkspace.tab.schedules"),
      t("takeoffWorkspace.tab.order"),
      t("takeoffWorkspace.tab.spaces"),
      t("takeoffWorkspace.tab.definitions"),
    ]);
    const definitionsTab = tab(mounted.host, "definitions");
    expect(definitionsTab.classList.contains("is-utility")).toBe(true);
    expect(tabs[tabs.length - 1]).toBe(definitionsTab);
    expect(root.querySelector('[data-tws-tab="tables"]')).toBeNull();

    tab(mounted.host, "schedules").focus();
    key(document.activeElement as HTMLElement, "ArrowRight");
    expect(document.activeElement).toBe(tab(mounted.host, "order"));
    expect(tab(mounted.host, "order").getAttribute("aria-selected")).toBe("true");
    expect(panel(mounted.host, "order").hidden).toBe(false);
    key(document.activeElement as HTMLElement, "End");
    expect(document.activeElement).toBe(definitionsTab);
    expect(definitionsTab.getAttribute("aria-selected")).toBe("true");
    key(document.activeElement as HTMLElement, "Home");
    expect(document.activeElement).toBe(tab(mounted.host, "schedules"));
    expect(tab(mounted.host, "schedules").getAttribute("aria-selected")).toBe("true");

    const orderTab = tab(mounted.host, "order");
    orderTab.focus();
    key(orderTab, " ");
    expect(orderTab.getAttribute("aria-selected")).toBe("true");
    const spacesTab = tab(mounted.host, "spaces");
    spacesTab.focus();
    key(spacesTab, "Enter");
    expect(spacesTab.getAttribute("aria-selected")).toBe("true");

    const gear = root.querySelector<HTMLButtonElement>(".tws-gear")!;
    gear.click();
    expect(tab(mounted.host, "definitions").getAttribute("aria-selected")).toBe("true");
    expect(panel(mounted.host, "definitions").hidden).toBe(false);
    expect(gear.getAttribute("aria-pressed")).toBe("true");
    expect(sectionButton(mounted.host, "objects").getAttribute("aria-pressed")).toBe("true");
    expect(root.querySelector(".takeoff-objects")).toBeTruthy();
    expect(root.querySelectorAll("[data-defs-section]")).toHaveLength(3);
    expect(document.activeElement).toBe(root.querySelector<HTMLElement>(".takeoff-objects h3"));
    expect(mounted.controller.session.definitionsSection).toBe("objects");

    // The gear always opens Definitioner · Objekt, including from another section.
    openTakeoffWorkspace({ view: "definitions", section: "fields" });
    expect(sectionButton(mounted.host, "fields").getAttribute("aria-pressed")).toBe("true");
    gear.click();
    expect(sectionButton(mounted.host, "objects").getAttribute("aria-pressed")).toBe("true");
  });

  it("applies an explicit view target and falls back to the destination heading", () => {
    const project = makeWorkspaceProject();
    store.setProject(project, null);
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace({ view: "spaces" })).toBe(true);
    expect(tab(mounted.host, "spaces").getAttribute("aria-selected")).toBe("true");
    expect(panel(mounted.host, "spaces").hidden).toBe(false);
    expect(document.activeElement).toBe(
      tws(mounted.host).querySelector<HTMLElement>("#tws-heading-spaces"),
    );
    expect(mounted.controller.session.view).toBe("spaces");
    openTakeoffWorkspace({ view: "order", focusId: "missing", pulse: true });
    expect(tab(mounted.host, "order").getAttribute("aria-selected")).toBe("true");
    const heading = tws(mounted.host).querySelector<HTMLElement>("#tws-heading-order")!;
    expect(document.activeElement).toBe(heading);
    expect(heading.classList.contains("defs-attention")).toBe(true);
  });
});
