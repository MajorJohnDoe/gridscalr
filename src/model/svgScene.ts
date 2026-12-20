import { DEFAULT_COLOR, canonicalColor } from "./color";
import { primitiveToPath } from "./svgGeometry";
import { svgPaintToRgba, type SvgRgba } from "./svgPaint";
import { resolveSvgClipGeometry } from "./svgClip";
import {
  IDENTITY_MATRIX,
  isFiniteMatrix,
  multiplyMatrix,
  rotateMatrix,
  scaleMatrix,
  translateMatrix,
  type Matrix,
} from "./svgTransform";
import {
  type SvgArtwork,
  type SvgClipDefinition,
  type SvgPrimitive,
  type SvgStyle,
  type SvgViewBox,
} from "./svgArtwork";
import { isValidSvgArtwork } from "./svgArtworkValidation";
import type { Point } from "./types";

/**
 * Shared normalized-vector scene (ADR 0020) consumed by the canvas, PNG
 * composition, PDF export, ghost preview and thumbnails. One traversal owns
 * style inheritance, transform composition, defaults and opacity so both
 * renderers draw the same ordered vector leaves and destination-space clips.
 */

export interface SvgSceneClip {
  commands: ReturnType<typeof primitiveToPath>;
  fillRule: "nonzero" | "evenodd";
}

export interface SvgSceneLeaf {
  commands: ReturnType<typeof primitiveToPath>;
  /** Local viewBox-space path to destination-space affine matrix. */
  matrix: Matrix;
  fill: { r: number; g: number; b: number } | null;
  stroke: { r: number; g: number; b: number } | null;
  fillAlpha: number;
  strokeAlpha: number;
  strokeWidth: number;
  fillRule: "nonzero" | "evenodd";
  lineCap: "butt" | "round" | "square";
  lineJoin: "miter" | "round" | "bevel";
  dashArray: number[];
  /** Destination-space clip paths intersected around this leaf (empty = unclipped). */
  clips: SvgSceneClip[];
}

export interface SvgScene {
  viewBox: SvgViewBox;
  leaves: SvgSceneLeaf[];
}

export interface SvgSceneOptions {
  /** Item/layer colour used for explicit `currentColor` paints. */
  defaultColor?: string;
  /** Item opacity and any caller alpha (0..1). */
  opacity?: number;
  /** Destination matrix applied to every leaf (defaults to identity). */
  matrix?: Matrix;
}

interface EffectiveStyle {
  fill?: string;
  stroke?: string;
  strokeWidth: number;
  opacity: number;
  fillOpacity: number;
  strokeOpacity: number;
  fillRule: "nonzero" | "evenodd";
  lineCap: "butt" | "round" | "square";
  lineJoin: "miter" | "round" | "bevel";
  dashArray: number[];
}

const DEFAULT_INHERITED: EffectiveStyle = {
  fill: undefined,
  stroke: "none",
  strokeWidth: 1,
  opacity: 1,
  fillOpacity: 1,
  strokeOpacity: 1,
  fillRule: "nonzero",
  lineCap: "butt",
  lineJoin: "miter",
  dashArray: [],
};

const pathCache = new WeakMap<SvgPrimitive, ReturnType<typeof primitiveToPath>>();
const validityCache = new WeakMap<object, boolean>();

function cachedPath(primitive: SvgPrimitive): ReturnType<typeof primitiveToPath> {
  const cached = pathCache.get(primitive);
  if (cached) return cached;
  const path = primitiveToPath(primitive);
  pathCache.set(primitive, path);
  return path;
}

function validArtwork(artwork: unknown): artwork is SvgArtwork {
  if (typeof artwork !== "object" || artwork === null) return false;
  const cached = validityCache.get(artwork);
  if (cached !== undefined) return cached;
  const ok = isValidSvgArtwork(artwork);
  validityCache.set(artwork, ok);
  return ok;
}

function clampAlpha(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
}

function inheritStyle(parent: EffectiveStyle, style: SvgStyle | undefined): EffectiveStyle {
  if (!style) return parent;
  return {
    fill: style.fill !== undefined ? style.fill : parent.fill,
    stroke: style.stroke !== undefined ? style.stroke : parent.stroke,
    strokeWidth: style.strokeWidth !== undefined ? style.strokeWidth : parent.strokeWidth,
    opacity: parent.opacity * (style.opacity !== undefined ? style.opacity : 1),
    fillOpacity: style.fillOpacity !== undefined ? style.fillOpacity : parent.fillOpacity,
    strokeOpacity: style.strokeOpacity !== undefined ? style.strokeOpacity : parent.strokeOpacity,
    fillRule: style.fillRule ?? parent.fillRule,
    lineCap: style.lineCap ?? parent.lineCap,
    lineJoin: style.lineJoin ?? parent.lineJoin,
    dashArray: style.dashArray ? [...style.dashArray] : parent.dashArray,
  };
}

function rgbOf(rgba: SvgRgba | null): { r: number; g: number; b: number } | null {
  if (!rgba) return null;
  return { r: rgba.r, g: rgba.g, b: rgba.b };
}

function resolveFill(
  paint: string | undefined,
  defaultColor: string,
): { r: number; g: number; b: number } | null {
  if (paint === "none") return null;
  // SVG's initial fill is black: an omitted fill must not inherit currentColor.
  if (paint === undefined) return { r: 0, g: 0, b: 0 };
  if (paint === "currentColor") return rgbOf(svgPaintToRgba("currentColor", defaultColor));
  return rgbOf(svgPaintToRgba(paint, defaultColor));
}

function resolveStroke(
  paint: string | undefined,
  defaultColor: string,
): { r: number; g: number; b: number } | null {
  if (paint === undefined || paint === "none") return null;
  if (paint === "currentColor") return rgbOf(svgPaintToRgba("currentColor", defaultColor));
  return rgbOf(svgPaintToRgba(paint, defaultColor));
}

/** Builds the ordered leaf scene for one artwork, or null when invalid. */
export function buildSvgScene(
  artwork: SvgArtwork | null | undefined,
  options: SvgSceneOptions = {},
): SvgScene | null {
  if (!validArtwork(artwork)) return null;
  const defaultColor = canonicalColor(options.defaultColor) ?? DEFAULT_COLOR;
  const baseOpacity = clampAlpha(options.opacity ?? 1);
  const rootMatrix = options.matrix ?? IDENTITY_MATRIX;
  if (!isFiniteMatrix(rootMatrix)) return null;
  const clipMap = new Map<string, SvgClipDefinition>();
  for (const clip of artwork.clips ?? []) clipMap.set(clip.id, clip);
  const resolveClip = (id: string, matrix: Matrix): SvgSceneClip[] | null => {
    const definition = clipMap.get(id);
    if (!definition) return null;
    const resolved = resolveSvgClipGeometry(definition, matrix);
    if (!resolved || !resolved.commands.length) return null;
    return [{ commands: resolved.commands, fillRule: resolved.fillRule }];
  };
  let initialClips: SvgSceneClip[] = [];
  if (artwork.clipPath !== undefined) {
    const resolved = resolveClip(artwork.clipPath, rootMatrix);
    if (!resolved) return { viewBox: artwork.viewBox, leaves: [] };
    initialClips = resolved;
  }
  const leaves: SvgSceneLeaf[] = [];
  const visit = (
    primitive: SvgPrimitive,
    parentMatrix: Matrix,
    parent: EffectiveStyle,
    inheritedClips: SvgSceneClip[],
  ): void => {
    const transform = primitive.style?.transform;
    const localMatrix = transform ? ([...transform] as Matrix) : null;
    if (localMatrix && !isFiniteMatrix(localMatrix)) return;
    const matrix = localMatrix ? multiplyMatrix(parentMatrix, localMatrix) : parentMatrix;
    // A crafted/hand-edited transform tree can overflow to non-finite values
    // even though every stored transform is individually finite. Skip that
    // subtree/leaf consistently in canvas, PNG, thumbnail and PDF.
    if (!isFiniteMatrix(matrix)) return;
    let clips = inheritedClips;
    if (primitive.clipPath !== undefined) {
      const resolved = resolveClip(primitive.clipPath, matrix);
      if (!resolved) return;
      clips = [...inheritedClips, ...resolved];
    }
    const style = inheritStyle(parent, primitive.style);
    if (primitive.type === "group") {
      for (const child of primitive.children) visit(child, matrix, style, clips);
      return;
    }
    const commands = cachedPath(primitive);
    if (!commands.length) return;
    const fill = resolveFill(style.fill, defaultColor);
    const stroke = style.strokeWidth > 0 ? resolveStroke(style.stroke, defaultColor) : null;
    const fillAlpha = clampAlpha(baseOpacity * style.opacity * style.fillOpacity);
    const strokeAlpha = clampAlpha(baseOpacity * style.opacity * style.strokeOpacity);
    if ((!fill || fillAlpha <= 0) && (!stroke || strokeAlpha <= 0)) return;
    leaves.push({
      commands,
      matrix,
      fill: fillAlpha > 0 ? fill : null,
      stroke: strokeAlpha > 0 ? stroke : null,
      fillAlpha,
      strokeAlpha,
      strokeWidth: style.strokeWidth,
      fillRule: style.fillRule,
      lineCap: style.lineCap,
      lineJoin: style.lineJoin,
      dashArray: style.dashArray,
      clips,
    });
  };
  for (const primitive of artwork.elements) {
    visit(primitive, rootMatrix, DEFAULT_INHERITED, initialClips);
  }
  return { viewBox: artwork.viewBox, leaves };
}

/** Matrix mapping a viewBox into a destination rectangle (stretch to bounds). */
export function viewBoxToRectMatrix(
  viewBox: SvgViewBox,
  rect: { x: number; y: number; width: number; height: number },
): Matrix {
  const sx = rect.width / Math.max(1e-9, viewBox.width);
  const sy = rect.height / Math.max(1e-9, viewBox.height);
  return multiplyMatrix(
    translateMatrix(rect.x, rect.y),
    multiplyMatrix(scaleMatrix(sx, sy), translateMatrix(-viewBox.x, -viewBox.y)),
  );
}

/** Rotation about a page/screen centre in the same clockwise degrees as items. */
export function rotationAroundMatrix(center: Point, degreesValue: number): Matrix {
  if (!degreesValue) return IDENTITY_MATRIX;
  return multiplyMatrix(
    multiplyMatrix(translateMatrix(center.x, center.y), rotateMatrix(degreesValue)),
    translateMatrix(-center.x, -center.y),
  );
}
