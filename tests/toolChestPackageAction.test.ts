// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type * as Platform from "../src/io/platform";

const platformState = vi.hoisted(() => ({ tauri: false }));

vi.mock("../src/io/platform", async (importOriginal) => {
  const actual = await importOriginal<typeof Platform>();
  return {
    ...actual,
    get isTauri() {
      return platformState.tauri;
    },
  };
});

import { setLanguagePreference } from "../src/i18n";
import {
  bindToolChestUiHost,
  initializeLocalLibrary,
  openToolChestManagerDialog,
  resetLocalLibraryForTests,
} from "../src/features/toolChest";
import { createProject, defaultDocument } from "../src/model/layers";
import type { Project } from "../src/model/types";
import { store } from "../src/state/store";
import { closeAllDialogs } from "../src/ui/dialogs";
import type { PanelActions } from "../src/ui/panels";
import type { ShellRefs } from "../src/ui/shell";
import { renderSidebar } from "../src/ui/sidebar";
import { withTestPageIds } from "./helpers/pages";

function makeProject(): Project {
  return withTestPageIds(createProject(defaultDocument("Plan.pdf", 1)));
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
}

function sidebarRefs(): ShellRefs {
  const dockBody = document.createElement("div");
  const dockFooter = document.createElement("div");
  return { dockBody, dockFooter, dockTabs: [] } as unknown as ShellRefs;
}

function panelActions(packageProject: ReturnType<typeof vi.fn>): PanelActions {
  return { packageProject } as unknown as PanelActions;
}

async function openPackageTab(): Promise<HTMLElement> {
  openToolChestManagerDialog();
  await nextFrame();
  const modal = document.querySelector<HTMLElement>(".toolchest-manager-dialog");
  if (!modal) throw new Error("manager dialog is not open");
  modal.querySelector<HTMLButtonElement>('.dlg-tab[data-tab="package"]')!.click();
  await nextFrame();
  const panel = modal.querySelector<HTMLElement>("#mgr-panel-package");
  if (!panel) throw new Error("package tab is not rendered");
  return panel;
}

beforeEach(async () => {
  platformState.tauri = false;
  localStorage.clear();
  resetLocalLibraryForTests();
  await initializeLocalLibrary();
  closeAllDialogs();
  bindToolChestUiHost({ createProjectPackage: undefined });
  store.closeProject();
  await setLanguagePreference("en");
});

afterEach(() => {
  platformState.tauri = false;
  bindToolChestUiHost({ createProjectPackage: undefined });
  closeAllDialogs();
  document.querySelectorAll(".dialog-layer").forEach((node) => node.remove());
  document.querySelectorAll(".popover").forEach((node) => node.remove());
  for (const child of [...document.body.children]) {
    if (child.classList.contains("toast-stack")) child.replaceChildren();
    else child.remove();
  }
  localStorage.clear();
  resetLocalLibraryForTests();
  store.closeProject();
});

describe("Tool Chest package action gating", () => {
  it("binds and runs the sidebar package action on desktop with a project", async () => {
    platformState.tauri = true;
    store.setProject(makeProject(), null);
    store.setLeftTab("toolchest");
    const packageProject = vi.fn();
    renderSidebar(sidebarRefs(), panelActions(packageProject));
    const tab = await openPackageTab();
    const button = tab.querySelector<HTMLButtonElement>(".mgr-package-create");
    expect(button?.textContent).toContain("Create project package…");
    expect(tab.querySelector(".mgr-package-guidance")).toBeNull();
    button!.click();
    expect(packageProject).toHaveBeenCalledTimes(1);
  });

  it("clears the action when the project closes and explains the requirement", async () => {
    platformState.tauri = true;
    store.setProject(makeProject(), null);
    store.setLeftTab("toolchest");
    const packageProject = vi.fn();
    renderSidebar(sidebarRefs(), panelActions(packageProject));
    store.closeProject();
    renderSidebar(sidebarRefs(), panelActions(packageProject));
    const tab = await openPackageTab();
    expect(tab.querySelector(".mgr-package-create")).toBeNull();
    expect(tab.querySelector(".mgr-package-guidance")?.textContent).toContain(
      "Open a project to create a project package.",
    );
    expect(packageProject).not.toHaveBeenCalled();
  });

  it("does not bind an action in the browser fallback and explains desktop only", async () => {
    platformState.tauri = true;
    store.setProject(makeProject(), null);
    store.setLeftTab("toolchest");
    const packageProject = vi.fn();
    renderSidebar(sidebarRefs(), panelActions(packageProject));
    platformState.tauri = false;
    renderSidebar(sidebarRefs(), panelActions(packageProject));
    const tab = await openPackageTab();
    expect(tab.querySelector(".mgr-package-create")).toBeNull();
    expect(tab.querySelector(".mgr-package-guidance")?.textContent).toContain(
      "Project packages require the desktop app.",
    );
    expect(packageProject).not.toHaveBeenCalled();
  });

  it("explains both requirements in the browser fallback without a project", async () => {
    const packageProject = vi.fn();
    renderSidebar(sidebarRefs(), panelActions(packageProject));
    const tab = await openPackageTab();
    expect(tab.querySelector(".mgr-package-create")).toBeNull();
    expect(tab.querySelector(".mgr-package-guidance")?.textContent).toContain(
      "Project packages require the desktop app and an open project.",
    );
    expect(packageProject).not.toHaveBeenCalled();
  });

  it("keeps the menu path guidance when the flow is unbound on desktop", async () => {
    platformState.tauri = true;
    store.setProject(makeProject(), null);
    const tab = await openPackageTab();
    expect(tab.querySelector(".mgr-package-create")).toBeNull();
    expect(tab.querySelector(".mgr-package-guidance")?.textContent).toContain(
      "File → Send & share → Share project package…",
    );
  });
});
