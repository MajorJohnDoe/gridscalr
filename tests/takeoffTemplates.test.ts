import { describe, expect, it } from "vitest";
import { addCategory } from "../src/model/categories";
import { addCountType } from "../src/model/countTypes";
import { createProject, defaultDocument } from "../src/model/layers";
import { FIELD_KEY_MAX_LENGTH, FIELD_KEY_PATTERN } from "../src/model/fields";
import { validateProject } from "../src/model/integrity";
import type {
  FieldDefinition,
  Project,
  ScheduleDefinition,
  TakeoffTemplate,
  TakeoffTemplateSnapshot,
} from "../src/model/types";
import {
  applyPlan,
  createTakeoffTemplate,
  executeTakeoffTemplate,
  snapshotFromProject,
  takeoffTemplateConflictKey,
} from "../src/features/takeoffTemplates";
import { withTestPageIds } from "./helpers/pages";

const NOW = "2026-01-01T00:00:00.000Z";

function makeProject(): Project {
  const project = withTestPageIds(createProject(defaultDocument("Plan.pdf", 2)));
  project.settings.lengthUnit = "m";
  project.settings.areaUnit = "m2";
  return project;
}

const FIRE_FIELD: FieldDefinition = {
  id: "field_fire_test",
  key: "fire_class",
  label: "Fire class test",
  type: "enum",
  scope: "measurement",
  options: [
    { id: "EI30", label: "EI 30" },
    { id: "EI60", label: "EI 60" },
  ],
  order: 0,
};

function sourceProject(): {
  project: Project;
  categoryId: string;
  countTypeId: string;
  fieldId: string;
  fieldSetId: string;
  scheduleId: string;
} {
  const project = makeProject();
  const category = addCategory(project, "DoorsQ")!;
  category.wastePercent = 5;
  category.roundingStep = 0.5;
  category.summaryRole = "floor";
  const countType = addCountType(project, "Access panel Q", "fixture")!;
  countType.summaryRole = "fixture";
  project.fieldDefinitions.push(structuredClone(FIRE_FIELD));
  project.fieldSets.push({
    id: "fset_fire_test",
    name: "Fire door Q",
    scope: "measurement",
    fieldIds: ["field_fire_test"],
  });
  project.schedules.push({
    id: "sched_doors_test",
    name: "Doors Q",
    source: "measurements",
    rowMode: "items",
    columns: [
      { id: "col_label", field: "label", visible: true },
      { id: "col_fire", field: "custom:field_fire_test", visible: true },
      { id: "col_category", field: "category", visible: true },
    ],
    filters: {
      categoryIds: [category.id],
      countTypes: [countType.id],
      custom: [{ fieldId: "field_fire_test", op: "eq", value: "EI30" }],
    },
    createdAt: NOW,
    updatedAt: NOW,
  });
  project.settings.quantity = {
    defaultCategoryId: category.id,
    wastePercent: 5,
    roundingStep: 0.5,
  };
  return {
    project,
    categoryId: category.id,
    countTypeId: countType.id,
    fieldId: "field_fire_test",
    fieldSetId: "fset_fire_test",
    scheduleId: "sched_doors_test",
  };
}

function selectionFor(ids: ReturnType<typeof sourceProject>) {
  return {
    categoryIds: [ids.categoryId],
    countTypeIds: ["door", ids.countTypeId],
    fieldDefinitionIds: [ids.fieldId],
    fieldSetIds: [ids.fieldSetId],
    scheduleIds: [ids.scheduleId],
  };
}

function handTemplate(snapshot: Partial<TakeoffTemplateSnapshot>): TakeoffTemplate {
  return {
    id: "template_hand",
    name: "Hand built",
    snapshot: {
      version: 1,
      categories: [],
      countTypes: [],
      fieldDefinitions: [],
      fieldSets: [],
      schedules: [],
      ...snapshot,
    },
  };
}

function sequentialIds() {
  let next = 0;
  return (prefix: string) => `${prefix}_new${++next}`;
}

describe("snapshotFromProject", () => {
  it("copies selected definitions by value, in project order, with a version stamp", () => {
    const source = sourceProject();
    const second = addCategory(source.project, "Second Q")!;
    const snapshot = snapshotFromProject(source.project, {
      ...selectionFor(source),
      categoryIds: [second.id, source.categoryId],
      countTypeIds: [source.countTypeId, "door", "count_missing"],
    });
    expect(snapshot.version).toBe(1);
    expect(snapshot.categories.map((entry) => entry.id)).toEqual([source.categoryId, second.id]);
    expect(snapshot.countTypes.map((entry) => entry.id)).toEqual(["door", source.countTypeId]);
    expect(snapshot.fieldSets[0].fieldIds).toEqual([source.fieldId]);
    expect(snapshot.summary).toEqual(source.project.settings.summary);
    expect(snapshot.quantity).toEqual(source.project.settings.quantity);

    // Deep-copy isolation in both directions.
    snapshot.categories[0].name = "Mutated snapshot";
    snapshot.fieldDefinitions[0].options![0].label = "Mutated";
    snapshot.schedules[0].filters.categoryIds![0] = "mutated";
    expect(source.project.categories.find((entry) => entry.id === source.categoryId)?.name).toBe(
      "DoorsQ",
    );
    expect(source.project.fieldDefinitions[0].options![0].label).toBe("EI 30");
    expect(source.project.schedules[0].filters.categoryIds).toEqual([source.categoryId]);
    source.project.fieldSets[0].fieldIds.push("field_later");
    expect(snapshot.fieldSets[0].fieldIds).toEqual([source.fieldId]);
  });

  it("omits summary and quantity only when asked, and stamps template ids", () => {
    const source = sourceProject();
    const snapshot = snapshotFromProject(source.project, {
      ...selectionFor(source),
      includeSummary: false,
      includeQuantitySettings: false,
    });
    expect(snapshot.summary).toBeUndefined();
    expect(snapshot.quantity).toBeUndefined();

    const template = createTakeoffTemplate(source.project, "  Doors  ", selectionFor(source), {
      createId: (prefix) => `${prefix}_fixed`,
    });
    expect(template.id).toBe("takeoffTemplate_fixed");
    expect(template.name).toBe("Doors");
    expect(template.snapshot.version).toBe(1);
  });
});

describe("applyPlan", () => {
  it("reuses everything when the snapshot came from the same project", () => {
    const source = sourceProject();
    const template = createTakeoffTemplate(source.project, "Same", selectionFor(source), {
      createId: () => "template_same",
    });
    const plan = applyPlan(source.project, template, { createId: sequentialIds() });
    expect(plan.conflicts).toEqual([]);
    expect(plan.create.categories).toEqual([]);
    expect(plan.create.countTypes).toEqual([]);
    expect(plan.create.fieldDefinitions).toEqual([]);
    expect(plan.create.fieldSets).toEqual([]);
    expect(plan.create.schedules).toEqual([]);
    expect(plan.create.summary).toBeUndefined();
    expect(plan.create.quantitySettings).toBeUndefined();
    expect(plan.idMap.categories[source.categoryId]).toBe(source.categoryId);
    expect(plan.idMap.fieldDefinitions[source.fieldId]).toBe(source.fieldId);
    expect(plan.reuse.map((entry) => entry.kind)).toEqual(
      expect.arrayContaining([
        "category",
        "countType",
        "fieldDefinition",
        "fieldSet",
        "schedule",
        "summary",
        "quantitySettings",
      ]),
    );
  });

  it("creates fresh clones with remapped references and never mutates its inputs", () => {
    const source = sourceProject();
    const template = createTakeoffTemplate(source.project, "Fresh", selectionFor(source), {
      createId: () => "template_fresh",
    });
    const target = makeProject();
    const beforeProject = JSON.stringify(target);
    const beforeTemplate = JSON.stringify(template);

    const plan = applyPlan(target, template, { createId: sequentialIds() });

    expect(JSON.stringify(target)).toBe(beforeProject);
    expect(JSON.stringify(template)).toBe(beforeTemplate);
    expect(plan.conflicts).toEqual([]);

    const category = plan.create.categories[0];
    expect(category.id).not.toBe(source.categoryId);
    expect(category.name).toBe("DoorsQ");
    expect(category.wastePercent).toBe(5);
    expect(category.summaryRole).toBe("floor");

    // The built-in door reuses by stable id; only the custom type is created.
    expect(plan.reuse).toContainEqual({ kind: "countType", snapshotId: "door", projectId: "door" });
    expect(plan.create.countTypes).toHaveLength(1);
    expect(plan.create.countTypes[0].id).not.toBe(source.countTypeId);

    const field = plan.create.fieldDefinitions[0];
    expect(field.id).not.toBe(source.fieldId);
    expect(field.key).toBe("fire_class");
    expect(field.options).toEqual(FIRE_FIELD.options);

    const fieldSet = plan.create.fieldSets[0];
    expect(fieldSet.id).not.toBe(source.fieldSetId);
    expect(fieldSet.fieldIds).toEqual([field.id]);

    const schedule = plan.create.schedules[0];
    expect(schedule.id).not.toBe(source.scheduleId);
    expect(schedule.columns.map((column) => column.id)).not.toContain("col_fire");
    expect(schedule.columns.find((column) => column.field.startsWith("custom:"))?.field).toBe(
      `custom:${field.id}`,
    );
    expect(schedule.filters.categoryIds).toEqual([category.id]);
    expect(schedule.filters.countTypes).toEqual([plan.create.countTypes[0].id]);
    expect(schedule.filters.custom?.[0].fieldId).toBe(field.id);

    expect(plan.create.quantitySettings).toEqual({
      defaultCategoryId: category.id,
      wastePercent: 5,
      roundingStep: 0.5,
    });
    expect(plan.idMap.fieldDefinitions[source.fieldId]).toBe(field.id);
    expect(plan.idMap.schedules[source.scheduleId]).toBe(schedule.id);
  });

  it("is deterministic for a deterministic id factory", () => {
    const source = sourceProject();
    const template = createTakeoffTemplate(source.project, "Fresh", selectionFor(source), {
      createId: () => "template_fresh",
    });
    const first = applyPlan(makeProject(), template, { createId: sequentialIds() });
    const second = applyPlan(makeProject(), template, { createId: sequentialIds() });
    // The two target projects have different generated default ids, but the
    // plan only depends on the snapshot and the factory sequence.
    expect(second.create).toEqual(first.create);
    expect(second.idMap).toEqual(first.idMap);
  });

  it("creates a missing built-in count type under its stable id", () => {
    const target = makeProject();
    target.countTypes = target.countTypes.filter((entry) => entry.id !== "door");
    const template = handTemplate({
      countTypes: [{ id: "door", label: "Door", glyph: "door" }],
    });
    const plan = applyPlan(target, template, { createId: sequentialIds() });
    expect(plan.conflicts).toEqual([]);
    expect(plan.create.countTypes).toEqual([{ id: "door", label: "Door", glyph: "door" }]);
  });

  it("reports same-id, same-label and same-key conflicts instead of merging", () => {
    const target = makeProject();
    target.fieldDefinitions.push({
      id: "field_existing",
      key: "fire_class",
      label: "Fire class",
      type: "text",
      scope: "measurement",
      order: 0,
    });
    const template = handTemplate({
      categories: [{ id: "cat_snapshot", name: "Floor", wastePercent: 99 }],
      countTypes: [{ id: "door", label: "Door", glyph: "window" }],
      fieldDefinitions: [
        {
          id: "field_snapshot",
          key: "fire_class",
          label: "Fire class",
          type: "enum",
          scope: "measurement",
          options: [{ id: "EI30", label: "EI 30" }],
          order: 0,
        },
        {
          id: "field_label_twin",
          key: "other_key",
          label: "Fire class",
          type: "text",
          scope: "measurement",
          order: 1,
        },
      ],
    });

    const plan = applyPlan(target, template, { createId: sequentialIds() });
    expect(plan.create.categories).toEqual([]);
    expect(plan.create.countTypes).toEqual([]);
    expect(plan.create.fieldDefinitions).toEqual([]);
    expect(plan.conflicts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: "category", reason: "same-label-different-content" }),
        expect.objectContaining({ kind: "countType", reason: "same-id-different-content" }),
        expect.objectContaining({ kind: "fieldDefinition", reason: "same-key-different-content" }),
        expect.objectContaining({
          kind: "fieldDefinition",
          reason: "same-label-different-content",
        }),
      ]),
    );
    expect(plan.conflicts).toHaveLength(4);
  });

  it("keeps generated field keys unique against pending snapshot fields and within 80 characters", () => {
    const longKey = "b".repeat(FIELD_KEY_MAX_LENGTH);
    const target = makeProject();
    target.fieldDefinitions.push(
      {
        id: "field_x",
        key: "x",
        label: "Project X",
        type: "text",
        scope: "measurement",
        order: 0,
      },
      {
        id: "field_long",
        key: longKey,
        label: "Project long",
        type: "text",
        scope: "measurement",
        order: 1,
      },
    );
    const template = handTemplate({
      fieldDefinitions: [
        {
          id: "field_x_snap",
          key: "x",
          label: "X",
          type: "text",
          scope: "measurement",
          order: 0,
        },
        {
          id: "field_x2_snap",
          key: "x_2",
          label: "X 2",
          type: "text",
          scope: "measurement",
          order: 1,
        },
        {
          id: "field_long_snap",
          key: longKey,
          label: "Long",
          type: "text",
          scope: "measurement",
          order: 2,
        },
      ],
      fieldSets: [
        {
          id: "fset_tricky",
          name: "Tricky",
          scope: "measurement",
          fieldIds: ["field_x_snap", "field_x2_snap", "field_long_snap"],
        },
      ],
    });
    const choices = {
      [takeoffTemplateConflictKey("fieldDefinition", "field_x_snap")]: "create" as const,
      [takeoffTemplateConflictKey("fieldDefinition", "field_long_snap")]: "create" as const,
    };
    const first = applyPlan(target, template, {
      createId: sequentialIds(),
      conflictChoices: choices,
    });
    const second = applyPlan(target, template, {
      createId: sequentialIds(),
      conflictChoices: choices,
    });
    expect(first.conflicts.filter((entry) => entry.kind === "fieldDefinition")).toEqual([]);
    expect(second.create.fieldDefinitions).toEqual(first.create.fieldDefinitions);
    const created = first.create.fieldDefinitions;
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

    const result = executeTakeoffTemplate(target, template, {
      createId: sequentialIds(),
      conflictChoices: choices,
      storeTemplate: false,
    });
    expect(result.applied).toBe(true);
    const projectKeys = target.fieldDefinitions.map((field) => `${field.scope}:${field.key}`);
    expect(new Set(projectKeys).size).toBe(projectKeys.length);
    expect(target.fieldDefinitions.every((field) => FIELD_KEY_PATTERN.test(field.key))).toBe(true);
    expect(target.fieldDefinitions.find((field) => field.key === "x")?.label).toBe("Project X");
    expect(target.fieldDefinitions.find((field) => field.key === "x_3")).toBeTruthy();
    const codes = validateProject(target).map((issue) => issue.code);
    expect(codes).not.toContain("duplicateFieldKey");
    expect(codes).not.toContain("invalidFieldKey");

    // Ordinary creation also never emits a duplicate key, even for a
    // hand-authored snapshot that repeats a key.
    const duplicateTemplate = handTemplate({
      fieldDefinitions: [
        {
          id: "field_dup_a",
          key: "dup",
          label: "Dup A",
          type: "text",
          scope: "measurement",
          order: 0,
        },
        {
          id: "field_dup_b",
          key: "dup",
          label: "Dup B",
          type: "text",
          scope: "measurement",
          order: 1,
        },
      ],
    });
    const duplicatePlan = applyPlan(makeProject(), duplicateTemplate, {
      createId: sequentialIds(),
    });
    const duplicateKeys = duplicatePlan.create.fieldDefinitions.map((field) => field.key);
    expect(duplicateKeys).toHaveLength(2);
    expect(new Set(duplicateKeys).size).toBe(2);
    expect(duplicateKeys.every((key) => FIELD_KEY_PATTERN.test(key))).toBe(true);
  });

  it("reports unresolved snapshot references instead of creating dangling definitions", () => {
    const target = makeProject();
    const template = handTemplate({
      fieldSets: [
        {
          id: "fset_dangling",
          name: "Dangling Q",
          scope: "measurement",
          fieldIds: ["field_missing_q"],
        },
      ],
      schedules: [
        {
          id: "sched_dangling",
          name: "Dangling schedule Q",
          source: "measurements",
          rowMode: "items",
          columns: [{ id: "col_custom", field: "custom:field_missing_q", visible: true }],
          filters: { categoryIds: ["cat_missing_q"] },
          createdAt: NOW,
          updatedAt: NOW,
        },
      ] satisfies ScheduleDefinition[],
    });

    const plan = applyPlan(target, template, { createId: sequentialIds() });
    expect(plan.create.fieldSets).toEqual([]);
    expect(plan.create.schedules).toEqual([]);
    expect(plan.conflicts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: "fieldSet", reason: "unresolved-reference" }),
        expect.objectContaining({ kind: "schedule", reason: "unresolved-reference" }),
      ]),
    );
  });
});
