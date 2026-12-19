// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  applyImportedSets,
  assignToolsToGroupForHome,
  assignToolsToNewGroupForHome,
  copyGroupsWithNewIds,
  copySetPlan,
  copySetToHome,
  copyToolToSetForHome,
  copyToolsForHome,
  createGroupForHome,
  createSetForHome,
  deleteGroupForHome,
  duplicateSetForHome,
  flushLocalLibrary,
  getLocalToolSets,
  getProjectToolSets,
  groupNameTaken,
  initializeLocalLibrary,
  insertToolForHome,
  loadLocalToolSets,
  moveToolBetweenOwnSets,
  mutateLocalLibrary,
  orderedGroups,
  parseToolsFile,
  remapToolGroupIds,
  renameGroupForHome,
  reorderGroupForHome,
  resetLocalLibraryForTests,
  saveLocalToolSets,
  serializeToolsFile,
  toolSetForExport,
  transferToolsForHome,
  UNGROUPED_GROUP_FILTER,
  visibleGroupSections,
  visibleOrderedToolIds,
} from "../src/features/toolChest";
import {
  canDropManagerSource,
  canReorderGroup,
  canReorderSet,
  fileDropGroupId,
  groupReorderBeforeId,
  planToolDrop,
  setReorderBeforeId,
  type DropTarget as ManagerDropTarget,
  type ManagerDragSource,
} from "../src/features/toolChest/model/drag";
import { exampleRows } from "../src/features/toolChest/model/manager";
import {
  createManagerState,
  normalizeGroupFilter,
  selectAllVisible,
  updateToolSelection,
} from "../src/features/toolChest/model/manager";
import { validateProject } from "../src/model/integrity";
import { createProject, defaultDocument } from "../src/model/layers";
import type { Project, ToolChestTool, ToolSet } from "../src/model/types";
import { buildToolSetExports } from "../src/features/projectPackage/toolSets";
import { DEFAULT_PACKAGE_OPTIONS } from "../src/features/projectPackage/model";
import { TOOL_LIBRARY_DB_NAME } from "../src/features/toolChest/io/toolLibraryDb";
import { store } from "../src/state/store";
import { setLanguagePreference } from "../src/i18n";
import { withTestPageIds } from "./helpers/pages";

const NOW = "2026-01-01T00:00:00.000Z";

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
  input: { name: string; tools?: ToolChestTool[] },
): ToolSet {
  const set = createSetForHome(home, { name: input.name });
  if (!set) throw new Error("set creation failed");
  for (const entry of input.tools ?? []) insertToolForHome(home, set.id, entry);
  return (home === "project" ? getProjectToolSets() : getLocalToolSets()).find(
    (entry) => entry.id === set.id,
  )!;
}

beforeEach(async () => {
  localStorage.clear();
  await deleteToolLibraryDb();
  resetLocalLibraryForTests();
  await initializeLocalLibrary();
  store.closeProject();
  await setLanguagePreference("en");
  store.setProject(makeProject(), null);
});

afterEach(async () => {
  await flushLocalLibrary();
  await deleteToolLibraryDb();
  document.querySelectorAll(".dialog-layer").forEach((node) => node.remove());
  document.querySelectorAll(".popover").forEach((node) => node.remove());
  document.body.replaceChildren();
  localStorage.clear();
  resetLocalLibraryForTests();
  store.closeProject();
});

describe("pure subgroup model", () => {
  it("orders, renames, reorders and deletes groups while keeping tools in the set", () => {
    const set = makeSet("project", {
      name: "ISO 7010",
      tools: [tool("t_exit", "Exit"), tool("t_fire", "Extinguisher")],
    });
    const first = createGroupForHome("project", set.id, "Safe condition")!;
    const second = createGroupForHome("project", set.id, "Fire protection")!;
    const third = createGroupForHome("project", set.id, "Crescent variant")!;
    expect(first.order).toBe(0);
    expect(second.order).toBe(1);
    expect(orderedGroups(getProjectToolSets()[0].groups).map((group) => group.name)).toEqual([
      "Safe condition",
      "Fire protection",
      "Crescent variant",
    ]);
    expect(renameGroupForHome("project", set.id, second.id, "Fire safety")).toBe(true);
    expect(reorderGroupForHome("project", set.id, third.id, -2)).toBe(true);
    expect(orderedGroups(getProjectToolSets()[0].groups).map((group) => group.name)).toEqual([
      "Crescent variant",
      "Safe condition",
      "Fire safety",
    ]);
    expect(orderedGroups(getProjectToolSets()[0].groups).map((group) => group.order)).toEqual([
      0, 1, 2,
    ]);
    assignToolsToGroupForHome("project", set.id, ["t_exit", "t_fire"], third.id);
    expect(deleteGroupForHome("project", set.id, third.id)).toBe(true);
    const saved = getProjectToolSets()[0];
    expect(saved.groups?.map((group) => group.name)).toEqual(["Safe condition", "Fire safety"]);
    expect(saved.tools.map((entry) => entry.id)).toEqual(["t_exit", "t_fire"]);
    expect(saved.tools.every((entry) => entry.groupId === undefined)).toBe(true);
    expect(groupNameTaken("fire safety", saved.groups ?? [])).toBe(true);
    expect(groupNameTaken("fire safety", saved.groups ?? [], saved.groups![1].id)).toBe(false);
  });

  it("maps copied group ids, remaps known membership and preserves unknown references", () => {
    const source = makeSet("project", {
      name: "ISO 7010",
      tools: [
        tool("t_exit", "Exit", { groupId: "toolgroup_source" }),
        tool("t_unknown", "Unknown", { groupId: "group_missing" }),
      ],
    });
    const group = createGroupForHome("project", source.id, "Safe condition")!;
    const latest = getProjectToolSets()[0];
    latest.tools[0].groupId = group.id;
    const copied = copyGroupsWithNewIds(latest.groups, () => "toolgroup_new");
    expect(copied.groups[0].id).toBe("toolgroup_new");
    expect(copied.idMap.get(group.id)).toBe("toolgroup_new");
    const remapped = remapToolGroupIds(latest.tools, copied.idMap);
    expect(remapped[0].groupId).toBe("toolgroup_new");
    expect(remapped[1].groupId).toBe("group_missing");
    const plan = copySetPlan(latest, {
      fromStore: "project",
      newSetId: "set_copy",
      createId: (prefix) => `${prefix}_new`,
      now: NOW,
    });
    expect(plan.set.groups?.[0].id).toBe("toolgroup_new");
    expect(plan.set.tools[0].groupId).toBe("toolgroup_new");
    expect(plan.set.tools[1].groupId).toBe("group_missing");
    expect(plan.set.copiedFrom?.setId).toBe(latest.id);
  });

  it("keeps the pure example rows as structure metadata for the empty state", () => {
    expect(exampleRows()).toHaveLength(4);
    expect(exampleRows().every((row) => typeof row.key === "string")).toBe(true);
  });
});

describe("manager view rules", () => {
  it("filters, sorts and groups tools with search, type, favourites and subgroup filter", () => {
    const set = makeSet("project", {
      name: "ISO 7010",
      tools: [
        tool("t_exit", "Exit left", { favorite: true, tags: ["evac"] }),
        tool("t_fire", "Extinguisher", { type: "stamp", mode: "copy" }),
        tool("t_loose", "Loose note", { type: "text" }),
      ],
    });
    const group = createGroupForHome("project", set.id, "Safe condition")!;
    assignToolsToGroupForHome("project", set.id, ["t_exit", "t_fire"], group.id);
    const saved = getProjectToolSets()[0];
    const filters = {
      search: "",
      typeFilter: "all" as const,
      favouritesOnly: false,
      sort: "manual" as const,
      groupFilter: "all" as const,
    };
    let sections = visibleGroupSections(saved, filters);
    expect(sections.map((section) => section.id)).toEqual([group.id, UNGROUPED_GROUP_FILTER]);
    expect(sections[0].tools.map((entry) => entry.id)).toEqual(["t_exit", "t_fire"]);
    expect(sections[1].tools.map((entry) => entry.id)).toEqual(["t_loose"]);
    expect(normalizeGroupFilter(saved, "missing")).toBe("all");
    expect(normalizeGroupFilter(saved, UNGROUPED_GROUP_FILTER)).toBe(UNGROUPED_GROUP_FILTER);

    sections = visibleGroupSections(saved, { ...filters, groupFilter: group.id });
    expect(sections).toHaveLength(1);
    expect(sections[0].id).toBe(group.id);
    sections = visibleGroupSections(saved, { ...filters, groupFilter: UNGROUPED_GROUP_FILTER });
    expect(sections[0].tools.map((entry) => entry.id)).toEqual(["t_loose"]);

    sections = visibleGroupSections(saved, { ...filters, search: "evac" });
    expect(sections).toHaveLength(1);
    expect(sections[0].tools.map((entry) => entry.id)).toEqual(["t_exit"]);
    sections = visibleGroupSections(saved, { ...filters, favouritesOnly: true });
    expect(sections[0].tools.map((entry) => entry.id)).toEqual(["t_exit"]);
    sections = visibleGroupSections(saved, { ...filters, typeFilter: "stamp" });
    expect(sections[0].tools.map((entry) => entry.id)).toEqual(["t_fire"]);
    sections = visibleGroupSections(saved, { ...filters, sort: "name" });
    expect(sections[0].tools.map((entry) => entry.name)).toEqual(["Exit left", "Extinguisher"]);
    expect(visibleOrderedToolIds(saved, filters)).toEqual(["t_exit", "t_fire", "t_loose"]);
    // An empty subgroup stays visible so it can show its drop hint.
    const emptyGroup = createGroupForHome("project", saved.id, "Empty")!;
    const withEmpty = getProjectToolSets()[0];
    const emptySection = visibleGroupSections(withEmpty, {
      ...filters,
      groupFilter: emptyGroup.id,
    });
    expect(emptySection[0].tools).toEqual([]);
    expect(emptySection[0].id).toBe(emptyGroup.id);
  });

  it("computes checkbox selection, Shift ranges, lead row and select-all", () => {
    const visible = ["a", "b", "c", "d"];
    const state = createManagerState();
    let update = updateToolSelection(
      { selected: state.selectedToolIds, anchor: null, lead: null },
      visible,
      "b",
      { toggle: true },
    );
    expect([...update.selected]).toEqual(["b"]);
    expect(update.lead).toBe("b");
    update = updateToolSelection(update, visible, "d", { toggle: true, range: true });
    expect([...update.selected].sort()).toEqual(["b", "c", "d"]);
    expect(update.lead).toBe("d");
    update = updateToolSelection(update, visible, "b", { toggle: true });
    expect([...update.selected].sort()).toEqual(["c", "d"]);
    expect(update.lead).toBe("d");
    const all = selectAllVisible(visible, true);
    expect([...all.selected]).toEqual(visible);
    expect(all.lead).toBe("a");
    expect([...selectAllVisible(visible, false).selected]).toEqual([]);
  });
});

describe("drag and drop rules", () => {
  const source: ManagerDragSource = {
    kind: "tools",
    fromHome: "project",
    fromSetId: "set_a",
    toolIds: ["t_a"],
  };

  it("plans same-home moves and cross-home independent copies with target subgroup/before", () => {
    const moveTarget: ManagerDropTarget = {
      kind: "tool",
      home: "project",
      setId: "set_b",
      groupId: "g_b",
      beforeToolId: "t_target",
    };
    expect(planToolDrop(source, moveTarget)).toEqual({
      action: "move",
      toHome: "project",
      toSetId: "set_b",
      groupId: "g_b",
      beforeToolId: "t_target",
    });
    const copyTarget: ManagerDropTarget = {
      kind: "group",
      home: "local",
      setId: "set_local",
      groupId: "g_local",
    };
    expect(planToolDrop(source, copyTarget)).toEqual({
      action: "copy",
      toHome: "local",
      toSetId: "set_local",
      groupId: "g_local",
      beforeToolId: null,
    });
    expect(
      canDropManagerSource(source, {
        kind: "surface",
        home: "project",
        setId: "set_a",
        groupId: null,
      }),
    ).toBe(false);
    expect(
      canDropManagerSource(source, {
        kind: "tool",
        home: "project",
        setId: "set_a",
        groupId: null,
        beforeToolId: "t_a",
      }),
    ).toBe(false);
  });

  it("resolves file drop subgroups, set/group reorder and rejects cross-home set reorder", () => {
    const surface: ManagerDropTarget = {
      kind: "surface",
      home: "project",
      setId: "set_a",
      groupId: null,
    };
    expect(fileDropGroupId(surface, "g_active")).toBe("g_active");
    expect(fileDropGroupId(surface, UNGROUPED_GROUP_FILTER)).toBeNull();
    expect(
      fileDropGroupId(
        { kind: "group", home: "project", setId: "set_a", groupId: "g_row" },
        "g_active",
      ),
    ).toBe("g_row");
    expect(setReorderBeforeId("a", "c", ["a", "b", "c", "d"], false)).toBe("c");
    expect(setReorderBeforeId("a", "c", ["a", "b", "c", "d"], true)).toBe("d");
    expect(setReorderBeforeId("a", "d", ["a", "b", "c", "d"], true)).toBeNull();
    expect(groupReorderBeforeId("g1", "g3", ["g1", "g2", "g3"], false)).toBe("g3");
    expect(groupReorderBeforeId("g1", "g2", ["g1", "g2", "g3"], true)).toBe("g3");
    const setSource: ManagerDragSource = { kind: "set", home: "project", setId: "set_a" };
    expect(
      canReorderSet(setSource, { kind: "set", home: "project", setId: "set_b", groupId: null }),
    ).toBe(true);
    expect(
      canReorderSet(setSource, { kind: "set", home: "local", setId: "set_b", groupId: null }),
    ).toBe(false);
    expect(
      canReorderSet(setSource, { kind: "group", home: "project", setId: "set_b", groupId: "g" }),
    ).toBe(false);
    const groupSource: ManagerDragSource = {
      kind: "group",
      home: "project",
      setId: "set_a",
      groupId: "g1",
    };
    expect(
      canReorderGroup(groupSource, {
        kind: "group",
        home: "project",
        setId: "set_a",
        groupId: "g2",
      }),
    ).toBe(true);
    expect(
      canReorderGroup(groupSource, {
        kind: "group",
        home: "project",
        setId: "set_a",
        groupId: "g1",
      }),
    ).toBe(false);
  });
});

describe("subgroup controller, copies and persistence", () => {
  it("is one project undo step for bulk subgroup changes and writes local outside project history", () => {
    const projectSet = makeSet("project", {
      name: "Project set",
      tools: [tool("t_a", "A"), tool("t_b", "B")],
    });
    const group = createGroupForHome("project", projectSet.id, "Group")!;
    const before = getProjectToolSets();
    expect(assignToolsToGroupForHome("project", projectSet.id, ["t_a", "t_b"], group.id)).toBe(
      true,
    );
    expect(getProjectToolSets()[0].tools.map((entry) => entry.groupId)).toEqual([
      group.id,
      group.id,
    ]);
    store.undo();
    expect(getProjectToolSets()).toEqual(before);

    const localSet = makeSet("local", { name: "Local set", tools: [tool("l_a", "Local A")] });
    const localGroup = createGroupForHome("local", localSet.id, "Local group")!;
    const projectBefore = JSON.stringify(getProjectToolSets());
    expect(assignToolsToGroupForHome("local", localSet.id, ["l_a"], localGroup.id)).toBe(true);
    expect(getLocalToolSets()[0].tools[0].groupId).toBe(localGroup.id);
    expect(JSON.stringify(getProjectToolSets())).toBe(projectBefore);
  });

  it("creates a new subgroup and assigns tools in one undo step", () => {
    const set = makeSet("project", { name: "Project set", tools: [tool("t_a", "A")] });
    const before = getProjectToolSets();
    const group = assignToolsToNewGroupForHome("project", set.id, "New group", ["t_a"])!;
    expect(group.name).toBe("New group");
    const saved = getProjectToolSets()[0];
    expect(saved.groups?.[0].id).toBe(group.id);
    expect(saved.tools[0].groupId).toBe(group.id);
    store.undo();
    expect(getProjectToolSets()).toEqual(before);
  });

  it("copies across homes with fresh ids, conflict suffixes and skips template references", () => {
    const projectSet = makeSet("project", {
      name: "Project set",
      tools: [
        tool("t_a", "Alpha"),
        {
          id: "t_ref",
          name: "Template",
          type: "templateRef",
          mode: "apply",
          templateRef: { owner: "project", templateId: "tmpl" },
          tags: [],
          favorite: false,
          createdAt: NOW,
          updatedAt: NOW,
        },
      ],
    });
    const localSet = makeSet("local", { name: "Local set", tools: [tool("l_a", "Alpha")] });
    const result = copyToolsForHome({
      fromHome: "project",
      fromSetId: projectSet.id,
      toolIds: ["t_a", "t_ref"],
      toHome: "local",
      toSetId: localSet.id,
      groupId: null,
    });
    expect(result).toEqual({ moved: 0, copied: 1, skipped: 1 });
    const local = getLocalToolSets().find((entry) => entry.id === localSet.id)!;
    expect(local.tools.map((entry) => entry.name)).toEqual(["Alpha", "Alpha (2)"]);
    expect(local.tools[1].id).not.toBe("t_a");
    const project = getProjectToolSets().find((entry) => entry.id === projectSet.id)!;
    expect(project.tools.map((entry) => entry.id)).toEqual(["t_a", "t_ref"]);

    // A move request cross-home behaves as an independent copy too.
    const moved = transferToolsForHome({
      fromHome: "project",
      fromSetId: projectSet.id,
      toolIds: ["t_a"],
      toHome: "local",
      toSetId: localSet.id,
      groupId: null,
    });
    expect(moved).toEqual({ moved: 0, copied: 1 });
    expect(getProjectToolSets().find((entry) => entry.id === projectSet.id)!.tools).toHaveLength(2);
  });

  it("preserves groups through duplicate, cross-home copy, import and tools-file exchange", async () => {
    const set = makeSet("project", {
      name: "ISO 7010",
      tools: [tool("t_exit", "Exit"), tool("t_fire", "Extinguisher")],
    });
    const group = createGroupForHome("project", set.id, "Safe condition")!;
    assignToolsToGroupForHome("project", set.id, ["t_exit"], group.id);
    const source = getProjectToolSets().find((entry) => entry.id === set.id)!;

    const duplicate = duplicateSetForHome("project", set.id)!;
    expect(duplicate.groups?.[0].id).not.toBe(source.groups![0].id);
    expect(duplicate.tools.find((entry) => entry.name === "Exit")?.groupId).toBe(
      duplicate.groups?.[0].id,
    );
    const copy = copySetToHome({ fromHome: "project", setId: set.id, toHome: "local" })!;
    expect(copy.groups?.[0].name).toBe("Safe condition");
    expect(copy.tools.find((entry) => entry.name === "Exit")?.groupId).toBe(copy.groups![0].id);

    const exported = await serializeToolsFile([source], {
      exportedWith: "test",
      exportedAt: NOW,
      sourceHome: "project",
    });
    expect(exported).toContain('"groups"');
    const parsed = await parseToolsFile(exported);
    expect(parsed?.checksumOk).toBe(true);
    expect(parsed?.file.sets[0].groups?.[0].name).toBe("Safe condition");
    expect(parsed?.file.sets[0].tools[0].groupId).toBe(group.id);

    // Import into a fresh local home keeps the groups under new ids.
    const imported = applyImportedSets("local", parsed!.file.sets, "copy", NOW, "project");
    expect(imported[0].groups?.[0].name).toBe("Safe condition");
    expect(imported[0].tools[0].groupId).toBe(imported[0].groups?.[0].id);

    // A malformed subgroup declaration rejects the tools file clearly.
    const malformed = JSON.parse(exported) as {
      sets: Array<{ groups: Array<Record<string, unknown>> }>;
    };
    malformed.sets[0].groups[0].id = "";
    expect(await parseToolsFile(JSON.stringify(malformed))).toBeNull();
    const dangling = JSON.parse(exported) as {
      sets: Array<{ tools: Array<Record<string, unknown>> }>;
    };
    dangling.sets[0].tools[0].groupId = "group_missing";
    expect(await parseToolsFile(JSON.stringify(dangling))).toBeNull();
  });

  it("keeps groups in local library persistence, legacy fallback and package opt-in", async () => {
    const storage = new Map<string, string>();
    const legacy = {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    };
    const rawLegacy = [
      {
        id: "legacy_set",
        name: "Legacy grouped",
        icon: "toolbox",
        tags: [],
        favorite: false,
        order: 0,
        revision: 1,
        updatedAt: NOW,
        groups: [{ id: "g_legacy", name: "Safe condition", order: 0 }],
        tools: [tool("t_legacy", "Exit", { groupId: "g_legacy" })],
      },
    ];
    legacy.setItem("gridscalr.toolChest.v1", JSON.stringify(rawLegacy));
    const loadedLegacy = loadLocalToolSets(legacy);
    expect(loadedLegacy[0].groups?.[0].id).toBe("g_legacy");
    expect(loadedLegacy[0].tools[0].groupId).toBe("g_legacy");
    expect(saveLocalToolSets(loadedLegacy, legacy)).toEqual({ ok: true });
    expect(loadLocalToolSets(legacy)[0].groups?.[0].name).toBe("Safe condition");

    // IndexedDB computer library persistence (fake-indexeddb) keeps groups.
    await deleteToolLibraryDb();
    resetLocalLibraryForTests();
    await initializeLocalLibrary();
    const localSet = makeSet("local", { name: "Local set", tools: [tool("t_local", "Local")] });
    const localGroup = createGroupForHome("local", localSet.id, "Local group")!;
    assignToolsToGroupForHome("local", localSet.id, ["t_local"], localGroup.id);
    expect(await flushLocalLibrary()).toEqual({ ok: true });
    resetLocalLibraryForTests();
    await initializeLocalLibrary();
    const reloaded = getLocalToolSets().find((entry) => entry.id === localSet.id)!;
    expect(reloaded.groups?.[0].name).toBe("Local group");
    expect(reloaded.tools[0].groupId).toBe(localGroup.id);

    // Package local opt-in stays off by default and carries groups when ticked.
    expect(await buildToolSetExports(DEFAULT_PACKAGE_OPTIONS)).toEqual([]);
    const exports = await buildToolSetExports({
      ...DEFAULT_PACKAGE_OPTIONS,
      includeLocalToolSets: true,
      localToolSetIds: [localSet.id],
    });
    expect(exports).toHaveLength(1);
    const text = new TextDecoder().decode(
      Uint8Array.from(atob(exports[0].dataBase64), (char) => char.charCodeAt(0)),
    );
    const parsed = await parseToolsFile(text);
    expect(parsed?.file.sets[0].groups?.[0].name).toBe("Local group");
    expect(parsed?.file.sets[0].tools[0].groupId).toBe(parsed?.file.sets[0].groups?.[0].id);
    const summary = toolSetForExport(reloaded);
    expect(summary.set.groups).toHaveLength(1);
  });

  it("moves a selected batch within a project home as one undo step and local moves outside project history", () => {
    const source = makeSet("project", {
      name: "Source set",
      tools: [tool("t_a", "A"), tool("t_b", "B"), tool("t_c", "C")],
    });
    const target = makeSet("project", { name: "Target set" });
    const before = getProjectToolSets();
    const outcome = transferToolsForHome({
      fromHome: "project",
      fromSetId: source.id,
      toolIds: ["t_a", "t_b"],
      toHome: "project",
      toSetId: target.id,
      groupId: null,
    });
    expect(outcome).toEqual({ moved: 2, copied: 0 });
    expect(
      getProjectToolSets()
        .find((set) => set.id === target.id)
        ?.tools.map((t) => t.id),
    ).toEqual(["t_a", "t_b"]);
    expect(
      getProjectToolSets()
        .find((set) => set.id === source.id)
        ?.tools.map((t) => t.id),
    ).toEqual(["t_c"]);
    store.undo();
    expect(getProjectToolSets()).toEqual(before);

    const localFrom = makeSet("local", { name: "Local from", tools: [tool("l_a", "A")] });
    const localTo = makeSet("local", { name: "Local to" });
    const projectBefore = JSON.stringify(getProjectToolSets());
    const movedLocal = transferToolsForHome({
      fromHome: "local",
      fromSetId: localFrom.id,
      toolIds: ["l_a"],
      toHome: "local",
      toSetId: localTo.id,
      groupId: null,
    });
    expect(movedLocal).toEqual({ moved: 1, copied: 0 });
    expect(
      getLocalToolSets()
        .find((set) => set.id === localTo.id)
        ?.tools.map((t) => t.id),
    ).toEqual(["l_a"]);
    expect(JSON.stringify(getProjectToolSets())).toBe(projectBefore);
  });

  it("clears set-local group membership on every cross-set move and copy path", () => {
    const source = makeSet("project", {
      name: "Source set",
      tools: [
        tool("t_move", "Moved"),
        tool("t_copy", "Copied"),
        tool("t_transfer", "Transferred"),
        tool("t_duplicate", "Copied by transfer"),
      ],
    });
    const sourceGroup = createGroupForHome("project", source.id, "Source group")!;
    assignToolsToGroupForHome(
      "project",
      source.id,
      ["t_move", "t_copy", "t_transfer", "t_duplicate"],
      sourceGroup.id,
    );
    const target = makeSet("project", { name: "Target set", tools: [] });
    createGroupForHome("project", target.id, "Target group");
    expect(moveToolBetweenOwnSets("project", source.id, target.id, "t_move")).toBe(true);
    expect(copyToolToSetForHome("project", source.id, "t_copy", target.id)).toBe(true);
    expect(
      transferToolsForHome({
        fromHome: "project",
        fromSetId: source.id,
        toolIds: ["t_transfer"],
        toHome: "project",
        toSetId: target.id,
        groupId: null,
      }),
    ).toEqual({ moved: 1, copied: 0 });
    expect(
      copyToolsForHome({
        fromHome: "project",
        fromSetId: source.id,
        toolIds: ["t_duplicate"],
        toHome: "project",
        toSetId: target.id,
        groupId: null,
      }),
    ).toEqual({ moved: 0, copied: 1 });
    const targetAfter = getProjectToolSets().find((set) => set.id === target.id)!;
    expect(targetAfter.tools.map((entry) => entry.name).sort()).toEqual([
      "Copied",
      "Copied by transfer",
      "Moved",
      "Transferred",
    ]);
    expect(targetAfter.tools.every((entry) => entry.groupId === undefined)).toBe(true);
    expect(targetAfter.groups?.map((group) => group.name)).toEqual(["Target group"]);
    const issues = validateProject(store.project!);
    expect(issues.filter((issue) => issue.severity === "error")).toEqual([]);
    expect(issues.some((issue) => issue.code === "toolGroupCrossSet")).toBe(false);
    const ungrouped = visibleGroupSections(targetAfter, {
      search: "",
      typeFilter: "all",
      favouritesOnly: false,
      sort: "manual",
      groupFilter: UNGROUPED_GROUP_FILTER,
    });
    expect(ungrouped.map((section) => section.id)).toEqual([UNGROUPED_GROUP_FILTER]);
    expect(ungrouped[0].tools.map((entry) => entry.name).sort()).toEqual([
      "Copied",
      "Copied by transfer",
      "Moved",
      "Transferred",
    ]);

    // The local library paths clear membership the same way.
    const localSource = makeSet("local", {
      name: "Local source",
      tools: [tool("l_move", "Local moved"), tool("l_copy", "Local copied")],
    });
    const localGroup = createGroupForHome("local", localSource.id, "Local group")!;
    assignToolsToGroupForHome("local", localSource.id, ["l_move", "l_copy"], localGroup.id);
    const localTarget = makeSet("local", { name: "Local target", tools: [] });
    createGroupForHome("local", localTarget.id, "Other local group");
    expect(moveToolBetweenOwnSets("local", localSource.id, localTarget.id, "l_move")).toBe(true);
    expect(copyToolToSetForHome("local", localSource.id, "l_copy", localTarget.id)).toBe(true);
    const localAfter = getLocalToolSets().find((set) => set.id === localTarget.id)!;
    expect(localAfter.tools).toHaveLength(2);
    expect(localAfter.tools.every((entry) => entry.groupId === undefined)).toBe(true);
  });

  it("resolves tool name conflicts with create copy, replace and skip without mutating copy sources", () => {
    const source = makeSet("project", {
      name: "Source",
      tools: [
        tool("t_alpha", "Alpha", { tags: ["new"] }),
        tool("t_beta", "Beta"),
        tool("t_gamma", "Gamma"),
      ],
    });
    const target = makeSet("local", {
      name: "Target",
      tools: [tool("l_old", "alpha", { tags: ["old"] })],
    });
    const sourceBefore = structuredClone(getProjectToolSets());

    const skipped = copyToolsForHome({
      fromHome: "project",
      fromSetId: source.id,
      toolIds: ["t_alpha", "t_beta"],
      toHome: "local",
      toSetId: target.id,
      groupId: null,
      conflictChoice: "skip",
    });
    expect(skipped).toEqual({ moved: 0, copied: 1, conflictsSkipped: 1 });
    let local = getLocalToolSets().find((set) => set.id === target.id)!;
    expect(local.tools.map((entry) => entry.name)).toEqual(["alpha", "Beta"]);
    expect(local.tools[0].tags).toEqual(["old"]);

    const replaced = copyToolsForHome({
      fromHome: "project",
      fromSetId: source.id,
      toolIds: ["t_alpha"],
      toHome: "local",
      toSetId: target.id,
      groupId: null,
      conflictChoice: "replace",
    });
    expect(replaced).toEqual({ moved: 0, copied: 1 });
    local = getLocalToolSets().find((set) => set.id === target.id)!;
    expect(local.tools.map((entry) => entry.name)).toEqual(["alpha", "Beta"]);
    expect(local.tools[0]).toMatchObject({ id: "l_old", name: "alpha", tags: ["new"] });

    const copied = copyToolsForHome({
      fromHome: "project",
      fromSetId: source.id,
      toolIds: ["t_alpha"],
      toHome: "local",
      toSetId: target.id,
      groupId: null,
      conflictChoice: "copy",
    });
    expect(copied).toEqual({ moved: 0, copied: 1 });
    local = getLocalToolSets().find((set) => set.id === target.id)!;
    expect(local.tools.map((entry) => entry.name)).toEqual(["alpha", "Beta", "Alpha (2)"]);
    expect(getProjectToolSets()).toEqual(sourceBefore);

    const skipMoveTarget = makeSet("project", {
      name: "Skip move target",
      tools: [tool("t_old_alpha", "Alpha")],
    });
    const moveSkipped = transferToolsForHome({
      fromHome: "project",
      fromSetId: source.id,
      toolIds: ["t_alpha"],
      toHome: "project",
      toSetId: skipMoveTarget.id,
      groupId: null,
      conflictChoice: "skip",
    });
    expect(moveSkipped).toEqual({ moved: 0, copied: 0, conflictsSkipped: 1 });
    expect(
      getProjectToolSets()
        .find((set) => set.id === skipMoveTarget.id)
        ?.tools.map((entry) => entry.id),
    ).toEqual(["t_old_alpha"]);
    expect(
      getProjectToolSets()
        .find((set) => set.id === source.id)
        ?.tools.map((entry) => entry.id),
    ).toEqual(["t_alpha", "t_beta", "t_gamma"]);

    const moveTarget = makeSet("project", {
      name: "Move target",
      tools: [tool("t_old_beta", "Beta", { tags: ["old"] }), tool("t_old_gamma", "Gamma")],
    });
    const moveReplaced = transferToolsForHome({
      fromHome: "project",
      fromSetId: source.id,
      toolIds: ["t_beta"],
      toHome: "project",
      toSetId: moveTarget.id,
      groupId: null,
      conflictChoice: "replace",
    });
    expect(moveReplaced).toEqual({ moved: 1, copied: 0 });
    let movedInto = getProjectToolSets().find((set) => set.id === moveTarget.id)!;
    expect(movedInto.tools.map((entry) => entry.name)).toEqual(["Beta", "Gamma"]);
    expect(movedInto.tools[0].id).toBe("t_beta");
    const moveCopied = transferToolsForHome({
      fromHome: "project",
      fromSetId: source.id,
      toolIds: ["t_gamma"],
      toHome: "project",
      toSetId: moveTarget.id,
      groupId: null,
      conflictChoice: "copy",
    });
    expect(moveCopied).toEqual({ moved: 1, copied: 0 });
    movedInto = getProjectToolSets().find((set) => set.id === moveTarget.id)!;
    expect(movedInto.tools.map((entry) => entry.name)).toEqual(["Beta", "Gamma", "Gamma (2)"]);
    expect(
      getProjectToolSets()
        .find((set) => set.id === source.id)
        ?.tools.map((entry) => entry.id),
    ).toEqual(["t_alpha"]);
  });

  it("preserves group membership in local mutation through the repository port", async () => {
    await deleteToolLibraryDb();
    resetLocalLibraryForTests();
    await initializeLocalLibrary();
    const set = makeSet("local", { name: "Mutated", tools: [tool("t_a", "A")] });
    const group = createGroupForHome("local", set.id, "Group")!;
    assignToolsToGroupForHome("local", set.id, ["t_a"], group.id);
    const current = getLocalToolSets();
    expect(current[0].groups?.[0].name).toBe("Group");
    expect(mutateLocalLibrary({ sets: current.map((entry) => ({ ...entry })) })).toEqual({
      ok: true,
    });
    expect(getLocalToolSets()[0].tools[0].groupId).toBe(group.id);
  });
});

async function deleteToolLibraryDb(): Promise<void> {
  await new Promise<void>((resolve) => {
    const request = indexedDB.deleteDatabase(TOOL_LIBRARY_DB_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
    request.onblocked = () => resolve();
  });
}
