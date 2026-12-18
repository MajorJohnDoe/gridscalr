import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseProjectWithReport, serializeProject } from "../src/io/projectFile";
import { normalizeToolChest, normalizeToolSets } from "../src/io/projectFile/toolChest";
import { compareProjectShape, projectShape, validateProject } from "../src/model/integrity";
import type { Project } from "../src/model/types";
import { SCHEMA_VERSION } from "../src/model/types";

const SCHEMA_29 = readFileSync(
  new URL("../fixtures/legacy/schema-29.gridscalr", import.meta.url),
  "utf8",
);
const SCHEMA_30 = readFileSync(
  new URL("../fixtures/legacy/schema-30.gridscalr", import.meta.url),
  "utf8",
);

function rawFixture(text: string): Record<string, unknown> {
  return JSON.parse(text) as Record<string, unknown>;
}

function stable(project: Project): string {
  return JSON.stringify({ ...project, updatedAt: "fixed" });
}

function findItem(project: Project, id: string) {
  return project.layers.flatMap((layer) => layer.items).find((item) => item.id === id);
}

function findRawItem(raw: Record<string, unknown>, id: string): Record<string, unknown> {
  for (const layer of raw.layers as Array<Record<string, unknown>>) {
    const item = (layer.items as Array<Record<string, unknown>>).find((entry) => entry.id === id);
    if (item) return item;
  }
  throw new Error(`missing fixture item ${id}`);
}

function schema30Project(): Project {
  return parseProjectWithReport(SCHEMA_30).project;
}

describe("schema 29 → 30 migration", () => {
  it("adds no tool chest and no dynamic text to a schema 29 project", () => {
    const { project, report } = parseProjectWithReport(SCHEMA_29);
    expect(SCHEMA_VERSION).toBe(33);
    expect(report.migratedFrom).toBe(29);
    expect(project.schemaVersion).toBe(33);
    expect(project.toolChest).toBeUndefined();
    expect(project.layers.flatMap((layer) => layer.items).every((item) => !item.dynamicText)).toBe(
      true,
    );
    expect(project.takeoffTemplates).toHaveLength(1);
    expect(
      project.layers.flatMap((layer) => layer.items).some((item) => item.excludedFromTakeoff),
    ).toBe(true);
    expect(validateProject(project).filter((issue) => issue.code.includes("Tool"))).toEqual([]);
  });

  it("counts and ignores anachronistic tool sets and dynamic text in a pre-30 file", () => {
    const raw = rawFixture(SCHEMA_29);
    raw.toolChest = {
      version: 1,
      sets: [
        {
          id: "set_old",
          name: "Old set",
          icon: "toolbox",
          tags: [],
          favorite: false,
          order: 0,
          revision: 1,
          updatedAt: "2026-01-01T00:00:00.000Z",
          tools: [
            {
              id: "tool_a",
              name: "A",
              type: "measure",
              mode: "properties",
              tags: [],
              favorite: false,
              createdAt: "2026-01-01T00:00:00.000Z",
              updatedAt: "2026-01-01T00:00:00.000Z",
            },
            {
              id: "tool_b",
              name: "B",
              type: "symbol",
              mode: "properties",
              tags: [],
              favorite: false,
              createdAt: "2026-01-01T00:00:00.000Z",
              updatedAt: "2026-01-01T00:00:00.000Z",
            },
          ],
        },
      ],
    };
    findRawItem(raw, "item_stamp").dynamicText = {
      template: "Reviewed {user}",
      resolved: "Reviewed Anna",
      resolvedAt: "2026-01-01T00:00:00.000Z",
    };
    const { project, report } = parseProjectWithReport(JSON.stringify(raw));
    expect(project.toolChest).toBeUndefined();
    expect(findItem(project, "item_stamp")?.dynamicText).toBeUndefined();
    expect(report.dropped).toContainEqual({ code: "droppedToolSet", count: 1 });
    expect(report.dropped).toContainEqual({ code: "droppedTool", count: 2 });
    expect(report.dropped).toContainEqual({ code: "droppedDynamicText", count: 1 });
  });

  it("is deterministic on repeated loads and round trips", () => {
    const first = schema30Project();
    const second = schema30Project();
    expect(stable(first)).toBe(stable(second));
    const roundTrip = parseProjectWithReport(serializeProject(first)).project;
    expect(roundTrip.toolChest).toEqual(first.toolChest);
    expect(roundTrip.layers).toEqual(first.layers);
    expect(stable(roundTrip)).toBe(stable(first));
  });
});

describe("schema 30 fixture and integrity", () => {
  it("loads the fixture tool set and dynamic text through the normalizer", () => {
    const project = schema30Project();
    expect(project.toolChest?.version).toBe(1);
    const set = project.toolChest!.sets[0];
    expect(set.id).toBe("toolset_fixture");
    expect(set.icon).toBe("toolbox");
    expect(set.color).toBe("#1971c2");
    expect(set.tools.map((tool) => tool.type)).toEqual(["measure", "stamp", "templateRef"]);
    expect(set.tools[2].templateRef).toEqual({
      owner: "project",
      templateId: "template_doors_floors",
    });
    expect(project.toolChest?.sets[0].tools[1].payload?.itemTemplate?.dynamicText?.template).toBe(
      "Reviewed {user} {date}",
    );
    expect(findItem(project, "item_stamp")?.dynamicText).toEqual({
      template: "APPROVED {date}",
      resolved: "APPROVED 2026-01-01",
      resolvedAt: "2026-01-01T00:00:00.000Z",
    });
    expect(findItem(project, "item_stamp")?.text).toBe("APPROVED 2026-01-01");
    const relevant = validateProject(project).filter((issue) =>
      ["toolChest", "toolSet", "tool"].includes(issue.entity?.kind ?? ""),
    );
    expect(relevant).toEqual([]);
  });

  it("reports ids, icons, colours, copiedFrom, template refs and dynamic text", () => {
    const project = schema30Project();
    const set = project.toolChest!.sets[0];
    set.tools.push(structuredClone(set.tools[0]));
    set.icon = "not-an-icon";
    set.color = "#000000";
    set.copiedFrom = {
      store: "local",
      setId: "",
      revision: -1,
      exportedAt: "not-a-date",
    } as never;
    set.tools[2].templateRef = { owner: "local", templateId: "missing" };
    const stamp = findItem(project, "item_stamp")!;
    stamp.dynamicText = {
      template: "Bad {unknown}",
      resolved: "Bad",
      resolvedAt: "not-a-date",
    };
    const text = findItem(project, "item_text")!;
    text.dynamicText = {
      template: "Bad {user}",
      resolved: "Bad",
      resolvedAt: "2026-01-01T00:00:00.000Z",
    };
    const codes = validateProject(project).map((issue) => issue.code);
    expect(codes).toContain("duplicateToolId");
    expect(codes).toContain("invalidToolSetIcon");
    expect(codes).toContain("invalidToolSetColor");
    expect(codes).toContain("invalidToolSetCopiedFrom");
    expect(codes).toContain("missingToolTemplateRef");
    expect(codes).toContain("invalidDynamicText");
  });

  it("reports missing project template references and dangling payload references", () => {
    const project = schema30Project();
    project.takeoffTemplates = [];
    const measure = project.toolChest!.sets[0].tools[0];
    measure.payload!.categoryId = "missing_category";
    measure.payload!.measurementKind = "bogus" as never;
    const codes = validateProject(project).map((issue) => issue.code);
    expect(codes).toContain("missingToolTemplateRef");
    expect(codes).toContain("missingToolCategory");
    expect(codes).toContain("invalidToolMeasurementKind");
  });

  it("compares tool-chest and dynamic-text counts in the round-trip shape", () => {
    const project = schema30Project();
    const shape = projectShape(project);
    expect(shape.toolChestSets).toBe(1);
    expect(shape.toolChestTools).toBe(3);
    expect(shape.dynamicTexts).toBe(1);
    const stripped = structuredClone(project);
    delete stripped.toolChest;
    findItem(stripped, "item_stamp")!.dynamicText = undefined;
    const codes = compareProjectShape(project, stripped).map((issue) => issue.code);
    expect(codes).toEqual([
      "roundTripToolChestSets",
      "roundTripToolChestTools",
      "roundTripDynamicTexts",
    ]);
  });
});

describe("schema 30 normalization", () => {
  it("repairs duplicates, icons, colours and copiedFrom deterministically and reports them", () => {
    const reports: string[] = [];
    const sets = normalizeToolSets(
      [
        {
          id: "set_a",
          name: "Set A",
          icon: "bogus",
          color: "#000000",
          tags: ["a", "A", ""],
          order: 0,
          revision: 2,
          copiedFrom: { store: "elsewhere", setId: "", revision: -2 },
          updatedAt: "2026-01-01T00:00:00.000Z",
          tools: [
            {
              id: "tool_a",
              name: "One",
              type: "measure",
              mode: "properties",
              tags: [],
              favorite: false,
              createdAt: "2026-01-01T00:00:00.000Z",
              updatedAt: "2026-01-01T00:00:00.000Z",
            },
            {
              id: "tool_a",
              name: "Two",
              type: "stamp",
              mode: "copy",
              payload: {
                itemTemplate: {
                  kind: "stamp",
                  points: [{ x: 0, y: 0 }],
                  color: "#2f9e44",
                  strokeWidth: 2,
                  text: "Ok",
                },
              },
              tags: [],
              favorite: false,
              createdAt: "2026-01-01T00:00:00.000Z",
              updatedAt: "2026-01-01T00:00:00.000Z",
            },
            {
              id: "tool_image",
              name: "Image copy",
              type: "shape",
              mode: "copy",
              payload: { itemTemplate: { kind: "image", points: [{ x: 0, y: 0 }] } },
              tags: [],
              favorite: false,
              createdAt: "2026-01-01T00:00:00.000Z",
              updatedAt: "2026-01-01T00:00:00.000Z",
            },
          ],
        },
        { id: "set_a", name: "Set B" },
      ],
      (code) => reports.push(code),
    );
    expect(sets.map((set) => set.id)).toEqual(["set_a", "set_a_2"]);
    expect(sets[0].icon).toBe("toolbox");
    expect(sets[0].color).toBeUndefined();
    expect(sets[0].copiedFrom).toBeUndefined();
    expect(sets[0].tags).toEqual(["a"]);
    expect(sets[0].tools.map((tool) => tool.id)).toEqual(["tool_a", "tool_a_2"]);
    expect(sets[0].tools.some((tool) => tool.name === "Image copy")).toBe(false);
    expect(reports).toEqual(
      expect.arrayContaining([
        "repairedToolSetId",
        "repairedToolSetIcon",
        "repairedToolSetColor",
        "repairedToolSetCopiedFrom",
        "repairedToolTags",
        "repairedToolId",
        "droppedTool",
      ]),
    );
  });

  it("drops a tool chest with an unknown version and omits an empty one", () => {
    const reports: string[] = [];
    expect(
      normalizeToolChest({ version: 2, sets: [] }, (code) => reports.push(code)),
    ).toBeUndefined();
    expect(reports).toContain("droppedToolChest");
    expect(normalizeToolChest({ version: 1, sets: [] })).toBeUndefined();
    expect(normalizeToolChest(undefined)).toBeUndefined();
  });
});
