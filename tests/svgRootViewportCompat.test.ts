import { describe, expect, it } from "vitest";
import { canonicalJson } from "../src/model/assets";
import { SVG_VIEWBOX_LIMIT, type SvgArtwork } from "../src/model/svgArtwork";
import { validateSvgArtwork } from "../src/model/svgArtworkValidation";
import { sanitizeSvgText, type SvgSanitizeResult } from "../src/model/svgSanitize";

const SVG_NS = 'xmlns="http://www.w3.org/2000/svg"';
const INKSCAPE_NS = 'xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"';
const SODIPODI_NS = 'xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd"';
const STANDARD_DOCTYPE =
  '<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">';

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

describe("root viewport metadata and units", () => {
  it("ignores root x/y, valid version values, zoomAndPan and the default preserveAspectRatio", () => {
    const attrs = [
      'x="0" y="0"',
      'x="-5mm" y="10px"',
      'x="10%" y="0"',
      'version="1"',
      'version="1.0"',
      'version="1.1"',
      'version="1.2"',
      'zoomAndPan="magnify"',
      'zoomAndPan="disable"',
      'preserveAspectRatio="none"',
      'preserveAspectRatio="xMidYMid meet"',
      'preserveAspectRatio="  xMidYMid   meet  "',
    ];
    for (const extra of attrs) {
      const artwork = expectOk(
        sanitizeSvgText(`<svg ${SVG_NS} ${extra} viewBox="0 0 10 10">${BASE_RECT}</svg>`),
      );
      expect(canonicalJson(artwork)).toBe(CLEAN_JSON);
    }
  });

  it("rejects malformed root viewport metadata with specific codes", () => {
    const withAttrs = (attrs: string) =>
      `<svg ${SVG_NS} ${attrs} viewBox="0 0 10 10">${BASE_RECT}</svg>`;
    expectReject(withAttrs('x="auto"'), "invalidAttribute", "x");
    expectReject(withAttrs('y="1em"'), "invalidAttribute", "y");
    expectReject(withAttrs('x="1e999"'), "invalidAttribute", "x");
    expectReject(withAttrs('version="1.3"'), "unsupportedAttribute", "version");
    expectReject(withAttrs('version="2"'), "unsupportedAttribute", "version");
    expectReject(withAttrs('version="1.1extra"'), "unsupportedAttribute", "version");
    expectReject(withAttrs('zoomAndPan="zoom"'), "invalidAttribute", "zoomAndPan");
    expectReject(withAttrs('zoomAndPan=""'), "invalidAttribute", "zoomAndPan");
    expectReject(
      withAttrs('preserveAspectRatio="xMidYMid slice"'),
      "unsupportedAttribute",
      "preserveAspectRatio",
    );
    expectReject(
      withAttrs('preserveAspectRatio="xMinYMin meet"'),
      "unsupportedAttribute",
      "preserveAspectRatio",
    );
    expectReject(
      withAttrs('preserveAspectRatio="xMidYMid"'),
      "unsupportedAttribute",
      "preserveAspectRatio",
    );
  });

  it("validates and ignores absolute width/height when viewBox exists", () => {
    const units = [
      ["px", 48],
      ["mm", 25.4],
      ["cm", 2.54],
      ["pt", 72],
      ["pc", 6],
      ["in", 1],
    ] as const;
    for (const [unit, value] of units) {
      const artwork = expectOk(
        sanitizeSvgText(
          `<svg ${SVG_NS} width="${value}${unit}" height="${value}${unit}" viewBox="0 0 10 10">${BASE_RECT}</svg>`,
        ),
      );
      expect(artwork.viewBox).toEqual({ x: 0, y: 0, width: 10, height: 10 });
      expect(canonicalJson(artwork)).toBe(CLEAN_JSON);
    }
    const percent = expectOk(
      sanitizeSvgText(
        `<svg ${SVG_NS} width="100%" height="50%" viewBox="0 0 10 10">${BASE_RECT}</svg>`,
      ),
    );
    expect(percent.viewBox).toEqual({ x: 0, y: 0, width: 10, height: 10 });

    const withAttrs = (attrs: string) =>
      `<svg ${SVG_NS} ${attrs} viewBox="0 0 10 10">${BASE_RECT}</svg>`;
    expectReject(withAttrs('width="0mm"'), "invalidAttribute", "width");
    expectReject(withAttrs('height="-1in"'), "invalidAttribute", "height");
    expectReject(withAttrs('width="1e999mm"'), "invalidAttribute", "width");
    expectReject(withAttrs(`width="${SVG_VIEWBOX_LIMIT + 1}px"`), "invalidAttribute", "width");
    expectReject(withAttrs('width="10em"'), "invalidAttribute", "width");
    expectReject(withAttrs('width="auto"'), "invalidAttribute", "width");
  });

  it("converts absolute units to px at 96 DPI when viewBox is absent", () => {
    const cases: Array<[string, string, number, number]> = [
      ["24", "12", 24, 12],
      ["24px", "12px", 24, 12],
      ["1in", "2pc", 96, 32],
      ["25.4mm", "72pt", 96, 96],
      ["2.54cm", "6pc", 96, 96],
      ["12.7MM", "48PT", 48, 64],
    ];
    for (const [width, height, expectedWidth, expectedHeight] of cases) {
      const artwork = expectOk(
        sanitizeSvgText(`<svg ${SVG_NS} width="${width}" height="${height}">${BASE_RECT}</svg>`),
      );
      expect(artwork.viewBox.x).toBe(0);
      expect(artwork.viewBox.y).toBe(0);
      expect(artwork.viewBox.width).toBeCloseTo(expectedWidth, 9);
      expect(artwork.viewBox.height).toBeCloseTo(expectedHeight, 9);
    }
  });

  it("rejects percentages, relative units, malformed or out-of-range dimensions without viewBox", () => {
    const withAttrs = (attrs: string) => `<svg ${SVG_NS} ${attrs}>${BASE_RECT}</svg>`;
    expectReject(withAttrs('width="100%" height="100%"'), "invalidViewBox");
    expectReject(withAttrs('width="50%" height="10"'), "invalidViewBox");
    expectReject(withAttrs('width="10em" height="10"'), "invalidViewBox");
    expectReject(withAttrs('width="0in" height="10"'), "invalidViewBox");
    expectReject(withAttrs('width="-1in" height="10"'), "invalidViewBox");
    expectReject(withAttrs('width="1e999mm" height="10"'), "invalidViewBox");
    expectReject(withAttrs(`width="${SVG_VIEWBOX_LIMIT + 1}px" height="10"`), "invalidViewBox");
    expectReject(withAttrs('width="10"'), "invalidViewBox");
    expectReject(withAttrs('height="10"'), "invalidViewBox");
    expectReject(withAttrs(""), "invalidViewBox");
  });

  it("normalizes root metadata to the same canonical artwork deterministically", () => {
    const verbose = `<?xml version="1.0" encoding="UTF-8"?>
${STANDARD_DOCTYPE}
<svg xmlns="http://www.w3.org/2000/svg" ${INKSCAPE_NS} ${SODIPODI_NS}
  width="210mm" height="297mm" viewBox="0 0 10 10" x="0" y="0"
  version="1.2" zoomAndPan="disable" preserveAspectRatio="xMidYMid meet"
  xml:space="preserve" inkscape:version="1.0" sodipodi:docname="sign.svg">
  <defs id="defs1"><inkscape:perspective id="p1" inkscape:vp_x="0 : 0 : 1"/></defs>
  <sodipodi:namedview id="namedview1" inkscape:zoom="1" />
  <metadata><x:item xmlns:x="urn:x"/></metadata>
  <title>Sample</title>
  <g display="inline" clip-path="none">
    <rect id="kept" width="1" height="1" fill="#112233" display="inline" xml:space="default"/>
    <g display="none"><circle cx="5" cy="5" r="2"/></g>
  </g>
</svg>`;
    const first = expectOk(sanitizeSvgText(verbose));
    const second = expectOk(sanitizeSvgText(verbose.replace(/\s+/g, " ")));
    expect(canonicalJson(first)).toBe(canonicalJson(second));
    const cleanGroup = expectOk(
      sanitizeSvgText(`<svg ${SVG_NS} viewBox="0 0 10 10"><g>${BASE_RECT}</g></svg>`),
    );
    expect(canonicalJson(first)).toBe(canonicalJson(cleanGroup));
  });
});
