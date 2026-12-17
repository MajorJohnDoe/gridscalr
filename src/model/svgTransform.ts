import type { SvgPrimitive } from "./svgArtwork";
import { finiteInCoordinateBounds, readNumber, skipSpaces } from "./svgNumbers";

/**
 * Affine matrix helpers and the strict SVG transform-list parser (ADR 0020).
 * Matrices are `[a, b, c, d, e, f]`: x' = a*x + c*y + e, y' = b*x + d*y + f.
 */

export type Matrix = [number, number, number, number, number, number];

export const IDENTITY_MATRIX: Matrix = [1, 0, 0, 1, 0, 0];

/** True when all six matrix entries are finite numbers. */
export function isFiniteMatrix(matrix: readonly number[]): matrix is Matrix {
  return (
    matrix.length === 6 &&
    Number.isFinite(matrix[0]) &&
    Number.isFinite(matrix[1]) &&
    Number.isFinite(matrix[2]) &&
    Number.isFinite(matrix[3]) &&
    Number.isFinite(matrix[4]) &&
    Number.isFinite(matrix[5])
  );
}

export type TransformParseResult =
  { ok: true; matrix: Matrix | null } | { ok: false; code: string; detail?: string };

export function multiplyMatrix(left: Matrix, right: Matrix): Matrix {
  const [a1, b1, c1, d1, e1, f1] = left;
  const [a2, b2, c2, d2, e2, f2] = right;
  return [
    a1 * a2 + c1 * b2,
    b1 * a2 + d1 * b2,
    a1 * c2 + c1 * d2,
    b1 * c2 + d1 * d2,
    a1 * e2 + c1 * f2 + e1,
    b1 * e2 + d1 * f2 + f1,
  ];
}

export function translateMatrix(tx: number, ty: number): Matrix {
  return [1, 0, 0, 1, tx, ty];
}

export function scaleMatrix(sx: number, sy: number): Matrix {
  return [sx, 0, 0, sy, 0, 0];
}

export function rotateMatrix(degreesValue: number): Matrix {
  const radians = (degreesValue * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return [cos, sin, -sin, cos, 0, 0];
}

export function matrixForPrimitive(primitive: SvgPrimitive): Matrix | null {
  const transform = primitive.style?.transform;
  return transform ? [...transform] : null;
}

const TRANSFORM_FUNCTIONS: Readonly<Record<string, [number, number]>> = {
  matrix: [6, 6],
  translate: [1, 2],
  scale: [1, 2],
  rotate: [1, 3],
  skewX: [1, 1],
  skewY: [1, 1],
};

/** Parses an SVG transform list into one affine matrix (or null when absent). */
export function parseTransformList(value: string): TransformParseResult {
  if (!value.trim()) return { ok: true, matrix: null };
  let matrix: Matrix = [1, 0, 0, 1, 0, 0];
  const state = { index: 0 };
  while (state.index < value.length) {
    skipSpaces(value, state);
    if (state.index >= value.length) break;
    const nameMatch = /^[A-Za-z]+/.exec(value.slice(state.index));
    if (!nameMatch) return { ok: false, code: "unsupportedTransform" };
    const name = nameMatch[0];
    state.index += name.length;
    const arity = TRANSFORM_FUNCTIONS[name];
    if (!arity) return { ok: false, code: "unsupportedTransform", detail: name };
    skipSpaces(value, state);
    if (value[state.index] !== "(")
      return { ok: false, code: "unsupportedTransform", detail: name };
    state.index += 1;
    const args: number[] = [];
    for (;;) {
      skipSpaces(value, state);
      if (value[state.index] === ")") {
        state.index += 1;
        break;
      }
      const number = readNumber(value, state, args.length > 0);
      if (number === null || !finiteInCoordinateBounds(number)) {
        return { ok: false, code: "invalidAttribute", detail: "transform" };
      }
      args.push(number);
      skipSpaces(value, state);
    }
    if (args.length < arity[0] || args.length > arity[1]) {
      return { ok: false, code: "unsupportedTransform", detail: name };
    }
    let next: Matrix;
    if (name === "matrix") {
      next = args as Matrix;
    } else if (name === "translate") {
      next = translateMatrix(args[0], args[1] ?? 0);
    } else if (name === "scale") {
      next = scaleMatrix(args[0], args[1] ?? args[0]);
    } else if (name === "rotate") {
      const rotation = rotateMatrix(args[0]);
      if (args.length === 3) {
        const left = multiplyMatrix(translateMatrix(args[1], args[2]), rotation);
        if (!isFiniteMatrix(left)) {
          return { ok: false, code: "invalidAttribute", detail: "transform" };
        }
        next = multiplyMatrix(left, translateMatrix(-args[1], -args[2]));
      } else {
        next = rotation;
      }
    } else if (name === "skewX") {
      next = [1, 0, Math.tan((args[0] * Math.PI) / 180), 1, 0, 0];
    } else {
      next = [1, Math.tan((args[0] * Math.PI) / 180), 0, 1, 0, 0];
    }
    if (!isFiniteMatrix(next)) {
      return { ok: false, code: "invalidAttribute", detail: "transform" };
    }
    const accumulated = multiplyMatrix(matrix, next);
    if (!isFiniteMatrix(accumulated)) {
      return { ok: false, code: "invalidAttribute", detail: "transform" };
    }
    matrix = accumulated;
  }
  return { ok: true, matrix };
}
