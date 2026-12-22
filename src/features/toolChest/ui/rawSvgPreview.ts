import { bytesToBase64 } from "../../../io/base64";
import { el } from "../../../ui/dom";
import { RAW_SVG_TOOL_PREVIEW_COLOR } from "../model/rawSvgTool";

/**
 * Synchronous raster preview for a confirmed raw SVG fallback result (ADR 0021,
 * Phase 4). The PNG bytes were produced by the native renderer before the
 * confirmed write; this module only turns that already-validated PNG into an
 * Image source. Raw markup is never inserted into the DOM or an Image source.
 */

export const RAW_SVG_PREVIEW_COLOR = RAW_SVG_TOOL_PREVIEW_COLOR;

export interface RawSvgPreviewOptions {
  className?: string;
}

export function rawSvgPreviewElement(
  png: Uint8Array | null | undefined,
  options: RawSvgPreviewOptions = {},
): HTMLElement {
  const wrap = el("span", options.className ?? "toolchest-raw-preview d-result-preview");
  if (!(png instanceof Uint8Array) || png.byteLength < 24 || png[0] !== 0x89 || png[1] !== 0x50) {
    wrap.dataset.rawPreview = "failed";
    return wrap;
  }
  const image = document.createElement("img");
  image.className = "toolchest-raw-preview-img";
  image.alt = "";
  image.setAttribute("aria-hidden", "true");
  image.src = `data:image/png;base64,${bytesToBase64(png)}`;
  wrap.append(image);
  wrap.dataset.rawPreview = "ready";
  return wrap;
}
