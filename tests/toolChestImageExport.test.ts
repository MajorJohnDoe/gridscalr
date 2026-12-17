// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PDFDocument } from "pdf-lib";
import { store } from "../src/state/store";
import { createProject, defaultDocument } from "../src/model/layers";
import type { Project } from "../src/model/types";
import { exportProjectPdf } from "../src/pdf/pdfExport";
import type { PdfRenderer } from "../src/pdf/pdfRenderer";
import { drawVisibleItems } from "../src/canvas/items/visible";
import type { ItemRenderContext } from "../src/canvas/items/context";
import {
  armTool,
  buildImageToolFromResource,
  contentResourceFromBytes,
  createSetForHome,
  disarmTool,
  insertToolForHome,
  placeToolChestCopy,
} from "../src/features/toolChest";
import { pageIdFor, withTestPageIds } from "./helpers/pages";
import { base64ToBytes } from "../src/io/base64";

const NOW = "2026-01-01T00:00:00.000Z";
const PNG_BYTES = base64ToBytes(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
);

function makeProject(): Project {
  return withTestPageIds(createProject(defaultDocument("Export.pdf", 1)));
}

async function placedImageProject(mode: "background" | "annotation" = "background") {
  const resource = await contentResourceFromBytes({
    bytes: PNG_BYTES,
    kind: "png",
    name: "Decal.png",
    width: 2,
    height: 2,
  });
  const project = makeProject();
  project.assets["img_export"] = {
    id: "img_export",
    name: resource.name,
    kind: resource.kind,
    mime: resource.mime,
    sha256: resource.sha256,
    width: resource.width,
    height: resource.height,
    byteSize: resource.byteSize,
    data: resource.data ?? "",
  };
  store.setProject(project, null);
  const set = createSetForHome("project", { name: "Media" })!;
  const tool = buildImageToolFromResource(resource, {
    id: "tool_image",
    name: "Decal",
    now: NOW,
    widthPt: 40,
    heightPt: 20,
    imageMode: mode,
    opacity: 0.5,
    rotation: 15,
  })!;
  insertToolForHome("project", set.id, tool);
  expect(await armTool("project", set.id, tool.id)).toBe(true);
  expect(placeToolChestCopy({ x: 60, y: 50 })).toBe(true);
  disarmTool();
  return { project: store.project!, resource };
}

function fakeContext(screenScale = 1) {
  const stack: Array<{ globalAlpha: number }> = [];
  const state = { globalAlpha: 1 };
  const draws: Array<{ alpha: number; x: number; y: number; width: number; height: number }> = [];
  const ctx = {
    get globalAlpha() {
      return state.globalAlpha;
    },
    set globalAlpha(value: number) {
      state.globalAlpha = value;
    },
    save: vi.fn(() => stack.push({ ...state })),
    restore: vi.fn(() => {
      const previous = stack.pop();
      if (previous) state.globalAlpha = previous.globalAlpha;
    }),
    translate: vi.fn(),
    rotate: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    closePath: vi.fn(),
    stroke: vi.fn(),
    fill: vi.fn(),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    arc: vi.fn(),
    setLineDash: vi.fn(),
    drawImage: vi.fn((_image: unknown, x: number, y: number, width: number, height: number) => {
      draws.push({ alpha: state.globalAlpha, x, y, width, height });
    }),
    strokeStyle: "",
    fillStyle: "",
    lineWidth: 1,
    lineCap: "butt",
    lineJoin: "miter",
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, draws, raw: ctx, scale: screenScale };
}

function contextFor(project: Project, imageElement = vi.fn(() => ({}) as HTMLImageElement)) {
  const context: ItemRenderContext = {
    zoom: 1,
    project,
    toScreen: (point) => point,
    imageElement,
    screenLabelBox: (box) => box,
    editors: { editingItemId: null, editingLabelId: null, textSession: null },
  };
  return { context, imageElement };
}

const bounds = { min: { x: -1000, y: -1000 }, max: { x: 1000, y: 1000 } };

async function makeRenderer(): Promise<PdfRenderer> {
  const source = await PDFDocument.create();
  const page = source.addPage([200, 120]);
  page.drawRectangle({ x: 5, y: 5, width: 50, height: 30 });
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

beforeEach(() => {
  store.closeProject();
  disarmTool();
});

afterEach(() => {
  disarmTool();
  store.closeProject();
  vi.restoreAllMocks();
});

describe("image tool canvas and PNG composition parity", () => {
  it("draws visible and locked placed images, respects background/annotation passes and opacity", async () => {
    const { project } = await placedImageProject("background");
    const layer = project.layers.find((entry) => entry.kind === "draw")!;
    layer.opacity = 0.8;
    const item = layer.items[0];
    const pageId = pageIdFor(1);

    const background = fakeContext();
    const bgImages = contextFor(project);
    drawVisibleItems(background.ctx, project, pageId, new Map(), bgImages.context, bounds, true);
    expect(background.draws).toHaveLength(1);
    expect(background.draws[0]).toMatchObject({ width: 40, height: 20 });
    expect(background.draws[0].alpha).toBeCloseTo(0.4);
    const annotation = fakeContext();
    drawVisibleItems(
      annotation.ctx,
      project,
      pageId,
      new Map(),
      contextFor(project).context,
      bounds,
      false,
    );
    expect(annotation.draws).toHaveLength(0);

    item.image = { assetId: item.image!.assetId, mode: "annotation" };
    const annotationVisible = fakeContext();
    drawVisibleItems(
      annotationVisible.ctx,
      project,
      pageId,
      new Map(),
      contextFor(project).context,
      bounds,
      false,
    );
    expect(annotationVisible.draws).toHaveLength(1);

    item.visible = false;
    const hiddenItem = fakeContext();
    drawVisibleItems(
      hiddenItem.ctx,
      project,
      pageId,
      new Map(),
      contextFor(project).context,
      bounds,
      false,
    );
    expect(hiddenItem.draws).toHaveLength(0);

    item.visible = true;
    item.locked = true;
    const lockedItem = fakeContext();
    drawVisibleItems(
      lockedItem.ctx,
      project,
      pageId,
      new Map(),
      contextFor(project).context,
      bounds,
      false,
    );
    expect(lockedItem.draws).toHaveLength(1);

    layer.locked = true;
    const lockedLayer = fakeContext();
    drawVisibleItems(
      lockedLayer.ctx,
      project,
      pageId,
      new Map(),
      contextFor(project).context,
      bounds,
      false,
    );
    expect(lockedLayer.draws).toHaveLength(1);

    layer.visible = false;
    const hiddenLayer = fakeContext();
    drawVisibleItems(
      hiddenLayer.ctx,
      project,
      pageId,
      new Map(),
      contextFor(project).context,
      bounds,
      false,
    );
    expect(hiddenLayer.draws).toHaveLength(0);
  });

  it("falls back safely for a missing or invalid resource without drawing black", async () => {
    const { project } = await placedImageProject("background");
    const item = project.layers.find((entry) => entry.kind === "draw")!.items[0];
    const assetId = item.image!.assetId;
    delete project.assets[assetId];

    const missing = fakeContext();
    const missingImages = contextFor(project);
    expect(() =>
      drawVisibleItems(
        missing.ctx,
        project,
        pageIdFor(1),
        new Map(),
        missingImages.context,
        bounds,
        true,
      ),
    ).not.toThrow();
    expect(missingImages.imageElement).not.toHaveBeenCalled();
    expect(missing.draws).toHaveLength(0);
    expect(missing.raw.fillRect).not.toHaveBeenCalled();

    project.assets[assetId] = {
      id: assetId,
      name: "Corrupt.png",
      kind: "png",
      mime: "image/png",
      sha256: "a".repeat(64),
      width: 2,
      height: 2,
      byteSize: 4,
      data: "not-an-image",
    };
    const invalid = fakeContext();
    const invalidImages = contextFor(project);
    expect(() =>
      drawVisibleItems(
        invalid.ctx,
        project,
        pageIdFor(1),
        new Map(),
        invalidImages.context,
        bounds,
        true,
      ),
    ).not.toThrow();
    expect(invalid.draws).toHaveLength(0);
    expect(invalid.raw.fillRect).not.toHaveBeenCalled();
  });
});

describe("image tool PDF export parity", () => {
  it("exports a placed image tool as an embedded image and skips hidden or missing resources", async () => {
    const { project } = await placedImageProject("annotation");
    const renderer = await makeRenderer();
    const options = {
      pages: [1],
      layerIds: project.layers.map((layer) => layer.id),
      includeLabels: false,
      includeCalibration: false,
      includeLegend: false,
    };
    const visible = new TextDecoder("latin1").decode(
      await exportProjectPdf(project, renderer, options),
    );
    expect(visible).toContain("/Subtype /Image");

    const item = project.layers.find((entry) => entry.kind === "draw")!.items[0];
    item.visible = false;
    const hidden = new TextDecoder("latin1").decode(
      await exportProjectPdf(project, renderer, options),
    );
    expect(hidden).not.toContain("/Subtype /Image");

    item.visible = true;
    delete project.assets[item.image!.assetId];
    const missing = new TextDecoder("latin1").decode(
      await exportProjectPdf(project, renderer, options),
    );
    expect(missing).not.toContain("/Subtype /Image");
    await expect(exportProjectPdf(project, renderer, options)).resolves.toBeInstanceOf(Uint8Array);
  });
});
