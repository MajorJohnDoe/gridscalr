import { describe, expect, it, vi } from "vitest";
import { canonicalJson } from "../src/model/assets";
import type { SvgArtwork } from "../src/model/svgArtwork";
import { validateSvgArtwork } from "../src/model/svgArtworkValidation";
import { sanitizeSvgText, type SvgSanitizeResult } from "../src/model/svgSanitize";

const SVG_NS = 'xmlns="http://www.w3.org/2000/svg"';
const INKSCAPE_NS = 'xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"';
const SODIPODI_NS = 'xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd"';
const OLD_SODIPODI_NS = 'xmlns:oldsod="http://inkscape.sourceforge.net/DTD/sodipodi-0.dtd"';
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

function base(body: string, attrs = 'viewBox="0 0 10 10"'): string {
  return `<svg ${SVG_NS} ${attrs}>${body}</svg>`;
}

describe("SVG standard DOCTYPE allowlist", () => {
  it("accepts the exact standard SVG 1.1 PUBLIC DOCTYPE with whitespace and quote variants", () => {
    const variants = [
      STANDARD_DOCTYPE,
      STANDARD_DOCTYPE.replace(/"/g, "'"),
      '<!DOCTYPE  svg  PUBLIC\n  "-//W3C//DTD SVG 1.1//EN"  "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd" >',
      "<!DOCTYPE svg PUBLIC '-//W3C//DTD SVG 1.1//EN' \"http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd\">",
      `${STANDARD_DOCTYPE}<!-- after doctype -->`,
      `<?xml version="1.0" encoding="UTF-8"?>\n<!-- before doctype -->\n${STANDARD_DOCTYPE}\n`,
    ];
    for (const prefix of variants) {
      const artwork = expectOk(sanitizeSvgText(`${prefix}${CLEAN_SVG}`));
      expect(canonicalJson(artwork)).toBe(CLEAN_JSON);
    }
    const single = expectOk(
      sanitizeSvgText(`${STANDARD_DOCTYPE}${CLEAN_SVG.replace(/\s+/g, " ")}`),
    );
    expect(canonicalJson(single)).toBe(CLEAN_JSON);
  });

  it("never resolves or fetches the declared system DTD", () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    try {
      expectOk(sanitizeSvgText(`${STANDARD_DOCTYPE}${CLEAN_SVG}`));
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it.each([
    [
      "SVG 1.2 public id",
      '<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.2//EN" "http://www.w3.org/Graphics/SVG/1.2/DTD/svg12.dtd">',
    ],
    [
      "SVG 2 public id",
      '<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 2.0//EN" "http://www.w3.org/Graphics/SVG/2.0/DTD/svg20.dtd">',
    ],
    [
      "system-only doctype",
      '<!DOCTYPE svg SYSTEM "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">',
    ],
    [
      "wrong system id",
      '<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "https://evil.test/svg.dtd">',
    ],
    [
      "extra public id",
      '<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd" "extra">',
    ],
    ["internal subset", `${STANDARD_DOCTYPE.replace(/>$/, " []>")}`],
    ["internal entity subset", '<!DOCTYPE svg [<!ENTITY xxe SYSTEM "file:///etc/passwd">]>'],
    ["lowercase doctype", STANDARD_DOCTYPE.replace("DOCTYPE", "doctype")],
    ["malformed doctype", '<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN"'],
  ])("rejects %s with doctypeForbidden", (_label, doctype) => {
    expectReject(`${doctype}${CLEAN_SVG}`, "doctypeForbidden");
  });

  it("keeps rejecting custom entities, CDATA, non-leading PIs, trailing content and duplicate DOCTYPE", () => {
    expectReject(
      '<!ENTITY custom "value"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect width="1" height="1"/></svg>',
      "entityForbidden",
    );
    expectReject(
      `${base("<![CDATA[<script>x</script>]]><rect width='1' height='1'/>")}`,
      "cdataForbidden",
    );
    expectReject(
      `<?xml-stylesheet href="https://evil.test/a.css"?>${CLEAN_SVG}`,
      "processingInstructionForbidden",
    );
    expectReject(
      `<?xml version="1.0"?><?xml-stylesheet href="https://evil.test/a.css"?>${CLEAN_SVG}`,
      "processingInstructionForbidden",
    );
    expectReject(`${STANDARD_DOCTYPE}${CLEAN_SVG}${CLEAN_SVG}`, "malformedXml", "trailingContent");
    expectReject(`${STANDARD_DOCTYPE}${STANDARD_DOCTYPE}${CLEAN_SVG}`, "doctypeForbidden");
    expectReject(`${CLEAN_SVG}${STANDARD_DOCTYPE}`, "doctypeForbidden");
    expectReject(`${base(`${STANDARD_DOCTYPE}<rect width="1" height="1"/>`)}`, "doctypeForbidden");
  });
});

describe("xml:space, xml:* and closed editor namespaces", () => {
  it("accepts and removes xml:space preserve/default on the root and allowed elements", () => {
    const withXmlSpace = `<svg ${SVG_NS} xml:space="preserve" viewBox="0 0 10 10"><g xml:space="default"><rect id="kept" width="1" height="1" fill="#112233" xml:space="preserve"/></g></svg>`;
    const artwork = expectOk(sanitizeSvgText(withXmlSpace));
    expect(artwork.elements[0]).toMatchObject({ type: "group" });
    const group = artwork.elements[0];
    if (group.type !== "group") return;
    expect(group.children[0]).toMatchObject({ id: "kept" });
    expect(canonicalJson(artwork)).not.toMatch(/xml:space|display|clip-path/i);
    expect(artwork.elements[0].style).toBeUndefined();
    expect(group.children[0].style).toEqual({ fill: "#112233" });
  });

  it("rejects invalid xml:space values and keeps rejecting xml:base, other xml:* and unknown prefixes", () => {
    expectReject(
      `<svg ${SVG_NS} xml:space="collapse" viewBox="0 0 1 1"><rect width="1" height="1"/></svg>`,
      "invalidAttribute",
      "xml:space",
    );
    expectReject(
      base('<rect width="1" height="1" xml:space="bogus"/>'),
      "invalidAttribute",
      "xml:space",
    );
    expectReject(
      `<svg ${SVG_NS} xml:base="https://evil.test/" viewBox="0 0 1 1"><rect width="1" height="1"/></svg>`,
      "namespaceForbidden",
    );
    expectReject(
      base('<rect width="1" height="1" xml:base="https://evil.test/"/>'),
      "namespaceForbidden",
    );
    expectReject(base('<rect width="1" height="1" xml:lang="en"/>'), "namespaceForbidden");
    expectReject(
      `<svg ${SVG_NS} xmlns:evil="https://evil.test/ns" viewBox="0 0 1 1"><rect width="1" height="1" evil:space="preserve"/></svg>`,
      "namespaceForbidden",
    );
    expectReject(
      base('<rect width="1" height="1" unbound:space="preserve"/>'),
      "namespaceForbidden",
    );
    expectReject(
      `<svg ${SVG_NS} xml:space="preserve" viewBox="0 0 1 1"><rect width="1" height="1" onload="x"/></svg>`,
      "eventAttributeForbidden",
    );
  });

  it("accepts the old Sodipodi namespace URI for ignored metadata and namedview", () => {
    const old = `<svg ${SVG_NS} ${OLD_SODIPODI_NS} viewBox="0 0 10 10" oldsod:docname="old.svg"><oldsod:namedview oldsod:zoom="1" inkscape:label="x" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"><rect width="1" height="1"/></oldsod:namedview>${BASE_RECT}</svg>`;
    const artwork = expectOk(sanitizeSvgText(old));
    expect(artwork.elementCount).toBe(1);
    expect(canonicalJson(artwork)).toBe(CLEAN_JSON);

    expectReject(
      `<svg ${SVG_NS} ${OLD_SODIPODI_NS} viewBox="0 0 1 1"><oldsod:namedview><script>x()</script></oldsod:namedview><rect width="1" height="1"/></svg>`,
      "scriptForbidden",
    );
    expectReject(
      `<svg ${SVG_NS} xmlns:old="https://evil.test/sodipodi" viewBox="0 0 1 1"><old:namedview/><rect width="1" height="1"/></svg>`,
      "namespaceForbidden",
    );
    expectReject(
      `<svg ${SVG_NS} xmlns:old="http://inkscape.sourceforge.net/DTD/inkscape" viewBox="0 0 1 1" old:docname="a.svg"><rect width="1" height="1"/></svg>`,
      "namespaceForbidden",
    );
  });
});

describe("editor-only defs and harmless no-op attributes", () => {
  it("ignores defs whose only element children are Inkscape perspective metadata", () => {
    const perspective = `<defs id="defs1">
      <inkscape:perspective id="perspective1" sodipodi:type="inkscape:persp3d" inkscape:vp_x="0 : 0 : 1" inkscape:vp_y="0 : 1000 : 0" inkscape:vp_z="1 : 0 : 1"/>
    </defs>`;
    const artwork = expectOk(
      sanitizeSvgText(
        `<svg ${SVG_NS} ${INKSCAPE_NS} ${SODIPODI_NS} viewBox="0 0 10 10">${perspective}${BASE_RECT}</svg>`,
      ),
    );
    expect(canonicalJson(artwork)).toBe(CLEAN_JSON);
    expect(canonicalJson(artwork)).not.toMatch(/defs|perspective|inkscape|sodipodi/i);

    const boundOnDefs = expectOk(
      sanitizeSvgText(
        `<svg ${SVG_NS} viewBox="0 0 10 10"><defs ${INKSCAPE_NS}><inkscape:perspective/></defs>${BASE_RECT}</svg>`,
      ),
    );
    expect(canonicalJson(boundOnDefs)).toBe(CLEAN_JSON);
  });

  it("rejects non-empty defs with paths, gradients or other children and accepts clipPath definitions", () => {
    expectReject(
      base(
        `<defs ${INKSCAPE_NS}><inkscape:perspective/><path d="M0 0 L1 1"/></defs><rect width="1" height="1"/>`,
      ),
      "unsupportedElement",
      "defs",
    );
    expectReject(
      base(
        `<defs ${INKSCAPE_NS}><inkscape:perspective/><clipPath id="c"><rect width="1" height="1"/></clipPath></defs>`,
      ),
      "emptyArtwork",
    );
    expectReject(
      base(`<defs ${INKSCAPE_NS}><inkscape:perspective/><linearGradient id="g"/></defs>`),
      "gradientForbidden",
    );
    expectReject(base('<defs><rect width="1" height="1"/></defs>'), "unsupportedElement", "defs");
    expectReject(base("<defs>text</defs>"), "unsupportedElement", "defs");
  });

  it("scans editor-only defs and spoofed perspective namespaces", () => {
    const defs = (body: string) =>
      base(`<defs ${INKSCAPE_NS}>${body}</defs><rect width="1" height="1"/>`);
    expectReject(defs('<inkscape:perspective inkscape:onload="x"/>'), "eventAttributeForbidden");
    expectReject(defs('<inkscape:perspective style="fill:url(#g)"/>'), "cssUrlForbidden");
    expectReject(
      defs("<inkscape:perspective><script>x()</script></inkscape:perspective>"),
      "scriptForbidden",
    );
    expectReject(
      base(
        `<defs xmlns:evil="https://evil.test/inkscape"><evil:perspective/></defs><rect width="1" height="1"/>`,
      ),
      "unsupportedElement",
      "defs",
    );
    expectReject(
      base(`<defs><inkscape:perspective/></defs><rect width="1" height="1"/>`),
      "unsupportedElement",
      "defs",
    );
  });

  it("keeps clip-path none as a validated no-op and rejects other values without definitions", () => {
    const artwork = expectOk(
      sanitizeSvgText(
        `<svg ${SVG_NS} viewBox="0 0 10 10" clip-path="none"><g clip-path="none"><rect id="kept" width="1" height="1" fill="#112233" clip-path="none" style="clip-path:none"/></g></svg>`,
      ),
    );
    const cleanGroup = expectOk(
      sanitizeSvgText(`<svg ${SVG_NS} viewBox="0 0 10 10"><g>${BASE_RECT}</g></svg>`),
    );
    expect(canonicalJson(artwork)).toBe(canonicalJson(cleanGroup));
    expect(canonicalJson(artwork)).not.toContain("clip-path");

    expectReject(base('<rect width="1" height="1" clip-path="url(#c)"/>'), "unknownClipPath");
    expectReject(
      base('<rect width="1" height="1" clip-path="inset(0)"/>'),
      "invalidAttribute",
      "clip-path",
    );
    expectReject(base('<rect width="1" height="1" style="clip-path:url(#c)"/>'), "unknownClipPath");
    expectReject(
      base('<rect width="1" height="1" style="clip-path:inset(0)"/>'),
      "invalidAttribute",
      "clip-path",
    );
    expectReject(base('<clipPath id="c"></clipPath>'), "clipPathOutsideDefs");
  });
});

describe("display semantics", () => {
  it("skips display:none elements and subtrees while keeping inline as a no-op", () => {
    const artwork = expectOk(
      sanitizeSvgText(
        `<svg ${SVG_NS} viewBox="0 0 10 10"><g display="none" id="hidden"><rect width="5" height="5"/></g><g display="inline"><rect id="kept" width="1" height="1" fill="#112233" display="INLINE"/><rect display="none" id="hidden-shape" width="9" height="9"/></g><g style="display:none"><g><circle cx="1" cy="1" r="1"/></g></g><rect id="hidden-self" style="display:none" width="1" height="1"/></svg>`,
      ),
    );
    const cleanGroup = expectOk(
      sanitizeSvgText(`<svg ${SVG_NS} viewBox="0 0 10 10"><g>${BASE_RECT}</g></svg>`),
    );
    expect(canonicalJson(artwork)).toBe(canonicalJson(cleanGroup));
    expect(artwork.elementCount).toBe(2);
    expect(canonicalJson(artwork)).not.toMatch(/display|hidden/);
    const group = artwork.elements[0];
    expect(group.type).toBe("group");
    if (group.type === "group") {
      expect(group.children.map((child) => child.id)).toEqual(["kept"]);
    }
  });

  it("rejects other display values and unsafe CSS with specific codes", () => {
    expectReject(
      base('<rect width="1" height="1" display="block"/>'),
      "invalidAttribute",
      "display",
    );
    expectReject(
      base('<rect width="1" height="1" style="display:flex"/>'),
      "invalidAttribute",
      "display",
    );
    expectReject(
      base('<rect width="1" height="1" style="display:url(#x)"/>'),
      "cssUrlForbidden",
      "style",
    );
    expectReject(
      base('<rect width="1" height="1" style="display:expression(x)"/>'),
      "cssForbidden",
      "style",
    );
    expectReject(
      base('<rect width="1" height="1" style="display:@import"/>'),
      "cssImportForbidden",
      "style",
    );
    expectReject(
      base('<rect width="1" height="1" style="display:none!important"/>'),
      "cssForbidden",
    );
    expectReject(
      base('<rect width="1" height="1" style="display:none;display:block"/>'),
      "invalidAttribute",
      "display",
    );
    expectReject(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1" display="none"><script>x()</script><rect width="1" height="1"/></svg>',
      "scriptForbidden",
    );
  });

  it("scans hidden subtrees for forbidden content and still rejects invalid style values there", () => {
    expectReject(
      base('<g display="none"><script>x()</script></g><rect width="1" height="1"/>'),
      "scriptForbidden",
    );
    expectReject(
      base(
        '<g style="display:none"><rect width="1" height="1" onload="x"/></g><rect width="1" height="1"/>',
      ),
      "eventAttributeForbidden",
    );
    expectReject(
      base(
        '<g display="none"><image href="https://evil.test/a.png"/></g><rect width="1" height="1"/>',
      ),
      "imageForbidden",
    );
    expectReject(
      base(
        '<g display="none"><rect width="1" height="1" style="fill:url(#g)"/></g><rect width="1" height="1"/>',
      ),
      "cssUrlForbidden",
    );
    expectReject(
      base(
        '<g display="none"><rect width="1" height="1" href="file:///etc/passwd"/></g><rect width="1" height="1"/>',
      ),
      "externalReferenceForbidden",
    );
    expectReject(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1" display="none"><rect width="1" height="1"/></svg>',
      "emptyArtwork",
    );
  });
});
