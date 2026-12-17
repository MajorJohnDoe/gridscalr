import { canonicalSvgPaint } from "./svgPaint";
import { finiteInCoordinateBounds, readNumber, skipSpaces } from "./svgNumbers";
import { SVG_COORDINATE_LIMIT, type SvgStyle } from "./svgArtwork";
import type { XmlAttribute } from "./svgXml";

/**
 * Strict SVG presentation-attribute and `style` declaration parser (ADR 0020).
 * Only the closed property allowlist is accepted; CSS escapes, comments,
 * `@import`, `url()`, expressions, unknown properties and percentages are
 * rejected with specific codes.
 */

export type StyleParseResult =
  { ok: true; style?: SvgStyle } | { ok: false; code: string; detail?: string };

export const PRESENTATION_ATTRIBUTES: ReadonlySet<string> = new Set([
  "fill",
  "stroke",
  "stroke-width",
  "opacity",
  "fill-opacity",
  "stroke-opacity",
  "fill-rule",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-dasharray",
]);

export const FORBIDDEN_CSS_PATTERN =
  /(?:url\s*\(|expression\s*\(|javascript\s*:|vbscript\s*:|data\s*:)/i;

const STYLE_PROPERTIES: ReadonlySet<string> = new Set(PRESENTATION_ATTRIBUTES);

function controlCharacter(value: string): boolean {
  for (const character of value) {
    const code = character.codePointAt(0) ?? 0;
    if (code < 32 || code === 127) return true;
  }
  return false;
}

/** Quick scan used on ignored metadata attributes and style values. */
export function unsafeCssValue(value: string): string | null {
  if (controlCharacter(value) || value.includes("\\") || value.includes("/*"))
    return "cssForbidden";
  if (/@import\b/i.test(value) || /@/i.test(value)) return "cssImportForbidden";
  if (FORBIDDEN_CSS_PATTERN.test(value)) {
    return /url\s*\(/i.test(value) ? "cssUrlForbidden" : "cssForbidden";
  }
  if (value.includes("!")) return "cssForbidden";
  return null;
}

function parseDeclarations(
  value: string,
): { ok: true; map: Map<string, string> } | { ok: false; code: string; detail?: string } {
  const unsafe = unsafeCssValue(value);
  if (unsafe) return { ok: false, code: unsafe };
  const map = new Map<string, string>();
  for (const raw of value.split(";")) {
    const declaration = raw.trim();
    if (!declaration) continue;
    const colon = declaration.indexOf(":");
    if (colon <= 0) return { ok: false, code: "cssForbidden", detail: "style" };
    const property = declaration.slice(0, colon).trim().toLowerCase();
    const propertyValue = declaration.slice(colon + 1).trim();
    if (!STYLE_PROPERTIES.has(property)) {
      return { ok: false, code: "unsupportedStyleProperty", detail: property.slice(0, 32) };
    }
    if (!propertyValue) return { ok: false, code: "invalidAttribute", detail: property };
    map.set(property, propertyValue);
  }
  return { ok: true, map };
}

function parseNumberValue(value: string, allowPx = true): number | null {
  let text = value.trim();
  if (allowPx && /px$/i.test(text)) text = text.slice(0, -2).trim();
  if (!text || !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(text)) return null;
  const number = Number(text);
  return Number.isFinite(number) ? number : null;
}

function parseDashArray(value: string): { ok: true; values?: number[] } | { ok: false } {
  const trimmed = value.trim().toLowerCase();
  if (!trimmed) return { ok: false };
  if (trimmed === "none") return { ok: true };
  const state = { index: 0 };
  const numbers: number[] = [];
  skipSpaces(trimmed, state);
  while (state.index < trimmed.length) {
    const number = readNumber(trimmed, state, false);
    if (number === null || !Number.isFinite(number) || number < 0) return { ok: false };
    numbers.push(number);
    if (numbers.length > 256) return { ok: false };
    skipSpaces(trimmed, state);
    if (trimmed[state.index] === ",") {
      state.index += 1;
      skipSpaces(trimmed, state);
      if (state.index >= trimmed.length) return { ok: false };
    }
  }
  return { ok: true, values: numbers.length ? numbers : undefined };
}

interface WorkingStyle {
  fill?: string;
  stroke?: string;
  fillAlpha: number;
  strokeAlpha: number;
  strokeWidth?: number;
  opacity?: number;
  fillOpacity?: number;
  strokeOpacity?: number;
  fillRule?: "nonzero" | "evenodd";
  lineCap?: "butt" | "round" | "square";
  lineJoin?: "miter" | "round" | "bevel";
  dashArray?: number[];
}

function applyProperty(
  working: WorkingStyle,
  property: string,
  value: string,
): { ok: true } | { ok: false; code: string; detail?: string } {
  if (unsafeCssValue(value)) {
    return { ok: false, code: unsafeCssValue(value) ?? "cssForbidden", detail: property };
  }
  if (property === "fill" || property === "stroke") {
    const paint = canonicalSvgPaint(value);
    if (!paint) return { ok: false, code: "invalidPaint", detail: value.slice(0, 32) };
    if (property === "fill") {
      working.fill = paint.paint;
      working.fillAlpha = paint.alpha;
    } else {
      working.stroke = paint.paint;
      working.strokeAlpha = paint.alpha;
    }
    return { ok: true };
  }
  if (property === "stroke-width") {
    const number = parseNumberValue(value, false);
    if (number === null || number < 0 || number > SVG_COORDINATE_LIMIT) {
      return { ok: false, code: "invalidAttribute", detail: property };
    }
    working.strokeWidth = number;
    return { ok: true };
  }
  if (property === "opacity" || property === "fill-opacity" || property === "stroke-opacity") {
    const number = parseNumberValue(value, false);
    if (number === null || number < 0 || number > 1) {
      return { ok: false, code: "invalidAttribute", detail: property };
    }
    if (property === "opacity") working.opacity = number;
    else if (property === "fill-opacity") working.fillOpacity = number;
    else working.strokeOpacity = number;
    return { ok: true };
  }
  if (property === "fill-rule") {
    const lowered = value.trim().toLowerCase();
    if (lowered !== "nonzero" && lowered !== "evenodd") {
      return { ok: false, code: "invalidAttribute", detail: property };
    }
    working.fillRule = lowered;
    return { ok: true };
  }
  if (property === "stroke-linecap") {
    const lowered = value.trim().toLowerCase();
    if (lowered !== "butt" && lowered !== "round" && lowered !== "square") {
      return { ok: false, code: "invalidAttribute", detail: property };
    }
    working.lineCap = lowered;
    return { ok: true };
  }
  if (property === "stroke-linejoin") {
    const lowered = value.trim().toLowerCase();
    if (lowered !== "miter" && lowered !== "round" && lowered !== "bevel") {
      return { ok: false, code: "invalidAttribute", detail: property };
    }
    working.lineJoin = lowered;
    return { ok: true };
  }
  if (property === "stroke-dasharray") {
    const parsed = parseDashArray(value);
    if (!parsed.ok) return { ok: false, code: "invalidAttribute", detail: property };
    working.dashArray = parsed.values;
    return { ok: true };
  }
  return { ok: false, code: "unsupportedStyleProperty", detail: property };
}

/** Parses presentation attributes plus the optional `style` attribute. */
export function parseStyleAttributes(attributes: readonly XmlAttribute[]): StyleParseResult {
  const declarative = new Map<string, string>();
  let styleValue: string | undefined;
  for (const attribute of attributes) {
    if (attribute.name === "style") {
      styleValue = attribute.value;
    } else if (PRESENTATION_ATTRIBUTES.has(attribute.name)) {
      declarative.set(attribute.name, attribute.value);
    }
  }
  if (styleValue !== undefined) {
    const parsed = parseDeclarations(styleValue);
    if (!parsed.ok) return parsed;
    for (const [property, value] of parsed.map) declarative.set(property, value);
  }
  const working: WorkingStyle = { fillAlpha: 1, strokeAlpha: 1 };
  for (const [property, value] of declarative) {
    const applied = applyProperty(working, property, value);
    if (!applied.ok) return applied;
  }
  const style: SvgStyle = {};
  if (working.fill !== undefined) style.fill = working.fill;
  if (working.stroke !== undefined) style.stroke = working.stroke;
  if (working.strokeWidth !== undefined) style.strokeWidth = working.strokeWidth;
  if (working.opacity !== undefined) style.opacity = working.opacity;
  const fillOpacity = (working.fillOpacity ?? 1) * working.fillAlpha;
  const strokeOpacity = (working.strokeOpacity ?? 1) * working.strokeAlpha;
  if (fillOpacity !== 1) style.fillOpacity = fillOpacity;
  if (strokeOpacity !== 1) style.strokeOpacity = strokeOpacity;
  if (working.fillRule) style.fillRule = working.fillRule;
  if (working.lineCap) style.lineCap = working.lineCap;
  if (working.lineJoin) style.lineJoin = working.lineJoin;
  if (working.dashArray) style.dashArray = working.dashArray;
  return Object.keys(style).length ? { ok: true, style } : { ok: true };
}

/** Parses a unitless or px coordinate/value attribute strictly. */
export function parseSvgNumberAttribute(
  value: string,
  options: { nonNegative?: boolean; allowPx?: boolean } = {},
): number | null {
  const number = parseNumberValue(value, options.allowPx ?? true);
  if (number === null || !finiteInCoordinateBounds(number)) return null;
  if (options.nonNegative && number < 0) return null;
  return number;
}
