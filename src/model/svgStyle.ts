import { canonicalSvgPaint, parseSvgPaint } from "./svgPaint";
import { finiteInCoordinateBounds, readNumber, skipSpaces } from "./svgNumbers";
import { SVG_COORDINATE_LIMIT, type SvgStyle } from "./svgArtwork";
import { INERT_STYLE_PROPERTIES, validateInertStyleValue } from "./svgInertStyle";
import { parseClipPathValue } from "./svgClip";
import { parseSvgLength, svgLengthToPx } from "./svgUnits";
import type { XmlAttribute } from "./svgXml";

/**
 * Strict SVG presentation-attribute and `style` declaration parser (ADR 0020).
 * Only the closed property allowlist is accepted; CSS escapes, comments,
 * `@import`, `url()`, expressions, unknown properties, percentages on numeric
 * values and relative units are rejected with specific codes. `stroke-width`
 * accepts unitless/px/absolute CSS lengths at 96 DPI through `svgUnits.ts`.
 * Harmless default/hint properties are validated in `svgInertStyle.ts` and
 * never persisted into `SvgStyle`; `clip-rule` and local `clip-path` ids are
 * returned separately for clip definitions only.
 */

export interface SvgColorContext {
  hex: string;
  alpha: number;
}

export type StyleParseResult =
  | {
      ok: true;
      style?: SvgStyle;
      color?: SvgColorContext;
      displayNone?: boolean;
      clipPath?: string;
      clipRule?: "nonzero" | "evenodd";
    }
  | { ok: false; code: string; detail?: string };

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
  "color",
  "enable-background",
  "display",
  "clip-path",
  ...INERT_STYLE_PROPERTIES,
]);

export const FORBIDDEN_CSS_PATTERN =
  /(?:url\s*\(|expression\s*\(|javascript\s*:|vbscript\s*:|data\s*:)/i;

const NON_URL_CSS_PATTERN = /(?:expression\s*\(|javascript\s*:|vbscript\s*:|data\s*:)/i;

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

/** Unsafe CSS scan without the url() check; clip-path validates its own URL. */
export function unsafeCssShell(value: string): string | null {
  if (controlCharacter(value) || value.includes("\\") || value.includes("/*"))
    return "cssForbidden";
  if (/@import\b/i.test(value) || /@/i.test(value)) return "cssImportForbidden";
  if (NON_URL_CSS_PATTERN.test(value)) return "cssForbidden";
  if (value.includes("!")) return "cssForbidden";
  return null;
}

function unsafeClipPathDeclaration(value: string): string | null {
  const parsed = parseClipPathValue(value);
  if (parsed.ok) return null;
  if (/url\s*\(/i.test(value)) return "cssUrlForbidden";
  return unsafeCssValue(value);
}

/** Every raw declaration is checked; a later override never hides unsafe CSS. */
function unsafeDeclarationValue(property: string, value: string): string | null {
  if (property === "clip-path") return unsafeClipPathDeclaration(value);
  return unsafeCssValue(value);
}

/**
 * Style-attribute scan for the global/ignored subtree pass. Any raw
 * declaration with `url()` is rejected unless this is a rendered context that
 * permits the exact local `clip-path:url(#id)` (validated later by the property
 * parser); ignored metadata/editor subtrees pass `allowLocalClipPath = false`,
 * and external, malformed, escaped or whitespace URL text stays
 * `cssUrlForbidden`.
 */
export function unsafeStyleAttribute(value: string, allowLocalClipPath = false): string | null {
  const shell = unsafeCssShell(value);
  if (shell) return shell;
  for (const raw of value.split(";")) {
    const declaration = raw.trim();
    if (!declaration) continue;
    const colon = declaration.indexOf(":");
    const property = colon > 0 ? declaration.slice(0, colon).trim().toLowerCase() : "";
    const propertyValue = colon > 0 ? declaration.slice(colon + 1) : declaration;
    if (/url\s*\(/i.test(propertyValue)) {
      if (allowLocalClipPath && property === "clip-path" && parseClipPathValue(propertyValue).ok) {
        continue;
      }
      return "cssUrlForbidden";
    }
    const unsafe = unsafeDeclarationValue(property, propertyValue);
    if (unsafe) return unsafe;
  }
  return null;
}

function createWorkingStyle(): WorkingStyle {
  return { fillAlpha: 1, strokeAlpha: 1 };
}

function parseDeclarations(
  value: string,
): { ok: true; map: Map<string, string> } | { ok: false; code: string; detail?: string } {
  const unsafe = unsafeCssShell(value);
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
      const valueUnsafe = unsafeCssValue(propertyValue);
      if (valueUnsafe) return { ok: false, code: valueUnsafe, detail: property.slice(0, 32) };
      return { ok: false, code: "unsupportedStyleProperty", detail: property.slice(0, 32) };
    }
    if (!propertyValue) return { ok: false, code: "invalidAttribute", detail: property };
    const rawUnsafe = unsafeDeclarationValue(property, propertyValue);
    if (rawUnsafe) return { ok: false, code: rawUnsafe, detail: property.slice(0, 32) };
    const checked = applyProperty(createWorkingStyle(), property, propertyValue);
    if (!checked.ok) return checked;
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

/**
 * Parses a stroke width through the shared 96 DPI length helper: unitless and
 * px values are user units, absolute CSS units convert deterministically, and
 * percentages, relative units, non-finite/negative/over-limit values reject.
 */
function parseStrokeWidthValue(value: string): number | null {
  const parsed = parseSvgLength(value);
  if (!parsed) return null;
  const width = svgLengthToPx(parsed);
  if (width === null || !Number.isFinite(width)) return null;
  if (width < 0 || width > SVG_COORDINATE_LIMIT) return null;
  return width === 0 ? 0 : width;
}

/** Closed harmless grammar for the ignored SVG 1.1 `enable-background`. */
function parseEnableBackground(value: string): boolean {
  const parts = value.trim().split(/\s+/);
  const keyword = (parts[0] ?? "").toLowerCase();
  if (keyword === "accumulate") return parts.length === 1;
  if (keyword !== "new") return false;
  if (parts.length === 1) return true;
  if (parts.length !== 5) return false;
  return parts.slice(1).every((part) => {
    const number = parseNumberValue(part, false);
    return number !== null && Math.abs(number) <= SVG_COORDINATE_LIMIT;
  });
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
  color?: SvgColorContext;
  displayNone?: boolean;
  clipPath?: string;
  clipRule?: "nonzero" | "evenodd";
}

function applyProperty(
  working: WorkingStyle,
  property: string,
  value: string,
): { ok: true } | { ok: false; code: string; detail?: string } {
  if (property === "clip-path") {
    const parsed = parseClipPathValue(value);
    if (!parsed.ok) return parsed;
    if (parsed.id !== undefined) working.clipPath = parsed.id;
    return { ok: true };
  }
  const unsafe = unsafeCssValue(value);
  if (unsafe) return { ok: false, code: unsafe, detail: property };
  if (property === "clip-rule") {
    const lowered = value.trim().toLowerCase();
    if (lowered !== "nonzero" && lowered !== "evenodd") {
      return { ok: false, code: "invalidAttribute", detail: property };
    }
    working.clipRule = lowered;
    return { ok: true };
  }
  if (INERT_STYLE_PROPERTIES.has(property)) {
    if (!validateInertStyleValue(property, value)) {
      return { ok: false, code: "invalidAttribute", detail: property };
    }
    return { ok: true };
  }
  if (property === "display") {
    const lowered = value.trim().toLowerCase();
    if (lowered === "inline") return { ok: true };
    if (lowered === "none") {
      working.displayNone = true;
      return { ok: true };
    }
    return { ok: false, code: "invalidAttribute", detail: "display" };
  }
  if (property === "enable-background") {
    if (!parseEnableBackground(value)) {
      return { ok: false, code: "invalidAttribute", detail: property };
    }
    return { ok: true };
  }
  if (property === "color") {
    const parsed = parseSvgPaint(value);
    if (!parsed || parsed.kind !== "color") {
      return { ok: false, code: "invalidPaint", detail: value.slice(0, 32) };
    }
    working.color = { hex: parsed.hex, alpha: parsed.alpha };
    return { ok: true };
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
    const width = parseStrokeWidthValue(value);
    if (width === null) {
      return { ok: false, code: "invalidAttribute", detail: property };
    }
    working.strokeWidth = width;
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
      // Validate each presentation attribute independently so a style override
      // cannot hide unsafe or malformed raw attribute values.
      const checked = applyProperty(createWorkingStyle(), attribute.name, attribute.value);
      if (!checked.ok) return checked;
      declarative.set(attribute.name, attribute.value);
    }
  }
  if (styleValue !== undefined) {
    const parsed = parseDeclarations(styleValue);
    if (!parsed.ok) return parsed;
    for (const [property, value] of parsed.map) declarative.set(property, value);
  }
  const working = createWorkingStyle();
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
  return {
    ok: true,
    ...(Object.keys(style).length ? { style } : {}),
    ...(working.color ? { color: working.color } : {}),
    ...(working.displayNone ? { displayNone: true } : {}),
    ...(working.clipPath !== undefined ? { clipPath: working.clipPath } : {}),
    ...(working.clipRule ? { clipRule: working.clipRule } : {}),
  };
}

/**
 * Resolves explicit `fill`/`stroke: currentColor` declarations against the
 * effective inherited `color` without adding a persistent style field. Without
 * a `color`, `currentColor` stays for the renderer's item-colour fallback.
 */
export function resolveCurrentColor(
  style: SvgStyle | undefined,
  color: SvgColorContext | undefined,
): SvgStyle | undefined {
  if (!style || !color) return style;
  const next: SvgStyle = { ...style };
  if (next.fill === "currentColor") {
    next.fill = color.hex;
    if (color.alpha !== 1) next.fillOpacity = (next.fillOpacity ?? 1) * color.alpha;
  }
  if (next.stroke === "currentColor") {
    next.stroke = color.hex;
    if (color.alpha !== 1) next.strokeOpacity = (next.strokeOpacity ?? 1) * color.alpha;
  }
  return next;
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
