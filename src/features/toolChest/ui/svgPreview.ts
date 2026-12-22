import { svgArtworkToDataUrl } from "../../../model/svgMarkup";
import type { SvgArtwork } from "../../../model/svgArtwork";
import { el } from "../../../ui/dom";

/**
 * Small safe preview for SVG result dialogs, built from the normalized
 * sanitized artwork (never the source file or raw markup).
 */

export function svgArtworkPreview(
  artwork: SvgArtwork | null | undefined,
  className = "toolchest-svg-preview d-result-preview",
): HTMLElement {
  const wrap = el("span", className);
  const dataUrl = svgArtworkToDataUrl(artwork);
  if (!dataUrl) return wrap;
  const image = el("img", "toolchest-svg-preview-img") as HTMLImageElement;
  image.alt = "";
  image.setAttribute("aria-hidden", "true");
  image.src = dataUrl;
  wrap.append(image);
  return wrap;
}
