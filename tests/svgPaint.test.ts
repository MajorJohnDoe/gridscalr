import { describe, expect, it } from "vitest";
import { canonicalJson } from "../src/model/assets";
import type { SvgArtwork } from "../src/model/svgArtwork";
import { validateSvgArtwork } from "../src/model/svgArtworkValidation";
import { canonicalSvgPaint, parseSvgPaint, svgPaintToRgba } from "../src/model/svgPaint";
import { sanitizeSvgText, type SvgSanitizeResult } from "../src/model/svgSanitize";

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

describe("strict SVG rgb()/rgba() percentage channels", () => {
  it("converts CSS Color 3 percentage channels deterministically to eight-bit hex", () => {
    const cases: Array<[string, string, number]> = [
      ["rgb(0%,0%,0%)", "#000000", 1],
      ["rgb(100%,100%,100%)", "#ffffff", 1],
      ["rgb(50%,50%,50%)", "#808080", 1],
      ["rgb(0.784314%,1.960784%,1.960784%)", "#020505", 1],
      ["rgb(.5%, 1.5%, 99.5%)", "#0104fe", 1],
      ["rgb(0.0% 100.0% 0.0%)", "#00ff00", 1],
      ["rgba(100%,0%,0%,0.5)", "#ff0000", 0.5],
      ["rgba(0%, 100%, 0%, 25%)", "#00ff00", 0.25],
      ["rgb(100% 0% 0% / 50%)", "#ff0000", 0.5],
      ["RGB( 100% , 0% , 0% )", "#ff0000", 1],
    ];
    for (const [input, hex, alpha] of cases) {
      expect(parseSvgPaint(input), input).toEqual({ kind: "color", hex, alpha });
      expect(canonicalSvgPaint(input), input).toEqual({ paint: hex, alpha });
    }
    const rgba = svgPaintToRgba("rgba(0.784314%, 1.960784%, 1.960784%, 0.5)");
    expect(rgba).not.toBeNull();
    expect(rgba?.r).toBeCloseTo(2 / 255, 12);
    expect(rgba?.g).toBeCloseTo(5 / 255, 12);
    expect(rgba?.b).toBeCloseTo(5 / 255, 10);
    expect(rgba?.a).toBe(0.5);
  });

  it("keeps numeric integer channels, all existing alpha separators and zero-alpha folding", () => {
    const cases: Array<[string, string, number]> = [
      ["rgb(0, 0, 255)", "#0000ff", 1],
      ["rgb(255 255 255)", "#ffffff", 1],
      ["rgba(255, 255, 255, 0.5)", "#ffffff", 0.5],
      ["rgba(0,0,0,0.25)", "#000000", 0.25],
      ["rgb(0 0 0 / 50%)", "#000000", 0.5],
      ["rgba(1, 2, 3, 50%)", "#010203", 0.5],
      ["rgb(255, 0, 0, 0.5)", "#ff0000", 0.5],
      ["rgba(255, 0, 0)", "#ff0000", 1],
    ];
    for (const [input, hex, alpha] of cases) {
      expect(canonicalSvgPaint(input), input).toEqual({ paint: hex, alpha });
    }
    expect(canonicalSvgPaint("rgba(100%, 0%, 0%, 0)")).toEqual({ paint: "none", alpha: 1 });
    expect(canonicalSvgPaint("rgba(255, 0, 0, 0%)")).toEqual({ paint: "none", alpha: 1 });
  });

  it("preserves none, transparent, currentColor, basic names and hex colours", () => {
    expect(parseSvgPaint("none")).toEqual({ kind: "none" });
    expect(parseSvgPaint("transparent")).toEqual({ kind: "none" });
    expect(parseSvgPaint("currentColor")).toEqual({ kind: "currentColor" });
    expect(canonicalSvgPaint("RED")).toEqual({ paint: "#ff0000", alpha: 1 });
    expect(canonicalSvgPaint("grey")).toEqual({ paint: "#808080", alpha: 1 });
    expect(canonicalSvgPaint("#0F0")).toEqual({ paint: "#00ff00", alpha: 1 });
    expect(canonicalSvgPaint("#11223344")).toEqual({
      paint: "#112233",
      alpha: 0x44 / 255,
    });
  });
});

describe("strict SVG rgb()/rgba() rejection matrix", () => {
  it("rejects mixed channel forms, out-of-range channels, malformed and unsafe syntax", () => {
    const invalid = [
      "rgb(100%, 0, 0)",
      "rgb(0, 100%, 0)",
      "rgb(0, 0, 100%)",
      "rgba(50%, 0, 0, 0.5)",
      "rgb(50% 0 0)",
      "rgb(101%, 0%, 0%)",
      "rgb(-1%, 0%, 0%)",
      "rgb(0%, 0%, 100.1%)",
      "rgb(256, 0, 0)",
      "rgba(255, 0, 0, 1.5)",
      "rgba(255, 0, 0, -0.5)",
      "rgba(255, 0, 0, 101%)",
      "rgb(100%, 0%, 0%",
      "rgb(100%% 0% 0%)",
      "rgb(100 %, 0%, 0%)",
      "rgb(1.%, 0%, 0%)",
      "rgb(.% 0% 0%)",
      "rgb(100%, 0%,)",
      "rgb(100%, 0%, 0%,)",
      "rgb(100% 0% 0% 0.5)",
      "rgb(100%, , 0%)",
      "rgb(100%, 0%, 0%, 0.5extra)",
      "rgb(100%, 0%, 0%) extra",
      "hsl(10 50% 50%)",
      "url(#g)",
      "calc(100%)",
      "var(--channel)",
      "rgb(calc(100%), 0%, 0%)",
      "rgb(var(--r), 0%, 0%)",
      "color(display-p3 1 0 0)",
      "cornflowerblue",
      "#12",
      "#ggg",
      "",
      "rgb(100%, 0%, 0%)\u0001",
      `rgb(${"100".repeat(20)}%, 0%, 0%)`,
    ];
    for (const value of invalid) {
      expect(parseSvgPaint(value), value).toBeNull();
      expect(canonicalSvgPaint(value), value).toBeNull();
    }
  });

  it("rejects invalid percentage paint through style, presentation and color paths", () => {
    expectReject(shapeWith('fill="rgb(100%, 0, 0)"'), "invalidPaint");
    expectReject(shapeWith('stroke="rgb(101%, 0%, 0%)"'), "invalidPaint");
    expectReject(shapeWith(`style="${xmlAttr("fill:rgb(100%, 0, 0)")}"`), "invalidPaint");
    expectReject(shapeWith(`style="${xmlAttr("color:rgb(101%, 0%, 0%)")}"`), "invalidPaint");
    expectReject(shapeWith('fill="rgb(calc(100%), 0%, 0%)"'), "invalidPaint");
    expectReject(shapeWith('fill="rgb(var(--r), 0%, 0%)"'), "invalidPaint");
    expectReject(shapeWith('fill="hsl(10 50% 50%)"'), "invalidPaint");
    expectReject(shapeWith('fill="url(#g)"'), "cssUrlForbidden");
    expectReject(shapeWith('style="fill:rgb(100%,0%,0%)!important"'), "cssForbidden");
  });

  it("normalizes percentage channels identically in presentation attributes and style declarations", () => {
    const clean = expectOk(
      sanitizeSvgText(
        `<svg ${SVG_NS} viewBox="0 0 10 10"><rect id="kept" width="1" height="1" fill="#ff0000" fill-opacity="0.5" stroke="#00ff00" stroke-opacity="0.25"/></svg>`,
      ),
    );
    const presentation = expectOk(
      sanitizeSvgText(
        `<svg ${SVG_NS} viewBox="0 0 10 10"><rect id="kept" width="1" height="1" fill="rgba(100%,0%,0%,0.5)" stroke="rgba(0%, 100%, 0%, 25%)"/></svg>`,
      ),
    );
    const styled = expectOk(
      sanitizeSvgText(
        `<svg ${SVG_NS} viewBox="0 0 10 10"><rect id="kept" width="1" height="1" style="fill:rgba(100% 0% 0% / 50%);stroke:rgba(0% 100% 0% / 25%)"/></svg>`,
      ),
    );
    expect(canonicalJson(presentation)).toBe(canonicalJson(clean));
    expect(canonicalJson(styled)).toBe(canonicalJson(clean));
    expect(presentation.elements[0].style).toEqual({
      fill: "#ff0000",
      fillOpacity: 0.5,
      stroke: "#00ff00",
      strokeOpacity: 0.25,
    });

    const observedAttribute = expectOk(
      sanitizeSvgText(shapeWith('fill="rgb(0.784314%,1.960784%,1.960784%)"')),
    );
    const observedStyle = expectOk(
      sanitizeSvgText(shapeWith('style="fill:rgb(0.784314%, 1.960784%, 1.960784%)"')),
    );
    expect(observedAttribute.elements[0].style).toEqual({ fill: "#020505" });
    expect(canonicalJson(observedAttribute)).toBe(canonicalJson(observedStyle));
  });

  it("resolves percentage color channels into currentColor and folds alpha", () => {
    const artwork = expectOk(
      sanitizeSvgText(
        `<svg ${SVG_NS} viewBox="0 0 10 10" color="rgb(0.784314%, 1.960784%, 1.960784%)"><rect width="1" height="1" fill="currentColor" style="fill-opacity:0.5"/><rect width="1" height="1" style="color:rgba(100%, 0%, 0%, 0.5);fill:currentColor"/></svg>`,
      ),
    );
    expect(artwork.elements[0].style).toEqual({ fill: "#020505", fillOpacity: 0.5 });
    expect(artwork.elements[1].style).toEqual({ fill: "#ff0000", fillOpacity: 0.5 });
    expect(canonicalJson(artwork)).not.toMatch(/rgb|percentage|currentColor/i);
  });
});
