import { SVG_COORDINATE_LIMIT } from "./svgArtwork";

/**
 * Closed harmless default and hint style properties (ADR 0020, issues #598
 * and #600).
 *
 * Each accepted property is validated against a bounded safe grammar and then
 * ignored: nothing here is persisted into `SvgStyle` or changes rendering.
 * Unsafe CSS syntax is rejected before this module runs by `svgStyle.ts`;
 * these validators only accept the exact supported form and reject everything
 * else, which `svgStyle.ts` reports as `invalidAttribute`.
 */

const MAX_FONT_LIST_LENGTH = 256;
const MAX_FONT_FAMILY_ITEMS = 8;
const MAX_VARIANT_TOKENS = 4;
const MAX_PAINT_ORDER_LENGTH = 64;

function keywords(values: string): ReadonlySet<string> {
  return new Set(values.split(" "));
}

export const INERT_STYLE_PROPERTIES: ReadonlySet<string> = new Set([
  "overflow",
  "visibility",
  "shape-rendering",
  "text-rendering",
  "image-rendering",
  "-inkscape-stroke",
  "marker",
  "marker-start",
  "marker-mid",
  "marker-end",
  "vector-effect",
  "stroke-miterlimit",
  "stroke-dashoffset",
  "paint-order",
  "clip-rule",
  "font-style",
  "font-variant",
  "font-weight",
  "font-stretch",
  "font-size",
  "font-family",
  "letter-spacing",
  "word-spacing",
  "text-anchor",
  "text-align",
  "line-height",
  "writing-mode",
  "baseline-shift",
  "font-variant-ligatures",
  "font-variant-caps",
  "font-variant-numeric",
  "font-variant-east-asian",
  "font-variant-position",
  "font-variant-alternates",
  "font-variant-emoji",
  "-inkscape-font-specification",
]);

const CSS_WIDE_KEYWORDS = keywords("inherit initial unset revert revert-layer");

const SIMPLE_KEYWORDS: Readonly<Record<string, ReadonlySet<string>>> = {
  overflow: keywords("visible"),
  visibility: keywords("visible"),
  "shape-rendering": keywords("auto optimizespeed crispedges geometricprecision"),
  "text-rendering": keywords("auto optimizespeed optimizelegibility geometricprecision"),
  "image-rendering": keywords("auto optimizespeed optimizequality"),
  "-inkscape-stroke": keywords("none"),
  marker: keywords("none"),
  "marker-start": keywords("none"),
  "marker-mid": keywords("none"),
  "marker-end": keywords("none"),
  "vector-effect": keywords("none"),
  "clip-rule": keywords("nonzero evenodd"),
  "font-style": keywords("normal italic oblique"),
  "font-stretch": keywords(
    "ultra-condensed extra-condensed condensed semi-condensed normal semi-expanded expanded extra-expanded ultra-expanded",
  ),
  "text-anchor": keywords("start middle end"),
  "text-align": keywords("start end left right center justify match-parent"),
  "writing-mode": keywords(
    "lr-tb rl-tb tb-rl lr rl tb horizontal-tb vertical-rl vertical-lr sideways-rl sideways-lr",
  ),
};

const FONT_SIZE_KEYWORDS = keywords(
  "xx-small x-small small medium large x-large xx-large xxx-large smaller larger",
);
const FONT_WEIGHT_KEYWORDS = keywords("normal bold bolder lighter");

interface FontVariantRule {
  values: ReadonlySet<string>;
  multiple: boolean;
}

const FONT_VARIANT_RULES: Readonly<Record<string, FontVariantRule>> = {
  "font-variant-ligatures": {
    values: keywords(
      "normal none common-ligatures no-common-ligatures discretionary-ligatures no-discretionary-ligatures historical-ligatures no-historical-ligatures contextual no-contextual",
    ),
    multiple: true,
  },
  "font-variant-caps": {
    values: keywords(
      "normal small-caps all-small-caps petite-caps all-petite-caps unicase titling-caps",
    ),
    multiple: false,
  },
  "font-variant-numeric": {
    values: keywords(
      "normal ordinal slashed-zero lining-nums oldstyle-nums proportional-nums tabular-nums diagonal-fractions stacked-fractions",
    ),
    multiple: true,
  },
  "font-variant-east-asian": {
    values: keywords(
      "normal jis78 jis83 jis90 jis04 simplified traditional full-width proportional-width ruby",
    ),
    multiple: true,
  },
  "font-variant-position": { values: keywords("normal sub super"), multiple: false },
  "font-variant-alternates": {
    values: keywords("normal historical-forms"),
    multiple: true,
  },
  "font-variant-emoji": { values: keywords("normal text emoji unicode"), multiple: false },
};

const FONT_VARIANT_SHORTHAND_VALUES = new Set(
  Object.values(FONT_VARIANT_RULES).flatMap((rule) => [...rule.values]),
);

const NUMBER_PATTERN = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;
const LENGTH_UNITS = keywords("px pt pc mm cm in em ex ch rem");

function strictNumber(value: string): number | null {
  if (!value || value.length > 64 || !NUMBER_PATTERN.test(value)) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

const PAINT_ORDER_KEYWORDS = keywords("fill stroke markers");

/** `normal`, or up to three unique paint-order keywords in any order. */
function validatePaintOrder(value: string): boolean {
  if (value.length > MAX_PAINT_ORDER_LENGTH) return false;
  const lowered = value.toLowerCase();
  if (lowered === "normal") return true;
  const tokens = lowered.split(/\s+/);
  if (tokens.length > 3 || new Set(tokens).size !== tokens.length) return false;
  return tokens.every((token) => PAINT_ORDER_KEYWORDS.has(token));
}

function parseLengthToken(value: string): { value: number; unit: string } | null {
  if (!value || value.length > 64) return null;
  const match = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)([a-zA-Z%]*)$/.exec(value);
  if (!match) return null;
  const number = Number(match[1] ?? "");
  if (!Number.isFinite(number)) return null;
  return { value: number, unit: (match[2] ?? "").toLowerCase() };
}

function isBoundedLength(
  value: string,
  options: { allowUnitless?: boolean; allowPercent?: boolean; nonNegative?: boolean } = {},
): boolean {
  const parsed = parseLengthToken(value);
  if (!parsed) return false;
  if (parsed.unit === "%") {
    if (!options.allowPercent) return false;
  } else if (!parsed.unit) {
    if (!options.allowUnitless) return false;
  } else if (!LENGTH_UNITS.has(parsed.unit)) {
    return false;
  }
  if (Math.abs(parsed.value) > SVG_COORDINATE_LIMIT) return false;
  if (options.nonNegative && parsed.value < 0) return false;
  return true;
}

/** Bounded safe font family list: comma-separated identifiers or quoted names. */
function safeFontFamilyList(value: string): boolean {
  if (!value || value.length > MAX_FONT_LIST_LENGTH) return false;
  const items: string[] = [];
  let index = 0;
  while (index < value.length) {
    while (index < value.length && value[index] === " ") index += 1;
    if (index >= value.length) return false;
    let item: string;
    const quote = value[index] === "'" || value[index] === '"' ? value[index] : null;
    if (quote) {
      index += 1;
      const start = index;
      while (index < value.length && value[index] !== quote) {
        if (!/^[A-Za-z0-9 .,_-]$/.test(value[index])) return false;
        index += 1;
      }
      if (index >= value.length || index === start) return false;
      item = value.slice(start, index);
      index += 1;
    } else {
      const start = index;
      while (index < value.length && value[index] !== ",") {
        if (!/^[A-Za-z0-9 ._-]$/.test(value[index])) return false;
        index += 1;
      }
      item = value.slice(start, index).trim();
      if (!item || !/^[A-Za-z0-9_-]+(?: [A-Za-z0-9_-]+)*$/.test(item)) return false;
    }
    if (item.length > 64) return false;
    items.push(item);
    if (items.length > MAX_FONT_FAMILY_ITEMS) return false;
    while (index < value.length && value[index] === " ") index += 1;
    if (index >= value.length) break;
    if (value[index] !== ",") return false;
    index += 1;
    if (index >= value.length) return false;
  }
  return items.length > 0;
}

function validateVariantTokens(
  value: string,
  allowed: ReadonlySet<string>,
  multiple: boolean,
): boolean {
  const tokens = value.split(/\s+/);
  if (!tokens.length || tokens.length > (multiple ? MAX_VARIANT_TOKENS : 1)) return false;
  if (tokens.includes("normal") && tokens.length > 1) return false;
  return tokens.every((token) => allowed.has(token));
}

function validateFontVariant(property: string, lowered: string): boolean {
  if (property === "font-variant") {
    return validateVariantTokens(lowered, FONT_VARIANT_SHORTHAND_VALUES, true);
  }
  const rule = FONT_VARIANT_RULES[property];
  if (!rule) return false;
  return validateVariantTokens(lowered, rule.values, rule.multiple);
}

/** Validates the closed safe value form for a known inert property. */
export function validateInertStyleValue(property: string, value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > MAX_FONT_LIST_LENGTH) return false;
  const lowered = trimmed.toLowerCase();
  if (CSS_WIDE_KEYWORDS.has(lowered)) return false;
  if (property === "stroke-miterlimit") {
    const number = strictNumber(trimmed);
    return number !== null && number > 0 && number <= SVG_COORDINATE_LIMIT;
  }
  if (property === "stroke-dashoffset") {
    const number = strictNumber(trimmed);
    return number !== null && Math.abs(number) <= SVG_COORDINATE_LIMIT;
  }
  if (property === "paint-order") return validatePaintOrder(trimmed);
  if (property === "font-family" || property === "-inkscape-font-specification") {
    return safeFontFamilyList(trimmed);
  }
  if (property === "font-weight") {
    if (FONT_WEIGHT_KEYWORDS.has(lowered)) return true;
    const weight = strictNumber(trimmed);
    return weight !== null && weight >= 1 && weight <= 1000;
  }
  if (property === "font-size") {
    return (
      FONT_SIZE_KEYWORDS.has(lowered) ||
      isBoundedLength(trimmed, { allowUnitless: true, allowPercent: true, nonNegative: true })
    );
  }
  if (property === "letter-spacing") {
    return (
      lowered === "normal" || isBoundedLength(trimmed, { allowUnitless: true, allowPercent: false })
    );
  }
  if (property === "word-spacing") {
    return (
      lowered === "normal" || isBoundedLength(trimmed, { allowUnitless: true, allowPercent: true })
    );
  }
  if (property === "line-height") {
    if (lowered === "normal") return true;
    const number = strictNumber(trimmed);
    if (number !== null) return number >= 0 && number <= SVG_COORDINATE_LIMIT;
    return isBoundedLength(trimmed, { allowPercent: true, nonNegative: true });
  }
  if (property === "baseline-shift") {
    if (lowered === "baseline" || lowered === "sub" || lowered === "super") return true;
    return isBoundedLength(trimmed, { allowUnitless: true, allowPercent: true });
  }
  if (property === "font-variant" || property in FONT_VARIANT_RULES) {
    return validateFontVariant(property, lowered);
  }
  return SIMPLE_KEYWORDS[property]?.has(lowered) ?? false;
}
