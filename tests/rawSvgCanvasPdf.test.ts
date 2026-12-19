// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PDFDocument, type PDFPage } from "pdf-lib";
import { drawVisibleItems } from "../src/canvas/items/visible";
import type { ItemRenderContext } from "../src/canvas/items/context";
import { drawDraft, type Draft } from "../src/canvas/draftRenderer";
import { ImageElementCache } from "../src/canvas/imageElements";
import { drawSvgGhostDraft } from "../src/canvas/svgGhostDraft";
import {
  RawSvgRasterController,
  parsePngDimensions,
  prepareRawSvgPageRasters,
  rawSvgRasterController,
  rawSvgRasterKey,
  rawSvgSourceFromFields,
  type RawSvgRasterBitmap,
  type RawSvgRasterClient,
  type RawSvgRenderIpcRequest,
} from "../src/features/rawSvgRaster";
import { defaultRawSvgRasterClient } from "../src/features/rawSvgRaster/ipc";
import { syncRawSvgDisplayForReason } from "../src/canvas/rawSvgBridge";
import { GestureRenderController } from "../src/features/gestureRender";
import {
  armTool,
  buildRawSvgToolFromResource,
  createSetForHome,
  disarmTool,
  insertToolForHome,
  rawSvgResourceFromAsset,
  toolChestGhost,
} from "../src/features/toolChest";
import { t, setLanguagePreference } from "../src/i18n";
import { base64ToBytes } from "../src/io/base64";
import {
  addItem,
  createProject,
  defaultDocument,
  layersForKind,
  resolveItemColor,
} from "../src/model/layers";
import type { ImageAsset, MarkupItem, Project } from "../src/model/types";
import { exportProjectPdf } from "../src/pdf/pdfExport";
import type { PdfRenderer } from "../src/pdf/pdfRenderer";
import { drawRawSvgImageItem, rawSvgItemEmbeddedKey } from "../src/pdf/export/items/rawSvg";
import { store } from "../src/state/store";
import { pageIdFor, withTestPageIds } from "./helpers/pages";
import {
  RAW_SVG_DATA,
  RAW_SVG_HASH,
  REAL_PNG_1X1_BASE64,
  pngHeader,
  rawSvgAsset,
  rawSvgItem,
} from "./helpers/rawSvg";

const REAL_PNG = base64ToBytes(REAL_PNG_1X1_BASE64);
const NOW = "2026-01-01T00:00:00.000Z";
const BOUNDS = { min: { x: -1000, y: -1000 }, max: { x: 1000, y: 1000 } };

async function flush(): Promise<void> {
  for (let index = 0; index < 80; index += 1) await Promise.resolve();
}

function makeProject(itemOverrides: Partial<MarkupItem> = {}): Project {
  const project = withTestPageIds(createProject(defaultDocument("Plan.pdf", 1)));
  project.assets.asset_raw = rawSvgAsset();
  const layer = layersForKind(project, "draw")[0]!;
  layer.items.push(
    rawSvgItem(pageIdFor(1), {
      points: [
        { x: 10, y: 20 },
        { x: 190, y: 100 },
      ],
      color: "#ABCDEF",
      ...itemOverrides,
    }),
  );
  return project;
}

function exportOptions(project: Project, extra: Record<string, unknown> = {}) {
  return {
    pages: [1],
    layerIds: project.layers.map((layer) => layer.id),
    includeLabels: false,
    includeCalibration: false,
    includeLegend: false,
    ...extra,
  };
}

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

function fakeContext() {
  const stack: Array<{ globalAlpha: number }> = [];
  const state = { globalAlpha: 1 };
  const draws: Array<{
    alpha: number;
    x: number;
    y: number;
    width: number;
    height: number;
    image: unknown;
  }> = [];
  const rotates: number[] = [];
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
    rotate: vi.fn((angle: number) => rotates.push(angle)),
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
    drawImage: vi.fn((image: unknown, x: number, y: number, width: number, height: number) => {
      draws.push({ alpha: state.globalAlpha, x, y, width, height, image });
    }),
    strokeStyle: "",
    fillStyle: "",
    lineWidth: 1,
    lineCap: "butt",
    lineJoin: "miter",
    imageSmoothingEnabled: true,
    imageSmoothingQuality: "low",
  };
  return {
    ctx: ctx as unknown as CanvasRenderingContext2D,
    raw: ctx,
    draws,
    rotates,
  };
}

function contextFor(
  project: Project,
  options: {
    zoom?: number;
    rawSvgRaster?: ItemRenderContext["rawSvgRaster"];
    imageElement?: (asset: ImageAsset) => HTMLImageElement | null;
  } = {},
) {
  const zoom = options.zoom ?? 1;
  const imageElement = options.imageElement ?? vi.fn(() => ({}) as HTMLImageElement);
  const context: ItemRenderContext = {
    zoom,
    project,
    toScreen: (point) => ({ x: point.x * zoom, y: point.y * zoom }),
    imageElement,
    ...(options.rawSvgRaster ? { rawSvgRaster: options.rawSvgRaster } : {}),
    screenLabelBox: (box) => box,
    editors: { editingItemId: null, editingLabelId: null, textSession: null },
  };
  return { context, imageElement };
}

function localController(client: RawSvgRasterClient, available = true) {
  const bitmaps: Array<{ width: number; height: number; close: ReturnType<typeof vi.fn> }> = [];
  const decodePng = vi.fn(async (bytes: Uint8Array) => {
    const dims = parsePngDimensions(bytes);
    if (!dims) throw new Error("bad");
    const bitmap = { width: dims.width, height: dims.height, close: vi.fn() };
    bitmaps.push(bitmap);
    return bitmap as unknown as RawSvgRasterBitmap;
  });
  return {
    controller: new RawSvgRasterController({
      client: { ...client, available: client.available ?? (() => available) },
      decodePng,
    }),
    bitmaps,
    decodePng,
  };
}

function requestClient(respond?: (request: RawSvgRenderIpcRequest) => Promise<Uint8Array>) {
  const requests: RawSvgRenderIpcRequest[] = [];
  const render = vi.fn((request: RawSvgRenderIpcRequest) => {
    requests.push(request);
    return respond
      ? respond(request)
      : Promise.resolve(pngHeader(request.targetWidth, request.targetHeight));
  });
  return {
    client: { available: () => true, render } satisfies RawSvgRasterClient,
    requests,
    render,
  };
}

beforeEach(async () => {
  vi.useRealTimers();
  await setLanguagePreference("en");
  rawSvgRasterController.clear();
  store.closeProject();
  disarmTool();
  vi.spyOn(defaultRawSvgRasterClient, "available").mockReturnValue(true);
  vi.spyOn(defaultRawSvgRasterClient, "render").mockResolvedValue(REAL_PNG);
  vi.stubGlobal(
    "createImageBitmap",
    vi.fn(async () => ({ width: 1, height: 1, close: vi.fn() })),
  );
});

afterEach(() => {
  rawSvgRasterController.clear();
  store.closeProject();
  disarmTool();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("raw SVG canvas and PNG adapter parity", () => {
  it("draws only the native bitmap with resolved colour, page-space sizing, rotation and opacity", () => {
    const project = makeProject({ color: "#ABCDEF", opacity: 0.5, rotation: 15 });
    const layer = layersForKind(project, "draw")[0]!;
    layer.opacity = 0.8;
    const bitmap = { bitmap: true } as unknown as CanvasImageSource;
    const rawSvgRaster = vi.fn(() => bitmap);
    const imageElement = vi.fn(() => ({}) as HTMLImageElement);
    const fake = fakeContext();
    const { context } = contextFor(project, { zoom: 2, rawSvgRaster, imageElement });
    drawVisibleItems(fake.ctx, project, pageIdFor(1), new Map(), context, BOUNDS, false);
    const item = layer.items[0];
    expect(rawSvgRaster).toHaveBeenCalledWith({
      sha256: RAW_SVG_HASH,
      data: RAW_SVG_DATA,
      width: 24,
      height: 12,
      widthPt: 180,
      heightPt: 80,
      color: resolveItemColor(item),
      placementKey: item.id,
    });
    expect(resolveItemColor(item)).toBe("#abcdef");
    expect(imageElement).not.toHaveBeenCalled();
    expect(fake.draws).toHaveLength(1);
    expect(fake.draws[0]).toMatchObject({
      image: bitmap,
      alpha: 0.4,
      x: 20,
      y: 40,
      width: 360,
      height: 160,
    });
    expect(fake.rotates).toContainEqual((15 * Math.PI) / 180);
    expect(fake.raw.fillRect).not.toHaveBeenCalled();

    const background = fakeContext();
    drawVisibleItems(
      background.ctx,
      project,
      pageIdFor(1),
      new Map(),
      contextFor(project, { rawSvgRaster }).context,
      BOUNDS,
      true,
    );
    expect(background.draws).toHaveLength(0);
  });

  it("treats a raw item in background mode as annotation, and keeps hidden/locked layer precedence", () => {
    const project = makeProject();
    const layer = layersForKind(project, "draw")[0]!;
    const item = layer.items[0];
    item.image = { assetId: item.image!.assetId, mode: "background" };
    const bitmap = { bitmap: true } as unknown as CanvasImageSource;
    const background = fakeContext();
    drawVisibleItems(
      background.ctx,
      project,
      pageIdFor(1),
      new Map(),
      contextFor(project, { rawSvgRaster: vi.fn(() => bitmap) }).context,
      BOUNDS,
      true,
    );
    expect(background.draws).toHaveLength(0);
    const annotation = fakeContext();
    const annotationLookup = vi.fn(() => bitmap);
    drawVisibleItems(
      annotation.ctx,
      project,
      pageIdFor(1),
      new Map(),
      contextFor(project, { rawSvgRaster: annotationLookup }).context,
      BOUNDS,
      false,
    );
    expect(annotationLookup).toHaveBeenCalledTimes(1);
    expect(annotation.draws).toHaveLength(1);

    item.visible = false;
    const hiddenItem = fakeContext();
    const hiddenLookup = vi.fn(() => bitmap);
    drawVisibleItems(
      hiddenItem.ctx,
      project,
      pageIdFor(1),
      new Map(),
      contextFor(project, { rawSvgRaster: hiddenLookup }).context,
      BOUNDS,
      false,
    );
    expect(hiddenLookup).not.toHaveBeenCalled();
    expect(hiddenItem.draws).toHaveLength(0);
    expect(hiddenItem.raw.strokeRect).not.toHaveBeenCalled();

    item.visible = true;
    item.locked = true;
    const locked = fakeContext();
    const lockedLookup = vi.fn(() => bitmap);
    drawVisibleItems(
      locked.ctx,
      project,
      pageIdFor(1),
      new Map(),
      contextFor(project, { rawSvgRaster: lockedLookup }).context,
      BOUNDS,
      false,
    );
    expect(lockedLookup).toHaveBeenCalledTimes(1);
    expect(locked.draws).toHaveLength(1);

    layer.visible = false;
    const hiddenLayer = fakeContext();
    const layerLookup = vi.fn(() => bitmap);
    drawVisibleItems(
      hiddenLayer.ctx,
      project,
      pageIdFor(1),
      new Map(),
      contextFor(project, { rawSvgRaster: layerLookup }).context,
      BOUNDS,
      false,
    );
    expect(layerLookup).not.toHaveBeenCalled();
    expect(hiddenLayer.draws).toHaveLength(0);
  });

  it("coalesces repeated lookups for two raw items sharing one asset and colour", async () => {
    const project = makeProject();
    const layer = layersForKind(project, "draw")[0]!;
    addItem(project, layer.id, { ...structuredClone(layer.items[0]), id: "item_raw_2" });
    const client = requestClient();
    const local = localController(client.client);
    const redraws = vi.fn();
    const lookup = (input: Parameters<NonNullable<ItemRenderContext["rawSvgRaster"]>>[0]) =>
      local.controller.lookupDisplay({
        ...input,
        zoom: 1,
        dpr: 1,
        gesture: false,
        onReady: redraws,
      });
    const drawn = fakeContext();
    drawVisibleItems(
      drawn.ctx,
      project,
      pageIdFor(1),
      new Map(),
      contextFor(project, { rawSvgRaster: lookup }).context,
      BOUNDS,
      false,
    );
    expect(drawn.draws).toHaveLength(0);
    await flush();
    expect(client.requests).toHaveLength(1);
    expect(redraws).toHaveBeenCalledTimes(1);
  });

  it("draws a neutral dashed outline for an invalid or unavailable raster, never black or raw markup", async () => {
    const project = makeProject();
    project.assets.asset_raw = rawSvgAsset({ data: "not-a-data-url" });
    const lookup = vi.fn(
      () =>
        ({
          bitmap: true,
        }) as unknown as CanvasImageSource,
    );
    const invalid = fakeContext();
    const imageElement = vi.fn(() => ({}) as HTMLImageElement);
    expect(() =>
      drawVisibleItems(
        invalid.ctx,
        project,
        pageIdFor(1),
        new Map(),
        contextFor(project, { rawSvgRaster: lookup, imageElement }).context,
        BOUNDS,
        false,
      ),
    ).not.toThrow();
    expect(lookup).not.toHaveBeenCalled();
    expect(imageElement).not.toHaveBeenCalled();
    expect(invalid.draws).toHaveLength(0);
    expect(invalid.raw.fillRect).not.toHaveBeenCalled();
    expect(invalid.raw.strokeRect).toHaveBeenCalledTimes(1);
    expect(invalid.raw.setLineDash).toHaveBeenCalledWith([5, 4]);

    const missing = makeProject();
    delete missing.assets.asset_raw;
    const missingContext = fakeContext();
    expect(() =>
      drawVisibleItems(
        missingContext.ctx,
        missing,
        pageIdFor(1),
        new Map(),
        contextFor(missing, { rawSvgRaster: lookup }).context,
        BOUNDS,
        false,
      ),
    ).not.toThrow();
    expect(lookup).not.toHaveBeenCalled();
    expect(missingContext.draws).toHaveLength(0);
    expect(missingContext.raw.fillRect).not.toHaveBeenCalled();

    const browserProject = makeProject();
    const unavailable = localController({ available: () => false, render: vi.fn() }, false);
    const unavailableLookup = vi.fn(
      (input: {
        sha256: string;
        data: string;
        width: number;
        height: number;
        widthPt: number;
        heightPt: number;
        color: string;
        placementKey: string;
      }) =>
        unavailable.controller.lookupDisplay({
          ...input,
          zoom: 1,
          dpr: 1,
          gesture: false,
        }),
    );
    const outline = fakeContext();
    expect(() =>
      drawVisibleItems(
        outline.ctx,
        browserProject,
        pageIdFor(1),
        new Map(),
        contextFor(browserProject, { rawSvgRaster: unavailableLookup }).context,
        BOUNDS,
        false,
      ),
    ).not.toThrow();
    expect(outline.draws).toHaveLength(0);
    expect(outline.raw.fillRect).not.toHaveBeenCalled();
    expect(outline.raw.strokeRect).toHaveBeenCalledTimes(1);
    await flush();
  });

  it("refuses raw SVG and SVG markup in the Image element cache and never constructs an Image", () => {
    const constructor = vi.fn();
    vi.stubGlobal("Image", constructor);
    const cache = new ImageElementCache();
    const onReady = vi.fn();
    expect(cache.element(rawSvgAsset(), onReady)).toBeNull();
    expect(
      cache.element(
        rawSvgAsset({ kind: undefined, mime: "image/svg+xml", data: "<svg></svg>" }),
        onReady,
      ),
    ).toBeNull();
    expect(constructor).not.toHaveBeenCalled();
    expect(onReady).not.toHaveBeenCalled();
  });

  it("scales the neutral dashed placeholder by item opacity", () => {
    const project = makeProject({ opacity: 0 });
    const fake = fakeContext();
    const alphaAtStroke: number[] = [];
    fake.raw.strokeRect = vi.fn(() => alphaAtStroke.push(fake.raw.globalAlpha));
    drawVisibleItems(
      fake.ctx,
      project,
      pageIdFor(1),
      new Map(),
      contextFor(project, { rawSvgRaster: vi.fn(() => null) }).context,
      BOUNDS,
      false,
    );
    expect(alphaAtStroke).toEqual([0]);
  });

  it("culls offscreen raw items, skips zero-opacity layers and fails explicitly when a prepared bitmap is missing", async () => {
    const pageId = pageIdFor(1);
    const project = makeProject();
    const culledClient = requestClient();
    await prepareRawSvgPageRasters(
      project,
      pageId,
      {
        zoom: 1,
        dpr: 1,
        visible: { min: { x: 500, y: 500 }, max: { x: 600, y: 600 } },
      },
      localController(culledClient.client).controller,
    );
    expect(culledClient.requests).toHaveLength(0);

    const faded = makeProject();
    layersForKind(faded, "draw")[0]!.opacity = 0;
    const fadedClient = requestClient();
    await prepareRawSvgPageRasters(
      faded,
      pageId,
      { zoom: 1, dpr: 1 },
      localController(fadedClient.client).controller,
    );
    expect(fadedClient.requests).toHaveLength(0);

    const evictedClient = requestClient();
    const evicted = new RawSvgRasterController({
      client: evictedClient.client,
      decodePng: vi.fn(async (bytes: Uint8Array) => {
        const dims = parsePngDimensions(bytes);
        if (!dims) throw new Error("bad");
        const bitmap = { width: dims.width, height: dims.height, close: vi.fn() };
        return bitmap as unknown as RawSvgRasterBitmap;
      }),
      budgetBytes: 256 * 256 * 4,
    });
    const twoItems = makeProject();
    const twoLayer = layersForKind(twoItems, "draw")[0]!;
    addItem(twoItems, twoLayer.id, {
      ...structuredClone(twoLayer.items[0]),
      id: "item_raw_2",
      color: "#ff0000",
    });
    await expect(
      prepareRawSvgPageRasters(twoItems, pageId, { zoom: 1, dpr: 1 }, evicted),
    ).rejects.toThrow(/Raw\.svg/);
    expect(evictedClient.requests).toHaveLength(2);
    expect(evicted.peek(rawSvgRasterKey(RAW_SVG_HASH, 256, 256, "#abcdef")!)).toBeNull();

    const nullBitmap = new RawSvgRasterController({
      client: requestClient().client,
      decodePng: vi.fn(async () => null),
    });
    await expect(
      prepareRawSvgPageRasters(makeProject(), pageId, { zoom: 1, dpr: 1 }, nullBitmap),
    ).rejects.toThrow(/Raw\.svg/);
  });

  it("prepares visible PNG buckets before capture, reuses the cache and fails explicitly on invalid or unavailable items", async () => {
    const project = makeProject({ locked: true });
    const pageId = pageIdFor(1);
    const client = requestClient();
    const local = localController(client.client);
    await prepareRawSvgPageRasters(project, pageId, { zoom: 1, dpr: 1 }, local.controller);
    expect(client.requests).toHaveLength(1);
    expect(client.requests[0]).toMatchObject({
      targetWidth: 256,
      targetHeight: 256,
      defaultColor: "#abcdef",
      sha256: RAW_SVG_HASH,
    });
    const lookup = vi.fn((input: Parameters<NonNullable<ItemRenderContext["rawSvgRaster"]>>[0]) =>
      local.controller.lookupDisplay({ ...input, zoom: 1, dpr: 1, gesture: false }),
    );
    const drawn = fakeContext();
    drawVisibleItems(
      drawn.ctx,
      project,
      pageId,
      new Map(),
      contextFor(project, { rawSvgRaster: lookup }).context,
      BOUNDS,
      false,
    );
    expect(drawn.draws).toHaveLength(1);
    expect(drawn.draws[0].image).toBe(local.bitmaps[0]);

    await prepareRawSvgPageRasters(project, pageId, { zoom: 1, dpr: 1 }, local.controller);
    expect(client.requests).toHaveLength(1);

    const hidden = makeProject({ visible: false });
    const hiddenClient = requestClient();
    const hiddenLocal = localController(hiddenClient.client);
    await prepareRawSvgPageRasters(hidden, pageId, { zoom: 1, dpr: 1 }, hiddenLocal.controller);
    expect(hiddenClient.requests).toHaveLength(0);

    const invalidProject = makeProject();
    invalidProject.assets.asset_raw = rawSvgAsset({ data: "bad-data" });
    const invalidClient = requestClient();
    await expect(
      prepareRawSvgPageRasters(
        invalidProject,
        pageId,
        { zoom: 1, dpr: 1 },
        localController(invalidClient.client).controller,
      ),
    ).rejects.toThrow(new RegExp(`${t("error.svgAssetInvalid")}`));
    expect(invalidClient.requests).toHaveLength(0);

    const unavailableRepresentable = requestClient();
    const unavailableController = new RawSvgRasterController({
      client: { available: () => false, render: unavailableRepresentable.render },
      decodePng: vi.fn(),
    });
    await expect(
      prepareRawSvgPageRasters(project, pageId, { zoom: 1, dpr: 1 }, unavailableController),
    ).rejects.toThrow(/desktop app/i);
    expect(unavailableRepresentable.requests).toHaveLength(0);
  });
});

describe("raw SVG PDF export parity", () => {
  it("embeds a raw SVG as a 300 DPI-capped raster PNG with the resolved item colour", async () => {
    const project = makeProject();
    const renderer = await makeRenderer();
    const bytes = await exportProjectPdf(project, renderer, exportOptions(project));
    const render = vi.mocked(defaultRawSvgRasterClient.render);
    expect(render).toHaveBeenCalledTimes(1);
    expect(render.mock.calls[0][0]).toEqual({
      data: RAW_SVG_DATA,
      sha256: RAW_SVG_HASH,
      targetWidth: 750,
      targetHeight: 375,
      defaultColor: "#abcdef",
    });
    const raw = new TextDecoder("latin1").decode(bytes);
    expect(raw).toContain("/Subtype /Image");
    expect(raw).not.toContain("<svg");
  });

  it("exports locked items, excludes hidden items/layers and unselected layers, and keeps crop options", async () => {
    const render = vi.mocked(defaultRawSvgRasterClient.render);
    const lockedProject = makeProject({ locked: true });
    const renderer = await makeRenderer();
    const locked = await exportProjectPdf(lockedProject, renderer, exportOptions(lockedProject));
    expect(render).toHaveBeenCalledTimes(1);
    expect(new TextDecoder("latin1").decode(locked)).toContain("/Subtype /Image");

    rawSvgRasterController.clear();
    render.mockClear();
    const hiddenProject = makeProject({ visible: false });
    const hidden = await exportProjectPdf(hiddenProject, renderer, exportOptions(hiddenProject));
    expect(render).not.toHaveBeenCalled();
    expect(new TextDecoder("latin1").decode(hidden)).not.toContain("/Subtype /Image");

    const layerProject = makeProject();
    const drawLayer = layersForKind(layerProject, "draw")[0]!;
    drawLayer.visible = false;
    const hiddenLayer = await exportProjectPdf(layerProject, renderer, exportOptions(layerProject));
    expect(render).not.toHaveBeenCalled();
    expect(new TextDecoder("latin1").decode(hiddenLayer)).not.toContain("/Subtype /Image");

    const fadedProject = makeProject();
    layersForKind(fadedProject, "draw")[0]!.opacity = 0;
    const fadedLayer = await exportProjectPdf(fadedProject, renderer, exportOptions(fadedProject));
    expect(render).not.toHaveBeenCalled();
    expect(new TextDecoder("latin1").decode(fadedLayer)).not.toContain("/Subtype /Image");

    const unselectedProject = makeProject();
    const measureLayer = layersForKind(unselectedProject, "measure")[0]!;
    const unselected = await exportProjectPdf(
      unselectedProject,
      renderer,
      exportOptions(unselectedProject, { layerIds: [measureLayer.id] }),
    );
    expect(render).not.toHaveBeenCalled();
    expect(new TextDecoder("latin1").decode(unselected)).not.toContain("/Subtype /Image");

    const cropProject = makeProject();
    const cropped = await exportProjectPdf(
      cropProject,
      renderer,
      exportOptions(cropProject, { crop: { x: 0, y: 0, width: 0.5, height: 0.5 } }),
    );
    expect(render).toHaveBeenCalledTimes(1);
    expect(new TextDecoder("latin1").decode(cropped)).toContain("/Subtype /Image");

    const backgroundProject = makeProject();
    const backgroundItem = layersForKind(backgroundProject, "draw")[0]!.items[0];
    backgroundItem.image = { assetId: backgroundItem.image!.assetId, mode: "background" };
    rawSvgRasterController.clear();
    render.mockClear();
    const rendered = await exportProjectPdf(
      backgroundProject,
      renderer,
      exportOptions(backgroundProject),
    );
    expect(render).toHaveBeenCalledTimes(1);
    expect(new TextDecoder("latin1").decode(rendered)).toContain("/Subtype /Image");
  });

  it("coalesces identical raw requests and keeps distinct item colours separate", async () => {
    const render = vi.mocked(defaultRawSvgRasterClient.render);
    const renderer = await makeRenderer();
    const shared = makeProject();
    const layer = layersForKind(shared, "draw")[0]!;
    const first = layer.items[0];
    addItem(shared, layer.id, {
      ...structuredClone(first),
      id: "item_raw_2",
    });
    const output = await exportProjectPdf(shared, renderer, exportOptions(shared));
    expect(render).toHaveBeenCalledTimes(1);
    expect(new TextDecoder("latin1").decode(output)).toContain("/Subtype /Image");

    rawSvgRasterController.clear();
    render.mockClear();
    const colored = makeProject();
    const colorLayer = layersForKind(colored, "draw")[0]!;
    const base = colorLayer.items[0];
    addItem(colored, colorLayer.id, {
      ...structuredClone(base),
      id: "item_raw_red",
      color: "#FF0000",
    });
    await exportProjectPdf(colored, renderer, exportOptions(colored));
    expect(render).toHaveBeenCalledTimes(2);
    expect(render.mock.calls.map(([request]) => request.defaultColor).sort()).toEqual([
      "#abcdef",
      "#ff0000",
    ]);
  });

  it("fails explicitly with localized item names for unavailable renderer, command errors and invalid assets", async () => {
    const renderer = await makeRenderer();
    const project = makeProject();
    vi.spyOn(defaultRawSvgRasterClient, "available").mockReturnValue(false);
    const desktop = t("error.svgRendererUnavailable");
    await expect(exportProjectPdf(project, renderer, exportOptions(project))).rejects.toThrow(
      /Raw\.svg/,
    );
    await expect(exportProjectPdf(project, renderer, exportOptions(project))).rejects.toThrow(
      desktop,
    );
    expect(defaultRawSvgRasterClient.render).not.toHaveBeenCalled();

    vi.spyOn(defaultRawSvgRasterClient, "available").mockReturnValue(true);
    vi.mocked(defaultRawSvgRasterClient.render).mockRejectedValue({
      code: "svgComplexityLimit",
      detail: "filter",
    });
    let commandMessage = "";
    await exportProjectPdf(project, renderer, exportOptions(project)).catch((error) => {
      commandMessage = error instanceof Error ? error.message : String(error);
    });
    expect(commandMessage).toContain(t("error.svgComplexityLimit"));
    expect(commandMessage).toContain("Raw.svg");

    rawSvgRasterController.clear();
    vi.mocked(defaultRawSvgRasterClient.render).mockReset().mockResolvedValue(REAL_PNG);
    const invalid = makeProject();
    invalid.assets.asset_raw = rawSvgAsset({ data: "bad" });
    await expect(exportProjectPdf(invalid, renderer, exportOptions(invalid))).rejects.toThrow(
      t("error.svgAssetInvalid"),
    );
    expect(defaultRawSvgRasterClient.render).not.toHaveBeenCalled();

    const duplicated = makeProject();
    duplicated.assets.asset_raw = rawSvgAsset({ data: "bad" });
    const duplicatedLayer = layersForKind(duplicated, "draw")[0]!;
    addItem(duplicated, duplicatedLayer.id, {
      ...structuredClone(duplicatedLayer.items[0]),
      id: "item_raw_bad_2",
    });
    await expect(exportProjectPdf(duplicated, renderer, exportOptions(duplicated))).rejects.toThrow(
      /2 raw SVG items/,
    );
  });

  it("draws embedded raw images with ordinary rotation, opacity and placed geometry", () => {
    const project = makeProject({ opacity: 0.5, rotation: 15 });
    const item = layersForKind(project, "draw")[0]!.items[0];
    const key = rawSvgItemEmbeddedKey(project, item);
    expect(key).toBeTruthy();
    const drawImage = vi.fn();
    const page = { drawImage } as unknown as PDFPage;
    const viewport = {
      convertToPdfPoint: (x: number, y: number) => [x, 120 - y],
    } as unknown as Parameters<typeof drawRawSvgImageItem>[1];
    const images = new Map([[key!, {} as never]]);
    drawRawSvgImageItem(page, viewport, project, item, 0.8, images);
    expect(drawImage).toHaveBeenCalledTimes(1);
    const options = drawImage.mock.calls[0][1] as {
      opacity: number;
      width: number;
      height: number;
      rotate: unknown;
    };
    expect(options.opacity).toBeCloseTo(0.4);
    expect(options.width).toBeCloseTo(180, 1);
    expect(options.height).toBeCloseTo(80, 1);
    expect(options.rotate).toBeDefined();
  });
});

describe("raw SVG gesture scheduling", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it("stays silent through a long gesture refresh frame and requests sharp once after settle", async () => {
    const requests: RawSvgRenderIpcRequest[] = [];
    const render = vi.fn((request: RawSvgRenderIpcRequest) => {
      requests.push(request);
      return Promise.resolve(pngHeader(request.targetWidth, request.targetHeight));
    });
    const local = localController({ available: () => true, render });
    const fakeCtx = {
      setTransform: vi.fn(),
      clearRect: vi.fn(),
      drawImage: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      scale: vi.fn(),
      imageSmoothingEnabled: true,
      imageSmoothingQuality: "low",
    };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      fakeCtx as unknown as CanvasRenderingContext2D,
    );
    const owner = {};
    const ready = vi.fn();
    const settled = vi.fn();
    const lookup = () =>
      local.controller.lookupDisplay({
        sha256: RAW_SVG_HASH,
        data: RAW_SVG_DATA,
        width: 24,
        height: 12,
        widthPt: 300,
        heightPt: 100,
        color: "#aabbcc",
        placementKey: "item_raw",
        zoom: 1,
        dpr: 1,
        gesture: gesture.isGestureInProgress,
        onReady: ready,
      });
    const gesture = new GestureRenderController({
      canvas: document.createElement("canvas"),
      context: fakeCtx as unknown as CanvasRenderingContext2D,
      dpr: () => 1,
      viewport: () => ({ zoom: 1, panX: 0, panY: 0 }),
      contentKey: () => "page:1",
      onGestureChange: (active) => local.controller.setGestureActive(owner, active),
      onSettle: () => {
        settled();
        lookup();
      },
    });

    expect(lookup()).toBeNull();
    expect(requests).toHaveLength(1);
    expect(requests[0].targetWidth).toBe(256);
    await flush();
    expect(local.bitmaps).toHaveLength(1);

    gesture.begin("pointer");
    expect(gesture.isGestureInProgress).toBe(true);
    await vi.advanceTimersByTimeAsync(500);
    expect(requests).toHaveLength(1);

    expect(gesture.paint()).toBe(true);
    await vi.advanceTimersByTimeAsync(150);
    expect(gesture.paint()).toBe(false);
    expect(gesture.isActive).toBe(false);
    expect(gesture.isGestureInProgress).toBe(true);

    expect(lookup()).toBe(local.bitmaps[0]);
    const staleUnderlay = local.controller.lookupDisplay({
      sha256: RAW_SVG_HASH,
      data: RAW_SVG_DATA,
      width: 24,
      height: 12,
      widthPt: 300,
      heightPt: 100,
      color: "#aabbcc",
      placementKey: "item_raw",
      zoom: 1,
      dpr: 1,
      gesture: false,
      onReady: ready,
    });
    expect(staleUnderlay).toBe(local.bitmaps[0]);
    expect(requests).toHaveLength(1);

    gesture.afterRedraw();
    expect(gesture.isActive).toBe(true);
    expect(gesture.isGestureInProgress).toBe(true);
    expect(gesture.paint()).toBe(true);
    gesture.end("pointer");
    expect(gesture.isGestureInProgress).toBe(false);
    expect(settled).toHaveBeenCalledTimes(1);
    expect(requests).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(119);
    expect(requests).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(requests).toHaveLength(2);
    expect(requests[1].targetWidth).toBe(512);
    await flush();
    expect(local.bitmaps).toHaveLength(2);
    expect(ready).toHaveBeenCalled();
  });

  it("schedules a newly visible raw item once after a refresh-frame gesture settles", async () => {
    const requests: RawSvgRenderIpcRequest[] = [];
    const render = vi.fn((request: RawSvgRenderIpcRequest) => {
      requests.push(request);
      return Promise.resolve(pngHeader(request.targetWidth, request.targetHeight));
    });
    const local = localController({ available: () => true, render });
    const fakeCtx = {
      setTransform: vi.fn(),
      clearRect: vi.fn(),
      drawImage: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      scale: vi.fn(),
      imageSmoothingEnabled: true,
      imageSmoothingQuality: "low",
    };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      fakeCtx as unknown as CanvasRenderingContext2D,
    );
    const owner = {};
    const ready = vi.fn();
    const settled = vi.fn();
    const lookup = () =>
      local.controller.lookupDisplay({
        sha256: RAW_SVG_HASH,
        data: RAW_SVG_DATA,
        width: 24,
        height: 12,
        widthPt: 300,
        heightPt: 100,
        color: "#aabbcc",
        placementKey: "item_raw",
        zoom: 1,
        dpr: 1,
        gesture: gesture.isGestureInProgress,
        onReady: ready,
      });
    const gesture = new GestureRenderController({
      canvas: document.createElement("canvas"),
      context: fakeCtx as unknown as CanvasRenderingContext2D,
      dpr: () => 1,
      viewport: () => ({ zoom: 1, panX: 0, panY: 0 }),
      contentKey: () => "page:1",
      onGestureChange: (active) => local.controller.setGestureActive(owner, active),
      onSettle: () => {
        settled();
        lookup();
      },
    });

    gesture.begin("pointer");
    expect(gesture.paint()).toBe(true);
    await vi.advanceTimersByTimeAsync(150);
    expect(gesture.paint()).toBe(false);
    expect(gesture.isActive).toBe(false);
    expect(gesture.isGestureInProgress).toBe(true);
    expect(lookup()).toBeNull();
    expect(requests).toHaveLength(0);
    gesture.afterRedraw();
    expect(gesture.isActive).toBe(true);
    gesture.end("pointer");
    expect(gesture.isGestureInProgress).toBe(false);
    expect(settled).toHaveBeenCalledTimes(1);
    expect(requests).toHaveLength(1);
    expect(requests[0].targetWidth).toBe(256);
    await vi.advanceTimersByTimeAsync(119);
    expect(requests).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(requests).toHaveLength(2);
    expect(requests[1].targetWidth).toBe(512);
    await flush();
  });

  it("reschedules a changed zoom bucket once after a refresh-frame gesture settles", async () => {
    const requests: RawSvgRenderIpcRequest[] = [];
    const render = vi.fn((request: RawSvgRenderIpcRequest) => {
      requests.push(request);
      return Promise.resolve(pngHeader(request.targetWidth, request.targetHeight));
    });
    const local = localController({ available: () => true, render });
    const fakeCtx = {
      setTransform: vi.fn(),
      clearRect: vi.fn(),
      drawImage: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      scale: vi.fn(),
      imageSmoothingEnabled: true,
      imageSmoothingQuality: "low",
    };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      fakeCtx as unknown as CanvasRenderingContext2D,
    );
    const view = { zoom: 1 };
    const owner = {};
    const ready = vi.fn();
    const settled = vi.fn();
    const lookup = () =>
      local.controller.lookupDisplay({
        sha256: RAW_SVG_HASH,
        data: RAW_SVG_DATA,
        width: 24,
        height: 12,
        widthPt: 300,
        heightPt: 100,
        color: "#aabbcc",
        placementKey: "item_raw",
        zoom: view.zoom,
        dpr: 1,
        gesture: gesture.isGestureInProgress,
        onReady: ready,
      });
    const gesture = new GestureRenderController({
      canvas: document.createElement("canvas"),
      context: fakeCtx as unknown as CanvasRenderingContext2D,
      dpr: () => 1,
      viewport: () => ({ zoom: view.zoom, panX: 0, panY: 0 }),
      contentKey: () => "page:1",
      onGestureChange: (active) => local.controller.setGestureActive(owner, active),
      onSettle: () => {
        settled();
        lookup();
      },
    });

    expect(lookup()).toBeNull();
    expect(requests).toHaveLength(1);
    expect(requests[0].targetWidth).toBe(256);
    await flush();
    expect(local.bitmaps).toHaveLength(1);
    gesture.begin("pointer");
    await vi.advanceTimersByTimeAsync(500);
    expect(requests).toHaveLength(1);
    expect(gesture.paint()).toBe(true);
    await vi.advanceTimersByTimeAsync(150);
    expect(gesture.paint()).toBe(false);
    view.zoom = 2;
    expect(lookup()).toBe(local.bitmaps[0]);
    expect(requests).toHaveLength(1);
    gesture.afterRedraw();
    gesture.end("pointer");
    expect(gesture.isGestureInProgress).toBe(false);
    expect(settled).toHaveBeenCalledTimes(1);
    expect(requests).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(119);
    expect(requests).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(requests).toHaveLength(2);
    expect(requests.map((request) => request.targetWidth)).toEqual([256, 1024]);
    await flush();
  });

  it("notifies both primary and follower canvases after a zoom-changing pointer gesture", async () => {
    const requests: RawSvgRenderIpcRequest[] = [];
    const render = vi.fn((request: RawSvgRenderIpcRequest) => {
      requests.push(request);
      return Promise.resolve(pngHeader(request.targetWidth, request.targetHeight));
    });
    const local = localController({ available: () => true, render });
    const fakeCtx = {
      setTransform: vi.fn(),
      clearRect: vi.fn(),
      drawImage: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      scale: vi.fn(),
      imageSmoothingEnabled: true,
      imageSmoothingQuality: "low",
    };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      fakeCtx as unknown as CanvasRenderingContext2D,
    );
    let zoom = 1;
    let primarySettleBitmap: CanvasImageSource | null = null;
    let followerSettleBitmap: CanvasImageSource | null = null;
    const primaryReady = vi.fn();
    const followerReady = vi.fn();
    const primaryOwner = {};
    const followerOwner = {};
    const lookup = (gesture: GestureRenderController, ready: () => void) =>
      local.controller.lookupDisplay({
        sha256: RAW_SVG_HASH,
        data: RAW_SVG_DATA,
        width: 24,
        height: 12,
        widthPt: 300,
        heightPt: 100,
        color: "#aabbcc",
        zoom,
        dpr: 1,
        gesture: gesture.isGestureInProgress,
        placementKey: "item_raw",
        onReady: ready,
      });
    function primaryLookup(): CanvasImageSource | null {
      return lookup(primary, primaryReady);
    }
    function followerLookup(): CanvasImageSource | null {
      return lookup(follower, followerReady);
    }
    const primary = new GestureRenderController({
      canvas: document.createElement("canvas"),
      context: fakeCtx as unknown as CanvasRenderingContext2D,
      dpr: () => 1,
      viewport: () => ({ zoom, panX: 0, panY: 0 }),
      contentKey: () => "page:1",
      onGestureChange: (active) => local.controller.setGestureActive(primaryOwner, active),
      onSettle: () => {
        primarySettleBitmap = primaryLookup();
      },
    });
    const follower = new GestureRenderController(
      {
        canvas: document.createElement("canvas"),
        context: fakeCtx as unknown as CanvasRenderingContext2D,
        dpr: () => 1,
        viewport: () => ({ zoom, panX: 0, panY: 0 }),
        contentKey: () => "page:1",
        onGestureChange: (active) => local.controller.setGestureActive(followerOwner, active),
        onSettle: () => {
          followerSettleBitmap = followerLookup();
        },
      },
      { follow: primary.signal },
    );

    expect(primaryLookup()).toBeNull();
    expect(followerLookup()).toBeNull();
    await flush();
    await vi.advanceTimersByTimeAsync(120);
    await flush();
    expect(requests.map((request) => request.targetWidth)).toEqual([256, 512]);
    expect(local.bitmaps).toHaveLength(2);
    primaryReady.mockClear();
    followerReady.mockClear();

    primary.begin("pointer");
    expect(primary.paint()).toBe(true);
    expect(follower.paint()).toBe(true);
    await vi.advanceTimersByTimeAsync(150);
    expect(primary.paint()).toBe(false);
    expect(follower.paint()).toBe(false);
    expect(primary.isActive).toBe(false);
    expect(follower.isActive).toBe(false);
    expect(primaryLookup()).toBe(local.bitmaps[1]);
    expect(followerLookup()).toBe(local.bitmaps[1]);
    expect(requests).toHaveLength(2);
    zoom = 2;
    primary.afterRedraw();
    follower.afterRedraw();
    primary.end("pointer");

    expect(primary.isGestureInProgress).toBe(false);
    expect(follower.isGestureInProgress).toBe(false);
    expect(primarySettleBitmap).toBe(local.bitmaps[1]);
    expect(followerSettleBitmap).toBe(local.bitmaps[1]);
    expect(primaryReady).not.toHaveBeenCalled();
    expect(followerReady).not.toHaveBeenCalled();
    expect(requests).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(119);
    expect(requests).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(requests).toHaveLength(3);
    expect(requests[2].targetWidth).toBe(1024);
    await flush();
    expect(primaryReady).toHaveBeenCalledTimes(1);
    expect(followerReady).toHaveBeenCalledTimes(1);
    const followerSharp = followerLookup();
    const primarySharp = primaryLookup();
    expect(primarySharp).toBe(local.bitmaps[2]);
    expect(followerSharp).toBe(local.bitmaps[2]);
    expect((followerSharp as unknown as { width: number }).width).toBe(1024);
    expect(requests).toHaveLength(3);
  });
});

describe("raw SVG ghost preview", () => {
  it("draws a cached raster for a raw draft with rotation and opacity, or a dashed outline without one", () => {
    const points = [
      { x: 10, y: 10 },
      { x: 100, y: 60 },
    ];
    const bitmap = { raster: true } as unknown as CanvasImageSource;
    const drawn = fakeContext();
    drawSvgGhostDraft(drawn.ctx, {
      points,
      raster: bitmap,
      defaultColor: "#7aa2f7",
      opacity: 0.75,
      rotation: 30,
      styleColor: "#7aa2f7",
      strokeWidth: 1,
      zoom: 1,
    });
    expect(drawn.draws).toHaveLength(1);
    expect(drawn.draws[0]).toMatchObject({
      image: bitmap,
      alpha: 0.75,
      x: 10,
      y: 10,
      width: 90,
      height: 50,
    });
    expect(drawn.rotates).toContainEqual((30 * Math.PI) / 180);
    expect(drawn.raw.fillRect).not.toHaveBeenCalled();

    const empty = fakeContext();
    drawSvgGhostDraft(empty.ctx, {
      points,
      opacity: 1,
      rotation: 0,
      styleColor: "#7aa2f7",
      strokeWidth: 1,
      zoom: 1,
    });
    expect(empty.draws).toHaveLength(0);
    expect(empty.raw.fillRect).not.toHaveBeenCalled();
    expect(empty.raw.strokeRect).toHaveBeenCalledTimes(1);
  });

  it("arms a raw SVG tool with a raster ghost hook and never an image source", async () => {
    const project = makeProject();
    delete project.assets.asset_raw;
    const asset = rawSvgAsset();
    project.assets.asset_raw = asset;
    store.setProject(project, null);
    const resource = rawSvgResourceFromAsset(asset)!;
    const set = createSetForHome("project", { name: "Raw set" })!;
    const tool = buildRawSvgToolFromResource(resource, {
      id: "tool_raw",
      name: "Raw tool",
      now: NOW,
      widthPt: 36,
      heightPt: 30,
      opacity: 0.75,
      rotation: 15,
    })!;
    insertToolForHome("project", set.id, tool);
    expect(await armTool("project", set.id, tool.id)).toBe(true);
    const ghost = toolChestGhost({ x: 100, y: 100 });
    expect(ghost?.kind).toBe("toolChestSvg");
    const draft = ghost as Extract<Draft, { kind: "toolChestSvg" }>;
    expect(draft.artwork).toBeUndefined();
    expect(draft.defaultColor).toBe("#7aa2f7");
    expect(draft.rawSvg).toMatchObject({
      sha256: RAW_SVG_HASH,
      data: RAW_SVG_DATA,
      width: 24,
      height: 12,
      widthPt: 36,
      heightPt: 30,
      color: "#7aa2f7",
    });
    const bitmap = { raster: true } as unknown as CanvasImageSource;
    const rawSvgRaster = vi.fn(() => bitmap);
    const sceneFake = fakeContext();
    drawDraft(sceneFake.ctx, {
      draft,
      project: store.project!,
      viewPage: 1,
      viewPageId: pageIdFor(1),
      zoom: 1,
      pageSize: { width: 200, height: 120 },
      toScreen: (point) => point,
      style: { color: "#f2a93b", strokeWidth: 1, fillOpacity: 0.2, fontSize: 12 },
      cloudFill: "none",
      arrowHeads: "end",
      rawSvgRaster,
      paintLabel: vi.fn(),
    });
    expect(rawSvgRaster).toHaveBeenCalledWith(draft.rawSvg);
    expect(sceneFake.draws).toHaveLength(1);
    expect(sceneFake.draws[0]).toMatchObject({ image: bitmap, alpha: 0.75 });
    expect(sceneFake.raw.fillRect).not.toHaveBeenCalled();
    disarmTool();
  });

  it("keeps the raw source out of the ghost when the asset is absent", () => {
    const source = rawSvgSourceFromFields({
      sha256: RAW_SVG_HASH,
      data: RAW_SVG_DATA,
      width: 24,
      height: 12,
    });
    expect(source).not.toBeNull();
    expect(source?.data.startsWith("data:image/svg+xml;base64,")).toBe(true);
  });
});

describe("raw SVG canvas store wiring", () => {
  it("retries failed buckets on explicit selection and invalidates display on page change", () => {
    const retry = vi
      .spyOn(rawSvgRasterController, "retryRaster")
      .mockImplementation(() => undefined);
    const invalidate = vi
      .spyOn(rawSvgRasterController, "invalidateView")
      .mockImplementation(() => undefined);
    syncRawSvgDisplayForReason("selection", false, false);
    expect(retry).toHaveBeenCalledTimes(1);
    expect(invalidate).not.toHaveBeenCalled();
    syncRawSvgDisplayForReason("page", true, true);
    expect(retry).toHaveBeenCalledTimes(1);
    expect(invalidate).not.toHaveBeenCalled();
    syncRawSvgDisplayForReason("page", false, true);
    expect(invalidate).toHaveBeenCalledTimes(1);
    syncRawSvgDisplayForReason("change", false, false);
    expect(retry).toHaveBeenCalledTimes(1);
    expect(invalidate).toHaveBeenCalledTimes(1);
  });
});
