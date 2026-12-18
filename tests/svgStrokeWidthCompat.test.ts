import { describe, expect, it } from "vitest";
import { canonicalJson } from "../src/model/assets";
import { SVG_COORDINATE_LIMIT, type SvgArtwork } from "../src/model/svgArtwork";
import { validateSvgArtwork } from "../src/model/svgArtworkValidation";
import { sanitizeSvgText, type SvgSanitizeResult } from "../src/model/svgSanitize";
import { parseSvgLength, svgLengthToPx } from "../src/model/svgUnits";

const SVG_NS = 'xmlns="http://www.w3.org/2000/svg"';
const RECT = '<rect id="kept" width="1" height="1"';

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

function shapeWith(attrs: string): string {
  return `<svg ${SVG_NS} viewBox="0 0 10 10">${RECT} ${attrs}/></svg>`;
}

function xmlAttr(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

function expectStrokeWidth(artwork: SvgArtwork, expected: number, label: string): void {
  const width = artwork.elements[0].style?.strokeWidth;
  expect(width, label).toBeTypeOf("number");
  expect(width as number, label).toBeCloseTo(expected, 9);
}

describe("strict SVG stroke-width units", () => {
  it("shares the deterministic 96 DPI length helper", () => {
    expect(parseSvgLength("12pt")).toEqual({ value: 12, unit: "pt" });
    expect(svgLengthToPx({ value: 12, unit: "pt" })).toBe(16);
    expect(svgLengthToPx({ value: 50, unit: "percent" })).toBeNull();
    expect(parseSvgLength("1em")).toBeNull();
  });

  it("accepts unitless, px and absolute CSS units in presentation and style forms", () => {
    const cases: Array<[string, number]> = [
      ["2", 2],
      ["0", 0],
      ["0.5", 0.5],
      ["+1.5", 1.5],
      ["2px", 2],
      ["0.5px", 0.5],
      ["0.0371557px", 0.0371557],
      ["1in", 96],
      ["96px", 96],
      ["72pt", 96],
      ["12pt", 16],
      ["1pt", 96 / 72],
      ["6pc", 96],
      ["1pc", 16],
      ["25.4mm", 96],
      ["2.54cm", 96],
      ["12.7MM", 48],
      ["48PT", 64],
      ["0PT", 0],
      ["-0px", 0],
      [" 2px ", 2],
    ];
    for (const [value, expected] of cases) {
      const attribute = expectOk(sanitizeSvgText(shapeWith(`stroke-width="${value}"`)));
      const style = expectOk(
        sanitizeSvgText(shapeWith(`style="${xmlAttr(`stroke-width:${value}`)}"`)),
      );
      expectStrokeWidth(attribute, expected, `attribute ${value}`);
      expectStrokeWidth(style, expected, `style ${value}`);
      expect(canonicalJson(attribute), `parity ${value}`).toBe(canonicalJson(style));
    }
  });

  it("accepts the coordinate limit as a boundary and normalizes equivalent units", () => {
    const atLimit = expectOk(sanitizeSvgText(shapeWith(`stroke-width="${SVG_COORDINATE_LIMIT}"`)));
    expectStrokeWidth(atLimit, SVG_COORDINATE_LIMIT, "limit");
    const atLimitPx = expectOk(
      sanitizeSvgText(shapeWith(`stroke-width="${SVG_COORDINATE_LIMIT}px"`)),
    );
    expect(canonicalJson(atLimitPx)).toBe(canonicalJson(atLimit));

    const cases: Array<[string, string]> = [
      ["2", "2px"],
      ["0.5", "0.5PX"],
      ["12pt", "16"],
      ["6pc", "96"],
      ["1in", "96px"],
      ["25.4mm", "1in"],
      ["2.54cm", "72pt"],
    ];
    for (const [left, right] of cases) {
      const first = expectOk(sanitizeSvgText(shapeWith(`stroke-width="${left}"`)));
      const second = expectOk(sanitizeSvgText(shapeWith(`stroke-width="${right}"`)));
      expect(canonicalJson(first), `${left} = ${right}`).toBe(canonicalJson(second));
    }
  });

  it("converts inherited root stroke-width and lets style override the presentation attribute", () => {
    const rootPresentation = expectOk(
      sanitizeSvgText(`<svg ${SVG_NS} viewBox="0 0 10 10" stroke-width="72pt">${RECT}/></svg>`),
    );
    const rootStyle = expectOk(
      sanitizeSvgText(
        `<svg ${SVG_NS} viewBox="0 0 10 10" style="stroke-width:1in">${RECT}/></svg>`,
      ),
    );
    const cleanRoot = expectOk(
      sanitizeSvgText(`<svg ${SVG_NS} viewBox="0 0 10 10" stroke-width="96">${RECT}/></svg>`),
    );
    expectStrokeWidth(rootPresentation, 96, "root presentation");
    expectStrokeWidth(rootStyle, 96, "root style");
    expect(canonicalJson(rootPresentation)).toBe(canonicalJson(cleanRoot));
    expect(canonicalJson(rootStyle)).toBe(canonicalJson(cleanRoot));

    const override = expectOk(
      sanitizeSvgText(shapeWith('stroke-width="1in" style="stroke-width:0.5px"')),
    );
    expectStrokeWidth(override, 0.5, "style precedence");
    const group = expectOk(
      sanitizeSvgText(
        `<svg ${SVG_NS} viewBox="0 0 10 10"><g style="stroke-width:12pt">${RECT}/></g></svg>`,
      ),
    );
    expect(group.elements[0].type).toBe("group");
    expect(group.elements[0].style?.strokeWidth).toBe(16);
  });

  it("rejects percentages, relative units, negative, non-finite, over-limit and malformed values", () => {
    const invalid = [
      "50%",
      "0%",
      "-10%",
      "1.5%",
      "1em",
      "1ex",
      "1ch",
      "1rem",
      "1vw",
      "1Q",
      "-1",
      "-0.5px",
      "-1mm",
      "-72pt",
      "1e999",
      "1e999px",
      "1e999pt",
      "1e308in",
      `${SVG_COORDINATE_LIMIT + 1}`,
      `${SVG_COORDINATE_LIMIT + 1}px`,
      "1000000.0001",
      "1000001",
      "1e6in",
      "",
      "px",
      "1 px px",
      "1foo",
      "1,5",
      "auto",
      "none",
      "inherit",
      "1.2.3",
      "NaN",
      "Infinity",
      "1e",
      "1 e2",
      "--1",
      "1px2",
      "calc(1px)",
    ];
    for (const value of invalid) {
      expectReject(shapeWith(`stroke-width="${value}"`), "invalidAttribute", "stroke-width");
      expectReject(
        shapeWith(`style="${xmlAttr(`stroke-width:${value}`)}"`),
        "invalidAttribute",
        "stroke-width",
      );
    }
  });

  it("keeps existing unsafe CSS rejection codes for stroke-width", () => {
    const cases: Array<[string, string]> = [
      ["url(#width)", "cssUrlForbidden"],
      ["expression(1)", "cssForbidden"],
      ["javascript:alert(1)", "cssForbidden"],
      ["vbscript:x", "cssForbidden"],
      ["data:text/plain,1", "cssForbidden"],
      ["@import", "cssImportForbidden"],
      ["1px!important", "cssForbidden"],
      ["1\\px", "cssForbidden"],
      ["1px/*x*/", "cssForbidden"],
    ];
    for (const [value, code] of cases) {
      expectReject(shapeWith(`stroke-width="${value}"`), code, "stroke-width");
      expectReject(shapeWith(`style="${xmlAttr(`stroke-width:${value}`)}"`), code);
    }
  });
});
