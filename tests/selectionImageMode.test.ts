// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { setSelectionImageMode } from "../src/app/selectionActions";
import {
  addItem,
  createProject,
  defaultDocument,
  findItem,
  layersForKind,
} from "../src/model/layers";
import type { ImageAsset, MarkupItem, Project } from "../src/model/types";
import { store } from "../src/state/store";
import { pageIdFor, withTestPageIds } from "./helpers/pages";

const NOW = "2026-01-01T00:00:00.000Z";

function makeProject(): Project {
  return withTestPageIds(createProject(defaultDocument("Plan.pdf", 1)));
}

function svgAsset(id = "asset_svg"): ImageAsset {
  return {
    id,
    name: "Sign.svg",
    kind: "svg",
    mime: "image/svg+xml",
    width: 24,
    height: 24,
    byteSize: 0,
    data: "",
  };
}

function rasterAsset(id = "asset_png"): ImageAsset {
  return {
    id,
    name: "Decal.png",
    kind: "png",
    mime: "image/png",
    width: 2,
    height: 2,
    byteSize: 4,
    data: "data:image/png;base64,AAAA",
  };
}

function imageItem(id: string, assetId: string, mode: "background" | "annotation"): MarkupItem {
  return {
    id,
    pageId: pageIdFor(1),
    kind: "image",
    points: [
      { x: 10, y: 10 },
      { x: 110, y: 80 },
    ],
    color: "#7aa2f7",
    strokeWidth: 1,
    image: { assetId, mode },
    visible: true,
    locked: false,
    createdAt: NOW,
    updatedAt: NOW,
  };
}

beforeEach(() => {
  document.body.replaceChildren();
  store.closeProject();
});

afterEach(() => {
  store.closeProject();
  document.body.replaceChildren();
});

describe("selection image mode respects SVG annotation-only items", () => {
  it("does not change an SVG item and creates no undo step or toast", () => {
    const project = makeProject();
    project.assets.asset_svg = svgAsset();
    const layer = layersForKind(project, "draw")[0];
    const svg = imageItem("img_svg", "asset_svg", "annotation");
    addItem(project, layer.id, svg);
    store.setProject(project, null);
    store.clearHistory();
    store.setSelection({ layerId: layer.id, itemId: svg.id });
    const revision = store.revision;
    const updatedAt = svg.updatedAt;

    setSelectionImageMode("background");

    expect(svg.image).toEqual({ assetId: "asset_svg", mode: "annotation" });
    expect(svg.updatedAt).toBe(updatedAt);
    expect(store.revision).toBe(revision);
    expect(store.canUndo).toBe(false);
    expect(store.dirty).toBe(false);
    expect(document.querySelector(".toast")).toBeNull();

    // A hand-edited background SVG is skipped without rewriting data.
    svg.image = { assetId: "asset_svg", mode: "background" };
    setSelectionImageMode("annotation");
    expect(svg.image).toEqual({ assetId: "asset_svg", mode: "background" });
    expect(store.revision).toBe(revision);
    expect(store.canUndo).toBe(false);
    expect(document.querySelector(".toast")).toBeNull();
  });

  it("changes raster items in a mixed selection in one undo step and leaves SVG untouched", () => {
    const project = makeProject();
    project.assets.asset_svg = svgAsset();
    project.assets.asset_png = rasterAsset();
    const layer = layersForKind(project, "draw")[0];
    const svg = imageItem("img_svg", "asset_svg", "annotation");
    const raster = imageItem("img_png", "asset_png", "background");
    addItem(project, layer.id, svg);
    addItem(project, layer.id, raster);
    store.setProject(project, null);
    store.clearHistory();
    store.setSelectionMany([
      { layerId: layer.id, itemId: svg.id },
      { layerId: layer.id, itemId: raster.id },
    ]);

    setSelectionImageMode("annotation");
    expect(findItem(store.project!, "img_png")?.item.image).toEqual({
      assetId: "asset_png",
      mode: "annotation",
    });
    expect(findItem(store.project!, "img_svg")?.item.image).toEqual({
      assetId: "asset_svg",
      mode: "annotation",
    });
    expect(store.canUndo).toBe(true);
    store.undo();
    expect(findItem(store.project!, "img_png")?.item.image).toEqual({
      assetId: "asset_png",
      mode: "background",
    });
    expect(findItem(store.project!, "img_svg")?.item.image).toEqual({
      assetId: "asset_svg",
      mode: "annotation",
    });
    store.redo();
    expect(findItem(store.project!, "img_png")?.item.image).toEqual({
      assetId: "asset_png",
      mode: "annotation",
    });
  });

  it("keeps the normal raster-only background/annotation toggle and undo behavior", () => {
    const project = makeProject();
    project.assets.asset_png = rasterAsset();
    const layer = layersForKind(project, "draw")[0];
    const raster = imageItem("img_png", "asset_png", "background");
    addItem(project, layer.id, raster);
    store.setProject(project, null);
    store.clearHistory();
    store.setSelection({ layerId: layer.id, itemId: raster.id });

    setSelectionImageMode("annotation");
    expect(findItem(store.project!, "img_png")?.item.image?.mode).toBe("annotation");
    expect(store.canUndo).toBe(true);
    store.undo();
    expect(findItem(store.project!, "img_png")?.item.image?.mode).toBe("background");
    store.redo();
    setSelectionImageMode("background");
    expect(findItem(store.project!, "img_png")?.item.image?.mode).toBe("background");
  });
});
