import { degrees, PDFDocument, StandardFonts } from "pdf-lib";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import type { PdfMatrix } from "../../src/features/pageExcerpt/model/geometry";

export async function syntheticPdf(
  options: {
    width?: number;
    height?: number;
    rotation?: number;
    cropBox?: [number, number, number, number];
    text?: string;
  } = {},
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([options.width ?? 400, options.height ?? 300]);
  if (options.rotation) page.setRotation(degrees(options.rotation));
  if (options.cropBox) page.setCropBox(...options.cropBox);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  page.drawText(options.text ?? "EXCERPT VECTOR", {
    x: 100,
    y: 140,
    size: 14,
    font,
  });
  page.drawRectangle({ x: 30, y: 30, width: 120, height: 60, borderWidth: 2 });
  return doc.save();
}

export async function withPdfjs<T>(
  bytes: Uint8Array,
  run: (doc: pdfjs.PDFDocumentProxy) => Promise<T>,
): Promise<T> {
  const task = pdfjs.getDocument({ data: bytes.slice(), disableFontFace: true });
  const doc = await task.promise;
  try {
    return await run(doc);
  } finally {
    await task.destroy();
  }
}

export function applyMatrix(
  matrix: PdfMatrix | number[],
  x: number,
  y: number,
): { x: number; y: number } {
  const [a, b, c, d, e, f] = matrix;
  return { x: a * x + c * y + e, y: b * x + d * y + f };
}
