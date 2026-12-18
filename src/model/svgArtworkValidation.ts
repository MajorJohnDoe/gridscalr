import { canonicalJson } from "./assets";
import {
  SVG_COORDINATE_LIMIT,
  SVG_MAX_BYTES,
  SVG_MAX_DEPTH,
  SVG_MAX_ELEMENTS,
  SVG_MAX_PATH_POINTS,
  SVG_VIEWBOX_LIMIT,
  isSafeSvgId,
  isSafeSvgPaint,
  type SvgArtwork,
  type SvgViewBox,
} from "./svgArtwork";
import { validateSvgClipReference, validateSvgClips } from "./svgClipValidation";

/**
 * Structural validation for normalized sanitized-SVG artwork (ADR 0019).
 * Split from the type/limit module so each file stays within the line budget;
 * schema31Integrity, the exchange parser and the scene call `validateSvgArtwork`.
 */

export const SVG_TOP_LEVEL_KEYS: ReadonlySet<string> = new Set([
  "version",
  "viewBox",
  "clips",
  "clipPath",
  "elements",
  "elementCount",
  "pathPointCount",
  "maxDepth",
]);
export const SVG_VIEWBOX_KEYS: ReadonlySet<string> = new Set(["x", "y", "width", "height"]);
export const SVG_STYLE_KEYS: ReadonlySet<string> = new Set([
  "fill",
  "stroke",
  "strokeWidth",
  "opacity",
  "fillOpacity",
  "strokeOpacity",
  "fillRule",
  "lineCap",
  "lineJoin",
  "dashArray",
  "transform",
]);
export const SVG_POINT_KEYS: ReadonlySet<string> = new Set(["x", "y"]);
export const SVG_COMMAND_KEYS: ReadonlySet<string> = new Set(["op", "points"]);
export const SVG_PRIMITIVE_KEYS: Readonly<Record<string, ReadonlySet<string>>> = {
  group: new Set(["type", "id", "style", "clipPath", "children"]),
  path: new Set(["type", "id", "style", "clipPath", "commands"]),
  rect: new Set(["type", "id", "style", "clipPath", "x", "y", "width", "height", "rx", "ry"]),
  circle: new Set(["type", "id", "style", "clipPath", "cx", "cy", "r"]),
  ellipse: new Set(["type", "id", "style", "clipPath", "cx", "cy", "rx", "ry"]),
  line: new Set(["type", "id", "style", "clipPath", "x1", "y1", "x2", "y2"]),
  polyline: new Set(["type", "id", "style", "clipPath", "points"]),
  polygon: new Set(["type", "id", "style", "clipPath", "points"]),
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Strict allowlist: an unknown key is never accepted or silently hashed. */
function hasOnlyKeys(value: Record<string, unknown>, allowed: ReadonlySet<string>): boolean {
  return Object.keys(value).every((key) => allowed.has(key));
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isCoordinate(value: unknown): value is number {
  return isFiniteNumber(value) && Math.abs(value) <= SVG_COORDINATE_LIMIT;
}

function isNonNegative(value: unknown): value is number {
  return isFiniteNumber(value) && value >= 0;
}

function isUnit(value: unknown): value is number {
  return isFiniteNumber(value) && value >= 0 && value <= 1;
}

function validateStyle(style: unknown, codes: Set<string>): void {
  if (style === undefined) return;
  if (typeof style !== "object" || style === null || Array.isArray(style)) {
    codes.add("invalidSvgStyle");
    return;
  }
  const raw = style as Record<string, unknown>;
  if (!hasOnlyKeys(raw, SVG_STYLE_KEYS)) codes.add("invalidSvgStyle");
  if (raw.fill !== undefined && !isSafeSvgPaint(raw.fill)) codes.add("invalidSvgStyle");
  if (raw.stroke !== undefined && !isSafeSvgPaint(raw.stroke)) codes.add("invalidSvgStyle");
  if (raw.strokeWidth !== undefined && !isNonNegative(raw.strokeWidth)) {
    codes.add("invalidSvgStyle");
  }
  if (raw.opacity !== undefined && !isUnit(raw.opacity)) codes.add("invalidSvgStyle");
  if (raw.fillOpacity !== undefined && !isUnit(raw.fillOpacity)) codes.add("invalidSvgStyle");
  if (raw.strokeOpacity !== undefined && !isUnit(raw.strokeOpacity)) codes.add("invalidSvgStyle");
  if (raw.fillRule !== undefined && raw.fillRule !== "nonzero" && raw.fillRule !== "evenodd") {
    codes.add("invalidSvgStyle");
  }
  if (
    raw.lineCap !== undefined &&
    raw.lineCap !== "butt" &&
    raw.lineCap !== "round" &&
    raw.lineCap !== "square"
  ) {
    codes.add("invalidSvgStyle");
  }
  if (
    raw.lineJoin !== undefined &&
    raw.lineJoin !== "miter" &&
    raw.lineJoin !== "round" &&
    raw.lineJoin !== "bevel"
  ) {
    codes.add("invalidSvgStyle");
  }
  if (raw.dashArray !== undefined) {
    if (
      !Array.isArray(raw.dashArray) ||
      raw.dashArray.length > 256 ||
      !raw.dashArray.every(isNonNegative)
    ) {
      codes.add("invalidSvgStyle");
    }
  }
  if (raw.transform !== undefined) {
    if (
      !Array.isArray(raw.transform) ||
      raw.transform.length !== 6 ||
      !raw.transform.every(isFiniteNumber)
    ) {
      codes.add("invalidSvgStyle");
    }
  }
}

function validatePoint(value: unknown, codes: Set<string>): boolean {
  if (!isRecord(value)) {
    codes.add("invalidSvgGeometry");
    return false;
  }
  const point = value as { x?: unknown; y?: unknown };
  if (!hasOnlyKeys(value, SVG_POINT_KEYS)) codes.add("invalidSvgGeometry");
  const ok = isCoordinate(point.x) && isCoordinate(point.y);
  if (!ok) codes.add("invalidSvgGeometry");
  return ok;
}

function validatePrimitive(
  value: unknown,
  depth: number,
  limits: { elements: number[]; points: number[]; maxDepth: number[] },
  codes: Set<string>,
  clipIds: ReadonlySet<string>,
): void {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    codes.add("invalidSvgArtwork");
    return;
  }
  limits.elements[0] += 1;
  limits.maxDepth[0] = Math.max(limits.maxDepth[0], depth);
  if (depth > SVG_MAX_DEPTH) {
    codes.add("invalidSvgDepth");
    return;
  }
  const raw = value as Record<string, unknown>;
  if (raw.id !== undefined && !isSafeSvgId(raw.id)) codes.add("invalidSvgStyle");
  if (raw.clipPath !== undefined) validateSvgClipReference(raw.clipPath, clipIds, codes);
  validateStyle(raw.style, codes);
  const type = raw.type;
  const allowedKeys = typeof type === "string" ? SVG_PRIMITIVE_KEYS[type] : undefined;
  if (allowedKeys && !hasOnlyKeys(raw, allowedKeys)) codes.add("invalidSvgArtwork");
  if (type === "group") {
    if (!Array.isArray(raw.children)) {
      codes.add("invalidSvgArtwork");
      return;
    }
    for (const child of raw.children) {
      validatePrimitive(child, depth + 1, limits, codes, clipIds);
    }
    return;
  }
  if (type === "path") {
    if (!Array.isArray(raw.commands)) {
      codes.add("invalidSvgArtwork");
      return;
    }
    for (const command of raw.commands) {
      if (!isRecord(command)) {
        codes.add("invalidSvgGeometry");
        continue;
      }
      if (!hasOnlyKeys(command, SVG_COMMAND_KEYS)) codes.add("invalidSvgGeometry");
      const entry = command as { op?: unknown; points?: unknown };
      const expected =
        entry.op === "M" || entry.op === "L"
          ? 1
          : entry.op === "Q"
            ? 2
            : entry.op === "C"
              ? 3
              : entry.op === "Z"
                ? 0
                : -1;
      if (expected < 0 || !Array.isArray(entry.points) || entry.points.length !== expected) {
        codes.add("invalidSvgGeometry");
        continue;
      }
      limits.points[0] += entry.points.length;
      for (const point of entry.points) validatePoint(point, codes);
    }
    return;
  }
  if (type === "rect") {
    if (
      !isCoordinate(raw.x) ||
      !isCoordinate(raw.y) ||
      !isNonNegative(raw.width) ||
      !isNonNegative(raw.height) ||
      (raw.rx !== undefined && !isNonNegative(raw.rx)) ||
      (raw.ry !== undefined && !isNonNegative(raw.ry))
    ) {
      codes.add("invalidSvgGeometry");
    }
    return;
  }
  if (type === "circle") {
    if (!isCoordinate(raw.cx) || !isCoordinate(raw.cy) || !isNonNegative(raw.r)) {
      codes.add("invalidSvgGeometry");
    }
    return;
  }
  if (type === "ellipse") {
    if (
      !isCoordinate(raw.cx) ||
      !isCoordinate(raw.cy) ||
      !isNonNegative(raw.rx) ||
      !isNonNegative(raw.ry)
    ) {
      codes.add("invalidSvgGeometry");
    }
    return;
  }
  if (type === "line") {
    if (
      !isCoordinate(raw.x1) ||
      !isCoordinate(raw.y1) ||
      !isCoordinate(raw.x2) ||
      !isCoordinate(raw.y2)
    ) {
      codes.add("invalidSvgGeometry");
    }
    return;
  }
  if (type === "polyline" || type === "polygon") {
    if (!Array.isArray(raw.points) || raw.points.length === 0) {
      codes.add("invalidSvgGeometry");
      return;
    }
    limits.points[0] += raw.points.length;
    for (const point of raw.points) validatePoint(point, codes);
    return;
  }
  codes.add("invalidSvgArtwork");
}

/** Returns stable technical codes; an empty array means structurally valid. */
export function validateSvgArtwork(value: unknown): string[] {
  const codes = new Set<string>();
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return ["invalidSvgArtwork"];
  }
  let serializedBytes: number;
  try {
    serializedBytes = new TextEncoder().encode(canonicalJson(value)).byteLength;
  } catch {
    return ["invalidSvgArtwork"];
  }
  if (serializedBytes > SVG_MAX_BYTES) return ["invalidSvgArtworkSize"];
  const raw = value as Partial<SvgArtwork> & Record<string, unknown>;
  if (!hasOnlyKeys(raw, SVG_TOP_LEVEL_KEYS)) codes.add("invalidSvgArtwork");
  if (raw.version !== 1) codes.add("invalidSvgArtwork");
  const viewBox = raw.viewBox as Partial<SvgViewBox> | undefined;
  if (isRecord(viewBox) && !hasOnlyKeys(viewBox, SVG_VIEWBOX_KEYS)) codes.add("invalidSvgViewBox");
  if (
    typeof viewBox !== "object" ||
    viewBox === null ||
    !isCoordinate(viewBox.x) ||
    !isCoordinate(viewBox.y) ||
    !isFiniteNumber(viewBox.width) ||
    viewBox.width <= 0 ||
    viewBox.width > SVG_VIEWBOX_LIMIT ||
    !isFiniteNumber(viewBox.height) ||
    viewBox.height <= 0 ||
    viewBox.height > SVG_VIEWBOX_LIMIT
  ) {
    codes.add("invalidSvgViewBox");
  }
  if (
    typeof raw.elementCount !== "number" ||
    !Number.isInteger(raw.elementCount) ||
    raw.elementCount < 0 ||
    raw.elementCount > SVG_MAX_ELEMENTS
  ) {
    codes.add("invalidSvgElementCount");
  }
  if (
    typeof raw.pathPointCount !== "number" ||
    !Number.isInteger(raw.pathPointCount) ||
    raw.pathPointCount < 0 ||
    raw.pathPointCount > SVG_MAX_PATH_POINTS
  ) {
    codes.add("invalidSvgPathPoints");
  }
  if (
    typeof raw.maxDepth !== "number" ||
    !Number.isInteger(raw.maxDepth) ||
    raw.maxDepth < 0 ||
    raw.maxDepth > SVG_MAX_DEPTH
  ) {
    codes.add("invalidSvgDepth");
  }
  const limits = { elements: [0], points: [0], maxDepth: [0] };
  const clipIds = validateSvgClips(raw.clips, limits, codes);
  validateSvgClipReference(raw.clipPath, clipIds, codes);
  if (!Array.isArray(raw.elements)) {
    codes.add("invalidSvgArtwork");
    return [...codes];
  }
  if (raw.elements.length > SVG_MAX_ELEMENTS) codes.add("invalidSvgElementCount");
  for (const element of raw.elements.slice(0, SVG_MAX_ELEMENTS + 1)) {
    validatePrimitive(element, 1, limits, codes, clipIds);
  }
  if (typeof raw.elementCount === "number" && limits.elements[0] !== raw.elementCount) {
    codes.add("invalidSvgElementCount");
  }
  if (typeof raw.pathPointCount === "number" && limits.points[0] !== raw.pathPointCount) {
    codes.add("invalidSvgPathPoints");
  }
  if (typeof raw.maxDepth === "number" && limits.maxDepth[0] > raw.maxDepth) {
    codes.add("invalidSvgDepth");
  }
  if (limits.points[0] > SVG_MAX_PATH_POINTS) codes.add("invalidSvgPathPoints");
  return [...codes];
}

/** True when every structural rule in `validateSvgArtwork` passes. */
export function isValidSvgArtwork(value: unknown): value is SvgArtwork {
  return validateSvgArtwork(value).length === 0;
}
