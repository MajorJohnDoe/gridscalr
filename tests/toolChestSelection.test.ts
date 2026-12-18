// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setLanguagePreference } from "../src/i18n";
import { createManualCalibration, setPageCalibration } from "../src/model/calibration";
import { measureSvgElements } from "../src/model/svgArtwork";
import { addItem, createProject, defaultDocument, layersForKind } from "../src/model/layers";
import type {
  ContentResource,
  ImageAsset,
  MarkupItem,
  Project,
  SelectionRef,
} from "../src/model/types";
import { store } from "../src/state/store";
import { serializeProject as snapshotText } from "../src/state/snapshot";
import { closeAllDialogs } from "../src/ui/dialogs";
import {
  analyzeSelectionComposition,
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
  isValidSelectionSnapshot,
  layerKindForTool,
  placeToolChestCopy,
  resetLocalLibraryForTests,
  saveCompositionAsTool,
  saveDisplayName,
  selectionToolSummary,
  selectionToolUserTemplate,
  selectionToolResourceMissing,
  toolChestGhost,
} from "../src/features/toolChest";
import { TOOL_LIBRARY_DB_NAME } from "../src/features/toolChest/io/toolLibraryDb";
import { selectionBounds, scaleSelection } from "../src/model/transform";
import { pageIdFor, withTestPageIds } from "./helpers/pages";

const NOW = "2026-01-01T00:00:00.000Z";
const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 4, 5, 6, 7]);

function deleteToolLibraryDb(): Promise<void> {
  return new Promise((resolve) => {
    const request = indexedDB.deleteDatabase(TOOL_LIBRARY_DB_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
    request.onblocked = () => resolve();
  });
}

function makeProject(pageCount = 1): Project {
  return withTestPageIds(createProject(defaultDocument("Plan.pdf", pageCount)));
}

async function pngResource(name = "Photo.png"): Promise<ContentResource> {
  return contentResourceFromBytes({ bytes: PNG_BYTES, kind: "png", name, width: 4, height: 3 });
}

async function svgResource(name = "Sign.svg"): Promise<ContentResource> {
  const elements = [
    {
      type: "rect" as const,
      x: 1,
      y: 1,
      width: 20,
      height: 20,
      style: { fill: "#e30613" },
    },
  ];
  return contentResourceFromSvg({
    name,
    artwork: {
      version: 1,
      viewBox: { x: 0, y: 0, width: 24, height: 24 },
      elements,
      ...measureSvgElements(elements),
    },
  });
}

function imageAsset(id: string, resource: ContentResource): ImageAsset {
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

function addDraw(project: Project, item: Partial<MarkupItem> & { id: string }): SelectionRef {
  const layer = layersForKind(project, "draw")[0];
  const full: MarkupItem = {
    pageId: pageIdFor(1),
    kind: "rect",
    points: [
      { x: 10, y: 20 },
      { x: 50, y: 40 },
    ],
    color: "#e30613",
    strokeWidth: 2,
    createdAt: NOW,
    updatedAt: NOW,
    ...item,
  };
  addItem(project, layer.id, full);
  return { layerId: layer.id, itemId: item.id };
}

function addMeasure(project: Project, item: Partial<MarkupItem> & { id: string }): SelectionRef {
  const layer = layersForKind(project, "measure")[0];
  const full: MarkupItem = {
    pageId: pageIdFor(1),
    kind: "length",
    points: [
      { x: 10, y: 20 },
      { x: 110, y: 20 },
    ],
    color: "#f70808",
    strokeWidth: 2,
    categoryId: project.categories[0].id,
    createdAt: NOW,
    updatedAt: NOW,
    ...item,
  };
  addItem(project, layer.id, full);
  return { layerId: layer.id, itemId: item.id };
}

async function compositionWithMedia(): Promise<{
  project: Project;
  refs: SelectionRef[];
  png: ContentResource;
  svg: ContentResource;
}> {
  const project = makeProject();
  const png = await pngResource();
  const svg = await svgResource();
  project.assets["asset_png"] = imageAsset("asset_png", png);
  project.assets["asset_svg"] = imageAsset("asset_svg", svg);
  const refs = [
    addDraw(project, {
      id: "item_png",
      kind: "image",
      points: [
        { x: 100, y: 100 },
        { x: 140, y: 130 },
      ],
      image: { assetId: "asset_png", mode: "background" },
      opacity: 0.6,
      rotation: 5,
      label: "Photo",
    }),
    addDraw(project, {
      id: "item_svg",
      kind: "image",
      points: [
        { x: 160, y: 90 },
        { x: 190, y: 120 },
      ],
      image: { assetId: "asset_svg", mode: "annotation" },
      label: "Sign",
    }),
    addDraw(project, {
      id: "item_note",
      kind: "text",
      dynamicText: {
        template: "Reviewed {user} {date}",
        resolved: "Reviewed Old",
        resolvedAt: NOW,
      },
      points: [{ x: 120, y: 150 }],
      text: "Reviewed Old",
      rotation: 12,
    }),
  ];
  return { project, refs, png, svg };
}

beforeEach(async () => {
  localStorage.clear();
  store.closeProject();
  disarmTool();
  closeAllDialogs();
  document.body.replaceChildren();
  getToolChestState().sources = { project: true, local: true };
  getToolChestState().selection = { kind: "set", source: "project", setId: "" };
  getToolChestState().recent = [];
  await setLanguagePreference("en");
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

describe("selection composition validation and snapshot", () => {
  it("rejects empty, too-few, hidden, mixed, cross-page, schedule and missing-resource selections", async () => {
    const project = makeProject(2);
    const draw1 = addDraw(project, { id: "d1" });
    expect(analyzeSelectionComposition(project, [])).toEqual({ ok: false, problem: "empty" });
    expect(analyzeSelectionComposition(project, [draw1])).toEqual({
      ok: false,
      problem: "tooFew",
    });

    const hidden = addDraw(project, { id: "hidden", visible: false });
    expect(analyzeSelectionComposition(project, [draw1, hidden])).toEqual({
      ok: false,
      problem: "hidden",
    });

    const measure = addMeasure(project, { id: "m1" });
    expect(analyzeSelectionComposition(project, [draw1, measure])).toEqual({
      ok: false,
      problem: "mixedKinds",
    });

    const otherPage = addDraw(project, { id: "d2", pageId: pageIdFor(2) });
    expect(analyzeSelectionComposition(project, [draw1, otherPage])).toEqual({
      ok: false,
      problem: "crossPage",
    });

    const draw2 = addDraw(project, { id: "d3" });
    const schedule = addDraw(project, {
      id: "sched",
      kind: "schedule",
      scheduleId: "sched_def",
    });
    expect(analyzeSelectionComposition(project, [draw2, schedule])).toEqual({
      ok: false,
      problem: "schedule",
    });

    const png = await pngResource();
    const image = addDraw(project, {
      id: "img_broken",
      kind: "image",
      points: [
        { x: 0, y: 0 },
        { x: 10, y: 10 },
      ],
      image: { assetId: "missing_asset", mode: "annotation" },
    });
    expect(analyzeSelectionComposition(project, [draw2, image])).toEqual({
      ok: false,
      problem: "missingResource",
    });
    project.assets["asset_ok"] = imageAsset("asset_ok", png);
    const goodImage = addDraw(project, {
      id: "img_ok",
      kind: "image",
      points: [
        { x: 0, y: 0 },
        { x: 10, y: 10 },
      ],
      image: { assetId: "asset_ok", mode: "background" },
    });
    expect(analyzeSelectionComposition(project, [draw2, goodImage]).ok).toBe(true);
  });

  it("allows locked items, produces a deterministic order/anchor and stores no identity/timestamps/data", async () => {
    const project = makeProject();
    const png = await pngResource();
    project.assets["asset_png"] = imageAsset("asset_png", png);
    const locked = addDraw(project, {
      id: "item_locked",
      kind: "rect",
      points: [
        { x: 10, y: 20 },
        { x: 50, y: 40 },
      ],
      locked: true,
      visible: true,
      scale: { pointsPerMeter: 123, sourceUnit: "m" },
      custom: { field: "value" },
    });
    const text = addDraw(project, {
      id: "item_text",
      kind: "text",
      points: [{ x: 30, y: 60 }],
      text: "Hello",
      fontSize: 11,
    });
    const image = addDraw(project, {
      id: "item_image",
      kind: "image",
      points: [
        { x: 80, y: 10 },
        { x: 120, y: 40 },
      ],
      image: { assetId: "asset_png", mode: "background" },
      locked: true,
    });
    const forward = analyzeSelectionComposition(project, [locked, text, image]);
    const reverse = analyzeSelectionComposition(project, [image, text, locked]);
    expect(forward.ok && reverse.ok).toBe(true);
    if (!forward.ok || !reverse.ok) return;
    expect(forward.composition.snapshot).toEqual(reverse.composition.snapshot);
    expect(forward.composition.layerKind).toBe("draw");
    expect(forward.composition.snapshot.anchor).toEqual({ x: 10, y: 10 });
    expect(forward.composition.snapshot.items).toHaveLength(3);
    const serialized = JSON.stringify(forward.composition.snapshot);
    expect(serialized).not.toContain("item_locked");
    expect(serialized).not.toContain("item_text");
    expect(serialized).not.toContain("item_image");
    expect(serialized).not.toContain("page_1");
    expect(serialized).not.toContain("createdAt");
    expect(serialized).not.toContain("updatedAt");
    expect(serialized).not.toContain("asset_png");
    expect(serialized).not.toContain("data:image");
    expect(serialized).not.toContain("locked");
    expect(serialized).not.toContain("visible");
    expect(serialized).not.toContain("pointsPerMeter");
    expect(serialized).not.toContain("field");
    const imageItem = forward.composition.snapshot.items.find((item) => item.kind === "image")!;
    expect(imageItem.assetHash).toBe(png.sha256);
    expect(imageItem.assetKind).toBe("png");
    expect(imageItem.image).toBeUndefined();
    expect(forward.composition.resources.map((entry) => entry.sha256)).toEqual([png.sha256]);

    const tool = buildSelectionTool(forward.composition.snapshot, {
      id: "tool_comp",
      name: "Composition",
      now: NOW,
    })!;
    expect(tool.type).toBe("selection");
    expect(tool.mode).toBe("copy");
    expect(layerKindForTool(tool)).toBe("draw");
    expect(selectionToolSummary(tool)).toEqual({ count: 3, layerKind: "draw" });
    expect(selectionToolResourceMissing(tool, "project", project)).toBe(false);
    expect(
      layerKindForTool({
        ...tool,
        payload: {
          selection: {
            version: 1,
            anchor: { x: 0, y: 0 },
            items: [
              { kind: "length", points: [{ x: 0, y: 0 }], color: "#f70808", strokeWidth: 2 },
              { kind: "rect", points: [{ x: 1, y: 1 }], color: "#e30613", strokeWidth: 2 },
            ],
          },
        },
      }),
    ).toBe("draw");
    expect(isValidSelectionSnapshot(tool.payload?.selection)).toBe(true);
  });

  it("keeps snapshots and tools independent from later source edits and tool edits", async () => {
    const project = makeProject();
    const rect = addDraw(project, {
      id: "item_rect",
      kind: "rect",
      points: [
        { x: 0, y: 0 },
        { x: 20, y: 20 },
      ],
      text: "Original",
      dynamicText: { template: "Original", resolved: "Original", resolvedAt: NOW },
    });
    const text = addDraw(project, {
      id: "item_text",
      kind: "text",
      points: [{ x: 5, y: 5 }],
      text: "Keep",
    });
    const analysis = analyzeSelectionComposition(project, [rect, text]);
    expect(analysis.ok).toBe(true);
    if (!analysis.ok) return;
    const tool = buildSelectionTool(analysis.composition.snapshot, {
      id: "tool_comp",
      name: "Composition",
      now: NOW,
    })!;
    const firstSource = project.layers
      .flatMap((layer) => layer.items)
      .find((item) => item.id === "item_text")!;
    firstSource.text = "Changed later";
    firstSource.color = "#0000ff";
    const snapshotItem = analysis.composition.snapshot.items.find((item) => item.kind === "text")!;
    expect(snapshotItem.text).toBe("Keep");
    expect(snapshotItem.color).toBe("#e30613");
    const toolItem = tool.payload!.selection!.items.find((item) => item.kind === "text")!;
    expect(toolItem.text).toBe("Keep");
    tool.payload!.selection!.items[0].points[0].x = 999;
    expect(analysis.composition.snapshot.items[0].points[0].x).not.toBe(999);
    analysis.composition.snapshot.items[0].points[0].y = 888;
    expect(tool.payload!.selection!.items[0].points[0].y).not.toBe(888);
  });

  it("detects a user token template in a composition", () => {
    const project = makeProject();
    addDraw(project, {
      id: "item_text",
      kind: "text",
      points: [{ x: 0, y: 0 }],
      text: "Reviewed {user}",
      dynamicText: { template: "Reviewed {user}", resolved: "Reviewed A", resolvedAt: NOW },
    });
    addDraw(project, { id: "item_rect" });
    const analysis = analyzeSelectionComposition(project, [
      { layerId: layersForKind(project, "draw")[0].id, itemId: "item_text" },
      { layerId: layersForKind(project, "draw")[0].id, itemId: "item_rect" },
    ]);
    expect(analysis.ok).toBe(true);
    if (!analysis.ok) return;
    const tool = buildSelectionTool(analysis.composition.snapshot, {
      id: "tool_comp",
      name: "Reviewed",
      now: NOW,
    })!;
    expect(selectionToolUserTemplate(tool)).toContain("{user}");
  });
});

describe("saving selection tools across homes", () => {
  it("saves to project, local and both with independent copies, resource dedup and one project undo step", async () => {
    const { project, refs, png, svg } = await compositionWithMedia();
    store.setProject(project, null);
    store.setSelectionMany(refs);
    store.clearHistory();
    const projectSet = createSetForHome("project", { name: "Compositions" })!;
    const localSet = createSetForHome("local", { name: "Local compositions" })!;
    await flushLocalLibrary();
    const projectCountBefore = getProjectToolSets()[0].tools.length;
    const saved = await saveCompositionAsTool({
      name: "Marked media",
      homes: ["project", "local"],
      setIds: { project: projectSet.id, local: localSet.id },
    });
    expect(saved?.project).toBeTruthy();
    expect(saved?.local).toBeTruthy();
    expect(saved!.project).not.toBe(saved!.local);
    const projectTools = getProjectToolSets()[0].tools;
    expect(projectTools).toHaveLength(projectCountBefore + 1);
    expect(projectTools.at(-1)).toMatchObject({
      name: "Marked media",
      type: "selection",
      mode: "copy",
    });
    expect(getLocalToolSets()[0].tools).toHaveLength(1);
    expect(getLocalToolSets()[0].tools[0].type).toBe("selection");
    const localResources = getLocalLibraryResources();
    expect(localResources.map((entry) => entry.sha256).sort()).toEqual(
      [png.sha256, svg.sha256].sort(),
    );
    expect(getLocalToolSets()[0].tools[0].payload?.selection?.items).toHaveLength(3);
    // The project snapshot and local snapshot are independent copies.
    getProjectToolSets()[0].tools.at(-1)!.payload!.selection!.items[0].text = "Mutated";
    expect(getLocalToolSets()[0].tools[0].payload?.selection?.items[0].text).not.toBe("Mutated");
    // Undo removes the project tool and leaves the local copy untouched.
    store.undo();
    expect(getProjectToolSets()[0].tools).toHaveLength(projectCountBefore);
    expect(getLocalToolSets()[0].tools).toHaveLength(1);
    store.redo();
    expect(getProjectToolSets()[0].tools).toHaveLength(projectCountBefore + 1);
    // Saving the same selection again reuses local resources without duplicating them.
    await saveCompositionAsTool({
      name: "Marked media again",
      homes: ["local"],
      setIds: { local: localSet.id },
    });
    await flushLocalLibrary();
    expect(getLocalLibraryResources()).toHaveLength(2);
    expect(getLocalToolSets()[0].tools).toHaveLength(2);
  });

  it("creates a new set in one undo step and allows local saves in view-only", async () => {
    const { project, refs } = await compositionWithMedia();
    store.setProject(project, null);
    store.setSelectionMany(refs);
    store.clearHistory();
    const saved = await saveCompositionAsTool({
      name: "Fresh",
      homes: ["project"],
      setIds: {},
      newSetName: "Fresh set",
    });
    expect(saved?.project).toBeTruthy();
    expect(getProjectToolSets()).toHaveLength(1);
    expect(getProjectToolSets()[0].name).toBe("Fresh set");
    store.undo();
    expect(getProjectToolSets()).toHaveLength(0);
    expect(Object.values(store.project!.assets)).toHaveLength(2);

    store.setReadOnly(true);
    const projectSnapshotsBefore = getProjectToolSets().length;
    const readOnlyProject = await saveCompositionAsTool({
      name: "Refused",
      homes: ["project"],
      setIds: {},
      newSetName: "Refused set",
    });
    expect(readOnlyProject).toBeNull();
    expect(getProjectToolSets()).toHaveLength(projectSnapshotsBefore);
    const readOnlyLocal = await saveCompositionAsTool({
      name: "Local only",
      homes: ["local"],
      setIds: {},
      newSetName: "Local only set",
    });
    expect(readOnlyLocal?.local).toBeTruthy();
    expect(getLocalToolSets()[0].name).toBe("Local only set");
  });

  it("refuses mixed selections and missing resources without writing", async () => {
    const project = makeProject();
    const draw = addDraw(project, { id: "d1" });
    const measure = addMeasure(project, { id: "m1" });
    store.setProject(project, null);
    store.setSelectionMany([draw, measure]);
    expect(
      await saveCompositionAsTool({ name: "Mixed", homes: ["project"], setIds: {} }),
    ).toBeNull();
    expect(getProjectToolSets()).toHaveLength(0);
  });
});

describe("selection tool placement", () => {
  it("shows a translated ghost, places all items in one layer and undo step, and selects them as a normal group", async () => {
    const { project, refs, png, svg } = await compositionWithMedia();
    const textItem = project.layers
      .flatMap((layer) => layer.items)
      .find((item) => item.id === "item_note")!;
    textItem.dynamicText = {
      template: "Reviewed {user}",
      resolved: "Reviewed Old",
      resolvedAt: NOW,
    };
    textItem.text = "Reviewed Old";
    store.setProject(project, null);
    store.setSelectionMany(refs);
    const saved = await saveCompositionAsTool({
      name: "Media comp",
      homes: ["project"],
      setIds: {},
      newSetName: "Comps",
    });
    expect(saved?.project).toBeTruthy();
    const set = getProjectToolSets()[0];
    const tool = set.tools[0];
    const analysis = analyzeSelectionComposition(project, refs);
    expect(analysis.ok).toBe(true);
    if (!analysis.ok) return;
    const stored = tool.payload!.selection!;
    const expectedAnchor = stored.anchor;
    saveDisplayName("Anna");
    store.setSelectionMany([]);
    store.clearHistory();
    expect(await armTool("project", set.id, tool.id)).toBe(true);
    expect(store.ui.activeTool).toBe("select");
    const ghost = toolChestGhost({ x: 200, y: 300 });
    expect(ghost?.kind).toBe("toolChest");
    if (ghost?.kind === "toolChest") {
      const ghostItems = ghost.items ?? [];
      expect(ghostItems).toHaveLength(3);
      const note = ghostItems.find((item) => item.kind === "text")!;
      const originalNote = stored.items.find((item) => item.kind === "text")!;
      expect(note.points[0]).toEqual({
        x: originalNote.points[0].x + (200 - expectedAnchor.x),
        y: originalNote.points[0].y + (300 - expectedAnchor.y),
      });
    }
    const activeLayerBefore = project.activeLayerId;
    const totalBefore = store.project!.layers.flatMap((layer) => layer.items).length;
    expect(placeToolChestCopy({ x: 200, y: 300 })).toBe(true);
    const allItems = store.project!.layers.flatMap((layer) => layer.items);
    expect(allItems).toHaveLength(totalBefore + 3);
    const placedRefs = store.ui.selection;
    expect(placedRefs).toHaveLength(3);
    const placedLayerIds = new Set(placedRefs.map((ref) => ref.layerId));
    expect(placedLayerIds.size).toBe(1);
    const placedIds = new Set(placedRefs.map((ref) => ref.itemId));
    const placed = allItems.filter((item) => placedIds.has(item.id));
    expect(placed).toHaveLength(3);
    const placedNote = placed.find((item) => item.kind === "text")!;
    const originalNote = stored.items.find((item) => item.kind === "text")!;
    expect(placedNote.points[0]).toEqual({
      x: originalNote.points[0].x + (200 - expectedAnchor.x),
      y: originalNote.points[0].y + (300 - expectedAnchor.y),
    });
    expect(placedNote.rotation).toBe(12);
    expect(placedNote.text).toContain("Reviewed Anna");
    expect(placedNote.dynamicText?.template).toBe("Reviewed {user}");
    expect(placedNote.dynamicText?.resolved).toBe(placedNote.text);
    const placedPng = placed.find((item) => item.label === "Photo")!;
    expect(placedPng.image?.mode).toBe("annotation");
    expect(placedPng.image?.assetId).toBe("asset_png");
    expect(placedPng.opacity).toBe(0.6);
    expect(placedPng.rotation).toBe(5);
    const placedSvg = placed.find((item) => item.label === "Sign")!;
    expect(placedSvg.image?.mode).toBe("annotation");
    expect(placedSvg.image?.assetId).toBe("asset_svg");
    expect(placed.every((item) => item.locked !== true && item.visible !== false)).toBe(true);
    // The placed items are ordinary independent items grouped by the normal
    // multi-selection: selecting one dissolves the group box.
    const bounds = selectionBounds(store.project!, store.ui.selection);
    expect(bounds).not.toBeNull();
    const anchor = { x: bounds!.min.x, y: bounds!.min.y };
    const beforeScale = placed.map((item) => structuredClone(item.points));
    store.mutate((next) => {
      scaleSelection(next, store.ui.selection, 2, anchor);
    });
    for (const item of store.project!.layers.flatMap((layer) => layer.items)) {
      if (!placedIds.has(item.id)) continue;
      const original = beforeScale[placed.findIndex((entry) => entry.id === item.id)];
      expect(item.points[0]).toEqual({
        x: anchor.x + (original[0].x - anchor.x) * 2,
        y: anchor.y + (original[0].y - anchor.y) * 2,
      });
    }
    store.undo();
    const firstRef = store.ui.selection[0];
    store.setSelection(firstRef);
    expect(store.ui.selection).toHaveLength(1);
    // One undo removes all placed items; redo restores them.
    store.undo();
    expect(store.project!.layers.flatMap((layer) => layer.items)).toHaveLength(totalBefore);
    store.redo();
    expect(store.project!.layers.flatMap((layer) => layer.items)).toHaveLength(totalBefore + 3);
    expect(store.project!.assets.asset_png.sha256).toBe(png.sha256);
    expect(store.project!.assets.asset_svg.sha256).toBe(svg.sha256);
    void activeLayerBefore;
  });

  it("resolves category/count-type fallbacks, destination page scale and activates a target layer", async () => {
    const project = makeProject(2);
    const measureLayer = layersForKind(project, "measure")[0];
    addMeasure(project, {
      id: "m_area",
      kind: "area",
      points: [
        { x: 0, y: 0 },
        { x: 10, y: 10 },
        { x: 20, y: 0 },
      ],
      categoryId: "missing_category",
    });
    addMeasure(project, {
      id: "m_count",
      kind: "count",
      points: [{ x: 5, y: 5 }],
      countType: "missing_type",
      countQuantity: 3,
    });
    const refs = [
      { layerId: measureLayer.id, itemId: "m_area" },
      { layerId: measureLayer.id, itemId: "m_count" },
    ];
    setPageCalibration(project, pageIdFor(1), createManualCalibration(100), {});
    setPageCalibration(project, pageIdFor(2), createManualCalibration(50), {});
    store.setProject(project, null);
    store.setSelectionMany(refs);
    const analysis = analyzeSelectionComposition(project, refs);
    expect(analysis.ok).toBe(true);
    if (!analysis.ok) return;
    expect(analysis.composition.layerKind).toBe("measure");
    const tool = buildSelectionTool(analysis.composition.snapshot, {
      id: "tool_measure_comp",
      name: "Measure comp",
      now: NOW,
    })!;
    const set = createSetForHome("project", { name: "Measure comps" })!;
    insertToolForHome("project", set.id, tool);
    store.setPage(2);
    store.setSelectionMany([]);
    store.clearHistory();
    expect(await armTool("project", set.id, tool.id)).toBe(true);
    expect(layerKindForTool(tool)).toBe("measure");
    expect(placeToolChestCopy({ x: 100, y: 120 })).toBe(true);
    const placedRefs = store.ui.selection;
    expect(placedRefs).toHaveLength(2);
    const layerIds = new Set(placedRefs.map((ref) => ref.layerId));
    expect(layerIds.size).toBe(1);
    const layer = store.project!.layers.find((entry) => entry.id === [...layerIds][0])!;
    expect(layer.kind).toBe("measure");
    const placedIds = new Set(placedRefs.map((ref) => ref.itemId));
    const placed = store
      .project!.layers.flatMap((entry) => entry.items)
      .filter((item) => placedIds.has(item.id));
    expect(placed).toHaveLength(2);
    expect(placed.every((item) => item.pageId === pageIdFor(2))).toBe(true);
    expect(layer.items).toHaveLength(4);
    const area = placed.find((item) => item.kind === "area")!;
    expect(area.categoryId).toBe(project.settings.quantity.defaultCategoryId);
    expect(area.scale).toEqual({ pointsPerMeter: 2834.645669 / 50, sourceUnit: "m" });
    const count = placed.find((item) => item.kind === "count")!;
    expect(count.countType).toBe("other");
    expect(count.countQuantity).toBe(3);
  });

  it("refuses hidden/locked target layers, view-only and missing resources without partial items", async () => {
    const { project, refs } = await compositionWithMedia();
    store.setProject(project, null);
    store.setSelectionMany(refs);
    const analysis = analyzeSelectionComposition(project, refs);
    expect(analysis.ok).toBe(true);
    if (!analysis.ok) return;
    const tool = buildSelectionTool(analysis.composition.snapshot, {
      id: "tool_media_comp",
      name: "Media comp",
      now: NOW,
    })!;
    const set = createSetForHome("project", { name: "Media comps" })!;
    insertToolForHome("project", set.id, tool);
    store.setSelectionMany([]);
    const drawLayer = layersForKind(store.project!, "draw")[0];
    store.project!.activeLayerId = drawLayer.id;
    drawLayer.locked = true;
    expect(await armTool("project", set.id, tool.id)).toBe(true);
    const initialCount = store.project!.layers.flatMap((layer) => layer.items).length;
    expect(placeToolChestCopy({ x: 10, y: 10 })).toBe(true);
    expect(store.project!.layers.flatMap((layer) => layer.items)).toHaveLength(initialCount);
    // hidden active layer
    drawLayer.locked = false;
    drawLayer.pageState = { [pageIdFor(1)]: { visible: false } };
    expect(placeToolChestCopy({ x: 50, y: 50 })).toBe(true);
    expect(store.project!.layers.flatMap((layer) => layer.items)).toHaveLength(initialCount);
    drawLayer.pageState = undefined;
    // missing resource in the tool's home
    store.project!.assets = {};
    expect(selectionToolResourceMissing(tool, "project", store.project!)).toBe(true);
    expect(placeToolChestCopy({ x: 60, y: 60 })).toBe(true);
    expect(store.project!.layers.flatMap((layer) => layer.items)).toHaveLength(initialCount);
    // view-only
    store.setReadOnly(true);
    expect(placeToolChestCopy({ x: 70, y: 70 })).toBe(true);
    expect(store.project!.layers.flatMap((layer) => layer.items)).toHaveLength(initialCount);
    store.setReadOnly(false);
    disarmTool();
  });

  it("registers local-set resources in the same mutation and undo removes both", async () => {
    const { project, refs } = await compositionWithMedia();
    store.setProject(project, null);
    store.setSelectionMany(refs);
    const saved = await saveCompositionAsTool({
      name: "Local media comp",
      homes: ["local"],
      setIds: {},
      newSetName: "Local comps",
    });
    expect(saved?.local).toBeTruthy();
    // Remove project assets so placement must bring the local resources in.
    store.mutate((next) => {
      next.assets = {};
    });
    store.clearHistory();
    const localSet = getLocalToolSets()[0];
    const tool = localSet.tools[0];
    store.project!.activeLayerId = layersForKind(store.project!, "draw")[0].id;
    store.setSelectionMany([]);
    expect(await armTool("local", localSet.id, tool.id)).toBe(true);
    expect(Object.keys(store.project!.assets)).toHaveLength(0);
    expect(placeToolChestCopy({ x: 300, y: 300 })).toBe(true);
    expect(store.project!.layers.flatMap((layer) => layer.items)).toHaveLength(6);
    expect(Object.keys(store.project!.assets)).toHaveLength(2);
    const placedImage = store
      .project!.layers.flatMap((layer) => layer.items)
      .find(
        (item) => item.kind === "image" && store.ui.selection.some((ref) => ref.itemId === item.id),
      )!;
    expect(store.project!.assets[placedImage.image!.assetId]).toBeTruthy();
    store.undo();
    expect(store.project!.layers.flatMap((layer) => layer.items)).toHaveLength(3);
    expect(Object.keys(store.project!.assets)).toHaveLength(0);
    store.redo();
    expect(store.project!.layers.flatMap((layer) => layer.items)).toHaveLength(6);
    expect(Object.keys(store.project!.assets)).toHaveLength(2);
  });

  it("keeps undo snapshots free of image and SVG payloads", async () => {
    const { project, refs } = await compositionWithMedia();
    store.setProject(project, null);
    store.setSelectionMany(refs);
    const analysis = analyzeSelectionComposition(project, refs);
    expect(analysis.ok).toBe(true);
    if (!analysis.ok) return;
    const tool = buildSelectionTool(analysis.composition.snapshot, {
      id: "tool_history",
      name: "History comp",
      now: NOW,
    })!;
    const set = createSetForHome("project", { name: "History" })!;
    insertToolForHome("project", set.id, tool);
    store.setSelectionMany([]);
    store.clearHistory();
    expect(await armTool("project", set.id, tool.id)).toBe(true);
    expect(placeToolChestCopy({ x: 400, y: 400 })).toBe(true);
    const text = snapshotText(store.project!);
    expect(text).not.toContain("data:image");
    expect(text).not.toContain('"elements"');
    expect(text).toContain(project.assets.asset_png.sha256!);
    store.undo();
    expect(store.project!.layers.flatMap((layer) => layer.items)).toHaveLength(3);
    expect(store.project!.assets.asset_png.data.length).toBeGreaterThan(10);
    store.redo();
    expect(store.project!.layers.flatMap((layer) => layer.items)).toHaveLength(6);
  });

  it("does not mutate the stored tool during placement and allows Repeat placements", async () => {
    const { project, refs } = await compositionWithMedia();
    store.setProject(project, null);
    store.setSelectionMany(refs);
    const analysis = analyzeSelectionComposition(project, refs);
    expect(analysis.ok).toBe(true);
    if (!analysis.ok) return;
    const tool = buildSelectionTool(analysis.composition.snapshot, {
      id: "tool_repeat",
      name: "Repeat comp",
      now: NOW,
    })!;
    const set = createSetForHome("project", { name: "Repeat" })!;
    insertToolForHome("project", set.id, tool);
    store.setSelectionMany([]);
    const before = JSON.stringify(tool);
    expect(await armTool("project", set.id, tool.id)).toBe(true);
    expect(placeToolChestCopy({ x: 100, y: 100 })).toBe(true);
    expect(placeToolChestCopy({ x: 250, y: 250 })).toBe(true);
    expect(store.project!.layers.flatMap((layer) => layer.items)).toHaveLength(9);
    expect(JSON.stringify(getProjectToolSets()[0].tools[0])).toBe(before);
    disarmTool();
  });
});
