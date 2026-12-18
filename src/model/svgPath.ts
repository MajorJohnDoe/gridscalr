import type { SvgPathCommand } from "./svgArtwork";
import { convertArcToCubics } from "./svgArc";
import { finiteInCoordinateBounds, readNumber, skipSpaces } from "./svgNumbers";
import type { Point } from "./types";

/**
 * Strict SVG path and points grammar (ADR 0020). Path data normalizes to the
 * schema's absolute M/L/Q/C/Z commands; elliptical arcs are converted to
 * bounded cubic Bézier `C` segments.
 */

export interface PathParseOk {
  ok: true;
  commands: SvgPathCommand[];
  pointCount: number;
}

export type PathParseResult = PathParseOk | { ok: false; code: string; detail?: string };

export type PointsParseResult =
  { ok: true; points: Point[]; pointCount: number } | { ok: false; code: string; detail?: string };

const MAX_PATH_POINT_LIMIT = 100000;

const PARAM_COUNTS: Readonly<Record<string, number>> = {
  M: 2,
  L: 2,
  H: 1,
  V: 1,
  C: 6,
  S: 4,
  Q: 4,
  T: 2,
  A: 7,
  Z: 0,
};

function point(x: number, y: number): Point | null {
  return finiteInCoordinateBounds(x) && finiteInCoordinateBounds(y) ? { x, y } : null;
}

/** Reads one arc flag: a single `0` or `1`, tolerating an optional separator. */
function readFlag(
  source: string,
  state: { index: number },
  allowSeparator: boolean,
): boolean | null {
  skipSpaces(source, state);
  if (source[state.index] === ",") {
    if (!allowSeparator) return null;
    state.index += 1;
    skipSpaces(source, state);
  }
  const character = source[state.index];
  if (character !== "0" && character !== "1") return null;
  state.index += 1;
  return character === "1";
}

/** Parses polygon/polyline point lists (pairs of finite coordinates). */
export function parsePointsList(
  value: string,
  maxPoints = MAX_PATH_POINT_LIMIT,
): PointsParseResult {
  const state = { index: 0 };
  const numbers: number[] = [];
  skipSpaces(value, state);
  while (state.index < value.length) {
    const number = readNumber(value, state, false);
    if (number === null) return { ok: false, code: "invalidPoints" };
    if (!finiteInCoordinateBounds(number)) {
      return { ok: false, code: "invalidPoints", detail: "range" };
    }
    numbers.push(number);
    if (numbers.length > maxPoints * 2) return { ok: false, code: "pathPointLimit" };
    skipSpaces(value, state);
    if (value[state.index] === ",") {
      state.index += 1;
      skipSpaces(value, state);
      if (state.index >= value.length) return { ok: false, code: "invalidPoints" };
    }
  }
  if (numbers.length < 2 || numbers.length % 2 !== 0) {
    return { ok: false, code: "invalidPoints" };
  }
  const points: Point[] = [];
  for (let index = 0; index < numbers.length; index += 2) {
    points.push({ x: numbers[index], y: numbers[index + 1] });
  }
  return { ok: true, points, pointCount: points.length };
}

/** Parses `d` path data into absolute schema commands. */
export function parsePathData(value: string, maxPoints = MAX_PATH_POINT_LIMIT): PathParseResult {
  if (!value.trim()) return { ok: false, code: "invalidPath", detail: "empty" };
  const state = { index: 0 };
  const commands: SvgPathCommand[] = [];
  let pointCount = 0;
  let current: Point = { x: 0, y: 0 };
  let subpathStart: Point = { x: 0, y: 0 };
  let lastOp: "M" | "L" | "Q" | "C" | "A" | "Z" | null = null;
  let lastCubicControl: Point | null = null;
  let lastQuadControl: Point | null = null;
  let command: string | null = null;
  let relative = false;
  let movePending = false;
  let firstGroup = true;

  const addPoints = (count: number): boolean => {
    pointCount += count;
    return pointCount <= maxPoints;
  };

  for (;;) {
    skipSpaces(value, state);
    if (state.index >= value.length) break;
    const letter = value[state.index];
    if (/[A-Za-z]/.test(letter)) {
      state.index += 1;
      const upper = letter.toUpperCase();
      if (!(upper in PARAM_COUNTS)) {
        return { ok: false, code: "invalidPath", detail: letter };
      }
      command = upper;
      relative = letter === letter.toLowerCase();
      movePending = upper === "M";
      firstGroup = true;
      if (upper === "Z") {
        commands.push({ op: "Z", points: [] });
        current = { ...subpathStart };
        lastOp = "Z";
        lastCubicControl = null;
        lastQuadControl = null;
        command = null;
        movePending = false;
        firstGroup = true;
        continue;
      }
    } else if (!command) {
      return { ok: false, code: "invalidPath", detail: "command" };
    }
    const op = command;
    if (!op) return { ok: false, code: "invalidPath" };
    const arity = PARAM_COUNTS[op];
    const args: number[] = [];
    let arcLarge = false;
    let arcSweep = false;
    for (let count = 0; count < arity; count += 1) {
      const allowSeparator = count > 0 || !firstGroup;
      if (op === "A" && (count === 3 || count === 4)) {
        const flag = readFlag(value, state, allowSeparator);
        if (flag === null) return { ok: false, code: "invalidPath", detail: "flag" };
        if (count === 3) arcLarge = flag;
        else arcSweep = flag;
        continue;
      }
      const number = readNumber(value, state, allowSeparator);
      if (number === null) return { ok: false, code: "invalidPath", detail: "number" };
      if (!finiteInCoordinateBounds(number)) {
        return { ok: false, code: "invalidPath", detail: "range" };
      }
      args.push(number);
    }
    firstGroup = false;
    const ox = relative ? current.x : 0;
    const oy = relative ? current.y : 0;
    if (op === "M" || op === "L") {
      const next = point(args[0] + ox, args[1] + oy);
      if (!next) return { ok: false, code: "invalidPath", detail: "range" };
      if (!addPoints(1)) return { ok: false, code: "pathPointLimit" };
      const schemaOp = movePending ? "M" : "L";
      commands.push({ op: schemaOp, points: [next] });
      current = next;
      if (schemaOp === "M") subpathStart = { ...next };
      movePending = false;
      command = "L";
      lastOp = schemaOp;
      lastCubicControl = null;
      lastQuadControl = null;
    } else if (op === "H" || op === "V") {
      const next = op === "H" ? point(args[0] + ox, current.y) : point(current.x, args[0] + oy);
      if (!next) return { ok: false, code: "invalidPath", detail: "range" };
      if (!addPoints(1)) return { ok: false, code: "pathPointLimit" };
      commands.push({ op: "L", points: [next] });
      current = next;
      lastOp = "L";
      lastCubicControl = null;
      lastQuadControl = null;
    } else if (op === "A") {
      const end = point(args[3] + ox, args[4] + oy);
      if (!end) return { ok: false, code: "invalidPath", detail: "range" };
      const converted = convertArcToCubics({
        start: { x: current.x, y: current.y },
        end,
        rx: args[0],
        ry: args[1],
        rotation: args[2],
        largeArc: arcLarge,
        sweep: arcSweep,
      });
      if (!converted) return { ok: false, code: "invalidPath", detail: "range" };
      for (const command of converted.commands) {
        for (const arcPoint of command.points) {
          if (!point(arcPoint.x, arcPoint.y)) {
            return { ok: false, code: "invalidPath", detail: "range" };
          }
        }
      }
      if (!addPoints(converted.pointCount)) return { ok: false, code: "pathPointLimit" };
      commands.push(...converted.commands);
      current = end;
      lastOp = "A";
      lastCubicControl = null;
      lastQuadControl = null;
    } else if (op === "Q" || op === "T") {
      let control: Point;
      let end: Point;
      if (op === "Q") {
        const cp = point(args[0] + ox, args[1] + oy);
        const next = point(args[2] + ox, args[3] + oy);
        if (!cp || !next) return { ok: false, code: "invalidPath", detail: "range" };
        control = cp;
        end = next;
      } else {
        control =
          lastOp === "Q"
            ? {
                x: 2 * current.x - (lastQuadControl?.x ?? current.x),
                y: 2 * current.y - (lastQuadControl?.y ?? current.y),
              }
            : { ...current };
        const next = point(args[0] + ox, args[1] + oy);
        if (!next) return { ok: false, code: "invalidPath", detail: "range" };
        end = next;
      }
      if (!point(control.x, control.y)) {
        return { ok: false, code: "invalidPath", detail: "range" };
      }
      if (!addPoints(2)) return { ok: false, code: "pathPointLimit" };
      commands.push({ op: "Q", points: [control, end] });
      current = end;
      lastOp = "Q";
      lastQuadControl = control;
      lastCubicControl = null;
    } else {
      let cp1: Point;
      let cp2: Point;
      let end: Point;
      if (op === "C") {
        const first = point(args[0] + ox, args[1] + oy);
        const second = point(args[2] + ox, args[3] + oy);
        const next = point(args[4] + ox, args[5] + oy);
        if (!first || !second || !next) return { ok: false, code: "invalidPath", detail: "range" };
        cp1 = first;
        cp2 = second;
        end = next;
      } else {
        cp1 =
          lastOp === "C"
            ? {
                x: 2 * current.x - (lastCubicControl?.x ?? current.x),
                y: 2 * current.y - (lastCubicControl?.y ?? current.y),
              }
            : { ...current };
        const second = point(args[0] + ox, args[1] + oy);
        const next = point(args[2] + ox, args[3] + oy);
        if (!second || !next) return { ok: false, code: "invalidPath", detail: "range" };
        cp2 = second;
        end = next;
      }
      if (!point(cp1.x, cp1.y)) return { ok: false, code: "invalidPath", detail: "range" };
      if (!addPoints(3)) return { ok: false, code: "pathPointLimit" };
      commands.push({ op: "C", points: [cp1, cp2, end] });
      current = end;
      lastOp = "C";
      lastCubicControl = cp2;
      lastQuadControl = null;
    }
  }
  if (!commands.length) return { ok: false, code: "invalidPath", detail: "empty" };
  return { ok: true, commands, pointCount };
}
