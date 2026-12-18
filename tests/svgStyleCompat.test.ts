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
  code?: string,
  detail?: string,
): { code: string; detail?: string } {
  const result = sanitizeSvgText(xml);
  expect(result.ok).toBe(false);
  if (result.ok) throw new Error("expected rejection");
  if (code) expect(result.code).toBe(code);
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

describe("harmless default and hint SVG style properties", () => {
  const accepted: Array<[string, string[]]> = [
    ["overflow", ["visible", "VISIBLE"]],
    ["visibility", ["visible"]],
    ["shape-rendering", ["auto", "optimizeSpeed", "crispEdges", "geometricPrecision"]],
    ["text-rendering", ["auto", "optimizeSpeed", "optimizeLegibility", "geometricPrecision"]],
    ["image-rendering", ["auto", "optimizeSpeed", "optimizeQuality"]],
    ["-inkscape-stroke", ["none"]],
    ["marker", ["none"]],
    ["marker-start", ["none"]],
    ["marker-mid", ["none"]],
    ["marker-end", ["none"]],
    ["vector-effect", ["none"]],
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
      ],
    ],
    ["clip-rule", ["nonzero", "evenodd", "NONZERO"]],
    ["font-style", ["normal", "italic", "oblique"]],
    ["font-variant", ["normal", "common-ligatures", "small-caps tabular-nums"]],
    ["font-weight", ["normal", "bold", "bolder", "lighter", "700", "1000"]],
    ["font-stretch", ["normal", "condensed", "semi-expanded", "ultra-condensed"]],
    ["font-size", ["12px", "14.96593475px", "16", "medium", "100%", "1.5em"]],
    [
      "font-family",
      [
        "Arial",
        "Calibri",
        "serif",
        "Times New Roman",
        "'Myriad Pro'",
        '"Noto Sans Mono"',
        "MyriadPro-Regular, 'Myriad Pro'",
      ],
    ],
    ["letter-spacing", ["normal", "0px", "0.5em", "-1px"]],
    ["word-spacing", ["normal", "0px", "10%", "0.25em"]],
    ["text-anchor", ["start", "middle", "end"]],
    ["text-align", ["start", "center", "justify"]],
    ["line-height", ["normal", "1.25", "150%", "12px"]],
    ["writing-mode", ["lr-tb", "vertical-rl", "horizontal-tb"]],
    ["baseline-shift", ["baseline", "sub", "super", "10%", "-2px"]],
    ["font-variant-ligatures", ["normal", "none", "common-ligatures no-contextual"]],
    ["font-variant-caps", ["normal", "small-caps"]],
    ["font-variant-numeric", ["normal", "tabular-nums slashed-zero"]],
    ["font-variant-east-asian", ["normal", "jis78 full-width"]],
    ["font-variant-position", ["normal", "super"]],
    ["font-variant-alternates", ["normal", "historical-forms"]],
    ["font-variant-emoji", ["normal", "emoji"]],
    ["-inkscape-font-specification", ["Arial-BoldMT", "'Calibri, Normal'"]],
  ];

  it("validates and ignores every accepted style declaration without changing SvgArtwork", () => {
    for (const [property, values] of accepted) {
      for (const value of values) {
        const artwork = expectOk(
          sanitizeSvgText(shapeWith(`style="${xmlAttr(`${property}:${value}`)}"`)),
        );
        expect(canonicalJson(artwork), `${property}: ${value}`).toBe(CLEAN_JSON);
      }
    }
  });

  it("gives presentation attributes the same validated no-op behavior as style declarations", () => {
    for (const [property, values] of accepted) {
      if (property.startsWith("-")) continue;
      for (const value of values) {
        const artwork = expectOk(sanitizeSvgText(shapeWith(`${property}="${xmlAttr(value)}"`)));
        expect(canonicalJson(artwork), `${property}=${value}`).toBe(CLEAN_JSON);
      }
    }
  });

  it("keeps existing style inheritance and color resolution alongside inert properties", () => {
    const clean = `<svg ${SVG_NS} viewBox="0 0 10 10" style="fill:#112233;color:#445566"><g style="stroke:#778899;stroke-width:2;opacity:0.5"><rect id="kept" width="1" height="1" style="fill:currentColor;stroke-dasharray:1 2"/></g></svg>`;
    const verbose = `<svg ${SVG_NS} viewBox="0 0 10 10" overflow="visible" style="fill:#112233;color:#445566;shape-rendering:geometricPrecision;font-family:Arial"><g font-style="normal" style="stroke:#778899;stroke-width:2;opacity:0.5;stroke-miterlimit:4;text-rendering:optimizeLegibility"><rect id="kept" width="1" height="1" font-size="12px" style="fill:currentColor;stroke-dasharray:1 2;stroke-dashoffset:0;marker:none;vector-effect:none;visibility:visible"/></g></svg>`;
    expect(canonicalJson(expectOk(sanitizeSvgText(verbose)))).toBe(
      canonicalJson(expectOk(sanitizeSvgText(clean))),
    );
  });

  it("keeps display inline/none semantics and hidden-subtree scanning alongside inert properties", () => {
    const verbose = base(
      `<g display="inline" style="overflow:visible;shape-rendering:geometricPrecision"><rect id="kept" width="1" height="1" fill="#112233" style="font-family:Arial;font-weight:700"/></g><g display="none" style="overflow:visible;-inkscape-stroke:none"><rect width="9" height="9"/></g>`,
    );
    const clean = base(`<g>${BASE_RECT}</g>`);
    expect(canonicalJson(expectOk(sanitizeSvgText(verbose)))).toBe(
      canonicalJson(expectOk(sanitizeSvgText(clean))),
    );
    expectReject(
      base(
        '<g display="none"><rect width="1" height="1" style="overflow:visible;marker:url(#m)"/></g><rect width="1" height="1"/>',
      ),
      "cssUrlForbidden",
    );
  });

  it("normalizes a combined inert fixture deterministically and drops every ignored property", () => {
    const verbose = `<svg ${SVG_NS} viewBox="0 0 10 10" overflow="visible" style="overflow:visible;visibility:visible;image-rendering:optimizeQuality;font-family:Arial"><g font-style="normal" style="stroke-miterlimit:4;stroke-dashoffset:0;marker-start:none;marker-mid:none;marker-end:none;vector-effect:none"><rect id="kept" width="1" height="1" fill="#112233" font-size="12px" style="font-weight:700;overflow:visible;display:inline;writing-mode:lr-tb"/></g></svg>`;
    const first = expectOk(sanitizeSvgText(verbose));
    const second = expectOk(sanitizeSvgText(verbose.replace(/\s+/g, " ")));
    const cleanGroup = expectOk(sanitizeSvgText(base(`<g>${BASE_RECT}</g>`)));
    expect(canonicalJson(first)).toBe(canonicalJson(second));
    expect(canonicalJson(first)).toBe(canonicalJson(cleanGroup));
    expect(canonicalJson(first)).not.toMatch(
      /overflow|visibility|rendering|font-|marker|vector-effect|stroke-miterlimit|stroke-dashoffset|inkscape/i,
    );
  });
});

describe("inert SVG style rejection rules", () => {
  it("keeps unsafe CSS rejection codes for style declarations and presentation attributes", () => {
    const cases: Array<[string, string, string]> = [
      ["marker", "url(#m)", "cssUrlForbidden"],
      ["marker-start", "url(https://evil.test/m)", "cssUrlForbidden"],
      ["overflow", "url(#x)", "cssUrlForbidden"],
      ["font-family", "url(https://evil.test/font.woff)", "cssUrlForbidden"],
      ["font-family", "expression(alert(1))", "cssForbidden"],
      ["font-family", "Arial!important", "cssForbidden"],
      ["font-family", "@font", "cssImportForbidden"],
      ["font-family", "@import", "cssImportForbidden"],
      ["font-family", "Arial\\9", "cssForbidden"],
      ["font-family", "Arial/*x*/", "cssForbidden"],
      ["font-family", "Arial\tBold", "cssForbidden"],
      ["font-family", "javascript:alert(1)", "cssForbidden"],
      ["font-family", "data:text/css,x", "cssForbidden"],
      ["shape-rendering", "expression(x)", "cssForbidden"],
    ];
    for (const [property, value, code] of cases) {
      expectReject(shapeWith(`style="${xmlAttr(`${property}:${value}`)}"`), code);
      if (!property.startsWith("-")) {
        expectReject(shapeWith(`${property}="${xmlAttr(value)}"`), code, property);
      }
    }
    expectReject(
      base('<rect id="kept" width="1" height="1" fill="#112233" style="marker:url(#m)"/>'),
      "cssUrlForbidden",
    );
  });

  it("rejects non-default and malformed values for every inert property with invalidAttribute", () => {
    const invalid: Array<[string, string[]]> = [
      ["overflow", ["hidden", "scroll", "auto", "inherit", "visible hidden"]],
      ["visibility", ["hidden", "collapse", "inherit"]],
      ["shape-rendering", ["bogus", "optimizeQuality", "inherit"]],
      ["text-rendering", ["bogus", "optimizeQuality", "inherit"]],
      ["image-rendering", ["bogus", "geometricPrecision", "inherit"]],
      ["-inkscape-stroke", ["solid", "none none", "inherit"]],
      ["marker", ["#arrow", "inherit", "urlx"]],
      ["marker-start", ["#arrow", "inherit"]],
      ["marker-mid", ["#arrow", "inherit"]],
      ["marker-end", ["#arrow", "inherit"]],
      ["vector-effect", ["non-scaling-stroke", "inherit"]],
      [
        "stroke-miterlimit",
        ["0", "-0", "-4", "1e999", "1000000.1", "1e7", "4px", "4foo", "abc", "inherit", "+"],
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
        ],
      ],
      [
        "paint-order",
        [
          "fill fill",
          "stroke fill stroke",
          "fill stroke markers markers",
          "fill stroke markers extra",
          "fill,stroke",
          "normal fill",
          "inherit",
          "bogus",
        ],
      ],
      ["clip-rule", ["even-odd", "inherit", "nonzero evenodd", "bogus"]],
      ["font-style", ["bold", "italic 10deg", "inherit"]],
      ["font-variant", ["bogus", "normal small-caps", "inherit"]],
      ["font-weight", ["0", "1001", "-400", "heavy", "700px", "normal bold", "inherit"]],
      ["font-stretch", ["wide", "75%", "inherit"]],
      ["font-size", ["-12px", "12foo", "calc(10px)", "1e999px", "12px 14px", "inherit"]],
      ["font-family", ["Arial,", "''", '""', "Arial ()", "inherit", "Arial, , serif"]],
      ["letter-spacing", ["5%", "12foo", "inherit"]],
      ["word-spacing", ["12foo", "1px 2px", "inherit"]],
      ["text-anchor", ["justify", "inherit"]],
      ["text-align", ["middle", "inherit"]],
      ["line-height", ["-1", "12foo", "1e999", "inherit"]],
      ["writing-mode", ["vertical", "inherit"]],
      ["baseline-shift", ["middle", "10px 2px", "inherit"]],
      ["font-variant-ligatures", ["small-caps", "normal none", "bogus"]],
      ["font-variant-caps", ["common-ligatures", "small-caps all-small-caps"]],
      ["font-variant-numeric", ["small-caps", "bogus"]],
      ["font-variant-east-asian", ["bogus", "normal jis78"]],
      ["font-variant-position", ["middle", "sub super"]],
      ["font-variant-alternates", ["stylistic(1)", "sub"]],
      ["font-variant-emoji", ["bogus", "normal emoji"]],
      ["-inkscape-font-specification", ["'Unclosed", "Arial ()", '""']],
    ];
    for (const [property, values] of invalid) {
      for (const value of values) {
        expectReject(
          shapeWith(`style="${xmlAttr(`${property}:${value}`)}"`),
          "invalidAttribute",
          property,
        );
        if (!property.startsWith("-")) {
          expectReject(shapeWith(`${property}="${xmlAttr(value)}"`), "invalidAttribute", property);
        }
      }
    }
  });

  it("still rejects unknown properties and every text/font element boundary", () => {
    for (const property of ["mix-blend-mode", "stop-color", "font-variant-unknown"]) {
      expectReject(shapeWith(`style="${property}:normal"`), "unsupportedStyleProperty", property);
    }
    expectReject(shapeWith('font-family="Arial;serif"'), "invalidAttribute", "font-family");
    expectReject(
      base(
        `<rect id="kept" width="1" height="1" fill="#112233" style="font-family:Arial;font-weight:700;font-size:12px"/><text x="1" y="2" style="font-family:Arial">Hello</text>`,
      ),
      "textForbidden",
    );
    expectReject(
      base(`<g style="font-family:Arial;letter-spacing:normal"><text x="1" y="2">Hello</text></g>`),
      "textForbidden",
    );
    expectReject(base('<font style="font-family:Arial"><glyph d="M0 0"/></font>'), "fontForbidden");
    expectReject(
      base('<style>rect{font-family:Arial}</style><rect width="1" height="1"/>'),
      "styleElementForbidden",
    );
  });
});
