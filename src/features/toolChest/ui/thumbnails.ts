import type { ToolChestTool } from "../../../model/types";
import { el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import { TOOL_TYPE_META } from "../model/tool";
import { localizeTokenTemplate } from "../model/tokens";

/**
 * Tile previews for Phase 1 tools: no image assets exist yet, so a preview
 * is a small vector sketch of a copy template's geometry, the resolved
 * token text for text/stamp tools, or the type icon. Rendering is pure
 * presentation over the stored snapshot.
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

export function toolPreviewElement(tool: ToolChestTool): HTMLElement {
  const wrap = el("div", "toolchest-tile-preview");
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
