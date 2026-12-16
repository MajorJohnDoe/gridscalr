// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  armTool,
  copySetToHome,
  copyToolToSetForHome,
  applyImportedSets,
  armedOverrideKeys,
  createSetForHome,
  deleteSetForHome,
  disarmTool,
  dropToolChestTool,
  duplicateSetForHome,
  getLocalToolSets,
  getProjectToolSets,
  getToolChestState,
  hasArmedOverrides,
  insertToolForHome,
  makeStarterOwn,
  moveToolBetweenOwnSets,
  placeToolChestCopy,
  resetArmedOverrides,
  saveLocalToolSets,
  saveSelectionAsTool,
  setArmedTokenUser,
  setToolChestSearch,
  setToolFavouriteForHome,
  updateSetForHome,
  updateToolFromSelection,
  reorderSetForHome,
  loadDisplayName,
  saveDisplayName,
} from "../src/features/toolChest";
import { createProject, defaultDocument, layersForKind } from "../src/model/layers";
import type { MarkupItem, Project, ToolChestTool, ToolSet } from "../src/model/types";
import { store } from "../src/state/store";
import { pageIdFor, withTestPageIds } from "./helpers/pages";

const NOW = "2026-01-01T00:00:00.000Z";

function makeProject(): Project {
  return withTestPageIds(createProject(defaultDocument("Plan.pdf", 1)));
}

function createdSet(
  home: "project" | "local",
  input: { name: string; icon?: string; color?: string; tags?: string[]; description?: string },
) {
  const set = createSetForHome(home, input);
  if (!set) throw new Error("set creation failed");
  return set;
}

function importedSet(id: string, name: string): ToolSet {
  return {
    id,
    name,
    icon: "toolbox",
    tags: [],
    favorite: false,
    order: 0,
    revision: 1,
    updatedAt: NOW,
    tools: [tool(`tool_${id}`)],
  };
}

function tool(id: string, mode: ToolChestTool["mode"] = "properties"): ToolChestTool {
  return {
    id,
    name: `Tool ${id}`,
    type: mode === "copy" ? "stamp" : "measure",
    mode,
    payload: {
      measurementKind: "length",
      color: "#e30613",
      ...(mode === "copy"
        ? {
            textTemplate: "Reviewed {user} {date}",
            itemTemplate: {
              kind: "stamp",
              points: [{ x: 0, y: 0 }],
              color: "#2f9e44",
              strokeWidth: 2,
              text: "Reviewed {user} {date}",
              fontSize: 12,
            },
          }
        : {}),
    },
    tags: ["tag"],
    favorite: false,
    createdAt: NOW,
    updatedAt: NOW,
  };
}

function seededItem(project: Project): { layerId: string; itemId: string } {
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

beforeEach(() => {
  localStorage.clear();
  store.closeProject();
  getToolChestState().sources = { project: true, local: true };
  getToolChestState().selection = { kind: "starter" };
  getToolChestState().recent = [];
  setToolChestSearch("");
  disarmTool();
  store.setProject(makeProject(), null);
});

afterEach(() => {
  disarmTool();
  localStorage.clear();
  store.closeProject();
});

describe("tool chest homes and set lifecycle", () => {
  it("creates, edits, reorders, duplicates and deletes project and local sets in one step", () => {
    const projectSet = createdSet("project", { name: "Doors", icon: "star" });
    expect(getProjectToolSets().map((set) => set.id)).toEqual([projectSet.id]);
    expect(store.canUndo).toBe(true);
    store.undo();
    expect(getProjectToolSets()).toEqual([]);
    store.redo();
    expect(getProjectToolSets()).toHaveLength(1);

    const localSet = createdSet("local", { name: "Doors", icon: "toolbox" });
    expect(getLocalToolSets().map((set) => set.id)).toEqual([localSet.id]);
    updateSetForHome("local", localSet.id, {
      name: "Doors local",
      color: "#1971c2",
      tags: ["site"],
      description: "Site doors",
    });
    expect(getLocalToolSets()[0]).toMatchObject({
      name: "Doors local",
      color: "#1971c2",
      tags: ["site"],
      description: "Site doors",
    });

    const second = createdSet("project", { name: "Walls" });
    reorderSetForHome("project", second.id, -1);
    expect(getProjectToolSets().map((set) => set.id)).toEqual([second.id, projectSet.id]);
    const duplicate = duplicateSetForHome("project", projectSet.id)!;
    expect(duplicate.name).toBe("Doors (2)");
    expect(duplicate.id).not.toBe(projectSet.id);

    deleteSetForHome("local", localSet.id);
    expect(getLocalToolSets()).toEqual([]);
    expect(getProjectToolSets()).toHaveLength(3);
  });

  it("works with no project and degrades to the local library", () => {
    store.closeProject();
    expect(createSetForHome("project", { name: "No project" })).toBeNull();
    const set = createdSet("local", { name: "Offline", icon: "folder" });
    expect(getLocalToolSets().map((entry) => entry.id)).toEqual([set.id]);
    expect(localStorage.length).toBeGreaterThan(0);
  });

  it("reports local storage and library-limit failures instead of claiming success", () => {
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    try {
      expect(createSetForHome("local", { name: "Blocked" })).toBeNull();
      expect(getLocalToolSets()).toEqual([]);
    } finally {
      spy.mockRestore();
    }
    const hundred = Array.from({ length: 100 }, (_, index) =>
      importedSet(`s_${index}`, `Set ${index}`),
    );
    expect(saveLocalToolSets(hundred)).toEqual({ ok: true });
    expect(createSetForHome("local", { name: "One too many" })).toBeNull();
    expect(getLocalToolSets()).toHaveLength(100);
  });

  it("copies between homes as an independent deep copy with copiedFrom and conflicts", () => {
    const source = createdSet("project", { name: "Shared", icon: "toolbox" });
    insertToolForHome("project", source.id, tool("tool_a"));
    const copied = copySetToHome({
      fromHome: "project",
      setId: source.id,
      toHome: "local",
      choice: "copy",
    })!;
    expect(copied.id).not.toBe(source.id);
    expect(copied.copiedFrom).toMatchObject({ store: "project", setId: source.id });
    expect(copied.tools[0].id).not.toBe(getProjectToolSets()[0].tools[0].id);
    copied.tools[0].name = "Local rename";
    expect(getProjectToolSets()[0].tools[0].name).toBe("Tool tool_a");

    // Same name in the target creates the deterministic numeric suffix.
    const conflictCopy = copySetToHome({
      fromHome: "project",
      setId: source.id,
      toHome: "local",
      choice: "copy",
    })!;
    expect(conflictCopy.name).toBe("Shared (2)");
    // Skip leaves the target untouched.
    expect(
      copySetToHome({
        fromHome: "project",
        setId: source.id,
        toHome: "local",
        choice: "skip",
      }),
    ).toBeNull();
    // Replace overwrites the set with the same id/name in the target.
    const replaceSource = createdSet("project", { name: "Replace me" });
    copySetToHome({
      fromHome: "project",
      setId: replaceSource.id,
      toHome: "local",
      choice: "copy",
    });
    insertToolForHome("project", replaceSource.id, tool("tool_new"));
    const replaced = copySetToHome({
      fromHome: "project",
      setId: replaceSource.id,
      toHome: "local",
      choice: "replace",
    })!;
    expect(replaced.tools.map((entry) => entry.name)).toEqual(["Tool tool_new"]);
    expect(getLocalToolSets().filter((set) => set.name === "Replace me")).toHaveLength(1);
  });

  it("copies the Start demo into a chosen home without touching the built-in set", () => {
    const before = getProjectToolSets();
    const made = makeStarterOwn("project")!;
    expect(made.copiedFrom).toMatchObject({ store: "starter", setId: "starter.start" });
    expect(made.tools.length).toBeGreaterThan(1);
    expect(getProjectToolSets().find((set) => set.id === made.id)).toBeDefined();
    expect(before).toEqual([]);
    const local = makeStarterOwn("local")!;
    expect(local.id).not.toBe(made.id);
    expect(getLocalToolSets().some((set) => set.id === local.id)).toBe(true);
  });
});

describe("tool writes, selection saves and copy-on-place", () => {
  it("writes tools, favourites and moves as one project undo step", () => {
    const setA = createdSet("project", { name: "A" });
    const setB = createdSet("project", { name: "B" });
    store.clearHistory();
    expect(insertToolForHome("project", setA.id, tool("tool_a"))).toBe(true);
    expect(getProjectToolSets().find((set) => set.id === setA.id)?.tools).toHaveLength(1);
    store.undo();
    expect(getProjectToolSets().find((set) => set.id === setA.id)?.tools).toHaveLength(0);
    store.redo();
    setToolFavouriteForHome("project", setA.id, "tool_a", true);
    expect(getProjectToolSets().find((set) => set.id === setA.id)?.tools[0].favorite).toBe(true);
    expect(moveToolBetweenOwnSets("project", setA.id, setB.id, "tool_a")).toBe(true);
    expect(getProjectToolSets().find((set) => set.id === setA.id)?.tools).toHaveLength(0);
    expect(getProjectToolSets().find((set) => set.id === setB.id)?.tools).toHaveLength(1);
    expect(copyToolToSetForHome("project", setB.id, "tool_a", setA.id)).toBe(true);
    expect(getProjectToolSets().find((set) => set.id === setA.id)?.tools[0].id).not.toBe("tool_a");
  });

  it("saves the selection to either home and updates explicitly without mutating instances", () => {
    const project = store.project!;
    const selected = seededItem(project);
    store.setSelection(selected);
    const saved = saveSelectionAsTool({
      name: "Wall preset",
      mode: "properties",
      homes: ["project", "local"],
      setIds: {},
      newSetName: "Presets",
    })!;
    expect(Object.keys(saved).sort()).toEqual(["local", "project"]);
    expect(getProjectToolSets()[0].name).toBe("Presets");
    expect(getLocalToolSets()[0].name).toBe("Presets");
    expect(getProjectToolSets()[0].tools[0].payload?.categoryId).toBe(project.categories[0].id);

    project.layers.find((layer) => layer.id === selected.layerId)!.items[0].room = "B2";
    expect(
      updateToolFromSelection(
        "project",
        getProjectToolSets()[0].id,
        getProjectToolSets()[0].tools[0].id,
      ),
    ).toBe(true);
    expect(getProjectToolSets()[0].tools[0].payload?.room).toBe("B2");
    expect(getLocalToolSets()[0].tools[0].payload?.room).toBe("A1");
  });

  it("arms a copy tool and places one independent item as one undo step", async () => {
    saveDisplayName("Anna");
    expect(loadDisplayName()).toBe("Anna");
    const set = createdSet("local", { name: "Stamps" });
    const copyTool = tool("tool_stamp", "copy");
    expect(insertToolForHome("local", set.id, copyTool)).toBe(true);
    const beforeItems = store.project!.layers.reduce(
      (total, layer) => total + layer.items.length,
      0,
    );
    expect(await armTool("local", set.id, "tool_stamp")).toBe(true);
    expect(getToolChestState().armed?.tool.id).toBe("tool_stamp");
    expect(placeToolChestCopy({ x: 50, y: 60 })).toBe(true);
    const project = store.project!;
    const placed = project.layers.flatMap((layer) => layer.items).at(-1)!;
    expect(project.layers.reduce((total, layer) => total + layer.items.length, 0)).toBe(
      beforeItems + 1,
    );
    expect(placed.kind).toBe("stamp");
    expect(placed.points).toEqual([{ x: 50, y: 60 }]);
    expect(placed.text?.startsWith("Reviewed Anna ")).toBe(true);
    expect(placed.dynamicText?.template).toBe("Reviewed {user} {date}");
    expect(getLocalToolSets()[0].tools[0].payload?.itemTemplate?.points[0]).toEqual({ x: 0, y: 0 });
    expect(getLocalToolSets()[0].tools[0].payload?.itemTemplate?.text).toBe(
      "Reviewed {user} {date}",
    );
    store.undo();
    expect(store.project!.layers.reduce((total, layer) => total + layer.items.length, 0)).toBe(
      beforeItems,
    );
    expect(getLocalToolSets()[0].tools).toHaveLength(1);
  });

  it("saves a selection into a new set as one project undo step", () => {
    const project = store.project!;
    store.setSelection(seededItem(project));
    store.clearHistory();
    const saved = saveSelectionAsTool({
      name: "One-step preset",
      mode: "properties",
      homes: ["project"],
      setIds: {},
      newSetName: "Created set",
    })!;
    expect(saved.project).toBeDefined();
    expect(getProjectToolSets()).toHaveLength(1);
    expect(getProjectToolSets()[0].tools).toHaveLength(1);
    store.undo();
    expect(getProjectToolSets()).toEqual([]);
    store.redo();
    expect(getProjectToolSets()).toHaveLength(1);
  });

  it("imports several sets into the project as one undo step", () => {
    store.clearHistory();
    const imported = applyImportedSets(
      "project",
      [importedSet("imp_a", "Alpha"), importedSet("imp_b", "Beta")],
      "copy",
      NOW,
      "local",
    );
    expect(imported.map((set) => set.name)).toEqual(["Alpha", "Beta"]);
    expect(getProjectToolSets()).toHaveLength(2);
    store.undo();
    expect(getProjectToolSets()).toEqual([]);
    store.redo();
    expect(getProjectToolSets().map((set) => set.name)).toEqual(["Alpha", "Beta"]);
  });

  it("disarms a copy tool when another tool is selected", async () => {
    saveDisplayName("Anna");
    const set = createdSet("local", { name: "Stamps" });
    insertToolForHome("local", set.id, tool("tool_stamp", "copy"));
    expect(await armTool("local", set.id, "tool_stamp")).toBe(true);
    store.setTool("line");
    expect(getToolChestState().armed).toBeNull();
    const before = store.project!.layers.reduce((total, layer) => total + layer.items.length, 0);
    expect(placeToolChestCopy({ x: 10, y: 10 })).toBe(false);
    expect(store.project!.layers.reduce((total, layer) => total + layer.items.length, 0)).toBe(
      before,
    );
    expect(store.ui.activeTool).toBe("line");
  });

  it("marks, resets and applies temporary overrides without touching the tool", async () => {
    saveDisplayName("Anna");
    const set = createdSet("local", { name: "Stamps" });
    insertToolForHome("local", set.id, tool("tool_stamp", "copy"));
    expect(await armTool("local", set.id, "tool_stamp")).toBe(true);
    const baselineStamp = store.ui.stampText;
    store.setStampText("Temporary text");
    expect(hasArmedOverrides(getToolChestState().armed)).toBe(true);
    expect(armedOverrideKeys(getToolChestState().armed)).toContain("stampText");
    resetArmedOverrides();
    expect(store.ui.stampText).toBe(baselineStamp);
    expect(hasArmedOverrides(getToolChestState().armed)).toBe(false);

    store.setStampText("Temporary text");
    expect(placeToolChestCopy({ x: 25, y: 35 })).toBe(true);
    const placed = store.project!.layers.flatMap((layer) => layer.items).at(-1)!;
    expect(placed.text).toBe("Temporary text");
    expect(store.ui.stampText).toBe(baselineStamp);
    expect(getLocalToolSets()[0].tools[0].payload?.itemTemplate?.text).toBe(
      "Reviewed {user} {date}",
    );
    store.undo();

    setArmedTokenUser("Bo");
    expect(armedOverrideKeys(getToolChestState().armed)).toContain("token");
    expect(placeToolChestCopy({ x: 45, y: 55 })).toBe(true);
    const tokenPlaced = store.project!.layers.flatMap((layer) => layer.items).at(-1)!;
    expect(tokenPlaced.text?.startsWith("Reviewed Bo ")).toBe(true);
    expect(loadDisplayName()).toBe("Anna");
    expect(getLocalToolSets()[0].tools[0].payload?.textTemplate).toBe("Reviewed {user} {date}");
  });

  it("places a dropped tile on the canvas as an independent copy", async () => {
    saveDisplayName("Anna");
    const set = createdSet("local", { name: "Stamps" });
    insertToolForHome("local", set.id, tool("tool_stamp", "copy"));
    store.clearHistory();
    expect(
      await dropToolChestTool(
        { source: "local", setId: set.id, toolId: "tool_stamp" },
        { x: 70, y: 80 },
      ),
    ).toBe(true);
    const placed = store.project!.layers.flatMap((layer) => layer.items).at(-1)!;
    expect(placed.kind).toBe("stamp");
    expect(placed.points).toEqual([{ x: 70, y: 80 }]);
    expect(placed.text?.startsWith("Reviewed Anna ")).toBe(true);
    store.undo();
    expect(store.project!.layers.flatMap((layer) => layer.items)).toHaveLength(0);
  });
});
