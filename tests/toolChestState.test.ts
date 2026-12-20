// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  armTool,
  armedPropertiesFor,
  assignToolsToGroupForHome,
  buildToolFromItem,
  copySetToHome,
  copyToolToSetForHome,
  applyImportedSets,
  armedOverrideKeys,
  createGroupForHome,
  createSetForHome,
  deleteSetForHome,
  disarmTool,
  dropToolChestTool,
  duplicateSetForHome,
  getLocalToolSets,
  getProjectToolSets,
  ensureToolChestSelection,
  getToolChestState,
  hasArmedOverrides,
  insertToolForHome,
  moveToolBetweenOwnSets,
  placeToolChestCopy,
  resetArmedOverrides,
  saveLocalToolSets,
  saveSelectionAsTool,
  setArmedTokenUser,
  selectToolChestSet,
  setToolChestSearch,
  setToolChestSources,
  setToolFavouriteForHome,
  updateSetForHome,
  updateToolFromSelection,
  reorderSetForHome,
  loadDisplayName,
  saveDisplayName,
  resetLocalLibraryForTests,
} from "../src/features/toolChest";
import { createItemInStore } from "../src/canvas/pointer/itemFactory";
import { validateProject } from "../src/model/integrity";
import { createProject, defaultDocument, layersForKind } from "../src/model/layers";
import type { MarkupItem, Project, ToolChestTool, ToolSet } from "../src/model/types";
import { store } from "../src/state/store";
import { t } from "../src/i18n";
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
  resetLocalLibraryForTests();
  store.closeProject();
  getToolChestState().sources = { project: true, local: true };
  getToolChestState().selection = { kind: "favourites" };
  getToolChestState().recent = [];
  setToolChestSearch("");
  disarmTool();
  store.setProject(makeProject(), null);
});

afterEach(() => {
  disarmTool();
  localStorage.clear();
  resetLocalLibraryForTests();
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

  it("keeps at least one active source and resolves missing selections to an own set", () => {
    const set = createdSet("project", { name: "Doors" });
    selectToolChestSet({ kind: "set", source: "project", setId: "" });
    ensureToolChestSelection();
    expect(getToolChestState().selection).toEqual({
      kind: "set",
      source: "project",
      setId: set.id,
    });

    selectToolChestSet({ kind: "favourites" });
    setToolChestSources({ project: false, local: false });
    expect(getToolChestState().sources).toEqual({ project: true, local: true });
    setToolChestSources({ project: true, local: false });
    expect(getToolChestState().sources).toEqual({ project: true, local: false });

    selectToolChestSet({ kind: "set", source: "project", setId: set.id });
    setToolChestSources({ project: false, local: true });
    expect(getToolChestState().sources).toEqual({ project: false, local: true });
    // The selected project set now belongs to a disabled source: selection
    // moves to an own-set fallback rather than a hidden project set.
    expect(getToolChestState().selection).toEqual({ kind: "set", source: "local", setId: "" });
    ensureToolChestSelection();
    expect(getToolChestState().selection).toEqual({ kind: "set", source: "local", setId: "" });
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

    const projectSet = getProjectToolSets()[0];
    const group = createGroupForHome("project", projectSet.id, "Grouped")!;
    assignToolsToGroupForHome("project", projectSet.id, [projectSet.tools[0].id], group.id);
    project.layers.find((layer) => layer.id === selected.layerId)!.items[0].room = "B2";
    expect(
      updateToolFromSelection(
        "project",
        getProjectToolSets()[0].id,
        getProjectToolSets()[0].tools[0].id,
      ),
    ).toBe(true);
    expect(getProjectToolSets()[0].tools[0].payload?.room).toBe("B2");
    expect(getProjectToolSets()[0].tools[0].groupId).toBe(group.id);
    expect(getLocalToolSets()[0].tools[0].payload?.room).toBe("A1");
  });

  it("keeps subgroup membership when updating item-based tools across all item kinds", () => {
    const project = store.project!;
    const layer = layersForKind(project, "measure")[0];
    const set = createdSet("project", { name: "Grouped kinds" });
    const group = createGroupForHome("project", set.id, "Presets")!;
    const base: MarkupItem = {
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
      createdAt: NOW,
      updatedAt: NOW,
    };
    const items: MarkupItem[] = [
      base,
      { ...base, id: "item_count", kind: "count", points: [{ x: 0, y: 0 }] },
      { ...base, id: "item_symbol", kind: "symbol", points: [{ x: 0, y: 0 }] },
      { ...base, id: "item_stamp", kind: "stamp", text: "Reviewed", points: [{ x: 0, y: 0 }] },
      { ...base, id: "item_text", kind: "text", text: "Note", points: [{ x: 0, y: 0 }] },
      {
        ...base,
        id: "item_rect",
        kind: "rect",
        points: [
          { x: 0, y: 0 },
          { x: 20, y: 10 },
        ],
      },
    ];
    for (const item of items) {
      layer.items.push(item);
      const toolId = `tool_${item.id}`;
      const built = buildToolFromItem(item, {
        id: toolId,
        name: item.id,
        mode: "properties",
        now: NOW,
      })!;
      expect(built).not.toBeNull();
      insertToolForHome("project", set.id, built);
      assignToolsToGroupForHome("project", set.id, [toolId], group.id);
      store.setSelection({ layerId: layer.id, itemId: item.id });
      expect(updateToolFromSelection("project", set.id, toolId)).toBe(true);
      expect(
        getProjectToolSets()
          .find((entry) => entry.id === set.id)!
          .tools.find((entry) => entry.id === toolId)?.groupId,
      ).toBe(group.id);
    }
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

  it("applies temporary cloud text and fill overrides to placed copies", async () => {
    store.setCloudText(false);
    store.setCloudFill("none");
    const set = createdSet("local", { name: "Clouds" });
    insertToolForHome("local", set.id, {
      id: "tool_cloud",
      name: "Cloud",
      type: "shape",
      mode: "copy",
      payload: {
        color: "#e30613",
        strokeWidth: 2,
        itemTemplate: {
          kind: "cloud",
          points: [
            { x: 0, y: 0 },
            { x: 40, y: 0 },
            { x: 40, y: 30 },
          ],
          color: "#e30613",
          strokeWidth: 2,
          cloudRadius: 8,
        },
      },
      tags: [],
      favorite: false,
      createdAt: NOW,
      updatedAt: NOW,
    });
    expect(await armTool("local", set.id, "tool_cloud")).toBe(true);
    store.setCloudText(true);
    store.setCloudFill("blue");
    expect(armedOverrideKeys(getToolChestState().armed)).toContain("cloud");
    expect(placeToolChestCopy({ x: 10, y: 20 })).toBe(true);
    const placed = store.project!.layers.flatMap((layer) => layer.items).at(-1)!;
    expect(placed.kind).toBe("cloud");
    expect(placed.fillColor).toBe("#4cc9f0");
    expect(placed.color).toBe("#4cc9f0");
    expect(placed.opacity).toBe(0.22);
    expect(placed.text).toBe(t("reference.revision"));
    expect(store.ui.cloudText).toBe(false);
    expect(store.ui.cloudFill).toBe("none");
    expect(getLocalToolSets()[0].tools[0].payload?.itemTemplate?.fillColor).toBeUndefined();
  });

  it("applies shapeFill, dashed and fillOpacity overrides to placed shapes", async () => {
    const set = createdSet("local", { name: "Shapes" });
    insertToolForHome("local", set.id, {
      id: "tool_rect",
      name: "Box",
      type: "shape",
      mode: "copy",
      payload: {
        color: "#e30613",
        strokeWidth: 2,
        itemTemplate: {
          kind: "rect",
          points: [
            { x: 0, y: 0 },
            { x: 50, y: 30 },
          ],
          color: "#e30613",
          strokeWidth: 2,
        },
      },
      tags: [],
      favorite: false,
      createdAt: NOW,
      updatedAt: NOW,
    });
    expect(await armTool("local", set.id, "tool_rect")).toBe(true);
    const baselineStyle = { ...store.ui.style };
    store.setStyle({
      shapeFill: "filled",
      dashed: true,
      fillOpacity: 0.4,
      color: "#112233",
      strokeWidth: 3.5,
      fontSize: 18,
    });
    expect(armedOverrideKeys(getToolChestState().armed)).toContain("style");
    expect(placeToolChestCopy({ x: 15, y: 25 })).toBe(true);
    const placed = store.project!.layers.flatMap((layer) => layer.items).at(-1)!;
    expect(placed.kind).toBe("rect");
    expect(placed.fillColor).toBe("#112233");
    expect(placed.opacity).toBe(0.4);
    expect(placed.lineStyle).toBe("dashed");
    expect(placed.color).toBe("#112233");
    expect(placed.strokeWidth).toBe(3.5);
    expect(placed.fontSize).toBe(18);
    expect(store.ui.style).toEqual(baselineStyle);
  });

  it("applies line type and line style overrides with matching item lineStyle", async () => {
    const set = createdSet("local", { name: "Pipes" });
    insertToolForHome("local", set.id, {
      id: "tool_pipe",
      name: "Pipe",
      type: "shape",
      mode: "copy",
      payload: {
        color: "#e30613",
        strokeWidth: 2,
        lineTypeId: "supply",
        itemTemplate: {
          kind: "polyline",
          points: [
            { x: 0, y: 0 },
            { x: 80, y: 0 },
          ],
          color: "#e30613",
          strokeWidth: 2,
          lineTypeId: "supply",
        },
      },
      tags: [],
      favorite: false,
      createdAt: NOW,
      updatedAt: NOW,
    });
    expect(await armTool("local", set.id, "tool_pipe")).toBe(true);
    store.setLineType("control");
    expect(armedOverrideKeys(getToolChestState().armed)).toContain("lineType");
    expect(placeToolChestCopy({ x: 5, y: 15 })).toBe(true);
    const placed = store.project!.layers.flatMap((layer) => layer.items).at(-1)!;
    expect(placed.kind).toBe("polyline");
    expect(placed.lineTypeId).toBe("control");
    expect(placed.lineStyle).toBe("dashed");
    expect(placed.color).toBe("#e30613");
    expect(placed.strokeWidth).toBe(1.2);

    store.clearHistory();
    store.setLineStyle({ color: "#123456", widthPt: 4, dashed: false });
    expect(armedOverrideKeys(getToolChestState().armed)).toContain("lineType");
    expect(placeToolChestCopy({ x: 25, y: 35 })).toBe(true);
    const custom = store.project!.layers.flatMap((layer) => layer.items).at(-1)!;
    expect(custom.color).toBe("#123456");
    expect(custom.strokeWidth).toBe(4);
    expect(custom.lineStyle).toBeUndefined();
  });

  it("restores style, line type and cloud baselines on reset and disarm", async () => {
    saveDisplayName("Anna");
    const set = createdSet("local", { name: "Mixed" });
    insertToolForHome("local", set.id, tool("tool_stamp", "copy"));
    expect(await armTool("local", set.id, "tool_stamp")).toBe(true);
    const baseline = {
      style: { ...store.ui.style },
      lineTypeId: store.ui.lineTypeId,
      lineStyle: { ...store.ui.lineStyle },
      cloudText: store.ui.cloudText,
      cloudFill: store.ui.cloudFill,
    };
    const mutateAll = () => {
      store.setStyle({ shapeFill: "filled", dashed: true, fillOpacity: 0.5 });
      store.setCloudText(!baseline.cloudText);
      store.setCloudFill("red");
      store.setLineType("bus");
      store.setLineStyle({ color: "#abcdef", widthPt: 5, dashed: true });
    };
    mutateAll();
    expect(armedOverrideKeys(getToolChestState().armed)).toEqual(
      expect.arrayContaining(["style", "lineType", "cloud"]),
    );
    resetArmedOverrides();
    expect(store.ui.style).toEqual(baseline.style);
    expect(store.ui.lineTypeId).toBe(baseline.lineTypeId);
    expect(store.ui.lineStyle).toEqual(baseline.lineStyle);
    expect(store.ui.cloudText).toBe(baseline.cloudText);
    expect(store.ui.cloudFill).toBe(baseline.cloudFill);
    expect(hasArmedOverrides(getToolChestState().armed)).toBe(false);

    mutateAll();
    disarmTool();
    expect(store.ui.style).toEqual(baseline.style);
    expect(store.ui.lineTypeId).toBe(baseline.lineTypeId);
    expect(store.ui.lineStyle).toEqual(baseline.lineStyle);
    expect(store.ui.cloudText).toBe(baseline.cloudText);
    expect(store.ui.cloudFill).toBe(baseline.cloudFill);
  });

  it("arms a properties shape tool with its stored settings and patches the created item", async () => {
    const pageId = pageIdFor(1);
    const set = createdSet("local", { name: "Shapes" });
    const item: MarkupItem = {
      id: "item_rect",
      pageId,
      kind: "rect",
      points: [
        { x: 0, y: 0 },
        { x: 40, y: 20 },
      ],
      color: "#e30613",
      strokeWidth: 3,
      fillColor: "#445566",
      opacity: 0.35,
      lineStyle: "dashed",
      rotation: 25,
      createdAt: NOW,
      updatedAt: NOW,
    };
    insertToolForHome(
      "local",
      set.id,
      buildToolFromItem(item, { id: "tool_rect", name: "Rect", mode: "properties", now: NOW })!,
    );
    expect(await armTool("local", set.id, "tool_rect")).toBe(true);
    expect(store.ui.activeTool).toBe("rect");
    expect(store.ui.style).toMatchObject({
      color: "#e30613",
      strokeWidth: 3,
      shapeFill: "filled",
      dashed: true,
      fillOpacity: 0.35,
    });
    const created = createItemInStore(
      "rect",
      [
        { x: 10, y: 10 },
        { x: 50, y: 30 },
      ],
      {},
      pageId,
    )!;
    const placed = store
      .project!.layers.flatMap((layer) => layer.items)
      .find((entry) => entry.id === created.itemId)!;
    expect(placed.kind).toBe("rect");
    expect(placed.color).toBe("#e30613");
    expect(placed.fillColor).toBe("#445566");
    expect(placed.opacity).toBe(0.35);
    expect(placed.lineStyle).toBe("dashed");
    expect(placed.rotation).toBe(25);
  });

  it("arms properties line, callout, text, cloud, rail and symbol tools with their settings", async () => {
    const pageId = pageIdFor(1);
    store.setLineType("supply");
    const set = createdSet("local", { name: "Mixed properties" });
    const add = (id: string, mode: "properties" | "copy", item: MarkupItem) => {
      const built = buildToolFromItem(item, { id, name: id, mode, now: NOW })!;
      insertToolForHome("local", set.id, built);
    };
    const base = {
      pageId,
      points: [
        { x: 0, y: 0 },
        { x: 30, y: 20 },
      ],
      color: "#7a3b12",
      strokeWidth: 2,
      createdAt: NOW,
      updatedAt: NOW,
    } satisfies Partial<MarkupItem>;

    add("tool_polyline", "properties", {
      ...base,
      id: "item_polyline",
      kind: "polyline",
      lineTypeId: "control",
      lineStyle: "dashed",
      strokeWidth: 1.2,
    });
    expect(await armTool("local", set.id, "tool_polyline")).toBe(true);
    expect(store.ui.activeTool).toBe("polyline");
    expect(store.ui.lineTypeId).toBe("control");
    expect(store.ui.lineStyle).toEqual({ color: "#7a3b12", widthPt: 1.2, dashed: true });
    const polyline = createItemInStore(
      "polyline",
      [
        { x: 0, y: 0 },
        { x: 30, y: 0 },
      ],
      {},
      pageId,
    )!;
    const placedPolyline = store
      .project!.layers.flatMap((layer) => layer.items)
      .find((entry) => entry.id === polyline.itemId)!;
    expect(placedPolyline.lineTypeId).toBe("control");
    expect(placedPolyline.lineStyle).toBe("dashed");
    expect(placedPolyline.color).toBe("#7a3b12");
    expect(placedPolyline.strokeWidth).toBe(1.2);

    add("tool_callout", "properties", {
      ...base,
      id: "item_callout",
      kind: "callout",
      color: "#123456",
      strokeWidth: 2.5,
      textBoxWidth: 160,
      textBoxHeight: 90,
      textBold: true,
      textAlign: "center",
      rotation: 15,
      fontSize: 14,
    });
    expect(await armTool("local", set.id, "tool_callout")).toBe(true);
    expect(store.ui.activeTool).toBe("callout");
    const callout = createItemInStore(
      "callout",
      [
        { x: 0, y: 0 },
        { x: 20, y: -20 },
      ],
      { text: "Hi" },
      pageId,
    )!;
    const placedCallout = store
      .project!.layers.flatMap((layer) => layer.items)
      .find((entry) => entry.id === callout.itemId)!;
    expect(placedCallout.textBoxWidth).toBe(160);
    expect(placedCallout.textBoxHeight).toBe(90);
    expect(placedCallout.textBold).toBe(true);
    expect(placedCallout.textAlign).toBe("center");
    expect(placedCallout.rotation).toBe(15);
    expect(placedCallout.fontSize).toBe(14);
    expect(placedCallout.color).toBe("#123456");

    add("tool_text", "properties", {
      ...base,
      id: "item_text",
      kind: "text",
      points: [{ x: 0, y: 0 }],
      color: "#112233",
      fontSize: 18,
      rotation: 30,
      textBold: true,
      textItalic: true,
      textUnderline: true,
      textAlign: "right",
      text: "Note",
    });
    expect(await armTool("local", set.id, "tool_text")).toBe(true);
    expect(store.ui.activeTool).toBe("text");
    expect(store.ui.style.color).toBe("#112233");
    expect(store.ui.style.fontSize).toBe(18);
    expect(armedPropertiesFor("text")).toMatchObject({
      rotation: 30,
      textBold: true,
      textItalic: true,
      textUnderline: true,
      textAlign: "right",
    });

    add("tool_cloud", "properties", {
      ...base,
      id: "item_cloud",
      kind: "cloud",
      points: [
        { x: 0, y: 0 },
        { x: 40, y: 0 },
        { x: 40, y: 30 },
      ],
      color: "#4cc9f0",
      fillColor: "#4cc9f0",
      opacity: 0.22,
      cloudRadius: 8,
    });
    expect(await armTool("local", set.id, "tool_cloud")).toBe(true);
    expect(store.ui.activeTool).toBe("cloud");
    expect(store.ui.cloudFill).toBe("blue");
    const cloud = createItemInStore(
      "cloud",
      [
        { x: 0, y: 0 },
        { x: 40, y: 0 },
        { x: 40, y: 30 },
      ],
      {},
      pageId,
    )!;
    const placedCloud = store
      .project!.layers.flatMap((layer) => layer.items)
      .find((entry) => entry.id === cloud.itemId)!;
    expect(placedCloud.fillColor).toBe("#4cc9f0");
    expect(placedCloud.opacity).toBe(0.22);
    expect(placedCloud.cloudRadius).toBe(8);

    add("tool_rail", "properties", {
      ...base,
      id: "item_rail",
      kind: "rail",
      rows: [{ id: "row_a", label: "P1", legend: "Pipe" }],
      rowSpacing: 12,
      showBadges: false,
      showLegend: false,
    });
    expect(await armTool("local", set.id, "tool_rail")).toBe(true);
    expect(store.ui.activeTool).toBe("rail");
    const rail = createItemInStore(
      "rail",
      [
        { x: 0, y: 0 },
        { x: 40, y: 0 },
      ],
      {},
      pageId,
    )!;
    const placedRail = store
      .project!.layers.flatMap((layer) => layer.items)
      .find((entry) => entry.id === rail.itemId)!;
    expect(placedRail.rows).toEqual([{ id: "row_a", label: "P1", legend: "Pipe" }]);
    expect(placedRail.rowSpacing).toBe(12);
    expect(placedRail.showBadges).toBe(false);
    expect(placedRail.showLegend).toBe(false);

    const symbolId = store.ui.symbolId;
    add("tool_symbol", "properties", {
      ...base,
      id: "item_symbol",
      kind: "symbol",
      points: [{ x: 0, y: 0 }],
      symbolId,
      symbolSize: 36,
      status: "approved",
      tag: "F1",
      rotation: 10,
    });
    expect(await armTool("local", set.id, "tool_symbol")).toBe(true);
    expect(store.ui.activeTool).toBe("symbol");
    const symbol = createItemInStore(
      "symbol",
      [{ x: 5, y: 5 }],
      { symbolId, status: store.ui.symbolStatus ?? undefined },
      pageId,
    )!;
    const placedSymbol = store
      .project!.layers.flatMap((layer) => layer.items)
      .find((entry) => entry.id === symbol.itemId)!;
    expect(placedSymbol.symbolId).toBe(symbolId);
    expect(placedSymbol.symbolSize).toBe(36);
    expect(placedSymbol.status).toBe("approved");
    expect(placedSymbol.tag).toBe("F1");
    expect(placedSymbol.rotation).toBe(10);
  });

  it("keeps measure, count, rail and custom cloud appearance on properties placement", async () => {
    const pageId = pageIdFor(1);
    const set = createdSet("local", { name: "Appearance" });
    const add = (id: string, item: MarkupItem) => {
      const built = buildToolFromItem(item, { id, name: id, mode: "properties", now: NOW })!;
      insertToolForHome("local", set.id, built);
    };
    const project = store.project!;
    const base = {
      pageId,
      points: [
        { x: 0, y: 0 },
        { x: 40, y: 20 },
      ],
      color: "#7a3b12",
      strokeWidth: 2,
      createdAt: NOW,
      updatedAt: NOW,
    } satisfies Partial<MarkupItem>;
    const itemById = (itemId: string) =>
      store.project!.layers.flatMap((layer) => layer.items).find((entry) => entry.id === itemId)!;

    add("tool_measure", {
      ...base,
      id: "item_measure",
      kind: "length",
      color: "#123456",
      strokeWidth: 3.25,
      lineStyle: "dashed",
      categoryId: project.categories[0].id,
      room: "A1",
    });
    expect(await armTool("local", set.id, "tool_measure")).toBe(true);
    expect(store.ui.activeTool).toBe("length");
    const measure = createItemInStore(
      "length",
      [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ],
      {},
      pageId,
    )!;
    expect(itemById(measure.itemId)).toMatchObject({
      color: "#123456",
      strokeWidth: 3.25,
      lineStyle: "dashed",
      room: "A1",
    });

    add("tool_count", {
      ...base,
      id: "item_count",
      kind: "count",
      points: [{ x: 0, y: 0 }],
      color: "#e30613",
      strokeWidth: 1.5,
      lineStyle: "dashed",
      categoryId: project.categories[0].id,
      room: "A1",
      countType: "door",
      countQuantity: 3,
    });
    expect(await armTool("local", set.id, "tool_count")).toBe(true);
    expect(store.ui.activeTool).toBe("count");
    const count = createItemInStore("count", [{ x: 5, y: 5 }], {}, pageId)!;
    expect(itemById(count.itemId)).toMatchObject({
      color: "#e30613",
      strokeWidth: 1.5,
      lineStyle: "dashed",
      countType: "door",
      countQuantity: 3,
    });

    add("tool_rail", {
      ...base,
      id: "item_rail",
      kind: "rail",
      color: "#2f9e44",
      strokeWidth: 1.2,
      rows: [{ id: "row_a", label: "P1", legend: "Pipe" }],
      rowSpacing: 12,
      showBadges: false,
      showLegend: false,
    });
    expect(await armTool("local", set.id, "tool_rail")).toBe(true);
    expect(store.ui.activeTool).toBe("rail");
    const rail = createItemInStore(
      "rail",
      [
        { x: 0, y: 0 },
        { x: 40, y: 0 },
      ],
      {},
      pageId,
    )!;
    expect(itemById(rail.itemId)).toMatchObject({
      color: "#2f9e44",
      strokeWidth: 1.2,
      rows: [{ id: "row_a", label: "P1", legend: "Pipe" }],
      rowSpacing: 12,
      showBadges: false,
      showLegend: false,
    });

    add("tool_cloud", {
      ...base,
      id: "item_cloud",
      kind: "cloud",
      points: [
        { x: 0, y: 0 },
        { x: 40, y: 0 },
        { x: 40, y: 30 },
      ],
      color: "#f2a93b",
      strokeWidth: 2.5,
      fillColor: "#7a3b12",
      opacity: 0.47,
      cloudRadius: 8,
    });
    expect(await armTool("local", set.id, "tool_cloud")).toBe(true);
    expect(store.ui.activeTool).toBe("cloud");
    expect(store.ui.cloudFill).toBe("none");
    const cloud = createItemInStore(
      "cloud",
      [
        { x: 0, y: 0 },
        { x: 40, y: 0 },
        { x: 40, y: 30 },
      ],
      {},
      pageId,
    )!;
    expect(itemById(cloud.itemId)).toMatchObject({
      color: "#f2a93b",
      strokeWidth: 2.5,
      fillColor: "#7a3b12",
      opacity: 0.47,
      cloudRadius: 8,
    });
  });

  it("resolves foreign category and count-type ids to project defaults for properties tools", async () => {
    const pageId = pageIdFor(1);
    const receiver = store.project!;
    const expectedCategory =
      receiver.categories.find(
        (category) => category.id === receiver.settings.quantity.defaultCategoryId,
      )?.id ?? receiver.categories[0].id;
    const set = createdSet("local", { name: "Imported" });
    const foreignTool = buildToolFromItem(
      {
        id: "item_foreign_count",
        pageId,
        kind: "count",
        points: [{ x: 0, y: 0 }],
        color: "#e30613",
        strokeWidth: 2,
        categoryId: "cat_from_other_project",
        countType: "type_from_other_project",
        room: "A1",
        countQuantity: 2,
        createdAt: NOW,
        updatedAt: NOW,
      },
      { id: "tool_foreign_count", name: "Foreign count", mode: "properties", now: NOW },
    )!;
    insertToolForHome("local", set.id, foreignTool);
    expect(await armTool("local", set.id, "tool_foreign_count")).toBe(true);
    expect(store.ui.activeTool).toBe("count");
    expect(store.ui.measureCategoryId).toBe(expectedCategory);
    expect(store.ui.measureCountType).toBe("other");
    const created = createItemInStore("count", [{ x: 5, y: 5 }], {}, pageId)!;
    const placed = store
      .project!.layers.flatMap((layer) => layer.items)
      .find((entry) => entry.id === created.itemId)!;
    expect(placed.categoryId).toBe(expectedCategory);
    expect(placed.countType).toBe("other");
    const errorCodes = validateProject(store.project!)
      .filter((issue) => issue.severity === "error")
      .map((issue) => issue.code);
    expect(errorCodes).not.toContain("missingItemCategory");
    expect(errorCodes).not.toContain("missingItemCountType");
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
