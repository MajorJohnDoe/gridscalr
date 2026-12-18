import { SVG_COORDINATE_LIMIT, SVG_MAX_ELEMENTS, isSafeSvgId } from "./svgArtwork";

/** Schema 32 normalized clip definition validation (ADR 0020). */

export const SVG_CLIP_KEYS: ReadonlySet<string> = new Set(["id", "clipRule", "commands"]);
export const SVG_CLIP_COMMAND_KEYS: ReadonlySet<string> = new Set(["op", "points"]);
export const SVG_POINT_KEYS: ReadonlySet<string> = new Set(["x", "y"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasOnlyKeys(value: Record<string, unknown>, allowed: ReadonlySet<string>): boolean {
  return Object.keys(value).every((key) => allowed.has(key));
}

function isCoordinate(value: unknown): boolean {
  return (
    typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= SVG_COORDINATE_LIMIT
  );
}

export interface ClipValidationLimits {
  elements: number[];
  points: number[];
  maxDepth: number[];
}

/**
 * Validates optional normalized clip definitions and returns their id set
 * (including duplicates so reference checks stay separate). Every structural,
 * duplicate, rule or command defect reports `invalidSvgClip`.
 */
export function validateSvgClips(
  value: unknown,
  limits: ClipValidationLimits,
  codes: Set<string>,
): Set<string> {
  const ids = new Set<string>();
  if (value === undefined) return ids;
  if (!Array.isArray(value)) {
    codes.add("invalidSvgClip");
    return ids;
  }
  if (value.length > SVG_MAX_ELEMENTS) codes.add("invalidSvgClip");
  for (const entry of value.slice(0, SVG_MAX_ELEMENTS + 1)) {
    limits.elements[0] += 1;
    limits.maxDepth[0] = Math.max(limits.maxDepth[0], 1);
    if (!isRecord(entry)) {
      codes.add("invalidSvgClip");
      continue;
    }
    if (!hasOnlyKeys(entry, SVG_CLIP_KEYS)) codes.add("invalidSvgClip");
    const id = entry.id;
    if (typeof id !== "string" || !isSafeSvgId(id)) {
      codes.add("invalidSvgClip");
    } else if (ids.has(id)) {
      codes.add("invalidSvgClip");
    } else {
      ids.add(id);
    }
    if (
      entry.clipRule !== undefined &&
      entry.clipRule !== "nonzero" &&
      entry.clipRule !== "evenodd"
    ) {
      codes.add("invalidSvgClip");
    }
    if (!Array.isArray(entry.commands)) {
      codes.add("invalidSvgClip");
      continue;
    }
    for (const command of entry.commands) {
      if (!isRecord(command)) {
        codes.add("invalidSvgClip");
        continue;
      }
      if (!hasOnlyKeys(command, SVG_CLIP_COMMAND_KEYS)) codes.add("invalidSvgClip");
      const op = command.op;
      const expected =
        op === "M" || op === "L" ? 1 : op === "Q" ? 2 : op === "C" ? 3 : op === "Z" ? 0 : -1;
      if (expected < 0 || !Array.isArray(command.points) || command.points.length !== expected) {
        codes.add("invalidSvgClip");
        continue;
      }
      limits.points[0] += command.points.length;
      for (const point of command.points) {
        if (
          !isRecord(point) ||
          !hasOnlyKeys(point, SVG_POINT_KEYS) ||
          !isCoordinate(point.x) ||
          !isCoordinate(point.y)
        ) {
          codes.add("invalidSvgClip");
        }
      }
    }
  }
  return ids;
}

export function validateSvgClipReference(
  value: unknown,
  clipIds: ReadonlySet<string>,
  codes: Set<string>,
): void {
  if (value === undefined) return;
  if (typeof value !== "string" || !isSafeSvgId(value) || !clipIds.has(value)) {
    codes.add("invalidSvgClip");
  }
}
