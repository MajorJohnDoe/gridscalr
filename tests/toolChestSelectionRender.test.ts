// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PDFDocument } from "pdf-lib";
import { store } from "../src/state/store";
import { createProject, defaultDocument, layersForKind } from "../src/model/layers";
import { measureSvgElements } from "../src/model/svgArtwork";
import { base64ToBytes } from "../src/io/base64";
import type { ContentResource, ImageAsset, MarkupItem, Project } from "../src/model/types";
import { drawVisibleItems } from "../src/canvas/items/visible";
import type { ItemRenderContext } from "../src/canvas/items/context";
import { drawDraft, type Draft } from "../src/canvas/draftRenderer";
import { exportProjectPdf } from "../src/pdf/pdfExport";
import type { PdfRenderer } from "../src/pdf/pdfRenderer";
import {
  analyzeSelectionComposition,
  armTool,
  buildSelectionTool,
  contentResourceFromBytes,
  contentResourceFromSvg,
  createSetForHome,
  disarmTool,
  flushLocalLibrary,
  getToolChestState,
  initializeLocalLibrary,
  insertToolForHome,
  placeToolChestCopy,
  resetLocalLibraryForTests,
  saveDisplayName,
  toolChestGhost,
} from "../src/features/toolChest";
import { TOOL_LIBRARY_DB_NAME } from "../src/features/toolChest/io/toolLibraryDb";
import { pageIdFor, withTestPageIds } from "./helpers/pages";

const NOW = "2026-01-01T00:00:00.000Z";
const PNG_BYTES = base64ToBytes(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
);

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

function fakeContext() {
  const calls: string[] = [];
  const draws: Array<{ x: number; y: number; width: number; height: number }> = [];
  const fn = (name: string) =>
    vi.fn((...args: unknown[]) => {
      calls.push(name);
      if (name === "drawImage") {
        draws.push({
          x: Number(args[1] ?? 0),
          y: Number(args[2] ?? 0),
          width: Number(args[3] ?? 0),
          height: Number(args[4] ?? 0),
        });
      }
      if (name === "measureText") return { width: 10 };
      return undefined;
    });
  const state = { globalAlpha: 1 };
  const ctx: Record<string, unknown> = {
    get globalAlpha() {
      return state.globalAlpha;
    },
    set globalAlpha(value: number) {
      state.globalAlpha = value;
    },
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    lineCap: "butt",
    lineJoin: "miter",
    font: "",
    textAlign: "left",
    textBaseline: "alphabetic",
  };
  for (const name of [
    "save",
    "restore",
    "translate",
    "rotate",
    "scale",
    "transform",
    "beginPath",
    "closePath",
    "moveTo",
    "lineTo",
    "quadraticCurveTo",
    "bezierCurveTo",
    "arc",
    "ellipse",
    "rect",
    "clip",
    "fill",
    "stroke",
    "fillRect",
    "strokeRect",
    "clearRect",
    "drawImage",
    "setLineDash",
    "fillText",
    "strokeText",
    "measureText",
  ]) {
    ctx[name] = fn(name);
  }
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls, draws };
}

function contextFor(project: Project): ItemRenderContext {
  return {
    zoom: 1,
    project,
    toScreen: (point) => point,
    imageElement: vi.fn(() => ({}) as HTMLImageElement),
    screenLabelBox: (box) => box,
    editors: { editingItemId: null, editingLabelId: null, textSession: null },
  };
}

const bounds = { min: { x: -1000, y: -1000 }, max: { x: 1000, y: 1000 } };

async function makeRenderer(): Promise<PdfRenderer> {
  const source = await PDFDocument.create();
  source.addPage([200, 120]);
  const raw = await source.save();
  return {
    getDocumentData: async () => raw,
    getPage: async () => ({
      getViewport: ({ scale = 1 }: { scale?: number } = {}) => ({
        width: 200 * scale,
        height: 120 * scale,
        scale,
        rotation: 0,
        convertToPdfPoint: (x: number, y: number) => [x / scale, (120 - y) / scale],
      }),
    }),
  } as unknown as PdfRenderer;
}

async function placedCompositionProject(): Promise<Project> {
  const project = makeProject();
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
  project.assets["asset_png"] = assetFor("asset_png", png);
  project.assets["asset_svg"] = assetFor("asset_svg", svg);
  const layer = layersForKind(project, "draw")[0];
  const items: MarkupItem[] = [
    {
      id: "item_png",
      pageId: pageIdFor(1),
      kind: "image",
      points: [
        { x: 20, y: 20 },
        { x: 60, y: 50 },
      ],
      color: "#7aa2f7",
      strokeWidth: 1,
      opacity: 0.5,
      image: { assetId: "asset_png", mode: "background" },
      label: "Photo",
      createdAt: NOW,
      updatedAt: NOW,
    },
    {
      id: "item_svg",
      pageId: pageIdFor(1),
      kind: "image",
      points: [
        { x: 70, y: 20 },
        { x: 100, y: 50 },
      ],
      color: "#7aa2f7",
      strokeWidth: 1,
      image: { assetId: "asset_svg", mode: "annotation" },
      label: "Sign",
      createdAt: NOW,
      updatedAt: NOW,
    },
    {
      id: "item_rect",
      pageId: pageIdFor(1),
      kind: "rect",
      points: [
        { x: 20, y: 70 },
        { x: 60, y: 100 },
      ],
      color: "#e30613",
      strokeWidth: 2,
      rotation: 15,
      createdAt: NOW,
      updatedAt: NOW,
    },
    {
      id: "item_label",
      pageId: pageIdFor(1),
      kind: "text",
      points: [{ x: 70, y: 80 }],
      color: "#1a2024",
      strokeWidth: 1,
      text: "Label",
      fontSize: 12,
      createdAt: NOW,
      updatedAt: NOW,
    },
  ];
  layer.items.push(...items);
  const refs = items.map((item) => ({ layerId: layer.id, itemId: item.id }));
  store.setProject(project, null);
  const analysis = analyzeSelectionComposition(project, refs);
  if (!analysis.ok) throw new Error(analysis.problem);
  const tool = buildSelectionTool(analysis.composition.snapshot, {
    id: "tool_media",
    name: "Media composition",
    now: NOW,
  })!;
  const set = createSetForHome("project", { name: "Media" })!;
  insertToolForHome("project", set.id, tool);
  layer.items = [];
  store.setSelectionMany([]);
  await armTool("project", set.id, tool.id);
  expect(placeToolChestCopy({ x: 200, y: 200 })).toBe(true);
  disarmTool();
  return store.project!;
}

beforeEach(async () => {
  localStorage.clear();
  store.closeProject();
  disarmTool();
  await deleteToolLibraryDb();
  resetLocalLibraryForTests();
  await initializeLocalLibrary();
  saveDisplayName("Anna");
});

afterEach(async () => {
  disarmTool();
  await flushLocalLibrary().catch(() => undefined);
  store.closeProject();
  await deleteToolLibraryDb();
  localStorage.clear();
  resetLocalLibraryForTests();
  vi.restoreAllMocks();
});

describe("selection composition ghost", () => {
  it("draws a ghost outline for every composition item without throwing or using black fallbacks", async () => {
    const project = makeProject();
    const layer = layersForKind(project, "draw")[0];
    const items: MarkupItem[] = [
      {
        id: "item_a",
        pageId: pageIdFor(1),
        kind: "rect",
        points: [
          { x: 0, y: 0 },
          { x: 20, y: 10 },
        ],
        color: "#e30613",
        strokeWidth: 2,
        createdAt: NOW,
        updatedAt: NOW,
      },
      {
        id: "item_b",
        pageId: pageIdFor(1),
        kind: "text",
        points: [{ x: 4, y: 4 }],
        color: "not-a-colour",
        strokeWidth: 1,
        text: "Note",
        createdAt: NOW,
        updatedAt: NOW,
      },
    ];
    layer.items.push(...items);
    store.setProject(project, null);
    const refs = items.map((item) => ({ layerId: layer.id, itemId: item.id }));
    const analysis = analyzeSelectionComposition(project, refs);
    if (!analysis.ok) throw new Error(analysis.problem);
    const tool = buildSelectionTool(analysis.composition.snapshot, {
      id: "tool_ghost",
      name: "Ghost",
      now: NOW,
    })!;
    const set = createSetForHome("project", { name: "Ghosts" })!;
    insertToolForHome("project", set.id, tool);
    store.setSelectionMany([]);
    await armTool("project", set.id, tool.id);
    const ghost = toolChestGhost({ x: 100, y: 100 }) as Draft;
    expect(ghost.kind).toBe("toolChest");
    if (ghost.kind !== "toolChest") return;
    expect(ghost.items).toHaveLength(2);
    const { ctx, calls } = fakeContext();
    const scene = {
      draft: ghost,
      project: store.project!,
      viewPage: 1,
      viewPageId: pageIdFor(1),
      zoom: 1,
      pageSize: undefined,
      toScreen: (point: { x: number; y: number }) => point,
      style: { color: "#f2a93b", strokeWidth: 1, fillOpacity: 0.2, fontSize: 12 },
      cloudFill: "none" as const,
      arrowHeads: "end" as const,
      paintLabel: vi.fn(),
    };
    expect(() => drawDraft(ctx, scene)).not.toThrow();
    expect(calls.filter((call) => call === "stroke").length).toBeGreaterThanOrEqual(2);
    disarmTool();
  });
});

describe("selection composition canvas, PNG and PDF parity", () => {
  it("renders placed raster and SVG composition items through the ordinary item renderers", async () => {
    const project = await placedCompositionProject();
    const layer = project.layers.find((entry) => entry.kind === "draw")!;
    expect(layer.items).toHaveLength(4);
    const annotation = fakeContext();
    drawVisibleItems(
      annotation.ctx,
      project,
      pageIdFor(1),
      new Map(),
      contextFor(project),
      bounds,
      false,
    );
    expect(annotation.draws).toHaveLength(1);
    expect(annotation.calls).toContain("fill");
    expect(annotation.calls.length).toBeGreaterThan(10);
    // Raster composition items are annotation/draw items, never background mode.
    const background = fakeContext();
    drawVisibleItems(
      background.ctx,
      project,
      pageIdFor(1),
      new Map(),
      contextFor(project),
      bounds,
      true,
    );
    expect(background.draws).toHaveLength(0);
  });

  it("places and renders a selection whose resource matches only a pre-31 hashless project asset", async () => {
    const resource = await contentResourceFromBytes({
      bytes: PNG_BYTES,
      kind: "png",
      name: "Legacy.png",
      width: 2,
      height: 2,
    });
    const project = makeProject();
    project.assets["legacy_png"] = {
      id: "legacy_png",
      name: "Legacy.png",
      mime: "image/png",
      width: 2,
      height: 2,
      byteSize: resource.byteSize,
      data: resource.data ?? "",
    };
    const tool = buildSelectionTool(
      {
        version: 1,
        anchor: { x: 20, y: 20 },
        items: [
          {
            kind: "image",
            points: [
              { x: 20, y: 20 },
              { x: 60, y: 50 },
            ],
            color: "#7aa2f7",
            strokeWidth: 1,
            label: "Legacy.png",
            assetHash: resource.sha256,
            assetKind: "png",
          },
          {
            kind: "rect",
            points: [
              { x: 70, y: 20 },
              { x: 100, y: 50 },
            ],
            color: "#e30613",
            strokeWidth: 2,
          },
        ],
      },
      { id: "tool_legacy_render", name: "Legacy render", now: NOW },
    )!;
    store.setProject(project, null);
    const set = createSetForHome("project", { name: "Legacy render" })!;
    insertToolForHome("project", set.id, tool);
    store.setSelectionMany([]);
    store.clearHistory();
    expect(await armTool("project", set.id, tool.id)).toBe(true);
    expect(placeToolChestCopy({ x: 200, y: 200 })).toBe(true);
    const placed = store.project!.layers.flatMap((layer) => layer.items);
    expect(placed).toHaveLength(2);
    const placedImage = placed.find((item) => item.kind === "image")!;
    expect(placedImage.image).toEqual({ assetId: "legacy_png", mode: "annotation" });
    expect(Object.keys(store.project!.assets)).toEqual(["legacy_png"]);
    expect(store.project!.assets.legacy_png).toMatchObject({
      sha256: resource.sha256,
      kind: "png",
    });
    const annotation = fakeContext();
    drawVisibleItems(
      annotation.ctx,
      store.project!,
      pageIdFor(1),
      new Map(),
      contextFor(store.project!),
      bounds,
      false,
    );
    expect(annotation.draws).toHaveLength(1);
    const renderer = await makeRenderer();
    const bytes = await exportProjectPdf(store.project!, renderer, {
      pages: [1],
      layerIds: store.project!.layers.map((layer) => layer.id),
      includeLabels: false,
      includeCalibration: false,
      includeLegend: false,
    });
    expect(new TextDecoder("latin1").decode(bytes)).toContain("/Subtype /Image");
    store.undo();
    expect(store.project!.layers.flatMap((layer) => layer.items)).toHaveLength(0);
    expect(store.project!.assets.legacy_png.sha256).toBeUndefined();
    store.redo();
    expect(store.project!.assets.legacy_png.sha256).toBe(resource.sha256);
  });

  it("exports the composition to drawing PDF, keeps missing resources safe and does not throw", async () => {
    const project = await placedCompositionProject();
    const renderer = await makeRenderer();
    const options = {
      pages: [1],
      layerIds: project.layers.map((layer) => layer.id),
      includeLabels: false,
      includeCalibration: false,
      includeLegend: false,
    };
    const bytes = await exportProjectPdf(project, renderer, options);
    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(new TextDecoder("latin1").decode(bytes)).toContain("/Subtype /Image");
    const imageItem = project.layers
      .flatMap((layer) => layer.items)
      .find((item) => item.kind === "image")!;
    const assetId = imageItem.image!.assetId;
    delete project.assets[assetId];
    const context = fakeContext();
    expect(() =>
      drawVisibleItems(
        context.ctx,
        project,
        pageIdFor(1),
        new Map(),
        contextFor(project),
        bounds,
        false,
      ),
    ).not.toThrow();
    await expect(exportProjectPdf(project, renderer, options)).resolves.toBeInstanceOf(Uint8Array);
    void getToolChestState();
  });
});
