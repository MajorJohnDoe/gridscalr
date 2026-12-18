import type { Point } from "./types";

/**
 * Schema 32 normalized sanitized-SVG artwork (ADR 0019, ADR 0020). Raw SVG
 * markup is never stored: the sanitizer emits this primitive model and clip
 * geometry; the model, project doctor and exchange parser share one rule.
 */

export const SVG_MAX_BYTES = 2 * 1024 * 1024;
export const SVG_MAX_ELEMENTS = 4000;
export const SVG_MAX_DEPTH = 32;
export const SVG_MAX_PATH_POINTS = 100000;
export const SVG_COORDINATE_LIMIT = 1_000_000;
export const SVG_VIEWBOX_LIMIT = 1_000_000;
export const SVG_ID_PATTERN = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/;

export interface SvgViewBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SvgStyle {
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  opacity?: number;
  fillOpacity?: number;
  strokeOpacity?: number;
  fillRule?: "nonzero" | "evenodd";
  lineCap?: "butt" | "round" | "square";
  lineJoin?: "miter" | "round" | "bevel";
  dashArray?: number[];
  /** Affine matrix [a, b, c, d, e, f]. */
  transform?: [number, number, number, number, number, number];
}

export type SvgPathCommand =
  | { op: "M" | "L"; points: [Point] }
  | { op: "Q"; points: [Point, Point] }
  | { op: "C"; points: [Point, Point, Point] }
  | { op: "Z"; points: [] };

interface SvgPrimitiveBase {
  id?: string;
  style?: SvgStyle;
  /** Schema 32: local clipPath definition id applied to this element/subtree. */
  clipPath?: string;
}

export interface SvgGroupPrimitive extends SvgPrimitiveBase {
  type: "group";
  children: SvgPrimitive[];
}

export interface SvgPathPrimitive extends SvgPrimitiveBase {
  type: "path";
  commands: SvgPathCommand[];
}

export interface SvgRectPrimitive extends SvgPrimitiveBase {
  type: "rect";
  x: number;
  y: number;
  width: number;
  height: number;
  rx?: number;
  ry?: number;
}

export interface SvgCirclePrimitive extends SvgPrimitiveBase {
  type: "circle";
  cx: number;
  cy: number;
  r: number;
}

export interface SvgEllipsePrimitive extends SvgPrimitiveBase {
  type: "ellipse";
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

export interface SvgLinePrimitive extends SvgPrimitiveBase {
  type: "line";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface SvgPolyPrimitive extends SvgPrimitiveBase {
  type: "polyline" | "polygon";
  points: Point[];
}

export type SvgPrimitive =
  | SvgGroupPrimitive
  | SvgPathPrimitive
  | SvgRectPrimitive
  | SvgCirclePrimitive
  | SvgEllipsePrimitive
  | SvgLinePrimitive
  | SvgPolyPrimitive;

/**
 * One normalized local `clipPath` definition. Clip shapes and groups are
 * flattened to a single path in the clipPath's user space (internal and group
 * transforms are baked into the command points) with the effective clip rule;
 * the referencing element's transform is applied later by the shared scene.
 */
export interface SvgClipDefinition {
  id: string;
  clipRule?: "nonzero" | "evenodd";
  commands: SvgPathCommand[];
}

export interface SvgArtwork {
  version: 1;
  viewBox: SvgViewBox;
  /** Schema 32: normalized clip definitions in document order. */
  clips?: SvgClipDefinition[];
  /** Schema 32: optional root-level clip reference. */
  clipPath?: string;
  elements: SvgPrimitive[];
  elementCount: number;
  pathPointCount: number;
  maxDepth: number;
}

const UNSAFE_COLOR_FRAGMENTS = ["url(", "javascript:", "expression", "<", ">", '"', "'", ";", "\\"];

/** Safe colour/style token for the normalized artwork; never a URL or code. */
export function isSafeSvgPaint(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 64) return false;
  if (
    [...trimmed].some((character) => {
      const code = character.codePointAt(0) ?? 0;
      return code < 32 || code === 127;
    })
  ) {
    return false;
  }
  const lowered = trimmed.toLowerCase();
  if (UNSAFE_COLOR_FRAGMENTS.some((fragment) => lowered.includes(fragment))) return false;
  return /^[#A-Za-z0-9(),.%\s+-]+$/.test(trimmed);
}

export function isSafeSvgId(value: unknown): value is string {
  return typeof value === "string" && SVG_ID_PATTERN.test(value);
}

/** Computes the declared structural counts for a fresh artwork model. */
export function measureSvgElements(
  elements: readonly SvgPrimitive[],
  clips: readonly SvgClipDefinition[] = [],
): {
  elementCount: number;
  pathPointCount: number;
  maxDepth: number;
} {
  let elementCount = 0;
  let pathPointCount = 0;
  let maxDepth = 0;
  const walk = (list: readonly SvgPrimitive[], depth: number): void => {
    maxDepth = Math.max(maxDepth, depth);
    for (const element of list) {
      elementCount += 1;
      if (element.type === "path") {
        for (const command of element.commands) pathPointCount += command.points.length;
      } else if (element.type === "polyline" || element.type === "polygon") {
        pathPointCount += element.points.length;
      } else if (element.type === "group") {
        walk(element.children, depth + 1);
      }
    }
  };
  walk(elements, 1);
  for (const clip of clips) {
    elementCount += 1;
    maxDepth = Math.max(maxDepth, 1);
    for (const command of clip.commands) pathPointCount += command.points.length;
  }
  return { elementCount, pathPointCount, maxDepth };
}
