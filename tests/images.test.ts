import { describe, expect, it } from "vitest";
import {
  createImageItem,
  effectiveImageMode,
  imageAssetIsSvg,
  imageModeOf,
  imageOpacity,
  initialImageSize,
  naturalImageSize,
} from "../src/model/images";
import { hitTest } from "../src/model/hitTest";
import { createProject, defaultDocument, layerKindForItem } from "../src/model/layers";
import type { ImageAsset, MarkupItem } from "../src/model/types";
import { pageIdFor, withTestPageIds } from "./helpers/pages";

const asset: ImageAsset = {
  id: "img_a",
  name: "Detail.png",
  mime: "image/png",
  width: 800,
  height: 400,
  byteSize: 1200,
  data: "data:image/png;base64,iVBORw0KGgo=",
};

function project() {
  return withTestPageIds(createProject(defaultDocument("Plan.pdf", 1)));
}

describe("images", () => {
  it("maps natural pixels to PDF points at 96 DPI", () => {
    expect(naturalImageSize(asset)).toEqual({ width: 600, height: 300 });
  });

  it("fits large images inside the page and keeps small images natural", () => {
    expect(initialImageSize(asset, { width: 400, height: 300 })).toEqual({
      width: 400,
      height: 200,
    });
    expect(initialImageSize(asset, { width: 1000, height: 800 })).toEqual({
      width: 600,
      height: 300,
    });
    const tall: ImageAsset = { ...asset, id: "img_tall", width: 200, height: 2000 };
    expect(initialImageSize(tall, { width: 800, height: 600 })).toEqual({
      width: 60,
      height: 600,
    });
  });

  it("creates a centered background image item with two opposite corners", () => {
    const item = createImageItem(asset, pageIdFor(1), { width: 400, height: 300 });
    expect(item.kind).toBe("image");
    expect(item.image).toEqual({ assetId: "img_a", mode: "background" });
    expect(item.label).toBe("Detail.png");
    expect(item.points).toEqual([
      { x: 0, y: 50 },
      { x: 400, y: 250 },
    ]);
    expect(imageModeOf(item)).toBe("background");
    expect(imageOpacity(item)).toBe(1);
    expect(layerKindForItem(item.kind)).toBe("draw");
  });

  it("forces SVG assets to annotation mode even when a file stores background", () => {
    const projectValue = project();
    projectValue.assets.img_svg = {
      id: "img_svg",
      name: "Sign.svg",
      kind: "svg",
      mime: "image/svg+xml",
      width: 24,
      height: 24,
      byteSize: 0,
      data: "",
    };
    const item = createImageItem(asset, pageIdFor(1), { width: 400, height: 300 });
    expect(effectiveImageMode(projectValue, item)).toBe("background");
    item.image = { assetId: "img_svg", mode: "background" };
    expect(imageAssetIsSvg(projectValue, item)).toBe(true);
    expect(imageModeOf(item)).toBe("background");
    expect(effectiveImageMode(projectValue, item)).toBe("annotation");
    item.image = { assetId: "img_svg", mode: "annotation" };
    expect(effectiveImageMode(projectValue, item)).toBe("annotation");
  });

  it("clamps an oversized image center to the page", () => {
    const item = createImageItem(asset, pageIdFor(1), { width: 400, height: 300 }, "annotation", {
      x: 9999,
      y: -50,
    });
    expect(item.points[0].x).toBe(0);
    expect(item.points[1].x).toBe(400);
    expect(item.points[0].y).toBe(0);
    expect(imageModeOf(item)).toBe("annotation");
  });

  it("hit-tests the whole image surface and respects hidden items", () => {
    const projectValue = project();
    const draw = projectValue.layers.find((layer) => layer.kind === "draw")!;
    const item = createImageItem(asset, pageIdFor(1), { width: 400, height: 300 });
    draw.items.push(item);

    expect(hitTest(projectValue, pageIdFor(1), { x: 200, y: 150 }, 4)?.item.id).toBe(item.id);
    item.visible = false;
    expect(hitTest(projectValue, pageIdFor(1), { x: 200, y: 150 }, 4)).toBeNull();
  });

  it("lets an unfilled rectangle pass clicks through to a background image", () => {
    const projectValue = project();
    const draw = projectValue.layers.find((layer) => layer.kind === "draw")!;
    const rect: MarkupItem = {
      id: "item_over_image",
      pageId: pageIdFor(1),
      kind: "rect",
      points: [
        { x: 0, y: 50 },
        { x: 400, y: 250 },
      ],
      color: "#4cc9f0",
      strokeWidth: 2,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    };
    const image = createImageItem(asset, pageIdFor(1), { width: 400, height: 300 });
    draw.items.push(rect, image);

    expect(hitTest(projectValue, pageIdFor(1), { x: 200, y: 150 }, 4)?.item.id).toBe(image.id);

    rect.fillColor = "#4cc9f0";
    rect.opacity = 0.2;
    expect(hitTest(projectValue, pageIdFor(1), { x: 200, y: 150 }, 4)?.item.id).toBe(rect.id);
  });
});
