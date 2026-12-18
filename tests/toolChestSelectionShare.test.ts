// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { closeAllDialogs } from "../src/ui/dialogs";
import { store } from "../src/state/store";
import { createProject, defaultDocument } from "../src/model/layers";
import type {
  ContentResource,
  ImageAsset,
  Project,
  ToolChestTool,
  ToolSet,
} from "../src/model/types";
import { measureSvgElements } from "../src/model/svgArtwork";
import { validateProject } from "../src/model/integrity";
import { parseProjectWithReport, serializeProject } from "../src/io/projectFile";
import {
  PACKAGE_WARNING_LOCAL_SET_BYTES,
  PACKAGE_WARNING_TOTAL_BYTES,
  DEFAULT_PACKAGE_OPTIONS,
  estimatePackageBytes,
  portableProjectJson,
} from "../src/features/projectPackage/model";
import { buildToolSetExports, localToolSetOptions } from "../src/features/projectPackage/toolSets";
import {
  applyImportedSets,
  buildSelectionTool,
  contentResourceFromBytes,
  contentResourceFromSvg,
  copySetToHome,
  flushLocalLibrary,
  getLocalLibraryResources,
  getLocalToolSets,
  initializeLocalLibrary,
  mutateLocalLibrary,
  parseToolsFile,
  promptForPackagedToolSets,
  resetLocalLibraryForTests,
  selectionToolSummary,
  serializeToolsFile,
} from "../src/features/toolChest";
import { TOOL_LIBRARY_DB_NAME } from "../src/features/toolChest/io/toolLibraryDb";
import { withTestPageIds } from "./helpers/pages";

const NOW = "2026-01-01T00:00:00.000Z";
const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 7, 8]);

function deleteToolLibraryDb(): Promise<void> {
  return new Promise((resolve) => {
    const request = indexedDB.deleteDatabase(TOOL_LIBRARY_DB_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
    request.onblocked = () => resolve();
  });
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
}

function makeProject(): Project {
  return withTestPageIds(createProject(defaultDocument("Plan.pdf", 1)));
}

async function resources(): Promise<{ png: ContentResource; svg: ContentResource }> {
  const png = await contentResourceFromBytes({
    bytes: PNG_BYTES,
    kind: "png",
    name: "Photo.png",
    width: 2,
    height: 2,
  });
  const elements = [
    { type: "rect" as const, x: 1, y: 1, width: 22, height: 22, style: { fill: "#e30613" } },
  ];
  const svg = await contentResourceFromSvg({
    name: "Sign.svg",
    artwork: {
      version: 1,
      viewBox: { x: 0, y: 0, width: 24, height: 24 },
      elements,
      ...measureSvgElements(elements),
    },
  });
  return { png, svg };
}

function assetFor(id: string, resource: ContentResource): ImageAsset {
  return {
    id,
    name: resource.name,
    kind: resource.kind,
    mime: resource.mime,
    sha256: resource.sha256,
    width: resource.width,
    height: resource.height,
    byteSize: resource.byteSize,
    data: resource.data ?? "",
    ...(resource.svg ? { svg: structuredClone(resource.svg) } : {}),
  };
}

function selectionToolWithResources(
  id: string,
  png: ContentResource,
  svg: ContentResource,
): ToolChestTool {
  return buildSelectionTool(
    {
      version: 1,
      anchor: { x: 10, y: 20 },
      items: [
        {
          kind: "image",
          points: [
            { x: 10, y: 20 },
            { x: 30, y: 40 },
          ],
          color: "#7aa2f7",
          strokeWidth: 1,
          label: "Photo",
          assetHash: png.sha256,
          assetKind: "png",
        },
        {
          kind: "image",
          points: [
            { x: 40, y: 20 },
            { x: 60, y: 40 },
          ],
          color: "#7aa2f7",
          strokeWidth: 1,
          label: "Sign",
          assetHash: svg.sha256,
          assetKind: "svg",
        },
        {
          kind: "text",
          points: [{ x: 20, y: 50 }],
          color: "#1a2024",
          strokeWidth: 1,
          text: "Label",
        },
      ],
    },
    { id, name: "Media composition", now: NOW },
  )!;
}

function selectionToolResourceFree(id: string): ToolChestTool {
  return buildSelectionTool(
    {
      version: 1,
      anchor: { x: 0, y: 0 },
      items: [
        {
          kind: "rect",
          points: [
            { x: 0, y: 0 },
            { x: 10, y: 10 },
          ],
          color: "#e30613",
          strokeWidth: 2,
        },
        { kind: "text", points: [{ x: 5, y: 5 }], color: "#1a2024", strokeWidth: 1, text: "Hi" },
      ],
    },
    { id, name: "Plain composition", now: NOW },
  )!;
}

function setWithTools(id: string, name: string, tools: ToolChestTool[]): ToolSet {
  return {
    id,
    name,
    icon: "toolbox",
    tags: [],
    favorite: false,
    order: 0,
    revision: 1,
    updatedAt: NOW,
    tools,
  };
}

beforeEach(async () => {
  localStorage.clear();
  store.closeProject();
  closeAllDialogs();
  document.querySelectorAll(".dialog-layer").forEach((node) => node.remove());
  document.body.replaceChildren();
  await deleteToolLibraryDb();
  resetLocalLibraryForTests();
  await initializeLocalLibrary();
});

afterEach(async () => {
  await flushLocalLibrary().catch(() => undefined);
  closeAllDialogs();
  store.closeProject();
  await deleteToolLibraryDb();
  localStorage.clear();
  resetLocalLibraryForTests();
  vi.restoreAllMocks();
});

describe("selection tool exchange, copies, packages and doctor", () => {
  it("keeps resource-free selection tools in .gridscalr-tools v1 and imports independent copies", async () => {
    const set = setWithTools("set_plain", "Plain", [selectionToolResourceFree("tool_plain")]);
    const before = JSON.stringify(set);
    const text = await serializeToolsFile([set], {
      exportedWith: "1.1.0",
      exportedAt: NOW,
      sourceHome: "project",
    });
    const raw = JSON.parse(text) as { formatVersion: number; assets?: unknown };
    expect(raw.formatVersion).toBe(1);
    expect(raw.assets).toBeUndefined();
    expect(JSON.stringify(set)).toBe(before);
    const parsed = await parseToolsFile(text);
    expect(parsed?.checksumOk).toBe(true);
    expect(parsed?.file.sets[0].tools[0].type).toBe("selection");
    expect(parsed?.file.sets[0].tools[0].payload?.selection?.items).toHaveLength(2);
    expect(parsed?.resources).toEqual([]);
    const imported = applyImportedSets(
      "local",
      parsed!.file.sets,
      "copy",
      parsed!.file.exportedAt,
      "project",
      parsed!.resources,
    );
    expect(imported).toHaveLength(1);
    expect(getLocalToolSets()[0].tools[0].type).toBe("selection");
    expect(getLocalToolSets()[0].tools[0].id).not.toBe("tool_plain");
    expect(getLocalToolSets()[0].tools[0].payload?.selection).toEqual(
      parsed!.file.sets[0].tools[0].payload?.selection,
    );
  });

  it("serializes selection image/SVG resources once in v2, imports/dedups and refuses v1 with resources", async () => {
    const { png, svg } = await resources();
    const tool = selectionToolWithResources("tool_media", png, svg);
    const set = setWithTools("set_media", "Media", [
      tool,
      { ...tool, id: "tool_media_2", name: "Again" },
    ]);
    const text = await serializeToolsFile([set], {
      exportedWith: "1.1.0",
      exportedAt: NOW,
      sourceHome: "project",
      resources: [png, svg],
    });
    const raw = JSON.parse(text) as { formatVersion: number; assets: ContentResource[] };
    expect(raw.formatVersion).toBe(2);
    expect(raw.assets.map((asset) => asset.sha256).sort()).toEqual([png.sha256, svg.sha256].sort());
    const parsed = await parseToolsFile(text);
    expect(parsed?.checksumOk).toBe(true);
    expect(parsed?.resources.map((resource) => resource.sha256).sort()).toEqual(
      [png.sha256, svg.sha256].sort(),
    );
    expect(parsed?.file.sets[0].tools[0].payload?.selection?.items[0]).toMatchObject({
      assetHash: png.sha256,
      assetKind: "png",
    });
    const imported = applyImportedSets(
      "local",
      parsed!.file.sets,
      "copy",
      parsed!.file.exportedAt,
      "project",
      parsed!.resources,
    );
    expect(imported).toHaveLength(1);
    await flushLocalLibrary();
    expect(getLocalToolSets()[0].tools.map((entry) => entry.type)).toEqual([
      "selection",
      "selection",
    ]);
    expect(
      getLocalLibraryResources()
        .map((resource) => resource.sha256)
        .sort(),
    ).toEqual([png.sha256, svg.sha256].sort());
    // Importing again deduplicates resources in the local store.
    applyImportedSets(
      "local",
      parsed!.file.sets,
      "copy",
      parsed!.file.exportedAt,
      "project",
      parsed!.resources,
    );
    await flushLocalLibrary();
    expect(getLocalLibraryResources()).toHaveLength(2);
    // A v1 file cannot carry a resource-bearing selection tool.
    const v1 = JSON.stringify({ formatVersion: 1, sets: [set] });
    expect(await parseToolsFile(v1)).toBeNull();
  });

  it("copies selection tools between homes with their resources and independent snapshots", async () => {
    const { png, svg } = await resources();
    const project = makeProject();
    project.assets["asset_png"] = assetFor("asset_png", png);
    project.assets["asset_svg"] = assetFor("asset_svg", svg);
    project.toolChest = {
      version: 1,
      sets: [
        setWithTools("set_project_media", "Project media", [
          selectionToolWithResources("tool_media", png, svg),
        ]),
      ],
    };
    store.setProject(project, null);
    store.clearHistory();
    const copied = copySetToHome({
      fromHome: "project",
      setId: "set_project_media",
      toHome: "local",
    });
    expect(copied).not.toBeNull();
    await flushLocalLibrary();
    expect(getLocalToolSets()[0].tools[0].type).toBe("selection");
    expect(
      getLocalLibraryResources()
        .map((resource) => resource.sha256)
        .sort(),
    ).toEqual([png.sha256, svg.sha256].sort());
    expect(project.toolChest.sets[0].tools[0].payload?.selection?.items).toHaveLength(3);
    // Independent copy: mutating the local copy does not change the project.
    getLocalToolSets()[0].tools[0].payload!.selection!.items[0].label = "Changed";
    expect(project.toolChest.sets[0].tools[0].payload?.selection?.items[0].label).toBe("Photo");
  });

  it("preserves selection tools in project packages and local-set opt-in exports", async () => {
    const { png, svg } = await resources();
    const tool = selectionToolWithResources("tool_media", png, svg);
    const project = makeProject();
    project.assets["asset_png"] = assetFor("asset_png", png);
    project.assets["asset_svg"] = assetFor("asset_svg", svg);
    project.toolChest = {
      version: 1,
      sets: [setWithTools("set_project_media", "Project media", [tool])],
    };
    const json = portableProjectJson(project, new Map());
    expect(() => parseProjectWithReport(json)).not.toThrow();
    const raw = JSON.parse(json) as {
      assets: Record<string, { sha256?: string }>;
      toolChest: { sets: Array<{ tools: ToolChestTool[] }> };
    };
    expect(raw.assets.asset_png.sha256).toBe(png.sha256);
    expect(raw.toolChest.sets[0].tools[0].type).toBe("selection");
    const withAsset = estimatePackageBytes(project, DEFAULT_PACKAGE_OPTIONS, 0);
    const withoutAssets = structuredClone(project);
    withoutAssets.assets = {};
    expect(withAsset).toBeGreaterThan(
      estimatePackageBytes(withoutAssets, DEFAULT_PACKAGE_OPTIONS, 0),
    );

    const localSet = setWithTools("set_local_media", "Local media", [tool]);
    expect(mutateLocalLibrary({ sets: [localSet], addResources: [png, svg] })).toEqual({
      ok: true,
    });
    await flushLocalLibrary();
    const options = localToolSetOptions();
    expect(options[0]).toMatchObject({ id: "set_local_media", name: "Local media", toolCount: 1 });
    const exports = await buildToolSetExports({
      ...DEFAULT_PACKAGE_OPTIONS,
      includeLocalToolSets: true,
      localToolSetIds: ["set_local_media"],
    });
    expect(exports).toHaveLength(1);
    const text = new TextDecoder().decode(
      Uint8Array.from(atob(exports[0].dataBase64), (char) => char.charCodeAt(0)),
    );
    const parsed = await parseToolsFile(text);
    expect(parsed?.file.formatVersion).toBe(2);
    expect(parsed?.resources.map((resource) => resource.sha256).sort()).toEqual(
      [png.sha256, svg.sha256].sort(),
    );
    expect(parsed?.file.sets[0].tools[0].type).toBe("selection");
    // Recipient flow: reset library, choose Import to computer library, keep source untouched.
    await deleteToolLibraryDb();
    resetLocalLibraryForTests();
    await initializeLocalLibrary();
    const pending = promptForPackagedToolSets([text]);
    await nextFrame();
    const importButton = [
      ...document.querySelectorAll<HTMLButtonElement>(".dialog-layer button"),
    ].find((button) => button.textContent?.includes("Import to computer library"))!;
    importButton.click();
    await expect(pending).resolves.toBe(1);
    await flushLocalLibrary();
    const imported = getLocalToolSets()[0];
    expect(imported.tools[0].type).toBe("selection");
    expect(imported.id).not.toBe("set_local_media");
    expect(imported.copiedFrom).toMatchObject({ store: "local", setId: "set_local_media" });
    expect(
      getLocalLibraryResources()
        .map((resource) => resource.sha256)
        .sort(),
    ).toEqual([png.sha256, svg.sha256].sort());
    expect(selectionToolSummary(imported.tools[0])).toEqual({ count: 3, layerKind: "draw" });
    expect(PACKAGE_WARNING_TOTAL_BYTES).toBe(100 * 1024 * 1024);
    expect(PACKAGE_WARNING_LOCAL_SET_BYTES).toBe(50 * 1024 * 1024);
  });

  it("opens a project with selection tools without a local library and reports doctor rules", async () => {
    const { png, svg } = await resources();
    const project = makeProject();
    project.assets["asset_png"] = assetFor("asset_png", png);
    project.assets["asset_svg"] = assetFor("asset_svg", svg);
    const good = selectionToolWithResources("tool_good", png, svg);
    const missing = structuredClone(good);
    missing.id = "tool_missing";
    missing.name = "Missing";
    missing.payload!.selection!.items.find(
      (item) => item.kind === "image" && item.assetKind === "svg",
    )!.assetHash = "b".repeat(64);
    const broken = buildSelectionTool(
      {
        version: 1,
        anchor: { x: 0, y: 0 },
        items: [
          {
            kind: "rect",
            points: [
              { x: 0, y: 0 },
              { x: 10, y: 10 },
            ],
            color: "#e30613",
            strokeWidth: 2,
          },
          { kind: "text", points: [{ x: 5, y: 5 }], color: "#1a2024", strokeWidth: 1, text: "Hi" },
        ],
      },
      { id: "tool_broken", name: "Broken", now: NOW },
    )!;
    // Broken mix: measurement + drawing items in one snapshot (hand-edited).
    broken.payload!.selection = {
      version: 1,
      anchor: { x: 0, y: 0 },
      items: [
        {
          kind: "rect",
          points: [
            { x: 0, y: 0 },
            { x: 10, y: 10 },
          ],
          color: "#e30613",
          strokeWidth: 2,
        },
        {
          kind: "length",
          points: [
            { x: 0, y: 0 },
            { x: 20, y: 0 },
          ],
          color: "#f70808",
          strokeWidth: 2,
        },
      ],
    };
    const tooFew = buildSelectionTool(
      {
        version: 1,
        anchor: { x: 0, y: 0 },
        items: [
          {
            kind: "rect",
            points: [
              { x: 0, y: 0 },
              { x: 10, y: 10 },
            ],
            color: "#e30613",
            strokeWidth: 2,
          },
          { kind: "text", points: [{ x: 5, y: 5 }], color: "#1a2024", strokeWidth: 1, text: "Hi" },
        ],
      },
      { id: "tool_few", name: "Too few", now: NOW },
    )!;
    tooFew.payload!.selection!.items = [tooFew.payload!.selection!.items[0]];
    project.toolChest = {
      version: 1,
      sets: [setWithTools("set_doctor", "Doctor", [good, missing, broken, tooFew])],
    };
    const parsed = parseProjectWithReport(serializeProject(project)).project;
    const issues = validateProject(parsed);
    const codesFor = (id: string) =>
      issues
        .filter((issue) => issue.entity?.kind === "tool" && issue.entity.id === id)
        .map((issue) => issue.code);
    expect(codesFor("tool_good")).toEqual([]);
    expect(codesFor("tool_missing")).toContain("missingToolResource");
    expect(codesFor("tool_broken")).toContain("invalidToolSelection");
    expect(codesFor("tool_few")).toContain("invalidToolSelection");
    // Preserved data: the snapshots are still present after load and validation.
    expect(parsed.toolChest?.sets[0].tools).toHaveLength(4);
    expect(parsed.toolChest?.sets[0].tools[1].payload?.selection?.items).toHaveLength(3);
    // Opening works with no local library initialized.
    resetLocalLibraryForTests();
    expect(parsed.toolChest?.sets[0].tools[0].type).toBe("selection");
  });
});
