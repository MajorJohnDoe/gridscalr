// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { withTestPageIds } from "./helpers/pages";
import { createProject, defaultDocument } from "../src/model/layers";
import { validateProject } from "../src/model/integrity";
import type {
  FieldDefinition,
  Project,
  ScheduleDefinition,
  TakeoffTemplate,
  TakeoffTemplateSnapshot,
} from "../src/model/types";
import {
  addRepairSection,
  applyRepair,
  availableRepairs,
  planRepair,
  plannedRepairs,
  repairForCode,
  runProjectDoctor,
} from "../src/features/projectIntegrity";

const NOW = "2026-01-01T00:00:00.000Z";

function cleanSnapshot(): TakeoffTemplateSnapshot {
  return {
    version: 1,
    categories: [
      { id: "cat_floor", name: "Floor", summaryRole: "floor" },
      { id: "cat_wall", name: "Wall" },
    ],
    countTypes: [{ id: "door", label: "Door", glyph: "door", summaryRole: "door" }],
    fieldDefinitions: [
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
        order: 0,
      },
      {
        id: "field_room",
        key: "room_note",
        label: "Room note",
        type: "text",
        scope: "space",
        order: 1,
      },
    ],
    fieldSets: [{ id: "fset_fire", name: "Fire", scope: "measurement", fieldIds: ["field_fire"] }],
    schedules: [
      {
        id: "sched_main",
        name: "Main",
        source: "measurements",
        rowMode: "items",
        columns: [
          { id: "col_label", field: "label", visible: true },
          { id: "col_fire", field: "custom:field_fire", visible: true },
        ],
        filters: { categoryIds: ["cat_floor"], countTypes: ["door"] },
        groupBy: "label",
        sort: [{ field: "label", direction: "asc" }],
        totals: [{ field: "value", op: "sum" }],
        createdAt: NOW,
        updatedAt: NOW,
      },
    ],
    summary: {
      cards: [
        { id: "rooms", visible: true },
        { id: "area", visible: true },
        { id: "wallLength", visible: true },
        { id: "doors", visible: true },
      ],
    },
    quantity: { defaultCategoryId: "cat_floor", wastePercent: 5, roundingStep: 0.5 },
  };
}

function cleanTemplate(id: string): TakeoffTemplate {
  return { id, name: `Template ${id}`, snapshot: cleanSnapshot() };
}

/**
 * One template whose snapshot dangles in every prunable way the schema 29
 * validator reports: bad card-source roles, applies-to lists, a field-set
 * entry, schedule columns/group/sort/totals, schedule filters and the
 * quantity default category.
 */
function brokenTemplate(): TakeoffTemplate {
  const snapshot = cleanSnapshot();
  snapshot.categories[0].summaryRole = "bogus" as never;
  snapshot.countTypes[0].summaryRole = "bogus" as never;
  const field = snapshot.fieldDefinitions[0] as FieldDefinition;
  field.appliesTo = { categoryIds: ["cat_floor", "cat_gone"], countTypes: ["door", "ct_gone"] };
  snapshot.fieldSets[0].fieldIds = ["field_fire", "field_gone"];
  const schedule = snapshot.schedules[0] as ScheduleDefinition;
  schedule.columns.push({ id: "col_gone", field: "custom:field_gone", visible: true });
  schedule.filters = {
    categoryIds: ["cat_floor", "cat_gone"],
    countTypes: ["door", "ct_gone"],
    custom: [
      { fieldId: "field_fire", op: "empty" },
      { fieldId: "field_gone", op: "eq", value: "x" },
    ],
  };
  schedule.groupBy = "custom:field_gone";
  schedule.sort = [
    { field: "label", direction: "asc" },
    { field: "custom:field_gone", direction: "desc" },
  ];
  schedule.totals = [
    { field: "value", op: "sum" },
    { field: "custom:field_gone", op: "count" },
  ];
  snapshot.quantity = { defaultCategoryId: "cat_gone", wastePercent: 5, roundingStep: 0.5 };
  return { id: "tpl_broken", name: "Broken", snapshot };
}

function projectWith(templates: TakeoffTemplate[]): Project {
  const project = withTestPageIds(createProject(defaultDocument("Plan.pdf", 1)));
  project.takeoffTemplates = templates;
  return project;
}

function templateCodes(project: Project): string[] {
  return validateProject(project)
    .filter((issue) => issue.entity?.kind === "takeoffTemplate")
    .map((issue) => issue.code);
}

/** Prune changes for brokenTemplate(): one per removed entry, counted by hand. */
const EXPECTED_PRUNE_CHANGES = 13;

describe("template repair code mapping", () => {
  it("maps prunable snapshot codes to danglingReferences", () => {
    for (const code of [
      "invalidTakeoffTemplateCategorySummaryRole",
      "invalidTakeoffTemplateCountTypeSummaryRole",
      "missingTakeoffTemplateFieldAppliesToCategory",
      "missingTakeoffTemplateFieldAppliesToCountType",
      "missingTakeoffTemplateFieldSetField",
      "invalidTakeoffTemplateScheduleField",
      "missingTakeoffTemplateScheduleFilterCategory",
      "missingTakeoffTemplateScheduleFilterCountType",
      "missingTakeoffTemplateScheduleFilterField",
      "missingTakeoffTemplateQuantityCategory",
    ]) {
      expect(repairForCode(code), code).toBe("danglingReferences");
    }
  });

  it("maps duplicate template codes to duplicateIds", () => {
    for (const code of [
      "duplicateTakeoffTemplateId",
      "duplicateTakeoffTemplateCategoryId",
      "duplicateTakeoffTemplateCountTypeId",
      "duplicateTakeoffTemplateFieldId",
      "duplicateTakeoffTemplateFieldSetId",
      "duplicateTakeoffTemplateScheduleId",
      "duplicateTakeoffTemplateScheduleColumn",
    ]) {
      expect(repairForCode(code), code).toBe("duplicateIds");
    }
  });

  it("maps unfixable snapshot codes to brokenTemplates and leaves the name report-only", () => {
    for (const code of [
      "invalidTakeoffTemplateSnapshot",
      "invalidTakeoffTemplateVersion",
      "duplicateTakeoffTemplateFieldKey",
      "invalidTakeoffTemplateSummary",
    ]) {
      expect(repairForCode(code), code).toBe("brokenTemplates");
    }
    // No name is invented for a template, so this stays report-only like a
    // nameless live schedule.
    expect(repairForCode("missingTakeoffTemplateName")).toBeNull();
  });
});

describe("dangling template reference repair", () => {
  it("prunes exactly the dangling snapshot references and nothing else", () => {
    const clean = cleanTemplate("tpl_clean");
    const project = projectWith([brokenTemplate(), clean]);
    const before = JSON.stringify(project);
    expect(templateCodes(project)).toContain("missingTakeoffTemplateQuantityCategory");

    const run = planRepair(project, ["danglingReferences"]);
    expect(JSON.stringify(project)).toBe(before);
    expect(run.plan.counts.danglingReferences).toBe(EXPECTED_PRUNE_CHANGES);
    // Preview count and applied count are the same plan.
    expect(applyRepair(project, "danglingReferences").changed).toBe(EXPECTED_PRUNE_CHANGES);

    const repaired = run.project.takeoffTemplates!;
    expect(templateCodes(run.project)).toEqual([]);
    const snapshot = repaired[0].snapshot;
    expect(snapshot.categories[0].summaryRole).toBeUndefined();
    expect(snapshot.categories[1]).toEqual({ id: "cat_wall", name: "Wall" });
    expect(snapshot.countTypes[0].summaryRole).toBeUndefined();
    expect(snapshot.fieldDefinitions[0].appliesTo).toEqual({
      categoryIds: ["cat_floor"],
      countTypes: ["door"],
    });
    expect(snapshot.fieldSets[0].fieldIds).toEqual(["field_fire"]);
    const schedule = snapshot.schedules[0];
    expect(schedule.columns.map((column) => column.id)).toEqual(["col_label", "col_fire"]);
    expect(schedule.groupBy).toBeUndefined();
    expect(schedule.sort).toEqual([{ field: "label", direction: "asc" }]);
    expect(schedule.totals).toEqual([{ field: "value", op: "sum" }]);
    expect(schedule.filters).toEqual({
      categoryIds: ["cat_floor"],
      countTypes: ["door"],
      custom: [{ fieldId: "field_fire", op: "empty" }],
    });
    expect(snapshot.quantity).toBeUndefined();
    // The untouched template is deep-equal to its input.
    expect(repaired[1]).toEqual(clean);
    // Every recorded change names the broken template.
    expect(
      run.plan.changes.every(
        (change) => change.scope === "takeoffTemplate" && change.id === "tpl_broken",
      ),
    ).toBe(true);
  });

  it("is offered by the planner with the previewed count", () => {
    const project = projectWith([brokenTemplate()]);
    const issues = validateProject(project);
    expect(availableRepairs(issues)).toEqual(["danglingReferences"]);
    expect(plannedRepairs(project, issues)).toEqual([
      { kind: "danglingReferences", changes: EXPECTED_PRUNE_CHANGES },
    ]);
  });
});

describe("duplicate template id repair", () => {
  it("renames later duplicate template and snapshot ids like other entities", () => {
    const template = cleanTemplate("tpl_dup");
    const snapshot = template.snapshot;
    snapshot.categories.push({ id: "cat_floor", name: "Floor copy" });
    snapshot.countTypes.push({ id: "door", label: "Door copy", glyph: "door" });
    const fieldCopy = structuredClone(snapshot.fieldDefinitions[0]);
    fieldCopy.key = "fire_class_copy";
    snapshot.fieldDefinitions.push(fieldCopy);
    snapshot.fieldSets.push({
      id: "fset_fire",
      name: "Fire copy",
      scope: "measurement",
      fieldIds: [],
    });
    const scheduleCopy = structuredClone(snapshot.schedules[0]);
    scheduleCopy.id = "sched_main";
    scheduleCopy.columns.push({ id: "col_label", field: "value", visible: true });
    snapshot.schedules = [snapshot.schedules[0], scheduleCopy];
    const project = projectWith([template, structuredClone(template)]);
    expect(templateCodes(project)).toContain("duplicateTakeoffTemplateId");

    const before = JSON.stringify(project);
    const result = applyRepair(project, "duplicateIds");
    expect(JSON.stringify(project)).toBe(before);
    expect(templateCodes(result.project)).toEqual([]);
    const templates = result.project.takeoffTemplates!;
    expect(templates.map((entry) => entry.id)).toEqual(["tpl_dup", "tpl_dup_2"]);
    expect(templates[0].snapshot.categories.map((category) => category.id)).toEqual([
      "cat_floor",
      "cat_wall",
      "cat_floor_2",
    ]);
    expect(templates[0].snapshot.countTypes.map((entry) => entry.id)).toEqual(["door", "door_2"]);
    expect(templates[0].snapshot.fieldDefinitions.map((entry) => entry.id)).toEqual([
      "field_fire",
      "field_room",
      "field_fire_2",
    ]);
    expect(templates[0].snapshot.fieldSets.map((entry) => entry.id)).toEqual([
      "fset_fire",
      "fset_fire_2",
    ]);
    expect(templates[0].snapshot.schedules.map((entry) => entry.id)).toEqual([
      "sched_main",
      "sched_main_2",
    ]);
    expect(templates[0].snapshot.schedules[1].columns.map((column) => column.id)).toEqual([
      "col_label",
      "col_fire",
      "col_label_2",
    ]);
    // References kept the first occurrence's id, exactly like every other
    // duplicate repair: the quantity default still resolves.
    expect(templates[0].snapshot.quantity?.defaultCategoryId).toBe("cat_floor");
  });
});

describe("broken template deletion repair", () => {
  it("never prunes an unsupported snapshot version; only deletion is offered for it", () => {
    const versioned = cleanTemplate("tpl_future");
    (versioned.snapshot as { version: number }).version = 2;
    const clean = cleanTemplate("tpl_clean");
    const project = projectWith([versioned, clean]);
    const issues = validateProject(project);
    expect(issues.map((issue) => issue.code)).toContain("invalidTakeoffTemplateVersion");
    expect(availableRepairs(issues)).toEqual(["brokenTemplates"]);
    expect(plannedRepairs(project, issues)).toEqual([{ kind: "brokenTemplates", changes: 1 }]);

    const pruned = applyRepair(project, "danglingReferences");
    expect(pruned.changed).toBe(0);
    expect(pruned.project.takeoffTemplates).toEqual([versioned, clean]);

    const result = applyRepair(project, "brokenTemplates");
    expect(result.changed).toBe(1);
    expect(result.project.takeoffTemplates).toEqual([clean]);
    expect(templateCodes(result.project)).toEqual([]);
  });

  it("deletes a template whose snapshot is missing", () => {
    const broken = { id: "tpl_nosnap", name: "No snapshot" } as unknown as TakeoffTemplate;
    const project = projectWith([broken, cleanTemplate("tpl_clean")]);
    expect(templateCodes(project)).toContain("invalidTakeoffTemplateSnapshot");
    const result = applyRepair(project, "brokenTemplates");
    expect(result.project.takeoffTemplates?.map((entry) => entry.id)).toEqual(["tpl_clean"]);
  });

  it("deletes a template that remains broken after pruning, in one combined plan", () => {
    const template = brokenTemplate();
    template.snapshot.summary = {
      cards: [{ id: "rooms", visible: true }],
    } as never;
    const project = projectWith([template, cleanTemplate("tpl_clean")]);
    const pruneOnly = applyRepair(project, "danglingReferences");
    expect(templateCodes(pruneOnly.project)).toEqual(["invalidTakeoffTemplateSummary"]);

    const before = JSON.stringify(project);
    const run = planRepair(project, ["danglingReferences", "brokenTemplates"]);
    expect(JSON.stringify(project)).toBe(before);
    expect(run.project.takeoffTemplates?.map((entry) => entry.id)).toEqual(["tpl_clean"]);
    expect(templateCodes(run.project)).toEqual([]);
    const removal = run.plan.changes.find((change) => change.action === "remove");
    expect(removal).toMatchObject({
      repair: "brokenTemplates",
      scope: "takeoffTemplate",
      id: "tpl_broken",
      reason: "invalidTakeoffTemplateSummary",
    });
  });

  it("does not delete a merely dangling template when only deletion is selected", () => {
    const project = projectWith([brokenTemplate()]);
    const result = applyRepair(project, "brokenTemplates");
    expect(result.changed).toBe(0);
    expect(result.project.takeoffTemplates).toHaveLength(1);
    // ...and the dangling codes still map only to the prune repair.
    expect(plannedRepairs(project, validateProject(project))).toEqual([
      { kind: "danglingReferences", changes: EXPECTED_PRUNE_CHANGES },
    ]);
  });

  it("treats a duplicate snapshot field key as breakage only deletion repairs", () => {
    const template = cleanTemplate("tpl_dupkey");
    const copy = structuredClone(template.snapshot.fieldDefinitions[0]);
    copy.id = "field_fire_copy";
    template.snapshot.fieldDefinitions.push(copy);
    const project = projectWith([template]);
    expect(templateCodes(project)).toEqual(["duplicateTakeoffTemplateFieldKey"]);
    // Renaming ids cannot fix a key collision.
    expect(templateCodes(applyRepair(project, "duplicateIds").project)).toEqual([
      "duplicateTakeoffTemplateFieldKey",
    ]);
    const result = applyRepair(project, "brokenTemplates");
    expect(result.changed).toBe(1);
    expect(result.project.takeoffTemplates).toEqual([]);
  });
});

describe("unknown-version snapshot protection (review P2/P3)", () => {
  it("never renames inside a version-2 snapshot, while a version-1 control is renamed", () => {
    const future = cleanTemplate("tpl_future_dup");
    (future.snapshot as { version: number }).version = 2;
    future.snapshot.categories.push({ id: "cat_floor", name: "Floor copy" });
    const fieldCopy = structuredClone(future.snapshot.fieldDefinitions[0]);
    fieldCopy.key = "fire_class_copy";
    future.snapshot.fieldDefinitions.push(fieldCopy);
    const control = cleanTemplate("tpl_control");
    control.snapshot.categories.push({ id: "cat_floor", name: "Floor copy" });
    const project = projectWith([future, control]);
    const before = JSON.stringify(project);
    const futureSnapshotBefore = JSON.stringify(project.takeoffTemplates![0].snapshot);

    const run = planRepair(project, ["duplicateIds"]);
    expect(JSON.stringify(project)).toBe(before);
    // The unknown-version snapshot is byte-identical: no rename inside it.
    expect(JSON.stringify(run.project.takeoffTemplates![0].snapshot)).toBe(futureSnapshotBefore);
    // The version-1 control template's duplicate was renamed.
    expect(run.project.takeoffTemplates![1].snapshot.categories.map((entry) => entry.id)).toEqual([
      "cat_floor",
      "cat_wall",
      "cat_floor_2",
    ]);
    const categoryRenames = run.plan.changes.filter(
      (change) => change.reason === "duplicateTakeoffTemplateCategoryId",
    );
    expect(categoryRenames).toHaveLength(1);
    expect(
      run.plan.changes.some((change) => change.reason === "duplicateTakeoffTemplateFieldId"),
    ).toBe(false);
    // Deletion is still offered for the unknown-version template.
    expect(plannedRepairs(project, validateProject(project))).toContainEqual({
      kind: "brokenTemplates",
      changes: 1,
    });
    expect(plannedRepairs(project, validateProject(project))).toContainEqual({
      kind: "duplicateIds",
      changes: 1,
    });
    const deleted = applyRepair(project, "brokenTemplates");
    expect(deleted.project.takeoffTemplates?.map((entry) => entry.id)).toEqual(["tpl_control"]);
  });

  it("prunes dangling applies-to on duplicate-id field copies in a dangling-only plan", () => {
    const template = cleanTemplate("tpl_dupfield");
    const first = template.snapshot.fieldDefinitions[0];
    first.appliesTo = { categoryIds: ["cat_gone"], countTypes: ["ct_gone"] };
    const copy = structuredClone(first);
    copy.key = "fire_class_copy";
    template.snapshot.fieldDefinitions.push(copy);
    const project = projectWith([template]);
    const codesBefore = templateCodes(project);
    expect(
      codesBefore.filter((code) => code === "missingTakeoffTemplateFieldAppliesToCategory"),
    ).toHaveLength(2);

    // Dangling-only: no duplicateIds rename runs first when only the prune
    // kind is applied, yet its preview count covers both copies.
    const planned = plannedRepairs(project, validateProject(project));
    expect(planned).toContainEqual({ kind: "danglingReferences", changes: 4 });
    const result = applyRepair(project, "danglingReferences");
    expect(result.changed).toBe(4);
    const fields = result.project.takeoffTemplates![0].snapshot.fieldDefinitions;
    expect(fields[0].appliesTo).toBeUndefined();
    expect(fields[2].appliesTo).toBeUndefined();
    const codesAfter = templateCodes(result.project);
    expect(codesAfter).not.toContain("missingTakeoffTemplateFieldAppliesToCategory");
    expect(codesAfter).not.toContain("missingTakeoffTemplateFieldAppliesToCountType");
    // The duplicate id itself is untouched by the prune repair.
    expect(codesAfter).toEqual(["duplicateTakeoffTemplateFieldId"]);
  });
});

describe("doctor flow for template repairs", () => {
  it("applies the previewed delete repair to the copy only and writes nothing on close", async () => {
    const versioned = cleanTemplate("tpl_future");
    (versioned.snapshot as { version: number }).version = 2;
    const project = projectWith([versioned, cleanTemplate("tpl_clean")]);
    const before = JSON.stringify(project);
    const saveRepairedCopy = vi.fn(async (_copy: Project) => true);
    const dialog = vi
      .fn()
      .mockResolvedValueOnce({ kind: "repair", repairs: ["brokenTemplates"] })
      .mockResolvedValueOnce({ kind: "close" });
    const outcome = await runProjectDoctor(
      {
        project,
        host: { saveRepairedCopy, exportDiagnostics: async () => undefined },
        issues: validateProject(project),
      },
      { dialog },
    );
    expect(outcome.action).toBe("close");
    expect(JSON.stringify(project)).toBe(before);
    expect(saveRepairedCopy).not.toHaveBeenCalled();
    expect(outcome.project.takeoffTemplates?.map((entry) => entry.id)).toEqual(["tpl_clean"]);
    const firstState = dialog.mock.calls[0][0] as { repairs: readonly string[] };
    expect(firstState.repairs).toEqual(["brokenTemplates"]);
  });

  it("shows the template repair kinds with counts and a preview naming the template", () => {
    const versioned = cleanTemplate("tpl_future");
    (versioned.snapshot as { version: number }).version = 2;
    const project = projectWith([brokenTemplate(), versioned]);
    const issues = validateProject(project);
    const body = document.createElement("div");
    addRepairSection(body, {
      project,
      issues,
      repairs: plannedRepairs(project, issues).map((entry) => entry.kind),
      request: () => undefined,
    });
    document.body.append(body);
    const broken = body.querySelector<HTMLInputElement>('[data-repair-kind="brokenTemplates"]');
    const dangling = body.querySelector<HTMLInputElement>(
      '[data-repair-kind="danglingReferences"]',
    );
    expect(broken).not.toBeNull();
    expect(dangling).not.toBeNull();
    expect(body.textContent ?? "").toContain("Delete broken takeoff templates");
    const preview = body.querySelector(".doctor-preview");
    expect(preview?.textContent ?? "").toContain("tpl_broken");
    expect(preview?.textContent ?? "").toContain("tpl_future");
  });
});
