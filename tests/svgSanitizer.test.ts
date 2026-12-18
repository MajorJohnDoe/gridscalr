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

const INKSCAPE_SVG = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<svg
   xmlns:dc="http://purl.org/dc/elements/1.1/"
   xmlns:cc="http://creativecommons.org/ns#"
   xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"
   xmlns:svg="http://www.w3.org/2000/svg"
   xmlns="http://www.w3.org/2000/svg"
   xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd"
   xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"
   height="200"
   width="200"
   version="1.0"
   id="svg22"
   sodipodi:docname="Synthetic_7010_F001.svg"
   inkscape:version="1.0.2-2 (e86c870879, 2021-01-15)">
  <defs id="defs26" />
  <sodipodi:namedview
     pagecolor="#ffffff"
     bordercolor="#666666"
     borderopacity="1"
     objecttolerance="10"
     gridtolerance="10"
     guidetolerance="10"
     inkscape:pageopacity="0"
     inkscape:pageshadow="2"
     inkscape:window-width="1920"
     inkscape:window-height="1001"
     id="namedview24"
     showgrid="false"
     inkscape:zoom="3.7186616"
     inkscape:cx="100"
     inkscape:cy="100"
     inkscape:current-layer="svg22">
    <inkscape:grid type="xygrid" id="grid1" />
  </sodipodi:namedview>
  <metadata id="metadata2">
    <rdf:RDF>
      <cc:Work rdf:about="">
        <dc:format>image/svg+xml</dc:format>
        <dc:type rdf:resource="http://purl.org/dc/dcmitype/StillImage" />
        <dc:title />
      </cc:Work>
    </rdf:RDF>
  </metadata>
  <path
     d="M 10 10 H 90 V 90 H 10 Z"
     fill-rule="evenodd"
     fill="#9B2423"
     id="path6" />
  <path
     d="M 30 30 L 70 30 L 50 70 Z"
     fill="#ffffff"
     id="path8" />
  <rect
     style="enable-background:accumulate;color:#000000;"
     height="25"
     width="40"
     y="80"
     x="40"
     fill="#9B2423"
     id="rect20" />
</svg>`;

const INKSCAPE_DECLS = `xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"
  xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd"`;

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

  it("normalizes elliptical arc path commands into valid cubic artwork deterministically", () => {
    const input = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40">
      <path id="ring" d="M 10 20 a 10 10 0 0 1 20 0 a 10 10 0 0 0 -20 0 z" fill="none" stroke="#1d4ed8"/>
    </svg>`;
    const artwork = expectOk(sanitizeSvgText(input));
    expect(artwork.elements).toHaveLength(1);
    expect(artwork.pathPointCount).toBe(13);
    const path = artwork.elements[0];
    expect(path).toMatchObject({ type: "path", id: "ring" });
    if (path.type !== "path") return;
    expect(path.commands).toHaveLength(6);
    expect(path.commands[0]).toEqual({ op: "M", points: [{ x: 10, y: 20 }] });
    expect(path.commands[5]).toEqual({ op: "Z", points: [] });
    for (const command of path.commands) {
      expect(["M", "L", "Q", "C", "Z"]).toContain(command.op);
    }
    const first = path.commands[1];
    const second = path.commands[2];
    const third = path.commands[3];
    const fourth = path.commands[4];
    for (const command of [first, second, third, fourth]) {
      expect(command.op).toBe("C");
    }
    if (first.op !== "C" || second.op !== "C" || third.op !== "C" || fourth.op !== "C") {
      return;
    }
    expect(first.points[2].x).toBeCloseTo(20, 4);
    expect(first.points[2].y).toBeCloseTo(10, 4);
    expect(second.points[2]).toEqual({ x: 30, y: 20 });
    expect(third.points[2].x).toBeCloseTo(20, 4);
    expect(third.points[2].y).toBeCloseTo(10, 4);
    expect(fourth.points[2]).toEqual({ x: 10, y: 20 });

    const compact = expectOk(sanitizeSvgText(input.replace(/\s+/g, " ")));
    expect(canonicalJson(compact)).toBe(canonicalJson(artwork));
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
    ["clipPath outside defs", base('<clipPath id="c"></clipPath>'), "clipPathOutsideDefs"],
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
    ["unknown path command", base('<path d="M0 0 K 1 1"/>'), "invalidPath"],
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
      base('<rect width="1" height="1" style="mix-blend-mode:multiply"/>'),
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

describe("strict SVG sanitizer editor metadata compatibility", () => {
  it("accepts a realistic Inkscape/Wikimedia fixture with deterministic normalized output", () => {
    const artwork = expectOk(sanitizeSvgText(INKSCAPE_SVG));
    expect(artwork.viewBox).toEqual({ x: 0, y: 0, width: 200, height: 200 });
    expect(artwork.elementCount).toBe(3);
    expect(artwork.maxDepth).toBe(1);
    expect(artwork.elements.map((element) => element.id)).toEqual(["path6", "path8", "rect20"]);
    expect(artwork.elements[0]).toMatchObject({
      type: "path",
      style: { fill: "#9b2423", fillRule: "evenodd" },
    });
    expect(artwork.elements[0].type === "path" ? artwork.elements[0].commands[0] : null).toEqual({
      op: "M",
      points: [{ x: 10, y: 10 }],
    });
    expect(artwork.elements[2]).toMatchObject({
      type: "rect",
      x: 40,
      y: 80,
      width: 40,
      height: 25,
      style: { fill: "#9b2423" },
    });

    const first = canonicalJson(artwork);
    const second = canonicalJson(expectOk(sanitizeSvgText(INKSCAPE_SVG.replace(/\s+/g, " "))));
    const clean = canonicalJson(
      expectOk(
        sanitizeSvgText(
          `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><path d="M 10 10 H 90 V 90 H 10 Z" fill-rule="evenodd" fill="#9B2423" id="path6"/><path d="M 30 30 L 70 30 L 50 70 Z" fill="#ffffff" id="path8"/><rect height="25" width="40" y="80" x="40" fill="#9B2423" id="rect20"/></svg>`,
        ),
      ),
    );
    expect(second).toBe(first);
    expect(clean).toBe(first);
    expect(first).not.toMatch(
      /metadata|namedview|defs|http:\/\/|xmlns|inkscape|sodipodi|enable-background|"color"|image\/svg/i,
    );
    expect(first).not.toContain("<");
  });

  it("ignores harmless editor attributes on the root and allowed SVG elements", () => {
    const artwork = expectOk(
      sanitizeSvgText(
        `<svg xmlns="http://www.w3.org/2000/svg" xmlns:ink="http://www.inkscape.org/namespaces/inkscape/" xmlns:sod="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd" viewBox="0 0 10 10" ink:version="1" sod:docname="a.svg"><g ink:label="Layer" ink:connector-curvature="0"><rect width="1" height="1" sod:insensitive="true"/></g></svg>`,
      ),
    );
    expect(artwork.elementCount).toBe(2);
    expect(artwork.elements[0]).toMatchObject({ type: "group" });
    expect(artwork.elements[0].style).toBeUndefined();
  });

  it("ignores sodipodi:namedview as a whole subtree without emitting its children", () => {
    const artwork = expectOk(
      sanitizeSvgText(
        `<svg xmlns="http://www.w3.org/2000/svg" ${INKSCAPE_DECLS} viewBox="0 0 1 1"><sodipodi:namedview inkscape:pageopacity="0" inkscape:zoom="1"><rect width="1" height="1"/><inkscape:grid type="xygrid"/></sodipodi:namedview><rect id="kept" width="1" height="1"/></svg>`,
      ),
    );
    expect(artwork.elementCount).toBe(1);
    expect(artwork.elements[0].id).toBe("kept");
    expect(canonicalJson(artwork)).not.toMatch(/namedview|grid|http:\/\//i);
  });

  it("ignores empty defs with harmless attributes, comments or whitespace only", () => {
    const artwork = expectOk(
      sanitizeSvgText(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><defs id="defs26"/><defs> \n <!-- empty --> </defs><g id="g"><defs/></g><rect width="1" height="1"/></svg>`,
      ),
    );
    expect(artwork.elements.map((element) => element.type)).toEqual(["group", "rect"]);
    expect(artwork.elementCount).toBe(2);
  });

  it("rejects forbidden content inside sodipodi:namedview and editor-prefixed dangerous attributes", () => {
    const withNamedview = (body: string) =>
      `<svg xmlns="http://www.w3.org/2000/svg" ${INKSCAPE_DECLS} viewBox="0 0 1 1"><sodipodi:namedview>${body}</sodipodi:namedview><rect width="1" height="1"/></svg>`;
    const cases: Array<[string, string, string]> = [
      ["script", "<script>alert(1)</script>", "scriptForbidden"],
      ["foreignObject", "<foreignObject><body/></foreignObject>", "foreignObjectForbidden"],
      ["image", '<image href="https://example.test/a.png"/>', "imageForbidden"],
      ["text", "<text>Hello</text>", "textForbidden"],
      ["style element", "<style>rect{fill:red}</style>", "styleElementForbidden"],
      ["gradient", '<linearGradient id="g"/>', "gradientForbidden"],
      [
        "event attribute",
        '<rect width="1" height="1" inkscape:onload="alert(1)"/>',
        "eventAttributeForbidden",
      ],
      [
        "href attribute",
        '<rect width="1" height="1" xlink:href="https://example.test/x"/>',
        "externalReferenceForbidden",
      ],
      [
        "unsafe style value",
        '<rect width="1" height="1" style="fill:url(#g)"/>',
        "cssUrlForbidden",
      ],
    ];
    for (const [_label, body, code] of cases) {
      expectReject(withNamedview(body), code);
    }
    expectReject(
      `<svg xmlns="http://www.w3.org/2000/svg" ${INKSCAPE_DECLS} viewBox="0 0 1 1"><sodipodi:namedview inkscape:onload="x"/></svg>`,
      "eventAttributeForbidden",
    );
    expectReject(
      `<svg xmlns="http://www.w3.org/2000/svg" ${INKSCAPE_DECLS} viewBox="0 0 1 1"><sodipodi:namedview style="fill:url(#g)"/></svg>`,
      "cssUrlForbidden",
    );
  });

  it("still rejects non-empty defs and dangerous empty-defs attributes", () => {
    const base = (body: string) =>
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">${body}</svg>`;
    expectReject(base('<defs><rect width="1" height="1"/></defs>'), "unsupportedElement");
    expectReject(base("<defs>text</defs>"), "unsupportedElement");
    expectReject(base('<defs><filter id="f"/></defs>'), "filterForbidden");
    expectReject(base("<defs><script>alert(1)</script></defs>"), "scriptForbidden");
    expectReject(base('<defs onload="alert(1)"/>'), "eventAttributeForbidden");
    expectReject(base('<defs href="https://example.test/x"/>'), "externalReferenceForbidden");
    expectReject(base('<defs style="fill:url(#g)"/>'), "cssUrlForbidden");
  });

  it("runs the dangerous-name scan before ignoring editor-prefixed attributes", () => {
    const root = (attrs: string) =>
      `<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" viewBox="0 0 1 1" ${attrs}><rect width="1" height="1"/></svg>`;
    const shape = (attrs: string) =>
      `<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" viewBox="0 0 1 1"><rect width="1" height="1" ${attrs}/></svg>`;
    expectReject(root('inkscape:onload="alert(1)"'), "eventAttributeForbidden");
    expectReject(shape('inkscape:onload="alert(1)"'), "eventAttributeForbidden");
    expectReject(root('inkscape:href="https://example.test/x"'), "externalReferenceForbidden");
    expectReject(shape('inkscape:href="https://example.test/x"'), "externalReferenceForbidden");
    expectReject(root('inkscape:style="fill:url(#g)"'), "cssUrlForbidden");
    expectReject(shape('inkscape:style="fill:url(#g)"'), "cssUrlForbidden");
  });

  it("still rejects unknown/editor-spoofed namespaces, unbound prefixes and xml:base", () => {
    const base = (body: string, attrs = "") =>
      `<svg xmlns="http://www.w3.org/2000/svg" ${attrs} viewBox="0 0 1 1">${body}</svg>`;
    expectReject(
      base('<rect width="1" height="1" evil:label="x"/>', 'xmlns:evil="https://evil.test/ns"'),
      "namespaceForbidden",
    );
    expectReject(
      base(
        '<rect width="1" height="1" inkscape:label="x"/>',
        'xmlns:inkscape="https://evil.test/inkscape"',
      ),
      "namespaceForbidden",
    );
    expectReject(
      base(
        '<rect width="1" height="1" inkscape:label="x"/>',
        'xmlns:inkscape="http://inkscape.sourceforge.net/DTD/inkscape"',
      ),
      "namespaceForbidden",
    );
    expectReject(
      base("<sodipodi:namedview/>", 'xmlns:sodipodi="https://evil.test/sodipodi"'),
      "namespaceForbidden",
    );
    expectReject(base("<sodipodi:namedview/>"), "namespaceForbidden");
    expectReject(
      base('<rect width="1" height="1" xml:base="https://evil.test/"/>'),
      "namespaceForbidden",
    );
  });
});

describe("strict SVG sanitizer color and enable-background compatibility", () => {
  it("resolves explicit currentColor fills and strokes from root, group and shape color", () => {
    const artwork = expectOk(
      sanitizeSvgText(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" style="color:#ff0000;fill:currentColor"><rect id="root" width="1" height="1"/><g id="group" style="color:rgb(0, 0, 255)" fill="currentColor" stroke="currentColor" stroke-width="2"><rect id="inherited" width="1" height="1"/><rect id="override" width="1" height="1" style="color:#00ff00;fill:currentColor;stroke:currentColor"/></g><rect id="no-color" width="1" height="1" style="fill:currentColor;stroke:currentColor"/></svg>`,
      ),
    );
    expect(artwork.elements[0]).toMatchObject({ id: "root", style: { fill: "#ff0000" } });
    expect(artwork.elements[1]).toMatchObject({
      id: "group",
      style: { fill: "#0000ff", stroke: "#0000ff", strokeWidth: 2 },
    });
    const group = artwork.elements[1];
    expect(group.type).toBe("group");
    if (group.type === "group") {
      expect(group.children[0].style).toBeUndefined();
      expect(group.children[1]).toMatchObject({
        id: "override",
        style: { fill: "#00ff00", stroke: "#00ff00" },
      });
    }
    expect(artwork.elements[2]).toMatchObject({
      id: "no-color",
      style: { fill: "#ff0000", stroke: "#ff0000" },
    });
    expect(canonicalJson(artwork)).not.toContain('"color"');
    expect(canonicalJson(artwork)).not.toContain("currentColor");
  });

  it("accepts color as a presentation attribute and folds color alpha into currentColor opacity", () => {
    const attribute = expectOk(
      sanitizeSvgText(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" color="#ff0000"><g color="#0000ff" style="color:#00ff00"><rect width="1" height="1" fill="currentColor"/></g></svg>`,
      ),
    );
    const group = attribute.elements[0];
    expect(group.type).toBe("group");
    if (group.type === "group") {
      expect(group.children[0].style).toEqual({ fill: "#00ff00" });
    }

    const alpha = expectOk(
      sanitizeSvgText(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="1" height="1" fill="currentColor" stroke="currentColor" stroke-width="1" style="color:rgba(255, 0, 0, 0.5);fill-opacity:0.5;stroke-opacity:0.5"/></svg>`,
      ),
    );
    expect(alpha.elements[0].style).toMatchObject({
      fill: "#ff0000",
      stroke: "#ff0000",
      fillOpacity: 0.25,
      strokeOpacity: 0.25,
    });
  });

  it("keeps currentColor and omitted fill when no color is specified", () => {
    const artwork = expectOk(
      sanitizeSvgText(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="1" height="1" fill="currentColor" stroke="currentColor"/><rect width="1" height="1"/></svg>',
      ),
    );
    expect(artwork.elements[0].style).toEqual({ fill: "currentColor", stroke: "currentColor" });
    expect(artwork.elements[1].style).toBeUndefined();

    const colorOnly = expectOk(
      sanitizeSvgText(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" color="#ff0000"><rect width="1" height="1"/></svg>',
      ),
    );
    expect(colorOnly.elements[0].style).toBeUndefined();
  });

  it("ignores enable-background values after strict validation and rejects malformed or unsafe values", () => {
    const accepted = expectOk(
      sanitizeSvgText(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="1" height="1" fill="red" style="enable-background:accumulate"/><rect width="1" height="1" style="enable-background:new"/><rect width="1" height="1" style="enable-background:new 0 0 100 100"/><rect width="1" height="1" enable-background="new 0 0 100 100"/></svg>`,
      ),
    );
    expect(accepted.elements[0].style).toEqual({ fill: "#ff0000" });
    expect(accepted.elements[1].style).toBeUndefined();
    expect(accepted.elements[2].style).toBeUndefined();
    expect(accepted.elements[3].style).toBeUndefined();

    const base = (style: string) =>
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="1" height="1" style="${style}"/></svg>`;
    expectReject(base("enable-background:inherit"), "invalidAttribute");
    expectReject(base("enable-background:new 1 2"), "invalidAttribute");
    expectReject(base("enable-background:new 0 0 1e999 1"), "invalidAttribute");
    expectReject(base("enable-background:new a b c d"), "invalidAttribute");
    expectReject(base("enable-background:accumulate extra"), "invalidAttribute");
    expectReject(base("enable-background:url(#g)"), "cssUrlForbidden");
    expectReject(base("enable-background:expression(alert(1))"), "cssForbidden");
    expectReject(base("enable-background:javascript:alert(1)"), "cssForbidden");
    expectReject(base("enable-background:data:text/css,x"), "cssForbidden");
    expectReject(base("enable-background:@import"), "cssImportForbidden");
    expectReject(base("enable-background:accumulate!important"), "cssForbidden");
    expectReject(base("enable-background:accumu\\late"), "cssForbidden");
    expectReject(base("enable-background:accumulate/*x*/"), "cssForbidden");
  });

  it("rejects malformed or unsafe color values in style and presentation attributes", () => {
    const base = (attrs: string) =>
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="1" height="1" ${attrs}/></svg>`;
    expectReject(base('style="color:none"'), "invalidPaint");
    expectReject(base('style="color:transparent"'), "invalidPaint");
    expectReject(base('style="color:currentColor"'), "invalidPaint");
    expectReject(base('style="color:hsl(10 50% 50%)"'), "invalidPaint");
    expectReject(base('style="color:#12"'), "invalidPaint");
    expectReject(base('style="color:url(#g)"'), "cssUrlForbidden");
    expectReject(base('style="color:expression(alert(1))"'), "cssForbidden");
    expectReject(base('style="color:javascript:alert(1)"'), "cssForbidden");
    expectReject(base('color="http://evil"'), "invalidPaint");
    expectReject(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" color="none"><rect width="1" height="1"/></svg>',
      "invalidPaint",
    );
  });
});
