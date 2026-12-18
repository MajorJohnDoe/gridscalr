// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { PDFArray, PDFDocument, PDFRawStream, decodePDFRawStream } from "pdf-lib";
import { canonicalJson } from "../src/model/assets";
import { createProject, defaultDocument, layersForKind } from "../src/model/layers";
import { measureSvgElements, type SvgArtwork } from "../src/model/svgArtwork";
import { buildSvgScene } from "../src/model/svgScene";
import { svgArtworkToDataUrl, svgArtworkToSvgText } from "../src/model/svgMarkup";
import { validateSvgArtwork } from "../src/model/svgArtworkValidation";
import { sanitizeSvgText } from "../src/model/svgSanitize";
import { drawSvgScene } from "../src/canvas/items/svgArtwork";
import { drawSvgGhostDraft } from "../src/canvas/svgGhostDraft";
import { exportProjectPdf } from "../src/pdf/pdfExport";
import type { PdfRenderer } from "../src/pdf/pdfRenderer";
import type { ImageAsset, MarkupItem, Project } from "../src/model/types";
import { generateSvgThumbnail } from "../src/features/toolChest";
import { withTestPageIds } from "./helpers/pages";

const NOW = "2026-01-01T00:00:00.000Z";
const CLIP_SOURCE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <defs>
    <clipPath id="round" clipPathUnits="userSpaceOnUse">
      <path d="M 0 0 H 40 V 40 H 0 Z M 10 10 H 30 V 30 H 10 Z" clip-rule="evenodd"/>
    </clipPath>
    <clipPath id="second"><rect x="5" y="5" width="80" height="80"/></clipPath>
  </defs>
  <g clip-path="url(#round)" transform="translate(10 20)">
    <rect x="0" y="0" width="50" height="50" fill="#ff0000" stroke="#00ff00" stroke-width="2" clip-path="url(#second)"/>
  </g>
</svg>`;

function clippedArtwork(): SvgArtwork {
  const result = sanitizeSvgText(CLIP_SOURCE);
  if (!result.ok) throw new Error(`${result.code} ${result.detail ?? ""}`);
  expect(validateSvgArtwork(result.artwork)).toEqual([]);
  return result.artwork;
}

function fakeContext() {
  const stack: Array<{ globalAlpha: number }> = [];
  const state = { globalAlpha: 1 };
  const calls: string[] = [];
  const clipRules: string[] = [];
  const transforms: number[][] = [];
  const fills: Array<{ alpha: number; color: string; rule?: string }> = [];
  const strokes: Array<{ alpha: number; color: string; width: number }> = [];
  const ctx = {
    get globalAlpha() {
      return state.globalAlpha;
    },
    set globalAlpha(value: number) {
      state.globalAlpha = value;
    },
    save: vi.fn(() => {
      stack.push({ ...state });
      calls.push("save");
    }),
    restore: vi.fn(() => {
      const previous = stack.pop();
      if (previous) state.globalAlpha = previous.globalAlpha;
      calls.push("restore");
    }),
    transform: vi.fn((...values: number[]) => {
      transforms.push(values);
      calls.push("transform");
    }),
    beginPath: vi.fn(() => calls.push("beginPath")),
    moveTo: vi.fn(() => calls.push("moveTo")),
    lineTo: vi.fn(() => calls.push("lineTo")),
    quadraticCurveTo: vi.fn(() => calls.push("quadraticCurveTo")),
    bezierCurveTo: vi.fn(() => calls.push("bezierCurveTo")),
    closePath: vi.fn(() => calls.push("closePath")),
    clip: vi.fn((rule?: string) => {
      clipRules.push(rule ?? "nonzero");
      calls.push("clip");
    }),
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
      });
    }),
    setLineDash: vi.fn(),
    strokeRect: vi.fn(() => calls.push("strokeRect")),
    fillRect: vi.fn(() => calls.push("fillRect")),
    drawImage: vi.fn(() => calls.push("drawImage")),
    strokeStyle: "",
    fillStyle: "",
    lineWidth: 1,
    lineCap: "butt",
    lineJoin: "miter",
  };
  return {
    ctx: ctx as unknown as CanvasRenderingContext2D,
    raw: ctx,
    calls,
    clipRules,
    transforms,
    fills,
    strokes,
    stack,
  };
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

function makeProject(): Project {
  return withTestPageIds(createProject(defaultDocument("Plan.pdf", 1)));
}

function addProjectSvg(project: Project, artwork: SvgArtwork) {
  const asset: ImageAsset = {
    id: "img_svg",
    name: "Clip.svg",
    kind: "svg",
    mime: "image/svg+xml",
    sha256: "a".repeat(64),
    width: 100,
    height: 100,
    byteSize: canonicalJson(artwork).length,
    data: "",
    svg: artwork,
  };
  project.assets[asset.id] = asset;
  const layer = layersForKind(project, "draw")[0];
  const item: MarkupItem = {
    id: "item_svg",
    pageId: project.pages[0].id,
    kind: "image",
    points: [
      { x: 0, y: 0 },
      { x: 200, y: 200 },
    ],
    color: "#7aa2f7",
    strokeWidth: 1,
    opacity: 1,
    rotation: 0,
    image: { assetId: "img_svg", mode: "annotation" },
    label: "Clip.svg",
    visible: true,
    locked: false,
    createdAt: NOW,
    updatedAt: NOW,
  };
  layer.items.push(item);
  return { asset, layer, item };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("shared SVG clip scene", () => {
  it("resolves nested clip references, transforms and fill rules in destination space", () => {
    const artwork = clippedArtwork();
    const scene = buildSvgScene(artwork, { matrix: [1, 0, 0, 1, 0, 0] })!;
    expect(scene.leaves).toHaveLength(1);
    const [leaf] = scene.leaves;
    expect(leaf.clips.map((clip) => clip.fillRule)).toEqual(["evenodd", "nonzero"]);
    // Parent group translate(10 20) applies to the group clip and to the
    // child's own clip definition; internal transforms are already baked.
    expect(leaf.clips[0].commands[0]).toEqual({ op: "M", points: [{ x: 10, y: 20 }] });
    expect(leaf.clips[1].commands[0]).toEqual({ op: "M", points: [{ x: 15, y: 25 }] });

    const scaled = buildSvgScene(artwork, { matrix: [2, 0, 0, 2, 5, 7] })!;
    expect(scaled.leaves[0].clips[0].commands[0]).toEqual({
      op: "M",
      points: [{ x: 25, y: 47 }],
    });
  });

  it("handles root-level clip references and empty clip definitions as draw-nothing", () => {
    const empty = sanitizeSvgText(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><defs><clipPath id="c"/></defs><g clip-path="url(#c)"><rect width="5" height="5"/></g></svg>`,
    );
    if (!empty.ok) throw new Error(empty.code);
    expect(buildSvgScene(empty.artwork)?.leaves ?? []).toEqual([]);

    const root = sanitizeSvgText(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" clip-path="url(#root)"><defs><clipPath id="root"><rect x="0" y="0" width="4" height="4"/></clipPath></defs><rect width="8" height="8"/></svg>`,
    );
    if (!root.ok) throw new Error(root.code);
    const scene = buildSvgScene(root.artwork, { matrix: [2, 0, 0, 2, 0, 0] })!;
    expect(scene.leaves).toHaveLength(1);
    expect(scene.leaves[0].clips).toHaveLength(1);
    expect(scene.leaves[0].clips[0].commands[0]).toEqual({
      op: "M",
      points: [{ x: 0, y: 0 }],
    });
    expect(scene.leaves[0].clips[0].commands[1]).toEqual({
      op: "L",
      points: [{ x: 8, y: 0 }],
    });
  });

  it("draws balanced canvas clips before the leaf matrix and matches ghost/thumbnail rendering", async () => {
    const artwork = clippedArtwork();
    const scene = buildSvgScene(artwork)!;
    const fake = fakeContext();
    drawSvgScene(fake.ctx, scene);
    expect(fake.clipRules).toEqual(["evenodd", "nonzero"]);
    expect(fake.calls.filter((call) => call === "save")).toHaveLength(1);
    expect(fake.calls.filter((call) => call === "restore")).toHaveLength(1);
    expect(fake.calls.indexOf("clip")).toBeLessThan(fake.calls.indexOf("transform"));
    expect(fake.calls.indexOf("transform")).toBeLessThan(fake.calls.indexOf("fill"));
    expect(fake.fills[0]).toMatchObject({ color: "rgb(255, 0, 0)", rule: "nonzero" });
    expect(fake.strokes[0]).toMatchObject({ color: "rgb(0, 255, 0)", width: 2 });
    expect(fake.transforms[0]).toEqual([1, 0, 0, 1, 10, 20]);

    const ghost = fakeContext();
    drawSvgGhostDraft(ghost.ctx, {
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 100 },
      ],
      artwork,
      opacity: 1,
      rotation: 0,
      styleColor: "#7aa2f7",
      strokeWidth: 1,
      zoom: 1,
    });
    expect(ghost.clipRules).toEqual(["evenodd", "nonzero"]);
    expect(ghost.fills).toHaveLength(1);
    expect(ghost.stack).toHaveLength(0);

    const thumb = fakeContext();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      thumb.ctx as unknown as CanvasRenderingContext2D,
    );
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(
      "data:image/png;base64,AAAA",
    );
    const resource = {
      sha256: "a".repeat(64),
      kind: "svg" as const,
      mime: "image/svg+xml" as const,
      name: "Clip.svg",
      width: 100,
      height: 100,
      byteSize: canonicalJson(artwork).length,
      svg: artwork,
    };
    expect(await generateSvgThumbnail(resource)).toBe("data:image/png;base64,AAAA");
    expect(thumb.clipRules).toEqual(["evenodd", "nonzero"]);
  });

  it("serializes normalized clips safely for the no-canvas fallback", () => {
    const artwork = clippedArtwork();
    const text = svgArtworkToSvgText(artwork, { defaultColor: "#112233" });
    expect(text).toContain('<defs><clipPath id="round" clipPathUnits="userSpaceOnUse">');
    expect(text).toContain('clip-rule="evenodd"');
    expect(text).toContain('clip-rule="nonzero"');
    expect(text).toContain('clip-path="url(#round)"');
    expect(text).toContain('clip-path="url(#second)"');
    expect(text).not.toContain("<script");
    expect(svgArtworkToDataUrl(artwork)).toContain("data:image/svg+xml");
  });
});

describe("SVG clip PDF vector parity and invalid clip fallback", () => {
  it("emits true vector clipping operators for clipped SVG items without rasterizing", async () => {
    const project = makeProject();
    addProjectSvg(project, clippedArtwork());
    const renderer = await makeRenderer();
    const bytes = await exportProjectPdf(project, renderer, {
      pages: [1],
      layerIds: project.layers.map((layer) => layer.id),
      includeLabels: false,
      includeCalibration: false,
      includeLegend: false,
    });
    expect(new TextDecoder("latin1").decode(bytes)).not.toContain("/Subtype /Image");
    const content = await pdfContentText(bytes);
    expect(content).toContain("W*");
    expect(content).toMatch(/(?:^|\s)W(?:\s|$)/);
    expect(content).toMatch(/(?:^|\s)n(?:\s|$)/);
    expect(content).toContain("cm");
    expect(content).toContain("rg");
    expect(content).toContain("RG");
    expect(content).not.toContain("Do");
    expect(content).not.toMatch(/Infinity|NaN/);
  });

  it("draws nothing on canvas and PDF when clip data is missing, dangling or invalid", async () => {
    const valid = clippedArtwork();
    const dangling: SvgArtwork = {
      ...valid,
      elements: valid.elements.map((element) => ({
        ...element,
        clipPath: "missing",
      })),
    };
    expect(validateSvgArtwork(dangling)).toContain("invalidSvgClip");
    expect(buildSvgScene(dangling)).toBeNull();

    const project = makeProject();
    addProjectSvg(project, dangling);
    const renderer = await makeRenderer();
    const bytes = await exportProjectPdf(project, renderer, {
      pages: [1],
      layerIds: project.layers.map((layer) => layer.id),
      includeLabels: false,
      includeCalibration: false,
      includeLegend: false,
    });
    expect(await pdfContentText(bytes)).not.toContain("cm");
    expect(new TextDecoder("latin1").decode(bytes)).not.toContain("/Subtype /Image");

    const invalidDuplicate: SvgArtwork = {
      ...valid,
      clips: [valid.clips![0], { ...valid.clips![0] }],
      elementCount: measureSvgElements(valid.elements, [valid.clips![0], valid.clips![0]])
        .elementCount,
    };
    expect(validateSvgArtwork(invalidDuplicate)).toContain("invalidSvgClip");
    expect(buildSvgScene(invalidDuplicate)).toBeNull();
    const fake = fakeContext();
    drawSvgScene(fake.ctx, null);
    expect(fake.fills).toHaveLength(0);
  });
});
