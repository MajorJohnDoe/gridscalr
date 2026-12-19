/**
 * Canvas wiring for the shared raw SVG raster controller: viewport bounds,
 * the item render callback and retry/invalidate edges on explicit store
 * changes. Kept out of `CanvasView.ts` so the integration file stays wiring.
 */

import { rawSvgRasterController, type RawSvgRasterLookupInput } from "../features/rawSvgRaster";
import type { Bounds } from "../model/geometry";
import { visiblePageBounds, type Viewport } from "./viewport";

const RAW_SVG_VIEW_CULL_MARGIN = 120;

export function rawSvgViewportBounds(view: Viewport, width: number, height: number): Bounds {
  return visiblePageBounds(view, width, height, RAW_SVG_VIEW_CULL_MARGIN);
}

export function createRawSvgRasterLookup(
  context: () => { zoom: number; dpr: number; gesture: boolean; onReady: () => void },
): (input: RawSvgRasterLookupInput) => CanvasImageSource | null {
  return (input) => {
    const { zoom, dpr, gesture, onReady } = context();
    return rawSvgRasterController.lookupDisplay({ ...input, zoom, dpr, gesture, onReady });
  };
}

/** Retries failed buckets on a new explicit selection and invalidates on page change. */
export function syncRawSvgDisplayForReason(
  reason: string,
  readOnly: boolean,
  pageChanged: boolean,
): void {
  if (readOnly) return;
  if (reason === "selection") rawSvgRasterController.retryRaster();
  if (pageChanged) rawSvgRasterController.invalidateView();
}
