// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { altShortcut } from "../src/app/altShortcuts";
import { summaryShortcut, toggleSummaryFlow } from "../src/app/summaryFlow";
import * as takeoffWorkspaceWiring from "../src/app/takeoffWorkspaceWiring";
import { closeAllDialogs } from "../src/features/dialogHost";
import { isSummaryOpen, setSummaryOpen } from "../src/features/schedules";
import { isTakeoffWorkspaceOpen } from "../src/features/takeoffWorkspace";
import { currentLocale, setLanguagePreference, t } from "../src/i18n";
import type { ScheduleDefinition } from "../src/model/types";
import { store } from "../src/state/store";
import { renderInspector } from "../src/ui/inspector";
import type { PanelActions } from "../src/ui/panels";
import type { ShellRefs } from "../src/ui/shell";
import { closeMenus, createMenuBar, setMenuActions } from "../src/ui/topMenu";
import {
  makeWorkspaceProject,
  mountWorkspace,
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

function keyEvent(code: string): KeyboardEvent {
  return { altKey: true, code, preventDefault: vi.fn() } as unknown as KeyboardEvent;
}

function menuActions(overrides: Partial<PanelActions> = {}): PanelActions {
  const implemented: Record<string, unknown> = {
    openWorkspace: vi.fn(),
    openQuantities: vi.fn(),
    openSpaces: vi.fn(),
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

function openViewMenu(bar: HTMLElement): void {
  closeMenus();
  bar.querySelector<HTMLButtonElement>('[data-menu="view"]')!.click();
}

function menuItem(label: string): HTMLButtonElement {
  const item = [...document.querySelectorAll<HTMLButtonElement>(".menu-panel .menu-item")].find(
    (node) => node.querySelector(".menu-label")?.textContent === label,
  );
  if (!item) throw new Error(`missing View menu item ${label}`);
  return item;
}

function openViewBar(actions: PanelActions): HTMLElement {
  const bar = createMenuBar();
  document.body.append(bar);
  setMenuActions(actions);
  openViewMenu(bar);
  return bar;
}

function oldShellPresent(): boolean {
  return Boolean(
    document.querySelector(
      ".takeoff-dialog-window, .takeoff-settings-window, .spaces-window, .quantity-dialog, .modal",
    ),
  );
}

function back(host: HTMLElement): void {
  (tws(host).querySelector(".tws-back") as HTMLButtonElement).click();
  expect(isTakeoffWorkspaceOpen()).toBe(false);
}

function mountDock(actions: PanelActions): HTMLElement {
  setSummaryOpen(true);
  const inspector = document.createElement("aside");
  document.body.append(inspector);
  renderInspector({ inspector } as unknown as ShellRefs, actions);
  return inspector;
}

function dockSettings(inspector: HTMLElement): HTMLButtonElement {
  const settings = inspector.querySelector<HTMLButtonElement>(".schedules-dock-settings");
  if (!settings) throw new Error("missing dock settings gear");
  expect(settings.title).toBe(t("schedules.dock.settings"));
  expect(settings.getAttribute("aria-label")).toBe(t("schedules.dock.settings"));
  return settings;
}

afterEach(async () => {
  closeMenus();
  closeAllDialogs();
  setSummaryOpen(false);
  mounted?.controller.dispose();
  mounted = null;
  store.setReadOnly(false);
  store.closeProject();
  document.querySelectorAll(".popover, .dialog-layer, .menu-root").forEach((node) => node.remove());
  for (const child of [...document.body.children]) {
    if (child.classList.contains("toast-stack")) child.replaceChildren();
    else child.remove();
  }
  if (currentLocale() !== "en") await setLanguagePreference("en");
});

describe("takeoff workspace legacy dock and menu cutover", () => {
  it("routes the View settings, workspace, Order and Spaces aliases to workspace views", async () => {
    const project = makeWorkspaceProject();
    store.setProject(project, null);
    const before = { revision: store.revision, dirty: store.dirty };
    const projectJson = JSON.stringify(project);
    mounted = mountWorkspace();
    const openQuantities = vi.fn(takeoffWorkspaceWiring.openOrder);
    const openSpaces = vi.fn(takeoffWorkspaceWiring.openSpaces);
    const openWorkspace = vi.fn(takeoffWorkspaceWiring.openWorkspace);
    const actions = menuActions({ openQuantities, openSpaces, openWorkspace });
    const bar = openViewBar(actions);

    expect(menuItem("Takeoff settings…").disabled).toBe(false);
    expect(menuItem("Open takeoff workspace…").disabled).toBe(false);
    menuItem("Takeoff settings…").click();
    expect(isTakeoffWorkspaceOpen()).toBe(true);
    expect(tab(mounted.host, "definitions").getAttribute("aria-selected")).toBe("true");
    expect(sectionButton(mounted.host, "objects").getAttribute("aria-pressed")).toBe("true");
    expect(oldShellPresent()).toBe(false);
    back(mounted.host);

    openViewMenu(bar);
    menuItem("Open takeoff workspace…").click();
    expect(isTakeoffWorkspaceOpen()).toBe(true);
    expect(tab(mounted.host, "definitions").getAttribute("aria-selected")).toBe("true");
    expect(sectionButton(mounted.host, "objects").getAttribute("aria-pressed")).toBe("true");
    expect(oldShellPresent()).toBe(false);
    back(mounted.host);

    openViewMenu(bar);
    expect(menuItem("Order…").querySelector(".menu-shortcut")?.textContent).toBe("Ctrl+Alt+Q");
    expect(menuItem("Spaces…").querySelector(".menu-shortcut")?.textContent).toBe("Ctrl+Alt+R");
    menuItem("Order…").click();
    expect(openQuantities).toHaveBeenCalledTimes(1);
    expect(isTakeoffWorkspaceOpen()).toBe(true);
    expect(tab(mounted.host, "order").getAttribute("aria-selected")).toBe("true");
    expect(document.querySelector(".quantity-panel")).toBeTruthy();
    expect(document.querySelector(".quantity-dialog, .modal, .spaces-window")).toBeNull();
    back(mounted.host);

    openViewMenu(bar);
    menuItem("Spaces…").click();
    expect(openSpaces).toHaveBeenCalledTimes(1);
    expect(isTakeoffWorkspaceOpen()).toBe(true);
    expect(tab(mounted.host, "spaces").getAttribute("aria-selected")).toBe("true");
    expect(document.querySelector(".spaces-register-root")).toBeTruthy();
    expect(document.querySelector(".spaces-window, .quantity-dialog, .modal")).toBeNull();
    back(mounted.host);
    expect([store.revision, store.dirty]).toEqual([before.revision, before.dirty]);
    expect(JSON.stringify(store.project)).toBe(projectJson);

    await setLanguagePreference("sv");
    const svOpenQuantities = vi.fn(takeoffWorkspaceWiring.openOrder);
    const svOpenSpaces = vi.fn(takeoffWorkspaceWiring.openSpaces);
    const svActions = menuActions({
      openQuantities: svOpenQuantities,
      openSpaces: svOpenSpaces,
      openWorkspace: takeoffWorkspaceWiring.openWorkspace,
    });
    const svBar = openViewBar(svActions);
    expect(menuItem("Mängdning – inställningar…").disabled).toBe(false);
    expect(menuItem("Öppna mängdytan…").disabled).toBe(false);
    menuItem("Mängdning – inställningar…").click();
    expect(isTakeoffWorkspaceOpen()).toBe(true);
    expect(tab(mounted.host, "definitions").getAttribute("aria-selected")).toBe("true");
    expect(sectionButton(mounted.host, "objects").getAttribute("aria-pressed")).toBe("true");
    expect(oldShellPresent()).toBe(false);
    back(mounted.host);

    openViewMenu(svBar);
    menuItem("Öppna mängdytan…").click();
    expect(isTakeoffWorkspaceOpen()).toBe(true);
    expect(tab(mounted.host, "definitions").getAttribute("aria-selected")).toBe("true");
    expect(sectionButton(mounted.host, "objects").getAttribute("aria-pressed")).toBe("true");
    back(mounted.host);

    openViewMenu(svBar);
    expect(menuItem("Beställning…").querySelector(".menu-shortcut")?.textContent).toBe(
      "Ctrl+Alt+Q",
    );
    expect(menuItem("Utrymmen…").querySelector(".menu-shortcut")?.textContent).toBe("Ctrl+Alt+R");
    menuItem("Beställning…").click();
    expect(tab(mounted.host, "order").getAttribute("aria-selected")).toBe("true");
    back(mounted.host);
    openViewMenu(svBar);
    menuItem("Utrymmen…").click();
    expect(tab(mounted.host, "spaces").getAttribute("aria-selected")).toBe("true");
    back(mounted.host);
    expect(svOpenQuantities).toHaveBeenCalledTimes(1);
    expect(svOpenSpaces).toHaveBeenCalledTimes(1);

    expect(altShortcut(keyEvent("KeyQ"), svActions)).toBe(true);
    expect(tab(mounted.host, "order").getAttribute("aria-selected")).toBe("true");
    expect(altShortcut(keyEvent("KeyR"), svActions)).toBe(true);
    expect(tab(mounted.host, "spaces").getAttribute("aria-selected")).toBe("true");
    expect(svOpenQuantities).toHaveBeenCalledTimes(2);
    expect(svOpenSpaces).toHaveBeenCalledTimes(2);
    expect(oldShellPresent()).toBe(false);
  });

  it("opens workspace from the dock gear and Open workspace button", () => {
    const project = makeWorkspaceProject();
    const layer = project.layers.find((entry) => entry.items.length > 0)!;
    const item = layer.items[0];
    store.setProject(project, null);
    store.setPage(2);
    store.setSelection({ layerId: layer.id, itemId: item.id });
    const before = {
      revision: store.revision,
      dirty: store.dirty,
      page: store.ui.page,
      selection: store.ui.selection.map((ref) => ({ ...ref })),
      project: JSON.stringify(project),
    };
    mounted = mountWorkspace();
    const inspector = mountDock(menuActions());

    const workspaceButton = inspector.querySelector<HTMLButtonElement>(
      ".schedules-takeoff-workspace",
    )!;
    expect(workspaceButton.textContent?.trim()).toBe(t("schedules.dock.open"));
    expect(workspaceButton.title).toBe(t("schedules.dock.openTitle"));
    expect(inspector.querySelector(".schedules-more")).toBeNull();
    expect(inspector.querySelector(".schedules-preview")).toBeNull();
    expect(inspector.querySelector(".schedules-chips")).toBeNull();
    workspaceButton.click();
    expect(isTakeoffWorkspaceOpen()).toBe(true);
    expect(tab(mounted.host, "schedules").getAttribute("aria-selected")).toBe("true");
    expect(oldShellPresent()).toBe(false);
    back(mounted.host);

    const settings = dockSettings(inspector);
    expect(settings.disabled).toBe(false);
    settings.click();
    expect(isTakeoffWorkspaceOpen()).toBe(true);
    expect(tab(mounted.host, "definitions").getAttribute("aria-selected")).toBe("true");
    expect(sectionButton(mounted.host, "objects").getAttribute("aria-pressed")).toBe("true");
    expect(oldShellPresent()).toBe(false);
    back(mounted.host);
    expect(store.ui.page).toBe(before.page);
    expect(store.ui.selection).toEqual(before.selection);
    expect([store.revision, store.dirty]).toEqual([before.revision, before.dirty]);
    expect(JSON.stringify(store.project)).toBe(before.project);
  });

  it("keeps both dock workspace entries usable read-only with no refusal toast or old shell", () => {
    store.setProject(makeWorkspaceProject(), null);
    store.setReadOnly(true);
    mounted = mountWorkspace();
    const inspector = mountDock(menuActions());

    const workspaceButton = inspector.querySelector<HTMLButtonElement>(
      ".schedules-takeoff-workspace",
    )!;
    expect(workspaceButton.textContent?.trim()).toBe(t("schedules.dock.open"));
    expect(workspaceButton.title).toBe(t("schedules.dock.openTitle"));
    expect(workspaceButton.disabled).toBe(false);
    workspaceButton.click();
    expect(isTakeoffWorkspaceOpen()).toBe(true);
    expect(tab(mounted.host, "schedules").getAttribute("aria-selected")).toBe("true");
    expect(tws(mounted.host).querySelector<HTMLElement>(".tws-viewonly")!.hidden).toBe(false);
    expect(document.querySelectorAll(".toast-stack *")).toHaveLength(0);
    expect(oldShellPresent()).toBe(false);
    back(mounted.host);

    const settings = dockSettings(inspector);
    expect(settings.disabled).toBe(false);
    settings.click();
    expect(isTakeoffWorkspaceOpen()).toBe(true);
    expect(tab(mounted.host, "definitions").getAttribute("aria-selected")).toBe("true");
    expect(sectionButton(mounted.host, "objects").getAttribute("aria-pressed")).toBe("true");
    expect(tws(mounted.host).querySelector<HTMLElement>(".tws-viewonly")!.hidden).toBe(false);
    expect(tws(mounted.host).querySelector(".view-only-note")?.textContent).toBe(
      t("viewOnly.panelNote"),
    );
    expect(document.querySelectorAll(".toast-stack *")).toHaveLength(0);
    expect(oldShellPresent()).toBe(false);
    back(mounted.host);
  });

  it("repaints the dock preview through renderInspector when the schedule selector changes", () => {
    const project = makeWorkspaceProject();
    const first = project.schedules[0];
    const measureLayer = project.layers.find(
      (layer) => layer.kind === "measure" && layer.items.length > 0,
    )!;
    const template = measureLayer.items[0];
    const wallId = template.categoryId!;
    const floorId = project.categories.find((category) => category.id !== wallId)!.id;
    template.label = "Wall row";
    measureLayer.items.push({
      ...template,
      id: "item_floor",
      label: "Floor row",
      categoryId: floorId,
    });
    const second: ScheduleDefinition = {
      id: "sched_second",
      name: "Floor table",
      source: "measurements",
      rowMode: "items",
      columns: [
        { id: "s_floor_1", field: "label", visible: true },
        { id: "s_floor_2", field: "value", visible: true },
      ],
      filters: { categoryIds: [floorId] },
      createdAt: first.createdAt,
      updatedAt: first.updatedAt,
    };
    project.schedules.push(second);
    store.setProject(project, null);
    const before = {
      revision: store.revision,
      dirty: store.dirty,
      project: JSON.stringify(store.project),
    };

    setSummaryOpen(true);
    const inspector = document.createElement("aside");
    document.body.append(inspector);
    const actions: PanelActions = menuActions({
      refresh: () => renderInspector({ inspector } as unknown as ShellRefs, actions),
    });
    renderInspector({ inspector } as unknown as ShellRefs, actions);

    const rows = () => [
      ...inspector.querySelectorAll<HTMLElement>(".schedules-dock-table tbody tr.schedules-row"),
    ];
    expect(rows()).toHaveLength(2);
    expect(rows().map((row) => row.textContent)).toEqual([
      expect.stringContaining("Wall row"),
      expect.stringContaining("Floor row"),
    ]);
    const select = inspector.querySelector<HTMLSelectElement>(".schedules-schedule-select")!;
    expect(select.value).toBe("sched_hub");
    select.value = "sched_second";
    select.dispatchEvent(new Event("change", { bubbles: true }));

    expect(inspector.querySelector<HTMLSelectElement>(".schedules-schedule-select")?.value).toBe(
      "sched_second",
    );
    expect(rows()).toHaveLength(1);
    expect(rows()[0].textContent).toContain("Floor row");
    expect(rows()[0].textContent).not.toContain("Wall row");
    expect(inspector.querySelector(".schedules-dock-hint")?.textContent).toBe(
      t("schedules.dock.hint"),
    );
    expect([store.revision, store.dirty]).toEqual([before.revision, before.dirty]);
    expect(JSON.stringify(store.project)).toBe(before.project);
  });

  it("closes an open workspace before toggling the dock tab from Ctrl+Alt+S", () => {
    store.setProject(makeWorkspaceProject(), null);
    mounted = mountWorkspace();
    setSummaryOpen(false);
    expect(mounted.controller.open()).toBe(true);
    expect(isTakeoffWorkspaceOpen()).toBe(true);
    const refresh = vi.fn();

    const event = keyEvent("KeyS");
    expect(summaryShortcut(event, refresh)).toBe(true);
    expect(event.preventDefault).toHaveBeenCalled();
    expect(isTakeoffWorkspaceOpen()).toBe(false);
    expect(mounted.host.hidden).toBe(true);
    expect(isSummaryOpen()).toBe(true);
    expect(refresh).toHaveBeenCalledTimes(1);

    // Still works from the drawing: toggles the dock tab off and on again.
    expect(summaryShortcut(keyEvent("KeyS"), refresh)).toBe(true);
    expect(isSummaryOpen()).toBe(false);
    expect(summaryShortcut(keyEvent("KeyS"), refresh)).toBe(true);
    expect(isSummaryOpen()).toBe(true);

    // toggleSummaryFlow closes the open workspace before toggling as well.
    expect(mounted.controller.open()).toBe(true);
    expect(isTakeoffWorkspaceOpen()).toBe(true);
    toggleSummaryFlow(refresh);
    expect(isTakeoffWorkspaceOpen()).toBe(false);
    expect(mounted.host.hidden).toBe(true);
    expect(isSummaryOpen()).toBe(false);
    expect(refresh).toHaveBeenCalledTimes(4);
  });

  it("disables View legacy entries without a project and never opens the workspace", () => {
    mounted = mountWorkspace();
    const bar = openViewBar(menuActions());
    expect(menuItem("Takeoff settings…").disabled).toBe(true);
    expect(menuItem("Open takeoff workspace…").disabled).toBe(true);
    menuItem("Takeoff settings…").click();
    menuItem("Open takeoff workspace…").click();
    expect(isTakeoffWorkspaceOpen()).toBe(false);
    expect(mounted.host.hidden).toBe(true);
    openViewMenu(bar);
    expect(menuItem("Order…").disabled).toBe(true);
    expect(menuItem("Spaces…").disabled).toBe(true);
    menuItem("Order…").click();
    menuItem("Spaces…").click();
    expect(isTakeoffWorkspaceOpen()).toBe(false);
    expect(oldShellPresent()).toBe(false);
  });
});
