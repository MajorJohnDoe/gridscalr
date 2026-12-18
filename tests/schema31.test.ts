import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseProject, parseProjectWithReport, serializeProject } from "../src/io/projectFile";
import { normalizeToolSets } from "../src/io/projectFile/toolChest";
import {
  assetContentHash,
  parseToolsFile,
  projectResourcesByHash,
  serializeToolsFile,
} from "../src/features/toolChest";
import { compareProjectShape, projectShape, validateProject } from "../src/model/integrity";
import { canonicalJson } from "../src/model/assets";
import {
  SVG_MAX_BYTES,
  isSafeSvgPaint,
  measureSvgElements,
  type SvgArtwork,
  type SvgPathCommand,
  type SvgPrimitive,
} from "../src/model/svgArtwork";
import { validateSvgArtwork } from "../src/model/svgArtworkValidation";
import type { Project, ToolChestTool, ToolSet } from "../src/model/types";
import { SCHEMA_VERSION } from "../src/model/types";

const SCHEMA_30 = readFileSync(
  new URL("../fixtures/legacy/schema-30.gridscalr", import.meta.url),
  "utf8",
);
const SCHEMA_31 = readFileSync(
  new URL("../fixtures/legacy/schema-31.gridscalr", import.meta.url),
  "utf8",
);
const NOW = "2026-01-01T00:00:00.000Z";

function rawFixture(text: string): Record<string, unknown> {
  return JSON.parse(text) as Record<string, unknown>;
}

function stable(project: Project): string {
  return JSON.stringify({ ...project, updatedAt: "fixed" });
}

function schema31Project(): Project {
  return parseProjectWithReport(SCHEMA_31).project;
}

function rawTool(project: Project, setIndex: number, toolIndex: number): Record<string, unknown> {
  const raw = JSON.parse(serializeProject(project)) as {
    toolChest: { sets: Array<{ tools: Array<Record<string, unknown>> }> };
  };
  return raw.toolChest.sets[setIndex].tools[toolIndex];
}

function validArtwork(): SvgArtwork {
  const elements: SvgPrimitive[] = [
    { type: "rect", id: "box", x: 0, y: 0, width: 20, height: 10 },
    { type: "group", id: "g1", children: [{ type: "circle", cx: 5, cy: 5, r: 2 }] },
  ];
  return {
    version: 1,
    viewBox: { x: 0, y: 0, width: 20, height: 10 },
    elements,
    ...measureSvgElements(elements),
  };
}

describe("schema 30 → 31 migration", () => {
  it("adds no tool chest, resources, tools, snapshots or artwork to a schema 30 project", () => {
    const { project, report } = parseProjectWithReport(SCHEMA_30);
    expect(SCHEMA_VERSION).toBe(33);
    expect(report.migratedFrom).toBe(30);
    expect(project.schemaVersion).toBe(33);
    expect(report.dropped).toEqual([]);
    expect(project.toolChest?.sets[0].tools.map((tool) => tool.type)).toEqual([
      "measure",
      "stamp",
      "templateRef",
    ]);
    expect(project.assets.asset_logo.kind).toBeUndefined();
    expect(project.assets.asset_logo.sha256).toBeUndefined();
    expect(project.assets.asset_svg_mark).toBeUndefined();
    expect(project.assets.asset_logo.svg).toBeUndefined();
    // Pre-31 assets stay readable; the doctor reports the missing hash as a warning.
    const issues = validateProject(project);
    expect(issues.some((issue) => issue.code === "missingAssetHash")).toBe(true);
    expect(
      issues.some((issue) => issue.severity === "error" && issue.entity?.kind === "asset"),
    ).toBe(false);
  });

  it("counts and ignores anachronistic schema-31 tools, payload fields and asset fields in a pre-31 file", () => {
    const raw = rawFixture(SCHEMA_30);
    const chest = raw.toolChest as { sets: Array<{ tools: Array<Record<string, unknown>> }> };
    chest.sets[0].tools.push({
      id: "tool_anachronistic",
      name: "Image",
      type: "image",
      mode: "copy",
      payload: { assetHash: "a".repeat(64), assetKind: "png" },
      tags: [],
      favorite: false,
      createdAt: NOW,
      updatedAt: NOW,
    });
    const measurePayload = chest.sets[0].tools[0].payload as Record<string, unknown>;
    measurePayload.assetHash = "b".repeat(64);
    measurePayload.assetKind = "png";
    const assets = raw.assets as Record<string, Record<string, unknown>>;
    assets.asset_logo.kind = "png";
    assets.asset_logo.sha256 = "c".repeat(64);

    const { project, report } = parseProjectWithReport(JSON.stringify(raw));
    expect(report.dropped).toContainEqual({ code: "droppedSchema31Tool", count: 1 });
    expect(report.dropped).toContainEqual({ code: "droppedSchema31ToolPayload", count: 1 });
    expect(report.dropped).toContainEqual({ code: "droppedSchema31AssetField", count: 1 });
    const tools = project.toolChest!.sets[0].tools;
    expect(tools.map((tool) => tool.type)).toEqual(["measure", "stamp", "templateRef"]);
    expect(tools[0].payload?.assetHash).toBeUndefined();
    expect(project.assets.asset_logo.kind).toBeUndefined();
    expect(project.assets.asset_logo.sha256).toBeUndefined();
  });

  it("is deterministic on repeated loads and survives serialize → parse round trips", () => {
    const first = schema31Project();
    const second = schema31Project();
    expect(stable(first)).toBe(stable(second));
    const roundTrip = parseProjectWithReport(serializeProject(first)).project;
    expect(stable(roundTrip)).toBe(stable(first));
    expect(roundTrip.toolChest).toEqual(first.toolChest);
    expect(roundTrip.assets).toEqual(first.assets);
  });
});

describe("schema 31 fixture, assets and integrity", () => {
  it("loads the fixture assets, normalized SVG artwork and Phase 2 tool types cleanly", async () => {
    const project = schema31Project();
    const set = project.toolChest!.sets[0];
    expect(set.tools.map((tool) => tool.type)).toEqual([
      "measure",
      "stamp",
      "templateRef",
      "image",
      "svg",
      "fieldSet",
      "selection",
    ]);
    const logo = project.assets.asset_logo;
    expect(logo.kind).toBe("png");
    expect(logo.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(logo.sha256).toBe(await assetContentHash(logo));
    const svg = project.assets.asset_svg_mark;
    expect(svg.kind).toBe("svg");
    expect(svg.mime).toBe("image/svg+xml");
    expect(svg.data).toBe("");
    expect(svg.svg?.viewBox).toEqual({ x: 0, y: 0, width: 24, height: 24 });
    expect(svg.svg?.elementCount).toBe(3);
    expect(svg.sha256).toBe(
      await assetContentHash({ mime: svg.mime, kind: svg.kind, data: svg.data, svg: svg.svg }),
    );
    const imageTool = set.tools[3];
    expect(imageTool.payload).toMatchObject({
      assetHash: logo.sha256,
      assetKind: "png",
      widthPt: 60,
      heightPt: 40,
      imageMode: "background",
    });
    const svgTool = set.tools[4];
    expect(svgTool.payload).toMatchObject({
      assetHash: svg.sha256,
      assetKind: "svg",
      widthPt: 48,
      heightPt: 48,
    });
    const fieldSetTool = set.tools[5];
    expect(fieldSetTool.payload?.fieldSet?.fieldSets?.[0]?.fieldIds).toEqual(["field_fire"]);
    expect(fieldSetTool.payload?.fieldSet?.defaults).toEqual({ field_fire: "EI30" });
    const selectionTool = set.tools[6];
    expect(selectionTool.payload?.selection?.anchor).toEqual({ x: 10, y: 10 });
    expect(selectionTool.payload?.selection?.items.map((item) => item.kind)).toEqual([
      "rect",
      "text",
    ]);
    const relevant = validateProject(project).filter((issue) =>
      ["asset", "tool", "toolSet", "toolChest"].includes(issue.entity?.kind ?? ""),
    );
    expect(relevant).toEqual([]);
  });

  it("reports duplicate, invalid and missing hashes, invalid kinds/mime and invalid SVG artwork", () => {
    const project = schema31Project();
    project.assets.asset_logo.sha256 = "not-a-hash";
    project.assets.asset_extra = {
      ...structuredClone(project.assets.asset_svg_mark),
      id: "asset_extra",
    };
    project.assets.asset_svg_mark.kind = "png";
    project.assets.asset_no_hash = {
      ...structuredClone(project.assets.asset_extra),
      id: "asset_no_hash",
      sha256: undefined,
    };
    const svgAsset = project.assets.asset_svg_mark;
    svgAsset.svg = {
      ...svgAsset.svg!,
      viewBox: { x: 0, y: 0, width: 0, height: 24 },
      elementCount: 999,
    };
    const codes = validateProject(project).map((issue) => issue.code);
    expect(codes).toContain("invalidAssetHash");
    expect(codes).toContain("invalidAssetKind");
    expect(codes).toContain("duplicateAssetHash");
    expect(codes).toContain("missingAssetHash");
    expect(codes).toContain("invalidSvgArtwork");
  });

  it("reports malformed resource references, missing resources and broken snapshots without dropping data", () => {
    const project = schema31Project();
    const set = project.toolChest!.sets[0];
    const imageTool = set.tools[3];
    const svgTool = set.tools[4];
    const fieldSetTool = set.tools[5];
    const selectionTool = set.tools[6];
    imageTool.payload!.assetHash = "bogus";
    svgTool.payload!.assetHash = "f".repeat(64);
    fieldSetTool.payload!.fieldSet!.fieldSets![0].fieldIds = ["missing_field"];
    fieldSetTool.payload!.fieldSet!.defaults = { missing_field: 1 };
    selectionTool.payload!.selection = {
      version: 1,
      anchor: { x: 0, y: 0 },
      items: [
        {
          kind: "image",
          points: [
            { x: 0, y: 0 },
            { x: 10, y: 10 },
          ],
          color: "#7aa2f7",
          strokeWidth: 1,
          assetHash: "c".repeat(64),
          assetKind: "png",
        },
      ],
    };
    const issues = validateProject(project);
    const issuesByTool = (id: string) =>
      issues
        .filter((issue) => issue.entity?.kind === "tool" && issue.entity.id === id)
        .map((i) => i.code);
    expect(issuesByTool(imageTool.id)).toContain("invalidToolResourceRef");
    expect(issuesByTool(svgTool.id)).toContain("missingToolResource");
    expect(issuesByTool(fieldSetTool.id)).toContain("invalidToolFieldSet");
    expect(issuesByTool(selectionTool.id)).toContain("invalidToolSelection");

    // Invalid references in a loaded file are preserved for the doctor.
    const raw = rawFixture(SCHEMA_31);
    const rawChest = raw.toolChest as { sets: Array<{ tools: Array<Record<string, unknown>> }> };
    const rawImage = rawChest.sets[0].tools[3].payload as Record<string, unknown>;
    rawImage.assetHash = "not-a-hash";
    const loaded = parseProjectWithReport(JSON.stringify(raw)).project;
    const loadedImage = loaded.toolChest!.sets[0].tools[3];
    expect(loadedImage.payload?.assetHash).toBe("not-a-hash");
    expect(
      validateProject(loaded).some(
        (issue) => issue.code === "invalidToolResourceRef" && issue.entity?.id === loadedImage.id,
      ),
    ).toBe(true);
    expect(parseProject(JSON.stringify(raw)).schemaVersion).toBe(33);
  });

  it("validates SVG artwork bounds, limits, style safety and element counts", () => {
    const valid = validArtwork();
    expect(validateSvgArtwork(valid)).toEqual([]);
    expect(validateSvgArtwork({ ...valid, version: 2 })).toContain("invalidSvgArtwork");
    expect(
      validateSvgArtwork({ ...valid, viewBox: { x: 0, y: 0, width: -1, height: 10 } }),
    ).toContain("invalidSvgViewBox");
    expect(validateSvgArtwork({ ...valid, elementCount: 99 })).toContain("invalidSvgElementCount");
    expect(validateSvgArtwork({ ...valid, pathPointCount: 99 })).toContain("invalidSvgPathPoints");
    expect(validateSvgArtwork({ ...valid, maxDepth: 0 })).toContain("invalidSvgDepth");
    expect(
      validateSvgArtwork({
        ...valid,
        elements: [
          {
            type: "rect",
            x: 0,
            y: 0,
            width: 10,
            height: 10,
            style: { fill: "url(javascript:alert(1))" },
          },
        ],
        elementCount: 1,
        pathPointCount: 0,
        maxDepth: 1,
      }),
    ).toContain("invalidSvgStyle");
    expect(isSafeSvgPaint("#e30613")).toBe(true);
    expect(isSafeSvgPaint("url(http://example.com/a.svg)")).toBe(false);
    expect(isSafeSvgPaint("<script>")).toBe(false);
    const overLimit = Array.from({ length: 4001 }, () => ({
      type: "rect" as const,
      x: 0,
      y: 0,
      width: 1,
      height: 1,
    }));
    expect(validateSvgArtwork({ ...valid, elements: overLimit, elementCount: 4001 })).toContain(
      "invalidSvgElementCount",
    );
    let deep: SvgPrimitive = { type: "rect", x: 0, y: 0, width: 1, height: 1 };
    for (let index = 0; index < 34; index += 1) {
      deep = { type: "group", children: [deep] };
    }
    expect(
      validateSvgArtwork({
        ...valid,
        elements: [deep],
        elementCount: 35,
        pathPointCount: 0,
        maxDepth: 35,
      }),
    ).toContain("invalidSvgDepth");
  });

  it("normalizes schema 31 tools and snapshots with bounded arrays and reports repairs", () => {
    const reports: string[] = [];
    const sets = normalizeToolSets(
      [
        {
          id: "set_31",
          name: "Phase 2",
          icon: "toolbox",
          tags: [],
          favorite: false,
          order: 0,
          revision: 1,
          updatedAt: NOW,
          tools: [
            {
              id: "tool_image",
              name: "Image",
              type: "image",
              mode: "copy",
              payload: {
                assetHash: "a".repeat(64),
                assetKind: "png",
                widthPt: 50,
                heightPt: -10,
                imageMode: "background",
              },
              tags: [],
              favorite: false,
              createdAt: NOW,
              updatedAt: NOW,
            },
            {
              id: "tool_field_set",
              name: "Fields",
              type: "fieldSet",
              mode: "apply",
              payload: {
                fieldSet: {
                  version: 1,
                  name: "Fields snapshot",
                  fieldDefinitions: [],
                  fieldSets: [],
                  defaults: { unknown: "kept" },
                },
              },
              tags: [],
              favorite: false,
              createdAt: NOW,
              updatedAt: NOW,
            },
            {
              id: "tool_selection",
              name: "Selection",
              type: "selection",
              mode: "copy",
              payload: {
                selection: {
                  version: 1,
                  anchor: { x: 1, y: 2 },
                  items: [
                    { kind: "text", points: [{ x: 0, y: 0 }], color: "#1a2024", strokeWidth: 1 },
                  ],
                },
              },
              tags: [],
              favorite: false,
              createdAt: NOW,
              updatedAt: NOW,
            },
          ],
        },
      ],
      (code) => reports.push(code),
    );
    const tools = sets[0].tools;
    expect(tools.map((tool) => tool.type)).toEqual(["image", "fieldSet", "selection"]);
    expect(tools[0].payload).toMatchObject({
      assetHash: "a".repeat(64),
      assetKind: "png",
      widthPt: 50,
      imageMode: "background",
    });
    expect(tools[0].payload?.heightPt).toBeUndefined();
    expect(tools[1].payload?.fieldSet?.defaults).toEqual({ unknown: "kept" });
    expect(tools[2].payload?.selection?.items).toHaveLength(1);
    expect(reports).toContain("repairedToolPayload");
  });

  it("enforces the 2 MiB SVG canonical artwork byte limit on the exact boundary", () => {
    const artworkFor = (lines: number): SvgArtwork => {
      const commands: SvgPathCommand[] = [
        { op: "M", points: [{ x: 0, y: 0 }] },
        ...Array.from({ length: lines }, () => ({
          op: "L" as const,
          points: [{ x: 0, y: 0 }] as [{ x: number; y: number }],
        })),
      ];
      return {
        version: 1,
        viewBox: { x: 0, y: 0, width: 10, height: 10 },
        elements: [{ type: "path", commands }],
        elementCount: 1,
        pathPointCount: lines + 1,
        maxDepth: 1,
      };
    };
    const byteSize = (lines: number) =>
      new TextEncoder().encode(canonicalJson(artworkFor(lines))).byteLength;
    const perLine = byteSize(2) - byteSize(1);
    let lines = Math.max(1, Math.floor((SVG_MAX_BYTES - byteSize(1)) / perLine) + 1);
    while (byteSize(lines) > SVG_MAX_BYTES) lines -= 1;
    while (byteSize(lines + 1) <= SVG_MAX_BYTES) lines += 1;
    expect(byteSize(lines)).toBeLessThanOrEqual(SVG_MAX_BYTES);
    expect(byteSize(lines + 1)).toBeGreaterThan(SVG_MAX_BYTES);
    expect(validateSvgArtwork(artworkFor(lines))).toEqual([]);
    expect(validateSvgArtwork(artworkFor(lines + 1))).toContain("invalidSvgArtworkSize");
    const oversized = artworkFor(lines + 1);
    const project = schema31Project();
    project.assets.asset_svg_mark.svg = oversized;
    expect(
      validateProject(project).some(
        (issue) => issue.code === "invalidSvgArtwork" && issue.entity?.id === "asset_svg_mark",
      ),
    ).toBe(true);
    const raw = rawFixture(SCHEMA_31);
    (raw.assets as Record<string, Record<string, unknown>>).asset_svg_mark.svg = oversized;
    const loaded = parseProjectWithReport(JSON.stringify(raw));
    expect(loaded.project.assets.asset_svg_mark).toBeUndefined();
    expect(loaded.report.dropped.map((entry) => entry.code)).toContain("droppedSvgArtwork");
  });

  it("never stores raw SVG markup in project assets and reports non-empty SVG data", () => {
    const raw = rawFixture(SCHEMA_31);
    const assets = raw.assets as Record<string, Record<string, unknown>>;
    assets.asset_svg_mark.data = "<svg><script>alert(1)</script></svg>";
    const { project, report } = parseProjectWithReport(JSON.stringify(raw));
    expect(project.assets.asset_svg_mark.data).toBe("");
    expect(project.assets.asset_svg_mark.svg).toEqual(schema31Project().assets.asset_svg_mark.svg);
    expect(report.dropped).toContainEqual({ code: "droppedSchema33RawSvgData", count: 1 });
    expect(serializeProject(project)).not.toContain("alert(1)");

    const dirty = schema31Project();
    dirty.assets.asset_svg_mark.data = "<svg><script>alert(2)</script></svg>";
    const issues = validateProject(dirty);
    expect(
      issues.some(
        (issue) =>
          issue.code === "invalidSvgAssetData" &&
          issue.severity === "error" &&
          issue.entity?.id === "asset_svg_mark",
      ),
    ).toBe(true);
    const json = serializeProject(dirty);
    expect(json).not.toContain("alert(2)");
    const reparsed = parseProjectWithReport(json).project;
    expect(reparsed.assets.asset_svg_mark.data).toBe("");
    expect(reparsed.assets.asset_svg_mark.svg).toEqual(schema31Project().assets.asset_svg_mark.svg);
  });

  it("compares asset counts in the round-trip shape", () => {
    const project = schema31Project();
    const shape = projectShape(project);
    expect(shape.assets).toBe(2);
    expect(shape.toolChestTools).toBe(7);
    const stripped = structuredClone(project);
    delete stripped.assets.asset_svg_mark;
    const codes = compareProjectShape(project, stripped).map((issue) => issue.code);
    expect(codes).toEqual(["roundTripAssets"]);
  });

  it("rejects unknown SVG keys in validation and reports them to the project doctor", () => {
    const valid = validArtwork();
    expect(validateSvgArtwork({ ...valid, extra: 1 })).toContain("invalidSvgArtwork");
    expect(validateSvgArtwork({ ...valid, viewBox: { ...valid.viewBox, extra: 1 } })).toContain(
      "invalidSvgViewBox",
    );
    expect(
      validateSvgArtwork({
        ...valid,
        elements: [{ ...valid.elements[0], extra: 1 }, ...valid.elements.slice(1)],
      }),
    ).toContain("invalidSvgArtwork");
    expect(
      validateSvgArtwork({
        ...valid,
        elements: [
          { type: "rect", x: 0, y: 0, width: 1, height: 1, style: { fill: "#fff", extra: 1 } },
        ],
        elementCount: 1,
        pathPointCount: 0,
        maxDepth: 1,
      }),
    ).toContain("invalidSvgStyle");
    const dirty = schema31Project();
    const svg = dirty.assets.asset_svg_mark.svg as unknown as Record<string, unknown>;
    svg.extra = "x";
    expect(
      validateProject(dirty).some(
        (issue) => issue.code === "invalidSvgArtwork" && issue.entity?.id === "asset_svg_mark",
      ),
    ).toBe(true);
  });

  it("sanitizes and reports unknown SVG keys on project load and re-exports the canonical hash", async () => {
    const raw = rawFixture(SCHEMA_31);
    const asset = (raw.assets as Record<string, Record<string, unknown>>).asset_svg_mark;
    const svg = asset.svg as Record<string, unknown>;
    svg.extraTop = "x";
    (svg.viewBox as Record<string, unknown>).extraBox = "x";
    const group = (svg.elements as Array<Record<string, unknown>>)[0];
    group.extraGroup = true;
    const children = group.children as Array<Record<string, unknown>>;
    const rect = children[0];
    rect.extraRect = true;
    (rect.style as Record<string, unknown>).extraStyle = "y";
    const path = children[1];
    const commands = path.commands as Array<Record<string, unknown>>;
    const points = commands[0].points as Array<Record<string, unknown>>;
    points[0].extraPoint = 1;

    const { project, report } = parseProjectWithReport(JSON.stringify(raw));
    expect(report.repaired.some((entry) => entry.code === "repairedSvgArtwork")).toBe(true);
    expect(project.assets.asset_svg_mark.svg).toEqual(schema31Project().assets.asset_svg_mark.svg);
    expect(
      validateProject(project).filter(
        (issue) => issue.code === "invalidSvgArtwork" && issue.entity?.id === "asset_svg_mark",
      ),
    ).toEqual([]);
    const exportSet = structuredClone(project.toolChest!.sets[0]);
    exportSet.tools = exportSet.tools.filter((tool) => tool.type !== "templateRef");
    const text = await serializeToolsFile([exportSet], {
      exportedWith: "1.1.0",
      exportedAt: NOW,
      sourceHome: "project",
      resources: [...projectResourcesByHash(project).values()],
    });
    const parsed = await parseToolsFile(text);
    expect(parsed?.checksumOk).toBe(true);
    expect(parsed?.resources.map((resource) => resource.sha256).sort()).toEqual(
      [project.assets.asset_logo.sha256!, project.assets.asset_svg_mark.sha256!].sort(),
    );
  });
});

describe("schema 31 legacy union", () => {
  it("keeps schema 30 tool type normalization working alongside Phase 2 types", () => {
    const legacy: ToolChestTool = {
      id: "tool_shape",
      name: "Shape",
      type: "shape",
      mode: "copy",
      payload: {
        itemTemplate: {
          kind: "rect",
          points: [
            { x: 0, y: 110 },
            { x: 20, y: 130 },
          ],
          color: "#e30613",
          strokeWidth: 2,
        },
      },
      tags: [],
      favorite: false,
      createdAt: NOW,
      updatedAt: NOW,
    };
    const set: ToolSet = {
      id: "set_legacy",
      name: "Legacy",
      icon: "toolbox",
      tags: [],
      favorite: false,
      order: 0,
      revision: 1,
      updatedAt: NOW,
      tools: [legacy],
    };
    expect(normalizeToolSets([set])[0].tools[0].type).toBe("shape");
    expect(rawTool(schema30Project(), 0, 0).type).toBe("measure");
  });
});

function schema30Project(): Project {
  return parseProjectWithReport(SCHEMA_30).project;
}
