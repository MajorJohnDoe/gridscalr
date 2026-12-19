/**
 * Raw SVG raster pipeline (ADR 0021, Phase 3): quantized sizing, bounded LRU
 * cache, native IPC client, single-flight scheduler and canvas/PNG/thumbnail/
 * PDF adapters. Other modules import only this public surface.
 */

export {
  RAW_SVG_BUCKETS,
  RAW_SVG_EXPORT_DPI,
  RAW_SVG_MAX_PIXELS,
  RAW_SVG_MAX_PNG_BYTES,
  RAW_SVG_MAX_SIDE,
  RAW_SVG_PREVIEW_BUCKET,
  RAW_SVG_RASTER_CACHE_BYTES,
  RAW_SVG_RASTER_INVALID_ASSET_CODE,
  RAW_SVG_RASTER_SETTLE_MS,
  RAW_SVG_RASTER_SINGLE_ENTRY_BYTES,
  RAW_SVG_RASTER_TIMEOUT_CODE,
  RAW_SVG_RASTER_UNAVAILABLE_CODE,
  RAW_SVG_RENDERER_VERSION,
  RAW_SVG_RENDER_TIMEOUT_MS,
  capRasterBox,
  displayRasterTarget,
  exportRasterTarget,
  fittedRasterDimensions,
  normalizeRawSvgDefaultColor,
  rasterByteSize,
  rawSvgAssetSource,
  rawSvgRasterGroupKey,
  rawSvgRasterKey,
  rawSvgSourceFromFields,
  selectRasterCacheEvictions,
  selectRawSvgBucket,
  type RawSvgAssetSource,
  type RawSvgDisplayInput,
  type RawSvgDisplayTarget,
  type RawSvgIntrinsicSize,
  type RawSvgRasterCacheMeta,
  type RawSvgRasterClient,
  type RawSvgRasterFailure,
  type RawSvgRasterLookupInput,
  type RawSvgRasterTarget,
  type RawSvgRenderIpcRequest,
} from "./model";
export { parsePngDimensions, validateRasterPng, type PngDimensions } from "./png";
export {
  RawSvgRasterCache,
  releaseRasterBitmap,
  type RawSvgRasterBitmap,
  type RawSvgRasterEntry,
  type RawSvgRasterStats,
} from "./cache";
export { RawSvgRenderScheduler } from "./scheduler";
export { RawSvgRasterController, rawSvgRasterController } from "./controller";
export {
  defaultRawSvgInspectClient,
  defaultRawSvgRasterClient,
  inspectRawSvg,
  inspectRawSvgInfo,
  rawSvgRendererAvailable,
  type RawSvgInfo,
  type RawSvgInspectClient,
  type RawSvgInspectOptions,
  type RawSvgInspectOutcome,
} from "./ipc";
export type {
  RawSvgDisplayLookupRequest,
  RawSvgNotice,
  RawSvgRasterControllerOptions,
  RawSvgRenderOutcome,
  RawSvgRenderRequest,
} from "./types";
export { collectVisibleRawSvgItems, type RawSvgProjectItem, type RawSvgProjectScan } from "./items";
export {
  planRawSvgRenderGroups,
  renderRawSvgGroups,
  type RawSvgGroupRenderer,
  type RawSvgRenderGroup,
  type RawSvgRenderPlan,
  type RawSvgRenderedGroup,
} from "./groups";
export { prepareRawSvgPageRasters, type RawSvgPageView } from "./prepare";
export {
  rawSvgExportFailureMessage,
  rawSvgFailureReason,
  type RawSvgExportFailure,
} from "./messages";
export { installRawSvgRasterNotices } from "./notices";
