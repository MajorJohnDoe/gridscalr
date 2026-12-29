// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PDFPageProxy } from "pdfjs-dist";
import { t } from "../src/i18n";
import { formatScaleRatio } from "../src/model/units";
import { MANUAL_SCALE_POINTS_PER_METER } from "../src/model/calibration";
import {
  openExcerptCropDialog,
  paperAspect,
  paperSizePt,
  type ExcerptSourcePage,
} from "../src/features/pageExcerpt";
import { button, cleanupL3, expectL3Shell, nextFrame, pressEscape } from "./helpers/dialogL3";

function fakeViewport(width: number, height: number, scale: number) {
  return {
    width: width * scale,
    height: height * scale,
    scale,
    clone(options: { scale?: number } = {}) {
      return fakeViewport(width, height, options.scale ?? scale);
    },
  };
}

function fakePage(width: number, height: number): PDFPageProxy {
  return {
    getViewport(options: { scale?: number } = {}) {
      return fakeViewport(width, height, options.scale ?? 1);
    },
    render() {
      return { promise: Promise.resolve(), cancel: () => undefined };
    },
  } as unknown as PDFPageProxy;
}

function sourcePage(
  id: string,
  width: number,
  height: number,
  options: { label?: string; pointsPerMeter?: number } = {},
): ExcerptSourcePage {
  return {
    id,
    label: options.label ?? id,
    pageNumber: 1,
    loadPage: async () => fakePage(width, height),
    loadBytes: async () => new Uint8Array(),
    pointsPerMeter: options.pointsPerMeter,
  };
}

async function settle(): Promise<void> {
  for (let index = 0; index < 6; index += 1) await Promise.resolve();
  await nextFrame();
}

function mountStageRect(): HTMLElement {
  const root = document.querySelector<HTMLElement>(".page-excerpt-window")!;
  const stage = root.querySelector<HTMLElement>(".excerpt-stage")!;
  stage.getBoundingClientRect = () =>
    ({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      width: 900,
      height: 560,
      right: 900,
      bottom: 560,
      toJSON: () => ({}),
    }) as DOMRect;
  return stage;
}

function px(value: string): number {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

afterEach(() => {
  cleanupL3();
  vi.restoreAllMocks();
});

describe("Skapa från markering crop dialog", () => {
  it("renders the V5 crop shell, defaults orientation from source and shows derived scale", async () => {
    const ratio100 = MANUAL_SCALE_POINTS_PER_METER / 28.3464567;
    const a4 = paperSizePt("A4", "landscape");
    const page = sourcePage("p1", a4.width, a4.height, {
      pointsPerMeter: MANUAL_SCALE_POINTS_PER_METER / 100,
    });
    void openExcerptCropDialog({
      mode: "add",
      sourceName: "Plan.pdf",
      pages: [page],
      initialPageId: "p1",
    });
    const root = expectL3Shell(document.querySelector(".page-excerpt-window"), {
      className: "page-excerpt-window",
      archetype: "a-std-wide",
      footer: 2,
    });
    const stage = mountStageRect();
    const frame = root.querySelector<HTMLElement>(".excerpt-frame")!;
    expect(root.querySelector(".excerpt-page-select")).toBeNull();
    const primary = root.querySelector<HTMLButtonElement>(
      '.dlg-foot button[data-action="create"]',
    )!;
    expect(primary.textContent).toBe(t("pageExcerpt.createPage"));
    expect(primary.disabled).toBe(true);

    await settle();
    expect(document.activeElement).toBe(frame);
    expect(primary.disabled).toBe(false);
    expect(stage.classList.contains("is-ready")).toBe(true);
    expect(root.querySelectorAll(".excerpt-handle")).toHaveLength(4);
    for (const handle of root.querySelectorAll<HTMLButtonElement>(".excerpt-handle")) {
      expect(handle.getAttribute("aria-label")).toBeTruthy();
      expect(handle.type).toBe("button");
    }
    const orientationButtons = [...root.querySelectorAll<HTMLButtonElement>(".d-seg")][1];
    const landscape = [...orientationButtons.querySelectorAll("button")].find(
      (node) => node.textContent === t("pageExcerpt.landscape"),
    )!;
    expect(landscape.getAttribute("aria-pressed")).toBe("true");
    const ratio = px(frame.style.width) / px(frame.style.height);
    expect(ratio).toBeCloseTo(paperAspect("A4", "landscape"), 4);
    const note = root.querySelector<HTMLElement>(".excerpt-scale")!;
    expect(note.textContent).toBe(
      t("pageExcerpt.scaleFollows", { ratio: formatScaleRatio(ratio100) }),
    );
    expect(note.classList.contains("is-warning")).toBe(false);
    expect(stage.querySelector("canvas")).not.toBeNull();
  });

  it("refits the frame for paper, orientation and source page, and moves with keyboard and pointer", async () => {
    const calibrated = sourcePage("p1", 1000, 700, {
      label: t("pageExcerpt.sourcePageOption", { page: 1 }),
      pointsPerMeter: MANUAL_SCALE_POINTS_PER_METER / 100,
    });
    const uncalibrated = sourcePage("p2", 700, 1000, {
      label: t("pageExcerpt.sourcePageOption", { page: 2 }),
    });
    const pending = openExcerptCropDialog({
      mode: "add",
      sourceName: "Plan.pdf",
      pages: [calibrated, uncalibrated],
      initialPageId: "p1",
    });
    const root = expectL3Shell(document.querySelector(".page-excerpt-window"), {
      className: "page-excerpt-window",
      archetype: "a-std-wide",
      footer: 2,
    });
    const stage = mountStageRect();
    await settle();
    const frame = root.querySelector<HTMLElement>(".excerpt-frame")!;
    const select = root.querySelector<HTMLSelectElement>(".excerpt-page-select")!;
    expect([...select.options].map((option) => option.textContent)).toEqual([
      t("pageExcerpt.sourcePageOption", { page: 1 }),
      t("pageExcerpt.sourcePageOption", { page: 2 }),
    ]);

    const beforeLeft = px(frame.style.left);
    frame.focus();
    frame.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }),
    );
    expect(px(frame.style.left)).toBeGreaterThan(beforeLeft);

    const beforeWidth = px(frame.style.width);
    const se = root.querySelector<HTMLButtonElement>(".excerpt-handle.is-se")!;
    se.focus();
    se.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true, cancelable: true }),
    );
    expect(px(frame.style.width)).toBeLessThan(beforeWidth);
    expect(px(frame.style.width) / px(frame.style.height)).toBeCloseTo(
      paperAspect("A4", "landscape"),
      4,
    );

    const leftBeforeDrag = px(frame.style.left);
    const startX = 450;
    const startY = 300;
    frame.dispatchEvent(
      new PointerEvent("pointerdown", {
        pointerId: 1,
        bubbles: true,
        cancelable: true,
        clientX: startX,
        clientY: startY,
      }),
    );
    stage.dispatchEvent(
      new PointerEvent("pointermove", {
        pointerId: 1,
        bubbles: true,
        clientX: startX - 30,
        clientY: startY,
      }),
    );
    stage.dispatchEvent(new PointerEvent("pointerup", { pointerId: 1, bubbles: true }));
    expect(px(frame.style.left)).toBeLessThan(leftBeforeDrag);
    expect(px(frame.style.width) / px(frame.style.height)).toBeCloseTo(
      paperAspect("A4", "landscape"),
      4,
    );

    const canvas = stage.querySelector<HTMLCanvasElement>("canvas")!;
    const widthBeforeZoom = px(canvas.style.width);
    stage.dispatchEvent(
      new WheelEvent("wheel", { deltaY: -120, clientX: 450, clientY: 280, bubbles: true }),
    );
    expect(px(canvas.style.width)).toBeGreaterThan(widthBeforeZoom);
    const zoomIn = button(root, t("pageExcerpt.zoomIn"))!;
    zoomIn.click();
    expect(px(canvas.style.width)).toBeGreaterThan(widthBeforeZoom);
    const fit = button(root, t("pageExcerpt.fit"))!;
    fit.click();
    expect(px(canvas.style.width)).toBeCloseTo(widthBeforeZoom, 0);

    select.value = "p2";
    select.dispatchEvent(new Event("change", { bubbles: true }));
    await settle();
    const orientationGroup = root.querySelectorAll<HTMLElement>(".d-seg")[1];
    const portrait = [...orientationGroup.querySelectorAll("button")].find(
      (node) => node.textContent === t("pageExcerpt.portrait"),
    )!;
    expect(portrait.getAttribute("aria-pressed")).toBe("true");
    const note = root.querySelector<HTMLElement>(".excerpt-scale")!;
    expect(note.textContent).toBe(t("pageExcerpt.notToScale"));
    expect(note.classList.contains("is-warning")).toBe(true);
    expect(px(frame.style.width) / px(frame.style.height)).toBeCloseTo(
      paperAspect("A4", "portrait"),
      4,
    );

    const paperGroup = root.querySelectorAll<HTMLElement>(".d-seg")[0];
    const a3 = [...paperGroup.querySelectorAll("button")].find(
      (node) => node.textContent === "A3",
    )!;
    a3.click();
    expect(px(frame.style.width) / px(frame.style.height)).toBeCloseTo(
      paperAspect("A3", "portrait"),
      4,
    );
    const landscape = [...orientationGroup.querySelectorAll("button")].find(
      (node) => node.textContent === t("pageExcerpt.landscape"),
    )!;
    landscape.click();
    expect(px(frame.style.width) / px(frame.style.height)).toBeCloseTo(
      paperAspect("A3", "landscape"),
      4,
    );
    pressEscape();
    await expect(pending).resolves.toBeNull();
  });

  it("returns the selected crop, paper and orientation and cancels cleanly", async () => {
    const pages = [
      sourcePage("p1", 1000, 700, { label: "Sida 1 · Plan" }),
      sourcePage("p2", 700, 1000, { label: "Sida 2 · Plan" }),
    ];
    const pending = openExcerptCropDialog({
      mode: "new",
      sourceName: "Plan.pdf",
      pages,
      initialPageId: "p2",
    });
    const root = expectL3Shell(document.querySelector(".page-excerpt-window"), {
      className: "page-excerpt-window",
      archetype: "a-std-wide",
      footer: 2,
    });
    mountStageRect();
    await settle();
    const select = root.querySelector<HTMLSelectElement>(".excerpt-page-select")!;
    expect(select.value).toBe("p2");
    const primary = root.querySelector<HTMLButtonElement>(
      '.dlg-foot button[data-action="create"]',
    )!;
    expect(primary.textContent).toBe(t("pageExcerpt.createProject"));
    const paperGroup = root.querySelectorAll<HTMLElement>(".d-seg")[0];
    [...paperGroup.querySelectorAll("button")].find((node) => node.textContent === "A2")!.click();
    const orientationGroup = root.querySelectorAll<HTMLElement>(".d-seg")[1];
    [...orientationGroup.querySelectorAll("button")]
      .find((node) => node.textContent === t("pageExcerpt.landscape"))!
      .click();
    primary.click();
    const selection = await pending;
    const target = paperSizePt("A2", "landscape");
    expect(selection).not.toBeNull();
    expect(selection!.pageId).toBe("p2");
    expect(selection!.paper).toBe("A2");
    expect(selection!.orientation).toBe("landscape");
    expect(selection!.targetWidth).toBeCloseTo(target.width, 6);
    expect(selection!.targetHeight).toBeCloseTo(target.height, 6);
    expect(selection!.crop.x).toBeGreaterThanOrEqual(0);
    expect(selection!.crop.y).toBeGreaterThanOrEqual(0);
    expect(selection!.crop.x + selection!.crop.width).toBeLessThanOrEqual(700 + 1e-6);
    expect(selection!.crop.y + selection!.crop.height).toBeLessThanOrEqual(1000 + 1e-6);
    expect(selection!.crop.width / selection!.crop.height).toBeCloseTo(
      paperAspect("A2", "landscape"),
      5,
    );

    const closing = openExcerptCropDialog({
      mode: "add",
      sourceName: "Plan.pdf",
      pages,
      initialPageId: "p1",
    });
    mountStageRect();
    await settle();
    pressEscape();
    await expect(closing).resolves.toBeNull();
  });
});
