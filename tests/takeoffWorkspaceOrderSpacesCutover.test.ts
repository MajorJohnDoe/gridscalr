// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { altShortcut } from "../src/app/altShortcuts";
import * as takeoffWorkspaceWiring from "../src/app/takeoffWorkspaceWiring";
import { closeAllDialogs } from "../src/features/dialogHost";
import {
  quantityPanelState,
  resetQuantityPanelFilters,
  unmountQuantities,
} from "../src/features/quantities";
import { isTakeoffWorkspaceOpen, openTakeoffWorkspace } from "../src/features/takeoffWorkspace";
import { currentLocale, setLanguagePreference, t } from "../src/i18n";
import { store } from "../src/state/store";
import { closeMenus, createMenuBar, setMenuActions } from "../src/ui/topMenu";
import type { PanelActions } from "../src/ui/panels";
import { makeOrderProject } from "./helpers/takeoffWorkspaceOrder";
import { standardProject } from "./helpers/takeoffWorkspaceSpaces";
import { mountWorkspace, panel, tab, tws, type MountedWorkspace } from "./helpers/takeoffWorkspace";

class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;

let mounted: MountedWorkspace | null = null;

function keyEvent(code: string): KeyboardEvent {
  return { altKey: true, code, preventDefault: vi.fn() } as unknown as KeyboardEvent;
}

function actions(overrides: Partial<PanelActions> = {}): PanelActions {
  const implemented: Record<string, unknown> = {
    openWorkspace: takeoffWorkspaceWiring.openWorkspace,
    openQuantities: takeoffWorkspaceWiring.openOrder,
    openSpaces: takeoffWorkspaceWiring.openSpaces,
    isSplitViewOpen: () => false,
    hasReferenceSession: () => false,
    ...overrides,
  };
  return new Proxy(implemented, {
    get(target, property) {
      return property in target ? target[property as string] : vi.fn(() => false);
    },
  }) as unknown as PanelActions;
}

function menuItem(label: string): HTMLButtonElement {
  const item = [...document.querySelectorAll<HTMLButtonElement>(".menu-panel .menu-item")].find(
    (node) => node.querySelector(".menu-label")?.textContent === label,
  );
  if (!item) throw new Error(`missing View menu item ${label}`);
  return item;
}

function openBar(menuActions: PanelActions): HTMLElement {
  closeMenus();
  const bar = createMenuBar();
  document.body.append(bar);
  setMenuActions(menuActions);
  bar.querySelector<HTMLButtonElement>('[data-menu="view"]')!.click();
  return bar;
}

function openView(bar: HTMLElement, label: string): void {
  closeMenus();
  bar.querySelector<HTMLButtonElement>('[data-menu="view"]')!.click();
  menuItem(label).click();
}

function back(host: HTMLElement): void {
  (tws(host).querySelector(".tws-back") as HTMLButtonElement).click();
  expect(isTakeoffWorkspaceOpen()).toBe(false);
}

function oldShellPresent(): boolean {
  return Boolean(
    document.querySelector(
      ".takeoff-dialog-window, .takeoff-settings-window, .spaces-window, .quantity-dialog, .modal",
    ),
  );
}

afterEach(async () => {
  closeMenus();
  closeAllDialogs();
  unmountQuantities();
  resetQuantityPanelFilters();
  mounted?.controller.dispose();
  mounted = null;
  takeoffWorkspaceWiring.dispose();
  store.setReadOnly(false);
  store.closeProject();
  document.querySelectorAll(".dialog-layer, .popover, .menu-root").forEach((node) => node.remove());
  for (const child of [...document.body.children]) {
    if (child.classList.contains("toast-stack")) child.replaceChildren();
    else child.remove();
  }
  if (currentLocale() !== "en") await setLanguagePreference("en");
});

describe("Order and Spaces cutover to the takeoff workspace", () => {
  it("opens Beställning and Utrymmen from View aliases, Q/R and the workspace with intact drawing state", async () => {
    const { project, kitchen } = standardProject();
    const layer = project.layers.find((entry) => entry.items.length > 0)!;
    const item = layer.items[0];
    store.setProject(project, null);
    store.setPage(2);
    store.setSelection({ layerId: layer.id, itemId: item.id });
    const before = {
      revision: store.revision,
      dirty: store.dirty,
      page: store.ui.page,
      selection: store.ui.selection.map((entry) => ({ ...entry })),
      project: JSON.stringify(project),
    };
    mounted = mountWorkspace();
    const openOrder = vi.fn(takeoffWorkspaceWiring.openOrder);
    const openSpaces = vi.fn(takeoffWorkspaceWiring.openSpaces);
    const menuActions = actions({ openQuantities: openOrder, openSpaces });
    const bar = openBar(menuActions);
    expect(menuItem("Order…").querySelector(".menu-shortcut")?.textContent).toBe("Ctrl+Alt+Q");
    expect(menuItem("Spaces…").querySelector(".menu-shortcut")?.textContent).toBe("Ctrl+Alt+R");
    closeMenus();

    openView(bar, "Order…");
    expect(openOrder).toHaveBeenCalledTimes(1);
    expect(isTakeoffWorkspaceOpen()).toBe(true);
    expect(tab(mounted.host, "order").getAttribute("aria-selected")).toBe("true");
    expect(panel(mounted.host, "order").querySelector(".quantity-panel")).toBeTruthy();
    expect(oldShellPresent()).toBe(false);
    expect(JSON.stringify(store.project)).toBe(before.project);
    expect([store.revision, store.dirty, store.ui.page]).toEqual([
      before.revision,
      before.dirty,
      before.page,
    ]);
    expect(store.ui.selection).toEqual(before.selection);
    back(mounted.host);

    openView(bar, "Spaces…");
    expect(openSpaces).toHaveBeenCalledTimes(1);
    expect(tab(mounted.host, "spaces").getAttribute("aria-selected")).toBe("true");
    const edit = panel(mounted.host, "spaces").querySelector<HTMLButtonElement>(
      `[aria-label="Edit ${kitchen.name}"]`,
    )!;
    expect(edit.disabled).toBe(false);
    edit.click();
    expect(
      panel(mounted.host, "spaces").querySelector<HTMLInputElement>('input[aria-label="Name"]'),
    ).toBeTruthy();
    expect(oldShellPresent()).toBe(false);
    back(mounted.host);
    expect(JSON.stringify(store.project)).toBe(before.project);
    expect([store.revision, store.dirty, store.ui.page]).toEqual([
      before.revision,
      before.dirty,
      before.page,
    ]);
    expect(store.ui.selection).toEqual(before.selection);

    expect(altShortcut(keyEvent("KeyQ"), menuActions)).toBe(true);
    expect(tab(mounted.host, "order").getAttribute("aria-selected")).toBe("true");
    expect(altShortcut(keyEvent("KeyR"), menuActions)).toBe(true);
    expect(tab(mounted.host, "spaces").getAttribute("aria-selected")).toBe("true");
    expect(openOrder).toHaveBeenCalledTimes(2);
    expect(openSpaces).toHaveBeenCalledTimes(2);
    expect(oldShellPresent()).toBe(false);

    openTakeoffWorkspace({ view: "schedules" });
    expect(tab(mounted.host, "schedules").getAttribute("aria-selected")).toBe("true");
    expect(altShortcut(keyEvent("KeyQ"), menuActions)).toBe(true);
    expect(tab(mounted.host, "order").getAttribute("aria-selected")).toBe("true");
    expect(altShortcut(keyEvent("KeyR"), menuActions)).toBe(true);
    expect(tab(mounted.host, "spaces").getAttribute("aria-selected")).toBe("true");
    expect(oldShellPresent()).toBe(false);
    expect(JSON.stringify(store.project)).toBe(before.project);
  });

  it("keeps both aliases readable in view-only with disabled editors and no refusal toast", async () => {
    store.setProject(makeOrderProject("project_ro"), null);
    store.setReadOnly(true);
    const before = {
      revision: store.revision,
      dirty: store.dirty,
      project: JSON.stringify(store.project),
    };
    mounted = mountWorkspace();

    takeoffWorkspaceWiring.openOrder();
    expect(tws(mounted.host).querySelector<HTMLElement>(".tws-viewonly")!.hidden).toBe(false);
    expect(panel(mounted.host, "order").querySelector(".quantity-panel")).toBeTruthy();
    expect(mounted.host.querySelector<HTMLButtonElement>("#tws-order-export-pdf")!.disabled).toBe(
      false,
    );
    expect(panel(mounted.host, "order").querySelector<HTMLSelectElement>("select")!.disabled).toBe(
      false,
    );
    expect(document.querySelectorAll(".toast-stack *")).toHaveLength(0);
    expect(oldShellPresent()).toBe(false);
    back(mounted.host);

    takeoffWorkspaceWiring.openSpaces();
    const view = panel(mounted.host, "spaces");
    const note = tws(mounted.host).querySelector<HTMLElement>(".tws-viewonly .view-only-note")!;
    expect(note.textContent).toBe(t("viewOnly.panelNote"));
    const add = view.querySelector<HTMLButtonElement>(".spaces-add")!;
    expect(add.disabled).toBe(true);
    expect(add.title).toBe(t("viewOnly.disabled"));
    expect(add.getAttribute("aria-describedby")).toBe(note.id);
    expect(view.querySelector<HTMLInputElement>(".spaces-search")!.disabled).toBe(false);
    expect(document.querySelectorAll(".toast-stack *")).toHaveLength(0);
    expect(oldShellPresent()).toBe(false);
    expect([store.revision, store.dirty]).toEqual([before.revision, before.dirty]);
    expect(JSON.stringify(store.project)).toBe(before.project);
    back(mounted.host);
  });

  it("keeps a single live Beställning panel across repeated aliases and closes on outside-takeoff Show", () => {
    store.setProject(makeOrderProject(), null);
    const showExcluded = vi.fn();
    mounted = mountWorkspace({ showTakeoffExcludedMarkups: showExcluded });

    takeoffWorkspaceWiring.openOrder();
    const firstContainer = quantityPanelState.activeContainer;
    const firstPanel = document.querySelector(".quantity-panel");
    expect(firstContainer).toBeTruthy();
    expect(firstPanel).toBeTruthy();
    expect(document.querySelectorAll(".quantity-panel")).toHaveLength(1);

    takeoffWorkspaceWiring.openOrder();
    openTakeoffWorkspace({ view: "order" });
    expect(altShortcut(keyEvent("KeyQ"), actions())).toBe(true);
    expect(document.querySelectorAll(".quantity-panel")).toHaveLength(1);
    expect(document.querySelector(".quantity-panel")).toBe(firstPanel);
    expect(quantityPanelState.activeContainer).toBe(firstContainer);
    expect(document.querySelector(".quantity-dialog")).toBeNull();

    tab(mounted.host, "schedules").click();
    tab(mounted.host, "order").click();
    expect(document.querySelectorAll(".quantity-panel")).toHaveLength(1);
    expect(quantityPanelState.activeContainer).toBeTruthy();

    const noticeShow = panel(mounted.host, "order").querySelector<HTMLButtonElement>(
      ".quantity-notice-action",
    )!;
    noticeShow.click();
    expect(showExcluded).toHaveBeenCalledTimes(1);
    expect(isTakeoffWorkspaceOpen()).toBe(false);
    expect(mounted.host.hidden).toBe(true);
    expect(quantityPanelState.activeContainer).toBeNull();
    expect(document.querySelector(".quantity-panel")).toBeNull();

    takeoffWorkspaceWiring.openOrder();
    expect(document.querySelectorAll(".quantity-panel")).toHaveLength(1);
    expect(quantityPanelState.activeContainer).toBeTruthy();
  });

  it("disables and safely ignores Order and Spaces without a project", () => {
    mounted = mountWorkspace();
    const menuActions = actions();
    const bar = openBar(menuActions);
    expect(menuItem("Order…").disabled).toBe(true);
    expect(menuItem("Spaces…").disabled).toBe(true);
    menuItem("Order…").click();
    closeMenus();
    bar.querySelector<HTMLButtonElement>('[data-menu="view"]')!.click();
    menuItem("Spaces…").click();
    expect(isTakeoffWorkspaceOpen()).toBe(false);
    expect(mounted.host.hidden).toBe(true);

    expect(() => takeoffWorkspaceWiring.openOrder()).not.toThrow();
    expect(() => takeoffWorkspaceWiring.openSpaces()).not.toThrow();
    const q = keyEvent("KeyQ");
    const r = keyEvent("KeyR");
    expect(() => altShortcut(q, menuActions)).not.toThrow();
    expect(() => altShortcut(r, menuActions)).not.toThrow();
    expect(q.preventDefault).toHaveBeenCalledTimes(1);
    expect(r.preventDefault).toHaveBeenCalledTimes(1);
    expect(isTakeoffWorkspaceOpen()).toBe(false);
    expect(oldShellPresent()).toBe(false);
  });
});
