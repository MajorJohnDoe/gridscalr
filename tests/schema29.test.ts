import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseProjectWithReport, serializeProject } from "../src/io/projectFile";
import { compareProjectShape, projectShape, validateProject } from "../src/model/integrity";
import type { Project } from "../src/model/types";
import { SCHEMA_VERSION } from "../src/model/types";

const SCHEMA_28 = readFileSync(
  new URL("../fixtures/legacy/schema-28.gridscalr", import.meta.url),
  "utf8",
);
const SCHEMA_29 = readFileSync(
  new URL("../fixtures/legacy/schema-29.gridscalr", import.meta.url),
  "utf8",
);

function rawFixture(text: string): Record<string, unknown> {
  return JSON.parse(text) as Record<string, unknown>;
}

function stableJson(project: Project): string {
  return JSON.stringify({ ...project, updatedAt: "fixed" });
}

function codes(project: Project): string[] {
  // Pre-31 fixture assets legitimately have no content hash yet; the doctor
  // reports that additive schema 31 warning until a later edit/export hashes it.
  return validateProject(project)
    .map((issue) => issue.code)
    .filter((code) => code !== "missingAssetHash");
}

function findItem(project: Project, id: string) {
  for (const layer of project.layers) {
    const item = layer.items.find((entry) => entry.id === id);
    if (item) return item;
  }
  return undefined;
}

function findRawItem(raw: Record<string, unknown>, id: string): Record<string, unknown> {
  for (const layer of raw.layers as Array<Record<string, unknown>>) {
    const item = (layer.items as Array<Record<string, unknown>>).find((entry) => entry.id === id);
    if (item) return item;
  }
  throw new Error(`missing fixture item ${id}`);
}

function templateOf(raw: Record<string, unknown>): Record<string, unknown> {
  return (raw.takeoffTemplates as Array<Record<string, unknown>>)[0];
}

function snapshotOf(raw: Record<string, unknown>): Record<string, unknown> {
  return templateOf(raw).snapshot as Record<string, unknown>;
}

describe("schema 28 → 29 migration", () => {
  it("adds an empty template list and counts every item, changing nothing else", () => {
    const { project, report } = parseProjectWithReport(SCHEMA_28);
    expect(report.migratedFrom).toBe(28);
    expect(project.schemaVersion).toBe(SCHEMA_VERSION);
    expect(project.takeoffTemplates).toEqual([]);
    expect(
      project.layers
        .flatMap((layer) => layer.items)
        .every((item) => item.excludedFromTakeoff === undefined),
    ).toBe(true);
    expect(project.fieldDefinitions.map((field) => field.key)).toEqual(["fire_class", "condition"]);
    expect(project.schedules.map((schedule) => schedule.id)).toEqual(["sched_rooms"]);
    expect(codes(project)).toEqual([]);
  });

  it("ignores templates and exclusion flags in a pre-29 file and reports them", () => {
    const raw = rawFixture(SCHEMA_28);
    raw.takeoffTemplates = [
      {
        id: "template_old",
        name: "Old",
        snapshot: {
          version: 1,
          categories: [],
          countTypes: [],
          fieldDefinitions: [],
          fieldSets: [],
          schedules: [],
        },
      },
    ];
    findRawItem(raw, "item_measure").excludedFromTakeoff = true;

    const { project, report } = parseProjectWithReport(JSON.stringify(raw));
    expect(project.takeoffTemplates).toEqual([]);
    expect(findItem(project, "item_measure")?.excludedFromTakeoff).toBeUndefined();
    expect(report.dropped).toContainEqual({ code: "droppedTakeoffTemplate", count: 1 });
    expect(report.dropped).toContainEqual({ code: "droppedItemTakeoffExclusion", count: 1 });
  });
});

describe("schema 29 round trip and determinism", () => {
  it("round-trips the template and the excluded item", () => {
    const first = parseProjectWithReport(SCHEMA_29).project;
    const roundTrip = parseProjectWithReport(serializeProject(first)).project;
    expect(roundTrip.takeoffTemplates).toEqual(first.takeoffTemplates);
    expect(roundTrip.takeoffTemplates).toHaveLength(1);
    expect(findItem(roundTrip, "item_area")?.excludedFromTakeoff).toBe(true);
    expect(compareProjectShape(first, roundTrip)).toEqual([]);
    expect(projectShape(first)).toMatchObject({ takeoffTemplates: 1 });
    expect(stableJson(roundTrip)).toBe(stableJson(first));
    expect(codes(first)).toEqual([]);
  });

  it("migrates the schema 29 fixture deterministically", () => {
    const first = parseProjectWithReport(SCHEMA_29).project;
    const second = parseProjectWithReport(SCHEMA_29).project;
    expect(stableJson(second)).toBe(stableJson(first));
    expect(second.takeoffTemplates).toEqual(first.takeoffTemplates);
  });

  it("keeps only an explicit true exclusion flag", () => {
    const raw = rawFixture(SCHEMA_29);
    findRawItem(raw, "item_measure").excludedFromTakeoff = false;
    findRawItem(raw, "item_count").excludedFromTakeoff = "yes";

    const { project } = parseProjectWithReport(JSON.stringify(raw));
    expect(findItem(project, "item_measure")?.excludedFromTakeoff).toBeUndefined();
    expect(findItem(project, "item_count")?.excludedFromTakeoff).toBeUndefined();
    expect(findItem(project, "item_area")?.excludedFromTakeoff).toBe(true);
  });

  it("drops unknown snapshot fields at parse like its siblings", () => {
    const raw = rawFixture(SCHEMA_29);
    templateOf(raw).bogus = 1;
    snapshotOf(raw).bogus = 2;
    const categories = snapshotOf(raw).categories as Array<Record<string, unknown>>;
    categories[0].bogus = 3;

    const { project } = parseProjectWithReport(JSON.stringify(raw));
    const template = project.takeoffTemplates![0] as unknown as Record<string, unknown>;
    expect(template.bogus).toBeUndefined();
    expect((template.snapshot as Record<string, unknown>).bogus).toBeUndefined();
    const category = (template.snapshot as { categories: Array<Record<string, unknown>> })
      .categories[0];
    expect(category.bogus).toBeUndefined();
  });
});

describe("schema 29 template integrity", () => {
  it("keeps dangling snapshot references and reports them as validator issues", () => {
    const raw = rawFixture(SCHEMA_29);
    const snapshot = snapshotOf(raw);
    (snapshot.fieldSets as Array<Record<string, unknown>>)[0].fieldIds = ["field_missing"];
    const schedules = snapshot.schedules as Array<Record<string, unknown>>;
    (schedules[0].columns as Array<Record<string, unknown>>).push({
      id: "col_custom_missing",
      field: "custom:field_missing",
      visible: true,
    });
    schedules[0].filters = {
      categoryIds: ["cat_missing"],
      custom: [{ fieldId: "field_missing", op: "eq", value: "x" }],
    };
    (snapshot.quantity as Record<string, unknown>).defaultCategoryId = "cat_missing";

    const { project, report } = parseProjectWithReport(JSON.stringify(raw));
    const template = project.takeoffTemplates![0];
    // Nothing was silently dropped or remapped at parse time.
    expect(template.snapshot.fieldSets[0].fieldIds).toEqual(["field_missing"]);
    expect(template.snapshot.schedules[0].filters.categoryIds).toEqual(["cat_missing"]);
    expect(
      report.dropped.some((entry) => entry.code === "droppedTakeoffTemplateFieldSetField"),
    ).toBe(false);
    const found = codes(project);
    expect(found).toContain("missingTakeoffTemplateFieldSetField");
    expect(found).toContain("invalidTakeoffTemplateScheduleField");
    expect(found).toContain("missingTakeoffTemplateScheduleFilterCategory");
    expect(found).toContain("missingTakeoffTemplateScheduleFilterField");
    expect(found).toContain("missingTakeoffTemplateQuantityCategory");
    expect(report.issues.map((issue) => issue.code)).toContain(
      "missingTakeoffTemplateFieldSetField",
    );
  });

  it("reports duplicate template and snapshot category ids in memory", () => {
    const project = parseProjectWithReport(SCHEMA_29).project;
    project.takeoffTemplates!.push(structuredClone(project.takeoffTemplates![0]));
    project.takeoffTemplates![0].snapshot.categories.push(
      structuredClone(project.takeoffTemplates![0].snapshot.categories[0]),
    );
    const found = codes(project);
    expect(found).toContain("duplicateTakeoffTemplateId");
    expect(found).toContain("duplicateTakeoffTemplateCategoryId");
  });

  it("reports an unknown snapshot format version", () => {
    const project = parseProjectWithReport(SCHEMA_29).project;
    (project.takeoffTemplates![0].snapshot as { version: number }).version = 2;
    expect(codes(project)).toContain("invalidTakeoffTemplateVersion");
  });
});
