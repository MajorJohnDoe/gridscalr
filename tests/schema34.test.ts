import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseProject, parseProjectWithReport, serializeProject } from "../src/io/projectFile";
import { validateProject } from "../src/model/integrity";
import type { Project } from "../src/model/types";
import { SCHEMA_VERSION } from "../src/model/types";
import { planRepair } from "../src/features/projectIntegrity";

const SCHEMA_33 = readFileSync(
  new URL("../fixtures/legacy/schema-33.gridscalr", import.meta.url),
  "utf8",
);
const SCHEMA_34 = readFileSync(
  new URL("../fixtures/legacy/schema-34.gridscalr", import.meta.url),
  "utf8",
);

function rawFixture(text = SCHEMA_34): Record<string, unknown> {
  return JSON.parse(text) as Record<string, unknown>;
}

function rawSet(raw: Record<string, unknown>): Record<string, unknown> {
  return (raw.toolChest as { sets: Array<Record<string, unknown>> }).sets[0];
}

function rawTools(raw: Record<string, unknown>): Array<Record<string, unknown>> {
  return rawSet(raw).tools as Array<Record<string, unknown>>;
}

function issueCodes(project: Project): string[] {
  return validateProject(project).map((issue) => issue.code);
}

function stable(project: Project): string {
  return JSON.stringify({ ...project, updatedAt: "fixed" });
}

describe("schema 33 → 34 migration", () => {
  it("adds no groups or membership to a schema 33 project and preserves every set and tool", () => {
    const { project, report } = parseProjectWithReport(SCHEMA_33);
    expect(SCHEMA_VERSION).toBe(34);
    expect(report.migratedFrom).toBe(33);
    expect(project.schemaVersion).toBe(34);
    expect(report.dropped).toEqual([]);
    expect(report.repaired).toEqual([]);
    const set = project.toolChest!.sets[0];
    expect(set.groups).toBeUndefined();
    expect(set.tools.every((tool) => tool.groupId === undefined)).toBe(true);
    expect(set.tools.map((tool) => tool.id)).toEqual([
      "tool_measure_length",
      "tool_stamp_reviewed",
      "tool_template_ref",
      "tool_image_logo",
      "tool_svg_mark",
      "tool_field_set",
      "tool_selection_mark",
      "tool_raw_svg_badge",
    ]);
    expect(set.tools[1].payload?.textTemplate).toBe("Reviewed {user} {date}");
    expect(set.tools[2].templateRef).toEqual({
      owner: "project",
      templateId: "template_doors_floors",
    });
    expect(set.tools[5].payload?.fieldSet?.fieldSets?.[0]?.id).toBe("fset_fire");
    expect(set.tools[6].payload?.selection?.items).toHaveLength(2);
    expect(set.tools[7].payload?.assetKind).toBe("rawSvg");
    expect(project.assets.asset_raw_svg_badge.kind).toBe("rawSvg");
  });

  it("counts and removes pre-34 subgroup fields found in a schema 33 file", () => {
    const raw = rawFixture(SCHEMA_33);
    rawSet(raw).groups = [
      { id: "toolgroup_a", name: "A", order: 0 },
      { id: "toolgroup_b", name: "B", order: 1 },
    ];
    rawTools(raw)[0].groupId = "toolgroup_a";
    rawTools(raw)[1].groupId = "toolgroup_a";
    const { project, report } = parseProjectWithReport(JSON.stringify(raw));
    expect(report.dropped).toContainEqual({ code: "droppedSchema34ToolGroup", count: 2 });
    expect(report.dropped).toContainEqual({ code: "droppedSchema34ToolGroupRef", count: 2 });
    const set = project.toolChest!.sets[0];
    expect(set.groups).toBeUndefined();
    expect(set.tools.every((tool) => tool.groupId === undefined)).toBe(true);
    expect(issueCodes(project)).toEqual([]);
  });

  it("refuses a schema newer than 34 with projectFile.newerVersion", () => {
    const raw = rawFixture();
    raw.schemaVersion = 35;
    expect(() => parseProject(JSON.stringify(raw))).toThrow(/newer/i);
  });
});

describe("schema 34 subgroups", () => {
  it("loads the schema 34 fixture with groups, membership, validation and deterministic round trip", () => {
    const first = parseProjectWithReport(SCHEMA_34);
    const second = parseProjectWithReport(SCHEMA_34);
    expect(first.report.migratedFrom).toBe(34);
    expect(first.report.dropped).toEqual([]);
    expect(first.report.repaired).toEqual([]);
    expect(first.project.schemaVersion).toBe(34);
    const set = first.project.toolChest!.sets[0];
    expect(set.groups).toEqual([
      { id: "toolgroup_length", name: "Measurements", order: 0 },
      { id: "toolgroup_marks", name: "Marks", order: 1 },
    ]);
    expect(set.tools.find((tool) => tool.id === "tool_measure_length")?.groupId).toBe(
      "toolgroup_length",
    );
    expect(set.tools.find((tool) => tool.id === "tool_stamp_reviewed")?.groupId).toBe(
      "toolgroup_marks",
    );
    expect(set.tools.find((tool) => tool.id === "tool_image_logo")?.groupId).toBeUndefined();
    expect(validateProject(first.project)).toEqual([]);
    expect(stable(second.project)).toBe(stable(first.project));
    const roundTrip = parseProjectWithReport(serializeProject(first.project));
    expect(roundTrip.report.dropped).toEqual([]);
    expect(roundTrip.report.repaired).toEqual([]);
    expect(stable(roundTrip.project)).toBe(stable(first.project));
  });

  it("reports duplicate, missing, cross-set and malformed subgroup references without remapping", () => {
    const raw = rawFixture();
    const sets = (raw.toolChest as { sets: Array<Record<string, unknown>> }).sets;
    const first = sets[0];
    const groups = first.groups as Array<Record<string, unknown>>;
    groups.push({ id: "toolgroup_length", name: "Duplicate", order: 2 });
    (first.tools as Array<Record<string, unknown>>)[0].groupId = "toolgroup_length";
    (first.tools as Array<Record<string, unknown>>)[2].groupId = "group_missing";
    const secondSet: Record<string, unknown> = {
      ...structuredClone(first),
      id: "toolset_second",
      name: "Second set",
      order: 1,
      groups: [{ id: "toolgroup_other", name: "Other", order: 0 }],
    };
    secondSet.tools = (secondSet.tools as Array<Record<string, unknown>>).map((tool) => ({
      ...tool,
      id: `${String(tool.id)}_second`,
    }));
    sets.push(secondSet);
    (first.tools as Array<Record<string, unknown>>)[3].groupId = "toolgroup_other";

    const { project } = parseProjectWithReport(JSON.stringify(raw));
    const set = project.toolChest!.sets[0];
    // Duplicate ids and unknown references are preserved for the doctor.
    expect(set.groups!.filter((group) => group.id === "toolgroup_length")).toHaveLength(2);
    expect(set.tools.find((tool) => tool.id === "tool_template_ref")?.groupId).toBe(
      "group_missing",
    );
    expect(set.tools.find((tool) => tool.id === "tool_image_logo")?.groupId).toBe(
      "toolgroup_other",
    );
    const codes = issueCodes(project);
    expect(codes).toContain("duplicateToolGroupId");
    expect(codes).toContain("missingToolGroup");
    expect(codes).toContain("toolGroupCrossSet");
    // In-memory malformed orders and names are reported too, never rewritten.
    set.groups!.push({ id: "toolgroup_bad_order", name: "Bad order", order: 1.5 });
    set.groups!.push({ id: "toolgroup_no_name", name: "  ", order: 3 });
    const extraCodes = issueCodes(project);
    expect(extraCodes).toContain("invalidToolGroupOrder");
    expect(extraCodes).toContain("missingToolGroupName");

    // Only an explicit repair changes anything: duplicates are renamed after
    // the first, and dangling references are cleared while every tool stays.
    const dup = planRepair(project, ["duplicateIds"]);
    const named = dup.project.toolChest!.sets[0].groups!;
    expect(new Set(named.map((group) => group.id)).size).toBe(named.length);
    expect(named[0].id).toBe("toolgroup_length");
    expect(named.some((group) => group.id === "toolgroup_length_2")).toBe(true);
    expect(dup.plan.changes.some((change) => change.reason === "duplicateToolGroupId")).toBe(true);

    const dangling = planRepair(project, ["danglingReferences"]);
    const repairedSet = dangling.project.toolChest!.sets[0];
    expect(repairedSet.tools.find((tool) => tool.id === "tool_template_ref")?.groupId).toBe(
      undefined,
    );
    expect(repairedSet.tools.find((tool) => tool.id === "tool_image_logo")?.groupId).toBe(
      undefined,
    );
    expect(repairedSet.tools).toHaveLength(set.tools.length);
    expect(repairedSet.groups).toHaveLength(set.groups!.length);
    expect(dangling.plan.changes.some((change) => change.reason === "missingToolGroup")).toBe(true);
    expect(dangling.plan.changes.some((change) => change.reason === "toolGroupCrossSet")).toBe(
      true,
    );
  });

  it("reports malformed subgroup entries and non-string group references as dropped load data", () => {
    const raw = rawFixture();
    rawSet(raw).groups = [
      { id: "toolgroup_ok", name: "Ok", order: 0 },
      { id: "", name: "No id", order: 1 },
      "not an object",
    ];
    rawTools(raw)[0].groupId = 42;
    const { project, report } = parseProjectWithReport(JSON.stringify(raw));
    expect(report.dropped).toContainEqual({ code: "droppedToolGroup", count: 2 });
    expect(report.dropped).toContainEqual({ code: "droppedToolGroupReference", count: 1 });
    const set = project.toolChest!.sets[0];
    expect(set.groups).toEqual([{ id: "toolgroup_ok", name: "Ok", order: 0 }]);
    expect(set.tools.find((tool) => tool.id === "tool_measure_length")?.groupId).toBeUndefined();
  });
});
