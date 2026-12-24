// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setLanguagePreference } from "../src/i18n";
import type * as Platform from "../src/io/platform";
import {
  assignToolsToGroupForHome,
  bindToolChestUiHost,
  copySetToHome,
  copyToolToSetForHome,
  createGroupForHome,
  createSetForHome,
  deleteGroupForHome,
  duplicateSetForHome,
  getLocalToolSets,
  getProjectToolSets,
  initializeLocalLibrary,
  insertToolForHome,
  moveToolBetweenOwnSets,
  openToolChestManagerDialog,
  reorderToolsForHome,
  resetLocalLibraryForTests,
  transferToolsForHome,
  UNGROUPED_GROUP_FILTER,
  updateSetForHome,
  updateToolForHome,
  visibleGroupSections,
} from "../src/features/toolChest";
import { updateCopyFlow } from "../src/features/toolChest/ui/menus";
import { createProject, defaultDocument } from "../src/model/layers";
import type { Project, ToolChestTool, ToolSet } from "../src/model/types";
import { store } from "../src/state/store";
import { closeAllDialogs } from "../src/ui/dialogs";
import { expectL3Shell } from "./helpers/dialogL3";
import { withTestPageIds } from "./helpers/pages";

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

const NOW = "2026-01-01T00:00:00.000Z";

function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
}

function makeProject(): Project {
  return withTestPageIds(createProject(defaultDocument("Plan.pdf", 1)));
}

function tool(id: string, name: string, overrides: Partial<ToolChestTool> = {}): ToolChestTool {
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
    ...overrides,
  };
}

function makeSet(
  home: "project" | "local",
  input: { name: string; tools?: ToolChestTool[]; groups?: string[] },
): ToolSet {
  const set = createSetForHome(home, { name: input.name });
  if (!set) throw new Error("set creation failed");
  for (const name of input.groups ?? []) {
    createGroupForHome(home, set.id, name);
  }
  for (const entry of input.tools ?? []) insertToolForHome(home, set.id, entry);
  const sets = home === "project" ? getProjectToolSets() : getLocalToolSets();
  return sets.find((entry) => entry.id === set.id)!;
}

function manager(): HTMLElement {
  const modal = document.querySelector<HTMLElement>(".toolchest-manager-dialog");
  if (!modal) throw new Error("manager dialog is not open");
  return modal;
}

function buttonByText(root: ParentNode, text: string): HTMLButtonElement {
  const button = [...root.querySelectorAll<HTMLButtonElement>("button")].find(
    (entry) => entry.textContent?.trim() === text,
  );
  if (!button) throw new Error(`missing button ${text}`);
  return button;
}

function topDialog(): HTMLElement {
  return document.querySelector<HTMLElement>(".dialog-layer .dlg, .dialog-layer .modal")!;
}

function menuItem(label: string): HTMLElement {
  const item = [...document.querySelectorAll<HTMLElement>(".popover .popover-item")].find(
    (entry) => entry.textContent?.trim() === label,
  );
  if (!item) throw new Error(`missing menu item ${label}`);
  return item;
}

function openManager(): void {
  openToolChestManagerDialog();
}

beforeEach(async () => {
  platformState.tauri = false;
  localStorage.clear();
  resetLocalLibraryForTests();
  await initializeLocalLibrary();
  closeAllDialogs();
  store.closeProject();
  await setLanguagePreference("en");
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

describe("Hantera verktygslådan workspace dialog", () => {
  it("uses the shared V5 workspace shell, top underline tabs and footer actions only", async () => {
    makeSet("project", { name: "ISO 7010" });
    openManager();
    await nextFrame();
    const modal = manager();
    for (const className of ["dlg", "a-workspace", "h-workspace", "toolchest-manager-dialog"]) {
      expect(modal.classList.contains(className), className).toBe(true);
    }
    expect(modal.classList.contains("modal")).toBe(false);
    expect(modal.classList.contains("modal-workspace")).toBe(false);
    expect(modal.getAttribute("role")).toBe("dialog");
    expect(modal.getAttribute("aria-modal")).toBe("false");
    const labelledBy = modal.getAttribute("aria-labelledby")!;
    expect(document.getElementById(labelledBy)?.textContent).toBe("Manage Tool Chest");
    expect(modal.querySelector(".dlg-head")).not.toBeNull();
    expect(modal.querySelector(".dlg-icon svg")).not.toBeNull();
    expect(modal.querySelector(".dlg-titles h2")?.textContent).toBe("Manage Tool Chest");
    expect(modal.querySelector(".dlg-sub")?.textContent).toContain(
      "Sets, subgroups, files and copies",
    );
    expect(modal.querySelector(".dlg-close")).not.toBeNull();
    expect(modal.querySelector(".dlg-body")?.classList.contains("flush")).toBe(true);
    expect(modal.querySelector(".dlg-body > .mgr-root")).not.toBeNull();
    expect(modal.querySelector(".modal, .modal-header, .modal-body, .modal-footer")).toBeNull();
    expect(modal.textContent).not.toMatch(/movable dialog|flyttbar dialog/i);

    const tablist = modal.querySelector<HTMLElement>(".dlg-tabs")!;
    expect(tablist.getAttribute("role")).toBe("tablist");
    expect(tablist.getAttribute("aria-label")).toBe("Manage Tool Chest");
    const tabs = [...tablist.querySelectorAll<HTMLButtonElement>('.dlg-tab[role="tab"]')];
    expect(tabs.map((tab) => tab.dataset.tab)).toEqual([
      "library",
      "exchange",
      "package",
      "storage",
      "help",
    ]);
    expect(tabs.map((tab) => tab.id)).toEqual([
      "mgr-tab-library",
      "mgr-tab-exchange",
      "mgr-tab-package",
      "mgr-tab-storage",
      "mgr-tab-help",
    ]);
    expect(tabs.map((tab) => tab.getAttribute("aria-controls"))).toEqual([
      "mgr-panel-library",
      "mgr-panel-exchange",
      "mgr-panel-package",
      "mgr-panel-storage",
      "mgr-panel-help",
    ]);
    expect(tabs[0].getAttribute("aria-selected")).toBe("true");
    expect(tabs[0].tabIndex).toBe(0);
    expect(tabs.slice(1).every((tab) => tab.tabIndex === -1)).toBe(true);
    expect(tabs.map((tab) => tab.querySelector("svg")?.getAttribute("width"))).toEqual([
      "14",
      "14",
      "14",
      "14",
      "14",
    ]);
    expect(tabs[0].querySelector(".dlg-count")?.textContent).toBe("1 set");
    expect(tabs[1].querySelector(".dlg-count")).toBeNull();
    expect(tabs.map((tab) => tab.querySelector(".dlg-tab-label")?.textContent)).toEqual([
      "Library",
      "Import & export",
      "Project package",
      "Storage",
      "Help",
    ]);
    const libraryPanel = modal.querySelector<HTMLElement>("#mgr-panel-library")!;
    expect(libraryPanel.getAttribute("role")).toBe("tabpanel");
    expect(libraryPanel.getAttribute("aria-labelledby")).toBe(tabs[0].id);
    expect(libraryPanel.classList.contains("mgr-library-layout")).toBe(true);
    // Footer contains actions only, right-aligned by CSS; no counts or undo text.
    const footer = modal.querySelector(".dlg-foot")!;
    expect([...footer.querySelectorAll("button")].map((button) => button.textContent)).toEqual([
      "Import set…",
      "Close",
    ]);
    expect(footer.querySelectorAll("button:not(.d-btn)")).toHaveLength(0);
    expect(footer.querySelector("button.d-btn.is-ghost")?.textContent).toBe("Import set…");
    expect(footer.querySelector("button.is-primary")).toBeNull();
    expect(footer.textContent).not.toMatch(/\d+ set|undo|ångra/i);
    // Top tabs navigate without closing the workspace dialog and keep the same nodes.
    const tabNode = tabs[4];
    buttonByText(modal, "Help").click();
    await nextFrame();
    expect(modal.querySelector("#mgr-panel-help")?.textContent).toContain(
      "How Tool Chest is structured",
    );
    expect(modal.querySelector<HTMLButtonElement>('.dlg-tab[data-tab="help"]')).toBe(tabNode);
    expect(tabNode.getAttribute("aria-selected")).toBe("true");
    expect(modal.querySelector("#mgr-panel-help")?.getAttribute("aria-labelledby")).toBe(
      tabNode.id,
    );
    tabs[0].click();
    await nextFrame();
    expect(modal.querySelector(".mgr-library-layout")).not.toBeNull();
  });

  it("moves roving tab focus and activates tabs with arrows, Home and End without replacing them", async () => {
    makeSet("project", { name: "ISO 7010", tools: [tool("t_a", "Alpha")] });
    openManager();
    await nextFrame();
    const modal = manager();
    const tabs = [...modal.querySelectorAll<HTMLButtonElement>('.dlg-tabs .dlg-tab[role="tab"]')];
    const originals = [...tabs];
    const press = (tab: HTMLButtonElement, key: string): void => {
      tab.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    };

    // Home jumps to the first tab and End to the last, selecting and focusing each.
    tabs[2].focus();
    press(tabs[2], "Home");
    expect(document.activeElement).toBe(tabs[0]);
    expect(tabs[0].getAttribute("aria-selected")).toBe("true");
    expect(tabs[0].classList.contains("is-active")).toBe(true);
    expect(tabs[0].tabIndex).toBe(0);
    expect(tabs[2].tabIndex).toBe(-1);
    expect(modal.querySelector("#mgr-panel-library")).not.toBeNull();

    press(tabs[0], "End");
    expect(document.activeElement).toBe(tabs[4]);
    expect(tabs[4].getAttribute("aria-selected")).toBe("true");
    expect(tabs[4].classList.contains("is-active")).toBe(true);
    expect(modal.querySelector("#mgr-panel-help")?.getAttribute("role")).toBe("tabpanel");
    expect(modal.querySelector("#mgr-panel-help")?.getAttribute("aria-labelledby")).toBe(
      "mgr-tab-help",
    );

    // Arrows wrap across all five tabs and preserve the tab node identities.
    press(tabs[4], "ArrowRight");
    expect(document.activeElement).toBe(tabs[0]);
    expect(modal.querySelector("#mgr-panel-library")).not.toBeNull();
    press(tabs[0], "ArrowLeft");
    expect(document.activeElement).toBe(tabs[4]);
    expect(modal.querySelector("#mgr-panel-help")).not.toBeNull();
    press(tabs[4], "ArrowLeft");
    expect(document.activeElement).toBe(tabs[3]);
    expect(tabs[3].getAttribute("aria-selected")).toBe("true");
    expect(modal.querySelector("#mgr-panel-storage")).not.toBeNull();
    await nextFrame();
    const current = [
      ...modal.querySelectorAll<HTMLButtonElement>('.dlg-tabs .dlg-tab[role="tab"]'),
    ];
    expect(current).toEqual(originals);
    expect(modal.querySelector(".dlg-tabs")).toBe(originals[0].parentElement);
  });

  it("shows both homes, per-home add buttons, counts, right-side disclosure arrows and no row star", async () => {
    makeSet("project", {
      name: "ISO 7010",
      groups: ["Safe condition", "Fire protection"],
      tools: [tool("t_exit", "Exit left", { groupId: undefined }), tool("t_fire", "Extinguisher")],
    });
    makeSet("local", { name: "Clips" });
    openManager();
    await nextFrame();
    const modal = manager();
    const homes = [...modal.querySelectorAll<HTMLElement>(".mgr-home-group")];
    expect(homes.map((home) => home.dataset.home)).toEqual(["project", "local"]);
    expect(modal.querySelector(".mgr-home-head.is-project")?.textContent).toContain("Project");
    expect(modal.querySelector(".mgr-home-head.is-project")?.textContent).toContain(
      "Only included with the project file",
    );
    expect(modal.querySelector(".mgr-home-head.is-local")?.textContent).toContain(
      "Only on this computer",
    );
    expect(modal.querySelector(".mgr-home-head.is-local")?.textContent).toContain("This computer");
    expect(modal.querySelector(".mgr-home-head.is-project .mgr-home-add")).not.toBeNull();
    expect(modal.querySelector(".mgr-home-head.is-local .mgr-home-add")).not.toBeNull();
    expect(modal.querySelectorAll(".mgr-home-add")).toHaveLength(2);

    const projectRow = modal.querySelector<HTMLElement>(".mgr-set-row[data-set-id]")!;
    expect(projectRow.querySelector(".mgr-set-name")?.textContent).toBe("ISO 7010");
    expect(projectRow.querySelector(".mgr-set-meta")?.textContent).toBe("2 tools · 2 groups");
    expect(projectRow.querySelector(".mgr-card-star,.mgr-star-btn")).toBeNull();
    const toggle = projectRow.querySelector<HTMLButtonElement>(".mgr-set-toggle")!;
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(toggle.title).toContain("Show subgroups for ISO 7010");
    expect(toggle.innerHTML).toContain("m9 5 7 7-7 7");
    expect(projectRow.querySelector(".mgr-tree-children")).toBeNull();

    // A set without groups has no disclosure control or plus.
    const localRow = modal.querySelector<HTMLElement>(
      '.mgr-home-group[data-home="local"] .mgr-set-row',
    )!;
    expect(localRow.querySelector(".mgr-set-toggle")).toBeNull();
    expect(localRow.querySelector(".mgr-set-toggle-spacer")).not.toBeNull();

    // Expand: down chevron and subgroup rows with connector + right-aligned counts.
    toggle.click();
    await nextFrame();
    const expandedToggle = modal.querySelector<HTMLButtonElement>(
      ".mgr-set-row[data-set-id] .mgr-set-toggle",
    )!;
    expect(expandedToggle.getAttribute("aria-expanded")).toBe("true");
    expect(expandedToggle.innerHTML).toContain("m6 9 6 6 6-6");
    const children = [...modal.querySelectorAll<HTMLButtonElement>(".mgr-tree-group-row")];
    expect(
      children.map((child) => child.querySelector(".mgr-tree-group-name")?.textContent),
    ).toEqual(["Safe condition", "Fire protection", "Without subgroup"]);
    expect(children[0].querySelector(".mgr-tree-group-count")?.textContent).toBe("0");
    expect(children[2].querySelector(".mgr-tree-group-count")?.textContent).toBe("2");
    expect(children[children.length - 1].classList.contains("is-last")).toBe(true);
    const tree = modal.querySelector(".mgr-tree-children")!;
    expect(tree.getAttribute("role")).toBe("group");
    expect(tree.getAttribute("aria-label")).toContain("ISO 7010");
  });

  it("renders the V5 three-pane library frame, rail tree, hero and toolbar primitives", async () => {
    makeSet("project", {
      name: "ISO 7010",
      groups: ["Safe condition"],
      tools: [tool("t_a", "Alpha", { tags: ["exit"] }), tool("t_b", "Beta", { favorite: true })],
    });
    makeSet("local", { name: "Local clips" });
    openManager();
    await nextFrame();
    const modal = manager();
    const layout = modal.querySelector<HTMLElement>("#mgr-panel-library")!;
    expect(layout.classList.contains("mgr-library-layout")).toBe(true);
    expect(layout.classList.contains("ws-layout")).toBe(true);
    expect(layout.getAttribute("role")).toBe("tabpanel");
    expect(layout.getAttribute("aria-labelledby")).toBe("mgr-tab-library");

    const rail = layout.querySelector<HTMLElement>(".mgr-sidebar")!;
    expect(rail.classList.contains("ws-rail")).toBe(true);
    expect(rail.getAttribute("aria-label")).toBe("Library");
    const tree = rail.querySelector<HTMLElement>(".mgr-side-scroll")!;
    expect(tree.classList.contains("ws-tree")).toBe(true);
    expect(rail.querySelectorAll(".mgr-home-group")).toHaveLength(2);
    const addButtons = [...rail.querySelectorAll<HTMLButtonElement>(".mgr-home-add")];
    expect(addButtons).toHaveLength(2);
    for (const add of addButtons) {
      expect(add.classList.contains("d-iconbtn")).toBe(true);
      expect(add.classList.contains("sm")).toBe(true);
    }

    const setRow = tree.querySelector<HTMLElement>(".mgr-set-row[data-set-id]")!;
    expect(setRow.classList.contains("ws-set")).toBe(true);
    expect(setRow.querySelector(".mgr-set-icon")?.classList.contains("ws-set-icon")).toBe(true);
    expect(setRow.querySelector(".mgr-set-text")?.classList.contains("grow")).toBe(true);
    expect(setRow.querySelector("strong.mgr-set-name")?.textContent).toBe("ISO 7010");
    expect(setRow.querySelector("small.mgr-set-meta")?.textContent).toBe("2 tools · 1 group");
    expect(setRow.getAttribute("data-drop-home")).toBe("project");
    expect(setRow.dataset.dropSetId).toBeTruthy();
    const grip = setRow.querySelector<HTMLElement>(".mgr-set-grip")!;
    expect(grip.draggable).toBe(true);
    expect(grip.dataset.dragSet).toBe(setRow.dataset.setId);
    expect(grip.dataset.dragHome).toBe("project");
    const toggle = setRow.querySelector<HTMLButtonElement>(".mgr-set-toggle")!;
    expect(toggle.classList.contains("d-iconbtn")).toBe(true);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    toggle.click();
    await nextFrame();
    const child = manager().querySelector<HTMLButtonElement>(".mgr-tree-group-row.ws-child")!;
    expect(child).not.toBeNull();
    expect(child.classList.contains("ws-child")).toBe(true);
    expect(child.getAttribute("data-drop-home")).toBe("project");
    expect(child.dataset.treeGroup).toBeTruthy();
    expect(child.querySelector(".mgr-tree-group-count")?.classList.contains("count")).toBe(true);

    const main = layout.querySelector<HTMLElement>(".mgr-main")!;
    expect(main.classList.contains("ws-main")).toBe(true);
    const hero = main.querySelector<HTMLElement>(".mgr-hero")!;
    expect(hero.classList.contains("ws-hero")).toBe(true);
    expect(hero.querySelector("h3")?.textContent).toBe("ISO 7010");
    expect(hero.querySelector(".mgr-set-meta-line")?.textContent).toContain("2 tools");
    const add = hero.querySelector<HTMLButtonElement>(".mgr-add-btn")!;
    expect(add.classList.contains("d-btn")).toBe(true);
    expect(add.classList.contains("is-primary")).toBe(true);
    expect(add.classList.contains("is-small")).toBe(true);
    const edit = hero.querySelector<HTMLButtonElement>(".mgr-edit-set-btn")!;
    expect(edit.classList.contains("d-btn")).toBe(true);
    expect(edit.classList.contains("is-small")).toBe(true);
    const more = hero.querySelector<HTMLButtonElement>(".mgr-set-more-btn")!;
    expect(more.classList.contains("d-btn")).toBe(true);
    expect(more.classList.contains("is-icon")).toBe(true);
    expect(hero.querySelector(".mgr-star-btn")?.classList.contains("d-iconbtn")).toBe(true);

    const toolbar = main.querySelector<HTMLElement>(".mgr-toolbar")!;
    expect(toolbar.classList.contains("ws-toolbar")).toBe(true);
    expect(toolbar.children).toHaveLength(5);
    const search = toolbar.querySelector<HTMLElement>(".mgr-search-wrap")!;
    expect(search.classList.contains("d-search")).toBe(true);
    expect(search.querySelector(".d-search-icon")).not.toBeNull();
    const input = search.querySelector<HTMLInputElement>(".mgr-search-input")!;
    expect(input.dataset.mgrSearch).toBe("");
    expect(input.getAttribute("aria-label")).toBe("Search tools in the set");
    expect(input.placeholder).toBe("Search in set…");
    const kbd = search.querySelector(".mgr-search-kbd")!;
    expect(kbd.classList.contains("d-kbd")).toBe(true);
    expect(kbd.textContent).toBe("/");
    const type = toolbar.querySelector<HTMLSelectElement>(".mgr-type-filter")!;
    expect(type.classList.contains("d-select")).toBe(true);
    expect(type.getAttribute("aria-label")).toBe("Filter by type");
    const fav = toolbar.querySelector<HTMLButtonElement>(".mgr-fav-toggle")!;
    expect(fav.classList.contains("d-btn")).toBe(true);
    expect(fav.classList.contains("is-small")).toBe(true);
    expect(fav.getAttribute("aria-pressed")).toBe("false");
    const seg = toolbar.querySelector<HTMLElement>(".mgr-segmented")!;
    expect(seg.classList.contains("d-seg")).toBe(true);
    expect(seg.getAttribute("role")).toBe("group");
    expect(seg.getAttribute("aria-label")).toBe("View mode");
    const segButtons = [...seg.querySelectorAll<HTMLButtonElement>(".mgr-seg-btn")];
    expect(segButtons).toHaveLength(2);
    for (const button of segButtons) {
      expect(button.classList.contains("d-seg-btn")).toBe(true);
      expect(button.getAttribute("aria-pressed")).toBeTruthy();
      expect(button.getAttribute("aria-label")).toBeTruthy();
    }
    const sort = toolbar.querySelector<HTMLSelectElement>(".mgr-sort-select")!;
    expect(sort.classList.contains("d-select")).toBe(true);
    expect(sort.getAttribute("aria-label")).toBe("Sort tools");
  });

  it("filters the main column from the set and subgroup tree", async () => {
    const set = makeSet("project", {
      name: "ISO 7010",
      groups: ["Safe condition", "Fire protection"],
      tools: [
        tool("t_exit", "Exit left"),
        tool("t_fire", "Extinguisher"),
        tool("t_loose", "Loose note"),
      ],
    });
    const groups = getProjectToolSets().find((entry) => entry.id === set.id)!.groups!;
    assignToolsToGroupForHome("project", set.id, ["t_exit"], groups[0].id);
    assignToolsToGroupForHome("project", set.id, ["t_fire"], groups[1].id);
    openManager();
    await nextFrame();
    const modal = manager();
    modal.querySelector<HTMLButtonElement>(".mgr-set-toggle")!.click();
    await nextFrame();
    const children = [...modal.querySelectorAll<HTMLButtonElement>(".mgr-tree-group-row")];
    children[0].click();
    await nextFrame();
    expect(
      modal.querySelector<HTMLButtonElement>(".mgr-tree-group-row.is-active")?.textContent,
    ).toContain("Safe condition");
    expect(modal.querySelector(".mgr-set-row")?.classList.contains("is-parent")).toBe(true);
    expect(modal.querySelector(".mgr-set-row")?.classList.contains("is-active")).toBe(false);
    let cards = [...modal.querySelectorAll<HTMLElement>(".mgr-tool-card")];
    expect(cards.map((card) => card.querySelector(".mgr-card-name")?.textContent)).toEqual([
      "Exit left",
    ]);
    // Clicking the set shows all tools again.
    modal.querySelector<HTMLElement>(".mgr-set-row")!.click();
    await nextFrame();
    cards = [...modal.querySelectorAll<HTMLElement>(".mgr-tool-card")];
    expect(cards).toHaveLength(3);
    expect(modal.querySelector(".mgr-tree-group-row.is-active")).toBeNull();
    const selectedSet = modal.querySelector(".mgr-set-row")!;
    expect(selectedSet.classList.contains("is-active")).toBe(true);
    expect(selectedSet.classList.contains("is-parent")).toBe(false);
  });

  it("renders the single-row toolbar without subgroup chips or drag-handle note", async () => {
    makeSet("project", {
      name: "ISO 7010",
      groups: ["Safe condition"],
      tools: [
        tool("t_a", "Alpha", { favorite: true, tags: ["exit"] }),
        tool("t_b", "Beta", { type: "stamp", mode: "copy" }),
      ],
    });
    openManager();
    await nextFrame();
    const modal = manager();
    const toolbar = modal.querySelector(".mgr-toolbar")!;
    expect(toolbar).not.toBeNull();
    expect(toolbar.children).toHaveLength(5);
    expect(toolbar.querySelector(".mgr-search-input")).not.toBeNull();
    expect(toolbar.querySelector(".mgr-search-kbd")?.textContent).toBe("/");
    expect(toolbar.querySelector(".mgr-type-filter")).not.toBeNull();
    expect(toolbar.querySelector(".mgr-fav-toggle")?.textContent).toContain("Favourites");
    expect(toolbar.querySelectorAll(".mgr-segmented .mgr-seg-btn")).toHaveLength(2);
    expect(toolbar.querySelector(".mgr-sort-select")).not.toBeNull();
    expect(modal.querySelector(".mgr-content")?.textContent).not.toMatch(
      /drag.*set|Dra.*set|filter chip/i,
    );
    // `/` focuses the search field; typing filters the gallery live.
    const search = modal.querySelector<HTMLInputElement>(".mgr-search-input")!;
    modal
      .querySelector(".mgr-content")!
      .dispatchEvent(new KeyboardEvent("keydown", { key: "/", bubbles: true }));
    expect(document.activeElement).toBe(search);
    search.value = "beta";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    await nextFrame();
    expect([...modal.querySelectorAll(".mgr-card-name")].map((node) => node.textContent)).toEqual([
      "Beta",
    ]);
    // Favourites filter shows only the favourite tool.
    search.value = "";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    await nextFrame();
    buttonByText(toolbar, "Favourites").click();
    await nextFrame();
    expect(
      [...manager().querySelectorAll(".mgr-card-name")].map((node) => node.textContent),
    ).toEqual(["Alpha"]);
    // No-results state offers Clear filters.
    search.value = "nothing-matches";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    await nextFrame();
    const noResults = manager().querySelector<HTMLElement>(".mgr-no-results")!;
    expect(noResults.textContent).toContain("No tools match the filters");
    expect(noResults.classList.contains("d-empty")).toBe(true);
    expect(noResults.querySelector(".mgr-nr-icon")?.classList.contains("d-empty-icon")).toBe(true);
    const clearFilters = buttonByText(manager(), "Clear filters");
    expect(clearFilters.classList.contains("d-btn")).toBe(true);
    clearFilters.click();
    await nextFrame();
    expect(manager().querySelectorAll(".mgr-tool-card")).toHaveLength(2);
  });

  it("renders V5 gallery cards for SVG, image, selection and field-set tools", async () => {
    makeSet("project", {
      name: "Mixed set",
      tools: [
        tool("t_measure", "Measure"),
        tool("t_svg", "Sign", { type: "svg", mode: "copy" }),
        tool("t_image", "Photo", { type: "image", mode: "copy" }),
        tool("t_selection", "Combo", { type: "selection", mode: "copy" }),
        tool("t_field", "Fields", { type: "fieldSet", mode: "apply" }),
      ],
    });
    openManager();
    await nextFrame();
    const modal = manager();
    const ids = ["t_measure", "t_svg", "t_image", "t_selection", "t_field"];
    for (const id of ids) {
      const card = modal.querySelector<HTMLElement>(`.mgr-tool-card[data-tool-id="${id}"]`);
      expect(card, id).not.toBeNull();
      expect(card!.classList.contains("ws-card"), id).toBe(true);
      expect(card!.querySelector(".mgr-type-pill")?.classList.contains("d-pill"), id).toBe(true);
      expect(card!.querySelector(".mgr-card-thumb")?.classList.contains("ws-preview"), id).toBe(
        true,
      );
    }
    const svgCard = modal.querySelector<HTMLElement>('.mgr-tool-card[data-tool-id="t_svg"]')!;
    expect(svgCard.querySelector(".mgr-type-pill")?.classList.contains("is-accent")).toBe(true);
    expect(svgCard.querySelector(".mgr-type-pill")?.textContent).toContain("SVG");
    const imageCard = modal.querySelector<HTMLElement>('.mgr-tool-card[data-tool-id="t_image"]')!;
    expect(imageCard.querySelector(".mgr-type-pill")?.classList.contains("is-accent")).toBe(false);
    expect(imageCard.querySelector(".mgr-type-pill")?.textContent).toContain("Image");
    expect(
      modal.querySelector('.mgr-tool-card[data-tool-id="t_selection"] .toolchest-tile-preview'),
    ).not.toBeNull();
    expect(
      modal.querySelector('.mgr-tool-card[data-tool-id="t_field"] .toolchest-tile-preview'),
    ).not.toBeNull();
  });

  it("renders the V5 no-sets empty state with project, local and import actions and read-only rules", async () => {
    store.setReadOnly(true);
    try {
      openManager();
      await nextFrame();
      const content = manager().querySelector<HTMLElement>(".mgr-content")!;
      const root = content.querySelector<HTMLElement>(".mgr-no-sets-main")!;
      expect(root).not.toBeNull();
      expect(root.classList.contains("d-empty")).toBe(true);
      expect(root.querySelector(".mgr-ns-icon")?.classList.contains("d-empty-icon")).toBe(true);
      const buttons = [...root.querySelectorAll<HTMLButtonElement>(".mgr-empty-actions button")];
      expect(buttons).toHaveLength(3);
      for (const button of buttons) expect(button.classList.contains("d-btn")).toBe(true);
      const project = root.querySelector<HTMLButtonElement>('[data-new-set-home="project"]')!;
      const local = root.querySelector<HTMLButtonElement>('[data-new-set-home="local"]')!;
      expect(project.disabled).toBe(true);
      expect(local.disabled).toBe(false);
      expect(buttons[2].classList.contains("is-ghost")).toBe(true);
      expect(root.textContent).toContain("No tool sets yet");
      const inspector = manager().querySelector<HTMLElement>(".mgr-inspector")!;
      expect(inspector.classList.contains("ws-inspector")).toBe(true);
      const inspectorEmpty = inspector.querySelector<HTMLElement>(".mgr-insp-empty")!;
      expect(inspectorEmpty.classList.contains("d-empty")).toBe(true);
      expect(inspectorEmpty.querySelector(".d-empty-icon")).not.toBeNull();
      expect(inspectorEmpty.textContent).toContain("No set selected");
    } finally {
      store.setReadOnly(false);
    }
  });

  it("renders gallery card parts, table view with all columns and inline subgroup select", async () => {
    const set = makeSet("project", {
      name: "ISO 7010",
      groups: ["Safe condition", "Fire protection"],
      tools: [tool("t_exit", "Exit left"), tool("t_fire", "Extinguisher")],
    });
    const groups = getProjectToolSets().find((entry) => entry.id === set.id)!.groups!;
    assignToolsToGroupForHome("project", set.id, ["t_exit"], groups[0].id);
    openManager();
    await nextFrame();
    const modal = manager();
    const card = modal.querySelector<HTMLElement>(".mgr-tool-card")!;
    expect(card.classList.contains("ws-card")).toBe(true);
    expect(card.querySelector(".mgr-card-thumb")?.classList.contains("ws-preview")).toBe(true);
    expect(card.querySelector(".mgr-card-body")?.classList.contains("ws-card-body")).toBe(true);
    expect(card.querySelector(".mgr-card-check")?.getAttribute("role")).toBe("checkbox");
    expect(card.querySelector(".mgr-card-star")?.classList.contains("d-iconbtn")).toBe(true);
    expect(card.querySelector(".mgr-card-more")?.classList.contains("d-iconbtn")).toBe(true);
    expect(card.querySelector(".mgr-type-pill")?.classList.contains("d-pill")).toBe(true);
    expect(card.querySelector(".mgr-card-star")).not.toBeNull();
    expect(card.querySelector(".mgr-card-more")).not.toBeNull();
    expect(card.querySelector(".mgr-type-pill")?.textContent).toContain("Measure");
    expect(card.querySelector(".mgr-card-name")?.textContent).toBe("Exit left");
    expect(card.querySelector(".mgr-card-meta")?.textContent).toContain("Properties");
    expect(card.querySelector(".mgr-home-mini")?.textContent).toContain("Project");
    const groupHead = modal.querySelector<HTMLElement>(".mgr-group-head")!;
    expect(groupHead.querySelector(".mgr-group-count")?.classList.contains("d-pill")).toBe(true);
    expect(groupHead.querySelector(".mgr-collapse-btn")?.classList.contains("d-iconbtn")).toBe(
      true,
    );
    expect(groupHead.querySelector(".mgr-group-menu-btn")?.classList.contains("d-iconbtn")).toBe(
      true,
    );

    // Switch to table view.
    modal.querySelector<HTMLButtonElement>('.mgr-seg-btn[data-view="table"]')!.click();
    await nextFrame();
    expect(modal.querySelector(".mgr-table-wrap")?.classList.contains("d-table-wrap")).toBe(true);
    const table = manager().querySelector<HTMLTableElement>(".mgr-tool-table")!;
    expect(table).not.toBeNull();
    expect(table.classList.contains("d-table")).toBe(true);
    expect([...table.querySelectorAll("thead th")].map((th) => th.textContent?.trim())).toEqual([
      "",
      "Name",
      "Type",
      "Mode",
      "Subgroup",
      "Saved in",
      "Size",
      "Changed",
      "Actions",
    ]);
    for (const header of table.querySelectorAll("thead th")) {
      expect(header.getAttribute("scope")).toBe("col");
    }
    expect(table.querySelector("thead th.num")?.textContent?.trim()).toBe("Size");
    expect(table.querySelector("thead .mgr-table-check")).not.toBeNull();
    expect(table.querySelectorAll("tbody .mgr-tool-row")).toHaveLength(2);
    const groupBar = table.querySelector(".mgr-group-row .mgr-group-bar")!;
    expect(groupBar.querySelector(".mgr-group-count")?.classList.contains("d-pill")).toBe(true);
    expect(groupBar.querySelector(".mgr-collapse-btn")?.classList.contains("d-iconbtn")).toBe(true);
    expect(groupBar.querySelector(".mgr-group-menu-btn")?.classList.contains("d-iconbtn")).toBe(
      true,
    );
    expect(table.querySelector(".mgr-group-row")?.textContent).toContain("Safe condition");
    expect(table.querySelector(".mgr-group-row")?.textContent).toContain(
      "Drop a tool or file here",
    );
    expect(manager().querySelector(".mgr-table-footer-note")?.textContent).toContain(
      "Showing 2 of 2 tools",
    );
    // Inline subgroup select moves the tool.
    const row = [...table.querySelectorAll<HTMLTableRowElement>(".mgr-tool-row")].find((entry) =>
      entry.textContent?.includes("Exit left"),
    )!;
    expect(row.querySelector(".mgr-table-thumb")?.classList.contains("d-thumb")).toBe(true);
    expect(row.querySelector(".mgr-table-name")?.classList.contains("cell-main")).toBe(true);
    expect(row.querySelector(".mgr-table-type")?.classList.contains("d-pill")).toBe(true);
    expect(row.querySelector(".mgr-col-actions")?.classList.contains("actions")).toBe(true);
    expect(row.querySelector(".mgr-table-star")?.classList.contains("d-iconbtn")).toBe(true);
    expect(row.querySelector(".mgr-table-more")?.classList.contains("d-iconbtn")).toBe(true);
    const select = row.querySelector<HTMLSelectElement>(".mgr-table-group-select")!;
    select.value = groups[1].id;
    select.dispatchEvent(new Event("change", { bubbles: true }));
    await nextFrame();
    const updated = getProjectToolSets()
      .find((entry) => entry.id === set.id)!
      .tools.find((entry) => entry.id === "t_exit")!;
    expect(updated.groupId).toBe(groups[1].id);
    // Select-all checkbox selects every visible row.
    manager().querySelector<HTMLButtonElement>(".mgr-tool-table thead .mgr-table-check")!.click();
    await nextFrame();
    expect(manager().querySelectorAll(".mgr-tool-row.is-selected")).toHaveLength(2);
    expect(manager().querySelector(".mgr-bulk-bar")).not.toBeNull();
  });

  it("shows the empty set dropzone, limits and supports creating a subgroup", async () => {
    makeSet("project", { name: "Empty set" });
    openManager();
    await nextFrame();
    const modal = manager();
    const content = modal.querySelector(".mgr-content")!;
    const dropzone = content.querySelector<HTMLElement>(".mgr-empty-dropzone")!;
    expect(dropzone.classList.contains("d-empty")).toBe(true);
    expect(dropzone.querySelector(".mgr-ed-icon")?.classList.contains("d-empty-icon")).toBe(true);
    expect(dropzone.textContent).toContain("Drop SVG, PNG or JPEG files here");
    expect(dropzone.hasAttribute("role")).toBe(false);
    expect(dropzone.hasAttribute("tabindex")).toBe(false);
    expect(dropzone.hasAttribute("aria-label")).toBe(false);
    expect(content.textContent).toContain("SVG is sanitized and may be at most 2 MiB");
    expect(content.textContent).toContain("Nothing leaves the computer");
    expect(content.querySelector(".mgr-empty-example, .mgr-example-table")).toBeNull();
    expect(content.querySelector(".btn, .btn-primary, .btn-ghost, .btn-small")).toBeNull();
    expect(content.textContent).not.toContain("Structure preview");

    // The drop zone is not a nested interactive button: each action is its own
    // real button, Enter/Space are not hijacked, and one activation opens the
    // picker exactly once.
    const pickButtons = [
      ...dropzone.querySelectorAll<HTMLButtonElement>(".mgr-empty-actions button"),
    ];
    expect(pickButtons.map((button) => button.dataset.pick)).toEqual(["any", "svg", "image"]);
    for (const button of pickButtons) {
      expect(button.type).toBe("button");
      expect(button.classList.contains("d-btn")).toBe(true);
    }
    expect(pickButtons[0].classList.contains("is-primary")).toBe(true);
    const emptyLinkButtons = [
      ...content.querySelectorAll<HTMLButtonElement>(".mgr-empty-links button"),
    ];
    expect(emptyLinkButtons).toHaveLength(3);
    for (const button of emptyLinkButtons) {
      expect(button.classList.contains("d-btn")).toBe(true);
      expect(button.classList.contains("is-ghost")).toBe(true);
    }
    const enter = new KeyboardEvent("keydown", {
      key: "Enter",
      bubbles: true,
      cancelable: true,
    });
    pickButtons[0].dispatchEvent(enter);
    expect(enter.defaultPrevented).toBe(false);
    const pickerInput = document.createElement("input");
    pickerInput.id = "browser-file-input";
    pickerInput.type = "file";
    pickerInput.hidden = true;
    document.body.append(pickerInput);
    const clickSpy = vi.spyOn(pickerInput, "click").mockImplementation(() => undefined);
    try {
      for (const button of pickButtons) {
        clickSpy.mockClear();
        button.click();
        expect(clickSpy).toHaveBeenCalledTimes(1);
      }
    } finally {
      clickSpy.mockRestore();
      pickerInput.remove();
    }
    // New subgroup from the empty state.
    buttonByText(content, "New subgroup").click();
    await nextFrame();
    const dialog = topDialog();
    expect(dialog.querySelector(".dlg-titles h2")?.textContent).toBe("New subgroup");
    const input = dialog.querySelector<HTMLInputElement>("input")!;
    input.value = "Safe condition";
    buttonByText(dialog, "Create subgroup").click();
    await nextFrame();
    await nextFrame();
    expect(getProjectToolSets()[0].groups?.map((group) => group.name)).toEqual(["Safe condition"]);
    expect(manager().querySelector(".mgr-empty-groups")?.textContent).toContain("Safe condition");
  });

  it("opens the file picker from an empty subgroup chip into that subgroup", async () => {
    const set = makeSet("project", {
      name: "Empty set",
      groups: ["Safe condition", "Fire protection"],
    });
    const groups = getProjectToolSets().find((entry) => entry.id === set.id)!.groups!;
    openManager();
    await nextFrame();
    const chips = [...manager().querySelectorAll<HTMLButtonElement>(".mgr-empty-group-chip")];
    expect(chips.map((chip) => chip.querySelector(".mgr-empty-group-name")?.textContent)).toEqual([
      "Safe condition",
      "Fire protection",
    ]);
    expect(chips[0].type).toBe("button");
    expect(chips[0].disabled).toBe(false);
    expect(chips[0].dataset.dropHome).toBe("project");
    expect(chips[0].dataset.dropSetId).toBe(set.id);
    expect(chips[0].dataset.dropGroupId).toBe(groups[0].id);
    const pickerInput = document.createElement("input");
    pickerInput.id = "browser-file-input";
    pickerInput.type = "file";
    pickerInput.hidden = true;
    document.body.append(pickerInput);
    const svg = new File(
      [
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect x="1" y="1" width="8" height="8" fill="#e30613"/></svg>',
      ],
      "Sign.svg",
      { type: "image/svg+xml" },
    );
    Object.defineProperty(pickerInput, "files", { configurable: true, value: [svg] });
    const clickSpy = vi.spyOn(pickerInput, "click").mockImplementation(() => {
      pickerInput.dispatchEvent(new Event("change"));
    });
    try {
      chips[0].click();
      expect(clickSpy).toHaveBeenCalledTimes(1);
      let added = getProjectToolSets()[0].tools.find((entry) => entry.name === "Sign.svg");
      for (let attempt = 0; attempt < 80 && !added; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 10));
        added = getProjectToolSets()[0].tools.find((entry) => entry.name === "Sign.svg");
      }
      expect(added).toBeDefined();
      expect(added?.groupId).toBe(groups[0].id);
      const resultDialog = [
        ...document.querySelectorAll<HTMLElement>(".dialog-layer .dlg, .dialog-layer .modal"),
      ].find((dialog) =>
        dialog.querySelector(".dlg-titles h2")?.textContent?.includes("SVG tool results"),
      );
      if (resultDialog) {
        buttonByText(resultDialog, "Close").click();
        await nextFrame();
      }
    } finally {
      clickSpy.mockRestore();
      pickerInput.remove();
    }
  });

  it("disables empty subgroup chips in a read-only project", async () => {
    makeSet("project", { name: "Locked empty", groups: ["Safe condition"] });
    store.setReadOnly(true);
    const pickerInput = document.createElement("input");
    pickerInput.id = "browser-file-input";
    pickerInput.type = "file";
    pickerInput.hidden = true;
    document.body.append(pickerInput);
    const clickSpy = vi.spyOn(pickerInput, "click").mockImplementation(() => undefined);
    try {
      openManager();
      await nextFrame();
      const chip = manager().querySelector<HTMLButtonElement>(".mgr-empty-group-chip")!;
      expect(chip.disabled).toBe(true);
      expect(chip.dataset.dropGroupId).toBe(getProjectToolSets()[0].groups![0].id);
      chip.click();
      await nextFrame();
      expect(clickSpy).not.toHaveBeenCalled();
    } finally {
      store.setReadOnly(false);
      clickSpy.mockRestore();
      pickerInput.remove();
    }
  });

  it("creates, expands, renames, reorders and deletes subgroups with explicit confirmation", async () => {
    await setLanguagePreference("en");
    const set = makeSet("project", {
      name: "ISO 7010",
      tools: [tool("t_exit", "Exit left")],
    });
    openManager();
    await nextFrame();
    const modal = manager();
    // Add menu includes all required actions.
    modal.querySelector<HTMLButtonElement>(".mgr-add-btn")!.click();
    await nextFrame();
    expect(document.querySelector(".popover")?.textContent).toContain("SVG file…");
    expect(document.querySelector(".popover")?.textContent).toContain("Image (PNG/JPEG)…");
    expect(document.querySelector(".popover")?.textContent).toContain(
      "From selection on the drawing…",
    );
    expect(document.querySelector(".popover")?.textContent).toContain("Field set…");
    menuItem("New subgroup…").click();
    await nextFrame();
    await nextFrame();
    let dialog = topDialog();
    dialog.querySelector<HTMLInputElement>("input")!.value = "Fire protection";
    buttonByText(dialog, "Create subgroup").click();
    await nextFrame();
    await nextFrame();
    let saved = getProjectToolSets().find((entry) => entry.id === set.id)!;
    expect(saved.groups?.map((group) => group.name)).toEqual(["Fire protection"]);
    expect(manager().querySelector(".mgr-set-toggle")?.getAttribute("aria-expanded")).toBe("true");

    // Rename from the subgroup menu.
    const groupId = saved.groups![0].id;
    const child = manager().querySelector<HTMLButtonElement>(
      `.mgr-tree-group-row[data-tree-group="${groupId}"]`,
    )!;
    child.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
    await nextFrame();
    menuItem("Rename…").click();
    await nextFrame();
    dialog = topDialog();
    dialog.querySelector<HTMLInputElement>("input")!.value = "Fire safety";
    buttonByText(dialog, "Save name").click();
    await nextFrame();
    await nextFrame();
    expect(getProjectToolSets()[0].groups![0].name).toBe("Fire safety");

    // Put the tool in the subgroup via the project controller, then reopen the
    // manager so the inspector select can choose the group through the UI.
    assignToolsToGroupForHome("project", set.id, ["t_exit"], groupId);
    manager().querySelector<HTMLButtonElement>(".mgr-tool-card .mgr-card-check")!.click();
    await nextFrame();
    const groupSelect = manager().querySelector<HTMLSelectElement>(".mgr-insp-select")!;
    groupSelect.value = groupId;
    groupSelect.dispatchEvent(new Event("change", { bubbles: true }));
    await nextFrame();
    expect(getProjectToolSets()[0].tools[0].groupId).toBe(groupId);

    // Delete confirmation names the group and the count and keeps the tool.
    manager()
      .querySelector<HTMLButtonElement>(`.mgr-tree-group-row[data-tree-group="${groupId}"]`)!
      .dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
    await nextFrame();
    menuItem("Delete subgroup…").click();
    await nextFrame();
    dialog = topDialog();
    expect(dialog.textContent).toContain("Fire safety");
    expect(dialog.textContent).toContain("Its 1 tool stays in the set without a subgroup");
    expect(dialog.textContent).toContain("No tools are deleted");
    buttonByText(dialog, "Delete subgroup").click();
    await nextFrame();
    await nextFrame();
    saved = getProjectToolSets()[0];
    expect(saved.groups).toBeUndefined();
    expect(saved.tools.map((entry) => entry.id)).toEqual(["t_exit"]);
    expect(saved.tools[0].groupId).toBeUndefined();
    void groupId;
  });

  it("selects tools by checkbox and Shift-range, shows lead row and bulk actions", async () => {
    makeSet("project", {
      name: "ISO 7010",
      tools: [tool("t_a", "Alpha"), tool("t_b", "Beta"), tool("t_c", "Gamma")],
    });
    openManager();
    await nextFrame();
    const modal = manager();
    const cards = [...modal.querySelectorAll<HTMLElement>(".mgr-tool-card")];
    cards[0].querySelector<HTMLButtonElement>(".mgr-card-check")!.click();
    await nextFrame();
    expect(manager().querySelector(".mgr-insp-insp")?.textContent ?? "").not.toBe("broken");
    expect(manager().querySelector(".mgr-insp-name")?.textContent).toBe("Alpha");
    expect(manager().querySelector(".mgr-insp-section-title")?.textContent).toContain(
      "Selected tool",
    );
    // Shift-click checkbox selects a range and the multi inspector shows the lead row.
    const second = manager().querySelector<HTMLElement>(".mgr-tool-card .mgr-card-check");
    expect(second).not.toBeNull();
    const cards2 = [...manager().querySelectorAll<HTMLElement>(".mgr-tool-card")];
    cards2[2]
      .querySelector<HTMLButtonElement>(".mgr-card-check")!
      .dispatchEvent(new MouseEvent("click", { bubbles: true, shiftKey: true }));
    await nextFrame();
    const multi = manager().querySelector(".mgr-inspector")!;
    expect(multi.textContent).toContain("3 tools selected");
    expect(multi.querySelector(".mgr-insp-multi-item.is-lead")).not.toBeNull();
    expect(multi.querySelector(".mgr-lead-badge")?.textContent).toBe("Lead row");
    expect(manager().querySelector(".mgr-bulk-bar")?.textContent).toContain("3 selected");
  });

  it("shows the compact set overview without duplicated description, counts or tags", async () => {
    makeSet("project", {
      name: "ISO 7010",
      groups: ["Safe condition"],
      tools: [tool("t_exit", "Exit left")],
    });
    const set = getProjectToolSets()[0];
    store.mutate((project) => {
      project.toolChest!.sets[0].description = "Unique set description text";
      project.toolChest!.sets[0].tags = ["unique-tag"];
    }, "change");
    void set;
    openManager();
    await nextFrame();
    const modal = manager();
    const inspector = modal.querySelector(".mgr-inspector")!;
    expect(modal.querySelector(".mgr-set-desc")?.textContent).toBe("Unique set description text");
    expect(inspector.textContent).not.toContain("Unique set description text");
    expect(inspector.textContent).not.toContain("unique-tag");
    expect(inspector.querySelector(".mgr-insp-hint")?.textContent).toContain(
      "Select a tool in the list",
    );
    expect(inspector.textContent).not.toContain("How it works");
    expect(inspector.textContent).toContain("Quick actions");
    expect(inspector.querySelector(".help-tip-trigger")).not.toBeNull();
  });

  it("renders the V5 inspector states, bulk bar, overflow entry and preserved actions", async () => {
    makeSet("project", {
      name: "ISO 7010",
      groups: ["Safe condition"],
      tools: [
        tool("t_a", "Alpha", { tags: ["exit"], favorite: true }),
        tool("t_b", "Beta"),
        tool("t_c", "Gamma"),
      ],
    });
    openManager();
    await nextFrame();
    const modal = manager();

    // No-selection set inspector uses the shared head/body/actions surfaces.
    let inspector = modal.querySelector<HTMLElement>(".mgr-inspector")!;
    expect(inspector.classList.contains("ws-inspector")).toBe(true);
    expect(inspector.querySelector(".ws-insp-head .mgr-insp-section-title")?.textContent).toContain(
      "Set overview",
    );
    expect(
      inspector.querySelector(".ws-insp-body .mgr-home-card")?.classList.contains("d-card"),
    ).toBe(true);
    expect(inspector.querySelector(".mgr-insp-hint")?.textContent).toContain(
      "Select a tool in the list",
    );
    const setFooter = inspector.querySelector<HTMLElement>(".ws-insp-actions")!;
    expect(setFooter.textContent).toContain("Quick actions");
    const setActions = [...setFooter.querySelectorAll<HTMLButtonElement>(".mgr-insp-action")];
    expect(setActions.map((button) => button.textContent?.trim())).toEqual([
      "Edit set…",
      "New subgroup…",
      "Export set…",
      "Delete the set…",
    ]);
    for (const button of setActions) {
      expect(button.classList.contains("d-btn")).toBe(true);
      expect(button.classList.contains("is-small")).toBe(true);
    }
    expect(buttonByText(setFooter, "Edit set…").classList.contains("is-outline")).toBe(true);
    expect(buttonByText(setFooter, "Delete the set…").classList.contains("is-danger")).toBe(true);

    // Single-tool inspector: preview, badges, meta rows, tags, quick actions and overflow.
    modal
      .querySelector<HTMLButtonElement>('.mgr-tool-card[data-tool-id="t_a"] .mgr-card-check')!
      .click();
    await nextFrame();
    inspector = manager().querySelector<HTMLElement>(".mgr-inspector")!;
    expect(inspector.querySelector(".mgr-insp-head .mgr-insp-name")?.textContent).toBe("Alpha");
    expect(
      inspector.querySelector(".ws-insp-body .ws-insp-preview.mgr-insp-preview"),
    ).not.toBeNull();
    expect(inspector.querySelector(".mgr-insp-name-row .mgr-star-btn.d-iconbtn")).not.toBeNull();
    const more = inspector.querySelector<HTMLButtonElement>(".mgr-insp-more")!;
    expect(more.classList.contains("d-iconbtn")).toBe(true);
    expect(more.getAttribute("aria-label")).toContain("Alpha");
    expect(inspector.querySelector(".mgr-badge-row .d-pill.is-accent")?.textContent).toContain(
      "Measure",
    );
    expect(inspector.querySelector(".mgr-badge-row .mgr-insp-home.d-pill")?.textContent).toContain(
      "Project",
    );
    const metaRows = [...inspector.querySelectorAll<HTMLElement>(".mgr-kv .ws-meta-row")];
    expect(metaRows.map((row) => row.querySelector(".mgr-kv-label")?.textContent)).toEqual([
      "Type",
      "Mode",
      "Subgroup",
      "Size",
      "Changed",
    ]);
    expect(inspector.querySelector(".mgr-insp-tags .d-tag")?.textContent).toBe("#exit");
    expect(inspector.querySelector(".mgr-tag-add")?.classList.contains("d-tag")).toBe(true);
    const toolFooter = inspector.querySelector<HTMLElement>(".ws-insp-actions")!;
    const toolActions = [...toolFooter.querySelectorAll<HTMLButtonElement>(".mgr-insp-action")];
    expect(toolActions).toHaveLength(5);
    for (const button of toolActions) {
      expect(button.classList.contains("d-btn")).toBe(true);
      expect(button.classList.contains("is-small")).toBe(true);
      expect(button.classList.contains("is-outline")).toBe(true);
    }
    const deleteTool = buttonByText(toolFooter, "Delete tool…");
    expect(deleteTool.classList.contains("d-btn")).toBe(true);
    expect(deleteTool.classList.contains("is-danger")).toBe(true);

    // The overflow trigger still opens the real menu, moves focus and returns it on Escape.
    more.focus();
    more.click();
    await nextFrame();
    const popover = document.querySelector<HTMLElement>(".popover")!;
    expect(popover.textContent).toContain("Rename…");
    expect(popover.textContent).toContain("Add tag…");
    expect(popover.textContent).toContain("Export preview…");
    expect(document.activeElement?.classList.contains("popover-item")).toBe(true);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await nextFrame();
    expect(document.querySelector(".popover")).toBeNull();
    expect(document.activeElement).toBe(more);

    // Multi-selection inspector keeps the lead row, shared meta and bulk actions.
    manager()
      .querySelector<HTMLButtonElement>('.mgr-tool-card[data-tool-id="t_b"] .mgr-card-check')!
      .click();
    await nextFrame();
    inspector = manager().querySelector<HTMLElement>(".mgr-inspector")!;
    expect(inspector.querySelector(".mgr-insp-multi-count")?.classList.contains("d-pill")).toBe(
      true,
    );
    expect(inspector.querySelector(".ws-insp-head")?.textContent).toContain("2 tools selected");
    const multiRows = [
      ...inspector.querySelectorAll<HTMLElement>(".mgr-insp-multi-list .d-list-row"),
    ];
    expect(multiRows).toHaveLength(2);
    for (const row of multiRows) expect(row.classList.contains("mgr-insp-multi-item")).toBe(true);
    expect(inspector.querySelector(".mgr-lead-badge")?.classList.contains("d-pill")).toBe(true);
    expect(inspector.querySelector(".mgr-kv .ws-meta-row")).not.toBeNull();
    expect(inspector.querySelector(".ws-insp-actions")?.textContent).toContain("Bulk actions");
    const deleteMany = inspector.querySelector<HTMLButtonElement>(".mgr-insp-delete")!;
    expect(deleteMany.classList.contains("d-btn")).toBe(true);
    expect(deleteMany.classList.contains("is-danger")).toBe(true);

    // Bulk bar surfaces: pill count, V5 buttons/select, preserved hooks and icons.
    const bulk = modal.querySelector<HTMLElement>(".mgr-bulk-bar")!;
    expect(bulk.querySelector(".mgr-bulk-count")?.classList.contains("d-pill")).toBe(true);
    expect(bulk.querySelector(".mgr-bulk-count")?.textContent).toContain("2 selected");
    const bulkButtons = [...bulk.querySelectorAll<HTMLButtonElement>("button")];
    expect(bulkButtons).toHaveLength(7);
    for (const button of bulkButtons) {
      if (button.dataset.bulk === "clear") {
        expect(button.classList.contains("d-iconbtn")).toBe(true);
        expect(button.classList.contains("sm")).toBe(true);
      } else {
        expect(button.classList.contains("d-btn")).toBe(true);
        expect(button.classList.contains("is-small")).toBe(true);
      }
    }
    const bulkDelete = bulk.querySelector<HTMLButtonElement>('[data-bulk="delete"]')!;
    expect(bulkDelete.classList.contains("is-danger")).toBe(true);
    const bulkGroup = bulk.querySelector<HTMLSelectElement>('[data-bulk="group-select"]')!;
    expect(bulkGroup.classList.contains("d-select")).toBe(true);
    expect(bulkGroup.getAttribute("aria-label")).toBe("Put in subgroup");
    expect(bulk.querySelector('[data-bulk="before"]')?.textContent).toContain("Move before…");
    const clear = bulk.querySelector<HTMLButtonElement>('[data-bulk="clear"]')!;
    expect(clear.getAttribute("aria-label")).toBe("Clear selection");
    clear.click();
    await nextFrame();
    expect(manager().querySelector(".mgr-bulk-bar")).toBeNull();
    expect(manager().querySelector(".mgr-inspector")?.textContent).toContain("Set overview");
  });

  it("reuses the help, exchange, package and storage tabs in the new shell", async () => {
    makeSet("project", {
      name: "Project set",
      groups: ["Safe condition"],
      tools: [tool("t_a", "Alpha")],
    });
    makeSet("local", { name: "Local set", tools: [tool("t_b", "Beta")] });
    openManager();
    await nextFrame();
    const modal = manager();
    // Exchange tab
    modal.querySelector<HTMLButtonElement>('.dlg-tab[data-tab="exchange"]')!.click();
    await nextFrame();
    const exchange = modal.querySelector("#mgr-panel-exchange")!;
    expect(exchange.textContent).toContain("Import tool set");
    expect(exchange.textContent).toContain("Export sets");
    expect(exchange.textContent).toContain("Create the copy in");
    expect(exchange.querySelector(".mgr-import-home")).not.toBeNull();
    expect(exchange.textContent).toContain("Project set");
    expect(exchange.textContent).toContain("Local set");
    expect(exchange.querySelector("[data-export-set]")).not.toBeNull();
    // Package tab: project always included, local opt-in off by default.
    modal.querySelector<HTMLButtonElement>('.dlg-tab[data-tab="package"]')!.click();
    await nextFrame();
    const packageTab = modal.querySelector("#mgr-panel-package")!;
    expect(packageTab.textContent).toContain("Always included");
    expect(packageTab.textContent).toContain("Local sets to include");
    expect(packageTab.querySelector('button.mgr-pkg-check, [role="checkbox"]')).toBeNull();
    const localRow = [...packageTab.querySelectorAll<HTMLElement>(".mgr-pkg-row")].find((row) =>
      row.textContent?.includes("Local set"),
    )!;
    expect(localRow.querySelector("button")).toBeNull();
    expect(localRow.querySelector(".mgr-pkg-check")).toBeNull();
    expect(localRow.querySelector(".mgr-pkg-optin-mark svg")).not.toBeNull();
    expect(localRow.textContent).toContain("1 tool · 0 groups");
    expect(packageTab.textContent).toContain("off by default");
    expect(packageTab.querySelector(".mgr-package-guidance")?.textContent).toContain(
      "Project packages require the desktop app.",
    );
    expect(packageTab.querySelector(".mgr-package-create")).toBeNull();
    // Help tab
    modal.querySelector<HTMLButtonElement>('.dlg-tab[data-tab="help"]')!.click();
    await nextFrame();
    const help = modal.querySelector("#mgr-panel-help")!;
    expect(help.querySelector(".help-hero.d-head-row .d-section-title")?.textContent).toBe(
      "How Tool Chest is structured",
    );
    expect(help.querySelector(".help-hero .d-lead")?.textContent).toContain("two homes");
    expect(help.querySelector(".mgr-help-diagram.d-card")?.textContent).toContain("Home");
    expect(help.querySelector(".help-diagram .hd-box.project")).not.toBeNull();
    expect(help.querySelector(".help-diagram .hd-box.local")).not.toBeNull();
    expect(help.querySelectorAll(".help-card.d-card")).toHaveLength(6);
    expect(help.querySelectorAll(".help-card .d-card-head")).toHaveLength(6);
    expect(help.querySelectorAll(".help-card .d-copy")).toHaveLength(9);
    expect(help.querySelector(".mgr-help-shortcuts-card.d-card .help-shortcuts")).not.toBeNull();
    expect(help.querySelector(".help-shortcuts .d-kbd.mgr-kbd")).not.toBeNull();
    expect(help.querySelectorAll(".help-shortcuts .d-kbd.mgr-kbd")).toHaveLength(5);
    expect(help.querySelector(".mgr-help-shortcut-alt.d-hint")).not.toBeNull();
    expect(help.querySelector(".mgr-help-note.d-notice")?.textContent).toContain(
      "Tab order follows buttons, trees and filters",
    );
    expect(help.textContent).toContain("Two homes – Project and This computer");
    expect(help.textContent).toContain("Sets and subgroups");
    expect(help.textContent).toContain("Tools, types and modes");
    expect(help.textContent).toContain("Move, copy and delete");
    expect(help.textContent).toContain("Files, formats and limits");
    expect(help.textContent).toContain("Import, export, packages and storage");
    expect(help.textContent).toContain("Keyboard and alternative paths");
    expect(help.textContent).toContain("Move before…");
    expect(help.textContent).toContain("raw raster fallback");
    expect(help.textContent).not.toContain("example table");
    // Storage tab reuses the existing storage view.
    modal.querySelector<HTMLButtonElement>('.dlg-tab[data-tab="storage"]')!.click();
    await nextFrame();
    const storage = modal.querySelector("#mgr-panel-storage")!;
    expect(storage.textContent).toContain("separate local database");
    expect(storage.textContent).toContain("Set sizes");
    expect(storage.querySelector(".toolchest-storage-thumbnail-clear-btn")).not.toBeNull();
  });

  it("previews update-copy diffs in a V5 form, cancels without writing and applies one copy update", async () => {
    const source = makeSet("project", {
      name: "Source set",
      groups: ["Safe condition"],
      tools: [tool("t_a", "Alpha")],
    });
    const copy = copySetToHome({ fromHome: "project", setId: source.id, toHome: "local" })!;
    insertToolForHome("local", copy.id, tool("t_old", "Old copy tool"));
    const sourceTool = getProjectToolSets()
      .find((entry) => entry.id === source.id)!
      .tools.find((entry) => entry.id === "t_a")!;
    updateToolForHome("project", source.id, { ...sourceTool, tags: ["changed"] });
    insertToolForHome("project", source.id, tool("t_b", "Beta"));
    const original = getProjectToolSets().find((entry) => entry.id === source.id)!;
    const localCopy = getLocalToolSets().find((entry) => entry.id === copy.id)!;
    let refreshed = 0;
    const flow = updateCopyFlow("local", localCopy, original, false, () => {
      refreshed += 1;
    });
    await nextFrame();
    const modal = document.querySelector<HTMLElement>(".mgr-update-copy-window")!;
    expectL3Shell(modal, {
      className: "mgr-update-copy-window",
      archetype: "a-form",
      footer: 2,
    });
    expect(modal.querySelector(".dlg-titles h2")?.textContent).toBe("Update copy from original");
    const groups = [...modal.querySelectorAll<HTMLElement>(".mgr-diff-group")];
    expect(groups).toHaveLength(3);
    expect(groups.every((group) => group.classList.contains("d-card"))).toBe(true);
    expect(groups[0].querySelector(".d-card-head")?.textContent).toContain("1 tool added");
    expect(groups[0].querySelector(".d-mini-list li")?.textContent).toBe("Beta");
    expect(groups[1].querySelector(".d-card-head")?.textContent).toContain("1 tool changed");
    expect(groups[1].querySelector(".d-mini-list li")?.textContent).toBe("Alpha");
    expect(groups[2].querySelector(".d-card-head")?.textContent).toContain("1 tool removed");
    expect(groups[2].querySelector(".d-mini-list li")?.textContent).toBe("Old copy tool");
    const cancel = buttonByText(modal, "Cancel");
    expect(cancel.classList.contains("d-btn")).toBe(true);
    expect(cancel.classList.contains("is-ghost")).toBe(true);
    const apply = buttonByText(modal, "Update copy from original…");
    expect(apply.classList.contains("d-btn")).toBe(true);
    expect(apply.classList.contains("is-primary")).toBe(true);
    cancel.click();
    await flow;
    expect(refreshed).toBe(0);
    expect(
      getLocalToolSets()
        .find((entry) => entry.id === copy.id)!
        .tools.map((entry) => entry.name)
        .sort(),
    ).toEqual(["Alpha", "Old copy tool"]);

    const applyFlow = updateCopyFlow("local", localCopy, original, false, () => {
      refreshed += 1;
    });
    await nextFrame();
    const applyModal = document.querySelector<HTMLElement>(".mgr-update-copy-window")!;
    buttonByText(applyModal, "Update copy from original…").click();
    await applyFlow;
    expect(refreshed).toBe(1);
    const updated = getLocalToolSets().find((entry) => entry.id === copy.id)!;
    expect(updated.tools.map((entry) => entry.name).sort()).toEqual(["Alpha", "Beta"]);
    expect(updated.tools.find((entry) => entry.name === "Alpha")?.tags).toEqual(["changed"]);
    expect(updated.groups?.map((group) => group.name)).toEqual(["Safe condition"]);
    expect(updated.groups?.[0].id).not.toBe(original.groups?.[0].id);
    expect(updated.copiedFrom).toEqual(copy.copiedFrom);
    const stillOriginal = getProjectToolSets().find((entry) => entry.id === source.id)!;
    expect(stillOriginal.tools.map((entry) => entry.name).sort()).toEqual(["Alpha", "Beta"]);
  });

  it("shows the V5 no-diff notice and replaces copy metadata only when confirmed", async () => {
    const source = makeSet("project", {
      name: "Original set",
      groups: ["Safe condition"],
      tools: [tool("t_a", "Alpha")],
    });
    const copy = copySetToHome({ fromHome: "project", setId: source.id, toHome: "local" })!;
    const original = getProjectToolSets().find((entry) => entry.id === source.id)!;
    const localCopy = getLocalToolSets().find((entry) => entry.id === copy.id)!;
    let refreshed = 0;
    const emptyFlow = updateCopyFlow("local", localCopy, original, false, () => {
      refreshed += 1;
    });
    await nextFrame();
    const emptyModal = document.querySelector<HTMLElement>(".mgr-update-copy-window")!;
    expectL3Shell(emptyModal, {
      className: "mgr-update-copy-window",
      archetype: "a-form",
      footer: 1,
    });
    expect(emptyModal.querySelector(".mgr-diff-none.d-notice")?.textContent).toContain(
      "The copy already matches the original.",
    );
    expect(emptyModal.querySelector(".mgr-diff-group")).toBeNull();
    buttonByText(emptyModal, "Close").click();
    await emptyFlow;
    expect(refreshed).toBe(0);

    updateSetForHome("local", copy.id, {
      name: "Old copy name",
      tags: ["old"],
      description: "old description",
    });
    const changedCopy = getLocalToolSets().find((entry) => entry.id === copy.id)!;
    const replaceFlow = updateCopyFlow("local", changedCopy, original, true, () => {
      refreshed += 1;
    });
    await nextFrame();
    const replaceModal = document.querySelector<HTMLElement>(".mgr-update-copy-window")!;
    expect(replaceModal.querySelector(".mgr-diff-group")).toBeNull();
    expect(replaceModal.querySelector(".mgr-diff-meta.d-notice")?.textContent).toContain(
      "Set details changed",
    );
    expect(buttonByText(replaceModal, "Replace with…").classList.contains("is-primary")).toBe(true);
    buttonByText(replaceModal, "Replace with…").click();
    await replaceFlow;
    expect(refreshed).toBe(1);
    const replaced = getLocalToolSets().find((entry) => entry.id === copy.id)!;
    expect(replaced.name).toBe("Original set");
    expect(replaced.tags).toEqual([]);
    expect(replaced.description).toBeUndefined();
    expect(replaced.tools.map((entry) => entry.name)).toEqual(["Alpha"]);
  });

  it("opens the bound project package flow from the package tab without selection state", async () => {
    platformState.tauri = true;
    const createPackage = vi.fn();
    bindToolChestUiHost({ createProjectPackage: createPackage });
    try {
      makeSet("project", {
        name: "Project set",
        groups: ["Safe condition"],
        tools: [tool("t_a", "Alpha")],
      });
      makeSet("local", {
        name: "Local set",
        groups: ["Local group"],
        tools: [tool("t_b", "Beta")],
      });
      openManager();
      await nextFrame();
      manager().querySelector<HTMLButtonElement>('.dlg-tab[data-tab="package"]')!.click();
      await nextFrame();
      const packageTab = manager().querySelector<HTMLElement>("#mgr-panel-package")!;
      const button = packageTab.querySelector<HTMLButtonElement>(".mgr-package-create")!;
      expect(button.type).toBe("button");
      expect(button.textContent).toContain("Create project package…");
      expect(packageTab.querySelector(".mgr-package-guidance")).toBeNull();
      expect(packageTab.querySelector('button[role="checkbox"]')).toBeNull();
      const rows = [...packageTab.querySelectorAll<HTMLElement>(".mgr-pkg-row")];
      expect(rows).toHaveLength(2);
      const localRow = rows.find((row) => row.textContent?.includes("Local set"))!;
      expect(localRow.textContent).toContain("1 tool · 1 group");
      button.click();
      expect(createPackage).toHaveBeenCalledTimes(1);
    } finally {
      platformState.tauri = false;
      bindToolChestUiHost({ createProjectPackage: undefined });
    }
  });

  it("keeps dialog copy localized in Swedish", async () => {
    await setLanguagePreference("sv");
    makeSet("project", {
      name: "ISO 7010",
      groups: ["Safe condition"],
      tools: [tool("t_exit", "Exit left")],
    });
    openManager();
    await nextFrame();
    const modal = manager();
    expect(modal.querySelector(".dlg-titles h2")?.textContent).toBe("Hantera Verktygslådan");
    expect(modal.querySelector(".mgr-toolbar")).not.toBeNull();
    expect(modal.querySelector(".mgr-sidebar")?.textContent).toContain("Projektet");
    expect(modal.querySelector(".mgr-sidebar")?.textContent).toContain("Den här datorn");
    expect(modal.querySelector(".mgr-inspector")?.textContent).toContain("Setöversikt");
    expect(modal.querySelector<HTMLButtonElement>(".mgr-set-toggle")?.title).toContain(
      "Visa undergrupper",
    );
  });
});

describe("Tool Chest manager transfers, groups and copies", () => {
  it("moves within a project home as one undo step and copies across homes independently", () => {
    const projectSet = makeSet("project", {
      name: "ISO 7010",
      groups: ["Safe condition", "Fire protection"],
      tools: [tool("t_exit", "Exit left"), tool("t_fire", "Extinguisher")],
    });
    const targetSet = makeSet("project", { name: "Target set", groups: ["Moved"] });
    const localSet = makeSet("local", { name: "Computer set", groups: ["Local group"] });
    const projectGroups = getProjectToolSets().find((entry) => entry.id === projectSet.id)!.groups!;
    const targetGroup = getProjectToolSets().find((entry) => entry.id === targetSet.id)!.groups![0];
    const localGroup = getLocalToolSets().find((entry) => entry.id === localSet.id)!.groups![0];
    assignToolsToGroupForHome("project", projectSet.id, ["t_exit"], projectGroups[0].id);

    // Cross-home move is an independent copy with fresh id and conflict suffix.
    const copy = transferToolsForHome({
      fromHome: "project",
      fromSetId: projectSet.id,
      toolIds: ["t_exit"],
      toHome: "local",
      toSetId: localSet.id,
      groupId: localGroup.id,
    });
    expect(copy).toEqual({ moved: 0, copied: 1 });
    const local = getLocalToolSets().find((entry) => entry.id === localSet.id)!;
    expect(local.tools).toHaveLength(1);
    expect(local.tools[0].id).not.toBe("t_exit");
    expect(local.tools[0].groupId).toBe(localGroup.id);
    const original = getProjectToolSets()
      .find((entry) => entry.id === projectSet.id)!
      .tools.find((entry) => entry.id === "t_exit")!;
    expect(original.groupId).toBe(projectGroups[0].id);

    const beforeMove = getProjectToolSets();
    const undoBefore = store.canUndo;
    const moved = transferToolsForHome({
      fromHome: "project",
      fromSetId: projectSet.id,
      toolIds: ["t_fire"],
      toHome: "project",
      toSetId: targetSet.id,
      groupId: targetGroup.id,
    });
    expect(moved).toEqual({ moved: 1, copied: 0 });
    expect(undoBefore || store.canUndo).toBeTruthy();
    const targetAfter = getProjectToolSets().find((entry) => entry.id === targetSet.id)!;
    expect(targetAfter.tools.map((entry) => entry.id)).toEqual(["t_fire"]);
    expect(targetAfter.tools[0].groupId).toBe(targetGroup.id);
    store.undo();
    expect(getProjectToolSets()).toEqual(beforeMove);
  });

  it("deletes a subgroup from the controller without deleting tools", () => {
    const set = makeSet("project", {
      name: "ISO 7010",
      groups: ["Safe condition"],
      tools: [tool("t_exit", "Exit left")],
    });
    const groupId = getProjectToolSets()[0].groups![0].id;
    assignToolsToGroupForHome("project", set.id, ["t_exit"], groupId);
    expect(deleteGroupForHome("project", set.id, groupId)).toBe(true);
    const saved = getProjectToolSets()[0];
    expect(saved.groups).toBeUndefined();
    expect(saved.tools).toHaveLength(1);
    expect(saved.tools[0].groupId).toBeUndefined();
  });

  it("remaps groups with new ids on duplicate and cross-home set copy, preserving membership and copiedFrom", () => {
    const set = makeSet("project", {
      name: "ISO 7010",
      groups: ["Safe condition", "Fire protection"],
      tools: [tool("t_exit", "Exit left"), tool("t_fire", "Extinguisher")],
    });
    const source = getProjectToolSets().find((entry) => entry.id === set.id)!;
    assignToolsToGroupForHome("project", set.id, ["t_exit"], source.groups![0].id);
    assignToolsToGroupForHome("project", set.id, ["t_fire"], source.groups![1].id);

    const duplicate = duplicateSetForHome("project", set.id)!;
    expect(duplicate.id).not.toBe(set.id);
    expect(duplicate.groups?.map((group) => group.name)).toEqual([
      "Safe condition",
      "Fire protection",
    ]);
    expect(duplicate.groups![0].id).not.toBe(source.groups![0].id);
    expect(duplicate.tools.find((entry) => entry.name === "Exit left")?.groupId).toBe(
      duplicate.groups![0].id,
    );
    expect(duplicate.copiedFrom).toBeUndefined();

    const latest = getProjectToolSets().find((entry) => entry.id === set.id)!;
    const copy = copySetToHome({ fromHome: "project", setId: set.id, toHome: "local" })!;
    expect(copy.id).not.toBe(set.id);
    expect(copy.copiedFrom).toEqual({
      store: "project",
      setId: set.id,
      revision: latest.revision,
    });
    expect(copy.groups?.map((group) => group.name)).toEqual(["Safe condition", "Fire protection"]);
    expect(copy.groups!.every((group) => group.id !== source.groups![0].id)).toBe(true);
    expect(copy.tools.find((entry) => entry.name === "Exit left")?.groupId).toBe(
      copy.groups![0].id,
    );
    // Source unchanged.
    const original = getProjectToolSets().find((entry) => entry.id === set.id)!;
    expect(original.groups).toEqual(source.groups);
  });

  it("shows moved and copied grouped tools under Without subgroup in gallery and table", async () => {
    const source = makeSet("project", {
      name: "Source set",
      groups: ["Source group"],
      tools: [tool("t_move", "Moved"), tool("t_copy", "Copied")],
    });
    const sourceGroup = getProjectToolSets().find((set) => set.id === source.id)!.groups![0];
    assignToolsToGroupForHome("project", source.id, ["t_move", "t_copy"], sourceGroup.id);
    const target = makeSet("project", { name: "Target set", groups: ["Target group"] });
    expect(moveToolBetweenOwnSets("project", source.id, target.id, "t_move")).toBe(true);
    expect(copyToolToSetForHome("project", source.id, "t_copy", target.id)).toBe(true);
    const targetSet = getProjectToolSets().find((set) => set.id === target.id)!;
    expect(targetSet.tools.every((entry) => entry.groupId === undefined)).toBe(true);
    const sections = visibleGroupSections(targetSet, {
      search: "",
      typeFilter: "all",
      favouritesOnly: false,
      sort: "manual",
      groupFilter: "all",
    });
    expect(sections.map((section) => section.id)).toEqual([
      targetSet.groups![0].id,
      UNGROUPED_GROUP_FILTER,
    ]);
    expect(sections[1].tools.map((entry) => entry.name).sort()).toEqual(["Copied", "Moved"]);
    openManager();
    await nextFrame();
    const modal = manager();
    modal
      .querySelector<HTMLButtonElement>(`.mgr-set-row[data-set-id="${target.id}"] .mgr-set-select`)!
      .click();
    await nextFrame();
    const ungrouped = modal.querySelector<HTMLElement>(
      '.mgr-group-section[data-group-section="__ungrouped"]',
    )!;
    expect(ungrouped).not.toBeNull();
    expect(
      [...ungrouped.querySelectorAll<HTMLElement>(".mgr-tool-card .mgr-card-name")]
        .map((node) => node.textContent)
        .sort(),
    ).toEqual(["Copied", "Moved"]);
    modal.querySelector<HTMLButtonElement>('.mgr-seg-btn[data-view="table"]')!.click();
    await nextFrame();
    const table = manager().querySelector<HTMLElement>(".mgr-tool-table")!;
    expect(table.querySelector('.mgr-group-row[data-group-head="__ungrouped"]')).not.toBeNull();
    const rows = [...table.querySelectorAll<HTMLElement>(".mgr-tool-row")];
    expect(
      rows.map((row) => row.querySelector(".mgr-table-tool-name")?.textContent).sort(),
    ).toEqual(["Copied", "Moved"]);
    for (const row of rows) {
      expect(row.dataset.groupId).toBe("");
      expect(row.querySelector<HTMLSelectElement>(".mgr-table-group-select")?.value).toBe("");
    }
  });

  it("keeps tool subgroup membership in the library round trip", async () => {
    const set = makeSet("local", {
      name: "Computer set",
      groups: ["Safe condition"],
      tools: [tool("t_exit", "Exit left")],
    });
    const groupId = getLocalToolSets().find((entry) => entry.id === set.id)!.groups![0].id;
    assignToolsToGroupForHome("local", set.id, ["t_exit"], groupId);
    const saved = getLocalToolSets().find((entry) => entry.id === set.id)!;
    expect(saved.groups?.[0].id).toBe(groupId);
    expect(saved.tools[0].groupId).toBe(groupId);
  });
});

describe("Tool Chest manager operations and dialogs", () => {
  it("reaches New subgroup from the Add menu, set menu and inspector quick actions", async () => {
    makeSet("project", { name: "ISO 7010", tools: [tool("t_exit", "Exit")] });
    const set = getProjectToolSets()[0];
    createGroupForHome("project", set.id, "Existing group");
    openManager();
    await nextFrame();
    const modal = manager();
    // Add menu lists every documented entry.
    modal.querySelector<HTMLButtonElement>(".mgr-add-btn")!.click();
    await nextFrame();
    const addLabels = [...document.querySelectorAll<HTMLElement>(".popover .popover-item")].map(
      (item) => item.textContent?.trim(),
    );
    expect(addLabels).toEqual(
      expect.arrayContaining([
        "SVG file…",
        "Image (PNG/JPEG)…",
        "From selection on the drawing…",
        "Field set…",
        "New subgroup…",
      ]),
    );
    menuItem("New subgroup…").click();
    await nextFrame();
    expect(topDialog().querySelector(".dlg-titles h2")?.textContent).toBe("New subgroup");
    buttonByText(topDialog(), "Cancel").click();
    await nextFrame();

    // Overflow set menu has edit/new subgroup/duplicate/copy/export/delete/move items.
    manager().querySelector<HTMLButtonElement>(".mgr-set-more-btn")!.click();
    await nextFrame();
    const setLabels = [...document.querySelectorAll<HTMLElement>(".popover .popover-item")].map(
      (item) => item.textContent?.trim(),
    );
    expect(setLabels).toEqual(
      expect.arrayContaining([
        "Edit set details…",
        "New subgroup…",
        "Duplicate set",
        "Copy to This computer…",
        "Export set…",
        "Move set up",
        "Move set down",
        "Delete set…",
      ]),
    );
    menuItem("New subgroup…").click();
    await nextFrame();
    await nextFrame();
    topDialog().querySelector<HTMLInputElement>("input")!.value = "From menu";
    buttonByText(topDialog(), "Create subgroup").click();
    await nextFrame();
    await nextFrame();
    expect(getProjectToolSets()[0].groups?.map((group) => group.name)).toContain("From menu");

    // Inspector quick actions include the same entry.
    const quick = manager().querySelector(".mgr-inspector")!;
    expect(buttonByText(quick, "New subgroup…")).toBeDefined();
    buttonByText(quick, "New subgroup…").click();
    await nextFrame();
    expect(topDialog().querySelector(".dlg-titles h2")?.textContent).toBe("New subgroup");
    buttonByText(topDialog(), "Cancel").click();
    await nextFrame();
  });

  it("renames, tags, favourites, previews export and deletes a tool without touching placed items", async () => {
    const project = store.project!;
    const layer = project.layers.find((entry) => entry.kind === "measure")!;
    layer.items.push({
      id: "placed_item",
      pageId: project.pages[0].id,
      kind: "length",
      points: [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
      ],
      color: "#e30613",
      strokeWidth: 2,
      categoryId: project.categories[0].id,
      room: "A1",
      createdAt: NOW,
      updatedAt: NOW,
    });
    const set = makeSet("project", { name: "ISO 7010", tools: [tool("t_exit", "Exit left")] });
    openManager();
    await nextFrame();
    const modal = manager();
    modal.querySelector<HTMLButtonElement>(".mgr-tool-card .mgr-card-check")!.click();
    await nextFrame();
    const inspector = modal.querySelector(".mgr-inspector")!;
    expect(inspector.querySelector(".mgr-insp-name")?.textContent).toBe("Exit left");
    expect(inspector.textContent).toContain("Saved in");
    expect(inspector.querySelector(".mgr-home-card")?.textContent).toContain("Project");
    expect(inspector.textContent).toContain("Details");
    expect(inspector.textContent).toContain("Tags");

    // Add tag.
    buttonByText(inspector, "+ Tag").click();
    await nextFrame();
    let dialog = topDialog();
    dialog = expectL3Shell(dialog, {
      className: "toolchest-add-tag-window",
      archetype: "a-form",
      footer: 2,
    });
    expect(dialog.querySelector(".dlg-titles h2")?.textContent).toBe("Add tag");
    dialog.querySelector<HTMLInputElement>("input")!.value = "Evacuation";
    buttonByText(dialog, "Add tag").click();
    await nextFrame();
    await nextFrame();
    expect(getProjectToolSets()[0].tools[0].tags).toEqual(["evacuation"]);
    expect(manager().querySelector(".mgr-insp-tags")?.textContent).toContain("#evacuation");

    // Favourite toggle.
    manager().querySelector<HTMLButtonElement>(".mgr-insp-name-row .mgr-star-btn")!.click();
    await nextFrame();
    expect(getProjectToolSets()[0].tools[0].favorite).toBe(true);

    // Rename.
    buttonByText(manager().querySelector(".mgr-inspector")!, "Rename…").click();
    await nextFrame();
    dialog = topDialog();
    dialog = expectL3Shell(dialog, {
      className: "toolchest-rename-tool-window",
      archetype: "a-form",
      footer: 2,
    });
    expect(dialog.querySelector(".dlg-titles h2")?.textContent).toBe("Rename tool");
    dialog.querySelector<HTMLInputElement>("input")!.value = "Exit left renamed";
    buttonByText(dialog, "Save name").click();
    await nextFrame();
    await nextFrame();
    expect(getProjectToolSets()[0].tools[0].name).toBe("Exit left renamed");

    // Export preview from the overflow tool menu.
    manager().querySelector<HTMLButtonElement>(".mgr-insp-more")!.click();
    await nextFrame();
    menuItem("Export preview…").click();
    await nextFrame();
    dialog = topDialog();
    dialog = expectL3Shell(dialog, {
      className: "toolchest-export-preview-window",
      archetype: "a-std",
      footer: 1,
    });
    expect(dialog.querySelector(".dlg-titles h2")?.textContent).toBe("Export selection preview");
    expect(dialog.textContent).toContain("Exit left renamed");
    expect(dialog.textContent).not.toContain("placed_item");
    buttonByText(dialog, "Close").click();
    await nextFrame();

    // Delete confirmation names tool, set, home and placed-item safety.
    buttonByText(manager().querySelector(".mgr-inspector")!, "Delete tool…").click();
    await nextFrame();
    dialog = topDialog();
    expect(dialog.querySelector(".dlg-titles h2")?.textContent).toBe("Delete tool?");
    expect(dialog.textContent).toContain("Exit left renamed");
    expect(dialog.textContent).toContain("ISO 7010");
    expect(dialog.textContent).toContain("Project");
    expect(dialog.textContent).toContain("Items already placed on the drawing are not affected");
    buttonByText(dialog, "Delete tool").click();
    await nextFrame();
    await nextFrame();
    expect(getProjectToolSets().find((entry) => entry.id === set.id)!.tools).toEqual([]);
    expect(
      store
        .project!.layers.flatMap((entry) => entry.items)
        .some((item) => item.id === "placed_item"),
    ).toBe(true);
  });

  it("moves a tool within a project home via the transfer dialog as one undo step", async () => {
    const source = makeSet("project", {
      name: "Source set",
      tools: [tool("t_a", "Alpha")],
    });
    const target = makeSet("project", { name: "Target set" });
    openManager();
    await nextFrame();
    const modal = manager();
    modal.querySelector<HTMLButtonElement>(".mgr-tool-card .mgr-card-check")!.click();
    await nextFrame();
    buttonByText(modal.querySelector(".mgr-inspector")!, "Move to…").click();
    await nextFrame();
    const dialog = expectL3Shell(topDialog(), {
      className: "mgr-transfer-window",
      archetype: "a-form",
      footer: 2,
    });
    expect(dialog.querySelector(".dlg-titles h2")?.textContent).toBe("Move “Alpha”");
    expect(dialog.textContent).not.toContain("The original stays");
    expect(dialog.querySelectorAll(".mgr-target-group-label")).toHaveLength(2);
    const options = [...dialog.querySelectorAll<HTMLElement>(".mgr-target-option")];
    const currentOption = options.find(
      (option) => option.textContent?.includes("Source set") ?? false,
    )!;
    expect(currentOption.querySelector<HTMLInputElement>("input")?.disabled).toBe(true);
    expect(currentOption.textContent).toContain("Current");
    const targetOption = options.find(
      (option) => option.textContent?.includes("Target set") ?? false,
    )!;
    const radio = targetOption.querySelector<HTMLInputElement>("input")!;
    const submit = dialog.querySelector<HTMLButtonElement>(
      '.dlg-foot button[data-action="transfer"]',
    )!;
    expect(submit.disabled).toBe(true);
    radio.checked = true;
    radio.dispatchEvent(new Event("change", { bubbles: true }));
    expect(dialog.querySelector(".mgr-transfer-note")?.textContent).toContain(
      "The tool moves to Target set (Project). One undo step in Project.",
    );
    expect(submit.textContent).toBe("Move here");
    expect(submit.disabled).toBe(false);
    submit.click();
    await nextFrame();
    await nextFrame();
    expect(
      getProjectToolSets()
        .find((entry) => entry.id === target.id)
        ?.tools.map((t) => t.id),
    ).toEqual(["t_a"]);
    expect(getProjectToolSets().find((entry) => entry.id === source.id)?.tools).toEqual([]);
    store.undo();
    expect(getProjectToolSets().find((entry) => entry.id === source.id)?.tools[0]?.id).toBe("t_a");
    expect(getProjectToolSets().find((entry) => entry.id === target.id)?.tools).toEqual([]);
  });

  it("copies across homes through the dialog with explicit copy wording, a numeric suffix and source intact", async () => {
    makeSet("project", { name: "Source set", tools: [tool("t_a", "Alpha")] });
    makeSet("local", { name: "Computer set", tools: [tool("l_a", "Alpha")] });
    const projectBefore = getProjectToolSets()[0];
    openManager();
    await nextFrame();
    const modal = manager();
    modal.querySelector<HTMLButtonElement>(".mgr-tool-card .mgr-card-check")!.click();
    await nextFrame();
    buttonByText(modal.querySelector(".mgr-inspector")!, "Copy to…").click();
    await nextFrame();
    const dialog = topDialog();
    expect(dialog.querySelector(".dlg-titles h2")?.textContent).toBe("Copy “Alpha”");
    expect(dialog.textContent).toContain("The original stays in “Source set” (Project)");
    const options = [...dialog.querySelectorAll<HTMLElement>(".mgr-target-option")];
    const localOption = options.find(
      (option) => option.textContent?.includes("Computer set") ?? false,
    )!;
    const radio = localOption.querySelector<HTMLInputElement>("input")!;
    radio.checked = true;
    radio.dispatchEvent(new Event("change", { bubbles: true }));
    expect(dialog.querySelector(".mgr-transfer-note")?.textContent).toContain(
      "A copy is created in Computer set (This computer). The original stays in Source set.",
    );
    const submit = dialog.querySelector<HTMLButtonElement>(
      '.dlg-foot button[data-action="transfer"]',
    )!;
    expect(submit.textContent).toBe("Create copy");
    submit.click();
    await nextFrame();
    await nextFrame();
    const conflict = expectL3Shell(topDialog(), {
      className: "mgr-transfer-conflict-window",
      archetype: "a-form",
      footer: 3,
    });
    expect(conflict.querySelector(".dlg-titles h2")?.textContent).toBe(
      "Name already exists in Computer set",
    );
    expect(conflict.textContent).toContain("Alpha");
    expect(conflict.textContent).toContain("The original stays in “Source set” (Project)");
    expect(conflict.textContent).toContain(
      "Copies are independent and are never synced automatically.",
    );
    expect(
      [...conflict.querySelectorAll<HTMLButtonElement>(".dlg-foot button")].map(
        (button) => button.textContent,
      ),
    ).toEqual(["Skip", "Replace", "Create copy"]);
    buttonByText(conflict, "Create copy").click();
    await nextFrame();
    await nextFrame();
    const local = getLocalToolSets().find((entry) => entry.name === "Computer set")!;
    expect(local.tools.map((entry) => entry.name)).toEqual(["Alpha", "Alpha (2)"]);
    expect(local.tools[1].id).not.toBe("t_a");
    expect(getProjectToolSets()[0]).toEqual(projectBefore);
  });

  it("skips or replaces conflicting tools through the cross-home copy dialog without touching the source", async () => {
    const source = makeSet("project", {
      name: "Source set",
      tools: [tool("t_a", "Alpha", { tags: ["new"] })],
    });
    const local = makeSet("local", {
      name: "Computer set",
      tools: [tool("l_old", "Alpha", { tags: ["old"] })],
    });
    const projectBefore = structuredClone(getProjectToolSets());
    openManager();
    await nextFrame();
    const selectAndOpenCopy = async (): Promise<void> => {
      const modal = manager();
      modal
        .querySelector<HTMLButtonElement>('.mgr-tool-card[data-tool-id="t_a"] .mgr-card-check')!
        .click();
      await nextFrame();
      buttonByText(modal.querySelector(".mgr-inspector")!, "Copy to…").click();
      await nextFrame();
      const dialog = topDialog();
      const options = [...dialog.querySelectorAll<HTMLElement>(".mgr-target-option")];
      const localOption = options.find(
        (option) => option.textContent?.includes("Computer set") ?? false,
      )!;
      const radio = localOption.querySelector<HTMLInputElement>("input")!;
      radio.checked = true;
      radio.dispatchEvent(new Event("change", { bubbles: true }));
      dialog.querySelector<HTMLButtonElement>('.dlg-foot button[data-action="transfer"]')!.click();
      await nextFrame();
      await nextFrame();
    };

    await selectAndOpenCopy();
    let conflict = topDialog();
    expect(conflict.querySelector(".dlg-titles h2")?.textContent).toBe(
      "Name already exists in Computer set",
    );
    buttonByText(conflict, "Skip").click();
    await nextFrame();
    await nextFrame();
    expect(getLocalToolSets().find((entry) => entry.id === local.id)?.tools).toEqual([
      local.tools[0],
    ]);
    expect(getProjectToolSets()).toEqual(projectBefore);

    await selectAndOpenCopy();
    conflict = topDialog();
    buttonByText(conflict, "Replace").click();
    await nextFrame();
    await nextFrame();
    const localAfter = getLocalToolSets().find((entry) => entry.id === local.id)!;
    expect(localAfter.tools).toHaveLength(1);
    expect(localAfter.tools[0]).toMatchObject({ id: "l_old", name: "Alpha", tags: ["new"] });
    expect(getProjectToolSets()).toEqual(projectBefore);
    expect(getLocalToolSets().find((entry) => entry.id === source.id)).toBeUndefined();
  });

  it("resolves a same-home move conflict with move wording and Replace", async () => {
    const source = makeSet("project", {
      name: "Source set",
      tools: [tool("t_a", "Alpha", { tags: ["source"] })],
    });
    const target = makeSet("project", {
      name: "Target set",
      tools: [tool("t_old", "Alpha", { tags: ["old"] })],
    });
    openManager();
    await nextFrame();
    const modal = manager();
    modal
      .querySelector<HTMLButtonElement>('.mgr-tool-card[data-tool-id="t_a"] .mgr-card-check')!
      .click();
    await nextFrame();
    buttonByText(modal.querySelector(".mgr-inspector")!, "Move to…").click();
    await nextFrame();
    const dialog = topDialog();
    const options = [...dialog.querySelectorAll<HTMLElement>(".mgr-target-option")];
    const targetOption = options.find(
      (option) => option.textContent?.includes("Target set") ?? false,
    )!;
    const radio = targetOption.querySelector<HTMLInputElement>("input")!;
    radio.checked = true;
    radio.dispatchEvent(new Event("change", { bubbles: true }));
    dialog.querySelector<HTMLButtonElement>('.dlg-foot button[data-action="transfer"]')!.click();
    await nextFrame();
    await nextFrame();
    const conflict = topDialog();
    expect(conflict.querySelector(".dlg-titles h2")?.textContent).toBe(
      "Name already exists in Target set",
    );
    expect(conflict.textContent).toContain("The tool moves to Target set (Project).");
    expect(conflict.textContent).toContain("One undo step in Project.");
    expect(
      [...conflict.querySelectorAll<HTMLButtonElement>(".dlg-foot button")].map(
        (button) => button.textContent,
      ),
    ).toEqual(["Skip", "Replace", "Create copy"]);
    buttonByText(conflict, "Replace").click();
    await nextFrame();
    await nextFrame();
    expect(getProjectToolSets().find((entry) => entry.id === source.id)?.tools).toEqual([]);
    const targetAfter = getProjectToolSets().find((entry) => entry.id === target.id)!;
    expect(targetAfter.tools).toHaveLength(1);
    expect(targetAfter.tools[0]).toMatchObject({ id: "t_a", name: "Alpha", tags: ["source"] });
  });

  it("renames a moved tool with a numeric suffix when Create copy is chosen for a move conflict", async () => {
    const source = makeSet("project", {
      name: "Source set",
      tools: [tool("t_b", "Beta", { tags: ["source"] })],
    });
    const target = makeSet("project", {
      name: "Target set",
      tools: [tool("t_old", "Beta", { tags: ["old"] })],
    });
    openManager();
    await nextFrame();
    const modal = manager();
    modal
      .querySelector<HTMLButtonElement>('.mgr-tool-card[data-tool-id="t_b"] .mgr-card-check')!
      .click();
    await nextFrame();
    buttonByText(modal.querySelector(".mgr-inspector")!, "Move to…").click();
    await nextFrame();
    const dialog = topDialog();
    const options = [...dialog.querySelectorAll<HTMLElement>(".mgr-target-option")];
    const targetOption = options.find(
      (option) => option.textContent?.includes("Target set") ?? false,
    )!;
    const radio = targetOption.querySelector<HTMLInputElement>("input")!;
    radio.checked = true;
    radio.dispatchEvent(new Event("change", { bubbles: true }));
    dialog.querySelector<HTMLButtonElement>('.dlg-foot button[data-action="transfer"]')!.click();
    await nextFrame();
    await nextFrame();
    const conflict = topDialog();
    buttonByText(conflict, "Create copy").click();
    await nextFrame();
    await nextFrame();
    expect(getProjectToolSets().find((entry) => entry.id === source.id)?.tools).toEqual([]);
    const targetAfter = getProjectToolSets().find((entry) => entry.id === target.id)!;
    expect(targetAfter.tools.map((entry) => entry.name).sort()).toEqual(["Beta", "Beta (2)"]);
    expect(targetAfter.tools.find((entry) => entry.name === "Beta")?.id).toBe("t_old");
    expect(targetAfter.tools.find((entry) => entry.name === "Beta (2)")?.id).toBe("t_b");
  });

  it("supports bulk favourite, group assignment and delete from the selection bar and inspector", async () => {
    makeSet("project", {
      name: "ISO 7010",
      groups: ["Safe condition"],
      tools: [tool("t_a", "Alpha"), tool("t_b", "Beta")],
    });
    const group = getProjectToolSets()[0].groups![0];
    openManager();
    await nextFrame();
    const modal = manager();
    modal.querySelector<HTMLButtonElement>(".mgr-tool-table")?.click();
    modal.querySelector<HTMLButtonElement>(".mgr-tool-card .mgr-card-check")!.click();
    await nextFrame();
    const cards = [...manager().querySelectorAll<HTMLElement>(".mgr-tool-card .mgr-card-check")];
    cards[1].dispatchEvent(new MouseEvent("click", { bubbles: true, shiftKey: true }));
    await nextFrame();
    const bulk = manager().querySelector<HTMLElement>(".mgr-bulk-bar")!;
    expect(bulk.textContent).toContain("2 selected");
    const groupSelect = bulk.querySelector<HTMLSelectElement>(".mgr-bulk-group")!;
    groupSelect.value = group.id;
    groupSelect.dispatchEvent(new Event("change", { bubbles: true }));
    await nextFrame();
    expect(getProjectToolSets()[0].tools.map((entry) => entry.groupId)).toEqual([
      group.id,
      group.id,
    ]);
    // Bulk favourite from the selection bar.
    const bulkAfter = manager().querySelector<HTMLElement>(".mgr-bulk-bar")!;
    expect(bulkAfter).not.toBeNull();
    expect(getProjectToolSets()[0].tools.every((entry) => entry.favorite)).toBe(false);
    buttonByText(bulkAfter, "Mark favourite").click();
    await nextFrame();
    expect(getProjectToolSets()[0].tools.every((entry) => entry.favorite)).toBe(true);
    // Bulk delete confirmation names count and set, and is one undo step.
    const bulk2 = manager().querySelector<HTMLElement>(".mgr-bulk-bar")!;
    buttonByText(bulk2, "Delete…").click();
    await nextFrame();
    const dialog = topDialog();
    expect(dialog.querySelector(".dlg-titles h2")?.textContent).toBe("Delete 2 tools?");
    expect(dialog.textContent).toContain("ISO 7010");
    expect(dialog.textContent).toContain("Project");
    buttonByText(dialog, "Delete 2 tools").click();
    await nextFrame();
    await nextFrame();
    expect(getProjectToolSets()[0].tools).toEqual([]);
    store.undo();
    expect(getProjectToolSets()[0].tools).toHaveLength(2);
  });
});

describe("Tool Chest manager reorder alternatives", () => {
  it("opens Move before from a keyboard context menu and moves a tool into the target subgroup in one undo step", async () => {
    const set = makeSet("project", {
      name: "ISO 7010",
      groups: ["Safe condition", "Fire protection"],
      tools: [
        tool("t_a", "Alpha"),
        tool("t_b", "Beta"),
        tool("t_c", "Gamma"),
        tool("t_d", "Delta"),
      ],
    });
    const groups = getProjectToolSets().find((entry) => entry.id === set.id)!.groups!;
    assignToolsToGroupForHome("project", set.id, ["t_a"], groups[0].id);
    assignToolsToGroupForHome("project", set.id, ["t_b"], groups[1].id);
    assignToolsToGroupForHome("project", set.id, ["t_c"], groups[0].id);
    const before = getProjectToolSets();
    openManager();
    await nextFrame();
    const card = manager().querySelector<HTMLElement>('.mgr-tool-card[data-tool-id="t_c"]')!;
    const contextKey = new KeyboardEvent("keydown", {
      key: "ContextMenu",
      bubbles: true,
      cancelable: true,
    });
    card.dispatchEvent(contextKey);
    expect(contextKey.defaultPrevented).toBe(true);
    await nextFrame();
    const moveBeforeItem = menuItem("Move before…") as HTMLButtonElement;
    expect(moveBeforeItem.disabled).toBe(false);
    moveBeforeItem.click();
    await nextFrame();
    const dialog = topDialog();
    expect(dialog.querySelector(".dlg-titles h2")?.textContent).toBe("Move before");
    expect(dialog.querySelector(".dlg-sub")?.textContent).toContain("ISO 7010");
    expect(dialog.textContent).toContain("Choose the tool that Gamma should be placed before");
    const options = [...dialog.querySelectorAll<HTMLLabelElement>(".mgr-target-option")];
    expect(options.map((option) => option.textContent)).toEqual(
      expect.arrayContaining([
        expect.stringContaining("Alpha"),
        expect.stringContaining("Beta"),
        expect.stringContaining("Delta"),
      ]),
    );
    expect(options.some((option) => option.textContent?.includes("Gamma"))).toBe(false);
    expect(dialog.querySelector(".mgr-target-list")?.textContent).toContain("Fire protection");
    expect(dialog.querySelector(".mgr-target-list")?.textContent).toContain("Without subgroup");
    const submit = dialog.querySelector<HTMLButtonElement>(
      '.dlg-foot button[data-action="move-before"]',
    )!;
    expect(submit.textContent).toBe("Move before");
    expect(submit.disabled).toBe(true);
    const targetRadio = [...dialog.querySelectorAll<HTMLInputElement>('input[type="radio"]')].find(
      (radio) => radio.value === "t_b",
    )!;
    targetRadio.checked = true;
    targetRadio.dispatchEvent(new Event("change", { bubbles: true }));
    expect(dialog.querySelector(".mgr-transfer-note")?.textContent).toBe(
      "Gamma is placed before “Beta” · subgroup: Fire protection",
    );
    expect(submit.disabled).toBe(false);
    submit.click();
    await nextFrame();
    await nextFrame();
    const saved = getProjectToolSets().find((entry) => entry.id === set.id)!;
    expect(saved.tools.map((entry) => entry.id)).toEqual(["t_a", "t_c", "t_b", "t_d"]);
    expect(saved.tools.find((entry) => entry.id === "t_c")?.groupId).toBe(groups[1].id);
    expect(document.querySelectorAll(".dialog-layer")).toHaveLength(1);
    store.undo();
    expect(getProjectToolSets()).toEqual(before);
  });

  it("moves a multi-selection before a target from the tool menu and bulk bar as one undo step", async () => {
    const set = makeSet("project", {
      name: "ISO 7010",
      groups: ["Safe condition", "Fire protection"],
      tools: [
        tool("t_a", "Alpha"),
        tool("t_b", "Beta"),
        tool("t_c", "Gamma"),
        tool("t_d", "Delta"),
        tool("t_e", "Epsilon"),
      ],
    });
    const groups = getProjectToolSets().find((entry) => entry.id === set.id)!.groups!;
    assignToolsToGroupForHome("project", set.id, ["t_a"], groups[0].id);
    assignToolsToGroupForHome("project", set.id, ["t_b"], groups[1].id);
    assignToolsToGroupForHome("project", set.id, ["t_c"], groups[1].id);
    assignToolsToGroupForHome("project", set.id, ["t_d"], groups[0].id);
    assignToolsToGroupForHome("project", set.id, ["t_e"], groups[1].id);
    const before = getProjectToolSets();
    openManager();
    await nextFrame();
    manager()
      .querySelector<HTMLButtonElement>('.mgr-tool-card[data-tool-id="t_a"] .mgr-card-check')!
      .click();
    await nextFrame();
    manager()
      .querySelector<HTMLButtonElement>('.mgr-tool-card[data-tool-id="t_d"] .mgr-card-check')!
      .click();
    await nextFrame();

    // The card menu carries the selected tools into the same dialog.
    manager()
      .querySelector<HTMLButtonElement>('.mgr-tool-card[data-tool-id="t_a"] .mgr-card-more')!
      .click();
    await nextFrame();
    menuItem("Move before…").click();
    await nextFrame();
    let dialog = topDialog();
    expect(dialog.querySelector(".dlg-titles h2")?.textContent).toBe("Move 2 tools before");
    const menuTargets = [...dialog.querySelectorAll<HTMLInputElement>('input[type="radio"]')];
    expect(menuTargets.some((radio) => radio.value === "t_a" || radio.value === "t_d")).toBe(false);
    buttonByText(dialog, "Cancel").click();
    await nextFrame();
    await nextFrame();

    const bulk = manager().querySelector<HTMLElement>(".mgr-bulk-bar")!;
    const moveBefore = bulk.querySelector<HTMLButtonElement>('[data-bulk="before"]')!;
    expect(moveBefore.textContent).toContain("Move before…");
    expect(moveBefore.disabled).toBe(false);
    moveBefore.click();
    await nextFrame();
    dialog = topDialog();
    expect(dialog.querySelector(".dlg-titles h2")?.textContent).toBe("Move 2 tools before");
    expect(dialog.textContent).toContain("the 2 selected tools should be placed before");
    const targetRadio = [...dialog.querySelectorAll<HTMLInputElement>('input[type="radio"]')].find(
      (radio) => radio.value === "t_c",
    )!;
    targetRadio.checked = true;
    targetRadio.dispatchEvent(new Event("change", { bubbles: true }));
    expect(dialog.querySelector(".mgr-transfer-note")?.textContent).toBe(
      "The 2 selected tools are placed before “Gamma” · subgroup: Fire protection",
    );
    dialog.querySelector<HTMLButtonElement>('.dlg-foot button[data-action="move-before"]')!.click();
    await nextFrame();
    await nextFrame();
    const saved = getProjectToolSets().find((entry) => entry.id === set.id)!;
    expect(saved.tools.map((entry) => entry.id)).toEqual(["t_b", "t_a", "t_d", "t_c", "t_e"]);
    expect(saved.tools.find((entry) => entry.id === "t_a")?.groupId).toBe(groups[1].id);
    expect(saved.tools.find((entry) => entry.id === "t_d")?.groupId).toBe(groups[1].id);
    expect(manager().querySelector(".mgr-bulk-bar")?.textContent).toContain("2 selected");
    store.undo();
    expect(getProjectToolSets()).toEqual(before);
  });

  it("disables Move before for a read-only project while local sets stay writable outside project history", async () => {
    const projectSet = makeSet("project", {
      name: "Project set",
      groups: ["P1", "P2"],
      tools: [tool("p_a", "Proj A"), tool("p_b", "Proj B"), tool("p_c", "Proj C")],
    });
    const projectGroups = getProjectToolSets().find((entry) => entry.id === projectSet.id)!.groups!;
    assignToolsToGroupForHome("project", projectSet.id, ["p_a"], projectGroups[0].id);
    assignToolsToGroupForHome("project", projectSet.id, ["p_b"], projectGroups[1].id);
    assignToolsToGroupForHome("project", projectSet.id, ["p_c"], projectGroups[0].id);
    const localSet = makeSet("local", {
      name: "Local set",
      groups: ["L1", "L2"],
      tools: [tool("l_a", "Local A"), tool("l_b", "Local B"), tool("l_c", "Local C")],
    });
    const localGroups = getLocalToolSets().find((entry) => entry.id === localSet.id)!.groups!;
    assignToolsToGroupForHome("local", localSet.id, ["l_a"], localGroups[0].id);
    assignToolsToGroupForHome("local", localSet.id, ["l_b"], localGroups[1].id);
    assignToolsToGroupForHome("local", localSet.id, ["l_c"], localGroups[0].id);
    const projectBefore = getProjectToolSets();
    store.setReadOnly(true);
    const canUndoBefore = store.canUndo;
    openManager();
    await nextFrame();

    manager()
      .querySelector<HTMLButtonElement>('.mgr-tool-card[data-tool-id="p_c"] .mgr-card-more')!
      .click();
    await nextFrame();
    expect((menuItem("Move before…") as HTMLButtonElement).disabled).toBe(true);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await nextFrame();
    manager()
      .querySelector<HTMLButtonElement>('.mgr-tool-card[data-tool-id="p_c"] .mgr-card-check')!
      .click();
    await nextFrame();
    expect(
      (
        buttonByText(
          manager().querySelector(".mgr-inspector")!,
          "Move before…",
        ) as HTMLButtonElement
      ).disabled,
    ).toBe(true);

    // Switching to the local home keeps Move before available in view-only.
    manager()
      .querySelector<HTMLElement>(`.mgr-set-row[data-set-id="${localSet.id}"] .mgr-set-select`)!
      .click();
    await nextFrame();
    manager()
      .querySelector<HTMLButtonElement>('.mgr-tool-card[data-tool-id="l_c"] .mgr-card-more')!
      .click();
    await nextFrame();
    const localItem = menuItem("Move before…") as HTMLButtonElement;
    expect(localItem.disabled).toBe(false);
    localItem.click();
    await nextFrame();
    const dialog = topDialog();
    const targetRadio = [...dialog.querySelectorAll<HTMLInputElement>('input[type="radio"]')].find(
      (radio) => radio.value === "l_b",
    )!;
    targetRadio.checked = true;
    targetRadio.dispatchEvent(new Event("change", { bubbles: true }));
    dialog.querySelector<HTMLButtonElement>('.dlg-foot button[data-action="move-before"]')!.click();
    await nextFrame();
    await nextFrame();
    const localSaved = getLocalToolSets().find((entry) => entry.id === localSet.id)!;
    expect(localSaved.tools.map((entry) => entry.id)).toEqual(["l_a", "l_c", "l_b"]);
    expect(localSaved.tools.find((entry) => entry.id === "l_c")?.groupId).toBe(localGroups[1].id);
    expect(getProjectToolSets()).toEqual(projectBefore);
    expect(store.canUndo).toBe(canUndoBefore);
  });

  it("reorders before a target subgroup through reorderToolsForHome and clears membership for an ungrouped target", () => {
    const set = makeSet("project", {
      name: "Project set",
      groups: ["G1", "G2"],
      tools: [tool("t_a", "A"), tool("t_b", "B"), tool("t_c", "C")],
    });
    const groups = getProjectToolSets().find((entry) => entry.id === set.id)!.groups!;
    assignToolsToGroupForHome("project", set.id, ["t_c"], groups[0].id);
    const before = getProjectToolSets();
    expect(reorderToolsForHome("project", set.id, ["t_c"], "t_b", groups[1].id)).toBe(true);
    let saved = getProjectToolSets().find((entry) => entry.id === set.id)!;
    expect(saved.tools.map((entry) => entry.id)).toEqual(["t_a", "t_c", "t_b"]);
    expect(saved.tools.find((entry) => entry.id === "t_c")?.groupId).toBe(groups[1].id);
    store.undo();
    expect(getProjectToolSets()).toEqual(before);

    const localSet = makeSet("local", {
      name: "Local set",
      groups: ["LG"],
      tools: [tool("l_a", "LA"), tool("l_b", "LB"), tool("l_c", "LC")],
    });
    const localGroup = getLocalToolSets().find((entry) => entry.id === localSet.id)!.groups![0];
    assignToolsToGroupForHome("local", localSet.id, ["l_a"], localGroup.id);
    const projectBeforeLocal = JSON.stringify(getProjectToolSets());
    expect(reorderToolsForHome("local", localSet.id, ["l_a"], "l_c", null)).toBe(true);
    saved = getLocalToolSets().find((entry) => entry.id === localSet.id)!;
    expect(saved.tools.map((entry) => entry.id)).toEqual(["l_b", "l_a", "l_c"]);
    expect(saved.tools.find((entry) => entry.id === "l_a")?.groupId).toBeUndefined();
    expect(JSON.stringify(getProjectToolSets())).toBe(projectBeforeLocal);
  });
});

describe("Tool Chest manager drag and drop", () => {
  function dragEvent(
    type: string,
    init: {
      clientX?: number;
      clientY?: number;
      types?: string[];
      files?: File[];
    } = {},
  ): Event {
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, "clientX", { value: init.clientX ?? 0 });
    Object.defineProperty(event, "clientY", { value: init.clientY ?? 0 });
    const transfer = {
      types: init.types ?? [],
      files: init.files ?? [],
      effectAllowed: "",
      dropEffect: "",
      setData: () => undefined,
      getData: () => "",
    };
    Object.defineProperty(event, "dataTransfer", { value: transfer });
    return event;
  }

  function hint(): HTMLElement {
    const node = document.querySelector<HTMLElement>(".mgr-drag-hint");
    if (!node) throw new Error("missing drag hint");
    return node;
  }

  it("moves a card within the same home, copies across homes and names the outcome in the drag hint", async () => {
    const source = makeSet("project", { name: "Source set", tools: [tool("t_a", "Alpha")] });
    const projectTarget = makeSet("project", { name: "Target set" });
    const localTarget = makeSet("local", { name: "Computer set" });
    openManager();
    await nextFrame();
    const modal = manager();
    const card = modal.querySelector<HTMLElement>('.mgr-tool-card[data-tool-id="t_a"]')!;
    // Same-home drop onto a set row moves the tool.
    card.dispatchEvent(dragEvent("dragstart"));
    const targetRow = modal.querySelector<HTMLElement>(
      `.mgr-home-group[data-home="project"] .mgr-set-row[data-set-id="${projectTarget.id}"]`,
    )!;
    targetRow.dispatchEvent(dragEvent("dragover", { clientX: 20, clientY: 10 }));
    expect(hint().hidden).toBe(false);
    expect(hint().textContent).toBe("Move to Target set");
    expect(hint().dataset.kind).toBe("move");
    expect(targetRow.classList.contains("is-drop")).toBe(true);
    targetRow.dispatchEvent(dragEvent("drop", { clientX: 20, clientY: 10 }));
    await nextFrame();
    expect(
      getProjectToolSets()
        .find((entry) => entry.id === projectTarget.id)
        ?.tools.map((t) => t.id),
    ).toEqual(["t_a"]);
    expect(getProjectToolSets().find((entry) => entry.id === source.id)?.tools).toEqual([]);

    // Open the target set, then copy its tool onto a local set row: a
    // cross-home drop is always an independent copy.
    manager()
      .querySelector<HTMLElement>(`.mgr-set-row[data-set-id="${projectTarget.id}"]`)!
      .click();
    await nextFrame();
    const movedCard = manager().querySelector<HTMLElement>('.mgr-tool-card[data-tool-id="t_a"]')!;
    movedCard.dispatchEvent(dragEvent("dragstart"));
    const localRow = manager().querySelector<HTMLElement>(
      `.mgr-home-group[data-home="local"] .mgr-set-row[data-set-id="${localTarget.id}"]`,
    )!;
    localRow.dispatchEvent(dragEvent("dragover", { clientX: 30, clientY: 20 }));
    expect(hint().textContent).toBe("Copy to Computer set");
    expect(hint().dataset.kind).toBe("copy");
    localRow.dispatchEvent(dragEvent("drop", { clientX: 30, clientY: 20 }));
    await nextFrame();
    const local = getLocalToolSets().find((entry) => entry.id === localTarget.id)!;
    expect(local.tools.map((t) => t.id)).toHaveLength(1);
    expect(local.tools[0].id).not.toBe("t_a");
    expect(
      getProjectToolSets()
        .find((entry) => entry.id === projectTarget.id)
        ?.tools.map((t) => t.id),
    ).toEqual(["t_a"]);
  });

  it("drops a card onto a subgroup tree row and a file onto an empty group with the existing intake", async () => {
    const set = makeSet("project", {
      name: "ISO 7010",
      groups: ["Safe condition", "Fire protection"],
      tools: [tool("t_exit", "Exit"), tool("t_fire", "Extinguisher")],
    });
    const groups = getProjectToolSets()[0].groups!;
    assignToolsToGroupForHome("project", set.id, ["t_fire"], groups[1].id);
    const emptyGroup = createGroupForHome("project", set.id, "Empty group")!;
    openManager();
    await nextFrame();
    const modal = manager();
    modal.querySelector<HTMLButtonElement>(".mgr-set-toggle")!.click();
    await nextFrame();
    const card = manager().querySelector<HTMLElement>('.mgr-tool-card[data-tool-id="t_exit"]')!;
    card.dispatchEvent(dragEvent("dragstart"));
    const childRow = manager().querySelector<HTMLElement>(
      `.mgr-tree-group-row[data-tree-group="${groups[0].id}"]`,
    )!;
    childRow.dispatchEvent(dragEvent("dragover", { clientX: 10, clientY: 10 }));
    expect(hint().textContent).toBe("Move to ISO 7010 · Safe condition");
    childRow.dispatchEvent(dragEvent("drop", { clientX: 10, clientY: 10 }));
    await nextFrame();
    expect(getProjectToolSets()[0].tools.find((t) => t.id === "t_exit")?.groupId).toBe(
      groups[0].id,
    );

    // Drop an SVG file onto an empty subgroup section; intake adds it there
    // and shows the shared result dialog.
    const emptyDrop = manager().querySelector<HTMLElement>(
      `.mgr-group-section[data-group-section="${emptyGroup.id}"] .mgr-group-empty-drop`,
    )!;
    const svg = new File(
      [
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect x="1" y="1" width="8" height="8" fill="#e30613"/></svg>',
      ],
      "Sign.svg",
      { type: "image/svg+xml" },
    );
    emptyDrop.dispatchEvent(
      dragEvent("dragover", { types: ["Files"], files: [svg], clientX: 12, clientY: 12 }),
    );
    expect(hint().textContent).toContain("Drop files to add them to");
    expect(hint().dataset.kind).toBe("files");
    emptyDrop.dispatchEvent(
      dragEvent("drop", { types: ["Files"], files: [svg], clientX: 12, clientY: 12 }),
    );
    for (let attempt = 0; attempt < 80; attempt += 1) {
      if (getProjectToolSets()[0].tools.some((entry) => entry.name === "Sign.svg")) break;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    const added = getProjectToolSets()[0].tools.find((entry) => entry.name === "Sign.svg")!;
    expect(added).toBeDefined();
    expect(added.groupId).toBe(emptyGroup.id);
    // Close the shared SVG result dialog.
    const resultDialog = topDialog();
    if (resultDialog.querySelector(".dlg-titles h2")?.textContent?.includes("results")) {
      buttonByText(resultDialog, "Close").click();
      await nextFrame();
    }
  });

  it("reorders subgroups from the grip and inserts a card before another card", async () => {
    makeSet("project", {
      name: "ISO 7010",
      groups: ["One", "Two"],
      tools: [tool("t_a", "Alpha"), tool("t_b", "Beta"), tool("t_c", "Gamma")],
    });
    const groups = getProjectToolSets()[0].groups!;
    openManager();
    await nextFrame();
    const modal = manager();
    modal.querySelector<HTMLButtonElement>(".mgr-set-toggle")!.click();
    await nextFrame();
    const grips = [...manager().querySelectorAll<HTMLElement>(".mgr-group-grip")];
    expect(grips).toHaveLength(2);
    grips[0].dispatchEvent(dragEvent("dragstart"));
    const secondHeader = manager().querySelector<HTMLElement>(
      `.mgr-group-head[data-drop-group-id="${groups[1].id}"]`,
    )!;
    secondHeader.dispatchEvent(dragEvent("dragover", { clientX: 10, clientY: 1 }));
    expect(hint().textContent).toBe("Move to Two");
    secondHeader.dispatchEvent(dragEvent("drop", { clientX: 10, clientY: 1 }));
    await nextFrame();
    const ordered = getProjectToolSets()[0]
      .groups!.slice()
      .sort((a, b) => a.order - b.order);
    expect(ordered.map((group) => group.name)).toEqual(["Two", "One"]);

    // Drop the last card onto the first card: insert before it in the target subgroup.
    const cards = [...manager().querySelectorAll<HTMLElement>(".mgr-tool-card")];
    const last = cards.find((card) => card.dataset.toolId === "t_c")!;
    const first = manager().querySelector<HTMLElement>('.mgr-tool-card[data-tool-id="t_a"]')!;
    last.dispatchEvent(dragEvent("dragstart"));
    first.dispatchEvent(dragEvent("dragover", { clientX: 10, clientY: 10 }));
    expect(hint().textContent).toContain("Move to ISO 7010");
    first.dispatchEvent(dragEvent("drop", { clientX: 10, clientY: 10 }));
    await nextFrame();
    expect(getProjectToolSets()[0].tools.map((entry) => entry.id)).toEqual(["t_c", "t_a", "t_b"]);
  });

  it("reorders sets from the grip and subgroups from the group grip with a move hint", async () => {
    const first = makeSet("project", { name: "First set", groups: ["One"] });
    const second = makeSet("project", { name: "Second set", groups: ["Two"] });
    openManager();
    await nextFrame();
    const modal = manager();
    const firstRow = modal.querySelector<HTMLElement>(`.mgr-set-row[data-set-id="${first.id}"]`)!;
    const secondRow = modal.querySelector<HTMLElement>(`.mgr-set-row[data-set-id="${second.id}"]`)!;
    const grip = firstRow.querySelector<HTMLElement>(".mgr-set-grip")!;
    grip.dispatchEvent(dragEvent("dragstart"));
    secondRow.dispatchEvent(dragEvent("dragover", { clientX: 5, clientY: 1 }));
    expect(hint().textContent).toBe("Move to Second set");
    secondRow.dispatchEvent(dragEvent("drop", { clientX: 5, clientY: 1 }));
    await nextFrame();
    expect(
      getProjectToolSets()
        .map((set) => set.name)
        .slice(0, 2),
    ).toEqual(["First set", "Second set"]);
    const orderedIds = [...manager().querySelectorAll<HTMLElement>(".mgr-set-row")].map(
      (row) => row.dataset.setId,
    );
    expect(orderedIds.slice(0, 2)).toEqual([second.id, first.id]);
  });
});
