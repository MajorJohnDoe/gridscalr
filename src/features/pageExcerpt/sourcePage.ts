import type { PDFPageProxy } from "pdfjs-dist";
import type { CropRect } from "./model/crop";
import type { ExcerptOrientation, ExcerptPaper } from "./model/paper";

/** One selectable source page for the crop dialog. */
export interface ExcerptSourcePage {
  id: string;
  label: string;
  /** 1-based page inside the source PDF whose bytes are derived. */
  pageNumber: number;
  loadPage(): Promise<PDFPageProxy>;
  loadBytes(): Promise<Uint8Array>;
  /** Source drawing name used for the derived document name. */
  sourceName?: string;
  /** Calibrated source page scale in PDF points per metre, when known. */
  pointsPerMeter?: number;
}

export interface ExcerptCropSelection {
  pageId: string;
  crop: CropRect;
  paper: ExcerptPaper;
  orientation: ExcerptOrientation;
  targetWidth: number;
  targetHeight: number;
}
