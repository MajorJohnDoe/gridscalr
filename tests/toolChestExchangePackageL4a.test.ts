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

import { setLanguagePreference, t } from "../src/i18n";
import {
  bindToolChestUiHost,
  createGroupForHome,
  createSetForHome,
  getLocalToolSets,
  getProjectToolSets,
  initializeLocalLibrary,
  insertToolForHome,
  openToolChestManagerDialog,
  resetLocalLibraryForTests,
  toolSetApproxBytes,
  toolSetForExport,
} from "../src/features/toolChest";
import { createProject, defaultDocument } from "../src/model/layers";
import type { Project, ToolChestTool } from "../src/model/types";
import { formatBytes } from "../src/io/platform";
import { store } from "../src/state/store";
import { closeAllDialogs } from "../src/ui/dialogs";
import { withTestPageIds } from "./helpers/pages";

const NOW = "2026-01-01T00:00:00.000Z";

function makeProject(): Project {
  return withTestPageIds(createProject(defaultDocument("Plan.pdf", 1)));
}

function tool(id: string, name: string): ToolChestTool {
  return {
    id,
    name,
    type: "measure",
    mode: "properties",
    payload: { measurementKind: "length", color: "#e30613", strokeWidth: 2 },
    tags: [],
    favorite: false,
    createdAt: NOW,
    updatedAt: NOW,
  };
}

function makeSet(
  home: "project" | "local",
  input: { name: string; groups?: string[]; tools?: ToolChestTool[] },
) {
  const set = createSetForHome(home, { name: input.name });
  if (!set) throw new Error("set creation failed");
  for (const name of input.groups ?? []) createGroupForHome(home, set.id, name);
  for (const entry of input.tools ?? []) insertToolForHome(home, set.id, entry);
  const sets = home === "project" ? getProjectToolSets() : getLocalToolSets();
  return sets.find((entry) => entry.id === set.id)!;
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
}

function manager(): HTMLElement {
  const modal = document.querySelector<HTMLElement>(".toolchest-manager-dialog");
  if (!modal) throw new Error("manager dialog is not open");
  return modal;
}

async function openTab(tab: "exchange" | "package"): Promise<HTMLElement> {
  openToolChestManagerDialog();
  await nextFrame();
  manager().querySelector<HTMLButtonElement>(`.dlg-tab[data-tab="${tab}"]`)!.click();
  await nextFrame();
  return manager().querySelector<HTMLElement>(`#mgr-panel-${tab}`)!;
}

beforeEach(async () => {
  platformState.tauri = false;
  localStorage.clear();
  resetLocalLibraryForTests();
  await initializeLocalLibrary();
  closeAllDialogs();
  bindToolChestUiHost({ createProjectPackage: undefined });
  await setLanguagePreference("en");
  store.closeProject();
  store.setProject(makeProject(), null);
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

describe("Manage Tool Chest L4a import/export and package panels", () => {
  it("renders the Import & export panel on V5 cards, dropzone, segmented target and table", async () => {
    const projectSet = makeSet("project", {
      name: "Project set",
      groups: ["Safe condition"],
      tools: [tool("t_project", "Alpha")],
    });
    const localSet = makeSet("local", {
      name: "Local set",
      tools: [tool("t_local", "Beta")],
    });
    const panel = await openTab("exchange");
    expect(panel.classList.contains("mgr-exchange-tab")).toBe(true);
    expect(panel.querySelector(".d-head-row .d-section-title")?.textContent).toBe(
      t("toolChest.mgr.tab.exchange"),
    );
    expect(panel.querySelector(".d-head-row .d-lead")?.textContent).toBe(
      t("toolChest.mgr.exchange.intro"),
    );
    expect(panel.querySelector(".mgr-secondary-grid.d-split")).not.toBeNull();
    expect(panel.querySelectorAll(".mgr-panel-card.d-card")).toHaveLength(2);

    const dropzone = panel.querySelector<HTMLButtonElement>(".mgr-dropzone")!;
    expect(dropzone.type).toBe("button");
    expect(dropzone.hasAttribute("data-import-pick")).toBe(true);
    expect(dropzone.textContent).toContain(t("toolChest.mgr.exchange.drop"));
    expect(dropzone.textContent).toContain(t("toolChest.mgr.exchange.dropHint"));

    const seg = panel.querySelector<HTMLElement>(".mgr-import-home")!;
    expect(seg.classList.contains("d-seg")).toBe(true);
    expect(seg.getAttribute("role")).toBe("group");
    expect(seg.getAttribute("aria-label")).toBe(t("toolChest.mgr.exchange.targetLabel"));
    const projectButton = seg.querySelector<HTMLButtonElement>('[data-import-home="project"]')!;
    const localButton = seg.querySelector<HTMLButtonElement>('[data-import-home="local"]')!;
    expect(projectButton.classList.contains("d-seg-btn")).toBe(true);
    expect(projectButton.getAttribute("aria-pressed")).toBe("true");
    expect(localButton.getAttribute("aria-pressed")).toBe("false");
    expect(panel.querySelector(".mgr-field-help")?.textContent).toBe(
      t("toolChest.mgr.exchange.targetProjectHint"),
    );
    expect(panel.querySelector(".mgr-panel-card .d-notice.is-warn")?.textContent).toContain(
      t("toolChest.mgr.exchange.conflictNote"),
    );

    localButton.click();
    await nextFrame();
    const refreshed = manager().querySelector<HTMLElement>("#mgr-panel-exchange")!;
    expect(
      refreshed
        .querySelector<HTMLButtonElement>('[data-import-home="local"]')!
        .getAttribute("aria-pressed"),
    ).toBe("true");
    expect(refreshed.querySelector(".mgr-field-help")?.textContent).toBe(
      t("toolChest.mgr.exchange.targetLocalHint"),
    );

    const wrap = refreshed.querySelector<HTMLElement>(".mgr-exchange-table-wrap")!;
    expect(wrap.classList.contains("d-table-wrap")).toBe(true);
    const table = wrap.querySelector<HTMLTableElement>("table.d-table")!;
    expect(table).not.toBeNull();
    const headers = [...table.querySelectorAll<HTMLTableCellElement>("thead th")];
    expect(headers).toHaveLength(5);
    expect(headers.every((header) => header.scope === "col")).toBe(true);
    expect(headers.slice(0, 4).map((header) => header.textContent)).toEqual([
      t("toolChest.mgr.exchange.colSet"),
      t("toolChest.mgr.exchange.colHome"),
      t("toolChest.mgr.exchange.colTools"),
      t("toolChest.mgr.exchange.colSize"),
    ]);
    const rows = [...table.querySelectorAll<HTMLTableRowElement>("tbody tr")];
    expect(rows).toHaveLength(2);
    for (const [index, entry] of [projectSet, localSet].entries()) {
      const row = rows[index]!;
      expect(row.textContent).toContain(entry.name);
      expect(row.querySelector(".mgr-set-cell .mgr-set-icon")).not.toBeNull();
      const action = row.querySelector<HTMLButtonElement>("button[data-export-set]")!;
      expect(action.dataset.exportSet).toBe(entry.id);
      expect(action.dataset.exportHome).toBe(index === 0 ? "project" : "local");
      expect(action.classList.contains("d-btn")).toBe(true);
      expect(action.textContent).toContain(t("toolChest.mgr.exchange.exportAction"));
      expect(row.textContent).toContain(
        formatBytes(toolSetApproxBytes(toolSetForExport(entry).set)),
      );
    }
    expect(refreshed.querySelector(".mgr-exchange-note")?.textContent).toBe(
      t("toolChest.mgr.exchange.exportNote"),
    );
  });

  it("disables the project import target on a read-only project, preserves drop rejection and shows the empty state", async () => {
    store.setReadOnly(true);
    const panel = await openTab("exchange");
    const projectButton = panel.querySelector<HTMLButtonElement>('[data-import-home="project"]')!;
    const localButton = panel.querySelector<HTMLButtonElement>('[data-import-home="local"]')!;
    expect(projectButton.disabled).toBe(true);
    expect(localButton.getAttribute("aria-pressed")).toBe("true");
    expect(panel.querySelector(".mgr-field-help")?.textContent).toBe(
      t("toolChest.mgr.exchange.targetLocalHint"),
    );
    expect(panel.querySelector(".d-empty")?.textContent).toContain(
      t("toolChest.mgr.exchange.empty"),
    );
    expect(panel.querySelector(".mgr-dropzone")).not.toBeNull();
  });

  it("renders the Project package panel on V5 cards with truthful gating and no fake checkboxes", async () => {
    platformState.tauri = true;
    const createPackage = vi.fn();
    bindToolChestUiHost({ createProjectPackage: createPackage });
    const projectSet = makeSet("project", {
      name: "Project set",
      groups: ["Safe condition"],
      tools: [tool("t_project", "Alpha")],
    });
    const localSet = makeSet("local", {
      name: "Local set",
      tools: [tool("t_local", "Beta")],
    });
    const panel = await openTab("package");
    expect(panel.classList.contains("mgr-package-tab")).toBe(true);
    expect(panel.querySelector(".mgr-package-head .d-section-title")?.textContent).toBe(
      t("toolChest.mgr.tab.package"),
    );
    expect(panel.querySelector(".mgr-package-head .d-lead")?.textContent).toBe(
      t("toolChest.mgr.package.intro"),
    );
    expect(panel.querySelectorAll(".mgr-panel-card.d-card")).toHaveLength(2);
    expect(panel.querySelector("button.mgr-pkg-check, [role='checkbox']")).toBeNull();
    expect(panel.querySelector(".mgr-package-guidance")).toBeNull();

    const rows = [...panel.querySelectorAll<HTMLElement>(".mgr-pkg-row.d-row")];
    expect(rows).toHaveLength(2);
    const projectRow = rows.find((row) => row.textContent?.includes(projectSet.name))!;
    const localRow = rows.find((row) => row.textContent?.includes(localSet.name))!;
    expect(projectRow.classList.contains("is-locked")).toBe(true);
    expect(projectRow.querySelector(".mgr-pkg-check.is-locked")).not.toBeNull();
    expect(projectRow.querySelector("button, .mgr-pkg-optin-mark")).toBeNull();
    expect(localRow.classList.contains("is-optional")).toBe(true);
    expect(localRow.querySelector(".mgr-pkg-optin-mark svg")).not.toBeNull();
    expect(localRow.querySelector("button, .mgr-pkg-check")).toBeNull();
    for (const [row, set] of [
      [projectRow, projectSet],
      [localRow, localSet],
    ] as const) {
      expect(row.textContent).toContain(
        `${t("toolChest.toolCount", { count: set.tools.length })} · ${t(
          "toolChest.mgr.groupCount",
          { count: (set.groups ?? []).length },
        )}`,
      );
      expect(row.textContent).toContain(formatBytes(toolSetApproxBytes(toolSetForExport(set).set)));
    }
    expect(panel.querySelector(".mgr-package-summary")?.textContent).toContain(
      t("toolChest.mgr.package.optInNote"),
    );
    expect(panel.querySelector(".mgr-package-summary")?.textContent).toContain(
      t("toolChest.mgr.package.unchanged"),
    );
    const action = panel.querySelector<HTMLButtonElement>(".mgr-package-create")!;
    expect(action.classList.contains("d-btn")).toBe(true);
    expect(action.classList.contains("is-primary")).toBe(true);
    expect(action.textContent).toContain(t("toolChest.mgr.package.createAction"));
    action.click();
    expect(createPackage).toHaveBeenCalledTimes(1);
  });

  it("keeps package guidance as a V5 notice when the project or desktop host is missing", async () => {
    platformState.tauri = true;
    const createPackage = vi.fn();
    bindToolChestUiHost({ createProjectPackage: createPackage });
    makeSet("local", { name: "Local set", tools: [tool("t_local", "Beta")] });
    store.closeProject();
    let panel = await openTab("package");
    expect(panel.querySelector(".mgr-package-create")).toBeNull();
    expect(panel.querySelector(".d-notice.mgr-package-guidance")?.textContent).toContain(
      t("toolChest.mgr.package.requiresProject"),
    );
    expect(panel.querySelector(".mgr-panel-card .d-empty")?.textContent).toContain(
      t("toolChest.mgr.package.projectEmpty"),
    );

    closeAllDialogs();
    document.querySelectorAll(".dialog-layer").forEach((node) => node.remove());
    platformState.tauri = false;
    store.setProject(makeProject(), null);
    panel = await openTab("package");
    expect(panel.querySelector(".mgr-package-create")).toBeNull();
    expect(panel.querySelector(".d-notice.mgr-package-guidance")?.textContent).toContain(
      t("package.desktopOnly"),
    );
    expect(createPackage).not.toHaveBeenCalled();
  });
});
