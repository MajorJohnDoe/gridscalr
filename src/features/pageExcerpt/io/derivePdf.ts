import { EncryptedPDFError, PDFDocument, PDFNumber, degrees, PDFName } from "pdf-lib";
import { clampCrop, type CropRect } from "../model/crop";
import { pageGeometry, pdfPlacement } from "../model/geometry";
import {
  paperAspect,
  paperSizePt,
  type ExcerptOrientation,
  type ExcerptPaper,
} from "../model/paper";
import { t } from "../../../i18n";

export interface BuildExcerptPdfOptions {
  sourceBytes: Uint8Array;
  /** 1-based source page. */
  sourcePage: number;
  /** Crop frame in the source page's display (viewport scale 1) coordinates. */
  crop: CropRect;
  paper: ExcerptPaper;
  orientation: ExcerptOrientation;
}

function pageUserUnit(page: {
  node: { getInheritableAttribute(name: PDFName): unknown; get(name: PDFName): unknown };
  doc: { context: { lookup(value: unknown): unknown } };
}): number {
  try {
    const raw =
      page.node.getInheritableAttribute(PDFName.of("UserUnit")) ??
      page.node.get(PDFName.of("UserUnit"));
    if (!raw) return 1;
    const value = page.doc.context.lookup(raw);
    if (value instanceof PDFNumber) {
      const number = value.asNumber();
      if (Number.isFinite(number) && number > 0) return number;
    }
  } catch {
    // Fall back to the PDF default when the raw entry is unreadable.
  }
  return 1;
}

/**
 * Derives a one-page PDF for an excerpt. The source page is embedded as a
 * Form XObject (vector content and text remain selectable) inside a bounding
 * box that represents the selected crop, then scaled/rotated onto the target
 * paper. The source bytes are never modified.
 */
export interface ExcerptPdfResult {
  bytes: Uint8Array;
  /** Effective crop after clamping to the source page and target aspect. */
  crop: CropRect;
}

function isEncryptedPdfError(error: unknown): boolean {
  if (error instanceof EncryptedPDFError) return true;
  if (typeof error !== "object" || error === null) return false;
  const record = error as { name?: unknown; message?: unknown };
  if (record.name === "EncryptedPDFError") return true;
  return (
    typeof record.message === "string" && /PDFDocument\.load.*is encrypted/i.test(record.message)
  );
}

export async function buildExcerptPdfResult(
  options: BuildExcerptPdfOptions,
): Promise<ExcerptPdfResult> {
  let source: PDFDocument;
  try {
    source = await PDFDocument.load(options.sourceBytes.slice());
  } catch (error) {
    if (isEncryptedPdfError(error)) {
      throw new Error(t("pageExcerpt.encryptedSource"), { cause: error });
    }
    throw error;
  }
  const pages = source.getPages();
  const index = Math.round(options.sourcePage) - 1;
  if (!Number.isInteger(index) || index < 0 || index >= pages.length) {
    throw new Error(t("pageExcerpt.invalidSourcePage"));
  }
  const sourcePage = pages[index];
  const geometry = pageGeometry(
    sourcePage.getMediaBox(),
    sourcePage.getCropBox(),
    sourcePage.getRotation().angle,
    pageUserUnit(sourcePage),
  );
  const aspect = paperAspect(options.paper, options.orientation);
  const crop = clampCrop(options.crop, geometry.width, geometry.height, aspect);
  if (!(crop.width > 0) || !(crop.height > 0)) {
    throw new Error(t("pageExcerpt.invalidCrop"));
  }
  const target = paperSizePt(options.paper, options.orientation);
  const placement = pdfPlacement(crop, target.width, geometry.transform);

  const output = await PDFDocument.create();
  output.setProducer("GridScalr");
  output.setCreator("GridScalr");
  const embedded = await output.embedPage(sourcePage, placement.bbox);
  const targetPage = output.addPage([target.width, target.height]);
  targetPage.drawPage(embedded, {
    x: placement.x,
    y: placement.y,
    xScale: placement.scale,
    yScale: placement.scale,
    rotate: degrees(placement.angle),
  });
  return { bytes: await output.save(), crop };
}

/** Builds the one-page excerpt PDF; see `buildExcerptPdfResult`. */
export async function buildExcerptPdf(options: BuildExcerptPdfOptions): Promise<Uint8Array> {
  return (await buildExcerptPdfResult(options)).bytes;
}
