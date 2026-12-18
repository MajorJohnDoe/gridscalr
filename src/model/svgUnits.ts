import { SVG_COORDINATE_LIMIT, SVG_VIEWBOX_LIMIT, type SvgViewBox } from "./svgArtwork";
import type { XmlAttribute } from "./svgXml";

/**
 * Pure SVG length helpers (ADR 0020): strict absolute CSS length parsing,
 * 96 DPI unit conversion shared with later stroke-width units, and root
 * viewport viewBox/dimension parsing. No DOM, locale or platform dependency.
 */

export type SvgAbsoluteUnit = "px" | "mm" | "cm" | "pt" | "pc" | "in";

export interface ParsedSvgLength {
  value: number;
  unit: SvgAbsoluteUnit | "percent" | null;
}

export const SVG_PX_PER_INCH = 96;

export const SVG_ABSOLUTE_UNIT_PX: Readonly<Record<SvgAbsoluteUnit, number>> = {
  px: 1,
  in: SVG_PX_PER_INCH,
  cm: SVG_PX_PER_INCH / 2.54,
  mm: SVG_PX_PER_INCH / 25.4,
  pt: SVG_PX_PER_INCH / 72,
  pc: SVG_PX_PER_INCH / 6,
};

const LENGTH_PATTERN =
  /^([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)(?:\s*(px|mm|cm|pt|pc|in|%))?$/i;

export function parseSvgLength(raw: string): ParsedSvgLength | null {
  if (typeof raw !== "string") return null;
  const match = LENGTH_PATTERN.exec(raw.trim());
  if (!match) return null;
  const value = Number(match[1]);
  if (!Number.isFinite(value)) return null;
  const suffix = match[2]?.toLowerCase();
  if (!suffix) return { value, unit: null };
  if (suffix === "%") return { value, unit: "percent" };
  return { value, unit: suffix as SvgAbsoluteUnit };
}

/** Converts a unitless/px/absolute length to px; null for percentages. */
export function svgLengthToPx(length: ParsedSvgLength): number | null {
  if (length.unit === "percent") return null;
  if (length.unit === null) return length.value;
  return length.value * SVG_ABSOLUTE_UNIT_PX[length.unit];
}

export type RootViewBoxResult =
  | { ok: true; viewBox: SvgViewBox }
  | { ok: false; code: "invalidViewBox" | "invalidAttribute"; detail?: string };

function attributeValue(attributes: readonly XmlAttribute[], name: string): string | undefined {
  return attributes.find((attribute) => attribute.name === name)?.value;
}

function parseViewBox(value: string): SvgViewBox | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const values = trimmed
    .replace(/,/g, " ")
    .split(/\s+/)
    .map((part) => Number(part));
  if (values.length !== 4 || values.some((part) => !Number.isFinite(part))) return null;
  const [x, y, width, height] = values;
  if (
    Math.abs(x) > SVG_COORDINATE_LIMIT ||
    Math.abs(y) > SVG_COORDINATE_LIMIT ||
    !(width > 0) ||
    !(height > 0) ||
    width > SVG_VIEWBOX_LIMIT ||
    height > SVG_VIEWBOX_LIMIT
  ) {
    return null;
  }
  return { x, y, width, height };
}

function dimensionInBounds(raw: string): "percent" | number | null {
  const parsed = parseSvgLength(raw);
  if (!parsed) return null;
  if (parsed.unit === "percent") {
    return parsed.value > 0 && parsed.value <= SVG_VIEWBOX_LIMIT ? "percent" : null;
  }
  const px = svgLengthToPx(parsed);
  if (px === null || !Number.isFinite(px) || !(px > 0) || px > SVG_VIEWBOX_LIMIT) return null;
  return px;
}

/**
 * Establishes the root viewBox (ADR 0020). With an explicit viewBox, optional
 * absolute-unit width/height are inert but finite/positive/bounded; without
 * one, unitless/px/absolute lengths convert to px at 96 DPI and percentages or
 * relative units reject with invalidViewBox.
 */
export function parseSvgRootViewBox(attributes: readonly XmlAttribute[]): RootViewBoxResult {
  const viewBoxRaw = attributeValue(attributes, "viewBox");
  if (viewBoxRaw !== undefined) {
    const viewBox = parseViewBox(viewBoxRaw);
    if (!viewBox) return { ok: false, code: "invalidViewBox" };
    for (const dimension of ["width", "height"]) {
      const raw = attributeValue(attributes, dimension);
      if (raw !== undefined && dimensionInBounds(raw) === null) {
        return { ok: false, code: "invalidAttribute", detail: dimension };
      }
    }
    return { ok: true, viewBox };
  }
  const widthRaw = attributeValue(attributes, "width");
  const heightRaw = attributeValue(attributes, "height");
  if (widthRaw === undefined || heightRaw === undefined) {
    return { ok: false, code: "invalidViewBox" };
  }
  const width = dimensionInBounds(widthRaw);
  const height = dimensionInBounds(heightRaw);
  if (typeof width !== "number" || typeof height !== "number") {
    return { ok: false, code: "invalidViewBox" };
  }
  return { ok: true, viewBox: { x: 0, y: 0, width, height } };
}
