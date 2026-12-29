/**
 * Public surface for the page-excerpt foundation feature.
 *
 * Creates a new A4/A3/A2 page from a selected area of an existing PDF/TIF
 * drawing. It reuses the existing managed-PDF document storage and PDF.js
 * rendering; the source drawing is never modified.
 */
export {
  EXCERPT_ORIENTATIONS,
  EXCERPT_PAPERS,
  MM_TO_PT,
  defaultOrientationFor,
  paperAspect,
  paperSizePt,
} from "./model/paper";
export type { ExcerptOrientation, ExcerptPaper, PaperSize } from "./model/paper";
export {
  CROP_HANDLES,
  clampCrop,
  cropHandlePoint,
  largestCenteredCrop,
  moveCrop,
  refitCropAspect,
  resizeCropByStep,
  resizeCropToPointer,
} from "./model/crop";
export type { CropHandle, CropRect } from "./model/crop";
export {
  cropToPdfBbox,
  pageGeometry,
  pageViewBox,
  pdfPlacement,
  viewportToPdf,
} from "./model/geometry";
export type {
  PageGeometry,
  PdfBoundingBox,
  PdfBox,
  PdfMatrix,
  PdfPlacement,
} from "./model/geometry";
export {
  MAX_VIEW_ZOOM,
  MIN_VIEW_ZOOM,
  fitView,
  panView,
  pinchView,
  sourceToStage,
  stageToSource,
  zoomViewAt,
} from "./model/view";
export type { ExcerptView, ViewPoint } from "./model/view";
export { deriveExcerptScale } from "./model/scale";
export type { DerivedExcerptScale } from "./model/scale";
export {
  excerptDocumentName,
  excerptFileName,
  safeExcerptFileBase,
  sourceStem,
} from "./model/document";
export { sourcePdfBytes } from "./io/source";
export { buildExcerptPdf, buildExcerptPdfResult } from "./io/derivePdf";
export type { BuildExcerptPdfOptions, ExcerptPdfResult } from "./io/derivePdf";
export { renderSourcePreview } from "./io/preview";
export type { SourcePreview, SourcePreviewTask } from "./io/preview";
export {
  clearAllPendingExcerpts,
  clearDocumentExcerpt,
  clearPendingExcerpt,
  embeddedExcerptBytes,
  excerptDocumentBytes,
  materializeProjectCopyExcerpts,
  materializeProjectExcerpts,
  pendingExcerptBytes,
  persistExcerptDocument,
  restorePendingExcerpts,
  retainPendingExcerpts,
  serializeProjectCopyWithExcerpts,
  snapshotPendingExcerpts,
  storePendingExcerpt,
  writeExcerptToProject,
} from "./io/managedStore";
export type { ExcerptWriteOptions, PendingExcerptSnapshot } from "./io/managedStore";
export { openExcerptCropDialog } from "./ui/cropDialog";
export type { CropDialogOptions } from "./ui/cropDialog";
export { runAddPageExcerpt } from "./controller/addPage";
export type { ExcerptAddHost } from "./controller/addPage";
export { runNewProjectExcerpt } from "./controller/newProject";
export type { ExcerptProjectHost } from "./controller/newProject";
export type { ExcerptCropSelection, ExcerptSourcePage } from "./sourcePage";
