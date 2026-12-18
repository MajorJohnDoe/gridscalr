import { describe, expect, it } from "vitest";
import { canonicalJson } from "../src/model/assets";
import type { SvgArtwork } from "../src/model/svgArtwork";
import { validateSvgArtwork } from "../src/model/svgArtworkValidation";
import { sanitizeSvgText, type SvgSanitizeResult } from "../src/model/svgSanitize";

const SVG_NS = 'xmlns="http://www.w3.org/2000/svg"';
const BASE_RECT = '<rect id="kept" width="1" height="1" fill="#112233"/>';
const CLEAN_SVG = `<svg ${SVG_NS} viewBox="0 0 10 10">${BASE_RECT}</svg>`;
const CLEAN_JSON = canonicalJson(
  (() => {
    const result = sanitizeSvgText(CLEAN_SVG);
    if (!result.ok) throw new Error(result.code);
    return result.artwork;
  })(),
);

function expectOk(result: SvgSanitizeResult): SvgArtwork {
  if (!result.ok) throw new Error(`expected valid SVG, got ${result.code} ${result.detail ?? ""}`);
  expect(validateSvgArtwork(result.artwork)).toEqual([]);
  return result.artwork;
}

function expectReject(
  xml: string,
  code: string,
  detail?: string,
): { code: string; detail?: string } {
  const result = sanitizeSvgText(xml);
  expect(result.ok).toBe(false);
  if (result.ok) throw new Error("expected rejection");
  expect(result.code).toBe(code);
  if (detail !== undefined) expect(result.detail).toBe(detail);
  return { code: result.code, detail: result.detail };
}

function base(body: string, attrs = 'viewBox="0 0 10 10"'): string {
  return `<svg ${SVG_NS} ${attrs}>${body}</svg>`;
}

function shapeWith(attrs: string): string {
  return base(`<rect id="kept" width="1" height="1" fill="#112233" ${attrs}/>`);
}

function xmlAttr(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

const ACCEPTED: Array<[string, string[]]> = [
  [
    "stroke-miterlimit",
    ["1", "2.613", "3.4", "4", "4.0", "+4", "7.6", "10", "10.43299961", "22.926", "1000000"],
  ],
  [
    "stroke-dashoffset",
    ["0", "0.0", "-0", "7", "20", "72", "22.272", "2.39055", "-7", "1000000", "-1000000"],
  ],
  [
    "paint-order",
    [
      "normal",
      "NORMAL",
      "fill",
      "stroke",
      "markers",
      "fill stroke",
      "stroke fill markers",
      "markers stroke fill",
      "STROKE Fill",
      "fill   stroke",
    ],
  ],
  ["clip-rule", ["nonzero", "evenodd", "NONZERO"]],
];

const INVALID: Array<[string, string[]]> = [
  [
    "stroke-miterlimit",
    [
      "0",
      "-0",
      "-4",
      "1e999",
      "-1e999",
      "1000000.1",
      "1e7",
      "4px",
      "4foo",
      "abc",
      "inherit",
      "+",
      "4 4",
    ],
  ],
  [
    "stroke-dashoffset",
    [
      "1e999",
      "-1e999",
      "1000000.1",
      "-1000000.1",
      "0px",
      "7px",
      "1em",
      "50%",
      "7 px",
      "7foo",
      "abc",
      "inherit",
      "0,5",
    ],
  ],
  [
    "paint-order",
    [
      "fill fill",
      "Fill FILL",
      "stroke fill stroke",
      "fill stroke markers markers",
      "fill stroke markers extra",
      "fill,stroke",
      "normal fill",
      "normal normal",
      "inherit",
      "bogus",
    ],
  ],
  ["clip-rule", ["even-odd", "inherit", "nonzero evenodd", "auto"]],
];

describe("inert SVG stroke, paint-order and clip-rule details", () => {
  it("validates style declarations and presentation attributes with unchanged canonical artwork", () => {
    for (const [property, values] of ACCEPTED) {
      for (const value of values) {
        const styled = expectOk(
          sanitizeSvgText(shapeWith(`style="${xmlAttr(`${property}:${value}`)}"`)),
        );
        const attributed = expectOk(sanitizeSvgText(shapeWith(`${property}="${xmlAttr(value)}"`)));
        expect(canonicalJson(styled), `${property}: ${value}`).toBe(CLEAN_JSON);
        expect(canonicalJson(attributed), `${property}=${value}`).toBe(CLEAN_JSON);
      }
    }
  });

  it("accepts the four properties on root and group elements without changing output", () => {
    const verbose = `<svg ${SVG_NS} viewBox="0 0 10 10" paint-order="stroke fill markers" style="stroke-miterlimit:10.43299961;clip-rule:evenodd"><g stroke-dashoffset="22.272" style="stroke-miterlimit:2.613;clip-rule:nonzero"><rect id="kept" width="1" height="1" fill="#112233" style="paint-order:markers stroke fill;stroke-dashoffset:0"/></g></svg>`;
    const clean = base(`<g>${BASE_RECT}</g>`);
    const first = expectOk(sanitizeSvgText(verbose));
    const second = expectOk(sanitizeSvgText(verbose.replace(/\s+/g, " ")));
    expect(canonicalJson(first)).toBe(canonicalJson(expectOk(sanitizeSvgText(clean))));
    expect(canonicalJson(second)).toBe(canonicalJson(first));
    expect(canonicalJson(first)).not.toMatch(
      /stroke-miterlimit|stroke-dashoffset|paint-order|clip-rule|normal|nonzero|evenodd/i,
    );
  });

  it("keeps paint-order bounded in length and token count", () => {
    const padded = `fill${" ".repeat(20)}stroke`;
    expect(canonicalJson(expectOk(sanitizeSvgText(shapeWith(`paint-order="${padded}"`))))).toBe(
      CLEAN_JSON,
    );
    const overlong = `fill${" ".repeat(60)}stroke`;
    expectReject(shapeWith(`paint-order="${overlong}"`), "invalidAttribute", "paint-order");
  });

  it("rejects malformed, out-of-range and unknown values with invalidAttribute", () => {
    for (const [property, values] of INVALID) {
      for (const value of values) {
        expectReject(
          shapeWith(`style="${xmlAttr(`${property}:${value}`)}"`),
          "invalidAttribute",
          property,
        );
        expectReject(shapeWith(`${property}="${xmlAttr(value)}"`), "invalidAttribute", property);
      }
    }
  });

  it("keeps unsafe CSS rejection codes in both style and presentation attribute form", () => {
    const cases: Array<[string, string, string]> = [
      ["stroke-miterlimit", "url(#m)", "cssUrlForbidden"],
      ["stroke-miterlimit", "4\\9", "cssForbidden"],
      ["stroke-dashoffset", "expression(alert(1))", "cssForbidden"],
      ["stroke-dashoffset", "7/*x*/", "cssForbidden"],
      ["paint-order", "stroke url(https://evil.test/p)", "cssUrlForbidden"],
      ["paint-order", "stroke!important", "cssForbidden"],
      ["paint-order", "@import", "cssImportForbidden"],
      ["clip-rule", "evenodd!important", "cssForbidden"],
      ["clip-rule", "javascript:alert(1)", "cssForbidden"],
      ["clip-rule", "data:text/css,x", "cssForbidden"],
    ];
    for (const [property, value, code] of cases) {
      expectReject(shapeWith(`style="${xmlAttr(`${property}:${value}`)}"`), code);
      expectReject(shapeWith(`${property}="${xmlAttr(value)}"`), code, property);
    }
  });

  it("does not persist the properties in SvgStyle", () => {
    const verbose = shapeWith(
      'stroke-miterlimit="22.926" stroke-dashoffset="72" paint-order="markers stroke fill" clip-rule="evenodd"',
    );
    const artwork = expectOk(sanitizeSvgText(verbose));
    const rect = artwork.elements[0];
    expect(rect).toBeDefined();
    expect(rect?.style).toEqual({ fill: "#112233" });
    expect(canonicalJson(artwork)).toBe(CLEAN_JSON);
  });
});
