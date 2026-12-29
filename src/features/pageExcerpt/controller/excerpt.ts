import { createManualCalibration, makeId } from "../../../model/calibration";
import type { DocumentRef, ManualCalibration } from "../../../model/types";
import { sha256Hex } from "../../../io/platform";
import { buildExcerptPdfResult } from "../io/derivePdf";
import type { CropRect } from "../model/crop";
import { excerptDocumentName } from "../model/document";
import { paperSizePt, type ExcerptOrientation, type ExcerptPaper } from "../model/paper";
import { deriveExcerptScale, type DerivedExcerptScale } from "../model/scale";

export interface DeriveExcerptDocumentOptions {
  sourceName: string;
  sourceBytes: Uint8Array;
  sourcePage: number;
  crop: CropRect;
  paper: ExcerptPaper;
  orientation: ExcerptOrientation;
  pointsPerMeter?: number;
}

export interface DerivedExcerptDocument {
  documentRef: DocumentRef;
  bytes: Uint8Array;
  sha256: string;
  calibration?: ManualCalibration;
  scale: DerivedExcerptScale | null;
}

/**
 * Builds the derived single-page PDF and its project document reference. The
 * document starts as a pending reference; saving or immediate persistence
 * turns it into a managed copy in `<project>.drawings/`.
 */
export async function deriveExcerptDocument(
  options: DeriveExcerptDocumentOptions,
): Promise<DerivedExcerptDocument> {
  const built = await buildExcerptPdfResult({
    sourceBytes: options.sourceBytes,
    sourcePage: options.sourcePage,
    crop: options.crop,
    paper: options.paper,
    orientation: options.orientation,
  });
  const bytes = built.bytes;
  const sha256 = await sha256Hex(bytes);
  const target = paperSizePt(options.paper, options.orientation);
  const scale = deriveExcerptScale(options.pointsPerMeter, built.crop.width, target.width);
  const calibration = scale ? createManualCalibration(scale.ratio) : undefined;
  const documentRef: DocumentRef = {
    id: makeId("doc"),
    kind: "pdf",
    name: excerptDocumentName(options.sourceName, options.paper),
    path: null,
    relativePath: null,
    sha256,
    pageCount: 1,
    sizeBytes: bytes.byteLength,
    storage: "reference",
  };
  return { documentRef, bytes, sha256, calibration, scale };
}
