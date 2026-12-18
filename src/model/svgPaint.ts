import { canonicalColor, DEFAULT_COLOR } from "./color";

/**
 * Strict SVG paint parser and canonicalizer (ADR 0020). Only `none`,
 * `currentColor`, the 16 basic CSS colours, `transparent`, hex colours and
 * rgb()/rgba() are accepted; rgb()/rgba() channels are either three integers
 * 0–255 or three CSS Color 3 percentages 0–100 % (rounded/clamped to 8-bit).
 * Anything else (url(), hsl(), named CSS colours outside the closed set,
 * mixed channel forms, expressions, control characters) is rejected.
 * Canonical output is `none`, `currentColor` or lowercase `#rrggbb`, with any
 * alpha folded into the owning fill/stroke opacity by the sanitizer.
 */

export interface SvgRgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

export type ParsedSvgPaint =
  { kind: "none" } | { kind: "currentColor" } | { kind: "color"; hex: string; alpha: number };

const BASIC_COLORS: Readonly<Record<string, string>> = {
  black: "#000000",
  silver: "#c0c0c0",
  gray: "#808080",
  grey: "#808080",
  white: "#ffffff",
  maroon: "#800000",
  red: "#ff0000",
  purple: "#800080",
  fuchsia: "#ff00ff",
  green: "#008000",
  lime: "#00ff00",
  olive: "#808000",
  yellow: "#ffff00",
  navy: "#000080",
  blue: "#0000ff",
  teal: "#008080",
  aqua: "#00ffff",
};

const RGB_PATTERN =
  /^rgba?\(\s*([^\s,/()]+)\s*[,\s]\s*([^\s,/()]+)\s*[,\s]\s*([^\s,/()]+)(?:\s*[,/]\s*([0-9.]+)(%?))?\s*\)$/;
const CHANNEL_INTEGER = /^[0-9]{1,3}$/;
const CHANNEL_PERCENT = /^(?:\d+(?:\.\d+)?|\.\d+)%$/;

interface ParsedChannel {
  kind: "integer" | "percent";
  value: number;
}

function parseChannel(raw: string): ParsedChannel | null {
  if (CHANNEL_INTEGER.test(raw)) {
    const value = Number(raw);
    return value >= 0 && value <= 255 ? { kind: "integer", value } : null;
  }
  if (!CHANNEL_PERCENT.test(raw)) return null;
  const value = Number(raw.slice(0, -1));
  if (!Number.isFinite(value) || value < 0 || value > 100) return null;
  return { kind: "percent", value };
}

function percentageToByte(percent: number): number {
  const scaled = (percent / 100) * 255;
  return Math.min(255, Math.max(0, Math.round(scaled)));
}

function hasControl(value: string): boolean {
  for (const character of value) {
    const code = character.codePointAt(0) ?? 0;
    if (code < 32 || code === 127) return true;
  }
  return false;
}

function unitAlpha(raw: string | undefined, percent: boolean): number | null {
  if (raw === undefined) return 1;
  const value = Number(raw);
  if (!Number.isFinite(value)) return null;
  const alpha = percent ? value / 100 : value;
  if (alpha < 0 || alpha > 1) return null;
  return alpha;
}

function hexColor(value: string): { hex: string; alpha: number } | null {
  const short = /^#([0-9a-f]{3})$/i.exec(value);
  if (short) {
    const hex = `#${short[1]
      .split("")
      .map((part) => part + part)
      .join("")
      .toLowerCase()}`;
    return { hex, alpha: 1 };
  }
  const full = /^#([0-9a-f]{6})$/i.exec(value);
  if (full) return { hex: `#${full[1].toLowerCase()}`, alpha: 1 };
  const shortAlpha = /^#([0-9a-f]{3})([0-9a-f])$/i.exec(value);
  if (shortAlpha) {
    const expanded = shortAlpha[1]
      .split("")
      .map((part) => part + part)
      .join("");
    const alphaPart = shortAlpha[2] + shortAlpha[2];
    return {
      hex: `#${expanded.toLowerCase()}`,
      alpha: Number.parseInt(alphaPart, 16) / 255,
    };
  }
  const alphaFull = /^#([0-9a-f]{6})([0-9a-f]{2})$/i.exec(value);
  if (alphaFull) {
    return {
      hex: `#${alphaFull[1].toLowerCase()}`,
      alpha: Number.parseInt(alphaFull[2], 16) / 255,
    };
  }
  return null;
}

/** Parses a paint value with the closed v1 grammar; null means invalid. */
export function parseSvgPaint(value: string): ParsedSvgPaint | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 64 || hasControl(trimmed)) return null;
  const lowered = trimmed.toLowerCase();
  if (lowered === "none" || lowered === "transparent") return { kind: "none" };
  if (lowered === "currentcolor") return { kind: "currentColor" };
  if (lowered in BASIC_COLORS) return { kind: "color", hex: BASIC_COLORS[lowered], alpha: 1 };
  if (lowered.startsWith("#")) {
    const parsed = hexColor(lowered);
    return parsed ? { kind: "color", hex: parsed.hex, alpha: parsed.alpha } : null;
  }
  const rgb = RGB_PATTERN.exec(lowered);
  if (!rgb) return null;
  const parsed = [parseChannel(rgb[1]), parseChannel(rgb[2]), parseChannel(rgb[3])];
  if (parsed.some((channel) => channel === null)) return null;
  const channels = parsed as ParsedChannel[];
  const kind = channels[0].kind;
  if (channels.some((channel) => channel.kind !== kind)) return null;
  const bytes =
    kind === "integer"
      ? channels.map((channel) => channel.value)
      : channels.map((channel) => percentageToByte(channel.value));
  const alpha = unitAlpha(rgb[4], rgb[5] === "%");
  if (alpha === null) return null;
  const hex = `#${bytes.map((part) => part.toString(16).padStart(2, "0")).join("")}`;
  return { kind: "color", hex, alpha };
}

export interface CanonicalSvgPaint {
  paint: string;
  alpha: number;
}

/** Canonical paint string and folded alpha; null when the value is invalid. */
export function canonicalSvgPaint(value: string): CanonicalSvgPaint | null {
  const parsed = parseSvgPaint(value);
  if (!parsed) return null;
  if (parsed.kind === "none") return { paint: "none", alpha: 1 };
  if (parsed.kind === "currentColor") return { paint: "currentColor", alpha: 1 };
  if (parsed.alpha <= 0) return { paint: "none", alpha: 1 };
  return { paint: parsed.hex, alpha: parsed.alpha };
}

export function svgPaintToRgba(
  paint: string,
  defaultColor: string = DEFAULT_COLOR,
): SvgRgba | null {
  const parsed = parseSvgPaint(paint);
  if (!parsed || parsed.kind === "none") return null;
  if (parsed.kind === "currentColor") {
    const resolved = canonicalColor(defaultColor) ?? canonicalColor(DEFAULT_COLOR) ?? DEFAULT_COLOR;
    const int = Number.parseInt(resolved.slice(1), 16);
    return {
      r: ((int >> 16) & 255) / 255,
      g: ((int >> 8) & 255) / 255,
      b: (int & 255) / 255,
      a: 1,
    };
  }
  const int = Number.parseInt(parsed.hex.slice(1), 16);
  return {
    r: ((int >> 16) & 255) / 255,
    g: ((int >> 8) & 255) / 255,
    b: (int & 255) / 255,
    a: parsed.alpha,
  };
}
