import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { largestCenteredCrop } from "../src/features/pageExcerpt/model/crop";
import {
  cropToPdfBbox,
  pageGeometry,
  pageViewBox,
  pdfPlacement,
  viewportToPdf,
} from "../src/features/pageExcerpt/model/geometry";
import {
  EXCERPT_ORIENTATIONS,
  EXCERPT_PAPERS,
  paperSizePt,
} from "../src/features/pageExcerpt/model/paper";
import { applyMatrix, syntheticPdf, withPdfjs } from "./helpers/pageExcerptPdf";

describe("page excerpt PDF geometry", () => {
  it("matches PDF.js viewport transforms for fixture pages and rotated crop boxes", async () => {
    const fixture = new Uint8Array(await readFile("fixtures/industrial-plan.pdf"));
    await withPdfjs(fixture, async (doc) => {
      for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber += 1) {
        const page = await doc.getPage(pageNumber);
        const viewport = page.getViewport({ scale: 1 });
        const source = await PDFDocument.load(fixture.slice());
        const sourcePage = source.getPage(pageNumber - 1);
        const geometry = pageGeometry(
          sourcePage.getMediaBox(),
          sourcePage.getCropBox(),
          sourcePage.getRotation().angle,
        );
        expect(geometry.width).toBeCloseTo(viewport.width, 6);
        expect(geometry.height).toBeCloseTo(viewport.height, 6);
        geometry.transform.forEach((value, index) => {
          const expected = viewport.transform[index] as number;
          expect(value).toBeCloseTo(expected, 6);
        });
      }
    });

    for (const rotation of [0, 90, 180, 270]) {
      const bytes = await syntheticPdf({
        width: 400,
        height: 300,
        rotation,
        cropBox: [20, 30, 300, 200],
      });
      await withPdfjs(bytes, async (doc) => {
        const page = await doc.getPage(1);
        const viewport = page.getViewport({ scale: 1 });
        const source = await PDFDocument.load(bytes.slice());
        const sourcePage = source.getPage(0);
        const geometry = pageGeometry(
          sourcePage.getMediaBox(),
          sourcePage.getCropBox(),
          sourcePage.getRotation().angle,
        );
        expect(geometry.width).toBeCloseTo(viewport.width, 6);
        expect(geometry.height).toBeCloseTo(viewport.height, 6);
        geometry.transform.forEach((value, index) => {
          const expected = viewport.transform[index] as number;
          expect(value).toBeCloseTo(expected, 6);
        });
      });
    }
  });

  it("handles UserUnit, view box fallback and inverse viewport mapping", () => {
    expect(
      pageViewBox({ x: 0, y: 0, width: 100, height: 200 }, { x: 10, y: 10, width: 50, height: 50 }),
    ).toEqual([10, 10, 60, 60]);
    expect(
      pageViewBox(
        { x: 0, y: 0, width: 100, height: 200 },
        { x: 200, y: 200, width: 10, height: 10 },
      ),
    ).toEqual([0, 0, 100, 200]);
    const geometry = pageGeometry({ x: 0, y: 0, width: 100, height: 200 }, null, 0, 2);
    expect(geometry.width).toBe(200);
    expect(geometry.height).toBe(400);
    expect(geometry.transform).toEqual([2, 0, 0, -2, 0, 400]);

    for (const rotation of [0, 90, 180, 270]) {
      const rotated = pageGeometry({ x: 10, y: 20, width: 300, height: 200 }, null, rotation, 1.5);
      const pdfPoint = { x: 75, y: 110 };
      const viewport = applyMatrix(rotated.transform, pdfPoint.x, pdfPoint.y);
      const recovered = viewportToPdf(rotated.transform, viewport.x, viewport.y);
      expect(recovered.x).toBeCloseTo(pdfPoint.x, 6);
      expect(recovered.y).toBeCloseTo(pdfPoint.y, 6);
    }
    expect(() => viewportToPdf([0, 0, 0, 0, 0, 0], 1, 1)).toThrow("singular-page-transform");
    expect(() =>
      cropToPdfBbox({ x: 0, y: 0, width: 10, height: 10 }, [1, 0, 0, -1, 0, 100]),
    ).not.toThrow();
  });

  it("maps every crop corner onto the target paper corners for all rotations", () => {
    for (const paper of EXCERPT_PAPERS) {
      for (const orientation of EXCERPT_ORIENTATIONS) {
        const target = paperSizePt(paper, orientation);
        for (const rotation of [0, 90, 180, 270]) {
          const geometry = pageGeometry({ x: 0, y: 0, width: 600, height: 400 }, null, rotation);
          const crop = largestCenteredCrop(
            geometry.width,
            geometry.height,
            target.width / target.height,
          );
          const placement = pdfPlacement(crop, target.width, geometry.transform);
          const bbox = cropToPdfBbox(crop, geometry.transform);
          expect(placement.bbox.left).toBeCloseTo(bbox.left, 6);
          expect(placement.bbox.bottom).toBeCloseTo(bbox.bottom, 6);
          const radians = (placement.angle * Math.PI) / 180;
          const cos = Math.cos(radians);
          const sin = Math.sin(radians);
          const map = (u: number, v: number): { x: number; y: number } => {
            const pdf = viewportToPdf(geometry.transform, u, v);
            const localX = (pdf.x - bbox.left) * placement.scale;
            const localY = (pdf.y - bbox.bottom) * placement.scale;
            return {
              x: placement.x + cos * localX - sin * localY,
              y: placement.y + sin * localX + cos * localY,
            };
          };
          const expected = [
            { u: crop.x, v: crop.y, x: 0, y: target.height },
            { u: crop.x + crop.width, v: crop.y, x: target.width, y: target.height },
            { u: crop.x, v: crop.y + crop.height, x: 0, y: 0 },
            {
              u: crop.x + crop.width,
              v: crop.y + crop.height,
              x: target.width,
              y: 0,
            },
          ];
          for (const corner of expected) {
            const point = map(corner.u, corner.v);
            expect(point.x).toBeCloseTo(corner.x, 5);
            expect(point.y).toBeCloseTo(corner.y, 5);
          }
        }
      }
    }
    expect(() =>
      pdfPlacement({ x: 0, y: 0, width: 0, height: 10 }, 100, [1, 0, 0, -1, 0, 100]),
    ).toThrow("empty-excerpt-crop");
  });
});
