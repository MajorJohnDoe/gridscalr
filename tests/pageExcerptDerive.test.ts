import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { t } from "../src/i18n";
import { largestCenteredCrop } from "../src/features/pageExcerpt/model/crop";
import { pageGeometry } from "../src/features/pageExcerpt/model/geometry";
import {
  EXCERPT_ORIENTATIONS,
  EXCERPT_PAPERS,
  paperAspect,
  paperSizePt,
} from "../src/features/pageExcerpt/model/paper";
import { buildExcerptPdf } from "../src/features/pageExcerpt/io/derivePdf";
import { sourcePdfBytes } from "../src/features/pageExcerpt/io/source";
import { syntheticPdf, withPdfjs } from "./helpers/pageExcerptPdf";

function encryptedPdf(): Uint8Array {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>",
    "<< /Filter /Standard /V 1 /R 2 /O <00> /U <00> /P -4 >>",
  ];
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, index) => {
    offsets.push(Buffer.byteLength(out, "utf8"));
    out += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out, "utf8");
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) out += `${String(offset).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Encrypt 4 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(out);
}

describe("page excerpt PDF derivation", () => {
  it("builds one target-sized page for every paper and preserves vector text", async () => {
    const source = await syntheticPdf({ text: "EXCERPT VECTOR TEXT" });
    const before = source.slice();
    for (const paper of EXCERPT_PAPERS) {
      for (const orientation of EXCERPT_ORIENTATIONS) {
        const target = paperSizePt(paper, orientation);
        const geometry = pageGeometry({ x: 0, y: 0, width: 400, height: 300 }, null, 0);
        const crop = largestCenteredCrop(
          geometry.width,
          geometry.height,
          target.width / target.height,
        );
        const derived = await buildExcerptPdf({
          sourceBytes: source,
          sourcePage: 1,
          crop,
          paper,
          orientation,
        });
        const loaded = await PDFDocument.load(derived);
        expect(loaded.getPageCount()).toBe(1);
        const page = loaded.getPage(0);
        expect(page.getWidth()).toBeCloseTo(target.width, 3);
        expect(page.getHeight()).toBeCloseTo(target.height, 3);
        await withPdfjs(derived, async (doc) => {
          const viewPage = await doc.getPage(1);
          const viewport = viewPage.getViewport({ scale: 1 });
          expect(viewport.width).toBeCloseTo(target.width, 3);
          expect(viewport.height).toBeCloseTo(target.height, 3);
          const content = await viewPage.getTextContent();
          const text = content.items.map((item) => ("str" in item ? item.str : "")).join(" ");
          expect(text).toContain("EXCERPT VECTOR TEXT");
          const operators = await viewPage.getOperatorList();
          expect(operators.fnArray.length).toBeGreaterThan(5);
        });
      }
    }
    expect(source).toEqual(before);
  });

  it("preserves fixture text and vector operators and rejects invalid requests", async () => {
    const fixture = new Uint8Array(await readFile("fixtures/industrial-plan.pdf"));
    const before = fixture.slice();
    const sourceDoc = await PDFDocument.load(fixture.slice());
    const sourcePage = sourceDoc.getPage(0);
    const geometry = pageGeometry(
      sourcePage.getMediaBox(),
      sourcePage.getCropBox(),
      sourcePage.getRotation().angle,
    );
    const crop = largestCenteredCrop(
      geometry.width,
      geometry.height,
      paperAspect("A3", "landscape"),
    );
    const derived = await buildExcerptPdf({
      sourceBytes: fixture,
      sourcePage: 1,
      crop,
      paper: "A3",
      orientation: "landscape",
    });
    await withPdfjs(derived, async (doc) => {
      const page = await doc.getPage(1);
      const content = await page.getTextContent();
      const text = content.items.map((item) => ("str" in item ? item.str : "")).join(" ");
      expect(text).toContain("GROUND FLOOR PLAN");
      expect(content.items.length).toBeGreaterThan(8);
      const operators = await page.getOperatorList();
      expect(operators.fnArray.length).toBeGreaterThan(100);
    });
    expect(fixture).toEqual(before);

    await expect(
      buildExcerptPdf({
        sourceBytes: fixture,
        sourcePage: 99,
        crop,
        paper: "A4",
        orientation: "portrait",
      }),
    ).rejects.toThrow();
    await expect(
      buildExcerptPdf({
        sourceBytes: fixture,
        sourcePage: 1,
        crop: { x: 0, y: 0, width: 0, height: 0 },
        paper: "A4",
        orientation: "portrait",
      }),
    ).rejects.toThrow();
  });

  it("derives a rotated page crop and keeps the source bytes immutable", async () => {
    const source = await syntheticPdf({
      width: 400,
      height: 300,
      rotation: 90,
      cropBox: [10, 20, 360, 260],
      text: "ROTATED EXCERPT",
    });
    const before = source.slice();
    const sourceDoc = await PDFDocument.load(source.slice());
    const sourcePage = sourceDoc.getPage(0);
    const geometry = pageGeometry(
      sourcePage.getMediaBox(),
      sourcePage.getCropBox(),
      sourcePage.getRotation().angle,
    );
    const target = paperSizePt("A4", "portrait");
    const crop = largestCenteredCrop(geometry.width, geometry.height, target.width / target.height);
    const derived = await buildExcerptPdf({
      sourceBytes: source,
      sourcePage: 1,
      crop,
      paper: "A4",
      orientation: "portrait",
    });
    await withPdfjs(derived, async (doc) => {
      const page = await doc.getPage(1);
      const viewport = page.getViewport({ scale: 1 });
      expect(viewport.width).toBeCloseTo(target.width, 3);
      expect(viewport.height).toBeCloseTo(target.height, 3);
      const content = await page.getTextContent();
      const text = content.items.map((item) => ("str" in item ? item.str : "")).join(" ");
      expect(text).toContain("ROTATED EXCERPT");
    });
    expect(source).toEqual(before);
  });

  it("rejects password-protected PDFs with a localized explanation", async () => {
    const encrypted = encryptedPdf();
    const before = encrypted.slice();
    const crop = { x: 0, y: 0, width: 200, height: 150 };
    await expect(
      buildExcerptPdf({
        sourceBytes: encrypted,
        sourcePage: 1,
        crop,
        paper: "A4",
        orientation: "portrait",
      }),
    ).rejects.toThrow(t("pageExcerpt.encryptedSource"));
    expect(encrypted).toEqual(before);
  });

  it("converts TIF sources through the derived-PDF path without touching the scan", async () => {
    const tif = new Uint8Array(await readFile("fixtures/tiff/rgb8-deflate.tif"));
    const before = tif.slice();
    const pdf = await sourcePdfBytes(tif);
    expect(pdf).not.toBe(tif);
    expect(new TextDecoder().decode(pdf.slice(0, 5))).toBe("%PDF-");
    expect(tif).toEqual(before);

    const geometry = pageGeometry({ x: 0, y: 0, width: 200, height: 150 }, null, 0);
    const target = paperSizePt("A4", "landscape");
    const crop = largestCenteredCrop(geometry.width, geometry.height, target.width / target.height);
    const derived = await buildExcerptPdf({
      sourceBytes: pdf,
      sourcePage: 1,
      crop,
      paper: "A4",
      orientation: "landscape",
    });
    const loaded = await PDFDocument.load(derived);
    expect(loaded.getPageCount()).toBe(1);
    expect(loaded.getPage(0).getWidth()).toBeCloseTo(target.width, 3);
    expect(tif).toEqual(before);

    const plainPdf = new Uint8Array([1, 2, 3]);
    expect(await sourcePdfBytes(plainPdf)).toBe(plainPdf);
  });
});
