// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { store } from "../src/state/store";
import { createProject, defaultDocument, layersForKind } from "../src/model/layers";
import type { ContentResource, Project, ToolChestTool } from "../src/model/types";
import {
  armTool,
  armedOverrideKeys,
  contentResourceFromBytes,
  createSetForHome,
  disarmTool,
  dropToolChestTool,
  flushLocalLibrary,
  getProjectToolSets,
  getToolChestState,
  initializeLocalLibrary,
  insertToolForHome,
  mutateLocalLibrary,
  placeToolChestCopy,
  resetArmedOverrides,
  resetLocalLibraryForTests,
  setArmedImageMode,
  setArmedImageOpacity,
  setArmedImageRotation,
  setArmedImageSize,
  setArmedRepeat,
  toolChestGhost,
} from "../src/features/toolChest";
import { selectionHandles } from "../src/canvas/selectionHandles";
import { TOOL_LIBRARY_DB_NAME } from "../src/features/toolChest/io/toolLibraryDb";
import { withTestPageIds } from "./helpers/pages";

const NOW = "2026-01-01T00:00:00.000Z";
const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 8, 9, 10]);
const PNG_DATA = `data:image/png;base64,${btoa(String.fromCharCode(...PNG_BYTES))}`;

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

async function pngResource(name = "Decal.png"): Promise<ContentResource> {
  return contentResourceFromBytes({ bytes: PNG_BYTES, kind: "png", name, width: 2, height: 2 });
}

function imageTool(hash: string, options: Partial<ToolChestTool["payload"]> = {}): ToolChestTool {
  return {
    id: "tool_image",
    name: "Decal",
    type: "image",
    mode: "copy",
    payload: {
      assetHash: hash,
      assetKind: "png",
      widthPt: 60,
      heightPt: 40,
      imageMode: "background",
      opacity: 0.5,
      rotation: 10,
      ...options,
    },
    tags: [],
    favorite: false,
    createdAt: NOW,
    updatedAt: NOW,
  };
}

function projectAsset(resource: ContentResource) {
  return {
    id: "img_existing",
    name: resource.name,
    kind: resource.kind,
    mime: resource.mime,
    sha256: resource.sha256,
    width: resource.width,
    height: resource.height,
    byteSize: resource.byteSize,
    data: resource.data ?? "",
  };
}

beforeEach(async () => {
  localStorage.clear();
  store.closeProject();
  disarmTool();
  getToolChestState().sources = { project: true, local: true };
  getToolChestState().selection = { kind: "favourites" };
  getToolChestState().recent = [];
  await deleteToolLibraryDb();
  resetLocalLibraryForTests();
  await initializeLocalLibrary();
});

afterEach(async () => {
  disarmTool();
  await flushLocalLibrary().catch(() => undefined);
  store.closeProject();
  await deleteToolLibraryDb();
  localStorage.clear();
  resetLocalLibraryForTests();
  vi.unstubAllGlobals();
});

describe("image tool arming, ghost and placement", () => {
  it("arms with a pointer ghost, places a normal embedded image item and undoes in one step", async () => {
    const resource = await pngResource();
    const project = makeProject();
    project.assets["img_existing"] = projectAsset(resource);
    store.setProject(project, null);
    const set = createSetForHome("project", { name: "Media" })!;
    insertToolForHome("project", set.id, imageTool(resource.sha256));

    expect(await armTool("project", set.id, "tool_image")).toBe(true);
    expect(store.ui.activeTool).toBe("image");
    const ghost = toolChestGhost({ x: 100, y: 200 });
    expect(ghost).toMatchObject({
      kind: "toolChestImage",
      opacity: 0.5,
      rotation: 10,
    });
    if (ghost?.kind === "toolChestImage") {
      expect(ghost.points).toEqual([
        { x: 70, y: 180 },
        { x: 130, y: 220 },
      ]);
      expect(ghost.imageSrc).toBe(PNG_DATA);
    }

    const before = store.project!.layers.flatMap((layer) => layer.items).length;
    expect(placeToolChestCopy({ x: 100, y: 200 })).toBe(true);
    const placed = store.project!.layers.flatMap((layer) => layer.items).at(-1)!;
    expect(placed).toMatchObject({
      kind: "image",
      points: [
        { x: 70, y: 180 },
        { x: 130, y: 220 },
      ],
      opacity: 0.5,
      rotation: 10,
      image: { assetId: "img_existing", mode: "background" },
    });
    expect(
      selectionHandles(placed, (point) => point).some((handle) => handle.role === "rotate"),
    ).toBe(true);
    expect(store.project!.layers.flatMap((layer) => layer.items).length).toBe(before + 1);
    expect(getProjectToolSets()[0].tools[0].payload).toMatchObject({
      widthPt: 60,
      heightPt: 40,
      opacity: 0.5,
      rotation: 10,
    });

    store.undo();
    expect(store.project!.layers.flatMap((layer) => layer.items).length).toBe(before);
    store.redo();
    expect(store.project!.layers.flatMap((layer) => layer.items).length).toBe(before + 1);
  });

  it("adds a local tool's resource to the project in the same mutation and removes both on undo", async () => {
    const resource = await pngResource();
    const localTool = imageTool(resource.sha256);
    const localSet = {
      id: "set_local",
      name: "Local media",
      icon: "toolbox",
      tags: [],
      favorite: false,
      order: 0,
      revision: 1,
      updatedAt: NOW,
      tools: [localTool],
    };
    expect(mutateLocalLibrary({ sets: [localSet], addResources: [resource] })).toEqual({
      ok: true,
    });
    await expect(flushLocalLibrary()).resolves.toEqual({ ok: true });
    const project = makeProject();
    store.setProject(project, null);
    store.clearHistory();

    expect(await armTool("local", localSet.id, localTool.id)).toBe(true);
    expect(placeToolChestCopy({ x: 40, y: 50 })).toBe(true);
    expect(Object.values(store.project!.assets)).toHaveLength(1);
    expect(Object.values(store.project!.assets)[0]).toMatchObject({
      sha256: resource.sha256,
      kind: "png",
    });
    const placed = store.project!.layers.flatMap((layer) => layer.items).at(-1)!;
    const assetId = placed.image!.assetId;
    expect(store.project!.assets[assetId]).toBeDefined();

    store.undo();
    expect(store.project!.assets).toEqual({});
    expect(store.project!.layers.flatMap((layer) => layer.items)).toHaveLength(0);
    store.redo();
    expect(store.project!.assets[assetId]).toBeDefined();
    expect(store.project!.layers.flatMap((layer) => layer.items)).toHaveLength(1);
  });

  it("reuses and hashes a pre-31 project asset with identical bytes instead of duplicating it", async () => {
    const resource = await pngResource();
    const localSet = {
      id: "set_local",
      name: "Local media",
      icon: "toolbox",
      tags: [],
      favorite: false,
      order: 0,
      revision: 1,
      updatedAt: NOW,
      tools: [imageTool(resource.sha256)],
    };
    expect(mutateLocalLibrary({ sets: [localSet], addResources: [resource] })).toEqual({
      ok: true,
    });
    await expect(flushLocalLibrary()).resolves.toEqual({ ok: true });
    const project = makeProject();
    project.assets["img_legacy"] = {
      id: "img_legacy",
      name: "Decal.png",
      mime: "image/png",
      width: 2,
      height: 2,
      byteSize: PNG_BYTES.length,
      data: PNG_DATA,
    };
    store.setProject(project, null);
    expect(await armTool("local", localSet.id, "tool_image")).toBe(true);
    expect(placeToolChestCopy({ x: 60, y: 70 })).toBe(true);
    expect(Object.values(store.project!.assets)).toHaveLength(1);
    expect(store.project!.assets.img_legacy).toMatchObject({
      sha256: resource.sha256,
      kind: "png",
    });
    expect(store.project!.layers.flatMap((layer) => layer.items).at(-1)!.image?.assetId).toBe(
      "img_legacy",
    );
  });
});

it("places an image tool from a canvas tile drop at the dropped page point", async () => {
  const resource = await pngResource();
  const project = makeProject();
  project.assets["img_existing"] = projectAsset(resource);
  store.setProject(project, null);
  const set = createSetForHome("project", { name: "Media" })!;
  insertToolForHome("project", set.id, imageTool(resource.sha256));
  expect(
    await dropToolChestTool(
      { source: "project", setId: set.id, toolId: "tool_image" },
      { x: 220, y: 180 },
    ),
  ).toBe(true);
  const placed = store.project!.layers.flatMap((layer) => layer.items).at(-1)!;
  expect(placed).toMatchObject({
    kind: "image",
    points: [
      { x: 190, y: 160 },
      { x: 250, y: 200 },
    ],
  });
});

describe("temporary image overrides", () => {
  it("applies rotation, opacity, mode and proportional size, then resets without touching the tool", async () => {
    const resource = await pngResource();
    const project = makeProject();
    project.assets["img_existing"] = projectAsset(resource);
    store.setProject(project, null);
    const set = createSetForHome("project", { name: "Media" })!;
    insertToolForHome("project", set.id, imageTool(resource.sha256));
    expect(await armTool("project", set.id, "tool_image")).toBe(true);

    setArmedImageRotation(45);
    setArmedImageOpacity(0.25);
    setArmedImageMode("annotation");
    setArmedImageSize("width", 120);
    const armed = getToolChestState().armed!;
    expect(armedOverrideKeys(armed)).toEqual(
      expect.arrayContaining(["imageRotation", "imageOpacity", "imageMode", "imageSize"]),
    );
    const ghost = toolChestGhost({ x: 0, y: 0 });
    if (ghost?.kind === "toolChestImage") {
      expect(ghost.points).toEqual([
        { x: -60, y: -40 },
        { x: 60, y: 40 },
      ]);
      expect(ghost.opacity).toBe(0.25);
      expect(ghost.rotation).toBe(45);
    }
    expect(placeToolChestCopy({ x: 0, y: 0 })).toBe(true);
    const placed = store.project!.layers.flatMap((layer) => layer.items).at(-1)!;
    expect(placed).toMatchObject({
      opacity: 0.25,
      rotation: 45,
      points: [
        { x: -60, y: -40 },
        { x: 60, y: 40 },
      ],
      image: { assetId: "img_existing", mode: "annotation" },
    });
    expect(armedOverrideKeys(getToolChestState().armed)).toEqual([]);
    expect(getProjectToolSets()[0].tools[0].payload).toMatchObject({
      widthPt: 60,
      heightPt: 40,
      opacity: 0.5,
      rotation: 10,
      imageMode: "background",
    });
  });

  it("resets overrides explicitly and disarms after one placement when Repeat is off", async () => {
    const resource = await pngResource();
    const project = makeProject();
    project.assets["img_existing"] = projectAsset(resource);
    store.setProject(project, null);
    const set = createSetForHome("project", { name: "Media" })!;
    insertToolForHome("project", set.id, imageTool(resource.sha256));
    expect(await armTool("project", set.id, "tool_image")).toBe(true);
    setArmedImageRotation(90);
    expect(armedOverrideKeys(getToolChestState().armed)).toContain("imageRotation");
    resetArmedOverrides(getToolChestState().armed);
    expect(armedOverrideKeys(getToolChestState().armed)).toEqual([]);
    setArmedRepeat(false);
    expect(placeToolChestCopy({ x: 50, y: 50 })).toBe(true);
    expect(getToolChestState().armed).toBeNull();
    expect(store.ui.activeTool).toBe("select");
  });
});

describe("image placement refusals and missing resources", () => {
  it("refuses a hidden or locked target layer and writes nothing", async () => {
    const resource = await pngResource();
    const project = makeProject();
    project.assets["img_existing"] = projectAsset(resource);
    store.setProject(project, null);
    const set = createSetForHome("project", { name: "Media" })!;
    insertToolForHome("project", set.id, imageTool(resource.sha256));
    expect(await armTool("project", set.id, "tool_image")).toBe(true);
    const draw = layersForKind(store.project!, "draw")[0];
    store.project!.activeLayerId = draw.id;
    const before = store.project!.layers.flatMap((layer) => layer.items).length;
    draw.locked = true;
    expect(placeToolChestCopy({ x: 20, y: 20 })).toBe(true);
    expect(store.project!.layers.flatMap((layer) => layer.items).length).toBe(before);
    draw.locked = false;
    draw.visible = false;
    expect(placeToolChestCopy({ x: 20, y: 20 })).toBe(true);
    expect(store.project!.layers.flatMap((layer) => layer.items).length).toBe(before);
    draw.visible = true;
    expect(placeToolChestCopy({ x: 20, y: 20 })).toBe(true);
    expect(store.project!.layers.flatMap((layer) => layer.items).length).toBe(before + 1);
  });

  it("refuses arming and placement in a view-only session", async () => {
    const resource = await pngResource();
    const project = makeProject();
    project.assets["img_existing"] = projectAsset(resource);
    store.setProject(project, null);
    const set = createSetForHome("project", { name: "Media" })!;
    insertToolForHome("project", set.id, imageTool(resource.sha256));
    store.setReadOnly(true);
    expect(await armTool("project", set.id, "tool_image")).toBe(false);
    expect(getToolChestState().armed).toBeNull();
    const before = store.project!.layers.flatMap((layer) => layer.items).length;
    expect(placeToolChestCopy({ x: 10, y: 10 })).toBe(false);
    expect(store.project!.layers.flatMap((layer) => layer.items).length).toBe(before);
    expect(store.project!.assets.img_existing).toBeDefined();
  });

  it("degrades safely and refuses placement when the image resource is missing or invalid", async () => {
    const resource = await pngResource();
    const project = makeProject();
    project.assets["img_bad"] = {
      ...projectAsset(resource),
      kind: "png",
      sha256: resource.sha256,
      data: "",
    };
    store.setProject(project, null);
    const set = createSetForHome("project", { name: "Media" })!;
    insertToolForHome("project", set.id, imageTool(resource.sha256));
    expect(await armTool("project", set.id, "tool_image")).toBe(true);
    const ghost = toolChestGhost({ x: 0, y: 0 });
    expect(ghost?.kind).toBe("toolChestImage");
    if (ghost?.kind === "toolChestImage") expect(ghost.imageSrc).toBeUndefined();
    const before = store.project!.layers.flatMap((layer) => layer.items).length;
    expect(placeToolChestCopy({ x: 10, y: 10 })).toBe(true);
    expect(store.project!.layers.flatMap((layer) => layer.items).length).toBe(before);
    expect(() => toolChestGhost({ x: 0, y: 0 })).not.toThrow();
  });
});
