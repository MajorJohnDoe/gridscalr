import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseProject, parseProjectWithReport, serializeProject } from "../src/io/projectFile";
import { bytesToBase64 } from "../src/io/base64";
import { validateProject } from "../src/model/integrity";
import {
  RAW_SVG_DATA_URL_MAX_CHARS,
  RAW_SVG_DATA_URL_PREFIX,
  RAW_SVG_MAX_BYTES,
  rawSvgDataUrlByteLength,
} from "../src/model/rawSvg";
import type { ImageAsset, Project } from "../src/model/types";
import { SCHEMA_VERSION } from "../src/model/types";

const SCHEMA_32 = readFileSync(
  new URL("../fixtures/legacy/schema-32.gridscalr", import.meta.url),
  "utf8",
);
const SCHEMA_33 = readFileSync(
  new URL("../fixtures/legacy/schema-33.gridscalr", import.meta.url),
  "utf8",
);

const RAW_SOURCE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 10"><text x="1" y="9">Raw</text></svg>`;
const RAW_BYTES = new TextEncoder().encode(RAW_SOURCE);
const RAW_DATA = `${RAW_SVG_DATA_URL_PREFIX}${bytesToBase64(RAW_BYTES)}`;
const RAW_SHA = createHash("sha256").update(RAW_BYTES).digest("hex");

function rawFixture(text = SCHEMA_33): Record<string, unknown> {
  return JSON.parse(text) as Record<string, unknown>;
}

function rawAssets(raw: Record<string, unknown>): Record<string, Record<string, unknown>> {
  return raw.assets as Record<string, Record<string, unknown>>;
}

function rawTools(raw: Record<string, unknown>): Array<Record<string, unknown>> {
  return (raw.toolChest as { sets: Array<{ tools: Array<Record<string, unknown>> }> }).sets[0]
    .tools;
}

function stable(project: Project): string {
  return JSON.stringify({ ...project, updatedAt: "fixed" });
}

function rawAsset(id: string, overrides: Partial<ImageAsset> = {}): ImageAsset {
  return {
    id,
    name: "Raw.svg",
    kind: "rawSvg",
    mime: "image/svg+xml",
    sha256: RAW_SHA,
    width: 12,
    height: 10,
    byteSize: RAW_BYTES.length,
    data: RAW_DATA,
    ...overrides,
  };
}

function assetIssues(project: Project, id: string) {
  return validateProject(project).filter(
    (issue) => issue.entity?.kind === "asset" && issue.entity.id === id,
  );
}

describe("schema 32 → 33 migration", () => {
  it("adds no rawSvg asset, tool or raw data to a schema 32 project", () => {
    const { project, report } = parseProjectWithReport(SCHEMA_32);
    expect(SCHEMA_VERSION).toBe(34);
    expect(report.migratedFrom).toBe(32);
    expect(project.schemaVersion).toBe(34);
    expect(report.dropped).toEqual([]);
    expect(report.repaired).toEqual([]);
    expect(Object.keys(project.assets)).toEqual(["asset_logo", "asset_svg_mark"]);
    expect(Object.values(project.assets).some((asset) => asset.kind === "rawSvg")).toBe(false);
    expect(project.assets.asset_svg_mark.data).toBe("");
    expect(project.assets.asset_svg_mark.svg?.elementCount).toBe(4);
    expect(
      project.toolChest!.sets[0].tools.some((tool) => tool.payload?.assetKind === "rawSvg"),
    ).toBe(false);
  });

  it("counts and removes anachronistic pre-33 raw assets, data and tools", () => {
    const raw = rawFixture(SCHEMA_32);
    const assets = rawAssets(raw);
    assets.asset_raw_svg_badge = rawAsset("asset_raw_svg_badge") as unknown as Record<
      string,
      unknown
    >;
    assets.asset_svg_mark.data = "<svg><script>alert(1)</script></svg>";
    const tools = rawTools(raw);
    const svgTool = tools.find((tool) => tool.id === "tool_svg_mark")!;
    (svgTool.payload as Record<string, unknown>).assetKind = "rawSvg";
    tools.push({
      id: "tool_selection_raw",
      name: "Raw selection",
      type: "selection",
      mode: "copy",
      payload: {
        selection: {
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
              assetHash: RAW_SHA,
              assetKind: "rawSvg",
            },
            {
              kind: "text",
              points: [{ x: 2, y: 4 }],
              color: "#1a2024",
              strokeWidth: 1,
              text: "Note",
            },
          ],
        },
      },
      tags: [],
      favorite: false,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });

    const { project, report } = parseProjectWithReport(JSON.stringify(raw));
    expect(report.dropped).toContainEqual({ code: "droppedSchema33RawSvgAsset", count: 1 });
    expect(report.dropped).toContainEqual({ code: "droppedSchema33RawSvgData", count: 1 });
    expect(report.dropped).toContainEqual({ code: "droppedSchema33RawSvgTool", count: 2 });
    expect(project.assets.asset_raw_svg_badge).toBeUndefined();
    expect(project.assets.asset_svg_mark.data).toBe("");
    expect(project.assets.asset_svg_mark.svg?.elementCount).toBe(4);
    expect(project.toolChest!.sets[0].tools.map((tool) => tool.id)).not.toContain("tool_svg_mark");
    expect(project.toolChest!.sets[0].tools.map((tool) => tool.id)).not.toContain(
      "tool_selection_raw",
    );
    expect(serializeProject(project)).not.toContain("alert(1)");
  });

  it("is deterministic and round-trips the schema 33 fixture with byte-identical raw SVG data", () => {
    const first = parseProjectWithReport(SCHEMA_33);
    const second = parseProjectWithReport(SCHEMA_33);
    expect(SCHEMA_VERSION).toBe(34);
    expect(first.report.migratedFrom).toBe(33);
    expect(first.project.schemaVersion).toBe(34);
    expect(first.report.dropped).toEqual([]);
    expect(first.report.repaired).toEqual([]);
    expect(stable(first.project)).toBe(stable(second.project));

    const asset = first.project.assets.asset_raw_svg_badge;
    expect(asset).toMatchObject({
      id: "asset_raw_svg_badge",
      name: "Raw badge.svg",
      kind: "rawSvg",
      mime: "image/svg+xml",
      sha256: RAW_SHA,
      width: 12,
      height: 10,
      byteSize: RAW_BYTES.length,
      data: RAW_DATA,
    });
    expect(asset.svg).toBeUndefined();
    expect(rawSvgDataUrlByteLength(asset.data)).toBe(RAW_BYTES.length);
    const tool = first.project.toolChest!.sets[0].tools.find(
      (entry) => entry.id === "tool_raw_svg_badge",
    )!;
    expect(tool.type).toBe("svg");
    expect(tool.payload).toMatchObject({
      assetHash: RAW_SHA,
      assetKind: "rawSvg",
      widthPt: 9,
      heightPt: 7.5,
    });
    expect(validateProject(first.project).filter((issue) => issue.severity === "error")).toEqual(
      [],
    );

    const roundTrip = parseProjectWithReport(serializeProject(first.project)).project;
    expect(stable(roundTrip)).toBe(stable(first.project));
    expect(roundTrip.assets).toEqual(first.project.assets);
    expect(roundTrip.assets.asset_raw_svg_badge.data).toBe(RAW_DATA);
    expect(roundTrip.toolChest).toEqual(first.project.toolChest);
    expect(parseProject(SCHEMA_33).schemaVersion).toBe(34);
  });
});

describe("schema 33 raw SVG normalization and doctor rules", () => {
  it("accepts a valid rawSvg asset with no nested artwork and reports no asset defect", () => {
    const { project } = parseProjectWithReport(SCHEMA_33);
    const asset = project.assets.asset_raw_svg_badge;
    expect(asset.kind).toBe("rawSvg");
    expect(asset.svg).toBeUndefined();
    expect(assetIssues(project, "asset_raw_svg_badge")).toEqual([]);
    expect(
      validateProject(project).some(
        (issue) =>
          issue.code === "invalidRawSvgAsset" && issue.entity?.id === "asset_raw_svg_badge",
      ),
    ).toBe(false);
  });

  it("drops rawSvg entries with no valid MIME, missing data or invalid dimensions with exact codes", () => {
    for (const [code, mutate] of [
      ["droppedRawSvgAsset", (asset: Record<string, unknown>) => (asset.mime = "text/plain")],
      ["droppedRawSvgAssetData", (asset: Record<string, unknown>) => (asset.data = "")],
      [
        "droppedRawSvgAssetData",
        (asset: Record<string, unknown>) => (asset.data = "data:image/png;base64,AAAA"),
      ],
      ["droppedRawSvgAssetSize", (asset: Record<string, unknown>) => delete asset.width],
      ["droppedRawSvgAssetSize", (asset: Record<string, unknown>) => (asset.height = 0)],
      ["droppedRawSvgAssetSize", (asset: Record<string, unknown>) => (asset.width = "12")],
    ] as const) {
      const raw = rawFixture();
      mutate(rawAssets(raw).asset_raw_svg_badge);
      const { project, report } = parseProjectWithReport(JSON.stringify(raw));
      expect(report.dropped).toContainEqual({ code, count: 1 });
      expect(project.assets.asset_raw_svg_badge).toBeUndefined();
    }
  });

  it("preserves a valid-but-wrong-MIME rawSvg asset for invalidAssetKind only", () => {
    const raw = rawFixture();
    rawAssets(raw).asset_raw_svg_badge.mime = "image/png";
    const { project, report } = parseProjectWithReport(JSON.stringify(raw));
    const asset = project.assets.asset_raw_svg_badge;
    expect(asset).toMatchObject({ kind: "rawSvg", mime: "image/png", data: RAW_DATA });
    expect(report.dropped).toEqual([]);
    const assetCodes = assetIssues(project, "asset_raw_svg_badge").map((issue) => issue.code);
    expect(assetCodes).toEqual(["invalidAssetKind"]);
    expect(assetIssues(project, "asset_raw_svg_badge")[0].severity).toBe("warning");
  });

  it("preserves a wrong-MIME rawSvg asset with missing dimensions or non-string data instead of dropping it", () => {
    const raw = rawFixture();
    const entry = rawAssets(raw).asset_raw_svg_badge;
    entry.mime = "image/png";
    delete entry.width;
    entry.height = Infinity;
    entry.data = 42;
    const { project, report } = parseProjectWithReport(JSON.stringify(raw));
    const asset = project.assets.asset_raw_svg_badge;
    expect(asset).toMatchObject({
      kind: "rawSvg",
      mime: "image/png",
      width: 0,
      height: 0,
      data: "",
    });
    expect(report.dropped).toEqual([]);
    expect(report.repaired).toContainEqual({ code: "repairedRawSvgAsset", count: 1 });
    const issues = assetIssues(project, "asset_raw_svg_badge");
    expect(issues.map((issue) => issue.code)).toEqual(["invalidAssetKind"]);

    const numeric = rawFixture();
    Object.assign(rawAssets(numeric).asset_raw_svg_badge, {
      mime: "image/jpeg",
      width: "12",
      height: -4,
      data: RAW_DATA,
    });
    const parsed = parseProjectWithReport(JSON.stringify(numeric));
    expect(parsed.report.dropped).toEqual([]);
    expect(parsed.project.assets.asset_raw_svg_badge).toMatchObject({
      kind: "rawSvg",
      mime: "image/jpeg",
      width: 0,
      height: -4,
      data: RAW_DATA,
    });
    expect(assetIssues(parsed.project, "asset_raw_svg_badge").map((issue) => issue.code)).toEqual([
      "invalidAssetKind",
    ]);
  });

  it("strips a stray svg property with repairedRawSvgAsset", () => {
    const raw = rawFixture();
    rawAssets(raw).asset_raw_svg_badge.svg = {
      version: 1,
      viewBox: { x: 0, y: 0, width: 1, height: 1 },
      elements: [],
      elementCount: 0,
      pathPointCount: 0,
      maxDepth: 1,
    };
    const { project, report } = parseProjectWithReport(JSON.stringify(raw));
    expect(report.repaired).toContainEqual({ code: "repairedRawSvgAsset", count: 1 });
    expect(project.assets.asset_raw_svg_badge.svg).toBeUndefined();
    expect(assetIssues(project, "asset_raw_svg_badge")).toEqual([]);
  });

  it("rounds positive finite dimensions and preserves out-of-range or zero rounded values for the doctor", () => {
    const raw = rawFixture();
    Object.assign(rawAssets(raw).asset_raw_svg_badge, { width: 0.2, height: 1_000_000.6 });
    const { project, report } = parseProjectWithReport(JSON.stringify(raw));
    expect(report.dropped).toEqual([]);
    const asset = project.assets.asset_raw_svg_badge;
    expect(asset.width).toBe(0);
    expect(asset.height).toBe(1_000_001);
    const issues = assetIssues(project, "asset_raw_svg_badge");
    expect(
      issues.some((issue) => issue.code === "invalidRawSvgAsset" && issue.severity === "error"),
    ).toBe(true);
  });

  it("coerces invalid byteSize to zero and preserves the raw payload for invalidRawSvgAsset", () => {
    for (const byteSize of ["94", -5, null]) {
      const raw = rawFixture();
      rawAssets(raw).asset_raw_svg_badge.byteSize = byteSize;
      const { project, report } = parseProjectWithReport(JSON.stringify(raw));
      expect(report.dropped).toEqual([]);
      const asset = project.assets.asset_raw_svg_badge;
      expect(asset.byteSize).toBe(0);
      expect(asset.data).toBe(RAW_DATA);
      expect(assetIssues(project, "asset_raw_svg_badge").map((issue) => issue.code)).toContain(
        "invalidRawSvgAsset",
      );
    }
  });

  it("omits a non-string sha256 and preserves a malformed string for the existing hash rules", () => {
    const raw = rawFixture();
    rawAssets(raw).asset_raw_svg_badge.sha256 = 42;
    const missing = parseProjectWithReport(JSON.stringify(raw)).project;
    expect(missing.assets.asset_raw_svg_badge.sha256).toBeUndefined();
    const missingCodes = assetIssues(missing, "asset_raw_svg_badge").map((issue) => issue.code);
    expect(missingCodes).toContain("missingAssetHash");
    expect(missingCodes).not.toContain("invalidRawSvgAsset");

    const malformedRaw = rawFixture();
    rawAssets(malformedRaw).asset_raw_svg_badge.sha256 = "not-a-hash";
    const malformed = parseProjectWithReport(JSON.stringify(malformedRaw)).project;
    expect(malformed.assets.asset_raw_svg_badge.sha256).toBe("not-a-hash");
    const malformedCodes = assetIssues(malformed, "asset_raw_svg_badge").map((issue) => issue.code);
    expect(malformedCodes).toContain("invalidAssetHash");
    expect(malformedCodes).not.toContain("invalidRawSvgAsset");
  });

  it("preserves invalid base64, padding bits, byteSize mismatches and over-cap payloads for the doctor", () => {
    const variants: Array<[string, Record<string, unknown>]> = [
      ["invalid characters", { data: `${RAW_DATA}!` }],
      ["non-standard padding bits", { data: `${RAW_SVG_DATA_URL_PREFIX}AB==`, byteSize: 1 }],
      ["decoded length mismatch", { byteSize: RAW_BYTES.length + 1 }],
    ];
    for (const [, overrides] of variants) {
      const raw = rawFixture();
      Object.assign(rawAssets(raw).asset_raw_svg_badge, overrides);
      const { project, report } = parseProjectWithReport(JSON.stringify(raw));
      expect(report.dropped).toEqual([]);
      expect(project.assets.asset_raw_svg_badge.data).toBe(overrides.data ?? RAW_DATA);
      expect(assetIssues(project, "asset_raw_svg_badge").map((issue) => issue.code)).toContain(
        "invalidRawSvgAsset",
      );
    }

    const units = Math.floor(RAW_SVG_MAX_BYTES / 3) + 1;
    const oversizedPayload = `${RAW_SVG_DATA_URL_PREFIX}${"A".repeat(units * 4)}`;
    expect(oversizedPayload.length).toBeLessThanOrEqual(RAW_SVG_DATA_URL_MAX_CHARS);
    expect(rawSvgDataUrlByteLength(oversizedPayload)).toBeNull();
    const raw = rawFixture();
    Object.assign(rawAssets(raw).asset_raw_svg_badge, {
      data: oversizedPayload,
      byteSize: units * 3,
    });
    const { project } = parseProjectWithReport(JSON.stringify(raw));
    expect(project.assets.asset_raw_svg_badge.data).toBe(oversizedPayload);
    expect(project.assets.asset_raw_svg_badge.data.length).toBeLessThanOrEqual(
      RAW_SVG_DATA_URL_MAX_CHARS,
    );
    expect(assetIssues(project, "asset_raw_svg_badge").map((issue) => issue.code)).toContain(
      "invalidRawSvgAsset",
    );
    expect(
      rawSvgDataUrlByteLength(
        `${RAW_SVG_DATA_URL_PREFIX}${"A".repeat(RAW_SVG_DATA_URL_MAX_CHARS)}`,
      ),
    ).toBeNull();
  });

  it("keeps invalidRawSvgAsset disjoint from normalized SVG data and stripping behavior", () => {
    const raw = rawFixture();
    rawAssets(raw).asset_svg_mark.data = "<svg><script>alert(1)</script></svg>";
    const { project, report } = parseProjectWithReport(JSON.stringify(raw));
    expect(report.repaired).toContainEqual({ code: "repairedSvgAssetData", count: 1 });
    expect(project.assets.asset_svg_mark.data).toBe("");
    expect(project.assets.asset_raw_svg_badge.data).toBe(RAW_DATA);
    expect(
      validateProject(project).some(
        (issue) => issue.code === "invalidSvgAssetData" || issue.code === "invalidRawSvgAsset",
      ),
    ).toBe(false);

    const dirty = parseProjectWithReport(SCHEMA_33).project;
    dirty.assets.asset_svg_mark.data = "<svg><script>alert(2)</script></svg>";
    const errors = validateProject(dirty);
    expect(
      errors.some(
        (issue) =>
          issue.code === "invalidSvgAssetData" &&
          issue.severity === "error" &&
          issue.entity?.id === "asset_svg_mark",
      ),
    ).toBe(true);
    expect(errors.some((issue) => issue.code === "invalidRawSvgAsset")).toBe(false);
    const serialized = serializeProject(dirty);
    expect(serialized).toContain(RAW_DATA);
    expect(serialized).not.toContain("alert(2)");
    const reparsed = parseProjectWithReport(serialized).project;
    expect(reparsed.assets.asset_svg_mark.data).toBe("");
    expect(reparsed.assets.asset_raw_svg_badge.data).toBe(RAW_DATA);
  });

  it("reports normalized svg and rawSvg cross-kind tool references without remapping them", () => {
    const { project } = parseProjectWithReport(SCHEMA_33);
    const set = project.toolChest!.sets[0];
    const normalized = project.assets.asset_svg_mark;
    const raw = project.assets.asset_raw_svg_badge;
    const svgTool = set.tools.find((tool) => tool.id === "tool_svg_mark")!;
    svgTool.payload!.assetHash = normalized.sha256;
    svgTool.payload!.assetKind = "rawSvg";
    const rawTool = set.tools.find((tool) => tool.id === "tool_raw_svg_badge")!;
    rawTool.payload!.assetHash = raw.sha256;
    rawTool.payload!.assetKind = "svg";
    const issues = validateProject(project).filter(
      (issue) => issue.code === "invalidToolResourceRef",
    );
    expect(issues.map((issue) => issue.entity?.id).sort()).toEqual(
      ["tool_raw_svg_badge", "tool_svg_mark"].sort(),
    );
    // Invalid references are preserved, never remapped or dropped.
    expect(svgTool.payload).toMatchObject({
      assetHash: normalized.sha256,
      assetKind: "rawSvg",
    });
    expect(rawTool.payload).toMatchObject({ assetHash: raw.sha256, assetKind: "svg" });
  });

  it("reports missing rawSvg resources and preserves a dangling selection item reference", () => {
    const { project } = parseProjectWithReport(SCHEMA_33);
    const set = project.toolChest!.sets[0];
    const rawTool = set.tools.find((tool) => tool.id === "tool_raw_svg_badge")!;
    rawTool.payload!.assetHash = "f".repeat(64);
    set.tools.push({
      id: "tool_selection_raw",
      name: "Raw selection",
      type: "selection",
      mode: "copy",
      payload: {
        selection: {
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
              assetHash: "e".repeat(64),
              assetKind: "rawSvg",
            },
            {
              kind: "text",
              points: [{ x: 2, y: 4 }],
              color: "#1a2024",
              strokeWidth: 1,
              text: "Note",
            },
          ],
        },
      },
      tags: [],
      favorite: false,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });
    const issues = validateProject(project);
    expect(
      issues.some(
        (issue) =>
          issue.code === "missingToolResource" && issue.entity?.id === "tool_raw_svg_badge",
      ),
    ).toBe(true);
    expect(
      issues.some(
        (issue) =>
          issue.code === "missingToolResource" && issue.entity?.id === "tool_selection_raw",
      ),
    ).toBe(true);
    expect(rawTool.payload?.assetHash).toBe("f".repeat(64));
  });
});
