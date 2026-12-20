import { DEFAULT_COLOR, canonicalColor } from "./color";
import type {
  SvgArtwork,
  SvgClipDefinition,
  SvgPathCommand,
  SvgPrimitive,
  SvgStyle,
} from "./svgArtwork";
import { isValidSvgArtwork } from "./svgArtworkValidation";

/**
 * Safe SVG serialization of already-normalized artwork (ADR 0020), used only
 * as the no-canvas fallback thumbnail and preview. Every value is escaped and
 * comes from the closed schema primitives; raw source markup is never input
 * here. An invalid artwork produces an empty string, not a partial document.
 * The root fill matches SVG's initial black fill for omitted paints while the
 * `color` property lets explicit `currentColor` resolve to the item colour.
 */

function escapeAttribute(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function number(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return String(Object.is(value, -0) ? 0 : value);
}

function styleAttributes(style: SvgStyle | undefined): string {
  if (!style) return "";
  const parts: string[] = [];
  if (style.fill !== undefined) parts.push(`fill="${escapeAttribute(style.fill)}"`);
  if (style.stroke !== undefined) parts.push(`stroke="${escapeAttribute(style.stroke)}"`);
  if (style.strokeWidth !== undefined) parts.push(`stroke-width="${number(style.strokeWidth)}"`);
  if (style.opacity !== undefined) parts.push(`opacity="${number(style.opacity)}"`);
  if (style.fillOpacity !== undefined) parts.push(`fill-opacity="${number(style.fillOpacity)}"`);
  if (style.strokeOpacity !== undefined) {
    parts.push(`stroke-opacity="${number(style.strokeOpacity)}"`);
  }
  if (style.fillRule) parts.push(`fill-rule="${style.fillRule}"`);
  if (style.lineCap) parts.push(`stroke-linecap="${style.lineCap}"`);
  if (style.lineJoin) parts.push(`stroke-linejoin="${style.lineJoin}"`);
  if (style.dashArray?.length) {
    parts.push(`stroke-dasharray="${style.dashArray.map(number).join(" ")}"`);
  }
  if (style.transform) {
    parts.push(`transform="matrix(${style.transform.map(number).join(" ")})"`);
  }
  return parts.length ? ` ${parts.join(" ")}` : "";
}

function idAttribute(primitive: SvgPrimitive): string {
  return primitive.id ? ` id="${escapeAttribute(primitive.id)}"` : "";
}

function clipPathAttribute(primitive: SvgPrimitive): string {
  return primitive.clipPath ? ` clip-path="url(#${escapeAttribute(primitive.clipPath)})"` : "";
}

function commandsData(commands: readonly SvgPathCommand[]): string {
  return commands
    .map((command) => {
      if (command.op === "Z") return "Z";
      return `${command.op} ${command.points
        .map((point) => `${number(point.x)} ${number(point.y)}`)
        .join(" ")}`;
    })
    .join(" ");
}

function pathData(
  primitive: Extract<SvgPrimitive, { type: "path" | "polyline" | "polygon" }>,
): string {
  if (primitive.type === "path") return commandsData(primitive.commands);
  return primitive.points.map((point) => `${number(point.x)},${number(point.y)}`).join(" ");
}

function serializeClip(clip: SvgClipDefinition): string {
  const rule = clip.clipRule === "evenodd" ? "evenodd" : "nonzero";
  return (
    `<clipPath id="${escapeAttribute(clip.id)}" clipPathUnits="userSpaceOnUse">` +
    `<path d="${escapeAttribute(commandsData(clip.commands))}" clip-rule="${rule}"/>` +
    "</clipPath>"
  );
}

function serializePrimitive(primitive: SvgPrimitive): string {
  const common = `${idAttribute(primitive)}${clipPathAttribute(primitive)}${styleAttributes(primitive.style)}`;
  switch (primitive.type) {
    case "group":
      return `<g${common}>${primitive.children.map(serializePrimitive).join("")}</g>`;
    case "path":
      return `<path${common} d="${escapeAttribute(pathData(primitive))}"/>`;
    case "rect": {
      const rx = primitive.rx !== undefined ? ` rx="${number(primitive.rx)}"` : "";
      const ry = primitive.ry !== undefined ? ` ry="${number(primitive.ry)}"` : "";
      return `<rect${common} x="${number(primitive.x)}" y="${number(primitive.y)}" width="${number(
        primitive.width,
      )}" height="${number(primitive.height)}"${rx}${ry}/>`;
    }
    case "circle":
      return `<circle${common} cx="${number(primitive.cx)}" cy="${number(primitive.cy)}" r="${number(
        primitive.r,
      )}"/>`;
    case "ellipse":
      return `<ellipse${common} cx="${number(primitive.cx)}" cy="${number(primitive.cy)}" rx="${number(
        primitive.rx,
      )}" ry="${number(primitive.ry)}"/>`;
    case "line":
      return `<line${common} x1="${number(primitive.x1)}" y1="${number(primitive.y1)}" x2="${number(
        primitive.x2,
      )}" y2="${number(primitive.y2)}"/>`;
    case "polyline":
    case "polygon":
      return `<${primitive.type}${common} points="${escapeAttribute(pathData(primitive))}"/>`;
  }
}

/** Serializes normalized artwork into a self-contained safe SVG string. */
export function svgArtworkToSvgText(
  artwork: SvgArtwork | null | undefined,
  options: { defaultColor?: string } = {},
): string {
  if (!artwork || !isValidSvgArtwork(artwork)) return "";
  const color = canonicalColor(options.defaultColor) ?? DEFAULT_COLOR;
  const viewBox = `${number(artwork.viewBox.x)} ${number(artwork.viewBox.y)} ${number(
    artwork.viewBox.width,
  )} ${number(artwork.viewBox.height)}`;
  const clips = artwork.clips ?? [];
  const defs = clips.length ? `<defs>${clips.map(serializeClip).join("")}</defs>` : "";
  const rootClip = artwork.clipPath
    ? ` clip-path="url(#${escapeAttribute(artwork.clipPath)})"`
    : "";
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' +
    viewBox +
    '" fill="#000000" color="' +
    color +
    '"' +
    rootClip +
    ">" +
    defs +
    artwork.elements.map(serializePrimitive).join("") +
    "</svg>"
  );
}

/** Data URL fallback built only from normalized sanitized primitives. */
export function svgArtworkToDataUrl(
  artwork: SvgArtwork | null | undefined,
  options: { defaultColor?: string } = {},
): string | null {
  const text = svgArtworkToSvgText(artwork, options);
  if (!text) return null;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`;
}
