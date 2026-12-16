// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setLanguagePreference } from "../src/i18n";
import {
  armTool,
  createSetForHome,
  disarmTool,
  getLocalToolSets,
  getToolChestState,
  getProjectToolSets,
  insertToolForHome,
  openSaveToolDialog,
  refreshDynamicValues,
  renderToolChestPanel,
  saveDisplayName,
  setToolChestSearch,
  updateSetForHome,
} from "../src/features/toolChest";
import { confirmDeleteSet } from "../src/features/toolChest/ui/setEditor";
import { altShortcut } from "../src/app/altShortcuts";
import { addItem, createProject, defaultDocument, layersForKind } from "../src/model/layers";
import type { MarkupItem, Project, ToolChestTool } from "../src/model/types";
import { store } from "../src/state/store";
import { closeAllDialogs } from "../src/ui/dialogs";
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
  closeAllDialogs();
  store.closeProject();
  getToolChestState().sources = { project: true, local: true };
  getToolChestState().selection = { kind: "starter" };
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
  store.closeProject();
});

describe("tool chest panel", () => {
  it("renders the v8 header, source pills, search and pinned system entries", () => {
    const host = document.createElement("div");
    document.body.append(host);
    renderToolChestPanel(host);
    expect(host.querySelector(".toolchest-title")?.textContent).toContain("Tool Chest");
    const pills = [...host.querySelectorAll<HTMLButtonElement>(".toolchest-source-pill")];
    expect(pills.map((pill) => pill.textContent?.trim())).toEqual(["Project", "This computer"]);
    expect(pills[0].getAttribute("aria-pressed")).toBe("true");
    expect(host.querySelector<HTMLInputElement>(".toolchest-search-input")?.placeholder).toBe(
      "Search name or tag…",
    );
    expect(host.querySelector(".toolchest-status")?.textContent).toContain(
      "Project + This computer",
    );
    const rail = [...host.querySelectorAll<HTMLButtonElement>(".toolchest-setrail-btn")];
    expect(rail[0].title).toContain("Start");
    expect(rail[1].title).toContain("Takeoff templates");
    expect(rail[0].tabIndex).toBe(0);
    expect(rail[0].getAttribute("aria-selected")).toBe("true");
    expect(host.querySelector<HTMLElement>(".toolchest-tile")?.tabIndex).toBe(0);
    expect(host.querySelector(".toolchest-tile .toolchest-badge-type")).not.toBeNull();
  });

  it("filters own sets by source multi-select and search, and localises in Swedish", async () => {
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
    const titles = () =>
      [...host.querySelectorAll<HTMLButtonElement>(".toolchest-setrail-btn")].map(
        (btn) => btn.title,
      );
    expect(titles().some((title) => title?.includes("Doors"))).toBe(true);
    expect(titles().some((title) => title?.includes("Clips"))).toBe(true);

    const pills = [...host.querySelectorAll<HTMLButtonElement>(".toolchest-source-pill")];
    pills[1].click();
    expect(getToolChestState().sources).toEqual({ project: true, local: false });
    expect(host.querySelector(".toolchest-status")?.textContent).toContain("Showing: Project");
    expect(titles().some((title) => title?.includes("Clips"))).toBe(false);
    expect(titles().some((title) => title?.includes("Doors"))).toBe(true);

    const search = host.querySelector<HTMLInputElement>(".toolchest-search-input")!;
    setInput(search, "Door");
    expect(host.querySelector(".toolchest-results-count")?.textContent).toContain("1 result");
    setInput(search, "Clips");
    expect(host.querySelector(".toolchest-results-count")?.textContent).toContain("0 results");

    await setLanguagePreference("sv");
    try {
      renderToolChestPanel(host);
      expect(host.querySelector(".toolchest-title")?.textContent).toContain("Verktygslådan");
      expect(host.querySelector<HTMLInputElement>(".toolchest-search-input")?.placeholder).toBe(
        "Sök namn eller tagg…",
      );
      expect(host.querySelector<HTMLButtonElement>(".toolchest-setrail-btn")?.title).toContain(
        "Start",
      );
    } finally {
      await setLanguagePreference("en");
    }
    expect(projectSet.id).not.toBe(localSet.id);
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
    const plus = [...host.querySelectorAll<HTMLButtonElement>(".toolchest-setrail-btn")].find(
      (button) => button.title === "New tool set",
    )!;
    plus.click();
    await nextFrame();
    const modal = document.querySelector<HTMLElement>(".dialog-layer")!;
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
