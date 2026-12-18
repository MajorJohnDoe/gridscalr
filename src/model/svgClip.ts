import { SVG_COORDINATE_LIMIT, type SvgClipDefinition, type SvgPathCommand } from "./svgArtwork";
import { isFiniteMatrix, type Matrix } from "./svgTransform";
import type { Point } from "./types";

/**
 * Pure normalized SVG clip helpers (ADR 0020, schema 32): strict local
 * `clip-path="url(#id)"` parsing and affine path-command transformation used
 * by the sanitizer, shared scene and schema validation.
 */

export type ClipPathValueResult =
  { ok: true; id?: string } | { ok: false; code: string; detail?: string };

const LOCAL_CLIP_URL = /^url\(#([A-Za-z0-9_.:-]{1,128})\)$/i;
const CLIP_URL_PREFIX = /^url\s*\(/i;
const EXTERNAL_URL_START = /^url\s*\(\s*['"]?\s*(?:[a-z][a-z0-9+.-]*:|\/\/|\/|\\)/i;
const UNSAFE_CSS = /(?:expression\s*\(|javascript\s*:|vbscript\s*:|data\s*:)/i;

function hasControlCharacter(value: string): boolean {
  for (const character of value) {
    const code = character.codePointAt(0) ?? 0;
    if (code < 32 || code === 127) return true;
  }
  return false;
}

function invalidClip(code = "invalidClipPath"): ClipPathValueResult {
  return { ok: false, code, detail: "clip-path" };
}

/**
 * Parses one `clip-path` presentation/style value. Only `none` and an exact
 * local fragment `url(#id)` are accepted; whitespace, quotes, escapes, control
 * characters, external schemes and other functions reject with specific codes.
 */
export function parseClipPathValue(value: string): ClipPathValueResult {
  const trimmed = value.trim();
  if (trimmed.toLowerCase() === "none") return { ok: true };
  if (!trimmed || hasControlCharacter(value) || value.includes("\\") || value.includes("/*")) {
    return invalidClip("cssForbidden");
  }
  if (/@/.test(value)) return invalidClip("cssImportForbidden");
  if (UNSAFE_CSS.test(value) || value.includes("!")) return invalidClip("cssForbidden");
  const local = LOCAL_CLIP_URL.exec(trimmed);
  if (local) return { ok: true, id: local[1] };
  if (EXTERNAL_URL_START.test(trimmed)) return invalidClip("externalReferenceForbidden");
  if (CLIP_URL_PREFIX.test(trimmed)) {
    // A URL with an inner fragment that still names an external or malformed
    // target is an external reference; everything else is a malformed URL.
    if (/(?:^|[\s("'])(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(trimmed.slice(4))) {
      return invalidClip("externalReferenceForbidden");
    }
    return invalidClip("invalidClipPath");
  }
  return { ok: false, code: "invalidAttribute", detail: "clip-path" };
}

function cleanNumber(value: number): number {
  return Object.is(value, -0) ? 0 : value;
}

function transformPoint(point: Point, matrix: Matrix): Point | null {
  const x = matrix[0] * point.x + matrix[2] * point.y + matrix[4];
  const y = matrix[1] * point.x + matrix[3] * point.y + matrix[5];
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return { x: cleanNumber(x), y: cleanNumber(y) };
}

/**
 * Applies one affine matrix to every point of a normalized path command list.
 * Returns null when any transformed point is non-finite.
 */
export function transformPathCommands(
  commands: readonly SvgPathCommand[],
  matrix: Matrix,
): SvgPathCommand[] | null {
  if (!isFiniteMatrix(matrix)) return null;
  const result: SvgPathCommand[] = [];
  for (const command of commands) {
    const points: Point[] = [];
    for (const point of command.points) {
      const transformed = transformPoint(point, matrix);
      if (!transformed) return null;
      points.push(transformed);
    }
    result.push({ op: command.op, points } as SvgPathCommand);
  }
  return result;
}

/** True when every command point is finite and within the schema coordinate bound. */
export function pathCommandsWithinBounds(commands: readonly SvgPathCommand[]): boolean {
  for (const command of commands) {
    for (const point of command.points) {
      if (
        !Number.isFinite(point.x) ||
        !Number.isFinite(point.y) ||
        Math.abs(point.x) > SVG_COORDINATE_LIMIT ||
        Math.abs(point.y) > SVG_COORDINATE_LIMIT
      ) {
        return false;
      }
    }
  }
  return true;
}

/** Counts normalized path points (M/L 1, Q 2, C 3, Z 0). */
export function pathCommandPointCount(commands: readonly SvgPathCommand[]): number {
  let count = 0;
  for (const command of commands) count += command.points.length;
  return count;
}

/** Resolves one clip definition into destination-space commands, or null when invalid. */
export function resolveSvgClipGeometry(
  clip: SvgClipDefinition,
  matrix: Matrix,
): { commands: SvgPathCommand[]; fillRule: "nonzero" | "evenodd" } | null {
  const commands = transformPathCommands(clip.commands, matrix);
  if (!commands) return null;
  return {
    commands,
    fillRule: clip.clipRule === "evenodd" ? "evenodd" : "nonzero",
  };
}
