// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { base64ToBytes } from "../src/io/base64";
import { measureSvgElements } from "../src/model/svgArtwork";
import { addItem, createProject, defaultDocument, layersForKind } from "../src/model/layers";
import { validateProject } from "../src/model/integrity";
import type {
  ContentResource,
  ImageAsset,
  MarkupItem,
  Project,
  SelectionRef,
} from "../src/model/types";
import { store } from "../src/state/store";
import { closeAllDialogs } from "../src/ui/dialogs";
import {
  analyzeSelectionCompositionAsync,
  armTool,
  buildSelectionTool,
  contentResourceFromBytes,
  contentResourceFromSvg,
  createSetForHome,
  disarmTool,
  flushLocalLibrary,
  getLocalLibraryResources,
  getLocalToolSets,
  getProjectToolSets,
  getToolChestState,
  initializeLocalLibrary,
  insertToolForHome,
  placeToolChestCopy,
  resetLocalLibraryForTests,
  saveCompositionAsTool,
  saveDisplayName,
  selectionToolResourceMissing,
} from "../src/features/toolChest";
import { TOOL_LIBRARY_DB_NAME } from "../src/features/toolChest/io/toolLibraryDb";
import { pageIdFor, withTestPageIds } from "./helpers/pages";

const NOW = "2026-01-01T00:00:00.000Z";
const PNG_DATA =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
const JPEG_DATA =
  "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==";
const PNG_BYTES = base64ToBytes(PNG_DATA);
const JPEG_BYTES = base64ToBytes(JPEG_DATA);

function deleteToolLibraryDb(): Promise<void> {
  return new Promise((resolve) => {
    const request = indexedDB.deleteDatabase(TOOL_LIBRARY_DB_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
    request.onblocked = () => resolve();
  });
}

function makeProject(): Project {
  return withTestPageIds(createProject(defaultDocument("Plan.pdf", 1)));
}

function legacyRasterAsset(
  id: string,
  resource: ContentResource,
  overrides: Partial<ImageAsset> = {},
): ImageAsset {
  return {
    id,
    name: resource.name,
    mime: resource.mime,
    width: resource.width,
    height: resource.height,
    byteSize: resource.byteSize,
    data: resource.data ?? "",
    ...overrides,
  };
}

function addImageItem(
  project: Project,
  id: string,
  assetId: string,
  points: { x: number; y: number }[],
) {
  const layer = layersForKind(project, "draw")[0];
  const item: MarkupItem = {
    id,
    pageId: pageIdFor(1),
    kind: "image",
    points,
    color: "#7aa2f7",
    strokeWidth: 1,
    image: { assetId, mode: "annotation" },
    label: assetId,
    createdAt: NOW,
    updatedAt: NOW,
  };
  addItem(project, layer.id, item);
  return { layerId: layer.id, itemId: id };
}

function addRect(project: Project, id = "item_rect"): SelectionRef {
  const layer = layersForKind(project, "draw")[0];
  const item: MarkupItem = {
    id,
    pageId: pageIdFor(1),
    kind: "rect",
    points: [
      { x: 120, y: 20 },
      { x: 150, y: 40 },
    ],
    color: "#e30613",
    strokeWidth: 2,
    createdAt: NOW,
    updatedAt: NOW,
  };
  addItem(project, layer.id, item);
  return { layerId: layer.id, itemId: id };
}

async function legacyMediaResources() {
  const png = await contentResourceFromBytes({
    bytes: PNG_BYTES,
    kind: "png",
    name: "Legacy.png",
    width: 1,
    height: 1,
  });
  const jpeg = await contentResourceFromBytes({
    bytes: JPEG_BYTES,
    kind: "jpeg",
    name: "Legacy.jpg",
    width: 1,
    height: 1,
  });
  return { png, jpeg };
}

function selectionSnapshotForHashes(pngHash: string, jpegHash: string) {
  return {
    version: 1 as const,
    anchor: { x: 10, y: 20 },
    items: [
      {
        kind: "image" as const,
        points: [
          { x: 10, y: 20 },
          { x: 30, y: 40 },
        ],
        color: "#7aa2f7",
        strokeWidth: 1,
        label: "Legacy.png",
        assetHash: pngHash,
        assetKind: "png" as const,
      },
      {
        kind: "image" as const,
        points: [
          { x: 40, y: 20 },
          { x: 60, y: 40 },
        ],
        color: "#7aa2f7",
        strokeWidth: 1,
        label: "Legacy.jpg",
        assetHash: jpegHash,
        assetKind: "jpeg" as const,
      },
      {
        kind: "rect" as const,
        points: [
          { x: 70, y: 20 },
          { x: 90, y: 40 },
        ],
        color: "#e30613",
        strokeWidth: 2,
      },
    ],
  };
}

function projectIssueCodes(project: Project): string[] {
  return validateProject(project)
    .filter((issue) => ["asset", "tool"].includes(issue.entity?.kind ?? ""))
    .map((issue) => issue.code);
}

beforeEach(async () => {
  localStorage.clear();
  store.closeProject();
  disarmTool();
  closeAllDialogs();
  document.querySelectorAll(".dialog-layer").forEach((node) => node.remove());
  for (const child of [...document.body.children]) {
    if (child.classList.contains("toast-stack")) child.replaceChildren();
    else child.remove();
  }
  getToolChestState().sources = { project: true, local: true };
  getToolChestState().selection = { kind: "set", source: "project", setId: "" };
  getToolChestState().recent = [];
  await deleteToolLibraryDb();
  resetLocalLibraryForTests();
  await initializeLocalLibrary();
  saveDisplayName("Anna");
});

afterEach(async () => {
  disarmTool();
  closeAllDialogs();
  await flushLocalLibrary().catch(() => undefined);
  await deleteToolLibraryDb();
  localStorage.clear();
  resetLocalLibraryForTests();
  store.closeProject();
  vi.restoreAllMocks();
});

describe("selection tools with pre-31 hashless assets", () => {
  it("hashes hashless PNG and JPEG items when saving to the project and backfills in one undo step", async () => {
    const { png, jpeg } = await legacyMediaResources();
    const project = makeProject();
    const pngAsset = legacyRasterAsset("legacy_png", png);
    const jpegAsset = legacyRasterAsset("legacy_jpg", jpeg);
    project.assets.legacy_png = pngAsset;
    project.assets.legacy_jpg = jpegAsset;
    const refs = [
      addImageItem(project, "item_png", "legacy_png", [
        { x: 10, y: 20 },
        { x: 30, y: 40 },
      ]),
      addImageItem(project, "item_png_copy", "legacy_png", [
        { x: 40, y: 20 },
        { x: 60, y: 40 },
      ]),
      addImageItem(project, "item_jpg", "legacy_jpg", [
        { x: 70, y: 20 },
        { x: 90, y: 40 },
      ]),
    ];
    store.setProject(project, null);
    store.setSelectionMany(refs);
    store.clearHistory();
    const saved = await saveCompositionAsTool({
      name: "Legacy media",
      homes: ["project"],
      setIds: {},
      newSetName: "Legacy sets",
    });
    expect(saved?.project).toBeTruthy();
    const tool = getProjectToolSets()[0].tools[0];
    expect(tool.type).toBe("selection");
    const items = tool.payload!.selection!.items;
    expect(items).toHaveLength(3);
    expect(items[0]).toMatchObject({ assetHash: png.sha256, assetKind: "png" });
    expect(items[2]).toMatchObject({ assetHash: jpeg.sha256, assetKind: "jpeg" });
    expect(JSON.stringify(tool.payload?.selection)).not.toContain("data:image");
    // Existing assets are backfilled and reused, never duplicated.
    expect(Object.keys(store.project!.assets).sort()).toEqual(["legacy_jpg", "legacy_png"]);
    expect(store.project!.assets.legacy_png).toMatchObject({ sha256: png.sha256, kind: "png" });
    expect(store.project!.assets.legacy_jpg).toMatchObject({ sha256: jpeg.sha256, kind: "jpeg" });
    expect(projectIssueCodes(store.project!)).not.toContain("missingAssetHash");
    expect(projectIssueCodes(store.project!)).not.toContain("missingToolResource");
    expect(projectIssueCodes(store.project!)).not.toContain("invalidToolSelection");
    // One undo step restores hashless assets and removes the tool/set together.
    store.undo();
    expect(getProjectToolSets()).toHaveLength(0);
    expect(store.project!.assets.legacy_png.sha256).toBeUndefined();
    expect(store.project!.assets.legacy_png.kind).toBeUndefined();
    expect(store.project!.assets.legacy_jpg.sha256).toBeUndefined();
    store.redo();
    expect(getProjectToolSets()[0].tools[0].type).toBe("selection");
    expect(store.project!.assets.legacy_png.sha256).toBe(png.sha256);
    expect(store.project!.assets.legacy_jpg.sha256).toBe(jpeg.sha256);
  });

  it("leaves the project untouched on a local-only save and creates independent copies for both homes", async () => {
    const { png, jpeg } = await legacyMediaResources();
    const localProject = makeProject();
    localProject.assets.legacy_png = legacyRasterAsset("legacy_png", png);
    localProject.assets.legacy_jpg = legacyRasterAsset("legacy_jpg", jpeg);
    const localRefs = [
      addImageItem(localProject, "item_png", "legacy_png", [
        { x: 10, y: 20 },
        { x: 30, y: 40 },
      ]),
      addImageItem(localProject, "item_jpg", "legacy_jpg", [
        { x: 40, y: 20 },
        { x: 60, y: 40 },
      ]),
    ];
    store.setProject(localProject, null);
    store.setSelectionMany(localRefs);
    store.clearHistory();
    const localSaved = await saveCompositionAsTool({
      name: "Local legacy",
      homes: ["local"],
      setIds: {},
      newSetName: "Local legacy sets",
    });
    expect(localSaved?.local).toBeTruthy();
    expect(localSaved?.project).toBeUndefined();
    expect(getProjectToolSets()).toHaveLength(0);
    expect(store.project!.toolChest).toBeUndefined();
    expect(store.project!.assets.legacy_png.sha256).toBeUndefined();
    expect(store.project!.assets.legacy_png.kind).toBeUndefined();
    expect(store.project!.assets.legacy_jpg.sha256).toBeUndefined();
    expect(store.canUndo).toBe(false);
    await flushLocalLibrary();
    expect(getLocalToolSets()[0].tools[0].payload?.selection?.items[0]).toMatchObject({
      assetHash: png.sha256,
      assetKind: "png",
    });
    expect(
      getLocalLibraryResources()
        .map((entry) => entry.sha256)
        .sort(),
    ).toEqual([png.sha256, jpeg.sha256].sort());

    // The local tool resolves from the computer library and reuses/backfills
    // the hashless project assets in one placement undo step.
    const localTool = getLocalToolSets()[0].tools[0];
    expect(await armTool("local", getLocalToolSets()[0].id, localTool.id)).toBe(true);
    expect(placeToolChestCopy({ x: 250, y: 250 })).toBe(true);
    expect(store.project!.layers.flatMap((layer) => layer.items)).toHaveLength(4);
    expect(Object.keys(store.project!.assets).sort()).toEqual(["legacy_jpg", "legacy_png"]);
    expect(store.project!.assets.legacy_png).toMatchObject({ sha256: png.sha256, kind: "png" });
    expect(store.project!.assets.legacy_jpg).toMatchObject({ sha256: jpeg.sha256, kind: "jpeg" });
    store.undo();
    expect(store.project!.layers.flatMap((layer) => layer.items)).toHaveLength(2);
    expect(store.project!.assets.legacy_png.sha256).toBeUndefined();
    store.redo();
    expect(store.project!.assets.legacy_png.sha256).toBe(png.sha256);
    disarmTool();

    // A fresh project saves to both homes as independent copies.
    await deleteToolLibraryDb();
    resetLocalLibraryForTests();
    await initializeLocalLibrary();
    const bothProject = makeProject();
    bothProject.assets.legacy_png = legacyRasterAsset("legacy_png", png);
    bothProject.assets.legacy_jpg = legacyRasterAsset("legacy_jpg", jpeg);
    const bothRefs = [
      addImageItem(bothProject, "item_png", "legacy_png", [
        { x: 10, y: 20 },
        { x: 30, y: 40 },
      ]),
      addImageItem(bothProject, "item_jpg", "legacy_jpg", [
        { x: 40, y: 20 },
        { x: 60, y: 40 },
      ]),
    ];
    store.setProject(bothProject, null);
    store.setSelectionMany(bothRefs);
    store.clearHistory();
    const bothSaved = await saveCompositionAsTool({
      name: "Both legacy",
      homes: ["project", "local"],
      setIds: {},
      newSetName: "Both legacy sets",
    });
    expect(bothSaved?.project).toBeTruthy();
    expect(bothSaved?.local).toBeTruthy();
    expect(bothSaved?.project).not.toBe(bothSaved?.local);
    expect(store.project!.assets.legacy_png).toMatchObject({ sha256: png.sha256, kind: "png" });
    expect(store.project!.assets.legacy_jpg).toMatchObject({ sha256: jpeg.sha256, kind: "jpeg" });
    await flushLocalLibrary();
    expect(
      getLocalLibraryResources()
        .map((entry) => entry.sha256)
        .sort(),
    ).toEqual([png.sha256, jpeg.sha256].sort());
    getProjectToolSets()[0].tools[0].payload!.selection!.items[0].label = "Changed";
    expect(getLocalToolSets()[0].tools[0].payload?.selection?.items[0].label).toBe("legacy_png");
  });

  it("hashes a hashless normalized SVG artwork and backfills it on save", async () => {
    const elements = [
      { type: "rect" as const, x: 1, y: 1, width: 22, height: 22, style: { fill: "#e30613" } },
    ];
    const svg = await contentResourceFromSvg({
      name: "Legacy.svg",
      artwork: {
        version: 1,
        viewBox: { x: 0, y: 0, width: 24, height: 24 },
        elements,
        ...measureSvgElements(elements),
      },
    });
    const project = makeProject();
    project.assets.legacy_svg = {
      id: "legacy_svg",
      name: "Legacy.svg",
      mime: "image/svg+xml",
      width: 24,
      height: 24,
      byteSize: svg.byteSize,
      data: "",
      svg: structuredClone(svg.svg!),
    };
    const imageRef = addImageItem(project, "item_svg", "legacy_svg", [
      { x: 10, y: 20 },
      { x: 30, y: 40 },
    ]);
    const rectRef = addRect(project);
    store.setProject(project, null);
    store.setSelectionMany([imageRef, rectRef]);
    store.clearHistory();
    const saved = await saveCompositionAsTool({
      name: "Legacy SVG",
      homes: ["project", "local"],
      setIds: {},
      newSetName: "Legacy SVG sets",
    });
    expect(saved?.project).toBeTruthy();
    expect(saved?.local).toBeTruthy();
    const projectTool = getProjectToolSets()[0].tools[0];
    expect(projectTool.payload?.selection?.items[0]).toMatchObject({
      assetHash: svg.sha256,
      assetKind: "svg",
    });
    const serialized = JSON.stringify(projectTool.payload?.selection);
    expect(serialized).not.toContain('"elements"');
    expect(serialized).not.toContain('"viewBox"');
    expect(serialized).not.toContain("data:image");
    expect(Object.keys(store.project!.assets)).toEqual(["legacy_svg"]);
    expect(store.project!.assets.legacy_svg).toMatchObject({ sha256: svg.sha256, kind: "svg" });
    expect(projectIssueCodes(store.project!)).not.toContain("missingAssetHash");
    expect(projectIssueCodes(store.project!)).not.toContain("missingToolResource");
    await flushLocalLibrary();
    expect(getLocalLibraryResources().map((entry) => entry.sha256)).toEqual([svg.sha256]);
    store.undo();
    expect(store.project!.assets.legacy_svg.sha256).toBeUndefined();
    expect(store.project!.assets.legacy_svg.kind).toBeUndefined();
    expect(store.project!.assets.legacy_svg.svg).toEqual(svg.svg);
  });

  it("rejects corrupt or unreadable hashless bytes with a clear invalid-resource result and no writes", async () => {
    const png = await contentResourceFromBytes({
      bytes: PNG_BYTES,
      kind: "png",
      name: "Legacy.png",
      width: 1,
      height: 1,
    });
    const project = makeProject();
    project.assets.legacy_bad = {
      id: "legacy_bad",
      name: "Broken.png",
      mime: "image/png",
      width: 1,
      height: 1,
      byteSize: 4,
      data: "not-an-image",
    };
    const refs = [
      addImageItem(project, "item_bad", "legacy_bad", [
        { x: 10, y: 20 },
        { x: 30, y: 40 },
      ]),
      addRect(project),
    ];
    store.setProject(project, null);
    store.setSelectionMany(refs);
    expect(await analyzeSelectionCompositionAsync(project, store.ui.selection)).toEqual({
      ok: false,
      problem: "invalidResource",
    });
    expect(
      await saveCompositionAsTool({ name: "Broken", homes: ["project", "local"], setIds: {} }),
    ).toBeNull();
    expect(getProjectToolSets()).toHaveLength(0);
    expect(getLocalToolSets()).toHaveLength(0);
    expect(store.project!.assets.legacy_bad.sha256).toBeUndefined();
    void png;
  });

  it("resolves and backfills an imported selection snapshot against a hashless project PNG asset", async () => {
    const { png, jpeg } = await legacyMediaResources();
    const project = makeProject();
    project.assets.legacy_png = legacyRasterAsset("legacy_png", png);
    project.assets.legacy_jpg = legacyRasterAsset("legacy_jpg", jpeg);
    const tool = buildSelectionTool(selectionSnapshotForHashes(png.sha256, jpeg.sha256), {
      id: "tool_imported",
      name: "Imported legacy",
      now: NOW,
    })!;
    store.setProject(project, null);
    const set = createSetForHome("project", { name: "Imported" })!;
    insertToolForHome("project", set.id, tool);
    expect(selectionToolResourceMissing(tool, "project", store.project!)).toBe(false);
    store.setSelectionMany([]);
    store.clearHistory();
    expect(await armTool("project", set.id, tool.id)).toBe(true);
    // Arming only resolves in memory; the project mutation backfills on placement.
    expect(store.project!.assets.legacy_png.sha256).toBeUndefined();
    expect(store.project!.assets.legacy_png.kind).toBeUndefined();
    expect(placeToolChestCopy({ x: 200, y: 200 })).toBe(true);
    const placed = store.project!.layers.flatMap((layer) => layer.items);
    expect(placed).toHaveLength(3);
    const placedAssetIds = placed
      .filter((item) => item.kind === "image")
      .map((item) => item.image?.assetId)
      .sort();
    expect(placedAssetIds).toEqual(["legacy_jpg", "legacy_png"]);
    expect(Object.keys(store.project!.assets).sort()).toEqual(["legacy_jpg", "legacy_png"]);
    expect(store.project!.assets.legacy_png).toMatchObject({ sha256: png.sha256, kind: "png" });
    expect(store.project!.assets.legacy_jpg).toMatchObject({ sha256: jpeg.sha256, kind: "jpeg" });
    const codes = projectIssueCodes(store.project!);
    expect(codes).not.toContain("missingToolResource");
    expect(codes).not.toContain("invalidToolSelection");
    expect(codes).not.toContain("missingAssetHash");
    expect(codes).not.toContain("invalidAssetHash");
    expect(codes).not.toContain("duplicateAssetHash");
    store.undo();
    expect(store.project!.layers.flatMap((layer) => layer.items)).toHaveLength(0);
    expect(store.project!.assets.legacy_png.sha256).toBeUndefined();
    store.redo();
    expect(store.project!.layers.flatMap((layer) => layer.items)).toHaveLength(3);
    expect(store.project!.assets.legacy_png.sha256).toBe(png.sha256);
  });

  it("resolves and backfills an imported selection snapshot against a hashless project SVG artwork", async () => {
    const elements = [
      { type: "rect" as const, x: 1, y: 1, width: 22, height: 22, style: { fill: "#e30613" } },
    ];
    const svg = await contentResourceFromSvg({
      name: "Legacy.svg",
      artwork: {
        version: 1,
        viewBox: { x: 0, y: 0, width: 24, height: 24 },
        elements,
        ...measureSvgElements(elements),
      },
    });
    const project = makeProject();
    const legacySvg: ImageAsset = {
      id: "legacy_svg",
      name: "Legacy.svg",
      mime: "image/svg+xml",
      width: 24,
      height: 24,
      byteSize: svg.byteSize,
      data: "",
      svg: structuredClone(svg.svg!),
    };
    project.assets.legacy_svg = legacySvg;
    const tool = buildSelectionTool(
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
            assetHash: svg.sha256,
            assetKind: "svg",
          },
          {
            kind: "rect",
            points: [
              { x: 40, y: 20 },
              { x: 60, y: 40 },
            ],
            color: "#e30613",
            strokeWidth: 2,
          },
        ],
      },
      { id: "tool_svg_imported", name: "Imported SVG legacy", now: NOW },
    )!;
    store.setProject(project, null);
    const set = createSetForHome("project", { name: "SVG legacy" })!;
    insertToolForHome("project", set.id, tool);
    expect(selectionToolResourceMissing(tool, "project", store.project!)).toBe(false);
    store.setSelectionMany([]);
    store.clearHistory();
    expect(await armTool("project", set.id, tool.id)).toBe(true);
    expect(placeToolChestCopy({ x: 300, y: 300 })).toBe(true);
    const placedImage = store
      .project!.layers.flatMap((layer) => layer.items)
      .find((item) => item.kind === "image")!;
    expect(placedImage.image).toEqual({ assetId: "legacy_svg", mode: "annotation" });
    expect(Object.keys(store.project!.assets)).toEqual(["legacy_svg"]);
    expect(store.project!.assets.legacy_svg).toMatchObject({ sha256: svg.sha256, kind: "svg" });
    expect(store.project!.assets.legacy_svg.svg).toEqual(svg.svg);
    expect(projectIssueCodes(store.project!)).not.toContain("missingToolResource");
    expect(projectIssueCodes(store.project!)).not.toContain("invalidToolSelection");
  });

  it("refuses missing and corrupt resources without creating partial items", async () => {
    const { png, jpeg } = await legacyMediaResources();
    const project = makeProject();
    project.assets.corrupt = {
      id: "corrupt",
      name: "Corrupt.png",
      mime: "image/png",
      kind: "png",
      sha256: "a".repeat(64),
      width: 1,
      height: 1,
      byteSize: 4,
      data: "not-an-image",
    };
    const tool = buildSelectionTool(selectionSnapshotForHashes(png.sha256, jpeg.sha256), {
      id: "tool_missing_media",
      name: "Missing media",
      now: NOW,
    })!;
    store.setProject(project, null);
    const set = createSetForHome("project", { name: "Missing" })!;
    insertToolForHome("project", set.id, tool);
    const corruptTool = buildSelectionTool(
      {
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
            assetHash: "a".repeat(64),
            assetKind: "png",
          },
          {
            kind: "rect",
            points: [
              { x: 10, y: 0 },
              { x: 20, y: 10 },
            ],
            color: "#e30613",
            strokeWidth: 2,
          },
        ],
      },
      { id: "tool_corrupt", name: "Corrupt media", now: NOW },
    )!;
    insertToolForHome("project", set.id, corruptTool);
    store.setSelectionMany([]);
    store.clearHistory();
    // Missing resources.
    await armTool("project", set.id, tool.id);
    expect(placeToolChestCopy({ x: 100, y: 100 })).toBe(true);
    expect(store.project!.layers.flatMap((layer) => layer.items)).toHaveLength(0);
    expect(document.querySelector(".toast-stack")?.textContent).toContain(
      "Composition resource missing",
    );
    document.querySelector(".toast-stack")?.replaceChildren();
    disarmTool();
    // Existing resource with matching hash but corrupt bytes.
    await armTool("project", set.id, corruptTool.id);
    expect(placeToolChestCopy({ x: 100, y: 100 })).toBe(true);
    expect(store.project!.layers.flatMap((layer) => layer.items)).toHaveLength(0);
    expect(document.querySelector(".toast-stack")?.textContent).toContain("could not be read");
    expect(store.project!.assets.corrupt.sha256).toBe("a".repeat(64));
    disarmTool();
  });
});
