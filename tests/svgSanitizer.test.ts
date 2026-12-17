import { describe, expect, it } from "vitest";
import { canonicalJson } from "../src/model/assets";
import {
  SVG_MAX_BYTES,
  SVG_MAX_DEPTH,
  SVG_MAX_ELEMENTS,
  SVG_MAX_PATH_POINTS,
  type SvgArtwork,
} from "../src/model/svgArtwork";
import { validateSvgArtwork } from "../src/model/svgArtworkValidation";
import {
  sanitizeSvgBytes,
  sanitizeSvgText,
  type SvgSanitizeResult,
} from "../src/model/svgSanitize";

const REALISTIC_SVG = `<?xml version="1.0" encoding="UTF-8"?>
<!-- exported artwork -->
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"
  width="48" height="48" viewBox="0 0 48 48" version="1.1" fill="none" stroke="currentColor"
  stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
  <title>Sample sign</title>
  <desc>Vector test artwork</desc>
  <metadata><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description/></rdf:RDF></metadata>
  <g id="frame" transform="translate(2 2) scale(0.9)" style="stroke:#1d4ed8;fill:rgba(255, 255, 255, 0.5)">
    <rect id="box" x="0" y="0" width="20" height="12" rx="2" ry="2" style="fill:#ff0000"/>
    <circle id="dot" cx="10" cy="6" r="3" fill="lime"/>
    <path d="M 1 1 h 4 v 3 l -1 1 q 1 2 2 0 c 1 1 2 1 3 0 z" fill-rule="evenodd" stroke-dasharray="4 2"/>
    <polyline points="0,0 4,2 8,0" stroke="navy"/>
    <polygon points="2,2 5,2 3.5,5"/>
    <line x1="0" y1="0" x2="10" y2="10"/>
  </g>
</svg>`;

function expectOk(result: SvgSanitizeResult): SvgArtwork {
  if (!result.ok) throw new Error(`expected valid SVG, got ${result.code} ${result.detail ?? ""}`);
  expect(validateSvgArtwork(result.artwork)).toEqual([]);
  return result.artwork;
}

function expectReject(xml: string, code?: string): { code: string; detail?: string } {
  const result = sanitizeSvgText(xml);
  expect(result.ok).toBe(false);
  if (result.ok) throw new Error("expected rejection");
  if (code) expect(result.code).toBe(code);
  return { code: result.code, detail: result.detail };
}

describe("strict SVG sanitizer allowlist", () => {
  it("accepts the realistic shape/path/group/style/prolog/metadata subset", () => {
    const artwork = expectOk(sanitizeSvgText(REALISTIC_SVG));
    expect(artwork.viewBox).toEqual({ x: 0, y: 0, width: 48, height: 48 });
    expect(artwork.elementCount).toBe(7);
    expect(artwork.elements[0]).toMatchObject({ type: "group", id: "frame" });
    const group = artwork.elements[0];
    expect(group.type).toBe("group");
    if (group.type === "group") {
      expect(group.children[0]).toMatchObject({
        type: "rect",
        id: "box",
        x: 0,
        y: 0,
        width: 20,
        height: 12,
        rx: 2,
        ry: 2,
      });
      expect(group.children[1]).toMatchObject({
        type: "circle",
        id: "dot",
        style: { fill: "#00ff00" },
      });
      expect(group.children[2]).toMatchObject({ type: "path" });
      expect(group.children[4]).toMatchObject({ type: "polygon" });
    }
    expect(group.style).toMatchObject({
      fill: "#ffffff",
      stroke: "#1d4ed8",
      strokeWidth: 2,
      fillOpacity: 0.5,
      lineCap: "round",
      lineJoin: "round",
      transform: [0.9, 0, 0, 0.9, 2, 2],
    });
    const json = canonicalJson(artwork);
    expect(json).not.toMatch(/script|onload|url\(|javascript:|@import|<title|metadata/i);
    expect(json).not.toContain("http://www.w3.org/2000/svg");
  });

  it("normalizes floats, colours, relative paths and unique IDs deterministically", () => {
    const input = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">
      <g id="1 bad id"><rect id="dup" width="5" height="5" fill="RED" style="stroke: rgb(0, 0, 255); opacity: 0.5"/></g>
      <circle id="dup" cx="5" cy="5" r="2" fill="#0f0"/>
      <path d="m 1 1 l 4 0 0 4 z" fill="none" stroke="rgba(0,0,0,0.25)"/>
    </svg>`;
    const first = expectOk(sanitizeSvgText(input));
    const second = expectOk(sanitizeSvgText(input.replace(/\s+/g, " ")));
    expect(canonicalJson(first)).toBe(canonicalJson(second));
    expect(canonicalJson(first)).not.toContain("-0");
    expect(first.elements.map((element) => element.id)).toEqual(["id1_bad_id", "dup-2", undefined]);
    const group = first.elements[0];
    expect(group.type).toBe("group");
    if (group.type !== "group") return;
    expect(group.children[0].id).toBe("dup");
    expect(group.children[0].style).toMatchObject({
      fill: "#ff0000",
      stroke: "#0000ff",
      opacity: 0.5,
    });
    expect(first.elements[1].style?.fill).toBe("#00ff00");
    const path = first.elements[2];
    expect(path.type).toBe("path");
    if (path.type === "path") {
      expect(path.commands[0]).toEqual({ op: "M", points: [{ x: 1, y: 1 }] });
      expect(path.commands[1]).toEqual({ op: "L", points: [{ x: 5, y: 1 }] });
      expect(path.commands[2]).toEqual({ op: "L", points: [{ x: 5, y: 5 }] });
      expect(path.commands[3]).toEqual({ op: "Z", points: [] });
    }
    expect(path.style?.strokeOpacity).toBe(0.25);
  });

  it("derives a viewBox from numeric width/height when viewBox is absent", () => {
    const artwork = expectOk(
      sanitizeSvgText(
        '<svg xmlns="http://www.w3.org/2000/svg" width="24px" height="12"><rect width="10" height="5"/></svg>',
      ),
    );
    expect(artwork.viewBox).toEqual({ x: 0, y: 0, width: 24, height: 12 });
  });
});

describe("strict SVG sanitizer rejection matrix", () => {
  const base = (body: string, attrs = 'viewBox="0 0 10 10"') =>
    `<svg xmlns="http://www.w3.org/2000/svg" ${attrs}>${body}</svg>`;

  it.each([
    [
      "script element",
      base('<script>alert(1)</script><rect width="1" height="1"/>'),
      "scriptForbidden",
    ],
    [
      "mixed-case script",
      base('<SCRIPT>alert(1)</SCRIPT><rect width="1" height="1"/>'),
      "scriptForbidden",
    ],
    [
      "event attribute",
      base('<rect width="1" height="1" onload="alert(1)"/>'),
      "eventAttributeForbidden",
    ],
    [
      "mixed-case event attribute",
      base('<rect width="1" height="1" ONCLICK="alert(1)"/>'),
      "eventAttributeForbidden",
    ],
    [
      "prefixed event attribute",
      base('<rect width="1" height="1" svg:onload="x"/>'),
      "eventAttributeForbidden",
    ],
    ["foreignObject", base("<foreignObject><body/></foreignObject>"), "foreignObjectForbidden"],
    ["image element", base('<image href="https://example.test/a.png"/>'), "imageForbidden"],
    [
      "unprefixed href",
      base('<rect width="1" height="1" href="file:///etc/passwd"/>'),
      "externalReferenceForbidden",
    ],
    [
      "xlink href",
      base('<rect width="1" height="1" xlink:href="https://example.test/x"/>'),
      "externalReferenceForbidden",
    ],
    ["CSS url", base('<rect width="1" height="1" style="fill:url(#g)"/>'), "cssUrlForbidden"],
    [
      "CSS remote url",
      base('<rect width="1" height="1" fill="url(https://example.test/a)"/>'),
      "cssUrlForbidden",
    ],
    [
      "CSS spaced url",
      base('<rect width="1" height="1" style="fill:url ( #g )"/>'),
      "cssUrlForbidden",
    ],
    [
      "CSS @import",
      base('<rect width="1" height="1" style="@import url(https://x)"/>'),
      "cssImportForbidden",
    ],
    [
      "CSS expression",
      base('<rect width="1" height="1" style="fill:expression(alert(1))"/>'),
      "cssForbidden",
    ],
    [
      "CSS javascript",
      base('<rect width="1" height="1" style="fill:javascript:alert(1)"/>'),
      "cssForbidden",
    ],
    [
      "style element",
      base('<style>rect{fill:red}</style><rect width="1" height="1"/>'),
      "styleElementForbidden",
    ],
    ["external font element", base('<font><glyph d="M0 0"/></font>'), "fontForbidden"],
    [
      "animation",
      base('<rect width="1" height="1"><animate attributeName="x" to="5"/></rect>'),
      "animationForbidden",
    ],
    ["text element", base('<text x="1" y="2">Hello</text>'), "textForbidden"],
    [
      "linear gradient",
      base('<defs><linearGradient id="g"/></defs><rect width="1" height="1"/>'),
      "gradientForbidden",
    ],
    ["radial gradient", base('<radialGradient id="g"/>'), "gradientForbidden"],
    ["filter", base('<filter id="f"/><rect width="1" height="1"/>'), "filterForbidden"],
    ["mask", base('<mask id="m"></mask>'), "maskForbidden"],
    ["clipPath", base('<clipPath id="c"></clipPath>'), "maskForbidden"],
    ["use reference", base('<use href="#x"/>'), "externalReferenceForbidden"],
    ["symbol", base('<symbol id="s"></symbol>'), "externalReferenceForbidden"],
    ["unknown element", base("<foobar/>"), "unsupportedElement"],
    [
      "nested svg",
      base('<svg viewBox="0 0 2 2"><rect width="1" height="1"/></svg>'),
      "unsupportedElement",
    ],
    [
      "unknown attribute",
      base('<rect width="1" height="1" filter="url(#f)"/>'),
      "unsupportedAttribute",
    ],
    ["mixed-case attribute", base('<rect WIDTH="1" HEIGHT="1"/>'), "unsupportedAttribute"],
    ["unsupported path arc", base('<path d="M0 0 A 1 1 0 0 0 2 2"/>'), "unsupportedPathCommand"],
    [
      "unsupported transform",
      base('<g transform="perspective(2)"><rect width="1" height="1"/></g>'),
      "unsupportedTransform",
    ],
    ["invalid paint", base('<rect width="1" height="1" fill="hsl(10 50% 50%)"/>'), "invalidPaint"],
    [
      "invalid colour scheme",
      base('<rect width="1" height="1" fill="http://evil"/>'),
      "invalidPaint",
    ],
    ["invalid geometry", base('<rect width="-1" height="1"/>'), "invalidAttribute"],
    ["non-finite geometry", base('<rect width="1e999" height="1"/>'), "invalidAttribute"],
    [
      "unsupported style property",
      base('<rect width="1" height="1" style="font-family:serif"/>'),
      "unsupportedStyleProperty",
    ],
    ["empty svg", base("<title>Nothing</title>"), "emptyArtwork"],
    ["non-whitespace text", base("hello<rect width='1' height='1'/>"), "malformedXml"],
  ])("rejects %s", (_label, xml, code) => {
    expectReject(xml, code);
  });

  it("rejects DOCTYPE, custom entities, numeric entities, CDATA and processing instructions", () => {
    expectReject(
      '<!DOCTYPE svg [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><svg viewBox="0 0 1 1"><rect width="1" height="1"/></svg>',
      "doctypeForbidden",
    );
    expectReject(
      '<!DOCTYPE svg [<!ENTITY a "aaaaaaaaaa"><!ENTITY b "&a;&a;&a;">]><svg viewBox="0 0 1 1"><rect width="1" height="1"/></svg>',
      "doctypeForbidden",
    );
    expectReject(base("<rect width='1' height='1' fill='&custom;'/>"), "entityForbidden");
    expectReject(base("<rect width='1' height='1' fill='&#x72;'/>"), "entityForbidden");
    expectReject(
      base("<![CDATA[<script>1</script>]]><rect width='1' height='1'/>"),
      "cdataForbidden",
    );
    expectReject(
      '<?xml-stylesheet href="https://x/a.css"?>' + base('<rect width="1" height="1"/>'),
      "processingInstructionForbidden",
    );
  });

  it("rejects namespace tricks and evil default namespaces", () => {
    expectReject(
      '<svg xmlns="https://evil.test/ns" viewBox="0 0 1 1"><rect width="1" height="1"/></svg>',
      "namespaceForbidden",
    );
    expectReject(
      '<svg xmlns:evil="https://evil.test/ns" viewBox="0 0 1 1"><evil:rect width="1" height="1"/></svg>',
      "namespaceForbidden",
    );
    expectReject(
      '<svg viewBox="0 0 1 1"><g xmlns="https://evil.test/ns"><rect width="1" height="1"/></g></svg>',
      "namespaceForbidden",
    );
    expectReject(
      '<svg viewBox="0 0 1 1" xml:base="https://evil.test/"><rect width="1" height="1"/></svg>',
      "namespaceForbidden",
    );
  });

  it("rejects malformed XML and invalid UTF-8", () => {
    expectReject("<svg viewBox='0 0 1 1'><rect width='1' height='1'></svg>", "malformedXml");
    expectReject(
      "<svg viewBox='0 0 1 1'><rect width='1' height='1' width='2'/></svg>",
      "malformedXml",
    );
    expectReject("<svg viewBox='0 0 1 1'><rect width='1' height='1'/></svg><svg/>", "malformedXml");
    expectReject("", "noRootSvg");
    expectReject("<rect width='1' height='1'/>", "noRootSvg");
    expect(sanitizeSvgBytes(new Uint8Array([0xff, 0xfe, 0x00]))).toEqual({
      ok: false,
      code: "invalidEncoding",
    });
  });

  it("rejects raw and canonical size limits, element/depth/point limits", () => {
    const huge = `<svg viewBox="0 0 1 1"><rect width="1" height="1"/><!--${"x".repeat(SVG_MAX_BYTES)}--></svg>`;
    expectReject(huge, "tooLarge");

    const elements = Array.from(
      { length: SVG_MAX_ELEMENTS + 1 },
      () => '<rect width="1" height="1"/>',
    ).join("");
    expectReject(base(elements), "elementLimit");

    let nested = '<rect width="1" height="1"/>';
    for (let index = 0; index < SVG_MAX_DEPTH; index += 1) nested = `<g>${nested}</g>`;
    expectReject(base(nested), "depthLimit");

    const path = `M 0 0 ${"L 1 1 ".repeat(SVG_MAX_PATH_POINTS)}`;
    expectReject(base(`<path d="${path}"/>`), "pathPointLimit");
  });

  it("ignores title/desc/metadata text but still rejects forbidden constructs inside metadata", () => {
    expectOk(
      sanitizeSvgText(
        base(
          '<title>Hello &amp; welcome</title><desc>Text</desc><metadata><x:item xmlns:x="urn:x"/></metadata><rect width="1" height="1"/>',
        ),
      ),
    );
    expectReject(
      base('<metadata><script>alert(1)</script></metadata><rect width="1" height="1"/>'),
      "scriptForbidden",
    );
    expectReject(
      base(
        '<metadata><rect onload="x" width="1" height="1"/></metadata><rect width="1" height="1"/>',
      ),
      "eventAttributeForbidden",
    );
  });

  it("rejects non-finite transform products within a list, across nested groups and at the root", () => {
    const thirty = Array.from({ length: 30 }, () => "scale(1000000)").join(" ");
    const sixty = Array.from({ length: 60 }, () => "scale(1000000)").join(" ");

    const single = sanitizeSvgText(
      base(`<g transform="${sixty}"><rect width="1" height="1"/></g>`),
    );
    expect(single).toMatchObject({ ok: false, code: "invalidAttribute", detail: "transform" });

    const nested = sanitizeSvgText(
      base(
        `<g transform="${thirty}"><g transform="${thirty}"><rect width="1" height="1"/></g></g>`,
      ),
    );
    expect(nested).toMatchObject({ ok: false, code: "invalidAttribute", detail: "transform" });

    const rootAndShape = sanitizeSvgText(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" transform="${thirty}"><rect width="1" height="1" transform="${thirty}"/></svg>`,
    );
    expect(rootAndShape).toMatchObject({
      ok: false,
      code: "invalidAttribute",
      detail: "transform",
    });

    // Finite moderate nested transforms remain accepted.
    expectOk(
      sanitizeSvgText(
        base(
          '<g transform="scale(2)"><g transform="scale(2)"><rect width="1" height="1"/></g></g>',
        ),
      ),
    );
  });

  it("never executes markup or leaves forbidden tokens in normalized output", () => {
    const artwork = expectOk(sanitizeSvgText(REALISTIC_SVG));
    const json = canonicalJson(artwork);
    for (const token of [
      "<",
      ">",
      "script",
      "onload",
      "foreignObject",
      "url(",
      "@import",
      "javascript:",
    ]) {
      expect(json.toLowerCase()).not.toContain(token.toLowerCase());
    }
  });
});
