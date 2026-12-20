// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { createProject, defaultDocument, layersForKind } from "../src/model/layers";
import { buildSvgScene } from "../src/model/svgScene";
import { svgArtworkToDataUrl, svgArtworkToSvgText } from "../src/model/svgMarkup";
import { sanitizeSvgText } from "../src/model/svgSanitize";
import type { SvgArtwork } from "../src/model/svgArtwork";
import { drawVisibleItems } from "../src/canvas/items/visible";
import type { ItemRenderContext } from "../src/canvas/items/context";
import type { ContentResource, ImageAsset, Project } from "../src/model/types";
import { contentResourceFromSvg, generateSvgThumbnail } from "../src/features/toolChest";
import { store } from "../src/state/store";
import { withTestPageIds } from "./helpers/pages";

const NOW = "2026-01-01T00:00:00.000Z";

// Mirrors the ISO 7010 P003 shape: an authored white background, an
// omitted-fill flame path, an explicit currentColor path and an authored red
// ring. The omitted-fill path must render black, not the item colour.
const ISO_SOURCE = `<svg xmlns="http://www.w3.org/2000/svg" width="265" height="265" fill-rule="evenodd">
  <path d="M10 10h40v40H10z" fill="#fff"/>
  <path d="M70 10h40v40H70z"/>
  <path d="M130 10h40v40h-40z" fill="currentColor"/>
  <path d="M190 10h40v40h-40z" fill="#b71f2e"/>
</svg>`;

const EXPECTED_FILLS = [
  "rgb(255, 255, 255)",
  "rgb(0, 0, 0)",
  "rgb(122, 162, 247)",
  "rgb(183, 31, 46)",
];

function isoArtwork(): SvgArtwork {
  const result = sanitizeSvgText(ISO_SOURCE);
  if (!result.ok) throw new Error(`${result.code} ${result.detail ?? ""}`);
  return result.artwork;
}

function fakeContext() {
  const stack: Array<{ globalAlpha: number }> = [];
  const state = { globalAlpha: 1 };
  const fills: Array<{ alpha: number; color: string; rule?: string }> = [];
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
    transform: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    bezierCurveTo: vi.fn(),
    closePath: vi.fn(),
    fill: vi.fn((rule?: string) => {
      fills.push({
        alpha: state.globalAlpha,
        color: String(ctx.fillStyle),
        ...(rule ? { rule } : {}),
      });
    }),
    stroke: vi.fn(),
    setLineDash: vi.fn(),
    strokeStyle: "",
    fillStyle: "",
    lineWidth: 1,
    lineCap: "butt",
    lineJoin: "miter",
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, fills };
}

function makeProject(): Project {
  return withTestPageIds(createProject(defaultDocument("Plan.pdf", 1)));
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

afterEach(() => {
  store.closeProject();
  vi.restoreAllMocks();
});

describe("normalized SVG default fill", () => {
  it("resolves omitted fill to black while currentColor and explicit fills stay honored", () => {
    const artwork = isoArtwork();
    const scene = buildSvgScene(artwork, { defaultColor: "#7aa2f7" })!;
    expect(scene.leaves).toHaveLength(4);
    expect(scene.leaves[0].fill).toEqual({ r: 1, g: 1, b: 1 });
    expect(scene.leaves[1].fill).toEqual({ r: 0, g: 0, b: 0 });
    expect(scene.leaves[2].fill?.r).toBeCloseTo(122 / 255);
    expect(scene.leaves[2].fill?.g).toBeCloseTo(162 / 255);
    expect(scene.leaves[2].fill?.b).toBeCloseTo(247 / 255);
    expect(scene.leaves[3].fill?.r).toBeCloseTo(183 / 255);
    expect(scene.leaves[3].fill?.g).toBeCloseTo(31 / 255);
    expect(scene.leaves[3].fill?.b).toBeCloseTo(46 / 255);
    expect(scene.leaves.every((leaf) => leaf.stroke === null)).toBe(true);
  });

  it("serializes omitted fills with a black root fill and currentColor with the item color", () => {
    const artwork = isoArtwork();
    const text = svgArtworkToSvgText(artwork, { defaultColor: "#7aa2f7" });
    expect(text).toContain('fill="#000000"');
    expect(text).toContain('color="#7aa2f7"');
    expect(text).not.toContain('fill="#7aa2f7"');
    expect(text).toContain('fill="currentColor"');
    expect(text).toContain('fill="#b71f2e"');
    const dataUrl = svgArtworkToDataUrl(artwork, { defaultColor: "#7aa2f7" })!;
    expect(decodeURIComponent(dataUrl.split(",")[1])).toBe(text);
  });

  it("renders a thumbnail with omitted fill black and currentColor as the preview color", async () => {
    const artwork = isoArtwork();
    const resource: ContentResource = {
      sha256: "a".repeat(64),
      kind: "svg",
      mime: "image/svg+xml",
      name: "ISO_7010_P003.svg",
      width: artwork.viewBox.width,
      height: artwork.viewBox.height,
      byteSize: 128,
      svg: artwork,
    };
    const fake = fakeContext();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(fake.ctx);
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(
      "data:image/png;base64,AAAA",
    );
    expect(await generateSvgThumbnail(resource)).toBe("data:image/png;base64,AAAA");
    expect(fake.fills.map((fill) => fill.color)).toEqual(EXPECTED_FILLS);
  });

  it("draws a placed SVG item with omitted fill black on the canvas", async () => {
    const artwork = isoArtwork();
    const resource = await contentResourceFromSvg({
      name: "ISO_7010_P003.svg",
      artwork,
    });
    const project = makeProject();
    const asset: ImageAsset = {
      id: "img_iso",
      name: "ISO_7010_P003.svg",
      kind: "svg",
      mime: "image/svg+xml",
      sha256: resource.sha256,
      width: artwork.viewBox.width,
      height: artwork.viewBox.height,
      byteSize: resource.byteSize,
      data: "",
      svg: artwork,
    };
    project.assets[asset.id] = asset;
    const layer = layersForKind(project, "draw")[0];
    layer.items.push({
      id: "item_iso",
      pageId: project.pages[0].id,
      kind: "image",
      points: [
        { x: 10, y: 10 },
        { x: 110, y: 110 },
      ],
      color: "#7aa2f7",
      strokeWidth: 1,
      opacity: 1,
      rotation: 0,
      image: { assetId: asset.id, mode: "annotation" },
      label: "ISO_7010_P003.svg",
      visible: true,
      locked: false,
      createdAt: NOW,
      updatedAt: NOW,
    });
    store.setProject(project, null);
    const fake = fakeContext();
    drawVisibleItems(
      fake.ctx,
      project,
      project.pages[0].id,
      new Map(),
      contextFor(project),
      { min: { x: -1000, y: -1000 }, max: { x: 1000, y: 1000 } },
      false,
    );
    expect(fake.fills.map((fill) => fill.color)).toEqual(EXPECTED_FILLS);
  });
});
