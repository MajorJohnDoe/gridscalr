import { describe, expect, it } from "vitest";
import { pageIdFor, withTestPageIds } from "./helpers/pages";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import {
  PDFDocument,
  PDFArray,
  PDFDict,
  PDFHexString,
  PDFName,
  PDFRawStream,
  PDFRef,
  decodePDFRawStream,
  degrees,
} from "pdf-lib";
import type { PDFObject } from "pdf-lib";
import { exportProjectPdf, pdfCropBoxForViewport } from "../src/pdf/pdfExport";
import type { PdfRenderer } from "../src/pdf/pdfRenderer";
import { createCalibration } from "../src/model/calibration";
import { LABEL_PRIMARY_SIZE, LABEL_SECONDARY_SIZE } from "../src/model/label";
import { createProject, defaultDocument } from "../src/model/layers";
import type { MarkupItem, Project } from "../src/model/types";

const now = "2026-01-01T00:00:00.000Z";

function makeItem(overrides: Partial<MarkupItem>): MarkupItem {
  return {
    id: "item_export",
    pageId: pageIdFor(1),
    kind: "text",
    points: [{ x: 20, y: 30 }],
    color: "#f2a93b",
    strokeWidth: 2,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

async function decodePageContent(bytes: Uint8Array): Promise<string> {
  const doc = await PDFDocument.load(bytes);
  const contents = doc.getPage(0).node.Contents();
  const refs = contents instanceof PDFArray ? contents.asArray() : [contents];
  let text = "";
  for (const ref of refs) {
    const stream = doc.context.lookup(ref);
    if (!(stream instanceof PDFRawStream)) continue;
    text += new TextDecoder("latin1").decode(decodePDFRawStream(stream).decode());
  }
  return text;
}

function makeProject(): Project {
  const project = withTestPageIds(createProject(defaultDocument("Export.pdf", 2)));
  project.name = "Export test";
  project.pages[0].state = {
    calibration: createCalibration({ x: 10, y: 10 }, { x: 110, y: 10 }, 10, "m"),
  };
  const draw = project.layers.find((layer) => layer.kind === "draw")!;
  const measure = project.layers.find((layer) => layer.kind === "measure")!;
  draw.items.push(
    makeItem({ text: "Plan note", fontSize: 6, rotation: 20 }),
    makeItem({
      id: "item_rect",
      kind: "rect",
      points: [
        { x: 40, y: 40 },
        { x: 110, y: 90 },
      ],
      rotation: 25,
      fillColor: "#f2a93b",
      opacity: 0.2,
    }),
  );
  measure.items.push(
    makeItem({
      id: "item_length",
      kind: "length",
      points: [
        { x: 20, y: 60 },
        { x: 120, y: 60 },
      ],
      label: "Wall A",
      scale: { pointsPerMeter: 10, sourceUnit: "m" },
    }),
    makeItem({
      id: "item_area",
      kind: "area",
      points: [
        { x: 20, y: 80 },
        { x: 80, y: 90 },
        { x: 50, y: 110 },
      ],
      scale: { pointsPerMeter: 10, sourceUnit: "m" },
    }),
    makeItem({
      id: "item_count",
      kind: "count",
      points: [{ x: 100, y: 30 }],
      countType: "door",
      categoryId: project.settings.quantity.defaultCategoryId,
      scale: { pointsPerMeter: 10, sourceUnit: "m" },
    }),
  );
  return project;
}

async function makeRenderer(): Promise<PdfRenderer> {
  const source = await PDFDocument.create();
  const first = source.addPage([200, 120]);
  first.setRotation(degrees(90));
  first.drawRectangle({ x: 5, y: 5, width: 50, height: 30, color: undefined });
  source.addPage([300, 200]);
  const raw = await source.save();

  return {
    getDocumentData: async () => raw,
    getPage: async (pageNumber: number) => ({
      getViewport: ({ scale = 1 }: { scale?: number } = {}) => {
        const pageSize =
          pageNumber === 1 ? { width: 200, height: 120 } : { width: 300, height: 200 };
        const rotated = pageNumber === 1;
        return {
          width: (rotated ? pageSize.height : pageSize.width) * scale,
          height: (rotated ? pageSize.width : pageSize.height) * scale,
          scale,
          convertToPdfPoint: (x: number, y: number) => {
            const sx = x / scale;
            const sy = y / scale;
            if (!rotated) return [sx, pageSize.height - sy];
            return [sy, sx];
          },
        };
      },
    }),
  } as unknown as PdfRenderer;
}

async function contentBytes(bytes: Uint8Array): Promise<number> {
  const output = await PDFDocument.load(bytes);
  let total = 0;
  for (const page of output.getPages()) {
    const contents = page.node.Contents() as unknown as
      | {
          size?: () => number;
          lookup?: (index: number) => { contents?: Uint8Array };
        }
      | undefined;
    for (let index = 0; index < (contents?.size?.() ?? 0); index++) {
      total += contents?.lookup?.(index).contents?.byteLength ?? 0;
    }
  }
  return total;
}

async function textItems(
  bytes: Uint8Array,
  onlyPage?: number,
): Promise<Array<{ text: string; size: number }>> {
  const task = pdfjs.getDocument({
    data: bytes.slice(),
    useSystemFonts: true,
    disableFontFace: true,
  });
  const document = await task.promise;
  const items: Array<{ text: string; size: number }> = [];
  const first = onlyPage ?? 1;
  const last = onlyPage ?? document.numPages;
  for (let index = first; index <= last; index++) {
    const page = await document.getPage(index);
    const content = await page.getTextContent();
    for (const item of content.items) {
      if ("str" in item && item.str.trim()) {
        items.push({
          text: item.str,
          size: Math.hypot(item.transform[2], item.transform[3]),
        });
      }
    }
  }
  await task.destroy();
  return items;
}

describe("flattened PDF export", () => {
  it("keeps all source pages and adds vector markups", async () => {
    const renderer = await makeRenderer();

    const bytes = await exportProjectPdf(makeProject(), renderer);
    expect(bytes.byteLength).toBeGreaterThan(1_000);

    const output = await PDFDocument.load(bytes);
    expect(output.getPageCount()).toBe(2);
    expect(output.getPage(0).getRotation().angle).toBe(90);
  });

  it("exports visible symbols as vectors and skips hidden ones", async () => {
    const project = makeProject();
    const draw = project.layers.find((layer) => layer.kind === "draw")!;
    draw.items.length = 0;
    draw.items.push(
      makeItem({
        id: "item_symbol_visible",
        kind: "symbol",
        points: [{ x: 60, y: 60 }],
        color: "#e5484d",
        symbolId: "fire.extinguisher",
        status: "approved",
      }),
      makeItem({
        id: "item_symbol_hidden",
        kind: "symbol",
        points: [{ x: 120, y: 60 }],
        color: "#005eb8",
        symbolId: "hvac.valve",
        visible: false,
      }),
    );
    const content = await decodePageContent(
      await exportProjectPdf(project, await makeRenderer(), {
        pages: [1],
        layerIds: project.layers.map((layer) => layer.id),
        includeLabels: false,
        includeCalibration: false,
        includeLegend: false,
      }),
    );
    expect(content).toMatch(/0\.827/); // visible fire symbol
    expect(content).toContain("f*"); // filled even-odd symbol artwork
    expect(content).not.toMatch(/0\.368627/); // hidden blue valve symbol
  });

  it("exports schematic symbols whose artwork uses curved corners", async () => {
    const project = makeProject();
    const draw = project.layers.find((layer) => layer.kind === "draw")!;
    draw.items.length = 0;
    draw.items.push(
      makeItem({
        id: "item_symbol_floor",
        kind: "symbol",
        points: [{ x: 60, y: 60 }],
        color: "#111111",
        symbolId: "schematic.floor-heating",
        symbolSize: 40,
      }),
    );
    const content = await decodePageContent(
      await exportProjectPdf(project, await makeRenderer(), {
        pages: [1],
        layerIds: project.layers.map((layer) => layer.id),
        includeLabels: false,
        includeCalibration: false,
        includeLegend: false,
      }),
    );
    // Rounded turns are parsed into cubic curves; the export must not fall back
    // to line segments or throw on an unsupported path command.
    expect(content).toContain(" c");
  });

  it("exports a schematic symbol override colour instead of the historical default", async () => {
    const project = makeProject();
    const draw = project.layers.find((layer) => layer.kind === "draw")!;
    draw.items.length = 0;
    draw.items.push(
      makeItem({
        id: "item_symbol_coloured",
        kind: "symbol",
        points: [{ x: 60, y: 60 }],
        color: "#8a4fbf",
        fillColor: "#c0392b",
        symbolId: "schematic.floor-heating",
        symbolSize: 40,
      }),
      makeItem({
        id: "item_symbol_default",
        kind: "symbol",
        points: [{ x: 160, y: 60 }],
        color: "#8a4fbf",
        symbolId: "schematic.floor-heating",
        symbolSize: 40,
      }),
    );
    const content = await decodePageContent(
      await exportProjectPdf(project, await makeRenderer(), {
        pages: [1],
        layerIds: project.layers.map((layer) => layer.id),
        includeLabels: false,
        includeCalibration: false,
        includeLegend: false,
      }),
    );
    expect(content).toMatch(/0\.752941/); // #c0392b red channel, 192/255
    expect(content).toMatch(/0\.0666/); // #111111 historical default, 17/255
  });

  it("does not export editing endpoint markers", async () => {
    const bytes = await exportProjectPdf(makeProject(), await makeRenderer());
    const content = await decodePageContent(bytes);
    expect(content).not.toMatch(/0\.062/);
  });

  it("exports only pages still included in the project", async () => {
    const project = makeProject();
    project.pages.splice(1, 1);
    const bytes = await exportProjectPdf(project, await makeRenderer());
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
  });

  it("exports revision clouds, callouts, stamps, deltas, and area highlights", async () => {
    const project = makeProject();
    const draw = project.layers.find((layer) => layer.kind === "draw")!;
    draw.items.push(
      makeItem({
        id: "cloud_item",
        kind: "cloud",
        points: [
          { x: 20, y: 20 },
          { x: 80, y: 20 },
          { x: 80, y: 70 },
          { x: 20, y: 70 },
        ],
        text: "Revision",
        fontSize: 10,
      }),
      makeItem({
        id: "callout_item",
        kind: "callout",
        points: [
          { x: 100, y: 20 },
          { x: 150, y: 60 },
        ],
        text: "Check valve",
        fontSize: 10,
      }),
      makeItem({
        id: "stamp_item",
        kind: "stamp",
        points: [{ x: 60, y: 100 }],
        text: "APPROVED",
        fontSize: 12,
      }),
      makeItem({
        id: "delta_item",
        kind: "delta",
        points: [{ x: 100, y: 100 }],
        text: "A",
        label: "2026-10-24",
        fontSize: 14,
      }),
      makeItem({
        id: "highlight_area",
        kind: "highlight",
        points: [
          { x: 130, y: 20 },
          { x: 180, y: 50 },
        ],
        highlightShape: "rectangle",
        opacity: 0.3,
      }),
      makeItem({
        id: "double_arrow",
        kind: "arrow",
        points: [
          { x: 40, y: 110 },
          { x: 140, y: 130 },
        ],
        arrowHeads: "both",
      }),
    );
    const bytes = await exportProjectPdf(project, await makeRenderer());
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(2);
    expect(bytes.byteLength).toBeGreaterThan(1000);
  });

  it("exports rectangle and ellipse quick areas as vector content", async () => {
    const renderer = await makeRenderer();
    const baseline = await contentBytes(await exportProjectPdf(makeProject(), renderer));
    const project = makeProject();
    const measure = project.layers.find((layer) => layer.kind === "measure")!;
    measure.items.push(
      makeItem({
        id: "quick_rect",
        kind: "area",
        areaShape: "rectangle",
        points: [
          { x: 140, y: 20 },
          { x: 190, y: 60 },
        ],
        scale: { pointsPerMeter: 10, sourceUnit: "m" },
      }),
      makeItem({
        id: "quick_ellipse",
        kind: "area",
        areaShape: "ellipse",
        points: [
          { x: 140, y: 70 },
          { x: 190, y: 110 },
        ],
        scale: { pointsPerMeter: 10, sourceUnit: "m" },
      }),
    );
    const withQuickAreas = await contentBytes(await exportProjectPdf(project, renderer));
    expect(withQuickAreas).toBeGreaterThan(baseline);
  });

  it("uses paper-space label sizes that do not dominate the drawing", async () => {
    const renderer = await makeRenderer();
    const bytes = await exportProjectPdf(makeProject(), renderer);
    const items = await textItems(bytes);

    const length = items.find((item) => item.text.startsWith("Wall A"));
    const area = items.find((item) => item.text.includes("m²"));
    const perimeter = items.find((item) => /^(Perimeter|P) /.test(item.text));
    const count = items.find((item) => item.text === "1 pcs");
    const countType = items.find((item) => item.text === "Door");

    expect(length?.size).toBeCloseTo(LABEL_PRIMARY_SIZE, 1);
    expect(area?.size).toBeGreaterThanOrEqual(4);
    expect(area?.size).toBeLessThanOrEqual(LABEL_PRIMARY_SIZE);
    expect(perimeter?.size).toBeCloseTo(
      (area?.size ?? 0) * (LABEL_SECONDARY_SIZE / LABEL_PRIMARY_SIZE),
      1,
    );
    expect(count?.size).toBeCloseTo(LABEL_PRIMARY_SIZE, 1);
    expect(countType?.size).toBeCloseTo(LABEL_SECONDARY_SIZE, 1);

    const sizedProject = makeProject();
    sizedProject.settings.labelSize = 9;
    sizedProject.settings.compactAreaLabels = true;
    const sizedMeasure = sizedProject.layers.find((layer) => layer.kind === "measure")!;
    sizedMeasure.items.find((item) => item.id === "item_length")!.labelSize = 11;
    const sizedItems = await textItems(await exportProjectPdf(sizedProject, renderer));
    expect(sizedItems.find((item) => item.text.startsWith("Wall A"))?.size).toBeCloseTo(11, 1);
    const sizedArea = sizedItems.find((item) => item.text.includes("m²"));
    expect(sizedArea?.size).toBeGreaterThanOrEqual(4);
    expect(sizedArea?.size).toBeLessThanOrEqual(9);
    expect(sizedItems.find((item) => item.text.startsWith("P "))?.size).toBeCloseTo(
      (sizedArea?.size ?? 0) * (LABEL_SECONDARY_SIZE / LABEL_PRIMARY_SIZE),
      1,
    );

    const fitProject = makeProject();
    fitProject.settings.labelSize = 12;
    fitProject.layers
      .find((layer) => layer.kind === "measure")!
      .items.find((item) => item.id === "item_area")!.labelFit = "top-left";
    const fitItems = await textItems(await exportProjectPdf(fitProject, renderer));
    const fitArea = fitItems.find((item) => item.text.includes("m²"));
    expect(fitArea?.size).toBeGreaterThanOrEqual(4);
    expect(fitArea?.size).toBeLessThan(12);

    const calibrationProject = makeProject();
    for (const layer of calibrationProject.layers) layer.items.length = 0;
    const calibrationItems = (
      await textItems(await exportProjectPdf(calibrationProject, renderer))
    ).filter((item) => item.text.trim());
    expect(calibrationItems.length).toBeGreaterThan(0);
    for (const item of calibrationItems) {
      expect(item.size).toBeCloseTo(LABEL_PRIMARY_SIZE, 1);
    }
  });

  it("draws count symbols and omits hidden counts", async () => {
    const renderer = await makeRenderer();
    const project = makeProject();
    const count = project.layers
      .flatMap((layer) => layer.items)
      .find((item) => item.kind === "count")!;

    const visibleSize = await contentBytes(await exportProjectPdf(project, renderer));
    count.visible = false;
    const hiddenSize = await contentBytes(await exportProjectPdf(project, renderer));

    expect(hiddenSize).toBeLessThan(visibleSize);
  });

  it("omits hidden items and hidden layers from the flattened PDF", async () => {
    const renderer = await makeRenderer();
    const project = makeProject();

    const visibleBytes = await exportProjectPdf(project, renderer);
    const visibleSize = await contentBytes(visibleBytes);

    for (const layer of project.layers) {
      for (const item of layer.items) item.visible = false;
    }
    const hiddenBytes = await exportProjectPdf(project, renderer);
    const hiddenSize = await contentBytes(hiddenBytes);

    for (const layer of project.layers) {
      layer.visible = true;
      for (const item of layer.items) item.visible = true;
    }
    project.layers.find((layer) => layer.kind === "draw")!.visible = false;
    const hiddenLayerBytes = await exportProjectPdf(project, renderer);
    const hiddenLayerSize = await contentBytes(hiddenLayerBytes);

    expect(visibleSize).toBeGreaterThan(0);
    expect(hiddenSize).toBeLessThan(visibleSize);
    expect(hiddenLayerSize).toBeLessThan(visibleSize);
  });

  it("exports only selected pages and selected visible layers", async () => {
    const renderer = await makeRenderer();
    const project = makeProject();
    const draw = project.layers.find((layer) => layer.kind === "draw")!;
    const measure = project.layers.find((layer) => layer.kind === "measure")!;

    const bytes = await exportProjectPdf(project, renderer, {
      pages: [2, 1, 2],
      layerIds: [draw.id],
      includeLabels: true,
      includeCalibration: true,
      includeLegend: false,
    });
    const output = await PDFDocument.load(bytes);
    expect(output.getPageCount()).toBe(2);
    const text = await textItems(bytes);
    expect(text.some((item) => item.text === "Plan note")).toBe(true);
    expect(text.some((item) => item.text.startsWith("Wall A"))).toBe(false);
    expect(text.some((item) => item.text.includes("10 m reference"))).toBe(true);
    expect(measure.visible).toBe(true);
  });

  it("turns generated labels and the calibration line off independently", async () => {
    const renderer = await makeRenderer();
    const project = makeProject();
    const withBoth = await textItems(
      await exportProjectPdf(project, renderer, {
        pages: [1],
        layerIds: project.layers.map((layer) => layer.id),
        includeLabels: true,
        includeCalibration: true,
        includeLegend: false,
      }),
    );
    expect(withBoth.some((item) => item.text.startsWith("Wall A"))).toBe(true);
    expect(withBoth.some((item) => item.text.includes("10 m reference"))).toBe(true);

    const withoutBoth = await textItems(
      await exportProjectPdf(project, renderer, {
        pages: [1],
        layerIds: project.layers.map((layer) => layer.id),
        includeLabels: false,
        includeCalibration: false,
        includeLegend: false,
      }),
    );
    expect(withoutBoth.some((item) => item.text.startsWith("Wall A"))).toBe(false);
    expect(withoutBoth.some((item) => item.text.includes("10 m reference"))).toBe(false);
    expect(withoutBoth.some((item) => item.text === "Plan note")).toBe(true);
  });

  it("maps the same relative crop onto rotated and unrotated pages", async () => {
    const renderer = await makeRenderer();
    const project = makeProject();
    const options = {
      pages: [1, 2],
      layerIds: project.layers.map((layer) => layer.id),
      includeLabels: false,
      includeCalibration: false,
      includeLegend: false,
      crop: { x: 0.25, y: 0.25, width: 0.5, height: 0.5 },
    };
    const output = await PDFDocument.load(await exportProjectPdf(project, renderer, options));
    expect(output.getPageCount()).toBe(2);
    expect(output.getPage(0).getCropBox()).toEqual({ x: 50, y: 30, width: 100, height: 60 });
    expect(output.getPage(0).getMediaBox()).toEqual({ x: 50, y: 30, width: 100, height: 60 });
    expect(output.getPage(1).getCropBox()).toEqual({ x: 75, y: 50, width: 150, height: 100 });
  });

  it("clips a crop against an existing CropBox and rejects tiny intersections", () => {
    const viewport = {
      width: 200,
      height: 100,
      rotation: 0,
      convertToPdfPoint: (x: number, y: number) => [x, 100 - y] as [number, number],
    };
    const box = pdfCropBoxForViewport(
      viewport,
      { x: 0, y: 0, width: 0.5, height: 0.5 },
      { x: 20, y: 20, width: 60, height: 60 },
    );
    expect(box).toEqual({ x: 20, y: 50, width: 60, height: 30 });
    expect(() =>
      pdfCropBoxForViewport(
        viewport,
        { x: 0, y: 0, width: 0.05, height: 0.05 },
        { x: 100, y: 0, width: 100, height: 100 },
      ),
    ).toThrow(/too small/i);
  });

  it("embeds image objects in the drawing export", async () => {
    const renderer = await makeRenderer();
    const project = makeProject();
    const data =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
    project.assets["img_export"] = {
      id: "img_export",
      name: "Pixel.png",
      mime: "image/png",
      width: 1,
      height: 1,
      byteSize: 70,
      data,
    };
    const draw = project.layers.find((layer) => layer.kind === "draw")!;
    draw.items.push(
      makeItem({
        id: "item_image_bg",
        kind: "image",
        points: [
          { x: 20, y: 20 },
          { x: 120, y: 80 },
        ],
        image: { assetId: "img_export", mode: "background" },
        opacity: 0.5,
        rotation: 15,
      }),
    );

    const bytes = await exportProjectPdf(project, renderer, {
      pages: [1],
      layerIds: project.layers.map((layer) => layer.id),
      includeLabels: false,
      includeCalibration: false,
      includeLegend: false,
    });
    const output = await PDFDocument.load(bytes);
    expect(output.getPageCount()).toBe(1);
    const raw = new TextDecoder("latin1").decode(bytes);
    expect(raw).toContain("/Subtype /Image");
  });

  it("draws background images before markups and annotation images in layer order", async () => {
    const renderer = await makeRenderer();
    const project = makeProject();
    const data =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
    project.assets["img_order"] = {
      id: "img_order",
      name: "Pixel.png",
      mime: "image/png",
      width: 1,
      height: 1,
      byteSize: 70,
      data,
    };
    const draw = project.layers.find((layer) => layer.kind === "draw")!;
    draw.items.length = 0;
    draw.items.push(
      makeItem({
        id: "item_rect",
        kind: "rect",
        points: [
          { x: 20, y: 20 },
          { x: 120, y: 80 },
        ],
        color: "#ff0000",
        strokeWidth: 2,
      }),
      makeItem({
        id: "item_image_bg",
        kind: "image",
        points: [
          { x: 20, y: 20 },
          { x: 120, y: 80 },
        ],
        image: { assetId: "img_order", mode: "background" },
      }),
      makeItem({
        id: "item_image_annotation",
        kind: "image",
        points: [
          { x: 30, y: 30 },
          { x: 130, y: 90 },
        ],
        image: { assetId: "img_order", mode: "annotation" },
      }),
    );

    const content = await decodePageContent(
      await exportProjectPdf(project, renderer, {
        pages: [1],
        layerIds: project.layers.map((layer) => layer.id),
        includeLabels: false,
        includeCalibration: false,
        includeLegend: false,
      }),
    );
    const imageDraws = [...content.matchAll(/\/Image-\d+ Do/g)].map((match) => match.index ?? -1);
    const rectFill = content.search(/1 0 0 RG/);
    expect(imageDraws.length).toBe(2);
    expect(imageDraws[0]).toBeLessThan(rectFill);
    expect(rectFill).toBeLessThan(imageDraws[1]);
  });

  it("excludes hidden images, exports locked images, and skips corrupt data", async () => {
    const renderer = await makeRenderer();
    const project = makeProject();
    const data =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
    project.assets["img_state"] = {
      id: "img_state",
      name: "Pixel.png",
      mime: "image/png",
      width: 1,
      height: 1,
      byteSize: 70,
      data,
    };
    const draw = project.layers.find((layer) => layer.kind === "draw")!;
    draw.items.length = 0;
    const item = makeItem({
      id: "item_image_state",
      kind: "image",
      points: [
        { x: 20, y: 20 },
        { x: 120, y: 80 },
      ],
      image: { assetId: "img_state", mode: "annotation" },
      visible: false,
    });
    draw.items.push(item);
    const options = {
      pages: [1],
      layerIds: project.layers.map((layer) => layer.id),
      includeLabels: false,
      includeCalibration: false,
      includeLegend: false,
    };

    const hidden = new TextDecoder("latin1").decode(
      await exportProjectPdf(project, renderer, options),
    );
    expect(hidden).not.toContain("/Subtype /Image");

    item.visible = true;
    item.locked = true;
    const locked = new TextDecoder("latin1").decode(
      await exportProjectPdf(project, renderer, options),
    );
    expect(locked).toContain("/Subtype /Image");

    project.assets["img_state"].data = "data:image/png;base64,AAAA";
    const corrupt = new TextDecoder("latin1").decode(
      await exportProjectPdf(project, renderer, options),
    );
    expect(corrupt).not.toContain("/Subtype /Image");
  });

  it("adds a separate A4 legend page only when requested and counts exported content", async () => {
    const renderer = await makeRenderer();
    const project = makeProject();
    const withLegend = await exportProjectPdf(project, renderer, {
      pages: [1],
      layerIds: project.layers.map((layer) => layer.id),
      includeLabels: false,
      includeCalibration: false,
      includeLegend: true,
    });
    const output = await PDFDocument.load(withLegend);
    expect(output.getPageCount()).toBe(2);
    const legend = await textItems(withLegend, 2);
    expect(legend.some((item) => item.text === "Drawing legend")).toBe(true);
    expect(legend.some((item) => item.text === "Markups")).toBe(true);
    expect(legend.some((item) => item.text === "Measurements")).toBe(true);
    expect(legend.some((item) => item.text === "Door")).toBe(true);
    expect(legend.some((item) => item.text === "1 pcs")).toBe(true);

    const count = project.layers
      .flatMap((layer) => layer.items)
      .find((item) => item.kind === "count")!;
    count.visible = false;
    const withoutHiddenCount = await textItems(
      await exportProjectPdf(project, renderer, {
        pages: [1],
        layerIds: project.layers.map((layer) => layer.id),
        includeLabels: false,
        includeCalibration: false,
        includeLegend: true,
      }),
      2,
    );
    expect(withoutHiddenCount.some((item) => item.text === "Door")).toBe(false);
  });
  it("exports pages from every source document in project order", async () => {
    const first = await PDFDocument.create();
    first.addPage([100, 100]);
    const second = await PDFDocument.create();
    second.addPage([200, 200]);
    second.addPage([200, 200]);
    const firstBytes = await first.save();
    const secondBytes = await second.save();

    const project = withTestPageIds(createProject(defaultDocument("First.pdf", 1)));
    project.documents.push({
      ...defaultDocument("Second.pdf", 2),
      id: "doc_second",
      kind: "pdf",
    });
    project.pages.push(
      { id: "page_2", documentId: "doc_second", localPage: 1, state: {} },
      { id: "page_3", documentId: "doc_second", localPage: 2, state: {} },
    );

    const sizes = [
      { width: 100, height: 100 },
      { width: 200, height: 200 },
      { width: 200, height: 200 },
    ];
    const renderer = {
      getDocumentData: async (index: number) => (index === 0 ? firstBytes : secondBytes),
      getPage: async (pageNumber: number) => ({
        getViewport: ({ scale = 1 }: { scale?: number } = {}) => ({
          ...sizes[pageNumber - 1],
          width: sizes[pageNumber - 1].width * scale,
          height: sizes[pageNumber - 1].height * scale,
          scale,
          convertToPdfPoint: (x: number, y: number) => [
            x / scale,
            sizes[pageNumber - 1].height - y / scale,
          ],
        }),
      }),
    } as unknown as PdfRenderer;

    const bytes = await exportProjectPdf(project, renderer);
    const output = await PDFDocument.load(bytes);
    expect(output.getPageCount()).toBe(3);
    expect(output.getPage(0).getSize()).toEqual({ width: 100, height: 100 });
    expect(output.getPage(2).getSize()).toEqual({ width: 200, height: 200 });
  });
});

async function optionalContentNames(bytes: Uint8Array): Promise<string[]> {
  const doc = await PDFDocument.load(bytes);
  const properties = doc.catalog.lookupMaybe(PDFName.of("OCProperties"), PDFDict);
  if (!properties) return [];
  const groups = properties.lookupMaybe(PDFName.of("OCGs"), PDFArray);
  if (!groups) return [];
  return groups.asArray().map((ref) => {
    const dict = doc.context.lookup(ref, PDFDict);
    const name = dict.get(PDFName.of("Name"));
    return name instanceof PDFHexString ? name.decodeText() : String(name);
  });
}

function exportOptions(project: Project): {
  pages: number[];
  layerIds: string[];
  includeLabels: boolean;
  includeCalibration: boolean;
  includeLegend: boolean;
} {
  return {
    pages: [1, 2],
    layerIds: project.layers.map((layer) => layer.id),
    includeLabels: true,
    includeCalibration: true,
    includeLegend: false,
  };
}

describe("optional OCG layer export", () => {
  it("writes one optional-content group per exported visible layer", async () => {
    const renderer = await makeRenderer();
    const project = makeProject();
    project.layers.forEach((layer, index) => {
      layer.name = index === 0 ? "Markups" : "Measurements";
    });

    const bytes = await exportProjectPdf(project, renderer, {
      ...exportOptions(project),
      includeOcg: true,
    });
    const names = await optionalContentNames(bytes);
    expect(names).toEqual(["Markups", "Measurements"]);
    await expectIsoOrderForm(bytes);

    const doc = await PDFDocument.load(bytes);
    expect(doc.catalog.get(PDFName.of("OCProperties"))).toBeTruthy();
    const content = await decodePageContent(bytes);
    expect(content).toContain("BDC");
    expect(content).toContain("EMC");

    // pdf.js resolves the same groups from the catalog, which proves the
    // structure is real OCG data and not only a dictionary name.
    const task = pdfjs.getDocument({ data: bytes.slice() });
    const document = await task.promise;
    const config = await document.getOptionalContentConfig();
    const groupNames = [...config].map(([, group]) => group.name);
    expect(groupNames).toEqual(["Markups", "Measurements"]);
    expect(pdfJsOrderShape(config)).toEqual(["Markups", "Measurements"]);
    await task.destroy();
  });

  it("excludes hidden layers and hidden items from the optional groups", async () => {
    const renderer = await makeRenderer();
    const project = makeProject();
    project.layers[0].name = "Visible layer";
    project.layers[1].name = "Hidden layer";
    project.layers[1].visible = false;

    const bytes = await exportProjectPdf(project, renderer, {
      ...exportOptions(project),
      includeOcg: true,
    });
    expect(await optionalContentNames(bytes)).toEqual(["Visible layer"]);

    // Page-scoped visibility is the same rule the canvas uses.
    project.layers[1].visible = true;
    project.layers[1].pageState = {
      [pageIdFor(1)]: { visible: false },
      [pageIdFor(2)]: { visible: false },
    };
    const scoped = await exportProjectPdf(project, renderer, {
      ...exportOptions(project),
      includeOcg: true,
    });
    expect(await optionalContentNames(scoped)).toEqual(["Visible layer"]);
  });

  it("leaves the flattened PDF unchanged when the option is off", async () => {
    const renderer = await makeRenderer();
    const project = makeProject();
    const off = await exportProjectPdf(project, renderer, exportOptions(project));
    const explicitOff = await exportProjectPdf(project, renderer, {
      ...exportOptions(project),
      includeOcg: false,
    });
    expect(Buffer.from(explicitOff).equals(Buffer.from(off))).toBe(true);

    const doc = await PDFDocument.load(off);
    expect(doc.catalog.get(PDFName.of("OCProperties"))).toBeUndefined();
    const content = await decodePageContent(off);
    expect(content).not.toContain("BDC");
  });
});

interface ReviewAnnotation {
  subtype: string;
  contents: string;
  author: string;
  rect: number[];
  color: number[];
}

async function reviewAnnotations(bytes: Uint8Array, pageIndex = 0): Promise<ReviewAnnotation[]> {
  const doc = await PDFDocument.load(bytes);
  const annots = doc.getPage(pageIndex).node.Annots();
  if (!annots) return [];
  const decode = (value: unknown): string =>
    value instanceof PDFHexString ? value.decodeText() : String(value ?? "");
  return annots.asArray().map((ref) => {
    const dict = doc.context.lookup(ref, PDFDict);
    const array = (key: string): number[] => {
      const entry = dict.lookupMaybe(PDFName.of(key), PDFArray);
      return entry ? entry.asArray().map((item) => Number(String(item))) : [];
    };
    const rawSubtype = String(dict.get(PDFName.of("Subtype"))).replace("/", "");
    return {
      subtype: rawSubtype.charAt(0).toUpperCase() + rawSubtype.slice(1),
      contents: decode(dict.get(PDFName.of("Contents"))),
      author: decode(dict.get(PDFName.of("T"))),
      rect: array("Rect"),
      color: array("C"),
    };
  });
}

describe("review-only PDF annotations", () => {
  it("writes standard annotations for visible items and keeps their labels", async () => {
    const renderer = await makeRenderer();
    const project = makeProject();
    const bytes = await exportProjectPdf(project, renderer, {
      ...exportOptions(project),
      includeAnnotations: true,
    });
    const annotations = await reviewAnnotations(bytes);
    const pageOneItems = project.layers.reduce(
      (total, layer) => total + layer.items.filter((item) => item.pageId === pageIdFor(1)).length,
      0,
    );
    expect(annotations).toHaveLength(pageOneItems);
    expect(new Set(annotations.map((entry) => entry.subtype))).toEqual(
      new Set(["Square", "Line", "Polygon", "Text"]),
    );
    expect(annotations.every((entry) => entry.author === "GridScalr")).toBe(true);
    expect(annotations.some((entry) => entry.contents.includes("Wall A"))).toBe(true);
    expect(annotations.some((entry) => entry.contents.includes("Plan note"))).toBe(true);
    for (const entry of annotations) {
      expect(entry.rect).toHaveLength(4);
      expect(entry.color).toHaveLength(3);
      expect(entry.color.some((value) => value > 0)).toBe(true);
    }
  });

  it("excludes hidden items and hidden layers but keeps locked items", async () => {
    const renderer = await makeRenderer();
    const project = makeProject();
    const draw = project.layers.find((layer) => layer.kind === "draw")!;
    const text = draw.items.find((item) => item.kind === "text")!;
    text.locked = true;
    const rect = draw.items.find((item) => item.id === "item_rect")!;
    rect.visible = false;

    const withLocked = await reviewAnnotations(
      await exportProjectPdf(project, renderer, {
        ...exportOptions(project),
        includeAnnotations: true,
      }),
    );
    expect(withLocked.some((entry) => entry.contents.includes("Plan note"))).toBe(true);
    expect(withLocked.some((entry) => entry.rect.join(",") === "")).toBe(false);

    draw.visible = false;
    const withoutLayer = await reviewAnnotations(
      await exportProjectPdf(project, renderer, {
        ...exportOptions(project),
        includeAnnotations: true,
      }),
    );
    expect(withoutLayer.some((entry) => entry.contents.includes("Plan note"))).toBe(false);
  });

  it("does not replace the flattened page and is off by default", async () => {
    const renderer = await makeRenderer();
    const project = makeProject();
    const off = await exportProjectPdf(project, renderer, exportOptions(project));
    const on = await exportProjectPdf(project, renderer, {
      ...exportOptions(project),
      includeAnnotations: true,
    });
    expect(await reviewAnnotations(off)).toEqual([]);
    expect(Buffer.from(off).equals(Buffer.from(on))).toBe(false);
    // Same flattened artwork and the same text layer in both files.
    expect(await decodePageContent(on)).toBe(await decodePageContent(off));
    const onText = await textItems(on, 1);
    const offText = await textItems(off, 1);
    expect(onText.map((item) => item.text)).toEqual(offText.map((item) => item.text));
  });
});

interface OptionalContentNode {
  /** Layer name for a selectable OCG entry, or the folder label for a heading. */
  name: string;
  /** True for the non-selectable heading of a nested ISO array. */
  heading: boolean;
  order: OptionalContentNode[];
}

/** Reads `/OCProperties /D /Order` as a tree in the ISO array form. */
async function optionalContentTree(bytes: Uint8Array): Promise<OptionalContentNode[]> {
  const doc = await PDFDocument.load(bytes);
  const properties = doc.catalog.lookupMaybe(PDFName.of("OCProperties"), PDFDict);
  if (!properties) return [];
  const defaults = properties.lookupMaybe(PDFName.of("D"), PDFDict);
  const order = defaults?.lookupMaybe(PDFName.of("Order"), PDFArray);
  if (!order) return [];

  const decode = (value: unknown): string =>
    value instanceof PDFHexString ? value.decodeText() : String(value ?? "");
  const readEntries = (entries: readonly PDFObject[]): OptionalContentNode[] =>
    entries.map((entry) => {
      if (entry instanceof PDFArray) {
        const [label, ...rest] = entry.asArray();
        return {
          name: decode(doc.context.lookup(label)),
          heading: true,
          order: readEntries(rest),
        };
      }
      const dict = doc.context.lookup(entry, PDFDict);
      return {
        name: decode(dict.get(PDFName.of("Name"))),
        heading: false,
        order: [],
      };
    });
  return readEntries(order.asArray());
}

/**
 * Asserts the serialized `/Order` is the ISO 32000-1 Table 101 array form: a
 * leaf is an OCG reference and a nesting entry is an inline array whose first
 * element is a name string, never the Acrobat heading dictionary (F-087).
 */
async function expectIsoOrderForm(bytes: Uint8Array): Promise<void> {
  const doc = await PDFDocument.load(bytes);
  const properties = doc.catalog.lookupMaybe(PDFName.of("OCProperties"), PDFDict);
  const defaults = properties?.lookupMaybe(PDFName.of("D"), PDFDict);
  const order = defaults?.lookupMaybe(PDFName.of("Order"), PDFArray);
  expect(order).toBeInstanceOf(PDFArray);

  const walk = (entries: readonly PDFObject[]): void => {
    for (const entry of entries) {
      // A dictionary heading is the form pdf.js drops.
      expect(entry).not.toBeInstanceOf(PDFDict);
      if (entry instanceof PDFArray) {
        const items = entry.asArray();
        expect(items[0]).toBeInstanceOf(PDFHexString);
        expect(items.length).toBeGreaterThan(1);
        walk(items.slice(1));
        continue;
      }
      expect(entry).toBeInstanceOf(PDFRef);
      const dict = doc.context.lookup(entry, PDFDict);
      expect(String(dict.get(PDFName.of("Type")))).toBe("/OCG");
    }
  };
  walk(order!.asArray());
}

/** pdf.js `parseNestedOrder` shape: a ref becomes a group name, a nesting entry a named node. */
type PdfJsOrderNode = string | { name: string | null; order: PdfJsOrderNode[] };

function pdfJsOrderShape(config: {
  getOrder(): unknown;
  getGroup(id: string): { name?: string } | null;
}): PdfJsOrderNode[] {
  const resolve = (entries: readonly unknown[]): PdfJsOrderNode[] =>
    entries.map((entry) => {
      if (typeof entry === "string") return config.getGroup(entry)?.name ?? entry;
      const node = entry as { name: string | null; order: readonly unknown[] };
      return { name: node.name, order: resolve(node.order) };
    });
  return resolve((config.getOrder() ?? []) as readonly unknown[]);
}

function addMeasureLayer(project: Project, id: string, name: string): Project["layers"][number] {
  const layer = {
    id,
    name,
    kind: "measure" as const,
    visible: true,
    locked: false,
    opacity: 1,
    color: "#e30613",
    items: [],
  };
  project.layers.push(layer);
  return layer;
}

describe("nested optional-content export", () => {
  it("nests a group's child layers inside a heading in tree order", async () => {
    const renderer = await makeRenderer();
    const project = makeProject();
    const draw = project.layers.find((layer) => layer.kind === "draw")!;
    const measure = project.layers.find((layer) => layer.kind === "measure")!;
    draw.name = "Markups";
    measure.name = "Measurements";
    const detail = addMeasureLayer(project, "layer_detail", "Detail symbols");
    measure.items.push();
    measure.items.push(
      makeItem({
        id: "item_detail",
        kind: "count",
        countType: "door",
        points: [{ x: 60, y: 40 }],
        categoryId: project.settings.quantity.defaultCategoryId,
      }),
    );
    detail.items.push(
      makeItem({
        id: "item_detail_2",
        kind: "count",
        countType: "window",
        points: [{ x: 80, y: 40 }],
        categoryId: project.settings.quantity.defaultCategoryId,
      }),
    );
    detail.parentId = measure.id;

    const bytes = await exportProjectPdf(project, renderer, {
      ...exportOptions(project),
      includeOcg: true,
    });
    const tree = await optionalContentTree(bytes);
    expect(tree.map((node) => node.name)).toEqual(["Markups", "Measurements"]);
    // The group layer is a non-selectable heading that repeats its layer name on
    // the selectable OCG carrying the group's own content (ADR 0016).
    expect(tree[1].heading).toBe(true);
    expect(tree[1].name).toBe("Measurements");
    expect(tree[1].order.map((node) => node.name)).toEqual(["Measurements", "Detail symbols"]);
    expect(tree[1].order.map((node) => node.heading)).toEqual([false, false]);
    await expectIsoOrderForm(bytes);

    // The plain OCG list still carries every group exactly once.
    expect(await optionalContentNames(bytes)).toEqual([
      "Markups",
      "Measurements",
      "Detail symbols",
    ]);

    // pdf.js resolves the same leaf groups from the catalog, and its
    // parseNestedOrder output keeps the same nesting instead of a flat fallback.
    const task = pdfjs.getDocument({ data: bytes.slice() });
    const document = await task.promise;
    const config = await document.getOptionalContentConfig();
    const groupNames = [...config].map(([, group]) => group.name);
    expect(groupNames).toEqual(["Markups", "Measurements", "Detail symbols"]);
    expect(pdfJsOrderShape(config)).toEqual([
      "Markups",
      { name: "Measurements", order: ["Measurements", "Detail symbols"] },
    ]);
    await task.destroy();
  });

  it("excludes a visible child when its group is hidden", async () => {
    const renderer = await makeRenderer();
    const project = makeProject();
    const measure = project.layers.find((layer) => layer.kind === "measure")!;
    measure.name = "Hidden group";
    const child = addMeasureLayer(project, "layer_child", "Visible child");
    child.parentId = measure.id;
    measure.visible = false;

    const tree = await optionalContentTree(
      await exportProjectPdf(project, renderer, {
        ...exportOptions(project),
        includeOcg: true,
      }),
    );
    expect(tree.map((node) => node.name)).toEqual(["Markups"]);
    expect(tree.some((node) => node.heading && node.name === "Hidden group")).toBe(false);

    // The hidden group also keeps its child's items out of the flattened page.
    measure.visible = true;
    const shown = await textItems(
      await exportProjectPdf(project, renderer, exportOptions(project)),
      1,
    );
    expect(shown.some((item) => item.text.includes("Wall"))).toBe(true);
    measure.visible = false;
    const hidden = await textItems(
      await exportProjectPdf(project, renderer, exportOptions(project)),
      1,
    );
    expect(hidden.some((item) => item.text.includes("Wall"))).toBe(false);
    expect(hidden.length).toBeLessThan(shown.length);
  });

  it("keeps the hierarchy out of the flattened default and stays deterministic", async () => {
    const renderer = await makeRenderer();
    const project = makeProject();
    const measure = project.layers.find((layer) => layer.kind === "measure")!;
    const child = addMeasureLayer(project, "layer_child", "Child");
    child.parentId = measure.id;

    const off = await exportProjectPdf(project, renderer, exportOptions(project));
    const offAgain = await exportProjectPdf(project, renderer, exportOptions(project));
    expect(Buffer.from(off).equals(Buffer.from(offAgain))).toBe(true);
    const offDoc = await PDFDocument.load(off);
    expect(offDoc.catalog.get(PDFName.of("OCProperties"))).toBeUndefined();

    // The hierarchy changes neither the flattened default nor its bytes.
    const flat = withTestPageIds(createProject(defaultDocument("Export.pdf", 2)));
    // The export stamps the project timestamp into the PDF info block. `flat`
    // is created after the awaits above, so without this it can land in the
    // next second and differ by metadata alone on a slow CI runner.
    flat.createdAt = project.createdAt;
    flat.updatedAt = project.updatedAt;
    flat.pages[0].state = project.pages[0].state;
    const flatDraw = flat.layers.find((layer) => layer.kind === "draw")!;
    const flatMeasure = flat.layers.find((layer) => layer.kind === "measure")!;
    flatDraw.items = project.layers.find((layer) => layer.kind === "draw")!.items;
    flatMeasure.items = project.layers.find((layer) => layer.kind === "measure")!.items;
    const flatOff = await exportProjectPdf(flat, renderer, exportOptions(flat));
    expect(Buffer.from(flatOff).equals(Buffer.from(off))).toBe(true);

    const on = await exportProjectPdf(project, renderer, {
      ...exportOptions(project),
      includeOcg: true,
    });
    const onAgain = await exportProjectPdf(project, renderer, {
      ...exportOptions(project),
      includeOcg: true,
    });
    expect(Buffer.from(on).equals(Buffer.from(onAgain))).toBe(true);
    // The flattened artwork is identical; only the marked-content markers differ.
    const onText = await textItems(on, 1);
    const offText = await textItems(off, 1);
    expect(onText.map((item) => item.text)).toEqual(offText.map((item) => item.text));
  });

  it("stamps the project timestamp so two exports are byte-identical", async () => {
    const renderer = await makeRenderer();
    const project = makeProject();
    project.createdAt = "2025-12-31T00:00:00.000Z";
    project.updatedAt = "2026-01-02T03:04:05.000Z";

    const bytes = await exportProjectPdf(project, renderer, exportOptions(project));
    // Reading must not stamp a fresh ModDate into the loaded copy.
    const doc = await PDFDocument.load(bytes, { updateMetadata: false });
    expect(doc.getCreationDate()?.toISOString()).toBe("2026-01-02T03:04:05.000Z");
    expect(doc.getModificationDate()?.toISOString()).toBe("2026-01-02T03:04:05.000Z");
    expect(doc.getProducer()).toBe("GridScalr");

    const again = await exportProjectPdf(project, renderer, exportOptions(project));
    expect(Buffer.from(bytes).equals(Buffer.from(again))).toBe(true);
  });

  it("drops a group that has no visible content", async () => {
    const renderer = await makeRenderer();
    const project = makeProject();
    const empty = addMeasureLayer(project, "layer_empty", "Empty group");
    const hidden = addMeasureLayer(project, "layer_hidden_child", "Hidden child");
    hidden.parentId = empty.id;
    hidden.visible = false;

    const tree = await optionalContentTree(
      await exportProjectPdf(project, renderer, {
        ...exportOptions(project),
        includeOcg: true,
      }),
    );
    expect(tree.map((node) => node.name)).toEqual(["Markups", "Measurements"]);
    expect(tree.some((node) => node.heading && node.name === "Empty group")).toBe(false);
  });
});
