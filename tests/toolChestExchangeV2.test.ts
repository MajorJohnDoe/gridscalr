// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { createProject, defaultDocument } from "../src/model/layers";
import type { ContentResource, Project, ToolChestTool, ToolSet } from "../src/model/types";
import { measureSvgElements, type SvgPathCommand } from "../src/model/svgArtwork";
import {
  RAW_SVG_DATA_URL_MAX_CHARS,
  RAW_SVG_DATA_URL_PREFIX,
  RAW_SVG_MAX_BYTES,
} from "../src/model/rawSvg";
import { store } from "../src/state/store";
import {
  TOOLS_FILE_MAX_BYTES,
  TOOLS_FILE_V2_MAX_BYTES,
  applyImportedSets,
  collectSetAssetHashes,
  contentResourceFromBytes,
  contentResourceFromRawSvg,
  contentResourceFromSvg,
  getLocalToolSets,
  parseToolsFile,
  serializeToolsFile,
  toolSetForExport,
} from "../src/features/toolChest";
import { parseContentResource } from "../src/features/toolChest/io/resourceHash";
import { withTestPageIds } from "./helpers/pages";

const NOW = "2026-01-01T00:00:00.000Z";
const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 4, 5, 6]);

function mediaTool(id: string, hash: string, kind: "png" | "svg"): ToolChestTool {
  return {
    id,
    name: id,
    type: kind === "svg" ? "svg" : "image",
    mode: "copy",
    payload: {
      assetHash: hash,
      assetKind: kind,
      widthPt: 40,
      heightPt: 30,
      opacity: 1,
      rotation: 0,
      ...(kind === "png" ? { imageMode: "annotation" as const } : {}),
    },
    tags: [],
    favorite: false,
    createdAt: NOW,
    updatedAt: NOW,
  };
}

function setWithTools(id: string, name: string, tools: ToolChestTool[]): ToolSet {
  return {
    id,
    name,
    icon: "toolbox",
    tags: ["exchange"],
    favorite: false,
    order: 0,
    revision: 2,
    updatedAt: NOW,
    tools,
  };
}

async function resources(): Promise<{ png: ContentResource; svg: ContentResource }> {
  const png = await contentResourceFromBytes({
    bytes: PNG_BYTES,
    kind: "png",
    name: "Decal.png",
    width: 3,
    height: 2,
  });
  const elements = [
    {
      type: "polygon" as const,
      points: [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 5, y: 8 },
      ],
      style: { fill: "#e30613", stroke: "none" },
    },
  ];
  const svg = await contentResourceFromSvg({
    name: "Mark.svg",
    artwork: {
      version: 1,
      viewBox: { x: 0, y: 0, width: 10, height: 8 },
      elements,
      ...measureSvgElements(elements),
    },
  });
  return { png, svg };
}

function makeProject(): Project {
  return withTestPageIds(createProject(defaultDocument("Plan.pdf", 1)));
}

beforeEach(() => {
  store.closeProject();
  localStorage.clear();
});

describe(".gridscalr-tools version 2", () => {
  it("keeps version 1 for resource-free sets and reports an empty resource list", async () => {
    const set = setWithTools("set_plain", "Plain", []);
    const text = await serializeToolsFile([set], {
      exportedWith: "1.1.0",
      exportedAt: NOW,
      sourceHome: "local",
    });
    const raw = JSON.parse(text) as { formatVersion: number; assets?: unknown };
    expect(raw.formatVersion).toBe(1);
    expect(raw.assets).toBeUndefined();
    const parsed = await parseToolsFile(text);
    expect(parsed?.checksumOk).toBe(true);
    expect(parsed?.file.formatVersion).toBe(1);
    expect(parsed?.resources).toEqual([]);
  });

  it("serializes referenced assets once in sorted order with manifest hashes and bytes", async () => {
    const { png, svg } = await resources();
    const extra = await contentResourceFromBytes({
      bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 9]),
      kind: "png",
      name: "Unused.png",
      width: 1,
      height: 1,
    });
    const set = setWithTools("set_media", "Media", [
      mediaTool("tool_png", png.sha256, "png"),
      mediaTool("tool_png_again", png.sha256, "png"),
      mediaTool("tool_svg", svg.sha256, "svg"),
    ]);
    const text = await serializeToolsFile([set], {
      exportedWith: "1.1.0",
      exportedAt: NOW,
      sourceHome: "local",
      resources: [png, svg, extra, png],
    });
    const raw = JSON.parse(text) as {
      formatVersion: number;
      assets: ContentResource[];
      manifest: {
        checksum: string;
        bytes: number;
        toolCount: number;
        assetHashes: string[];
        assetsBytes: number;
      };
    };
    expect(raw.formatVersion).toBe(2);
    expect(raw.assets.map((asset) => asset.sha256)).toEqual([png.sha256, svg.sha256].sort());
    expect(raw.assets.some((asset) => asset.sha256 === extra.sha256)).toBe(false);
    expect(raw.manifest.assetHashes).toEqual([png.sha256, svg.sha256].sort());
    expect(raw.manifest.assetsBytes).toBe(png.byteSize + svg.byteSize);
    expect(raw.manifest.toolCount).toBe(3);
    expect(raw.manifest.checksum).toMatch(/^[0-9a-f]{64}$/);
    const parsed = await parseToolsFile(text);
    expect(parsed?.checksumOk).toBe(true);
    expect(parsed?.file.formatVersion).toBe(2);
    expect(parsed?.file.sourceHome).toBe("local");
    expect(parsed?.resources.map((asset) => asset.sha256).sort()).toEqual(
      [png.sha256, svg.sha256].sort(),
    );
    expect(await parseToolsFile(text)).toEqual(parsed);
    expect(collectSetAssetHashes(set)).toEqual([png.sha256, svg.sha256].sort());
  });

  it("refuses to export a missing or corrupt resource instead of writing a dangling file", async () => {
    const { png } = await resources();
    const set = setWithTools("set_media", "Media", [mediaTool("tool_png", png.sha256, "png")]);
    await expect(
      serializeToolsFile([set], {
        exportedWith: "1.1.0",
        exportedAt: NOW,
        resources: [],
      }),
    ).rejects.toThrow("missingToolResource");
    await expect(
      serializeToolsFile([set], {
        exportedWith: "1.1.0",
        exportedAt: NOW,
        resources: [{ ...png, sha256: "f".repeat(64) }],
      }),
    ).rejects.toThrow("missingToolResource");
    await expect(
      serializeToolsFile([set], {
        exportedWith: "1.1.0",
        exportedAt: NOW,
        resources: [{ ...png, data: "data:image/png;base64,AAAA" }],
      }),
    ).rejects.toThrow("invalidToolResourceHash");
    await expect(
      serializeToolsFile([set], {
        exportedWith: "1.1.0",
        exportedAt: NOW,
        resources: [{ ...png, mime: "image/jpeg" }],
      }),
    ).rejects.toThrow("invalidToolResource");
  });

  it("warns on checksum/manifest tampering and rejects content-hash or shape tampering", async () => {
    const { png } = await resources();
    const set = setWithTools("set_media", "Media", [mediaTool("tool_png", png.sha256, "png")]);
    const text = await serializeToolsFile([set], {
      exportedWith: "1.1.0",
      exportedAt: NOW,
      resources: [png],
    });
    const base = JSON.parse(text) as Record<string, unknown>;

    const renamed = structuredClone(base) as {
      sets: Array<{ name: string }>;
      manifest: Record<string, unknown>;
    };
    renamed.sets[0].name = "Renamed";
    const renamedParsed = await parseToolsFile(JSON.stringify(renamed));
    expect(renamedParsed?.checksumOk).toBe(false);
    expect(renamedParsed?.file.sets[0].name).toBe("Renamed");

    const manifestHash = structuredClone(base) as { manifest: Record<string, unknown> };
    manifestHash.manifest.assetHashes = ["a".repeat(64)];
    expect((await parseToolsFile(JSON.stringify(manifestHash)))?.checksumOk).toBe(false);

    const manifestBytes = structuredClone(base) as { manifest: Record<string, unknown> };
    manifestBytes.manifest.bytes = 1;
    expect((await parseToolsFile(JSON.stringify(manifestBytes)))?.checksumOk).toBe(false);

    const contentTampered = structuredClone(base) as {
      assets: Array<Record<string, unknown>>;
    };
    contentTampered.assets[0].data = "data:image/png;base64,AAAA";
    expect(await parseToolsFile(JSON.stringify(contentTampered))).toBeNull();

    const duplicate = structuredClone(base) as { assets: Array<Record<string, unknown>> };
    duplicate.assets.push(structuredClone(duplicate.assets[0]));
    expect(await parseToolsFile(JSON.stringify(duplicate))).toBeNull();

    const unreferenced = structuredClone(base) as { assets: Array<Record<string, unknown>> };
    unreferenced.assets.push({
      ...(structuredClone(unreferenced.assets[0]) as Record<string, unknown>),
      sha256: "e".repeat(64),
    });
    expect(await parseToolsFile(JSON.stringify(unreferenced))).toBeNull();

    const invalidKind = structuredClone(base) as {
      assets: Array<Record<string, unknown>>;
    };
    invalidKind.assets[0].kind = "bmp";
    expect(await parseToolsFile(JSON.stringify(invalidKind))).toBeNull();

    const invalidSvg = structuredClone(base) as {
      assets: Array<Record<string, unknown>>;
      sets: Array<{ tools: Array<{ payload: Record<string, unknown> }> }>;
    };
    invalidSvg.assets[0].kind = "svg";
    invalidSvg.assets[0].mime = "image/svg+xml";
    delete invalidSvg.assets[0].data;
    invalidSvg.assets[0].svg = { version: 1, viewBox: { x: 0, y: 0, width: 0, height: 0 } };
    delete invalidSvg.sets[0].tools[0].payload.assetHash;
    expect(await parseToolsFile(JSON.stringify(invalidSvg))).toBeNull();

    const wrongVersion = structuredClone(base) as { formatVersion: number };
    wrongVersion.formatVersion = 99;
    expect(await parseToolsFile(JSON.stringify(wrongVersion))).toBeNull();
  });

  it("enforces the size caps and accepts only readable top-level shapes", async () => {
    expect(TOOLS_FILE_MAX_BYTES).toBe(20 * 1024 * 1024);
    expect(TOOLS_FILE_V2_MAX_BYTES).toBe(128 * 1024 * 1024);
    const padded = `${JSON.stringify({ formatVersion: 1, sets: [] })}${" ".repeat(
      TOOLS_FILE_MAX_BYTES + 1,
    )}`;
    expect(await parseToolsFile(padded)).toBeNull();
    expect(await parseToolsFile("[]")).toBeNull();
    expect(
      await parseToolsFile(JSON.stringify({ formatVersion: 2, sets: [], assets: [] })),
    ).toBeNull();
  });

  it("imports v2 sets into the project with content-addressed dedup, independent copies and one undo step", async () => {
    const { png, svg } = await resources();
    const sourceSet = setWithTools("set_media", "Media", [
      mediaTool("tool_png", png.sha256, "png"),
      mediaTool("tool_svg", svg.sha256, "svg"),
      {
        id: "tool_ref",
        name: "Template ref",
        type: "templateRef",
        mode: "apply",
        templateRef: { owner: "local", templateId: "local_tpl" },
        tags: [],
        favorite: false,
        createdAt: NOW,
        updatedAt: NOW,
      },
    ]);
    const text = await serializeToolsFile([sourceSet], {
      exportedWith: "1.1.0",
      exportedAt: NOW,
      sourceHome: "local",
      resources: [png, svg],
    });
    const parsed = (await parseToolsFile(text))!;
    const project = makeProject();
    store.setProject(project, null);
    store.clearHistory();
    const sourceSnapshot = JSON.stringify(parsed.file.sets);
    const imported = applyImportedSets(
      "project",
      parsed.file.sets,
      "copy",
      parsed.file.exportedAt,
      "local",
      parsed.resources,
    );
    expect(imported).toHaveLength(1);
    expect(imported[0].id).not.toBe("set_media");
    expect(imported[0].tools.map((tool) => tool.type)).toEqual(["image", "svg"]);
    expect(imported[0].copiedFrom).toMatchObject({ store: "local", setId: "set_media" });
    expect(JSON.stringify(parsed.file.sets)).toBe(sourceSnapshot);
    expect(Object.keys(store.project!.assets)).toHaveLength(2);
    expect(
      Object.values(store.project!.assets)
        .map((asset) => asset.sha256)
        .sort(),
    ).toEqual([png.sha256, svg.sha256].sort());
    expect(text).toContain('"formatVersion": 2');

    // A second import with the same content deduplicates assets by hash.
    const second = applyImportedSets(
      "project",
      parsed.file.sets,
      "copy",
      parsed.file.exportedAt,
      "local",
      parsed.resources,
    );
    expect(second[0].name).toBe("Media (2)");
    expect(Object.keys(store.project!.assets)).toHaveLength(2);

    // Undo removes the second imported set but keeps the first set and assets.
    store.undo();
    expect(store.project!.toolChest!.sets).toHaveLength(1);
    expect(Object.keys(store.project!.assets)).toHaveLength(2);

    // Skip leaves the project untouched and import undo restores state.
    const beforeSkip = JSON.stringify(store.project);
    expect(
      applyImportedSets(
        "project",
        parsed.file.sets,
        "skip",
        parsed.file.exportedAt,
        "local",
        parsed.resources,
      ),
    ).toEqual([]);
    expect(JSON.stringify(store.project)).toBe(beforeSkip);
  });

  it("strips template references with the existing skip-with-notice behaviour", async () => {
    const { png } = await resources();
    const set = setWithTools("set_ref", "Refs", [
      mediaTool("tool_png", png.sha256, "png"),
      {
        id: "tool_ref",
        name: "Template",
        type: "templateRef",
        mode: "apply",
        templateRef: { owner: "local", templateId: "local_tpl" },
        tags: [],
        favorite: false,
        createdAt: NOW,
        updatedAt: NOW,
      },
    ]);
    const stripped = toolSetForExport(set);
    expect(stripped.toolCount).toBe(1);
    expect(stripped.skippedTemplateRefs).toBe(1);
    const text = await serializeToolsFile([stripped.set], {
      exportedWith: "1.1.0",
      exportedAt: NOW,
      sourceHome: "project",
      resources: [png],
    });
    const parsed = await parseToolsFile(text);
    expect(parsed?.resources.map((resource) => resource.sha256)).toEqual([png.sha256]);
  });

  it("enforces the 2 MiB SVG byte limit on exchange resources", async () => {
    const commands: SvgPathCommand[] = [
      { op: "M", points: [{ x: 0, y: 0 }] },
      ...Array.from({ length: 60000 }, () => ({
        op: "L" as const,
        points: [{ x: 0, y: 0 }] as [{ x: number; y: number }],
      })),
    ];
    const artwork = {
      version: 1 as const,
      viewBox: { x: 0, y: 0, width: 10, height: 10 },
      elements: [{ type: "path" as const, commands }],
      elementCount: 1,
      pathPointCount: 60001,
      maxDepth: 1,
    };
    const over = {
      sha256: "a".repeat(64),
      kind: "svg" as const,
      mime: "image/svg+xml" as const,
      name: "Big.svg",
      width: 10,
      height: 10,
      byteSize: 123,
      svg: artwork,
    };
    expect(parseContentResource(over)).toBeNull();
    await expect(contentResourceFromSvg({ name: "Big.svg", artwork })).rejects.toThrow(
      "invalidSvgArtworkSize",
    );
    const set = setWithTools("set_svg", "SVG", [mediaTool("tool_svg", over.sha256, "svg")]);
    await expect(
      serializeToolsFile([set], {
        exportedWith: "1.1.0",
        exportedAt: NOW,
        resources: [over],
      }),
    ).rejects.toThrow("invalidToolResource");
  });

  it("derives byteSize from actual content and rejects mismatched declarations", async () => {
    const { png } = await resources();
    const set = setWithTools("set_media", "Media", [mediaTool("tool_png", png.sha256, "png")]);
    const text = await serializeToolsFile([set], {
      exportedWith: "1.1.0",
      exportedAt: NOW,
      resources: [png],
    });
    const base = JSON.parse(text) as {
      assets: Array<{ byteSize: number }>;
      manifest: { assetsBytes: number };
    };
    const low = structuredClone(base);
    low.assets[0].byteSize = 0;
    expect(await parseToolsFile(JSON.stringify(low))).toBeNull();
    const high = structuredClone(base);
    high.assets[0].byteSize = png.byteSize + 1000;
    expect(await parseToolsFile(JSON.stringify(high))).toBeNull();

    const lying = { ...png, byteSize: 0 };
    expect(parseContentResource(lying, { strictByteSize: true })).toBeNull();
    expect(parseContentResource(lying)?.byteSize).toBe(png.byteSize);
    const exported = await serializeToolsFile([set], {
      exportedWith: "1.1.0",
      exportedAt: NOW,
      resources: [lying],
    });
    const exportedRaw = JSON.parse(exported) as {
      assets: Array<{ byteSize: number }>;
      manifest: { assetsBytes: number };
    };
    expect(exportedRaw.assets[0].byteSize).toBe(png.byteSize);
    expect(exportedRaw.manifest.assetsBytes).toBe(png.byteSize);
    const reparsed = await parseToolsFile(exported);
    expect(reparsed?.checksumOk).toBe(true);
    expect(reparsed?.resources[0].byteSize).toBe(png.byteSize);

    // A larger valid-hash resource declaring byteSize 0 is rejected as well.
    const bytes = new Uint8Array(1024 * 1024);
    bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const large = await contentResourceFromBytes({
      bytes,
      kind: "png",
      name: "Large.png",
      width: 1,
      height: 1,
    });
    const largeSet = setWithTools("set_large", "Large", [
      mediaTool("tool_large", large.sha256, "png"),
    ]);
    const largeText = await serializeToolsFile([largeSet], {
      exportedWith: "1.1.0",
      exportedAt: NOW,
      resources: [large],
    });
    const largeRaw = JSON.parse(largeText) as { assets: Array<{ byteSize: number }> };
    largeRaw.assets[0].byteSize = 0;
    expect(await parseToolsFile(JSON.stringify(largeRaw))).toBeNull();
  });

  it("round-trips schema 33 rawSvg resources in exchange v2 and rejects invalid data, artwork and hash mismatches", async () => {
    const bytes = new TextEncoder().encode(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 10"><text>Raw</text></svg>',
    );
    const raw = await contentResourceFromRawSvg({
      bytes,
      name: "Raw.svg",
      width: 12,
      height: 10,
    });
    const tool: ToolChestTool = {
      id: "tool_raw_svg",
      name: "Raw SVG",
      type: "svg",
      mode: "copy",
      payload: {
        assetHash: raw.sha256,
        assetKind: "rawSvg",
        widthPt: 9,
        heightPt: 7.5,
      },
      tags: [],
      favorite: false,
      createdAt: NOW,
      updatedAt: NOW,
    };
    const set = setWithTools("set_raw_svg", "Raw SVG", [tool]);
    const text = await serializeToolsFile([set], {
      exportedWith: "1.1.0",
      exportedAt: NOW,
      sourceHome: "local",
      resources: [raw],
    });
    const wire = JSON.parse(text) as {
      formatVersion: number;
      assets: Array<Record<string, unknown>>;
      manifest: { assetsBytes: number; assetHashes: string[] };
    };
    expect(wire.formatVersion).toBe(2);
    expect(wire.assets).toHaveLength(1);
    expect(wire.assets[0]).toMatchObject({
      sha256: raw.sha256,
      kind: "rawSvg",
      mime: "image/svg+xml",
      name: "Raw.svg",
      width: 12,
      height: 10,
      byteSize: bytes.byteLength,
      data: raw.data,
    });
    expect(wire.assets[0].svg).toBeUndefined();
    expect(wire.manifest.assetHashes).toEqual([raw.sha256]);
    expect(wire.manifest.assetsBytes).toBe(bytes.byteLength);

    const parsed = await parseToolsFile(text);
    expect(parsed?.checksumOk).toBe(true);
    expect(parsed?.resources[0]).toMatchObject({
      sha256: raw.sha256,
      kind: "rawSvg",
      mime: "image/svg+xml",
      data: raw.data,
    });
    expect(parsed?.resources[0].svg).toBeUndefined();
    expect(parsed?.resources[0].byteSize).toBe(bytes.byteLength);
    expect(parsed?.file.sets[0].tools[0].payload).toMatchObject({
      assetHash: raw.sha256,
      assetKind: "rawSvg",
    });

    const tamperedData = structuredClone(wire);
    tamperedData.assets[0].data = `data:image/svg+xml;base64,${btoa("<svg/>")}`;
    expect(await parseToolsFile(JSON.stringify(tamperedData))).toBeNull();
    const lyingSize = structuredClone(wire);
    lyingSize.assets[0].byteSize = 0;
    expect(await parseToolsFile(JSON.stringify(lyingSize))).toBeNull();
    const withArtwork = structuredClone(wire);
    withArtwork.assets[0].svg = { version: 1 };
    expect(await parseToolsFile(JSON.stringify(withArtwork))).toBeNull();
    const wrongPrefix = structuredClone(wire);
    wrongPrefix.assets[0].data = "data:image/png;base64,AAAA";
    expect(await parseToolsFile(JSON.stringify(wrongPrefix))).toBeNull();
    const badBase64 = structuredClone(wire);
    badBase64.assets[0].data = `${raw.data}!`;
    expect(await parseToolsFile(JSON.stringify(badBase64))).toBeNull();

    expect(parseContentResource(raw, { strictByteSize: true })).toEqual(raw);
    expect(parseContentResource({ ...raw, byteSize: 0 }, { strictByteSize: true })).toBeNull();
    expect(parseContentResource({ ...raw, byteSize: 0 })?.byteSize).toBe(bytes.byteLength);
    expect(parseContentResource({ ...raw, svg: { version: 1 } })).toBeNull();
    expect(parseContentResource({ ...raw, data: "data:image/png;base64,AAAA" })).toBeNull();
    expect(parseContentResource({ ...raw, data: `${raw.data}!` })).toBeNull();
    const units = Math.floor(RAW_SVG_MAX_BYTES / 3) + 1;
    const oversizedData = `${RAW_SVG_DATA_URL_PREFIX}${"A".repeat(units * 4)}`;
    expect(parseContentResource({ ...raw, data: oversizedData, byteSize: units * 3 })).toBeNull();
    const longData = `${RAW_SVG_DATA_URL_PREFIX}${"A".repeat(RAW_SVG_DATA_URL_MAX_CHARS)}`;
    expect(parseContentResource({ ...raw, data: longData, byteSize: 1 })).toBeNull();
    expect(parseContentResource({ ...raw, width: 0 })).toBeNull();
    expect(parseContentResource({ ...raw, width: 1_000_001 })).toBeNull();
    expect(parseContentResource({ ...raw, height: 1.5 })).toBeNull();
    await expect(
      contentResourceFromRawSvg({
        bytes: new Uint8Array(0),
        name: "Empty.svg",
        width: 12,
        height: 10,
      }),
    ).rejects.toThrow("rawSvgInvalidData");
    await expect(
      contentResourceFromRawSvg({
        bytes: new Uint8Array(RAW_SVG_MAX_BYTES + 1),
        name: "Huge.svg",
        width: 12,
        height: 10,
      }),
    ).rejects.toThrow("rawSvgTooLarge");
    await expect(
      contentResourceFromRawSvg({
        bytes,
        name: "Bad.svg",
        width: 0,
        height: 10,
      }),
    ).rejects.toThrow("invalidRawSvgSize");
  });

  it("rejects v1 resource references and never serializes a malformed reference", async () => {
    const { png } = await resources();
    const imageSet = setWithTools("set_media", "Media", [mediaTool("tool_png", png.sha256, "png")]);
    const v1Body = (sets: ToolSet[], extra: Record<string, unknown> = {}) =>
      JSON.stringify({
        formatVersion: 1,
        exportedWith: "1.1.0",
        exportedAt: NOW,
        sets,
        manifest: { checksum: "x", bytes: 1, toolCount: 1 },
        ...extra,
      });
    expect(await parseToolsFile(v1Body([imageSet]))).toBeNull();
    const plain = setWithTools("set_plain", "Plain", []);
    expect(await parseToolsFile(v1Body([plain], { assets: [] }))).toBeNull();
    const selectionTool: ToolChestTool = {
      id: "tool_selection",
      name: "Selection",
      type: "selection",
      mode: "copy",
      payload: {
        selection: {
          version: 1,
          anchor: { x: 0, y: 0 },
          items: [
            {
              kind: "text",
              points: [{ x: 0, y: 0 }],
              color: "#1a2024",
              strokeWidth: 1,
              assetHash: png.sha256,
              assetKind: "png",
            },
          ],
        },
      },
      tags: [],
      favorite: false,
      createdAt: NOW,
      updatedAt: NOW,
    };
    expect(
      await parseToolsFile(v1Body([setWithTools("set_sel", "Sel", [selectionTool])])),
    ).toBeNull();

    const missingHash = mediaTool("tool_missing", png.sha256, "png");
    delete missingHash.payload!.assetHash;
    await expect(
      serializeToolsFile([setWithTools("set_missing", "Missing", [missingHash])], {
        exportedWith: "1.1.0",
        exportedAt: NOW,
        resources: [png],
      }),
    ).rejects.toThrow("invalidToolResource");
    await expect(
      serializeToolsFile(
        [setWithTools("set_bad", "Bad", [mediaTool("tool_bad", "not-a-hash", "png")])],
        { exportedWith: "1.1.0", exportedAt: NOW, resources: [png] },
      ),
    ).rejects.toThrow("invalidToolResource");
  });

  it("refuses to import a set whose resources are missing from the target assets", () => {
    const set = setWithTools("set_dangling", "Dangling", [
      mediaTool("tool_missing", "d".repeat(64), "png"),
    ]);
    const project = makeProject();
    store.setProject(project, null);
    store.clearHistory();
    expect(applyImportedSets("project", [set], "copy", NOW, "local", [])).toEqual([]);
    expect(store.project!.toolChest).toBeUndefined();
    expect(store.project!.assets).toEqual({});
    expect(applyImportedSets("local", [set], "copy", NOW, "local", [])).toEqual([]);
    expect(getLocalToolSets()).toEqual([]);
  });

  it("never throws an internal error for randomly corrupted v2 payloads", async () => {
    const { png } = await resources();
    const set = setWithTools("set_media", "Media", [mediaTool("tool_png", png.sha256, "png")]);
    const valid = JSON.parse(
      await serializeToolsFile([set], {
        exportedWith: "1.1.0",
        exportedAt: NOW,
        resources: [png],
      }),
    ) as Record<string, unknown>;
    const fragments: unknown[] = [
      null,
      -1,
      1e12,
      "",
      "x".repeat(200),
      [],
      {},
      ["a".repeat(64)],
      { data: "data:image/png;base64,AAAA" },
      { svg: { version: 1 } },
      "javascript:alert(1)",
    ];
    for (let index = 0; index < 120; index += 1) {
      const candidate = structuredClone(valid) as Record<string, unknown>;
      const key = ["sets", "assets", "manifest", "exportedWith", "sourceHome", "formatVersion"][
        index % 6
      ];
      candidate[key] = fragments[index % fragments.length];
      if (Array.isArray(candidate.assets)) {
        const asset = (candidate.assets as Record<string, unknown>[])[0];
        if (asset && index % 3 === 0)
          asset[["sha256", "kind", "mime", "data", "svg"][index % 5]] =
            fragments[(index + 3) % fragments.length];
      }
      let result: unknown;
      await expect(
        (async () => {
          result = await parseToolsFile(JSON.stringify(candidate));
        })(),
      ).resolves.toBeUndefined();
      expect(result === null || typeof result === "object").toBe(true);
    }
  });

  it("returns null instead of throwing on malformed base64 resource data", async () => {
    const { png } = await resources();
    const malformed = {
      ...png,
      data: "data:image/png;base64,!!!!",
    };
    expect(() => parseContentResource(malformed)).not.toThrow();
    expect(parseContentResource(malformed)).toBeNull();
    expect(parseContentResource(malformed, { strictByteSize: true })).toBeNull();
    expect(
      parseContentResource({
        ...png,
        mime: "image/jpeg",
        kind: "jpeg",
        data: "data:image/jpeg;base64,@@@",
      }),
    ).toBeNull();
    const set = setWithTools("set_media", "Media", [mediaTool("tool_png", png.sha256, "png")]);
    const text = await serializeToolsFile([set], {
      exportedWith: "1.1.0",
      exportedAt: NOW,
      resources: [png],
    });
    const tampered = JSON.parse(text) as { assets: Array<Record<string, unknown>> };
    tampered.assets[0].data = "data:image/png;base64,!!!!";
    await expect(parseToolsFile(JSON.stringify(tampered))).resolves.toBeNull();
  });

  it("rejects SVG artwork carrying unknown top-level, element or style keys", async () => {
    const { svg } = await resources();
    expect(parseContentResource(svg)).not.toBeNull();
    const baseArtwork = svg.svg as unknown as Record<string, unknown>;
    const elements = baseArtwork.elements as Array<Record<string, unknown>>;
    const style = elements[0].style as Record<string, unknown>;
    expect(parseContentResource({ ...svg, svg: { ...baseArtwork, extra: "x" } })).toBeNull();
    expect(
      parseContentResource({
        ...svg,
        svg: {
          ...baseArtwork,
          elements: [{ ...elements[0], extra: true }, ...elements.slice(1)],
        },
      }),
    ).toBeNull();
    expect(
      parseContentResource({
        ...svg,
        svg: {
          ...baseArtwork,
          elements: [{ ...elements[0], style: { ...style, extra: "y" } }, ...elements.slice(1)],
        },
      }),
    ).toBeNull();
    await expect(
      contentResourceFromSvg({
        name: "Mark.svg",
        artwork: { ...baseArtwork, extra: "x" } as never,
      }),
    ).rejects.toThrow("invalidSvgArtwork");
    const set = setWithTools("set_svg", "SVG", [mediaTool("tool_svg", svg.sha256, "svg")]);
    const text = await serializeToolsFile([set], {
      exportedWith: "1.1.0",
      exportedAt: NOW,
      resources: [svg],
    });
    for (const mutate of [
      (asset: Record<string, unknown>) => {
        asset.svg = { ...(asset.svg as Record<string, unknown>), extra: "x" };
      },
      (asset: Record<string, unknown>) => {
        const artwork = structuredClone(asset.svg) as Record<string, unknown>;
        const list = artwork.elements as Array<Record<string, unknown>>;
        list[0] = { ...list[0], extra: "x" };
        asset.svg = artwork;
      },
      (asset: Record<string, unknown>) => {
        const artwork = structuredClone(asset.svg) as Record<string, unknown>;
        const list = artwork.elements as Array<Record<string, unknown>>;
        const firstStyle = list[0].style as Record<string, unknown>;
        list[0] = { ...list[0], style: { ...firstStyle, extra: "x" } };
        asset.svg = artwork;
      },
    ]) {
      const tampered = JSON.parse(text) as { assets: Array<Record<string, unknown>> };
      mutate(tampered.assets[0]);
      await expect(parseToolsFile(JSON.stringify(tampered))).resolves.toBeNull();
    }
  });
});
