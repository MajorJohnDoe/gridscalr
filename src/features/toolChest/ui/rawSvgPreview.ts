import { bytesToBase64 } from "../../../io/base64";
import type { ContentResource } from "../../../model/types";
import { el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import {
  RAW_SVG_PREVIEW_BUCKET,
  normalizeRawSvgDefaultColor,
  rawSvgRasterController,
  rawSvgSourceFromFields,
  type RawSvgRenderOutcome,
  type RawSvgRenderRequest,
} from "../../rawSvgRaster";

/**
 * Raster preview for a confirmed raw SVG fallback result (ADR 0021, Phase 4).
 * Requests the native controller at the 256 px preview bucket with an explicit
 * default colour and shows only the returned PNG data URL. Raw source markup is
 * never inserted into the DOM or an Image source.
 */

export const RAW_SVG_PREVIEW_COLOR = "#7aa2f7";

export interface RawSvgPreviewOptions {
  color?: string;
  className?: string;
  render?: (request: RawSvgRenderRequest) => Promise<RawSvgRenderOutcome>;
}

export function rawSvgPreviewElement(
  resource: ContentResource | null | undefined,
  options: RawSvgPreviewOptions = {},
): HTMLElement {
  const wrap = el("span", options.className ?? "toolchest-raw-preview");
  if (!resource || resource.kind !== "rawSvg" || resource.mime !== "image/svg+xml") {
    wrap.dataset.rawSvgMissing = "true";
    return wrap;
  }
  const source = rawSvgSourceFromFields({
    sha256: resource.sha256,
    data: resource.data,
    width: resource.width,
    height: resource.height,
  });
  if (!source) {
    wrap.dataset.rawSvgMissing = "true";
    return wrap;
  }
  const placeholder = el("span", "toolchest-raw-preview-placeholder");
  placeholder.innerHTML = icon("pen", 16);
  placeholder.setAttribute("aria-hidden", "true");
  wrap.append(placeholder);
  wrap.dataset.rawPreview = "pending";
  const color =
    normalizeRawSvgDefaultColor(options.color ?? RAW_SVG_PREVIEW_COLOR) ?? RAW_SVG_PREVIEW_COLOR;
  const render =
    options.render ??
    ((request: RawSvgRenderRequest) => rawSvgRasterController.renderRaster(request));
  void render({
    sha256: source.sha256,
    data: source.data,
    width: source.width,
    height: source.height,
    targetWidth: RAW_SVG_PREVIEW_BUCKET,
    targetHeight: RAW_SVG_PREVIEW_BUCKET,
    color,
  })
    .then((outcome) => {
      if (!wrap.isConnected) return;
      if (!outcome.ok) {
        wrap.dataset.rawPreview = "failed";
        return;
      }
      const image = document.createElement("img");
      image.className = "toolchest-raw-preview-img";
      image.alt = "";
      image.setAttribute("aria-hidden", "true");
      image.src = `data:image/png;base64,${bytesToBase64(outcome.entry.png)}`;
      wrap.replaceChildren(image);
      wrap.dataset.rawPreview = "ready";
    })
    .catch(() => {
      wrap.dataset.rawPreview = "failed";
    });
  return wrap;
}
