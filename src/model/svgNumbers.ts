import { SVG_COORDINATE_LIMIT } from "./svgArtwork";

/**
 * Strict finite number scanner shared by the SVG path, points and transform
 * grammars. It accepts the SVG number syntax and an optional single comma
 * separator between arguments; rejects units, percent, NaN/Infinity and
 * values outside the schema coordinate bound.
 */

const NUMBER_TOKEN = /[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/y;

export function skipSpaces(source: string, state: { index: number }): void {
  while (
    source[state.index] === " " ||
    source[state.index] === "\t" ||
    source[state.index] === "\r" ||
    source[state.index] === "\n"
  ) {
    state.index += 1;
  }
}

export function finiteInCoordinateBounds(value: number): boolean {
  return Number.isFinite(value) && Math.abs(value) <= SVG_COORDINATE_LIMIT;
}

export function readNumber(
  source: string,
  state: { index: number },
  allowSeparator: boolean,
): number | null {
  skipSpaces(source, state);
  let index = state.index;
  if (source[index] === ",") {
    if (!allowSeparator) return null;
    index += 1;
    state.index = index;
    skipSpaces(source, state);
    index = state.index;
  }
  NUMBER_TOKEN.lastIndex = index;
  const match = NUMBER_TOKEN.exec(source);
  if (!match) return null;
  state.index = index + match[0].length;
  const number = Number(match[0]);
  return Number.isFinite(number) ? number : null;
}
