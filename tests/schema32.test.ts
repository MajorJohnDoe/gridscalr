import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseProject, parseProjectWithReport, serializeProject } from "../src/io/projectFile";
import { migrateToSchema32 } from "../src/io/projectFile/schema32";
import {
  assetContentHash,
  computeResourceHash,
  serializeToolsFile,
} from "../src/features/toolChest";
import { validateProject } from "../src/model/integrity";
import { canonicalJson } from "../src/model/assets";
import { sanitizeSvgText } from "../src/model/svgSanitize";
import { validateSvgArtwork } from "../src/model/svgArtworkValidation";
import type { SvgArtwork } from "../src/model/svgArtwork";
import type { ContentResource, Project } from "../src/model/types";
import { SCHEMA_VERSION } from "../src/model/types";

const SCHEMA_31 = readFileSync(
  new URL("../fixtures/legacy/schema-31.gridscalr", import.meta.url),
  "utf8",
);
const SCHEMA_32 = readFileSync(
  new URL("../fixtures/legacy/schema-32.gridscalr", import.meta.url),
  "utf8",
);
const NOW = "2026-01-01T00:00:00.000Z";

function rawFixture(text: string): Record<string, unknown> {
  return JSON.parse(text) as Record<string, unknown>;
}

function stable(project: Project): string {
  return JSON.stringify({ ...project, updatedAt: "fixed" });
}

function clippedArtwork(): SvgArtwork {
  const result = sanitizeSvgText(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">
      <defs><clipPath id="c"><path d="M0 0 H5 V5 H0 Z" clip-rule="evenodd"/></clipPath></defs>
      <g clip-path="url(#c)"><rect width="8" height="8" fill="#112233"/></g>
    </svg>`,
  );
  if (!result.ok) throw new Error(result.code);
  return result.artwork;
}

describe("schema 31 → 32 migration and SVG clip data", () => {
  it("adds no clips or clip references to a schema 31 project", () => {
    const { project, report } = parseProjectWithReport(SCHEMA_31);
    expect(SCHEMA_VERSION).toBe(32);
    expect(report.migratedFrom).toBe(31);
    expect(project.schemaVersion).toBe(32);
    expect(report.dropped).toEqual([]);
    const svg = project.assets.asset_svg_mark.svg!;
    expect(svg.clips).toBeUndefined();
    expect(svg.clipPath).toBeUndefined();
    expect(svg.elements[0].clipPath).toBeUndefined();
    expect(svg.elementCount).toBe(3);
  });

  it("counts and strips schema-32 clip fields found in a pre-32 asset", () => {
    const raw = rawFixture(SCHEMA_31);
    const assets = raw.assets as Record<string, Record<string, unknown>>;
    const svg = assets.asset_svg_mark.svg as Record<string, unknown>;
    svg.clips = [
      {
        id: "frameClip",
        clipRule: "nonzero",
        commands: [{ op: "M", points: [{ x: 0, y: 0 }] }],
      },
    ];
    svg.clipPath = "frameClip";
    (svg.elements as Array<Record<string, unknown>>)[0].clipPath = "frameClip";
    const { project, report } = parseProjectWithReport(JSON.stringify(raw));
    expect(report.dropped).toContainEqual({ code: "droppedSchema32ClipField", count: 1 });
    expect(project.schemaVersion).toBe(32);
    const migrated = project.assets.asset_svg_mark.svg!;
    expect(migrated.clips).toBeUndefined();
    expect(migrated.clipPath).toBeUndefined();
    expect(migrated.elements[0].clipPath).toBeUndefined();
    expect(migrated).toEqual(parseProjectWithReport(SCHEMA_31).project.assets.asset_svg_mark.svg);
  });

  it("strips nested clip fields iteratively without overflowing on a deeply nested pre-32 asset", () => {
    const depth = 10_000;
    const deepest: Record<string, unknown> = {
      type: "rect",
      x: 0,
      y: 0,
      width: 1,
      height: 1,
      clipPath: "deep",
    };
    let root: Record<string, unknown> = deepest;
    for (let index = 0; index < depth; index += 1) {
      root = { type: "group", clipPath: `c${index}`, children: [root] };
    }
    const raw = {
      assets: {
        asset_deep: {
          svg: {
            version: 1,
            viewBox: { x: 0, y: 0, width: 1, height: 1 },
            clips: [{ id: "deep", clipRule: "nonzero", commands: [] }],
            clipPath: "deep",
            elements: [root],
            elementCount: depth + 1,
            pathPointCount: 0,
            maxDepth: depth + 1,
          },
        },
      },
    };
    let result: ReturnType<typeof migrateToSchema32> | undefined;
    expect(() => {
      result = migrateToSchema32(raw, 31);
    }).not.toThrow();
    expect(result).toEqual({ droppedSvgClipFields: 1 });
    expect(deepest.clipPath).toBeUndefined();
    expect(root.clipPath).toBeUndefined();
    const svg = (raw.assets.asset_deep as { svg: Record<string, unknown> }).svg;
    expect(svg.clips).toBeUndefined();
    expect(svg.clipPath).toBeUndefined();
  });

  it("loads a bounded report for a deeply nested pre-32 asset chain without RangeError", () => {
    const depth = 10_000;
    const raw = rawFixture(SCHEMA_31);
    const assets = raw.assets as Record<string, Record<string, unknown>>;
    assets.asset_svg_mark.svg = "__DEEP_SVG__";
    let inner = '{"type":"rect","x":0,"y":0,"width":1,"height":1,"clipPath":"deep"}';
    for (let index = 0; index < depth; index += 1) {
      inner = `{"type":"group","clipPath":"c${index}","children":[${inner}]}`;
    }
    const deepSvg =
      '{"version":1,"viewBox":{"x":0,"y":0,"width":1,"height":1},' +
      '"clips":[{"id":"deep","clipRule":"nonzero","commands":[]}],"clipPath":"deep",' +
      `"elements":[${inner}],"elementCount":9999,"pathPointCount":0,"maxDepth":9999}`;
    const text = JSON.stringify(raw).replace('"__DEEP_SVG__"', deepSvg);
    let result: ReturnType<typeof parseProjectWithReport> | undefined;
    expect(() => {
      result = parseProjectWithReport(text);
    }).not.toThrow();
    expect(result).toBeDefined();
    expect(result!.report.dropped).toContainEqual({
      code: "droppedSchema32ClipField",
      count: 1,
    });
    expect(
      result!.project.assets.asset_svg_mark.svg?.elements.every(
        (element) => element.clipPath === undefined,
      ),
    ).toBe(true);
  });

  it("loads the schema 32 fixture clips, hashes and tool references cleanly", async () => {
    const { project, report } = parseProjectWithReport(SCHEMA_32);
    expect(report.migratedFrom).toBe(32);
    expect(report.dropped).toEqual([]);
    const asset = project.assets.asset_svg_mark;
    expect(asset.kind).toBe("svg");
    expect(asset.data).toBe("");
    expect(asset.svg?.clips).toEqual([
      {
        id: "frameClip",
        clipRule: "nonzero",
        commands: [
          { op: "M", points: [{ x: 2, y: 2 }] },
          { op: "L", points: [{ x: 22, y: 2 }] },
          { op: "L", points: [{ x: 22, y: 22 }] },
          { op: "L", points: [{ x: 2, y: 22 }] },
          { op: "Z", points: [] },
        ],
      },
    ]);
    expect(asset.svg?.clips?.[0].clipRule).toBe("nonzero");
    expect(asset.svg?.elements[0].clipPath).toBe("frameClip");
    expect(asset.svg?.elementCount).toBe(4);
    expect(asset.svg?.pathPointCount).toBe(7);
    expect(asset.sha256).toBe(
      await assetContentHash({
        mime: asset.mime,
        kind: asset.kind,
        data: asset.data,
        svg: asset.svg,
      }),
    );
    const svgTool = project.toolChest!.sets[0].tools.find((tool) => tool.type === "svg")!;
    expect(svgTool.payload?.assetHash).toBe(asset.sha256);
    const relevant = validateProject(project).filter((issue) =>
      ["asset", "tool", "toolSet", "toolChest"].includes(issue.entity?.kind ?? ""),
    );
    expect(relevant).toEqual([]);
  });

  it("is deterministic on repeated loads and survives serialize → parse round trips", () => {
    const first = parseProjectWithReport(SCHEMA_32).project;
    const second = parseProjectWithReport(SCHEMA_32).project;
    expect(stable(first)).toBe(stable(second));
    const roundTrip = parseProjectWithReport(serializeProject(first)).project;
    expect(stable(roundTrip)).toBe(stable(first));
    expect(roundTrip.assets).toEqual(first.assets);
    expect(roundTrip.toolChest).toEqual(first.toolChest);
    expect(parseProject(SCHEMA_32).schemaVersion).toBe(32);
  });
});

describe("schema 32 clip validation, normalization and doctor rules", () => {
  it("validates clip references, duplicate ids, rules, commands and counts strictly", () => {
    const valid = clippedArtwork();
    expect(validateSvgArtwork(valid)).toEqual([]);
    expect(
      validateSvgArtwork({
        ...valid,
        clips: [
          { id: "bad id", clipRule: "nonzero", commands: [] },
          { id: "dup", clips: [], commands: [] },
          { id: "dup", clipRule: "nonzero", commands: [] },
        ],
      }),
    ).toContain("invalidSvgClip");
    expect(
      validateSvgArtwork({
        ...valid,
        clips: [{ id: "c", clipRule: "bogus", commands: [] }],
      }),
    ).toContain("invalidSvgClip");
    expect(
      validateSvgArtwork({
        ...valid,
        clips: [{ id: "c", clipRule: "nonzero", commands: [{ op: "M", points: [{ x: 1 }] }] }],
      }),
    ).toContain("invalidSvgClip");
    expect(
      validateSvgArtwork({
        ...valid,
        elements: [{ type: "rect", x: 0, y: 0, width: 1, height: 1, clipPath: "missing" }],
        elementCount: 1,
        pathPointCount: 0,
        maxDepth: 1,
      }),
    ).toContain("invalidSvgClip");
    expect(validateSvgArtwork({ ...valid, clipPath: "missing" })).toContain("invalidSvgClip");
  });

  it("preserves dangling/duplicate clip data for the doctor instead of dropping or remapping it", () => {
    const raw = rawFixture(SCHEMA_32);
    const assets = raw.assets as Record<string, Record<string, unknown>>;
    const svg = assets.asset_svg_mark.svg as Record<string, unknown>;
    (svg.elements as Array<Record<string, unknown>>)[0].clipPath = "missingClip";
    const loaded = parseProjectWithReport(JSON.stringify(raw)).project;
    expect(loaded.assets.asset_svg_mark.svg!.elements[0].clipPath).toBe("missingClip");
    expect(
      validateProject(loaded).some(
        (issue) => issue.code === "invalidSvgArtwork" && issue.entity?.id === "asset_svg_mark",
      ),
    ).toBe(true);

    const duplicateRaw = rawFixture(SCHEMA_32);
    const dupSvg = (duplicateRaw.assets as Record<string, Record<string, unknown>>).asset_svg_mark
      .svg as Record<string, unknown>;
    const clips = dupSvg.clips as unknown[];
    dupSvg.clips = [...clips, structuredClone(clips[0])];
    const duplicateLoaded = parseProjectWithReport(JSON.stringify(duplicateRaw)).project;
    expect(duplicateLoaded.assets.asset_svg_mark.svg!.clips).toHaveLength(2);
    expect(
      validateProject(duplicateLoaded).some(
        (issue) => issue.code === "invalidSvgArtwork" && issue.entity?.id === "asset_svg_mark",
      ),
    ).toBe(true);
  });

  it("reports an unknown clip key as repaired during project normalization", () => {
    const raw = rawFixture(SCHEMA_32);
    const svg = (raw.assets as Record<string, Record<string, unknown>>).asset_svg_mark
      .svg as Record<string, unknown>;
    svg.extra = true;
    const { report } = parseProjectWithReport(JSON.stringify(raw));
    expect(report.repaired.some((entry) => entry.code === "repairedSvgArtwork")).toBe(true);
  });

  it("rejects invalid clipped artwork in exchange resources and accepts valid schema 32 artwork", async () => {
    const artwork = clippedArtwork();
    const baseResource = async (svg: SvgArtwork): Promise<ContentResource> => {
      const bytes = new TextEncoder().encode(canonicalJson(svg)).byteLength;
      const sha256 = await computeResourceHash({ kind: "svg", svg });
      return {
        sha256,
        kind: "svg",
        mime: "image/svg+xml",
        name: "Clip.svg",
        width: 10,
        height: 10,
        byteSize: bytes,
        svg,
      };
    };
    const resource = await baseResource(artwork);
    const set = {
      id: "set_clip",
      name: "Clip set",
      icon: "toolbox" as const,
      tags: [],
      favorite: false,
      order: 0,
      revision: 1,
      updatedAt: NOW,
      tools: [
        {
          id: "tool_clip_svg",
          name: "Clip",
          type: "svg" as const,
          mode: "copy" as const,
          payload: { assetHash: resource.sha256, assetKind: "svg" as const },
          tags: [],
          favorite: false,
          createdAt: NOW,
          updatedAt: NOW,
        },
      ],
    };
    const text = await serializeToolsFile([set], {
      exportedWith: "1.1.0",
      exportedAt: NOW,
      sourceHome: "project",
      resources: [resource],
    });
    expect(text).toContain('"clips"');

    const invalid = {
      ...artwork,
      elements: artwork.elements.map((element) => ({ ...element, clipPath: "missing" })),
    };
    const invalidResource = await baseResource(invalid);
    await expect(
      serializeToolsFile(
        [
          {
            ...set,
            tools: [
              {
                ...set.tools[0],
                payload: { assetHash: invalidResource.sha256, assetKind: "svg" as const },
              },
            ],
          },
        ],
        {
          exportedWith: "1.1.0",
          exportedAt: NOW,
          sourceHome: "project",
          resources: [invalidResource],
        },
      ),
    ).rejects.toThrow("invalidToolResource");
  });
});
