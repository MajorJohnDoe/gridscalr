import { canonicalJson } from "../../model/assets";
import {
  SVG_MAX_BYTES,
  SVG_MAX_DEPTH,
  SVG_MAX_ELEMENTS,
  SVG_MAX_PATH_POINTS,
  measureSvgElements,
  type SvgArtwork,
  type SvgClipDefinition,
  type SvgPathCommand,
  type SvgPrimitive,
  type SvgStyle,
  type SvgViewBox,
} from "../../model/svgArtwork";
import {
  SVG_COMMAND_KEYS,
  SVG_POINT_KEYS,
  SVG_PRIMITIVE_KEYS,
  SVG_STYLE_KEYS,
  SVG_TOP_LEVEL_KEYS,
  SVG_VIEWBOX_KEYS,
} from "../../model/svgArtworkValidation";
import { SVG_CLIP_KEYS } from "../../model/svgClipValidation";

/**
 * Normalization for stored schema 32 SVG artwork and clip data (ADR 0019, ADR 0020). The model layer
 * validates bounds and limits; this reader preserves finite out-of-bounds
 * values so the project doctor can report them, while truncating unbounded
 * arrays/recursion and dropping malformed entries with a load-report count.
 */

type Report = (code: string) => void;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasUnknownKeys(value: Record<string, unknown>, allowed: ReadonlySet<string>): boolean {
  return Object.keys(value).some((key) => !allowed.has(key));
}

function finite(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function point(value: unknown, report: Report): { x: number; y: number } | null {
  if (!isObject(value)) return null;
  if (hasUnknownKeys(value, SVG_POINT_KEYS)) report("repairedSvgArtwork");
  const x = finite(value.x);
  const y = finite(value.y);
  return x === null || y === null ? null : { x, y };
}

function coerceStyle(value: unknown, report: Report): SvgStyle | undefined {
  if (!isObject(value)) return undefined;
  if (hasUnknownKeys(value, SVG_STYLE_KEYS)) report("repairedSvgArtwork");
  const style: SvgStyle = {};
  if (typeof value.fill === "string") style.fill = value.fill.slice(0, 64);
  if (typeof value.stroke === "string") style.stroke = value.stroke.slice(0, 64);
  const strokeWidth = finite(value.strokeWidth);
  if (strokeWidth !== null) style.strokeWidth = strokeWidth;
  for (const key of ["opacity", "fillOpacity", "strokeOpacity"] as const) {
    const number = finite(value[key]);
    if (number !== null) style[key] = number;
  }
  if (value.fillRule === "nonzero" || value.fillRule === "evenodd") {
    style.fillRule = value.fillRule;
  }
  if (value.lineCap === "butt" || value.lineCap === "round" || value.lineCap === "square") {
    style.lineCap = value.lineCap;
  }
  if (value.lineJoin === "miter" || value.lineJoin === "round" || value.lineJoin === "bevel") {
    style.lineJoin = value.lineJoin;
  }
  if (Array.isArray(value.dashArray)) {
    const dash = value.dashArray
      .slice(0, 256)
      .map(finite)
      .filter((entry): entry is number => entry !== null);
    if (dash.length !== Math.min(256, value.dashArray.length)) report("repairedSvgArtwork");
    if (dash.length) style.dashArray = dash;
  }
  if (Array.isArray(value.transform) && value.transform.length === 6) {
    const transform = value.transform.map(finite);
    if (transform.every((entry): entry is number => entry !== null)) {
      style.transform = transform as [number, number, number, number, number, number];
    }
  }
  return Object.keys(style).length ? style : undefined;
}

function coerceCommands(value: unknown, report: Report): SvgPathCommand[] {
  if (!Array.isArray(value)) return [];
  const commands: SvgPathCommand[] = [];
  let pointCount = 0;
  for (const entry of value) {
    if (pointCount >= SVG_MAX_PATH_POINTS) {
      report("repairedSvgArtwork");
      break;
    }
    if (!isObject(entry)) {
      report("droppedSvgElement");
      continue;
    }
    if (hasUnknownKeys(entry, SVG_COMMAND_KEYS)) report("repairedSvgArtwork");
    const op = entry.op;
    const expected =
      op === "M" || op === "L" ? 1 : op === "Q" ? 2 : op === "C" ? 3 : op === "Z" ? 0 : -1;
    if (expected < 0 || !Array.isArray(entry.points) || entry.points.length !== expected) {
      report("droppedSvgElement");
      continue;
    }
    const points = entry.points.map((value) => point(value, report));
    if (points.some((entry) => entry === null)) {
      report("droppedSvgElement");
      continue;
    }
    pointCount += expected;
    commands.push({ op: op as "M" | "L" | "Q" | "C" | "Z", points: points as never });
  }
  return commands;
}

function coerceClipDefinition(value: unknown, report: Report): SvgClipDefinition | null {
  if (!isObject(value)) {
    report("droppedSvgElement");
    return null;
  }
  if (hasUnknownKeys(value, SVG_CLIP_KEYS)) report("repairedSvgArtwork");
  const id = typeof value.id === "string" ? value.id.slice(0, 128) : "";
  if (value.id !== undefined && typeof value.id !== "string") report("repairedSvgArtwork");
  if (!Array.isArray(value.commands)) {
    report("droppedSvgElement");
    return null;
  }
  const clip: SvgClipDefinition = { id, commands: coerceCommands(value.commands, report) };
  if (typeof value.clipRule === "string") {
    clip.clipRule = value.clipRule.slice(0, 16) as SvgClipDefinition["clipRule"];
  } else if (value.clipRule !== undefined) {
    report("repairedSvgArtwork");
  }
  return clip;
}

function coercePrimitive(value: unknown, depth: number, report: Report): SvgPrimitive | null {
  if (!isObject(value) || depth > SVG_MAX_DEPTH + 1) {
    report("droppedSvgElement");
    return null;
  }
  const base: { id?: string; style?: SvgStyle; clipPath?: string } = {};
  if (typeof value.id === "string") base.id = value.id.slice(0, 128);
  if (typeof value.clipPath === "string") {
    base.clipPath = value.clipPath.slice(0, 128);
  } else if (value.clipPath !== undefined) {
    report("repairedSvgArtwork");
  }
  const style = coerceStyle(value.style, report);
  if (style) base.style = style;
  const type = value.type;
  const allowedKeys = typeof type === "string" ? SVG_PRIMITIVE_KEYS[type] : undefined;
  if (allowedKeys && hasUnknownKeys(value, allowedKeys)) report("repairedSvgArtwork");
  if (type === "group") {
    if (!Array.isArray(value.children)) {
      report("droppedSvgElement");
      return null;
    }
    const children = value.children
      .slice(0, SVG_MAX_ELEMENTS)
      .map((child) => coercePrimitive(child, depth + 1, report))
      .filter((child): child is SvgPrimitive => child !== null);
    return { ...base, type: "group", children };
  }
  if (type === "path") {
    if (!Array.isArray(value.commands)) {
      report("droppedSvgElement");
      return null;
    }
    return { ...base, type: "path", commands: coerceCommands(value.commands, report) };
  }
  if (type === "rect") {
    const x = finite(value.x);
    const y = finite(value.y);
    const width = finite(value.width);
    const height = finite(value.height);
    if (x === null || y === null || width === null || height === null) {
      report("droppedSvgElement");
      return null;
    }
    const rx = finite(value.rx);
    const ry = finite(value.ry);
    return {
      ...base,
      type: "rect",
      x,
      y,
      width,
      height,
      ...(rx !== null ? { rx } : {}),
      ...(ry !== null ? { ry } : {}),
    };
  }
  if (type === "circle") {
    const cx = finite(value.cx);
    const cy = finite(value.cy);
    const r = finite(value.r);
    if (cx === null || cy === null || r === null) {
      report("droppedSvgElement");
      return null;
    }
    return { ...base, type: "circle", cx, cy, r };
  }
  if (type === "ellipse") {
    const cx = finite(value.cx);
    const cy = finite(value.cy);
    const rx = finite(value.rx);
    const ry = finite(value.ry);
    if (cx === null || cy === null || rx === null || ry === null) {
      report("droppedSvgElement");
      return null;
    }
    return { ...base, type: "ellipse", cx, cy, rx, ry };
  }
  if (type === "line") {
    const x1 = finite(value.x1);
    const y1 = finite(value.y1);
    const x2 = finite(value.x2);
    const y2 = finite(value.y2);
    if (x1 === null || y1 === null || x2 === null || y2 === null) {
      report("droppedSvgElement");
      return null;
    }
    return { ...base, type: "line", x1, y1, x2, y2 };
  }
  if (type === "polyline" || type === "polygon") {
    if (!Array.isArray(value.points) || value.points.length === 0) {
      report("droppedSvgElement");
      return null;
    }
    const points = value.points.slice(0, SVG_MAX_PATH_POINTS).map((entry) => point(entry, report));
    if (points.some((entry) => entry === null)) {
      report("droppedSvgElement");
      return null;
    }
    if (points.length !== value.points.length) report("repairedSvgArtwork");
    return { ...base, type, points: points as Array<{ x: number; y: number }> };
  }
  report("droppedSvgElement");
  return null;
}

/** Normalizes one stored SVG artwork value; malformed data is reported. */
export function normalizeSvgArtwork(value: unknown, report?: Report): SvgArtwork | undefined {
  const emit: Report = (code) => report?.(code);
  if (!isObject(value) || value.version !== 1) {
    emit("droppedSvgArtwork");
    return undefined;
  }
  if (hasUnknownKeys(value, SVG_TOP_LEVEL_KEYS)) emit("repairedSvgArtwork");
  if (isObject(value.viewBox) && hasUnknownKeys(value.viewBox, SVG_VIEWBOX_KEYS)) {
    emit("repairedSvgArtwork");
  }
  const rawViewBox = isObject(value.viewBox) ? value.viewBox : {};
  const viewBox: SvgViewBox = {
    x: finite(rawViewBox.x) ?? 0,
    y: finite(rawViewBox.y) ?? 0,
    width: finite(rawViewBox.width) ?? 0,
    height: finite(rawViewBox.height) ?? 0,
  };
  if (!Array.isArray(value.elements)) {
    emit("droppedSvgElement");
  }
  const rawElements = Array.isArray(value.elements) ? value.elements : [];
  if (rawElements.length > SVG_MAX_ELEMENTS) emit("repairedSvgArtwork");
  const elements = rawElements
    .slice(0, SVG_MAX_ELEMENTS)
    .map((element) => coercePrimitive(element, 1, emit))
    .filter((element): element is SvgPrimitive => element !== null);
  let clips: SvgClipDefinition[] | undefined;
  if (value.clips !== undefined) {
    if (!Array.isArray(value.clips)) {
      emit("repairedSvgArtwork");
    } else {
      if (value.clips.length > SVG_MAX_ELEMENTS) emit("repairedSvgArtwork");
      const coerced = value.clips
        .slice(0, SVG_MAX_ELEMENTS)
        .map((clip) => coerceClipDefinition(clip, emit))
        .filter((clip): clip is SvgClipDefinition => clip !== null);
      if (coerced.length) clips = coerced;
    }
  }
  let clipPath: string | undefined;
  if (typeof value.clipPath === "string") clipPath = value.clipPath.slice(0, 128);
  else if (value.clipPath !== undefined) emit("repairedSvgArtwork");
  const measured = measureSvgElements(elements, clips ?? []);
  const rawCount = finite(value.elementCount);
  const rawPoints = finite(value.pathPointCount);
  const rawDepth = finite(value.maxDepth);
  const artwork: SvgArtwork = {
    version: 1,
    viewBox,
    ...(clips ? { clips } : {}),
    ...(clipPath !== undefined ? { clipPath } : {}),
    elements,
    elementCount:
      rawCount !== null && Number.isInteger(rawCount) ? rawCount : measured.elementCount,
    pathPointCount:
      rawPoints !== null && Number.isInteger(rawPoints) ? rawPoints : measured.pathPointCount,
    maxDepth: rawDepth !== null && Number.isInteger(rawDepth) ? rawDepth : measured.maxDepth,
  };
  if (new TextEncoder().encode(canonicalJson(artwork)).byteLength > SVG_MAX_BYTES) {
    emit("droppedSvgArtwork");
    return undefined;
  }
  return artwork;
}
