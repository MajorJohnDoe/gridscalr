import type { SvgPathCommand } from "./svgArtwork";
import type { Point } from "./types";

/**
 * Elliptical-arc endpoint-to-center parameterization and cubic Bézier
 * conversion for SVG path data (ADR 0020). Follows the standard SVG
 * implementation notes (F.6.5/F.6.6) and emits at most four absolute `C`
 * commands per arc, each spanning at most 90 degrees.
 */

const TAU = Math.PI * 2;
const HALF_PI = Math.PI / 2;
const MAX_ARC_SEGMENTS = 4;
const SEGMENT_EPSILON = 1e-12;

export interface SvgArcGeometry {
  start: Point;
  end: Point;
  rx: number;
  ry: number;
  /** x-axis rotation in degrees. */
  rotation: number;
  largeArc: boolean;
  sweep: boolean;
}

export interface SvgArcConversion {
  commands: SvgPathCommand[];
  pointCount: number;
}

function allFinite(...values: number[]): boolean {
  return values.every((value) => Number.isFinite(value));
}

/**
 * Converts one SVG elliptical arc into absolute normalized commands: a line
 * for a zero radius, no command for coincident endpoints, otherwise one to
 * four cubic Bézier segments. Returns null when the derived geometry is not
 * finite so the path parser can reject it as out of range.
 */
export function convertArcToCubics(arc: SvgArcGeometry): SvgArcConversion | null {
  const { start, end } = arc;
  if (!allFinite(start.x, start.y, end.x, end.y, arc.rx, arc.ry, arc.rotation)) return null;
  if (start.x === end.x && start.y === end.y) return { commands: [], pointCount: 0 };
  let rx = Math.abs(arc.rx);
  let ry = Math.abs(arc.ry);
  if (rx === 0 || ry === 0) {
    return {
      commands: [{ op: "L", points: [{ x: end.x, y: end.y }] }],
      pointCount: 1,
    };
  }

  const phi = ((arc.rotation % 360) * Math.PI) / 180;
  const cosPhi = Math.cos(phi);
  const sinPhi = Math.sin(phi);
  const dx2 = (start.x - end.x) / 2;
  const dy2 = (start.y - end.y) / 2;
  const x1p = cosPhi * dx2 + sinPhi * dy2;
  const y1p = -sinPhi * dx2 + cosPhi * dy2;

  // Scale radii up when the endpoints are too far apart for the ellipse.
  const radiusScale = Math.hypot(x1p / rx, y1p / ry);
  if (!Number.isFinite(radiusScale)) return null;
  if (radiusScale > 1) {
    rx *= radiusScale;
    ry *= radiusScale;
  }
  if (!allFinite(rx, ry)) return null;

  const x1n = x1p / rx;
  const y1n = y1p / ry;
  const norm = Math.hypot(x1n, y1n);
  if (!Number.isFinite(norm) || norm <= 0) return null;

  const sign = arc.largeArc !== arc.sweep ? 1 : -1;
  const unit = Math.sqrt(Math.max(0, 1 - norm * norm));
  const coeff = (sign * unit) / norm;
  if (!Number.isFinite(coeff)) return null;
  const cxRatio = coeff * y1n;
  const cyRatio = -coeff * x1n;
  const cxPrime = cxRatio * rx;
  const cyPrime = cyRatio * ry;
  const cx = cosPhi * cxPrime - sinPhi * cyPrime + (start.x + end.x) / 2;
  const cy = sinPhi * cxPrime + cosPhi * cyPrime + (start.y + end.y) / 2;
  if (!allFinite(cx, cy)) return null;

  const ux = x1n - cxRatio;
  const uy = y1n - cyRatio;
  const vx = -x1n - cxRatio;
  const vy = -y1n - cyRatio;
  const theta1 = Math.atan2(uy, ux);
  let delta = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  if (!arc.sweep && delta > 0) delta -= TAU;
  if (arc.sweep && delta < 0) delta += TAU;
  if (!allFinite(theta1, delta)) return null;

  // Ignore trigonometric rounding at exact quadrant multiples so a 90-degree
  // arc stays one cubic segment instead of splitting into two.
  const segments = Math.min(
    MAX_ARC_SEGMENTS,
    Math.max(1, Math.ceil(Math.abs(delta) / HALF_PI - SEGMENT_EPSILON)),
  );
  const thetaStep = delta / segments;
  const alpha = (4 / 3) * Math.tan(thetaStep / 4);

  const pointAt = (theta: number): Point => ({
    x: cx + rx * cosPhi * Math.cos(theta) - ry * sinPhi * Math.sin(theta),
    y: cy + rx * sinPhi * Math.cos(theta) + ry * cosPhi * Math.sin(theta),
  });
  const derivativeAt = (theta: number): Point => ({
    x: -rx * cosPhi * Math.sin(theta) - ry * sinPhi * Math.cos(theta),
    y: -rx * sinPhi * Math.sin(theta) + ry * cosPhi * Math.cos(theta),
  });

  const commands: SvgPathCommand[] = [];
  for (let index = 0; index < segments; index += 1) {
    const thetaA = theta1 + thetaStep * index;
    const thetaB = theta1 + thetaStep * (index + 1);
    const from = index === 0 ? start : pointAt(thetaA);
    const to = index === segments - 1 ? end : pointAt(thetaB);
    const tangentA = derivativeAt(thetaA);
    const tangentB = derivativeAt(thetaB);
    const cp1 = {
      x: from.x + alpha * tangentA.x,
      y: from.y + alpha * tangentA.y,
    };
    const cp2 = {
      x: to.x - alpha * tangentB.x,
      y: to.y - alpha * tangentB.y,
    };
    if (!allFinite(cp1.x, cp1.y, cp2.x, cp2.y, to.x, to.y)) return null;
    commands.push({ op: "C", points: [cp1, cp2, { x: to.x, y: to.y }] });
  }
  return { commands, pointCount: commands.length * 3 };
}
