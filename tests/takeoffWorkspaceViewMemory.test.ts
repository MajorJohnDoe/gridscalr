// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { altShortcut } from "../src/app/altShortcuts";
import { summaryShortcut } from "../src/app/summaryFlow";
import * as takeoffWorkspaceWiring from "../src/app/takeoffWorkspaceWiring";
import { closeAllDialogs } from "../src/features/dialogHost";
import { isSummaryOpen, setSummaryOpen } from "../src/features/schedules";
import {
  isTakeoffWorkspaceOpen,
  openTakeoffWorkspace,
  TAKEOFF_DEFINITIONS_SECTIONS,
  TAKEOFF_PRIMARY_VIEWS,
  type TakeoffDefinitionsSection,
  type TakeoffWorkspaceView,
} from "../src/features/takeoffWorkspace";
import { currentLocale, setLanguagePreference } from "../src/i18n";
import { store } from "../src/state/store";
import { renderInspector } from "../src/ui/inspector";
import type { PanelActions } from "../src/ui/panels";
import type { ShellRefs } from "../src/ui/shell";
import { closeMenus, createMenuBar, setMenuActions } from "../src/ui/topMenu";
import {
  makeWorkspaceProject,
  mountWorkspace,
  panel,
  sectionButton,
  snapshot,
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

function menuActions(overrides: Partial<PanelActions> = {}): PanelActions {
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

function back(host: HTMLElement): void {
  (tws(host).querySelector(".tws-back") as HTMLButtonElement).click();
  expect(isTakeoffWorkspaceOpen()).toBe(false);
  expect(host.hidden).toBe(true);
}

function storageSnapshot(storage: Storage): Record<string, string | null> {
  const entries: Record<string, string | null> = {};
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (key !== null) entries[key] = storage.getItem(key);
  }
  return entries;
}

function defsCenter(host: HTMLElement): HTMLElement {
  const center = tws(host).querySelector<HTMLElement>(".tws-defs-center");
  if (!center) throw new Error("missing Definitions center");
  return center;
}

function selectedView(host: HTMLElement, view: TakeoffWorkspaceView): void {
  expect(tab(host, view).getAttribute("aria-selected")).toBe("true");
  expect(panel(host, view).hidden).toBe(false);
}

function selectedSection(host: HTMLElement, section: TakeoffDefinitionsSection): void {
  expect(sectionButton(host, section).getAttribute("aria-pressed")).toBe("true");
  expect(defsCenter(host).classList.contains(`is-${section}`)).toBe(true);
}

afterEach(async () => {
  vi.restoreAllMocks();
  closeMenus();
  closeAllDialogs();
  setSummaryOpen(false);
  takeoffWorkspaceWiring.dispose();
  mounted?.controller.dispose();
  mounted = null;
  store.setReadOnly(false);
  store.closeProject();
  for (const child of [...document.body.children]) {
    if (child.classList.contains("toast-stack")) child.replaceChildren();
    else child.remove();
  }
  if (currentLocale() !== "en") await setLanguagePreference("en");
});

describe("takeoff workspace view memory", () => {
  it("keeps every primary view and Definitioner section across close/reopen without persistence", () => {
    const project = makeWorkspaceProject();
    store.setProject(project, null);
    const before = snapshot();
    const localBefore = storageSnapshot(localStorage);
    const sessionBefore = storageSnapshot(sessionStorage);
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    const removeItem = vi.spyOn(Storage.prototype, "removeItem");
    mounted = mountWorkspace();

    for (const view of TAKEOFF_PRIMARY_VIEWS) {
      expect(openTakeoffWorkspace()).toBe(true);
      tab(mounted.host, view).click();
      selectedView(mounted.host, view);
      expect(mounted.controller.session.view).toBe(view);
      back(mounted.host);
      expect(openTakeoffWorkspace()).toBe(true);
      selectedView(mounted.host, view);
      expect(mounted.controller.session.view).toBe(view);
      expect(document.activeElement).toBe(tab(mounted.host, view));
      back(mounted.host);
    }

    for (const section of TAKEOFF_DEFINITIONS_SECTIONS) {
      expect(openTakeoffWorkspace()).toBe(true);
      tab(mounted.host, "definitions").click();
      sectionButton(mounted.host, section).click();
      selectedView(mounted.host, "definitions");
      selectedSection(mounted.host, section);
      expect(mounted.controller.session.definitionsSection).toBe(section);
      back(mounted.host);
      expect(openTakeoffWorkspace()).toBe(true);
      selectedView(mounted.host, "definitions");
      selectedSection(mounted.host, section);
      expect(mounted.controller.session.definitionsSection).toBe(section);
      expect(document.activeElement).toBe(tab(mounted.host, "definitions"));
      back(mounted.host);
    }

    // A primary view and the remembered Definitioner section survive together.
    expect(openTakeoffWorkspace()).toBe(true);
    tab(mounted.host, "definitions").click();
    sectionButton(mounted.host, "fields").click();
    tab(mounted.host, "order").click();
    selectedView(mounted.host, "order");
    back(mounted.host);
    expect(openTakeoffWorkspace()).toBe(true);
    selectedView(mounted.host, "order");
    expect(mounted.controller.session.definitionsSection).toBe("fields");
    tab(mounted.host, "definitions").click();
    selectedSection(mounted.host, "fields");
    back(mounted.host);

    expect(snapshot()).toEqual(before);
    expect(storageSnapshot(localStorage)).toEqual(localBefore);
    expect(storageSnapshot(sessionStorage)).toEqual(sessionBefore);
    expect(setItem).not.toHaveBeenCalled();
    expect(removeItem).not.toHaveBeenCalled();
  });

  it("restores the remembered view through menu, shortcut, legacy alias and dock paths", () => {
    const project = makeWorkspaceProject();
    store.setProject(project, null);
    mounted = mountWorkspace();
    const actions = menuActions();
    const bar = openViewBar(actions);

    expect(openTakeoffWorkspace({ view: "order" })).toBe(true);
    back(mounted.host);
    openViewMenu(bar);
    menuItem("Takeoff workspace").click();
    selectedView(mounted.host, "order");

    tab(mounted.host, "spaces").click();
    back(mounted.host);
    expect(altShortcut(keyEvent("KeyW"), actions)).toBe(true);
    selectedView(mounted.host, "spaces");

    tab(mounted.host, "definitions").click();
    sectionButton(mounted.host, "cards").click();
    selectedView(mounted.host, "definitions");
    selectedSection(mounted.host, "cards");
    back(mounted.host);
    openViewMenu(bar);
    menuItem("Open takeoff workspace…").click();
    selectedView(mounted.host, "definitions");
    selectedSection(mounted.host, "cards");

    // Dock Open workspace restores the same view and section.
    setSummaryOpen(true);
    const inspector = document.createElement("aside");
    document.body.append(inspector);
    renderInspector({ inspector } as unknown as ShellRefs, actions);
    const workspaceButton = inspector.querySelector<HTMLButtonElement>(
      ".schedules-takeoff-workspace",
    )!;
    back(mounted.host);
    workspaceButton.click();
    selectedView(mounted.host, "definitions");
    selectedSection(mounted.host, "cards");

    // Closing from the workspace to toggle the dock, then reopening from the dock.
    tab(mounted.host, "definitions").click();
    sectionButton(mounted.host, "fields").click();
    setSummaryOpen(false);
    expect(summaryShortcut(keyEvent("KeyS"), () => undefined)).toBe(true);
    expect(isTakeoffWorkspaceOpen()).toBe(false);
    expect(isSummaryOpen()).toBe(true);
    workspaceButton.click();
    selectedView(mounted.host, "definitions");
    selectedSection(mounted.host, "fields");
  });

  it("resets the remembered view when the project identity changes or closes", () => {
    store.setProject(makeWorkspaceProject("project_a"), null);
    mounted = mountWorkspace();

    expect(openTakeoffWorkspace({ view: "definitions", section: "cards" })).toBe(true);
    back(mounted.host);

    // Same project id but a replaced source document resets the session identity.
    const replaced = makeWorkspaceProject("project_a");
    replaced.documents[0].sha256 = "b".repeat(64);
    store.setProject(replaced, null);
    expect(mounted.controller.session.view).toBe("schedules");
    expect(mounted.controller.session.definitionsSection).toBe("objects");
    expect(openTakeoffWorkspace()).toBe(true);
    selectedView(mounted.host, "schedules");
    back(mounted.host);

    expect(openTakeoffWorkspace({ view: "definitions", section: "fields" })).toBe(true);
    back(mounted.host);
    store.setProject(makeWorkspaceProject("project_b"), null);
    expect(mounted.controller.session.view).toBe("schedules");
    expect(mounted.controller.session.definitionsSection).toBe("objects");
    expect(openTakeoffWorkspace()).toBe(true);
    selectedView(mounted.host, "schedules");
    back(mounted.host);

    expect(openTakeoffWorkspace({ view: "order" })).toBe(true);
    back(mounted.host);
    store.closeProject();
    expect(mounted.controller.session.view).toBe("schedules");
    expect(mounted.controller.session.definitionsSection).toBe("objects");
    expect(mounted.host.hidden).toBe(true);
    expect(openTakeoffWorkspace()).toBe(false);
  });
});
