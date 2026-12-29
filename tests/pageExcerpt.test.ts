import { describe, expect, it } from "vitest";
import { MANUAL_SCALE_POINTS_PER_METER } from "../src/model/calibration";
import {
  CROP_HANDLES,
  clampCrop,
  cropHandlePoint,
  largestCenteredCrop,
  moveCrop,
  refitCropAspect,
  resizeCropByStep,
  resizeCropToPointer,
  type CropRect,
} from "../src/features/pageExcerpt/model/crop";
import {
  excerptDocumentName,
  excerptFileName,
  safeExcerptFileBase,
  sourceStem,
} from "../src/features/pageExcerpt/model/document";
import {
  EXCERPT_ORIENTATIONS,
  EXCERPT_PAPERS,
  MM_TO_PT,
  defaultOrientationFor,
  paperAspect,
  paperSizePt,
} from "../src/features/pageExcerpt/model/paper";
import { deriveExcerptScale } from "../src/features/pageExcerpt/model/scale";
import {
  fitView,
  panView,
  pinchView,
  sourceToStage,
  stageToSource,
  zoomViewAt,
} from "../src/features/pageExcerpt/model/view";

describe("page excerpt paper and crop model", () => {
  it("defines A4/A3/A2 portrait and landscape sizes and default orientation", () => {
    for (const [paper, short, long] of [
      ["A4", 210, 297],
      ["A3", 297, 420],
      ["A2", 420, 594],
    ] as const) {
      const portrait = paperSizePt(paper, "portrait");
      const landscape = paperSizePt(paper, "landscape");
      expect(portrait.width).toBeCloseTo(short * MM_TO_PT, 6);
      expect(portrait.height).toBeCloseTo(long * MM_TO_PT, 6);
      expect(landscape.width).toBeCloseTo(long * MM_TO_PT, 6);
      expect(landscape.height).toBeCloseTo(short * MM_TO_PT, 6);
      expect(paperAspect(paper, "landscape")).toBeCloseTo(long / short, 6);
      expect(paperAspect(paper, "portrait")).toBeCloseTo(short / long, 6);
    }
    expect(EXCERPT_PAPERS).toEqual(["A4", "A3", "A2"]);
    expect(EXCERPT_ORIENTATIONS).toEqual(["portrait", "landscape"]);
    expect(defaultOrientationFor(1200, 800)).toBe("landscape");
    expect(defaultOrientationFor(800, 1200)).toBe("portrait");
  });

  it("keeps the crop inside the source and locks its aspect ratio", () => {
    const aspect = paperAspect("A4", "landscape");
    const initial = largestCenteredCrop(1000, 700, aspect);
    expect(initial.height).toBeCloseTo(700, 6);
    expect(initial.width / initial.height).toBeCloseTo(aspect, 6);
    expect(initial.x).toBeCloseTo((1000 - initial.width) / 2, 6);
    expect(initial.y).toBe(0);

    const clamped = clampCrop({ x: -50, y: 690, width: 2000, height: 100 }, 1000, 700, aspect);
    expect(clamped.x).toBeGreaterThanOrEqual(0);
    expect(clamped.y).toBeGreaterThanOrEqual(0);
    expect(clamped.x + clamped.width).toBeLessThanOrEqual(1000 + 1e-9);
    expect(clamped.y + clamped.height).toBeLessThanOrEqual(700 + 1e-9);
    expect(clamped.width / clamped.height).toBeCloseTo(aspect, 6);

    const refit = refitCropAspect(
      { x: 100, y: 100, width: 300, height: 300 },
      1000,
      700,
      paperAspect("A3", "portrait"),
    );
    expect(refit.width / refit.height).toBeCloseTo(paperAspect("A3", "portrait"), 6);
    expect(refit.x + refit.width / 2).toBeCloseTo(250, 6);
    expect(refit.y + refit.height / 2).toBeCloseTo(250, 6);

    const moved = moveCrop({ x: 10, y: 10, width: 200, height: 100 }, -500, 1000, 1000, 700);
    expect(moved).toEqual({ x: 0, y: 600, width: 200, height: 100 });
  });

  it("resizes from a corner around the opposite anchor with the locked aspect", () => {
    const aspect = paperAspect("A4", "portrait");
    const start: CropRect = largestCenteredCrop(1000, 800, aspect);
    for (const handle of CROP_HANDLES) {
      const anchor = cropHandlePoint(start, handle);
      const before = cropHandlePoint(start, handle);
      const resized = resizeCropToPointer(
        start,
        handle,
        before.x + (handle === "nw" || handle === "sw" ? -20 : 20),
        before.y + (handle === "nw" || handle === "ne" ? -20 : 20),
        1000,
        800,
        aspect,
      );
      expect(resized.width / resized.height).toBeCloseTo(aspect, 6);
      expect(resized.width).toBeGreaterThanOrEqual(16);
      expect(resized.x).toBeGreaterThanOrEqual(0);
      expect(resized.y).toBeGreaterThanOrEqual(0);
      expect(resized.x + resized.width).toBeLessThanOrEqual(1000 + 1e-9);
      expect(resized.y + resized.height).toBeLessThanOrEqual(800 + 1e-9);
      const opposite =
        handle === "nw" ? "se" : handle === "ne" ? "sw" : handle === "sw" ? "ne" : "nw";
      const anchorBefore = cropHandlePoint(start, opposite);
      const anchorAfter = cropHandlePoint(resized, opposite);
      expect(anchorAfter.x).toBeCloseTo(anchorBefore.x, 6);
      expect(anchorAfter.y).toBeCloseTo(anchorBefore.y, 6);
      expect(anchor).toBeDefined();
    }
    const inner: CropRect = { x: 200, y: 150, width: 200, height: 200 / aspect };
    const stepped = resizeCropByStep(inner, "se", 12, 8, 1000, 800, aspect, 16);
    expect(stepped.width / stepped.height).toBeCloseTo(aspect, 6);
    expect(stepped.width).toBeGreaterThan(inner.width);
    const shrunk = resizeCropToPointer(start, "se", 0, 0, 1000, 800, aspect, 16);
    expect(shrunk.width).toBeGreaterThanOrEqual(16);
    expect(shrunk.width / shrunk.height).toBeCloseTo(aspect, 6);
  });

  it("fits, pans, zooms around the pointer and pinches within the source", () => {
    const view = fitView(1200, 800, 900, 560);
    expect(view.panX).toBe(0);
    expect(view.panY).toBe(0);
    expect(view.zoom).toBeGreaterThan(0);
    const source = { x: 300, y: 200 };
    const stage = sourceToStage(source, 1200, 800, 900, 560, view);
    const back = stageToSource(stage, 1200, 800, 900, 560, view);
    expect(back.x).toBeCloseTo(source.x, 6);
    expect(back.y).toBeCloseTo(source.y, 6);

    const panned = panView(view, 40, -25);
    expect(panned.panX).toBe(40);
    expect(panned.panY).toBe(-25);
    expect(sourceToStage(source, 1200, 800, 900, 560, panned).x).toBeCloseTo(stage.x + 40, 6);

    const pointer = { x: 600, y: 300 };
    const anchorSource = stageToSource(pointer, 1200, 800, 900, 560, view);
    const zoomed = zoomViewAt(view, 1200, 800, 900, 560, pointer, 2);
    const anchorAfter = stageToSource(pointer, 1200, 800, 900, 560, zoomed);
    expect(anchorAfter.x).toBeCloseTo(anchorSource.x, 6);
    expect(anchorAfter.y).toBeCloseTo(anchorSource.y, 6);
    expect(zoomed.zoom).toBeGreaterThan(view.zoom);

    const pinchStart = stageToSource(pointer, 1200, 800, 900, 560, view);
    const pinched = pinchView(view, pinchStart, { x: 640, y: 320 }, 1.5, 1200, 800, 900, 560);
    const pinchedSource = stageToSource({ x: 640, y: 320 }, 1200, 800, 900, 560, pinched);
    expect(pinchedSource.x).toBeCloseTo(pinchStart.x, 6);
    expect(pinchedSource.y).toBeCloseTo(pinchStart.y, 6);
    expect(pinched.zoom).toBeCloseTo(view.zoom * 1.5, 6);
    expect(zoomViewAt(view, 1200, 800, 900, 560, pointer, 0)).toBe(view);
  });

  it("derives the new page scale only when the source is calibrated", () => {
    expect(deriveExcerptScale(undefined, 300, 600)).toBeNull();
    expect(deriveExcerptScale(0, 300, 600)).toBeNull();
    expect(deriveExcerptScale(30, 0, 600)).toBeNull();

    const sourcePpm = MANUAL_SCALE_POINTS_PER_METER / 100;
    const same = deriveExcerptScale(sourcePpm, 600, 600);
    expect(same?.pointsPerMeter).toBeCloseTo(sourcePpm, 9);
    expect(same?.ratio).toBeCloseTo(100, 9);

    const enlarged = deriveExcerptScale(sourcePpm, 300, 600);
    expect(enlarged?.pointsPerMeter).toBeCloseTo(sourcePpm * 2, 9);
    expect(enlarged?.ratio).toBeCloseTo(50, 9);

    const reduced = deriveExcerptScale(sourcePpm, 1200, 600);
    expect(reduced?.ratio).toBeCloseTo(200, 9);
  });

  it("names derived documents and sanitizes managed-copy file names", () => {
    expect(sourceStem("C:\\Plans\\Floor  Plan.TIF")).toBe("Floor Plan");
    expect(sourceStem("folder/Plan.pdf")).toBe("Plan");
    expect(excerptDocumentName("folder/Plan.pdf", "A3")).toBe("Plan – A3.pdf");
    expect(safeExcerptFileBase("Plan – A3.pdf")).toBe("Plan – A3");
    expect(safeExcerptFileBase("../../etc/passwd.pdf")).toBe("passwd");
    expect(safeExcerptFileBase("CON.pdf")).toBe("_CON");
    expect(safeExcerptFileBase("bad<>|?*.pdf")).toBe("bad_____");
    expect(safeExcerptFileBase("")).toBe("Excerpt");
    expect([...safeExcerptFileBase(`${"x".repeat(120)}.pdf`)]).toHaveLength(80);
    const hash = "abcdef0123456789".padEnd(64, "a");
    expect(excerptFileName("Plan – A3.pdf", hash)).toBe("Plan – A3-abcdef01.pdf");
    expect(excerptFileName("Plan.pdf", "not-a-hash")).toBe("Plan-00000000.pdf");
  });
});
