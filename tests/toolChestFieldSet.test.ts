// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  applyFieldSetToolToProject,
  applyImportedSets,
  buildFieldSetTool,
  buildFieldSetToolSnapshot,
  contentResourceFromBytes,
  copySetToHome,
  createSetForHome,
  executeFieldSetToolApply,
  fieldSetToolApplyBlocked,
  flushLocalLibrary,
  getLocalToolSets,
  getProjectToolSets,
  initializeLocalLibrary,
  insertToolForHome,
  parseToolsFile,
  previewFieldSetToolApply,
  resetLocalLibraryForTests,
  saveFieldSetTool,
  serializeToolsFile,
  updateToolForHome,
  validateFieldSetToolSnapshot,
  visibleFieldSetToolConflicts,
} from "../src/features/toolChest";
import { TOOL_LIBRARY_DB_NAME } from "../src/features/toolChest/io/toolLibraryDb";
import { applyPlan } from "../src/features/takeoffTemplates";
import { DEFAULT_PACKAGE_OPTIONS } from "../src/features/projectPackage/model";
import { buildToolSetExports, localToolSetOptions } from "../src/features/projectPackage/toolSets";
import { base64ToBytes } from "../src/io/base64";
import { addItem, createProject, defaultDocument, layersForKind } from "../src/model/layers";
import { FIELD_KEY_MAX_LENGTH, FIELD_KEY_PATTERN } from "../src/model/fields";
import type {
  MarkupItem,
  Project,
  Space,
  TakeoffTemplate,
  ToolChestTool,
  ToolFieldSetSnapshot,
} from "../src/model/types";
import { validateProject } from "../src/model/integrity";
import { fieldApplyConflictKey } from "../src/model/fieldApplyTypes";
import { store } from "../src/state/store";
import { setLanguagePreference } from "../src/i18n";
import { closeAllDialogs } from "../src/ui/dialogs";
import { pageIdFor, withTestPageIds } from "./helpers/pages";

const NOW = "2026-01-01T00:00:00.000Z";
const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 4, 5, 6, 7]);

function deleteToolLibraryDb(): Promise<void> {
  return new Promise((resolve) => {
    const request = indexedDB.deleteDatabase(TOOL_LIBRARY_DB_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
    request.onblocked = () => resolve();
  });
}

function makeProject(): Project {
  const project = withTestPageIds(createProject(defaultDocument("Plan.pdf", 1)));
  const category = project.categories[0];
  const countType = project.countTypes[0];
  project.fieldDefinitions = [
    {
      id: "field_fire",
      key: "fire_class",
      label: "Fire class",
      type: "enum",
      scope: "measurement",
      options: [
        { id: "EI30", label: "EI 30" },
        { id: "EI60", label: "EI 60" },
      ],
      defaultValue: "EI30",
      description: "Fire rating",
      appliesTo: { itemKinds: ["area"], categoryIds: [category.id] },
      order: 0,
    },
    {
      id: "field_condition",
      key: "condition",
      label: "Condition",
      type: "number",
      scope: "measurement",
      defaultValue: 3,
      validation: { min: 1, max: 5 },
      order: 1,
      appliesTo: { countTypes: [countType.id] },
    },
    {
      id: "field_space_note",
      key: "space_note",
      label: "Space note",
      type: "text",
      scope: "space",
      order: 0,
    },
  ];
  project.fieldSets = [
    {
      id: "fset_fire",
      name: "Fire",
      scope: "measurement",
      fieldIds: ["field_fire", "field_condition"],
      description: "Fire checks",
    },
  ];
  const layer = layersForKind(project, "measure")[0];
  const item: MarkupItem = {
    id: "item_fire_area",
    pageId: pageIdFor(1),
    kind: "area",
    points: [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
    ],
    color: "#e30613",
    strokeWidth: 2,
    categoryId: category.id,
    custom: { field_fire: "EI60", field_condition: 5 },
    createdAt: NOW,
    updatedAt: NOW,
  };
  addItem(project, layer.id, item);
  const space: Space = {
    id: "space_room",
    kind: "room",
    name: "Room 1",
    areaMode: "measured",
    custom: { field_space_note: "Keep" },
    createdAt: NOW,
    updatedAt: NOW,
  };
  project.spaces.push(space);
  return project;
}

function sequentialIds() {
  let next = 0;
  return (prefix: string) => `${prefix}_new${++next}`;
}

function toolFromProject(project: Project, id = "tool_fire") {
  const snapshot = buildFieldSetToolSnapshot(project, "fset_fire");
  expect(snapshot).not.toBeNull();
  return {
    snapshot: snapshot!,
    tool: buildFieldSetTool(snapshot!, { id, name: "Fire tool", now: NOW })!,
  };
}

function seededItem(project: Project): MarkupItem {
  const item = project.layers
    .flatMap((layer) => layer.items)
    .find((entry) => entry.id === "item_fire_area");
  if (!item) throw new Error("missing seeded item");
  return item;
}

beforeEach(async () => {
  localStorage.clear();
  store.closeProject();
  closeAllDialogs();
  document.body.replaceChildren();
  await setLanguagePreference("en");
  await deleteToolLibraryDb();
  resetLocalLibraryForTests();
  await initializeLocalLibrary();
});

afterEach(async () => {
  closeAllDialogs();
  await flushLocalLibrary().catch(() => undefined);
  await deleteToolLibraryDb();
  localStorage.clear();
  resetLocalLibraryForTests();
  store.closeProject();
});

describe("field-set snapshot build and validation", () => {
  it("copies the field set, member definitions, options, applies-to and defaults by value", () => {
    const project = makeProject();
    const snapshot = buildFieldSetToolSnapshot(project, "fset_fire")!;
    expect(snapshot.version).toBe(1);
    expect(snapshot.name).toBe("Fire");
    expect(snapshot.fieldDefinitions.map((field) => field.id)).toEqual([
      "field_fire",
      "field_condition",
    ]);
    expect(snapshot.fieldDefinitions[0].options?.[0].label).toBe("EI 30");
    expect(snapshot.fieldDefinitions[0].appliesTo?.categoryIds).toEqual([project.categories[0].id]);
    expect(snapshot.fieldSets).toEqual([
      expect.objectContaining({
        id: "fset_fire",
        name: "Fire",
        fieldIds: ["field_fire", "field_condition"],
      }),
    ]);
    expect(snapshot.defaults).toEqual({ field_fire: "EI30", field_condition: 3 });

    snapshot.fieldDefinitions[0].options![0].label = "Mutated";
    snapshot.fieldDefinitions[0].appliesTo!.categoryIds!.push("cat_mutated");
    snapshot.fieldSets[0].fieldIds.push("field_extra");
    snapshot.defaults.field_fire = "EI60";
    expect(project.fieldDefinitions[0].options![0].label).toBe("EI 30");
    expect(project.fieldDefinitions[0].appliesTo?.categoryIds).toEqual([project.categories[0].id]);
    expect(project.fieldSets[0].fieldIds).toEqual(["field_fire", "field_condition"]);
    expect(project.fieldDefinitions[0].defaultValue).toBe("EI30");

    project.fieldDefinitions[0].options![1].label = "Changed later";
    project.fieldDefinitions[1].defaultValue = 9;
    project.fieldSets[0].name = "Changed set";
    expect(snapshot.fieldDefinitions[0].options![1].label).toBe("EI 60");
    expect(snapshot.fieldDefinitions[1].defaultValue).toBe(3);
    expect(snapshot.fieldSets[0].name).toBe("Fire");
  });

  it("returns null for a missing or empty field set and omits unrelated fields", () => {
    const project = makeProject();
    project.fieldSets.push({ id: "fset_empty", name: "Empty", scope: "measurement", fieldIds: [] });
    expect(buildFieldSetToolSnapshot(project, "fset_missing")).toBeNull();
    expect(buildFieldSetToolSnapshot(project, "fset_empty")).toBeNull();
    const snapshot = buildFieldSetToolSnapshot(project, "fset_fire")!;
    expect(snapshot.fieldDefinitions.map((field) => field.id)).not.toContain("field_space_note");
  });

  it("validates the schema 31 shape and rejects malformed, duplicate and dangling snapshots", () => {
    const project = makeProject();
    const snapshot = buildFieldSetToolSnapshot(project, "fset_fire")!;
    expect(validateFieldSetToolSnapshot(snapshot)).toEqual([]);

    expect(validateFieldSetToolSnapshot({ ...snapshot, version: 2 })).toContain(
      "invalidSnapshotShape",
    );
    expect(validateFieldSetToolSnapshot({ ...snapshot, name: " " })).toContain(
      "invalidSnapshotShape",
    );
    expect(
      validateFieldSetToolSnapshot({
        ...snapshot,
        fieldDefinitions: [
          snapshot.fieldDefinitions[0],
          { ...snapshot.fieldDefinitions[0], id: "field_dup" },
        ],
      }),
    ).toContain("invalidSnapshotFields");
    expect(
      validateFieldSetToolSnapshot({
        ...snapshot,
        fieldDefinitions: [{ ...snapshot.fieldDefinitions[0], options: [] }],
      }),
    ).toContain("invalidSnapshotFields");
    expect(
      validateFieldSetToolSnapshot({
        ...snapshot,
        fieldDefinitions: [{ ...snapshot.fieldDefinitions[1], defaultValue: 99 }],
      }),
    ).toContain("invalidSnapshotFields");
    expect(
      validateFieldSetToolSnapshot({
        ...snapshot,
        fieldSets: [{ ...snapshot.fieldSets[0], fieldIds: ["field_missing"] }],
      }),
    ).toContain("invalidSnapshotSets");
    expect(
      validateFieldSetToolSnapshot({
        ...snapshot,
        fieldSets: [{ ...snapshot.fieldSets[0], scope: "space" }],
      }),
    ).toContain("invalidSnapshotSets");
    expect(
      validateFieldSetToolSnapshot({
        ...snapshot,
        defaults: { field_fire: "EI30", field_missing: "x" },
      }),
    ).toContain("invalidSnapshotDefaults");
    expect(
      validateFieldSetToolSnapshot({
        ...snapshot,
        defaults: { field_fire: "NOT_AN_OPTION" },
      }),
    ).toContain("invalidSnapshotDefaults");
    expect(validateFieldSetToolSnapshot(undefined)).toEqual(["invalidSnapshotShape"]);
  });
});

describe("saving field-set tools across homes", () => {
  it("saves from the project field set as one undo step without mutating fields", async () => {
    const project = makeProject();
    store.setProject(project, null);
    store.clearHistory();
    const beforeFields = structuredClone(project.fieldDefinitions);
    const beforeSets = structuredClone(project.fieldSets);
    const saved = await saveFieldSetTool({
      fieldSetId: "fset_fire",
      name: "Fire tool",
      homes: ["project"],
      setIds: {},
      newSetName: "Site tools",
    });
    expect(saved?.project).toBeTruthy();
    expect(store.project!.fieldDefinitions).toEqual(beforeFields);
    expect(store.project!.fieldSets).toEqual(beforeSets);
    const set = getProjectToolSets().find((entry) => entry.name === "Site tools")!;
    expect(set.tools).toHaveLength(1);
    const tool = set.tools[0];
    expect(tool).toMatchObject({ name: "Fire tool", type: "fieldSet", mode: "apply" });
    expect(tool.payload?.fieldSet).toEqual(buildFieldSetToolSnapshot(project, "fset_fire"));
    expect(validateProject(store.project!).map((issue) => issue.code)).not.toContain(
      "invalidToolFieldSet",
    );
    expect(store.canUndo).toBe(true);
    store.undo();
    expect(store.project!.fieldDefinitions).toEqual(beforeFields);
    expect(getProjectToolSets().some((entry) => entry.name === "Site tools")).toBe(false);
    store.redo();
    const restored = getProjectToolSets().find((entry) => entry.name === "Site tools")!;
    expect(restored.tools[0].payload?.fieldSet?.name).toBe("Fire");
  });

  it("saves to the computer library and both homes as independent copies", async () => {
    const project = makeProject();
    store.setProject(project, null);
    const beforeProject = structuredClone(project);
    const localOnly = await saveFieldSetTool({
      fieldSetId: "fset_fire",
      name: "Local fire",
      homes: ["local"],
      setIds: {},
      newSetName: "Local tools",
    });
    expect(localOnly?.local).toBeTruthy();
    await flushLocalLibrary();
    expect(store.project!.toolChest).toBeUndefined();
    expect(store.project!.fieldDefinitions).toEqual(beforeProject.fieldDefinitions);
    expect(getLocalToolSets()[0].tools[0]).toMatchObject({
      id: localOnly!.local,
      type: "fieldSet",
      mode: "apply",
    });
    expect(store.canUndo).toBe(false);

    const both = await saveFieldSetTool({
      fieldSetId: "fset_fire",
      name: "Shared fire",
      homes: ["project", "local"],
      setIds: {},
      newSetName: "Both tools",
    });
    expect(both?.project).toBeTruthy();
    expect(both?.local).toBeTruthy();
    expect(both!.project).not.toBe(both!.local);
    await flushLocalLibrary();
    const projectTool = getProjectToolSets().find((set) => set.name === "Both tools")!.tools[0];
    const localTool = getLocalToolSets().find((set) => set.name === "Both tools")!.tools[0];
    expect(projectTool.payload?.fieldSet).toEqual(localTool.payload?.fieldSet);
    projectTool.payload!.fieldSet!.fieldDefinitions[0].label = "Only project copy";
    expect(localTool.payload?.fieldSet?.fieldDefinitions[0].label).toBe("Fire class");
    expect(store.project!.fieldDefinitions[0].label).toBe("Fire class");
  });

  it("refuses project writes in view-only while keeping an app-local save possible", async () => {
    const project = makeProject();
    store.setProject(project, null);
    store.readOnly = true;
    const refused = await saveFieldSetTool({
      fieldSetId: "fset_fire",
      name: "Project fire",
      homes: ["project"],
      setIds: {},
      newSetName: "Never",
    });
    expect(refused).toBeNull();
    expect(store.project!.toolChest).toBeUndefined();

    const local = await saveFieldSetTool({
      fieldSetId: "fset_fire",
      name: "Local fire",
      homes: ["local"],
      setIds: {},
      newSetName: "Local tools",
    });
    expect(local?.local).toBeTruthy();
    await flushLocalLibrary();
    expect(store.project!.toolChest).toBeUndefined();
    expect(getLocalToolSets()[0].tools[0].name).toBe("Local fire");
  });

  it("keeps later project edits out of the stored snapshot and tool edits out of the project", async () => {
    const project = makeProject();
    store.setProject(project, null);
    await saveFieldSetTool({
      fieldSetId: "fset_fire",
      name: "Fire tool",
      homes: ["project"],
      setIds: {},
      newSetName: "Site tools",
    });
    const set = getProjectToolSets().find((entry) => entry.name === "Site tools")!;
    const tool = set.tools[0];
    const beforeFields = structuredClone(store.project!.fieldDefinitions);
    store.mutate((current) => {
      current.fieldDefinitions[0].label = "Project changed";
      current.fieldDefinitions[0].options![0].label = "Changed option";
      current.fieldSets[0].name = "Project set changed";
    }, "change");
    expect(tool.payload?.fieldSet?.fieldDefinitions[0].label).toBe("Fire class");
    expect(tool.payload?.fieldSet?.fieldDefinitions[0].options?.[0].label).toBe("EI 30");
    expect(tool.payload?.fieldSet?.fieldSets[0].name).toBe("Fire");

    const edited = structuredClone(tool);
    edited.name = "Renamed tool";
    edited.payload!.fieldSet!.fieldDefinitions[0].label = "Edited snapshot";
    expect(updateToolForHome("project", set.id, edited)).toBe(true);
    expect(store.project!.fieldDefinitions.find((field) => field.id === "field_fire")?.label).toBe(
      "Project changed",
    );
    expect(store.project!.fieldSets.find((entry) => entry.id === "fset_fire")?.name).toBe(
      "Project set changed",
    );
    expect(beforeFields[0].options![0].label).toBe("EI 30");

    const copied = copySetToHome({
      fromHome: "project",
      setId: set.id,
      toHome: "local",
      exportedAt: NOW,
    })!;
    expect(copied.tools[0].id).not.toBe(tool.id);
    expect(copied.tools[0].payload?.fieldSet?.name).toBe("Fire");
    copied.tools[0].payload!.fieldSet!.fieldDefinitions[0].label = "Local copy edit";
    expect(tool.payload?.fieldSet?.fieldDefinitions[0].label).toBe("Fire class");
  });
});

describe("field-set tool apply plan and execute", () => {
  it("previews without mutation and creates missing definitions in one undo step", () => {
    const source = makeProject();
    const { tool } = toolFromProject(source);
    const target = structuredClone(source);
    target.fieldDefinitions = [];
    target.fieldSets = [];
    store.setProject(target, null);
    store.clearHistory();
    const beforeItem = structuredClone(seededItem(target));
    const beforeSpace = structuredClone(target.spaces[0]);

    const preview = previewFieldSetToolApply(target, tool.payload!.fieldSet);
    expect(fieldSetToolApplyBlocked(preview)).toBe(false);
    expect(preview.plan?.conflicts).toEqual([]);
    expect(preview.plan?.createdFieldDefinitions).toHaveLength(2);
    expect(preview.plan?.createdFieldSets).toHaveLength(1);
    expect(target.fieldDefinitions).toEqual([]);
    expect(target.fieldSets).toEqual([]);

    const outcome = applyFieldSetToolToProject(tool, {});
    expect(outcome).toMatchObject({ applied: true, changed: true });
    expect(target.fieldDefinitions).toHaveLength(2);
    expect(target.fieldSets).toHaveLength(1);
    expect(target.fieldDefinitions.map((field) => field.key)).toEqual(["fire_class", "condition"]);
    expect(target.fieldDefinitions[0]).toMatchObject({
      label: "Fire class",
      type: "enum",
      defaultValue: "EI30",
      appliesTo: { categoryIds: [target.categories[0].id] },
    });
    expect(target.fieldSets[0]).toMatchObject({ name: "Fire", scope: "measurement" });
    expect(target.fieldSets[0].fieldIds).toEqual(target.fieldDefinitions.map((field) => field.id));
    expect(seededItem(target)).toEqual(beforeItem);
    expect(target.spaces[0]).toEqual(beforeSpace);
    expect(store.canUndo).toBe(true);
    store.undo();
    expect(store.project!.fieldDefinitions).toEqual([]);
    expect(store.project!.fieldSets).toEqual([]);
    store.redo();
    expect(store.project!.fieldDefinitions).toHaveLength(2);
    expect(store.project!.fieldSets).toHaveLength(1);
  });

  it("is deterministic when applied twice and reuses the existing content", () => {
    const source = makeProject();
    const { tool } = toolFromProject(source);
    const target = structuredClone(source);
    target.fieldDefinitions = [];
    target.fieldSets = [];
    store.setProject(target, null);
    store.clearHistory();
    expect(applyFieldSetToolToProject(tool, {}).changed).toBe(true);
    const firstFields = structuredClone(target.fieldDefinitions);
    const firstSets = structuredClone(target.fieldSets);
    store.clearHistory();

    const preview = previewFieldSetToolApply(target, tool.payload!.fieldSet);
    expect(preview.plan?.conflicts).toEqual([]);
    expect(preview.plan?.createdFieldDefinitions).toEqual([]);
    expect(preview.plan?.createdFieldSets).toEqual([]);
    expect(preview.plan?.reuse).toHaveLength(3);
    const again = previewFieldSetToolApply(target, tool.payload!.fieldSet);
    expect(again.plan?.idMap).toEqual(preview.plan?.idMap);

    const outcome = applyFieldSetToolToProject(tool, {});
    expect(outcome).toMatchObject({ applied: true, changed: false });
    expect(target.fieldDefinitions).toEqual(firstFields);
    expect(target.fieldSets).toEqual(firstSets);
    expect(store.canUndo).toBe(false);
  });

  it("requires an explicit field choice and keeps the existing definition and values unchanged", () => {
    const source = makeProject();
    const { tool } = toolFromProject(source);
    const target = structuredClone(source);
    target.fieldDefinitions = target.fieldDefinitions.filter(
      (field) => field.scope === "measurement",
    );
    target.fieldDefinitions[0] = {
      ...target.fieldDefinitions[0],
      label: "Existing fire",
      options: [{ id: "EI30", label: "Only 30" }],
      defaultValue: "EI30",
    };
    target.fieldDefinitions.splice(1, 1);
    target.fieldSets = [];
    store.setProject(target, null);
    store.clearHistory();
    const existingField = structuredClone(target.fieldDefinitions[0]);
    const item = seededItem(target);
    const beforeItem = structuredClone(item);
    const beforeSpace = structuredClone(target.spaces[0]);

    const blocked = previewFieldSetToolApply(target, tool.payload!.fieldSet);
    expect(fieldSetToolApplyBlocked(blocked)).toBe(true);
    expect(visibleFieldSetToolConflicts(blocked)).toEqual([
      expect.objectContaining({
        kind: "fieldDefinition",
        snapshotId: "field_fire",
        reason: "same-key-different-content",
        projectId: "field_fire",
      }),
    ]);
    expect(applyFieldSetToolToProject(tool, {}).failure).toBe("blocked");
    expect(target.fieldDefinitions[0]).toEqual(existingField);
    expect(target.fieldDefinitions).toHaveLength(1);
    expect(store.canUndo).toBe(false);

    const key = fieldApplyConflictKey("fieldDefinition", "field_fire");
    const existingPlan = previewFieldSetToolApply(target, tool.payload!.fieldSet, {
      conflictChoices: { [key]: "existing" },
      createId: sequentialIds(),
    });
    expect(existingPlan.plan?.conflicts).toEqual([]);
    expect(existingPlan.plan?.reuse).toContainEqual({
      kind: "fieldDefinition",
      snapshotId: "field_fire",
      projectId: "field_fire",
    });
    expect(existingPlan.plan?.createdFieldDefinitions.map((field) => field.label)).toEqual([
      "Condition",
    ]);

    const outcome = applyFieldSetToolToProject(tool, { [key]: "existing" });
    expect(outcome).toMatchObject({ applied: true, changed: true });
    expect(target.fieldDefinitions[0]).toEqual(existingField);
    expect(target.fieldDefinitions).toHaveLength(2);
    expect(item).toEqual(beforeItem);
    expect(target.spaces[0]).toEqual(beforeSpace);
    expect(target.fieldSets).toHaveLength(1);
    expect(target.fieldSets[0].fieldIds).toContain("field_fire");
  });

  it("creates a fresh-id copy with a unique label and key without touching the existing field", () => {
    const source = makeProject();
    const { tool } = toolFromProject(source);
    const target = structuredClone(source);
    target.fieldDefinitions = target.fieldDefinitions.filter(
      (field) => field.scope === "measurement",
    );
    target.fieldDefinitions[0] = {
      ...target.fieldDefinitions[0],
      label: "Fire class",
      options: [{ id: "EI30", label: "Only 30" }],
      defaultValue: "EI30",
    };
    target.fieldDefinitions.splice(1, 1);
    target.fieldSets = [];
    const key = fieldApplyConflictKey("fieldDefinition", "field_fire");
    const preview = previewFieldSetToolApply(target, tool.payload!.fieldSet, {
      conflictChoices: { [key]: "create" },
      createId: sequentialIds(),
    });
    expect(preview.plan?.conflicts).toEqual([]);
    const created = preview.plan!.createdFieldDefinitions.find(
      (field) => field.key !== "condition",
    )!;
    expect(created.id).not.toBe("field_fire");
    expect(created.label).toBe("Fire class 2");
    expect(created.key).toBe("fire_class_2");
    expect(target.fieldDefinitions[0].label).toBe("Fire class");
    expect(target.fieldDefinitions[0].options).toHaveLength(1);

    store.setProject(target, null);
    store.clearHistory();
    const existing = structuredClone(target.fieldDefinitions[0]);
    const outcome = applyFieldSetToolToProject(tool, { [key]: "create" });
    expect(outcome).toMatchObject({ applied: true, changed: true });
    expect(target.fieldDefinitions[0]).toEqual(existing);
    expect(target.fieldDefinitions).toHaveLength(3);
    const copy = target.fieldDefinitions.find((field) => field.key === "fire_class_2")!;
    expect(copy).toMatchObject({ label: "Fire class 2", type: "enum", defaultValue: "EI30" });
    expect(copy.options).toEqual(source.fieldDefinitions[0].options);
    expect(copy.id).not.toBe("field_fire");
  });

  it("keeps generated field keys unique against pending snapshot fields and within 80 characters", () => {
    const longKey = "a".repeat(FIELD_KEY_MAX_LENGTH);
    const source = makeProject();
    source.fieldDefinitions = [
      {
        id: "field_x",
        key: "x",
        label: "X",
        type: "text",
        scope: "measurement",
        defaultValue: "snapshot",
        order: 0,
      },
      { id: "field_x2", key: "x_2", label: "X 2", type: "text", scope: "measurement", order: 1 },
      {
        id: "field_long",
        key: longKey,
        label: "Long",
        type: "text",
        scope: "measurement",
        defaultValue: "snapshot",
        order: 2,
      },
    ];
    source.fieldSets = [
      {
        id: "fset_tricky",
        name: "Tricky",
        scope: "measurement",
        fieldIds: ["field_x", "field_x2", "field_long"],
      },
    ];
    const snapshot = buildFieldSetToolSnapshot(source, "fset_tricky")!;
    const tool = buildFieldSetTool(snapshot, { id: "tool_tricky", name: "Tricky", now: NOW })!;
    const target = structuredClone(source);
    target.fieldDefinitions = [
      { ...target.fieldDefinitions[0], label: "Project X", defaultValue: "project" },
      { ...target.fieldDefinitions[2], label: "Project long", defaultValue: "project" },
    ];
    target.fieldSets = [];
    const choices = {
      [fieldApplyConflictKey("fieldDefinition", "field_x")]: "create" as const,
      [fieldApplyConflictKey("fieldDefinition", "field_long")]: "create" as const,
    };
    const first = previewFieldSetToolApply(target, tool.payload!.fieldSet, {
      conflictChoices: choices,
      createId: sequentialIds(),
    });
    const second = previewFieldSetToolApply(target, tool.payload!.fieldSet, {
      conflictChoices: choices,
      createId: sequentialIds(),
    });
    expect(first.plan?.conflicts).toEqual([]);
    expect(second.plan?.createdFieldDefinitions).toEqual(first.plan?.createdFieldDefinitions);
    const created = first.plan!.createdFieldDefinitions;
    const keys = created.map((field) => field.key);
    expect(keys).toContain("x_2");
    expect(keys).toContain("x_3");
    expect(new Set(created.map((field) => `${field.scope}:${field.key}`)).size).toBe(
      created.length,
    );
    const longClone = created.find((field) => field.key !== "x_2" && field.key !== "x_3")!;
    expect(longClone).toBeTruthy();
    expect(longClone.key).not.toBe(longKey);
    expect(longClone.key.length).toBeLessThanOrEqual(FIELD_KEY_MAX_LENGTH);
    expect(longClone.key.length).toBe(FIELD_KEY_MAX_LENGTH);
    expect(longClone.key).toMatch(FIELD_KEY_PATTERN);
    expect(FIELD_KEY_PATTERN.test(longClone.key)).toBe(true);

    store.setProject(target, null);
    store.clearHistory();
    const outcome = applyFieldSetToolToProject(tool, choices);
    expect(outcome).toMatchObject({ applied: true, changed: true });
    const projectKeys = target.fieldDefinitions.map((field) => `${field.scope}:${field.key}`);
    expect(new Set(projectKeys).size).toBe(projectKeys.length);
    expect(target.fieldDefinitions.every((field) => FIELD_KEY_PATTERN.test(field.key))).toBe(true);
    expect(target.fieldDefinitions.find((field) => field.key === "x")?.label).toBe("Project X");
    expect(target.fieldDefinitions.find((field) => field.key === "x_3")).toBeTruthy();
    const codes = validateProject(target).map((issue) => issue.code);
    expect(codes).not.toContain("duplicateFieldKey");
    expect(codes).not.toContain("invalidFieldKey");
  });

  it("resolves a field-set conflict on its own with use existing or create new", () => {
    const source = makeProject();
    const { tool } = toolFromProject(source);
    const target = structuredClone(source);
    target.fieldSets[0].description = "Different description";
    const beforeSet = structuredClone(target.fieldSets[0]);
    const beforeFields = structuredClone(target.fieldDefinitions);
    const key = fieldApplyConflictKey("fieldSet", "fset_fire");

    const blocked = previewFieldSetToolApply(target, tool.payload!.fieldSet);
    expect(fieldSetToolApplyBlocked(blocked)).toBe(true);
    expect(blocked.plan?.conflicts).toEqual([
      expect.objectContaining({
        kind: "fieldSet",
        snapshotId: "fset_fire",
        reason: "same-id-different-content",
        projectId: "fset_fire",
      }),
    ]);
    const existing = previewFieldSetToolApply(target, tool.payload!.fieldSet, {
      conflictChoices: { [key]: "existing" },
    });
    expect(existing.plan?.conflicts).toEqual([]);
    expect(existing.plan?.createdFieldDefinitions).toEqual([]);
    expect(target.fieldSets[0]).toEqual(beforeSet);
    expect(existing.plan?.reuse.filter((entry) => entry.kind === "fieldSet")).toHaveLength(1);

    const create = previewFieldSetToolApply(target, tool.payload!.fieldSet, {
      conflictChoices: { [key]: "create" },
      createId: sequentialIds(),
    });
    expect(create.plan?.conflicts).toEqual([]);
    expect(create.plan?.createdFieldSets[0]).toMatchObject({
      name: "Fire 2",
      fieldIds: ["field_fire", "field_condition"],
    });
    expect(create.plan?.createdFieldSets[0].id).not.toBe("fset_fire");
    expect(target.fieldSets[0]).toEqual(beforeSet);
    expect(target.fieldDefinitions).toEqual(beforeFields);
    expect(target.fieldSets).toHaveLength(1);
  });

  it("blocks unresolved applies-to references without remapping or dropping them", () => {
    const source = makeProject();
    const { tool } = toolFromProject(source);
    const broken = structuredClone(tool);
    broken.payload!.fieldSet!.fieldDefinitions[0].appliesTo = {
      categoryIds: ["cat_missing"],
    };
    const target = structuredClone(source);
    target.fieldDefinitions = [];
    target.fieldSets = [];
    const preview = previewFieldSetToolApply(target, broken.payload!.fieldSet);
    expect(preview.problems).toEqual([]);
    expect(visibleFieldSetToolConflicts(preview)).toEqual([
      expect.objectContaining({
        kind: "fieldDefinition",
        snapshotId: "field_fire",
        reason: "unresolved-reference",
      }),
    ]);
    expect(fieldSetToolApplyBlocked(preview)).toBe(true);
    store.setProject(target, null);
    store.clearHistory();
    const outcome = applyFieldSetToolToProject(broken, {});
    expect(outcome).toMatchObject({ applied: false, failure: "blocked" });
    expect(target.fieldDefinitions).toEqual([]);
    expect(target.fieldSets).toEqual([]);
    expect(store.canUndo).toBe(false);
  });

  it("blocks invalid snapshots and the 500-field project cap with no mutation", () => {
    const source = makeProject();
    const { tool } = toolFromProject(source);
    const target = makeProject();
    target.fieldDefinitions = [];
    target.fieldSets = [];
    store.setProject(target, null);
    store.clearHistory();
    const invalid = executeFieldSetToolApply(target, { ...tool.payload!.fieldSet, version: 2 });
    expect(invalid.applied).toBe(false);
    expect(invalid.preview.problems).toContain("invalidSnapshotShape");
    expect(target.fieldDefinitions).toEqual([]);

    const nearCap = structuredClone(source);
    nearCap.fieldDefinitions = Array.from({ length: 499 }, (_, index) => ({
      id: `field_bulk_${index}`,
      key: `bulk_${index}`,
      label: `Bulk ${index}`,
      type: "text" as const,
      scope: "measurement" as const,
      order: index,
    }));
    nearCap.fieldSets = [];
    const preview = previewFieldSetToolApply(nearCap, tool.payload!.fieldSet);
    expect(preview.fieldLimit).toEqual({ current: 499, create: 2, limit: 500 });
    expect(fieldSetToolApplyBlocked(preview)).toBe(true);
    store.setProject(nearCap, null);
    store.clearHistory();
    const outcome = applyFieldSetToolToProject(tool, {});
    expect(outcome.failure).toBe("blocked");
    expect(nearCap.fieldDefinitions).toHaveLength(499);
    expect(store.canUndo).toBe(false);

    // Reaching exactly 500 fields with one created field is allowed.
    const boundary = previewFieldSetToolApply(nearCap, {
      ...tool.payload!.fieldSet,
      fieldDefinitions: [tool.payload!.fieldSet!.fieldDefinitions[0]],
      fieldSets: [
        {
          ...tool.payload!.fieldSet!.fieldSets[0],
          fieldIds: [tool.payload!.fieldSet!.fieldDefinitions[0].id],
        },
      ],
      defaults: { field_fire: "EI30" },
    });
    expect(boundary.fieldLimit).toBeNull();
    expect(boundary.plan?.conflicts).toEqual([]);
  });

  it("agrees with the takeoff-template field conflict engine", () => {
    const source = makeProject();
    const { snapshot } = toolFromProject(source);
    const target = makeProject();
    target.fieldDefinitions[0] = {
      ...target.fieldDefinitions[0],
      label: "Existing fire",
      options: [{ id: "EI30", label: "Only 30" }],
    };
    target.fieldSets[0].description = "Different";
    const template: TakeoffTemplate = {
      id: "template_fields",
      name: "Fields",
      snapshot: {
        version: 1,
        categories: [],
        countTypes: [],
        fieldDefinitions: structuredClone(snapshot.fieldDefinitions),
        fieldSets: structuredClone(snapshot.fieldSets),
        schedules: [],
      },
    };
    const plan = applyPlan(target, template, { createId: sequentialIds() });
    const fieldConflicts = plan.conflicts.filter(
      (entry) => entry.kind === "fieldDefinition" || entry.kind === "fieldSet",
    );
    const toolPreview = previewFieldSetToolApply(target, snapshot, {
      createId: sequentialIds(),
    });
    expect(toolPreview.plan?.conflicts).toEqual(fieldConflicts);
    const planReuse = plan.reuse.filter(
      (entry) => entry.kind === "fieldDefinition" || entry.kind === "fieldSet",
    );
    expect(toolPreview.plan?.reuse).toEqual(planReuse);

    const key = fieldApplyConflictKey("fieldDefinition", "field_fire");
    const choices = { [key]: "create" as const };
    const planWithChoice = applyPlan(target, template, {
      createId: sequentialIds(),
      conflictChoices: choices,
    });
    const previewWithChoice = previewFieldSetToolApply(target, snapshot, {
      createId: sequentialIds(),
      conflictChoices: choices,
    });
    expect(previewWithChoice.plan?.createdFieldDefinitions).toEqual(
      planWithChoice.create.fieldDefinitions,
    );
    expect(previewWithChoice.plan?.conflicts).toEqual(
      planWithChoice.conflicts.filter(
        (entry) => entry.kind === "fieldDefinition" || entry.kind === "fieldSet",
      ),
    );
  });

  it("stores no resource payload and round-trips through .gridscalr-tools v1 and v2", async () => {
    const source = makeProject();
    const { tool } = toolFromProject(source);
    const plainSet = {
      id: "set_fields",
      name: "Field sets",
      icon: "toolbox",
      tags: [],
      favorite: false,
      order: 0,
      revision: 1,
      updatedAt: NOW,
      tools: [structuredClone(tool)],
    };
    const text = await serializeToolsFile([plainSet], {
      exportedWith: "1.1.0",
      exportedAt: NOW,
      sourceHome: "project",
    });
    const raw = JSON.parse(text) as { formatVersion: number; assets?: unknown };
    expect(raw.formatVersion).toBe(1);
    expect(raw.assets).toBeUndefined();
    const parsed = await parseToolsFile(text);
    expect(parsed?.checksumOk).toBe(true);
    expect(parsed?.resources).toEqual([]);
    expect(parsed?.file.sets[0].tools[0].payload?.fieldSet).toEqual(tool.payload?.fieldSet);
    expect(parsed?.file.sets[0].tools[0].payload?.assetHash).toBeUndefined();

    const project = makeProject();
    store.setProject(project, null);
    store.clearHistory();
    const imported = applyImportedSets(
      "project",
      parsed!.file.sets,
      "copy",
      NOW,
      "project",
      parsed!.resources,
    );
    expect(imported).toHaveLength(1);
    expect(getProjectToolSets()[0].tools[0].type).toBe("fieldSet");
    expect(getProjectToolSets()[0].tools[0].payload?.fieldSet).toEqual(tool.payload?.fieldSet);
    expect(store.canUndo).toBe(true);

    const resource = await contentResourceFromBytes({
      bytes: PNG_BYTES,
      kind: "png",
      name: "Logo.png",
      width: 2,
      height: 2,
    });
    const imageTool = {
      ...structuredClone(tool),
      id: "tool_image",
      name: "Logo",
      type: "image" as const,
      mode: "copy" as const,
      payload: {
        assetHash: resource.sha256,
        assetKind: "png" as const,
        widthPt: 20,
        heightPt: 10,
      },
    };
    const mixedSet = { ...plainSet, id: "set_mixed", tools: [structuredClone(tool), imageTool] };
    const mixedText = await serializeToolsFile([mixedSet], {
      exportedWith: "1.1.0",
      exportedAt: NOW,
      sourceHome: "local",
      resources: [resource],
    });
    const mixedRaw = JSON.parse(mixedText) as { formatVersion: number; assets?: unknown[] };
    expect(mixedRaw.formatVersion).toBe(2);
    expect(mixedRaw.assets).toHaveLength(1);
    const mixedParsed = await parseToolsFile(mixedText);
    expect(mixedParsed?.checksumOk).toBe(true);
    expect(mixedParsed?.file.sets[0].tools[0].payload?.fieldSet).toEqual(tool.payload?.fieldSet);
    expect(mixedParsed?.file.sets[0].tools[1].type).toBe("image");
    expect(mixedParsed?.resources).toHaveLength(1);
  });

  it("keeps field-set tools in packaged local-set exports as resource-free v1 files", async () => {
    const project = makeProject();
    store.setProject(project, null);
    const saved = await saveFieldSetTool({
      fieldSetId: "fset_fire",
      name: "Packaged fire",
      homes: ["local"],
      setIds: {},
      newSetName: "Packaged set",
    });
    expect(saved?.local).toBeTruthy();
    await flushLocalLibrary();
    const localSet = getLocalToolSets().find((entry) => entry.name === "Packaged set")!;
    const options = localToolSetOptions();
    const summary = options.find((entry) => entry.id === localSet.id)!;
    expect(summary.toolCount).toBe(1);
    expect(summary.skippedTemplateRefs).toBe(0);
    const exports = await buildToolSetExports({
      ...DEFAULT_PACKAGE_OPTIONS,
      includeLocalToolSets: true,
      localToolSetIds: [localSet.id],
    });
    expect(exports).toHaveLength(1);
    expect(exports[0].kind).toBe("tool-set");
    expect(exports[0].archivePath).toMatch(/\.gridscalr-tools$/);
    const text = new TextDecoder().decode(base64ToBytes(exports[0].dataBase64));
    const parsed = await parseToolsFile(text);
    expect(parsed?.file.formatVersion).toBe(1);
    expect(parsed?.file.sets[0].tools[0]).toMatchObject({
      name: "Packaged fire",
      type: "fieldSet",
      mode: "apply",
    });
    expect(parsed?.file.sets[0].tools[0].payload?.fieldSet?.name).toBe("Fire");
  });

  it("reports a malformed stored snapshot through the project doctor without dropping it", async () => {
    const project = makeProject();
    store.setProject(project, null);
    const set = createSetForHome("project", { name: "Site tools" })!;
    const broken: ToolChestTool = {
      id: "tool_broken",
      name: "Broken",
      type: "fieldSet",
      mode: "apply",
      payload: { fieldSet: { version: 1 } as unknown as ToolFieldSetSnapshot },
      tags: [],
      favorite: false,
      createdAt: NOW,
      updatedAt: NOW,
    };
    expect(insertToolForHome("project", set.id, broken)).toBe(true);
    const issues = validateProject(project).filter(
      (issue) => issue.code === "invalidToolFieldSet" && issue.entity?.id === "tool_broken",
    );
    expect(issues).toHaveLength(1);
    const preview = previewFieldSetToolApply(project, broken.payload?.fieldSet);
    expect(preview.problems).toContain("invalidSnapshotShape");
  });
});
