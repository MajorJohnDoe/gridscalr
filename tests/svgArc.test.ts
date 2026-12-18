import { describe, expect, it } from "vitest";
import { SVG_MAX_PATH_POINTS, type SvgPathCommand } from "../src/model/svgArtwork";
import { parsePathData, type PathParseOk } from "../src/model/svgPath";
import { sanitizeSvgText } from "../src/model/svgSanitize";
import type { Point } from "../src/model/types";

const KAPPA = 0.5522847498;
const ALLOWED_OPS = ["M", "L", "Q", "C", "Z"];

function parseOk(d: string, maxPoints?: number): PathParseOk {
  const result = parsePathData(d, maxPoints);
  if (!result.ok) {
    throw new Error(`expected valid path, got ${result.code} ${result.detail ?? ""}`);
  }
  for (const command of result.commands) {
    expect(ALLOWED_OPS).toContain(command.op);
    for (const point of command.points) {
      expect(Number.isFinite(point.x)).toBe(true);
      expect(Number.isFinite(point.y)).toBe(true);
    }
  }
  const counted = result.commands.reduce((total, command) => total + command.points.length, 0);
  expect(result.pointCount).toBe(counted);
  return result;
}

type CubicPoints = [Point, Point, Point];

function cubicSegments(commands: readonly SvgPathCommand[]): CubicPoints[] {
  return commands.map((command) => {
    if (command.op !== "C") throw new Error(`expected C command, got ${command.op}`);
    return command.points;
  });
}

function expectPointClose(
  actual: { x: number; y: number },
  expected: { x: number; y: number },
  digits = 4,
): void {
  expect(actual.x).toBeCloseTo(expected.x, digits);
  expect(actual.y).toBeCloseTo(expected.y, digits);
}

function cubicAt(start: Point, first: Point, second: Point, end: Point, t: number): Point {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const c = 3 * u * t * t;
  const d = t * t * t;
  return {
    x: a * start.x + b * first.x + c * second.x + d * end.x,
    y: a * start.y + b * first.y + c * second.y + d * end.y,
  };
}

describe("SVG elliptical arc conversion", () => {
  it("converts the four quadrant arcs into one cubic each with expected geometry", () => {
    const parsed = parseOk(
      "M 10 0 A 10 10 0 0 1 0 10 A 10 10 0 0 1 -10 0 A 10 10 0 0 1 0 -10 A 10 10 0 0 1 10 0",
    );
    expect(parsed.pointCount).toBe(13);
    expect(parsed.commands).toHaveLength(5);
    expect(parsed.commands[0]).toEqual({ op: "M", points: [{ x: 10, y: 0 }] });
    const segments = cubicSegments(parsed.commands.slice(1));
    expect(segments).toHaveLength(4);
    const endpoints = [
      { x: 0, y: 10 },
      { x: -10, y: 0 },
      { x: 0, y: -10 },
      { x: 10, y: 0 },
    ];
    for (const [index, points] of segments.entries()) {
      expect(points[2]).toEqual(endpoints[index]);
    }
    expectPointClose(segments[0][0], { x: 10, y: 10 * KAPPA });
    expectPointClose(segments[0][1], { x: 10 * KAPPA, y: 10 });
    expectPointClose(segments[1][0], { x: -10 * KAPPA, y: 10 });
    expectPointClose(segments[1][1], { x: -10, y: 10 * KAPPA });
    expectPointClose(segments[2][0], { x: -10, y: -10 * KAPPA });
    expectPointClose(segments[2][1], { x: -10 * KAPPA, y: -10 });
    expectPointClose(segments[3][0], { x: 10 * KAPPA, y: -10 });
    expectPointClose(segments[3][1], { x: 10, y: -10 * KAPPA });
  });

  it("honors all four large-arc and sweep flag combinations", () => {
    const cases = [
      {
        largeArc: false,
        sweep: true,
        segments: 1,
        center: { x: 0, y: 0 },
        firstControl: { x: 1, y: KAPPA },
      },
      {
        largeArc: true,
        sweep: false,
        segments: 3,
        center: { x: 0, y: 0 },
        firstControl: { x: 1, y: -KAPPA },
      },
      {
        largeArc: false,
        sweep: false,
        segments: 1,
        center: { x: 1, y: 1 },
        firstControl: { x: 1 - KAPPA, y: 0 },
      },
      {
        largeArc: true,
        sweep: true,
        segments: 3,
        center: { x: 1, y: 1 },
        firstControl: { x: 1 + KAPPA, y: 0 },
      },
    ];
    for (const entry of cases) {
      const parsed = parseOk(`M 1 0 A 1 1 0 ${entry.largeArc ? 1 : 0} ${entry.sweep ? 1 : 0} 0 1`);
      expect(parsed.pointCount).toBe(1 + entry.segments * 3);
      const segments = cubicSegments(parsed.commands.slice(1));
      expect(segments).toHaveLength(entry.segments);
      expectPointClose(segments[0][0], entry.firstControl);
      let previous: Point = { x: 1, y: 0 };
      for (const points of segments) {
        const end = points[2];
        expect(Math.hypot(end.x - entry.center.x, end.y - entry.center.y)).toBeCloseTo(1, 5);
        const middle = cubicAt(previous, points[0], points[1], end, 0.5);
        expect(Math.hypot(middle.x - entry.center.x, middle.y - entry.center.y)).toBeCloseTo(1, 2);
        previous = end;
      }
      expect(segments.at(-1)?.[2]).toEqual({ x: 0, y: 1 });
    }
  });

  it("applies x-axis rotation consistently, including a 90-degree swap of radii", () => {
    const base = parseOk("M 2 3 A 12 5 0 0 1 14 7");
    const baseSegments = cubicSegments(base.commands.slice(1));
    const angle = 30;
    const radians = (angle * Math.PI) / 180;
    const rotate = (point: Point): Point => ({
      x: point.x * Math.cos(radians) - point.y * Math.sin(radians),
      y: point.x * Math.sin(radians) + point.y * Math.cos(radians),
    });
    const rotatedStart = rotate({ x: 2, y: 3 });
    const rotatedEnd = rotate({ x: 14, y: 7 });
    const rotated = parseOk(
      `M ${rotatedStart.x} ${rotatedStart.y} A 12 5 ${angle} 0 1 ${rotatedEnd.x} ${rotatedEnd.y}`,
    );
    const rotatedSegments = cubicSegments(rotated.commands.slice(1));
    expect(rotatedSegments).toHaveLength(baseSegments.length);
    for (const [index, points] of rotatedSegments.entries()) {
      for (const [pointIndex, point] of points.entries()) {
        expectPointClose(point, rotate(baseSegments[index][pointIndex]));
      }
    }
  });

  it("matches equivalent rotated ellipse and swapped-radius geometry", () => {
    const unrotated = parseOk("M 0 0 A 8 3 0 0 1 10 0");
    const rotated = parseOk("M 0 0 A 3 8 90 0 1 10 0");
    const first = cubicSegments(unrotated.commands.slice(1));
    const second = cubicSegments(rotated.commands.slice(1));
    expect(second).toHaveLength(first.length);
    for (const [index, points] of first.entries()) {
      for (const [pointIndex, point] of points.entries()) {
        expectPointClose(second[index][pointIndex], point);
      }
    }
  });

  it("normalizes relative arcs and implicit repeated arc groups like absolute commands", () => {
    const absolute = parseOk("M 2 3 A 4 2 0 0 1 8 4 A 5 5 0 0 1 13 9");
    const relative = parseOk("M 2 3 a 4 2 0 0 1 6 1 5 5 0 0 1 5 5");
    expect(relative).toEqual(absolute);
  });

  it("accepts packed arc flags and optional comma separators", () => {
    const expected = parseOk("M 10 3 A 10 10 0 0 1 20 10");
    for (const d of [
      "M10 3A10 10 0 0120 10",
      "M10,3A10,10,0,0,1,20,10",
      "M 10 3 A 10 10 0 0,1 20 10",
      "M 10 3 A 10 10 0 01 20 10",
    ]) {
      expect(parseOk(d)).toEqual(expected);
    }
    expect(parseOk("M 0 0 a 10 10 0 0110 0")).toEqual(parseOk("M 0 0 A 10 10 0 0 1 10 0"));
  });

  it("scales radii up when the ellipse is too small for the endpoints", () => {
    const corrected = parseOk("M 0 0 A 1 1 0 0 1 10 0");
    expect(corrected.commands).toHaveLength(3);
    expect(corrected.pointCount).toBe(7);
    const segments = cubicSegments(corrected.commands.slice(1));
    expect(segments).toHaveLength(2);
    expectPointClose(segments[0][2], { x: 5, y: -5 });
    expect(segments[1][2]).toEqual({ x: 10, y: 0 });
    expect(parseOk("M 0 0 A 5 5 0 0 1 10 0")).toEqual(corrected);

    const nonUniform = parseOk("M 0 0 A 1 3 0 0 1 10 0");
    expect(parseOk("M 0 0 A 5 15 0 0 1 10 0")).toEqual(nonUniform);
  });

  it("treats zero and negative radii per the SVG specification", () => {
    for (const d of [
      "M 1 2 A 0 5 0 0 1 8 9",
      "M 1 2 A 5 0 0 0 1 8 9",
      "M 1 2 A 0 0 0 0 1 8 9",
      "M 1 2 a 0 0 0 0 1 7 7",
    ]) {
      const parsed = parseOk(d);
      expect(parsed.commands).toEqual([
        { op: "M", points: [{ x: 1, y: 2 }] },
        { op: "L", points: [{ x: 8, y: 9 }] },
      ]);
      expect(parsed.pointCount).toBe(2);
    }
    expect(parseOk("M 0 0 A -1 -2 0 0 1 10 0")).toEqual(parseOk("M 0 0 A 1 2 0 0 1 10 0"));
    expect(parseOk("M 0 0 A -5 -5 0 0 1 10 0")).toEqual(parseOk("M 0 0 A 5 5 0 0 1 10 0"));
  });

  it("omits arcs with coincident endpoints and keeps the current point", () => {
    const parsed = parseOk("M 5 5 A 10 10 0 0 1 5 5 a 10 10 0 1 1 0 0 L 7 8");
    expect(parsed.commands).toEqual([
      { op: "M", points: [{ x: 5, y: 5 }] },
      { op: "L", points: [{ x: 7, y: 8 }] },
    ]);
    expect(parsed.pointCount).toBe(2);
    expect(parseOk("M 5 5 A 10 0 0 0 1 5 5 A 0 0 0 0 1 5 5")).toEqual({
      ok: true,
      commands: [{ op: "M", points: [{ x: 5, y: 5 }] }],
      pointCount: 1,
    });
  });

  it("rejects malformed arc arguments with invalidPath and technical details", () => {
    const cases: Array<[string, string, string]> = [
      ["missing endpoint coordinate", "M 0 0 A 10 10 0 0 1 10", "number"],
      ["missing flag", "M 0 0 A 10 10 0 0", "flag"],
      ["non-binary large-arc flag", "M 0 0 A 10 10 0 2 1 10 0", "flag"],
      ["non-binary sweep flag", "M 0 0 A 10 10 0 0 2 10 0", "flag"],
      ["signed flag", "M 0 0 A 10 10 0 -0 1 10 0", "flag"],
      ["double comma before flag", "M 0 0 A 10 10 0 0,,1 10 0", "flag"],
      ["comma after command letter", "M 0 0 A,10 10 0 0 1 10 0", "number"],
      ["non-finite radius", "M 0 0 A 1e999 10 0 0 1 10 0", "number"],
      ["non-numeric argument", "M 0 0 A 10 x 0 0 1 10 0", "number"],
      ["unknown command after arc", "M 0 0 A 10 10 0 0 1 10 0 K 0 0", "K"],
    ];
    for (const [label, d, detail] of cases) {
      expect(parsePathData(d), label).toEqual({ ok: false, code: "invalidPath", detail });
    }
  });

  it("rejects out-of-range arc arguments and derived geometry with invalidPath range", () => {
    const cases = [
      "M 0 0 A 2000000 10 0 0 1 10 0",
      "M 0 0 A 10 10 1000001 0 1 10 0",
      "M 0 0 A 10 10 0 0 1 2000000 0",
      "M 999999 0 a 5 5 0 0 1 10 0",
      "M 707106.781 707106.781 A 1000000 1000000 0 0 1 -707106.781 707106.781",
    ];
    for (const d of cases) {
      expect(parsePathData(d), d).toEqual({ ok: false, code: "invalidPath", detail: "range" });
    }
  });

  it("enforces the path point budget for emitted cubic arc segments", () => {
    const d = "M 1 0 A 1 1 0 1 1 0 1";
    const parsed = parseOk(d, 10);
    expect(parsed.pointCount).toBe(10);
    expect(parsePathData(d, 9)).toEqual({ ok: false, code: "pathPointLimit" });
    expect(parsePathData("M 0 0 A 0 0 0 0 1 1 1", 2).ok).toBe(true);
    expect(parsePathData("M 0 0 A 0 0 0 0 1 1 1", 1)).toEqual({
      ok: false,
      code: "pathPointLimit",
    });
    expect(parsePathData("M 0 0 A 5 5 0 0 1 0 0", 1).ok).toBe(true);
  });

  it("rejects arc paths beyond SVG_MAX_PATH_POINTS in the sanitizer", () => {
    const pair = "A 1 1 0 0 1 2 0 A 1 1 0 0 0 0 0 ";
    const repeats = Math.ceil(SVG_MAX_PATH_POINTS / 12) + 1;
    const d = `M 0 0 ${pair.repeat(repeats)}`;
    const result = sanitizeSvgText(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="${d}"/></svg>`,
    );
    expect(result).toEqual({ ok: false, code: "pathPointLimit" });
  });

  it("does not make a following smooth curve reflect across an arc", () => {
    const parsed = parseOk("M 0 0 A 5 5 0 0 1 5 5 S 15 15 20 20 T 30 30");
    expect(parsed.commands[2]).toMatchObject({
      op: "C",
      points: [
        { x: 5, y: 5 },
        { x: 15, y: 15 },
        { x: 20, y: 20 },
      ],
    });
    expect(parsed.commands[3]).toMatchObject({
      op: "Q",
      points: [
        { x: 20, y: 20 },
        { x: 30, y: 30 },
      ],
    });
  });
});
