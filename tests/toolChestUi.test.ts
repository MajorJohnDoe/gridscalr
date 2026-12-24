// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setLanguagePreference, t } from "../src/i18n";
import {
  armTool,
  createSetForHome,
  disarmTool,
  getLocalToolSets,
  getToolChestState,
  getProjectToolSets,
  insertToolForHome,
  mutateLocalLibrary,
  openSaveToolDialog,
  refreshDynamicValues,
  renderToolChestPanel,
  selectionHasDynamicText,
  saveDisplayName,
  setToolChestSearch,
  setToolChestSources,
  updateSetForHome,
  resetLocalLibraryForTests,
} from "../src/features/toolChest";
import { confirmDeleteSet } from "../src/features/toolChest/ui/setEditor";
import { altShortcut } from "../src/app/altShortcuts";
import { addItem, createProject, defaultDocument, layersForKind } from "../src/model/layers";
import type { MarkupItem, Project, ToolChestTool } from "../src/model/types";
import { store } from "../src/state/store";
import { closeAllDialogs } from "../src/ui/dialogs";
import { showSelectionMenuAt } from "../src/ui/selectionMenu";
import { expectL3Shell } from "./helpers/dialogL3";
import { pageIdFor, withTestPageIds } from "./helpers/pages";

const NOW = "2026-01-01T00:00:00.000Z";

function makeProject(): Project {
  return withTestPageIds(createProject(defaultDocument("Plan.pdf", 1)));
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
}

function createdSet(
  home: "project" | "local",
  input: { name: string; icon?: string; color?: string; tags?: string[]; description?: string },
) {
  const set = createSetForHome(home, input);
  if (!set) throw new Error("set creation failed");
  return set;
}

function selectedMeasure(project: Project): { layerId: string; itemId: string } {
  const layer = layersForKind(project, "measure")[0];
  const item: MarkupItem = {
    id: "item_measure",
    pageId: pageIdFor(1),
    kind: "length",
    points: [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
    ],
    color: "#e30613",
    strokeWidth: 2,
    categoryId: project.categories[0].id,
    room: "A1",
    createdAt: NOW,
    updatedAt: NOW,
  };
  layer.items.push(item);
  return { layerId: layer.id, itemId: item.id };
}

function setInput(input: HTMLInputElement, value: string): void {
  input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

function modalButton(text: string): HTMLButtonElement {
  const button = [...document.querySelectorAll<HTMLButtonElement>(".dialog-layer button")].find(
    (entry) => entry.textContent?.includes(text),
  );
  if (!button) throw new Error(`missing dialog button ${text}`);
  return button;
}

beforeEach(async () => {
  localStorage.clear();
  resetLocalLibraryForTests();
  closeAllDialogs();
  store.closeProject();
  getToolChestState().sources = { project: true, local: true };
  getToolChestState().selection = { kind: "set", source: "project", setId: "" };
  getToolChestState().recent = [];
  setToolChestSearch("");
  disarmTool();
  await setLanguagePreference("en");
  store.setProject(makeProject(), null);
});

afterEach(() => {
  closeAllDialogs();
  document.querySelectorAll(".dialog-layer").forEach((node) => node.remove());
  for (const child of [...document.body.children]) {
    if (child.classList.contains("toast-stack")) child.replaceChildren();
    else child.remove();
  }
  disarmTool();
  localStorage.clear();
  resetLocalLibraryForTests();
  store.closeProject();
});

describe("tool chest panel", () => {
  it("renders the header, labelled source filter, rail order and default own-set view", () => {
    const projectSet = createdSet("project", { name: "Bottenplan" });
    const localSet = createdSet("local", { name: "Clips" });
    insertToolForHome("project", projectSet.id, {
      id: "tool_measure",
      name: "Wall",
      type: "measure",
      mode: "properties",
      tags: [],
      favorite: false,
      createdAt: NOW,
      updatedAt: NOW,
    });
    getToolChestState().selection = { kind: "set", source: "project", setId: "" };
    const host = document.createElement("div");
    document.body.append(host);
    renderToolChestPanel(host);
    expect(host.querySelector(".toolchest-title")?.textContent).toContain("Tool Chest");
    const sourceRow = host.querySelector<HTMLElement>(".toolchest-sources")!;
    expect(sourceRow.getAttribute("aria-label")).toBeNull();
    expect(sourceRow.getAttribute("aria-labelledby")).toBe("toolchest-sources-label");
    expect(sourceRow.querySelector(".toolchest-sources-label")?.textContent).toBe("Tools from:");
    const pills = [...host.querySelectorAll<HTMLButtonElement>(".toolchest-source-pill")];
    expect(pills.map((pill) => pill.textContent?.trim())).toEqual(["Project", "This computer"]);
    expect(pills[0].getAttribute("aria-pressed")).toBe("true");
    expect(host.querySelector<HTMLInputElement>(".toolchest-search-input")?.placeholder).toBe(
      "Search name or tag…",
    );
    expect(host.querySelector(".toolchest-status")).toBeNull();
    expect(host.querySelector(".toolchest-sources-off")).toBeNull();
    const live = host.querySelector<HTMLElement>(".toolchest-sources-status")!;
    expect(live.classList.contains("toolchest-sr-only")).toBe(true);
    expect(live.getAttribute("role")).toBe("status");
    expect(live.getAttribute("aria-live")).toBe("polite");
    expect(live.textContent).toBe("Tools from: Project + This computer");

    const rail = [...host.querySelectorAll<HTMLButtonElement>(".toolchest-setrail-btn")];
    expect(rail.map((btn) => btn.title)).toEqual([
      "Favourites (0)",
      "Recent (0)",
      "Bottenplan, Project",
      "Clips, This computer",
      "New tool set",
    ]);
    expect(rail.some((btn) => btn.title?.includes("Start"))).toBe(false);
    expect(rail.some((btn) => btn.title?.includes("Takeoff templates"))).toBe(false);
    const active = rail[2];
    expect(active.tabIndex).toBe(0);
    expect(active.getAttribute("aria-pressed")).toBe("true");
    expect(rail[0].tabIndex).toBe(-1);
    const plus = rail[4];
    expect(plus.getAttribute("role")).toBeNull();
    expect(plus.getAttribute("aria-pressed")).toBeNull();
    expect(plus.tabIndex).toBe(0);
    expect(host.querySelector(".toolchest-set-header")?.textContent).toContain("Bottenplan");
    expect(host.querySelector(".toolchest-set-header")?.textContent).toContain("Project");
    expect(host.querySelector(".toolchest-set-header")?.textContent).toContain("1 tool");
    expect(host.querySelector(".toolchest-main")?.textContent).not.toMatch(
      /add.*takeoff.*template/i,
    );
    expect(host.querySelector<HTMLElement>(".toolchest-tile")?.tabIndex).toBe(0);
    expect(host.querySelector(".toolchest-tile .toolchest-badge-type")).not.toBeNull();
    expect(projectSet.id).not.toBe(localSet.id);
  });

  it("filters own sets by source, guards the last source and localises in Swedish", async () => {
    const projectSet = createdSet("project", { name: "Doors" });
    const localSet = createdSet("local", { name: "Clips" });
    insertToolForHome("project", projectSet.id, {
      id: "tool_door",
      name: "Door tool",
      type: "measure",
      mode: "properties",
      tags: ["door"],
      favorite: false,
      createdAt: NOW,
      updatedAt: NOW,
    });
    const host = document.createElement("div");
    document.body.append(host);
    renderToolChestPanel(host);
    const live = host.querySelector<HTMLElement>(".toolchest-sources-status")!;
    const titles = () =>
      [...host.querySelectorAll<HTMLButtonElement>(".toolchest-setrail-btn")].map(
        (btn) => btn.title,
      );
    expect(titles().some((title) => title?.includes("Doors"))).toBe(true);
    expect(titles().some((title) => title?.includes("Clips"))).toBe(true);

    let pills = [...host.querySelectorAll<HTMLButtonElement>(".toolchest-source-pill")];
    pills[1].click();
    expect(getToolChestState().sources).toEqual({ project: true, local: false });
    expect(host.querySelector<HTMLElement>(".toolchest-sources-status")).toBe(live);
    expect(live.textContent).toBe("Tools from: Project");
    expect(host.querySelector(".toolchest-status")).toBeNull();
    expect(titles().some((title) => title?.includes("Clips"))).toBe(false);
    expect(titles().some((title) => title?.includes("Doors"))).toBe(true);

    pills = [...host.querySelectorAll<HTMLButtonElement>(".toolchest-source-pill")];
    expect(pills[0].getAttribute("aria-pressed")).toBe("true");
    expect(pills[0].title).toBe("At least one source must be selected");
    pills[0].click();
    expect(getToolChestState().sources).toEqual({ project: true, local: false });
    expect(pills[0].getAttribute("aria-pressed")).toBe("true");
    expect(live.textContent).toBe("At least one source must be selected");

    pills[1].click();
    expect(getToolChestState().sources).toEqual({ project: true, local: true });
    expect(live.textContent).toBe("Tools from: Project + This computer");
    expect(host.querySelectorAll<HTMLButtonElement>(".toolchest-source-pill")[0].title).toBe("");
    setToolChestSources({ project: false, local: false });
    expect(getToolChestState().sources).toEqual({ project: true, local: true });

    const search = host.querySelector<HTMLInputElement>(".toolchest-search-input")!;
    setInput(search, "Door");
    expect(host.querySelector(".toolchest-results-count")?.textContent).toContain("1 result");
    setInput(search, "Clips");
    expect(host.querySelector(".toolchest-results-count")?.textContent).toContain("0 results");

    await setLanguagePreference("sv");
    try {
      renderToolChestPanel(host);
      expect(host.querySelector(".toolchest-title")?.textContent).toContain("Verktygslådan");
      expect(host.querySelector(".toolchest-sources-label")?.textContent).toBe("Verktyg från:");
      expect(host.querySelector<HTMLInputElement>(".toolchest-search-input")?.placeholder).toBe(
        "Sök namn eller tagg…",
      );
      expect(titles().some((title) => title?.includes("Start"))).toBe(false);
      expect(titles()[0]).toBe("Favoriter (0)");
    } finally {
      await setLanguagePreference("en");
    }
    expect(projectSet.id).not.toBe(localSet.id);
  });

  it("refreshes a mounted panel when the local library changes externally", () => {
    const set = createdSet("local", { name: "Before" });
    getToolChestState().selection = { kind: "set", source: "local", setId: set.id };
    const host = document.createElement("div");
    document.body.append(host);
    renderToolChestPanel(host);
    const railTitles = () =>
      [...host.querySelectorAll<HTMLButtonElement>(".toolchest-setrail-btn")]
        .map((button) => button.title)
        .join("|");
    expect(railTitles()).toContain("Before");
    const search = host.querySelector<HTMLInputElement>(".toolchest-search-input")!;
    search.focus();
    search.value = "local";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    expect(document.activeElement).toBe(search);
    renderToolChestPanel(host);
    renderToolChestPanel(host);
    expect(railTitles()).toContain("Before");
    const current = getLocalToolSets();
    expect(mutateLocalLibrary({ sets: [{ ...current[0], name: "After" }] })).toEqual({
      ok: true,
    });
    expect(railTitles()).toContain("After");
    const nextSearch = host.querySelector<HTMLInputElement>(".toolchest-search-input")!;
    expect(nextSearch).not.toBe(search);
    expect(nextSearch.value).toBe("local");
    expect(document.activeElement).toBe(nextSearch);
  });

  it("stops refreshing after the docked panel unmounts or its host disconnects", async () => {
    const set = createdSet("local", { name: "Mounted" });
    getToolChestState().selection = { kind: "set", source: "local", setId: set.id };
    const host = document.createElement("div");
    document.body.append(host);
    renderToolChestPanel(host);
    expect(host.querySelector(".toolchest-set-header")?.textContent).toContain("Mounted");
    host.replaceChildren();
    await Promise.resolve();
    mutateLocalLibrary({ sets: [{ ...getLocalToolSets()[0], name: "Closed" }] });
    expect(host.querySelector(".toolchest-panel")).toBeNull();
    renderToolChestPanel(host);
    expect(host.querySelector(".toolchest-set-header")?.textContent).toContain("Closed");
    host.remove();
    await Promise.resolve();
    const before = host.textContent;
    mutateLocalLibrary({ sets: [{ ...getLocalToolSets()[0], name: "Disconnected" }] });
    expect(host.textContent).toBe(before);
    expect(host.textContent).not.toContain("Disconnected");
  });

  it("confirms deletion with owner, tool count and image count", async () => {
    const set = createdSet("project", { name: "Site tools" });
    insertToolForHome("project", set.id, {
      id: "tool_1",
      name: "Tool",
      type: "measure",
      mode: "properties",
      tags: [],
      favorite: false,
      createdAt: NOW,
      updatedAt: NOW,
    } satisfies ToolChestTool);
    const pending = confirmDeleteSet(getProjectToolSets()[0], "Project");
    await nextFrame();
    const text = document.querySelector(".dialog-layer")?.textContent ?? "";
    expect(document.querySelector(".dlg-sub")?.textContent).toBe(
      t("dialogs.confirmSubtitle", { name: "Site tools", context: "Project" }),
    );
    expect(text).toContain("Site tools");
    expect(text).toContain("Project");
    expect(text).toContain("1 tool");
    expect(text).toContain("0 images");
    modalButton("Cancel").click();
    await expect(pending).resolves.toBe(false);
  });
  it("creates a local set without a project and disables the project home option", async () => {
    store.closeProject();
    const host = document.createElement("div");
    document.body.append(host);
    renderToolChestPanel(host);
    expect(host.textContent).toContain("Create your first tool set");
    const plus = [...host.querySelectorAll<HTMLButtonElement>(".toolchest-setrail-btn")].find(
      (button) => button.title === "New tool set",
    )!;
    plus.click();
    await nextFrame();
    const modal = document.querySelector<HTMLElement>(".dialog-layer")!;
    const setDialog = expectL3Shell(modal.querySelector(".dlg"), {
      className: "toolchest-set-editor-window",
      archetype: "a-form",
      footer: 2,
    });
    const homeChoices = [
      ...setDialog.querySelectorAll<HTMLElement>(".toolchest-home-row .d-choice"),
    ];
    expect(homeChoices).toHaveLength(2);
    expect(
      homeChoices.every((choice) => choice.querySelector('.d-choice-icon svg[aria-hidden="true"]')),
    ).toBe(true);
    const projectRadio = modal.querySelector<HTMLInputElement>(
      'input[name="toolchest-set-home"][value="project"]',
    )!;
    const localRadio = modal.querySelector<HTMLInputElement>(
      'input[name="toolchest-set-home"][value="local"]',
    )!;
    expect(projectRadio.disabled).toBe(true);
    expect(projectRadio.checked).toBe(false);
    expect(localRadio.checked).toBe(true);
    expect(modal.querySelector("[data-set-home-hint]")?.textContent).toContain("writable project");
    const nameInput = modal.querySelector<HTMLInputElement>("input[type=text]")!;
    setInput(nameInput, "Offline set");
    modalButton("Create set").click();
    await nextFrame();
    expect(getLocalToolSets().map((set) => set.name)).toEqual(["Offline set"]);
  });

  it("marks temporary overrides and offers Reset on the armed ribbon", async () => {
    saveDisplayName("Anna");
    const set = createdSet("local", { name: "Stamps" });
    insertToolForHome("local", set.id, {
      id: "tool_stamp",
      name: "Stamp",
      type: "stamp",
      mode: "copy",
      payload: {
        textTemplate: "Reviewed {user} {date}",
        itemTemplate: {
          kind: "stamp",
          points: [{ x: 0, y: 0 }],
          color: "#2f9e44",
          strokeWidth: 2,
          text: "Reviewed {user} {date}",
          fontSize: 12,
        },
      },
      tags: [],
      favorite: false,
      createdAt: NOW,
      updatedAt: NOW,
    });
    expect(await armTool("local", set.id, "tool_stamp")).toBe(true);
    const baseline = store.ui.stampText;
    store.setStampText("Temporary");
    const host = document.createElement("div");
    document.body.append(host);
    renderToolChestPanel(host);
    expect(host.querySelector(".toolchest-override-marker")?.textContent).toContain(
      "1 temporary override",
    );
    const tokenInput = host.querySelector<HTMLInputElement>(".toolchest-token-override")!;
    expect(tokenInput.value).toBe("Anna");
    tokenInput.value = "Bo";
    tokenInput.dispatchEvent(new Event("change", { bubbles: true }));
    expect(host.querySelector(".toolchest-override-marker")?.textContent).toContain(
      "temporary overrides",
    );
    host.querySelector<HTMLButtonElement>(".toolchest-reset-overrides")?.click();
    expect(store.ui.stampText).toBe(baseline);
    expect(host.querySelector(".toolchest-override-marker")).toBeNull();
  });
});

describe("save tool and dynamic value dialogs", () => {
  it("shows the new-set home fields by default and saves the selection as a project tool", async () => {
    const project = store.project!;
    store.setSelection(selectedMeasure(project));
    const pending = openSaveToolDialog();
    await nextFrame();
    const modal = document.querySelector<HTMLElement>(".dialog-layer")!;
    const textInputs = [...modal.querySelectorAll<HTMLInputElement>('input[type="text"]')];
    expect(textInputs.length).toBeGreaterThanOrEqual(2);
    const nameInput = textInputs.find((input) => input.maxLength === 120)!;
    const newSetInput = textInputs.find((input) => input.placeholder === "New set name")!;
    expect(newSetInput.closest("label")?.hidden).toBe(false);
    expect(modal.textContent).toContain("Home");
    expect(
      modal.querySelectorAll(
        '.toolchest-home-row .d-choice .d-choice-icon svg[aria-hidden="true"]',
      ),
    ).toHaveLength(2);
    expect(modal.querySelector<HTMLInputElement>("input[type=checkbox]")?.checked).toBe(false);
    setInput(nameInput, "Wall preset");
    setInput(newSetInput, "Presets");
    modalButton("Save as tool").click();
    await expect(pending).resolves.toBe(true);
    expect(getProjectToolSets()[0].name).toBe("Presets");
    expect(getProjectToolSets()[0].tools[0]).toMatchObject({
      name: "Wall preset",
      type: "measure",
      mode: "properties",
    });
  });

  it("previews old and new dynamic values, applies one undo step and edits only the snapshot", async () => {
    const project = makeProject();
    const layer = layersForKind(project, "draw")[0];
    const item: MarkupItem = {
      id: "item_stamp",
      pageId: pageIdFor(1),
      kind: "stamp",
      points: [{ x: 0, y: 0 }],
      color: "#2f9e44",
      strokeWidth: 2,
      text: "Reviewed Old",
      dynamicText: {
        template: "Reviewed {user}",
        resolved: "Reviewed Old",
        resolvedAt: NOW,
      },
      createdAt: NOW,
      updatedAt: NOW,
    };
    addItem(project, layer.id, item);
    store.setProject(project, null);
    saveDisplayName("Anna");
    const pending = refreshDynamicValues(layer.id, item.id);
    await nextFrame();
    const text = document.querySelector(".dialog-layer")?.textContent ?? "";
    expect(text).toContain("Current: Reviewed Old");
    expect(text).toContain("New value: Reviewed Anna");
    modalButton("Update dynamic values").click();
    await expect(pending).resolves.toBe(true);
    const updated = store
      .project!.layers.flatMap((entry) => entry.items)
      .find((entry) => entry.id === "item_stamp")!;
    expect(updated.text).toBe("Reviewed Anna");
    expect(updated.dynamicText?.resolved).toBe("Reviewed Anna");
    store.undo();
    const undone = store
      .project!.layers.flatMap((entry) => entry.items)
      .find((entry) => entry.id === "item_stamp")!;
    expect(undone.text).toBe("Reviewed Old");
    expect(undone.dynamicText?.resolved).toBe("Reviewed Old");
  });

  it("hides and refuses dynamic value updates for item-locked and parent-layer-locked items", async () => {
    const addDynamic = (project: Project, layerId: string, id: string, locked: boolean) => {
      const layer = project.layers.find((entry) => entry.id === layerId)!;
      const item: MarkupItem = {
        id,
        pageId: pageIdFor(1),
        kind: "stamp",
        points: [{ x: 0, y: 0 }],
        color: "#2f9e44",
        strokeWidth: 2,
        text: "Reviewed Old",
        dynamicText: {
          template: "Reviewed {user}",
          resolved: "Reviewed Old",
          resolvedAt: NOW,
        },
        ...(locked ? { locked: true } : {}),
        createdAt: NOW,
        updatedAt: NOW,
      };
      layer.items.push(item);
      return item;
    };

    const first = makeProject();
    const drawLayer = layersForKind(first, "draw")[0];
    const lockedItem = addDynamic(first, drawLayer.id, "item_locked", true);
    store.setProject(first, null);
    saveDisplayName("Anna");
    store.setSelection({ layerId: drawLayer.id, itemId: lockedItem.id });
    expect(selectionHasDynamicText()).toBeNull();
    showSelectionMenuAt(10, 10, {} as never);
    expect(document.querySelector(".popover")?.textContent ?? "").not.toContain(
      "Update dynamic values",
    );
    await expect(refreshDynamicValues(drawLayer.id, lockedItem.id)).resolves.toBe(false);
    expect(document.querySelector(".dialog-layer")).toBeNull();
    const firstItem = store
      .project!.layers.flatMap((layer) => layer.items)
      .find((entry) => entry.id === "item_locked")!;
    expect(firstItem.text).toBe("Reviewed Old");
    expect(firstItem.dynamicText?.resolved).toBe("Reviewed Old");
    document.querySelector(".popover")?.remove();

    const second = makeProject();
    const parent = layersForKind(second, "draw")[0];
    parent.locked = true;
    const child = {
      id: "layer_child_dynamic",
      name: "Child",
      kind: "draw" as const,
      visible: true,
      locked: false,
      opacity: 1,
      color: "#f2a93b",
      items: [],
      parentId: parent.id,
      homePageId: pageIdFor(1),
    };
    second.layers.push(child);
    const parentLocked = addDynamic(second, child.id, "item_parent_locked", false);
    store.setProject(second, null);
    store.setSelection({ layerId: child.id, itemId: parentLocked.id });
    expect(selectionHasDynamicText()).toBeNull();
    showSelectionMenuAt(10, 10, {} as never);
    expect(document.querySelector(".popover")?.textContent ?? "").not.toContain(
      "Update dynamic values",
    );
    await expect(refreshDynamicValues(child.id, parentLocked.id)).resolves.toBe(false);
    expect(document.querySelector(".dialog-layer")).toBeNull();
    const secondItem = store
      .project!.layers.flatMap((layer) => layer.items)
      .find((entry) => entry.id === "item_parent_locked")!;
    expect(secondItem.text).toBe("Reviewed Old");
    expect(secondItem.dynamicText?.resolved).toBe("Reviewed Old");
    document.querySelector(".popover")?.remove();
  });

  it("toggles Tool Chest from Ctrl/Cmd+Alt+T", () => {
    const toggleToolChest = vi.fn();
    const event = {
      altKey: true,
      code: "KeyT",
      preventDefault: vi.fn(),
    } as unknown as KeyboardEvent;
    expect(
      altShortcut(event, {
        openQuantities: vi.fn(),
        openSpaces: vi.fn(),
        toggleToolChest,
      }),
    ).toBe(true);
    expect(toggleToolChest).toHaveBeenCalledTimes(1);
    expect(event.preventDefault).toHaveBeenCalled();
  });
});

describe("editing set metadata", () => {
  it("updates name, colour, tags and description in one write", () => {
    const set = createdSet("project", { name: "Old" });
    updateSetForHome("project", set.id, {
      name: "New",
      icon: "star",
      color: "#1971c2",
      tags: ["a", "b"],
      description: "Desc",
    });
    expect(getProjectToolSets()[0]).toMatchObject({
      name: "New",
      icon: "star",
      color: "#1971c2",
      tags: ["a", "b"],
      description: "Desc",
      revision: 2,
    });
  });
});
