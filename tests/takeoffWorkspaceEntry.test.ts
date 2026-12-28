// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { altShortcut } from "../src/app/altShortcuts";
import * as takeoffWorkspaceWiring from "../src/app/takeoffWorkspaceWiring";
import { closeAllDialogs } from "../src/features/dialogHost";
import {
  isTakeoffWorkspaceOpen,
  legacyWorkspaceTarget,
  openTakeoffWorkspace,
} from "../src/features/takeoffWorkspace";
import { currentLocale, setLanguagePreference, t } from "../src/i18n";
import { store } from "../src/state/store";
import type { PanelActions } from "../src/ui/panels";
import { closeMenus, createMenuBar, setMenuActions } from "../src/ui/topMenu";
import {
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

function keyEvent(code: string, altKey = true): KeyboardEvent {
  return { altKey, code, preventDefault: vi.fn() } as unknown as KeyboardEvent;
}

function openWorkspaceAction(): () => void {
  return takeoffWorkspaceWiring.openWorkspace;
}

function menuActions(overrides: Partial<PanelActions> = {}): PanelActions {
  const implemented: Record<string, unknown> = {
    openWorkspace: openWorkspaceAction(),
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

afterEach(async () => {
  closeMenus();
  closeAllDialogs();
  mounted?.controller.dispose();
  mounted = null;
  store.setReadOnly(false);
  store.closeProject();
  document.body.replaceChildren();
  if (currentLocale() !== "en") await setLanguagePreference("en");
});

describe("takeoff workspace entry", () => {
  it("adds View → Takeoff workspace with Ctrl+Alt+W and opens Mängdscheman without writing", () => {
    const project = makeWorkspaceProject();
    store.setProject(project, null);
    store.setPage(2);
    const before = {
      revision: store.revision,
      dirty: store.dirty,
      project: JSON.stringify(project),
    };
    mounted = mountWorkspace();
    const bar = openViewBar(menuActions());

    expect(menuItem("Takeoff workspace").querySelector(".menu-shortcut")?.textContent).toBe(
      "Ctrl+Alt+W",
    );
    menuItem("Takeoff workspace").click();

    expect(isTakeoffWorkspaceOpen()).toBe(true);
    expect(mounted.host.hidden).toBe(false);
    expect(tab(mounted.host, "schedules").getAttribute("aria-selected")).toBe("true");
    expect(panel(mounted.host, "schedules").hidden).toBe(false);
    expect(oldShellPresent()).toBe(false);
    expect([store.revision, store.dirty]).toEqual([before.revision, before.dirty]);
    expect(JSON.stringify(store.project)).toBe(before.project);

    (tws(mounted.host).querySelector(".tws-back") as HTMLButtonElement).click();
    expect(isTakeoffWorkspaceOpen()).toBe(false);
    expect(mounted.host.hidden).toBe(true);

    // Closing with Back keeps the drawing state untouched too.
    openViewMenu(bar);
    menuItem("Takeoff workspace").click();
    expect(isTakeoffWorkspaceOpen()).toBe(true);
    expect(tab(mounted.host, "schedules").getAttribute("aria-selected")).toBe("true");
  });

  it("localizes the entry and opens read-only in a view-only session from menu and shortcut", async () => {
    await setLanguagePreference("sv");
    store.setProject(makeWorkspaceProject(), null);
    store.setReadOnly(true);
    mounted = mountWorkspace();
    const bar = openViewBar(menuActions());

    const item = menuItem("Mängdningsarbetsyta");
    expect(item.querySelector(".menu-shortcut")?.textContent).toBe("Ctrl+Alt+W");
    expect(item.disabled).toBe(false);
    expect(menuItem("Mängdning – inställningar…").disabled).toBe(false);
    item.click();

    expect(isTakeoffWorkspaceOpen()).toBe(true);
    expect(tws(mounted.host).querySelector("#tws-title")?.textContent).toBe("Mängdningsarbetsyta");
    expect(tab(mounted.host, "schedules").getAttribute("aria-selected")).toBe("true");
    expect(tws(mounted.host).querySelector<HTMLElement>(".tws-viewonly")!.hidden).toBe(false);
    expect(tws(mounted.host).querySelector(".view-only-note")?.textContent).toBe(
      t("viewOnly.panelNote"),
    );
    expect(store.dirty).toBe(false);
    expect(oldShellPresent()).toBe(false);

    (tws(mounted.host).querySelector(".tws-back") as HTMLButtonElement).click();
    expect(isTakeoffWorkspaceOpen()).toBe(false);

    // Legacy settings is a workspace alias in view-only, readable without refusal.
    openViewMenu(bar);
    const settings = menuItem("Mängdning – inställningar…");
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
    (tws(mounted.host).querySelector(".tws-back") as HTMLButtonElement).click();
    expect(isTakeoffWorkspaceOpen()).toBe(false);

    const actions = {
      openWorkspace: openWorkspaceAction(),
      openQuantities: vi.fn(),
      openSpaces: vi.fn(),
    };
    expect(altShortcut(keyEvent("KeyW"), actions)).toBe(true);
    expect(isTakeoffWorkspaceOpen()).toBe(true);
    expect(tab(mounted.host, "definitions").getAttribute("aria-selected")).toBe("true");
    expect(sectionButton(mounted.host, "objects").getAttribute("aria-pressed")).toBe("true");
    expect(tws(mounted.host).querySelector<HTMLElement>(".tws-viewonly")!.hidden).toBe(false);
    expect(tws(mounted.host).querySelector(".view-only-note")?.textContent).toBe(
      t("viewOnly.panelNote"),
    );
    // Reopening from the menu restores the same read-only entry.
    openViewMenu(bar);
    expect(menuItem("Mängdningsarbetsyta").disabled).toBe(false);
    expect(menuItem("Mängdning – inställningar…").disabled).toBe(false);
  });

  it("routes Ctrl+Alt+W, Q and R from the drawing and workspace to workspace views", () => {
    store.setProject(makeWorkspaceProject(), null);
    mounted = mountWorkspace();
    const calls: string[] = [];
    const actions = {
      openWorkspace: openWorkspaceAction(),
      openQuantities: takeoffWorkspaceWiring.openOrder,
      openSpaces: takeoffWorkspaceWiring.openSpaces,
      toggleToolChest: () => calls.push("toolchest"),
    };

    const first = keyEvent("KeyW");
    expect(altShortcut(first, actions)).toBe(true);
    expect(first.preventDefault).toHaveBeenCalledTimes(1);
    expect(isTakeoffWorkspaceOpen()).toBe(true);
    expect(tab(mounted.host, "schedules").getAttribute("aria-selected")).toBe("true");

    openTakeoffWorkspace({ view: "definitions", section: "fields" });
    expect(tab(mounted.host, "definitions").getAttribute("aria-selected")).toBe("true");
    expect(altShortcut(keyEvent("KeyW"), actions)).toBe(true);
    expect(tab(mounted.host, "definitions").getAttribute("aria-selected")).toBe("true");
    expect(sectionButton(mounted.host, "fields").getAttribute("aria-pressed")).toBe("true");

    expect(altShortcut(keyEvent("KeyQ"), actions)).toBe(true);
    expect(tab(mounted.host, "order").getAttribute("aria-selected")).toBe("true");
    expect(panel(mounted.host, "order").hidden).toBe(false);
    expect(altShortcut(keyEvent("KeyR"), actions)).toBe(true);
    expect(tab(mounted.host, "spaces").getAttribute("aria-selected")).toBe("true");
    expect(panel(mounted.host, "spaces").hidden).toBe(false);
    expect(altShortcut(keyEvent("KeyT"), actions)).toBe(true);
    expect(calls).toEqual(["toolchest"]);
    expect(oldShellPresent()).toBe(false);

    const plain = keyEvent("KeyW", false);
    expect(altShortcut(plain, actions)).toBe(false);
    expect(plain.preventDefault).not.toHaveBeenCalled();
    expect(altShortcut(keyEvent("KeyX"), actions)).toBe(false);
  });

  it("disables View → Takeoff workspace without a project and ignores the shortcut safely", () => {
    mounted = mountWorkspace();
    const bar = openViewBar(menuActions());

    const item = menuItem("Takeoff workspace");
    expect(item.disabled).toBe(true);
    item.click();
    expect(isTakeoffWorkspaceOpen()).toBe(false);
    expect(mounted.host.hidden).toBe(true);

    expect(openTakeoffWorkspace(legacyWorkspaceTarget())).toBe(false);
    const actions = {
      openWorkspace: openWorkspaceAction(),
      openQuantities: vi.fn(),
      openSpaces: vi.fn(),
    };
    const event = keyEvent("KeyW");
    expect(() => altShortcut(event, actions)).not.toThrow();
    expect(event.preventDefault).toHaveBeenCalledTimes(1);
    expect(isTakeoffWorkspaceOpen()).toBe(false);
    expect(oldShellPresent()).toBe(false);

    openViewMenu(bar);
    expect(menuItem("Takeoff workspace").disabled).toBe(true);
  });

  it("routes legacy settings, workspace, Order and Spaces entries to the workspace", async () => {
    const project = makeWorkspaceProject();
    store.setProject(project, null);
    store.setPage(2);
    const before = {
      revision: store.revision,
      dirty: store.dirty,
      page: store.ui.page,
      project: JSON.stringify(project),
    };
    mounted = mountWorkspace();
    const openQuantities = vi.fn(takeoffWorkspaceWiring.openOrder);
    const openSpaces = vi.fn(takeoffWorkspaceWiring.openSpaces);
    const openWorkspace = vi.fn(takeoffWorkspaceWiring.openWorkspace);
    const bar = openViewBar(menuActions({ openQuantities, openSpaces, openWorkspace }));

    for (const label of [
      "Takeoff workspace",
      "Order…",
      "Spaces…",
      "Takeoff settings…",
      "Open takeoff workspace…",
    ]) {
      expect(menuItem(label)).toBeTruthy();
    }
    expect(menuItem("Order…").querySelector(".menu-shortcut")?.textContent).toBe("Ctrl+Alt+Q");
    expect(menuItem("Spaces…").querySelector(".menu-shortcut")?.textContent).toBe("Ctrl+Alt+R");

    menuItem("Takeoff settings…").click();
    expect(isTakeoffWorkspaceOpen()).toBe(true);
    expect(tab(mounted.host, "definitions").getAttribute("aria-selected")).toBe("true");
    expect(sectionButton(mounted.host, "objects").getAttribute("aria-pressed")).toBe("true");
    expect(document.querySelector(".takeoff-settings-window")).toBeNull();
    expect(document.querySelector(".takeoff-dialog-window")).toBeNull();
    (tws(mounted.host).querySelector(".tws-back") as HTMLButtonElement).click();
    expect(isTakeoffWorkspaceOpen()).toBe(false);

    openViewMenu(bar);
    menuItem("Open takeoff workspace…").click();
    expect(isTakeoffWorkspaceOpen()).toBe(true);
    expect(tab(mounted.host, "definitions").getAttribute("aria-selected")).toBe("true");
    expect(sectionButton(mounted.host, "objects").getAttribute("aria-pressed")).toBe("true");
    expect(document.querySelector(".takeoff-settings-window")).toBeNull();
    expect(document.querySelector(".takeoff-dialog-window")).toBeNull();
    (tws(mounted.host).querySelector(".tws-back") as HTMLButtonElement).click();
    expect(isTakeoffWorkspaceOpen()).toBe(false);

    openViewMenu(bar);
    menuItem("Order…").click();
    expect(openQuantities).toHaveBeenCalledTimes(1);
    expect(isTakeoffWorkspaceOpen()).toBe(true);
    expect(tab(mounted.host, "order").getAttribute("aria-selected")).toBe("true");
    expect(oldShellPresent()).toBe(false);
    (tws(mounted.host).querySelector(".tws-back") as HTMLButtonElement).click();
    expect(isTakeoffWorkspaceOpen()).toBe(false);

    openViewMenu(bar);
    menuItem("Spaces…").click();
    expect(openSpaces).toHaveBeenCalledTimes(1);
    expect(isTakeoffWorkspaceOpen()).toBe(true);
    expect(tab(mounted.host, "spaces").getAttribute("aria-selected")).toBe("true");
    expect(document.querySelector(".spaces-window")).toBeNull();
    expect(oldShellPresent()).toBe(false);
    (tws(mounted.host).querySelector(".tws-back") as HTMLButtonElement).click();
    expect(isTakeoffWorkspaceOpen()).toBe(false);
    expect(store.ui.page).toBe(before.page);
    expect([store.revision, store.dirty]).toEqual([before.revision, before.dirty]);
    expect(JSON.stringify(store.project)).toBe(before.project);

    await setLanguagePreference("sv");
    const svBar = openViewBar(
      menuActions({
        openQuantities: takeoffWorkspaceWiring.openOrder,
        openSpaces: takeoffWorkspaceWiring.openSpaces,
        openWorkspace: takeoffWorkspaceWiring.openWorkspace,
      }),
    );
    openViewMenu(svBar);
    expect(menuItem("Beställning…").querySelector(".menu-shortcut")?.textContent).toBe(
      "Ctrl+Alt+Q",
    );
    expect(menuItem("Utrymmen…").querySelector(".menu-shortcut")?.textContent).toBe("Ctrl+Alt+R");
    menuItem("Beställning…").click();
    expect(isTakeoffWorkspaceOpen()).toBe(true);
    expect(tab(mounted.host, "order").getAttribute("aria-selected")).toBe("true");
    expect(oldShellPresent()).toBe(false);
    (tws(mounted.host).querySelector(".tws-back") as HTMLButtonElement).click();
    openViewMenu(svBar);
    menuItem("Utrymmen…").click();
    expect(tab(mounted.host, "spaces").getAttribute("aria-selected")).toBe("true");
    expect(oldShellPresent()).toBe(false);
    (tws(mounted.host).querySelector(".tws-back") as HTMLButtonElement).click();
    expect(isTakeoffWorkspaceOpen()).toBe(false);
    expect(JSON.stringify(store.project)).toBe(before.project);
  });
});
