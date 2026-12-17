// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PDFArray, PDFDocument, PDFRawStream, decodePDFRawStream } from "pdf-lib";
import { store } from "../src/state/store";
import { createProject, defaultDocument, layersForKind } from "../src/model/layers";
import { measureSvgElements, type SvgArtwork, type SvgPrimitive } from "../src/model/svgArtwork";
import { validateSvgArtwork } from "../src/model/svgArtworkValidation";
import { buildSvgScene, viewBoxToRectMatrix } from "../src/model/svgScene";
import { canonicalJson } from "../src/model/assets";
import type { ContentResource, ImageAsset, MarkupItem, Project } from "../src/model/types";
import { drawVisibleItems } from "../src/canvas/items/visible";
import type { ItemRenderContext } from "../src/canvas/items/context";
import { drawSvgScene } from "../src/canvas/items/svgArtwork";
import { drawSvgGhostDraft } from "../src/canvas/svgGhostDraft";
import { exportProjectPdf } from "../src/pdf/pdfExport";
import type { PdfRenderer } from "../src/pdf/pdfRenderer";
import {
  cachedSvgThumbnail,
  clearSvgThumbnailMemoryForTests,
  contentResourceFromSvg,
  generateSvgThumbnail,
  sanitizeSvgText,
} from "../src/features/toolChest";
import { withTestPageIds } from "./helpers/pages";
import type {
  ThumbnailCachePort,
  ThumbnailRecord,
} from "../src/features/toolChest/model/libraryPort";

const NOW = "2026-01-01T00:00:00.000Z";
const SVG_SOURCE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 10">
  <g transform="translate(2 1) scale(0.5)" opacity="0.8">
    <rect x="0" y="0" width="20" height="10" fill="#ff0000" stroke="#0000ff" stroke-width="2" stroke-linecap="round" stroke-linejoin="bevel" stroke-dasharray="4 2"/>
    <circle cx="10" cy="5" r="3" fill="none" stroke="#00ff00" fill-rule="evenodd"/>
  </g>
</svg>`;

function artworkFromSource(): SvgArtwork {
  const result = sanitizeSvgText(SVG_SOURCE);
  if (!result.ok) throw new Error(result.code);
  return result.artwork;
}

function makeProject(): Project {
  return withTestPageIds(createProject(defaultDocument("Plan.pdf", 1)));
}

async function svgAsset(project: Project, artwork = artworkFromSource()): Promise<ImageAsset> {
  const resource = await contentResourceFromSvg({ name: "Sign.svg", artwork });
  const asset: ImageAsset = {
    id: "img_svg",
    name: "Sign.svg",
    kind: "svg",
    mime: "image/svg+xml",
    sha256: resource.sha256,
    width: resource.width,
    height: resource.height,
    byteSize: resource.byteSize,
    data: "",
    svg: artwork,
  };
  project.assets[asset.id] = asset;
  return asset;
}

function addSvgItem(
  project: Project,
  options: { mode?: "annotation" | "background"; rotation?: number; opacity?: number } = {},
) {
  const layer = layersForKind(project, "draw")[0];
  const item = {
    id: "item_svg",
    pageId: project.pages[0].id,
    kind: "image" as const,
    points: [
      { x: 20, y: 20 },
      { x: 120, y: 70 },
    ],
    color: "#7aa2f7",
    strokeWidth: 1,
    opacity: options.opacity ?? 0.5,
    rotation: options.rotation ?? 0,
    image: { assetId: "img_svg", mode: options.mode ?? "annotation" },
    label: "Sign.svg",
    visible: true,
    locked: false,
    createdAt: NOW,
    updatedAt: NOW,
  };
  layer.items.push(item);
  return { layer, item };
}

function fakeContext() {
  const stack: Array<{ globalAlpha: number }> = [];
  const state = { globalAlpha: 1 };
  const calls: string[] = [];
  const fills: Array<{ alpha: number; color: string; rule?: string }> = [];
  const strokes: Array<{
    alpha: number;
    color: string;
    width: number;
    cap: string;
    join: string;
    dash: number[];
  }> = [];
  const transforms: number[][] = [];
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
    transform: vi.fn((...values: number[]) => transforms.push(values)),
    translate: vi.fn(() => calls.push("translate")),
    rotate: vi.fn(() => calls.push("rotate")),
    beginPath: vi.fn(() => calls.push("beginPath")),
    moveTo: vi.fn(() => calls.push("moveTo")),
    lineTo: vi.fn(() => calls.push("lineTo")),
    quadraticCurveTo: vi.fn(() => calls.push("quadraticCurveTo")),
    bezierCurveTo: vi.fn(() => calls.push("bezierCurveTo")),
    closePath: vi.fn(() => calls.push("closePath")),
    fill: vi.fn((rule?: string) => {
      calls.push("fill");
      fills.push({
        alpha: state.globalAlpha,
        color: String(ctx.fillStyle),
        ...(rule ? { rule } : {}),
      });
    }),
    stroke: vi.fn(() => {
      calls.push("stroke");
      strokes.push({
        alpha: state.globalAlpha,
        color: String(ctx.strokeStyle),
        width: ctx.lineWidth,
        cap: String(ctx.lineCap),
        join: String(ctx.lineJoin),
        dash: [...(ctx as unknown as { _dash: number[] })._dash],
      });
    }),
    setLineDash: vi.fn((dash: number[]) => {
      (ctx as unknown as { _dash: number[] })._dash = [...dash];
    }),
    strokeRect: vi.fn(() => calls.push("strokeRect")),
    fillRect: vi.fn(() => calls.push("fillRect")),
    drawImage: vi.fn(() => calls.push("drawImage")),
    strokeStyle: "",
    fillStyle: "",
    lineWidth: 1,
    lineCap: "butt",
    lineJoin: "miter",
    _dash: [] as number[],
  };
  return {
    ctx: ctx as unknown as CanvasRenderingContext2D,
    raw: ctx,
    calls,
    fills,
    strokes,
    transforms,
  };
}

function contextFor(project: Project): ItemRenderContext {
  return {
    zoom: 1,
    project,
    toScreen: (point) => point,
    imageElement: vi.fn(() => null),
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

async function pdfContentText(bytes: Uint8Array): Promise<string> {
  const document = await PDFDocument.load(bytes);
  const page = document.getPage(0);
  const contents = page.node.Contents();
  const streams = contents instanceof PDFArray ? [...contents.asArray()] : [contents];
  let text = "";
  for (const entry of streams) {
    const resolved = entry && "lookup" in document.context ? document.context.lookup(entry) : entry;
    if (resolved instanceof PDFRawStream) {
      const decoded = decodePDFRawStream(resolved).decode();
      text += new TextDecoder("latin1").decode(decoded);
    }
  }
  return text;
}

beforeEach(() => {
  store.closeProject();
  clearSvgThumbnailMemoryForTests();
});

afterEach(() => {
  store.closeProject();
  clearSvgThumbnailMemoryForTests();
  vi.restoreAllMocks();
});

describe("shared SVG vector scene and canvas/PNG rendering", () => {
  it("builds one ordered leaf scene with inherited style, transforms, fill rule and opacity", () => {
    const artwork = artworkFromSource();
    const scene = buildSvgScene(artwork, {
      matrix: viewBoxToRectMatrix(artwork.viewBox, { x: 20, y: 20, width: 100, height: 50 }),
      defaultColor: "#7aa2f7",
      opacity: 0.5,
    })!;
    expect(scene.leaves).toHaveLength(2);
    const [rect, circle] = scene.leaves;
    expect(rect.fill).toEqual({ r: 1, g: 0, b: 0 });
    expect(rect.stroke).toEqual({ r: 0, g: 0, b: 1 });
    expect(rect.strokeWidth).toBe(2);
    expect(rect.lineCap).toBe("round");
    expect(rect.lineJoin).toBe("bevel");
    expect(rect.dashArray).toEqual([4, 2]);
    expect(rect.fillAlpha).toBeCloseTo(0.5 * 0.8);
    expect(rect.strokeAlpha).toBeCloseTo(0.5 * 0.8);
    expect(rect.matrix[0]).toBeCloseTo(2.5);
    expect(rect.matrix[3]).toBeCloseTo(2.5);
    expect(rect.matrix[4]).toBeCloseTo(20 + 2 * 5);
    expect(rect.matrix[5]).toBeCloseTo(20 + 1 * 5);
    expect(circle.fill).toBeNull();
    expect(circle.stroke).toEqual({ r: 0, g: 1, b: 0 });
    expect(circle.fillRule).toBe("evenodd");
    expect(circle.commands.some((command) => command.op === "C")).toBe(true);

    expect(buildSvgScene(null)).toBeNull();
    expect(buildSvgScene({ ...artwork, viewBox: { x: 0, y: 0, width: 0, height: 10 } })).toBeNull();
  });

  it("draws the scene on canvas with fill then stroke, matrix, alpha and dash", () => {
    const artwork = artworkFromSource();
    const scene = buildSvgScene(artwork, {
      matrix: viewBoxToRectMatrix(artwork.viewBox, { x: 20, y: 20, width: 100, height: 50 }),
      opacity: 0.5,
    })!;
    const fake = fakeContext();
    drawSvgScene(fake.ctx, scene);
    expect(fake.calls.filter((call) => call === "fill")).toHaveLength(1);
    expect(fake.calls.filter((call) => call === "stroke")).toHaveLength(2);
    expect(fake.calls.indexOf("fill")).toBeLessThan(fake.calls.indexOf("stroke"));
    expect(fake.fills[0]).toMatchObject({ color: "rgb(255, 0, 0)", rule: "nonzero" });
    expect(fake.fills[0].alpha).toBeCloseTo(0.4);
    expect(fake.strokes[0]).toMatchObject({
      color: "rgb(0, 0, 255)",
      width: 2,
      cap: "round",
      join: "bevel",
      dash: [4, 2],
    });
    expect(fake.strokes[0].alpha).toBeCloseTo(0.4);
    expect(fake.strokes[1]).toMatchObject({ color: "rgb(0, 255, 0)", width: 1 });
    expect(fake.transforms).toHaveLength(2);
    expect(fake.transforms[0].slice(0, 4).map((value) => Number(value.toFixed(4)))).toEqual([
      2.5, 0, 0, 2.5,
    ]);
  });

  it("uses the same renderer for visible/locked/hidden items and background/annotation passes", async () => {
    const project = makeProject();
    await svgAsset(project);
    const { layer, item } = addSvgItem(project, { opacity: 0.5 });
    store.setProject(project, null);
    const pageId = project.pages[0].id;

    const annotation = fakeContext();
    drawVisibleItems(
      annotation.ctx,
      project,
      pageId,
      new Map(),
      contextFor(project),
      bounds,
      false,
    );
    expect(annotation.fills).toHaveLength(1);
    expect(annotation.fills[0].alpha).toBeCloseTo(0.4); // 0.5 item * 0.8 group
    const background = fakeContext();
    drawVisibleItems(background.ctx, project, pageId, new Map(), contextFor(project), bounds, true);
    expect(background.fills).toHaveLength(0);

    layer.opacity = 0.5;
    const layered = fakeContext();
    drawVisibleItems(layered.ctx, project, pageId, new Map(), contextFor(project), bounds, false);
    expect(layered.fills[0].alpha).toBeCloseTo(0.2);

    item.locked = true;
    const locked = fakeContext();
    drawVisibleItems(locked.ctx, project, pageId, new Map(), contextFor(project), bounds, false);
    expect(locked.fills).toHaveLength(1);

    item.visible = false;
    const hidden = fakeContext();
    drawVisibleItems(hidden.ctx, project, pageId, new Map(), contextFor(project), bounds, false);
    expect(hidden.fills).toHaveLength(0);
    item.visible = true;
    layer.visible = false;
    const hiddenLayer = fakeContext();
    drawVisibleItems(
      hiddenLayer.ctx,
      project,
      pageId,
      new Map(),
      contextFor(project),
      bounds,
      false,
    );
    expect(hiddenLayer.fills).toHaveLength(0);
  });

  it("never draws black, crashes or falls back to a raster when artwork or hash is missing/invalid", async () => {
    const project = makeProject();
    await svgAsset(project);
    addSvgItem(project);
    store.setProject(project, null);
    const item = project.layers.flatMap((layer) => layer.items)[0];
    delete project.assets[item.image!.assetId];
    const missing = fakeContext();
    expect(() =>
      drawVisibleItems(
        missing.ctx,
        project,
        project.pages[0].id,
        new Map(),
        contextFor(project),
        bounds,
        false,
      ),
    ).not.toThrow();
    expect(missing.fills).toHaveLength(0);
    expect(missing.strokes).toHaveLength(0);
    expect(missing.calls).not.toContain("fillRect");

    project.assets[item.image!.assetId] = {
      id: item.image!.assetId,
      name: "Bad.svg",
      kind: "svg",
      mime: "image/svg+xml",
      sha256: "not-a-hash",
      width: 20,
      height: 10,
      byteSize: 10,
      data: "",
      svg: artworkFromSource(),
    };
    const invalidHash = fakeContext();
    expect(() =>
      drawVisibleItems(
        invalidHash.ctx,
        project,
        project.pages[0].id,
        new Map(),
        contextFor(project),
        bounds,
        false,
      ),
    ).not.toThrow();
    expect(invalidHash.fills).toHaveLength(0);

    project.assets[item.image!.assetId] = {
      ...project.assets[item.image!.assetId],
      sha256: "a".repeat(64),
      svg: { ...artworkFromSource(), viewBox: { x: 0, y: 0, width: -1, height: 10 } },
    };
    const invalidArtwork = fakeContext();
    expect(() =>
      drawVisibleItems(
        invalidArtwork.ctx,
        project,
        project.pages[0].id,
        new Map(),
        contextFor(project),
        bounds,
        false,
      ),
    ).not.toThrow();
    expect(invalidArtwork.fills).toHaveLength(0);
  });

  it("keeps a hand-edited background-mode SVG item on the annotation/draw-layer pass for canvas and PNG composition", async () => {
    const project = makeProject();
    await svgAsset(project);
    addSvgItem(project, { mode: "background" });
    store.setProject(project, null);
    const pageId = project.pages[0].id;
    const background = fakeContext();
    drawVisibleItems(background.ctx, project, pageId, new Map(), contextFor(project), bounds, true);
    expect(background.fills).toHaveLength(0);
    expect(background.strokes).toHaveLength(0);
    const annotation = fakeContext();
    drawVisibleItems(
      annotation.ctx,
      project,
      pageId,
      new Map(),
      contextFor(project),
      bounds,
      false,
    );
    expect(annotation.fills).toHaveLength(1);
    expect(annotation.strokes).toHaveLength(2);
  });

  it("draws the SVG ghost from the shared scene or a neutral dashed outline", () => {
    const artwork = artworkFromSource();
    const fake = fakeContext();
    drawSvgGhostDraft(fake.ctx, {
      points: [
        { x: 20, y: 20 },
        { x: 120, y: 70 },
      ],
      artwork,
      opacity: 0.5,
      rotation: 20,
      styleColor: "#7aa2f7",
      strokeWidth: 1,
      zoom: 1,
    });
    expect(fake.fills).toHaveLength(1);
    const empty = fakeContext();
    drawSvgGhostDraft(empty.ctx, {
      points: [
        { x: 20, y: 20 },
        { x: 120, y: 70 },
      ],
      opacity: 0.5,
      rotation: 0,
      styleColor: "#7aa2f7",
      strokeWidth: 1,
      zoom: 1,
    });
    expect(empty.fills).toHaveLength(0);
    expect(empty.calls).toContain("strokeRect");
  });
});

describe("SVG PDF export is true vector geometry", () => {
  it("emits path operators and no embedded raster image for supported SVG artwork", async () => {
    const project = makeProject();
    await svgAsset(project);
    addSvgItem(project, { mode: "annotation", rotation: 15, opacity: 0.8 });
    const renderer = await makeRenderer();
    const bytes = await exportProjectPdf(project, renderer, {
      pages: [1],
      layerIds: project.layers.map((layer) => layer.id),
      includeLabels: false,
      includeCalibration: false,
      includeLegend: false,
    });
    const raw = new TextDecoder("latin1").decode(bytes);
    expect(raw).not.toContain("/Subtype /Image");
    const content = await pdfContentText(bytes);
    expect(content).toContain("cm");
    expect(content).toContain("rg");
    expect(content).toContain("RG");
    expect(content).toContain(" J");
    expect(content).toContain(" j");
    expect(content).toContain(" d");
    expect(content).toMatch(/f\*?|\bS\b|\bB\*?/);
    expect(content).toMatch(/\bm\b/);
    expect(content).toMatch(/\bc\b/);
    expect(content).toContain("gs");
    expect(content).not.toContain("Do");

    const item = project.layers.flatMap((layer) => layer.items)[0];
    item.visible = false;
    const hiddenBytes = await exportProjectPdf(project, renderer, {
      pages: [1],
      layerIds: project.layers.map((layer) => layer.id),
      includeLabels: false,
      includeCalibration: false,
      includeLegend: false,
    });
    expect(new TextDecoder("latin1").decode(hiddenBytes)).not.toContain("/Subtype /Image");
    expect(await pdfContentText(hiddenBytes)).not.toContain("cm");

    item.visible = true;
    delete project.assets[item.image!.assetId];
    const missingBytes = await exportProjectPdf(project, renderer, {
      pages: [1],
      layerIds: project.layers.map((layer) => layer.id),
      includeLabels: false,
      includeCalibration: false,
      includeLegend: false,
    });
    expect(new TextDecoder("latin1").decode(missingBytes)).not.toContain("/Subtype /Image");
    expect(await pdfContentText(missingBytes)).not.toContain("cm");
  });
});

describe("hand-edited SVG background mode PDF ordering", () => {
  it("keeps a background-mode SVG item in annotation layer order on PDF export", async () => {
    const project = makeProject();
    await svgAsset(project);
    const { layer } = addSvgItem(project, { mode: "background" });
    const marker: MarkupItem = {
      id: "rect_marker",
      pageId: project.pages[0].id,
      kind: "rect",
      points: [
        { x: 5, y: 5 },
        { x: 20, y: 20 },
      ],
      color: "#00ff00",
      fillColor: "#00ff00",
      strokeWidth: 1,
      createdAt: NOW,
      updatedAt: NOW,
    };
    layer.items.unshift(marker);
    store.setProject(project, null);
    const renderer = await makeRenderer();
    const bytes = await exportProjectPdf(project, renderer, {
      pages: [1],
      layerIds: project.layers.map((entry) => entry.id),
      includeLabels: false,
      includeCalibration: false,
      includeLegend: false,
    });
    const content = await pdfContentText(bytes);
    const green = content.indexOf("0 1 0 rg");
    const red = content.indexOf("1 0 0 rg");
    expect(green).toBeGreaterThanOrEqual(0);
    expect(red).toBeGreaterThanOrEqual(0);
    expect(green).toBeLessThan(red);
    expect(new TextDecoder("latin1").decode(bytes)).not.toContain("/Subtype /Image");
  });
});

describe("crafted non-finite transform products", () => {
  function overflowArtwork(includeSafeSibling = true): SvgArtwork {
    const transform: [number, number, number, number, number, number] = [1e180, 0, 0, 1e180, 0, 0];
    const badGroup: SvgPrimitive = {
      type: "group",
      style: { transform },
      children: [
        {
          type: "group",
          style: { transform },
          children: [
            {
              type: "rect",
              x: 0,
              y: 0,
              width: 10,
              height: 10,
              style: { fill: "#ff0000" },
            },
          ],
        },
      ],
    };
    const elements: SvgPrimitive[] = includeSafeSibling
      ? [badGroup, { type: "rect", x: 1, y: 1, width: 5, height: 5, style: { fill: "#0000ff" } }]
      : [badGroup];
    return {
      version: 1,
      viewBox: { x: 0, y: 0, width: 10, height: 10 },
      elements,
      ...measureSvgElements(elements),
    };
  }

  it("skips overflowing group subtrees in the scene, canvas/PNG and PDF without Infinity or NaN", async () => {
    const artwork = overflowArtwork();
    expect(validateSvgArtwork(artwork)).toEqual([]);
    const fullScene = buildSvgScene(artwork, {
      matrix: viewBoxToRectMatrix(artwork.viewBox, { x: 0, y: 0, width: 100, height: 100 }),
    })!;
    expect(fullScene.leaves).toHaveLength(1);
    expect(fullScene.leaves[0].fill).toEqual({ r: 0, g: 0, b: 1 });
    expect(fullScene.leaves.every((leaf) => leaf.matrix.every(Number.isFinite))).toBe(true);
    expect(buildSvgScene(overflowArtwork(false))?.leaves ?? []).toEqual([]);

    const project = makeProject();
    await svgAsset(project, artwork);
    addSvgItem(project, { mode: "annotation" });
    store.setProject(project, null);
    const pageId = project.pages[0].id;
    const annotation = fakeContext();
    drawVisibleItems(
      annotation.ctx,
      project,
      pageId,
      new Map(),
      contextFor(project),
      bounds,
      false,
    );
    expect(annotation.fills).toHaveLength(1);
    expect(annotation.fills[0].color).toBe("rgb(0, 0, 255)");
    const background = fakeContext();
    drawVisibleItems(background.ctx, project, pageId, new Map(), contextFor(project), bounds, true);
    expect(background.fills).toHaveLength(0);

    const renderer = await makeRenderer();
    const bytes = await exportProjectPdf(project, renderer, {
      pages: [1],
      layerIds: project.layers.map((layer) => layer.id),
      includeLabels: false,
      includeCalibration: false,
      includeLegend: false,
    });
    const content = await pdfContentText(bytes);
    expect(content).not.toMatch(/Infinity|NaN/);
    expect(content).toContain("0 0 1 rg");
    expect(content).not.toContain("1 0 0 rg");
    expect(new TextDecoder("latin1").decode(bytes)).not.toContain("/Subtype /Image");
  });

  it("guards non-finite page/viewBox matrices so PDF never writes Infinity/NaN", async () => {
    const elements: SvgPrimitive[] = [
      { type: "rect", x: 0, y: 0, width: 1, height: 1, style: { fill: "#00ff00" } },
    ];
    const artwork: SvgArtwork = {
      version: 1,
      viewBox: { x: 0, y: 0, width: 10, height: 10 },
      elements,
      ...measureSvgElements(elements),
    };
    expect(validateSvgArtwork(artwork)).toEqual([]);
    expect(
      buildSvgScene(artwork, { matrix: [Number.POSITIVE_INFINITY, 0, 0, 1, 0, 0] }),
    ).toBeNull();
    const project = makeProject();
    await svgAsset(project, artwork);
    const { item } = addSvgItem(project, { mode: "annotation" });
    // Opposite extreme finite points make the item rect width overflow to
    // Infinity in page space, so the page matrix is non-finite.
    item.points = [
      { x: -1e308, y: 10 },
      { x: 1e308, y: 20 },
    ];
    store.setProject(project, null);
    const canvas = fakeContext();
    drawVisibleItems(
      canvas.ctx,
      project,
      project.pages[0].id,
      new Map(),
      contextFor(project),
      { min: { x: -Infinity, y: -Infinity }, max: { x: Infinity, y: Infinity } },
      false,
    );
    expect(canvas.fills).toHaveLength(0);
    const renderer = await makeRenderer();
    const bytes = await exportProjectPdf(project, renderer, {
      pages: [1],
      layerIds: project.layers.map((layer) => layer.id),
      includeLabels: false,
      includeCalibration: false,
      includeLegend: false,
    });
    const content = await pdfContentText(bytes);
    expect(content).not.toMatch(/Infinity|NaN/);
    expect(content).not.toContain("cm");
    expect(new TextDecoder("latin1").decode(bytes)).not.toContain("/Subtype /Image");
  });
});

describe("SVG thumbnails and sanitized cache", () => {
  it("generates previews from sanitized artwork, never raw source markup, and caches lazily", async () => {
    const artwork = artworkFromSource();
    const resource: ContentResource = {
      sha256: "a".repeat(64),
      kind: "svg",
      mime: "image/svg+xml",
      name: "Sign.svg",
      width: 20,
      height: 10,
      byteSize: canonicalJson(artwork).length,
      svg: artwork,
    };
    const dataUrl = await generateSvgThumbnail(resource);
    expect(dataUrl?.startsWith("data:image/")).toBe(true);
    const contextSpy = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    const fallbackUrl = await generateSvgThumbnail(resource);
    contextSpy.mockRestore();
    expect(fallbackUrl?.startsWith("data:image/svg+xml;charset=utf-8,")).toBe(true);
    const decoded = decodeURIComponent(fallbackUrl!.split(",")[1]);
    expect(decoded).toContain("<rect");
    expect(decoded).toContain("<circle");
    expect(decoded).not.toContain("<script");
    expect(decoded).not.toContain("metadata");
    expect(decoded).not.toContain("<svg><svg");
    expect(await generateSvgThumbnail({ ...resource, svg: undefined })).toBeNull();

    const records = new Map<string, ThumbnailRecord>();
    const cache: ThumbnailCachePort = {
      get: async (hash) => records.get(hash) ?? null,
      put: async (record) => {
        records.set(record.assetHash, record);
        return { ok: true };
      },
      list: async () => [...records.values()],
      remove: async (hashes) => {
        for (const hash of hashes) records.delete(hash);
        return { ok: true };
      },
    };
    const generate = vi.fn(async () => "data:image/png;base64,AAAA");
    const first = await cachedSvgThumbnail(resource, {
      cache,
      generate,
      now: () => NOW,
    });
    expect(first).toBe("data:image/png;base64,AAAA");
    expect(records.size).toBe(1);
    const hit = await cachedSvgThumbnail(resource, { cache, generate });
    expect(hit).toBe("data:image/png;base64,AAAA");
    expect(generate).toHaveBeenCalledTimes(1);
  });
});
