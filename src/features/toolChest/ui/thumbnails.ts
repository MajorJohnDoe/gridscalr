import { t } from "../../../i18n";
import type { ToolChestTool } from "../../../model/types";
import { el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import { TOOL_TYPE_META } from "../model/tool";
import { fieldSetToolSummary } from "../model/fieldSetTool";
import { selectionToolSummary } from "../model/selectionTool";
import { localizeTokenTemplate } from "../model/tokens";
import type { ToolChestSource } from "../model/sourceFilter";
import { resolveImageToolResource } from "../imageResources";
import { cachedImageThumbnail } from "../io/imageThumbnails";
import { resolveSvgToolResource } from "../svgResources";
import { cachedRawSvgThumbnail } from "../io/rawSvgThumbnails";
import { cachedSvgThumbnail } from "../io/svgThumbnails";
import { isRawSvgTool } from "../model/rawSvgTool";

/**
 * Tile previews: a small vector sketch of a copy template's geometry, the
 * resolved token text for text/stamp tools, the type icon, or a resource-
 * backed image thumbnail loaded lazily from the evictable thumbnail cache.
 */

function normalizedPoints(tool: ToolChestTool): Array<{ x: number; y: number }> | null {
  const points = tool.payload?.itemTemplate?.points;
  if (!points || points.length === 0) return null;
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const spanX = Math.max(...xs) - minX || 1;
  const spanY = Math.max(...ys) - minY || 1;
  return points.map((p) => ({
    x: 4 + ((p.x - minX) / spanX) * 40,
    y: 4 + ((p.y - minY) / spanY) * 24,
  }));
}

function imagePreviewElement(
  wrap: HTMLElement,
  tool: ToolChestTool,
  source?: ToolChestSource,
): void {
  wrap.classList.add("toolchest-tile-preview-image");
  const resource = source ? resolveImageToolResource(tool, source) : null;
  if (!resource) {
    wrap.dataset.imageMissing = "true";
    wrap.innerHTML = icon(TOOL_TYPE_META[tool.type].badgeIcon, 22);
    return;
  }
  const placeholder = el("span", "toolchest-tile-thumb-placeholder");
  placeholder.innerHTML = icon(TOOL_TYPE_META[tool.type].badgeIcon, 22);
  wrap.append(placeholder);
  void cachedImageThumbnail(resource)
    .then((src) => {
      if (!wrap.isConnected || !src) return;
      const image = document.createElement("img");
      image.className = "toolchest-tile-thumb";
      image.alt = "";
      image.setAttribute("aria-hidden", "true");
      image.src = src;
      wrap.replaceChildren(image);
    })
    .catch(() => undefined);
}

function svgPreviewElement(wrap: HTMLElement, tool: ToolChestTool, source?: ToolChestSource): void {
  wrap.classList.add("toolchest-tile-preview-image", "toolchest-tile-preview-svg");
  const rawSvg = isRawSvgTool(tool);
  if (rawSvg) wrap.classList.add("toolchest-tile-preview-raw");
  const resource = source ? resolveSvgToolResource(tool, source) : null;
  if (!resource) {
    if (rawSvg) wrap.dataset.rawSvgMissing = "true";
    else wrap.dataset.svgMissing = "true";
    wrap.innerHTML = icon(TOOL_TYPE_META[tool.type].badgeIcon, 22);
    return;
  }
  const placeholder = el("span", "toolchest-tile-thumb-placeholder");
  placeholder.innerHTML = icon(TOOL_TYPE_META[tool.type].badgeIcon, 22);
  wrap.append(placeholder);
  const load =
    resource.kind === "rawSvg" ? cachedRawSvgThumbnail(resource) : cachedSvgThumbnail(resource);
  void load
    .then((src) => {
      if (!wrap.isConnected || !src) return;
      const image = document.createElement("img");
      image.className = "toolchest-tile-thumb";
      image.alt = "";
      image.setAttribute("aria-hidden", "true");
      image.src = src;
      wrap.replaceChildren(image);
    })
    .catch(() => undefined);
}

export function toolPreviewElement(tool: ToolChestTool, source?: ToolChestSource): HTMLElement {
  const wrap = el("div", "toolchest-tile-preview");
  if (tool.type === "image") {
    imagePreviewElement(wrap, tool, source);
    return wrap;
  }
  if (tool.type === "svg") {
    svgPreviewElement(wrap, tool, source);
    return wrap;
  }
  if (tool.type === "selection") {
    wrap.classList.add("toolchest-tile-preview-selection");
    const summary = selectionToolSummary(tool);
    if (!summary) {
      wrap.dataset.selectionMissing = "true";
      wrap.innerHTML = icon(TOOL_TYPE_META[tool.type].badgeIcon, 22);
      return wrap;
    }
    const glyph = el("span", "toolchest-tile-selection-icon");
    glyph.innerHTML = icon(TOOL_TYPE_META[tool.type].badgeIcon, 18);
    glyph.setAttribute("aria-hidden", "true");
    wrap.append(
      glyph,
      el(
        "span",
        "toolchest-tile-selection-kind",
        t(
          summary.layerKind === "measure"
            ? "toolChest.selection.kindMeasure"
            : "toolChest.selection.kindDraw",
        ),
      ),
      el(
        "span",
        "toolchest-tile-selection-count",
        t("toolChest.selection.itemCount", { count: summary.count }),
      ),
    );
    return wrap;
  }
  if (tool.type === "fieldSet") {
    wrap.classList.add("toolchest-tile-preview-fieldset");
    const summary = fieldSetToolSummary(tool);
    if (!summary) {
      wrap.dataset.fieldSetMissing = "true";
      wrap.innerHTML = icon(TOOL_TYPE_META[tool.type].badgeIcon, 22);
      return wrap;
    }
    const glyph = el("span", "toolchest-tile-fieldset-icon");
    glyph.innerHTML = icon(TOOL_TYPE_META[tool.type].badgeIcon, 18);
    glyph.setAttribute("aria-hidden", "true");
    wrap.append(
      glyph,
      el("span", "toolchest-tile-fieldset-name", summary.name),
      el(
        "span",
        "toolchest-tile-fieldset-count",
        t("toolChest.fieldSet.fieldCount", { count: summary.fieldCount }),
      ),
    );
    return wrap;
  }
  const template = tool.payload?.itemTemplate;
  const points = normalizedPoints(tool);
  const color = tool.payload?.color ?? template?.color ?? "currentColor";
  if (points && points.length > 1) {
    const close = points.length > 2 ? " Z" : "";
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 48 32");
    svg.setAttribute("class", "toolchest-tile-svg");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute(
      "d",
      `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}` +
        points
          .slice(1)
          .map((p) => ` L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
          .join("") +
        close,
    );
    path.setAttribute("fill", template?.fillColor ?? "none");
    path.setAttribute("stroke", color);
    path.setAttribute("stroke-width", "1.6");
    svg.append(path);
    wrap.append(svg);
  } else if (points && points.length === 1) {
    wrap.innerHTML = icon(TOOL_TYPE_META[tool.type].badgeIcon, 22);
  } else {
    wrap.innerHTML = icon(TOOL_TYPE_META[tool.type].badgeIcon, 22);
  }
  const text =
    tool.payload?.textTemplate ??
    template?.text ??
    (tool.type === "measure" ? tool.payload?.measurementKind : undefined) ??
    (tool.type === "symbol" ? tool.payload?.symbolId : undefined) ??
    "";
  if (text && (tool.type === "stamp" || tool.type === "text")) {
    wrap.append(el("div", "toolchest-tile-text", localizeTokenTemplate(text)));
  }
  return wrap;
}
