import { describe, expect, it } from "vitest";
import { canonicalJson } from "../src/model/assets";
import {
  SVG_MAX_DEPTH,
  SVG_MAX_ELEMENTS,
  SVG_MAX_PATH_POINTS,
  measureSvgElements,
  type SvgArtwork,
} from "../src/model/svgArtwork";
import { validateSvgArtwork } from "../src/model/svgArtworkValidation";
import { sanitizeSvgText, type SvgSanitizeResult } from "../src/model/svgSanitize";

const SVG_NS = 'xmlns="http://www.w3.org/2000/svg"';

function expectOk(result: SvgSanitizeResult): SvgArtwork {
  if (!result.ok) throw new Error(`expected valid SVG, got ${result.code} ${result.detail ?? ""}`);
  expect(validateSvgArtwork(result.artwork)).toEqual([]);
  return result.artwork;
}

function expectReject(xml: string, code?: string) {
  const result = sanitizeSvgText(xml);
  expect(result.ok).toBe(false);
  if (result.ok) throw new Error("expected rejection");
  if (code) expect(result.code).toBe(code);
  return result;
}

function base(body: string, attrs = 'viewBox="0 0 100 100"') {
  return `<svg ${SVG_NS} ${attrs}>${body}</svg>`;
}

function rect(id = "r") {
  return `<rect id="${id}" x="1" y="2" width="20" height="10" fill="#112233"/>`;
}

describe("SVG clipPath sanitizer support", () => {
  it("accepts local defs clipPath definitions, leading-digit ids, groups, transforms and inherited evenodd", () => {
    const input = base(`
      <defs>
        <clipPath id="0clip" clipPathUnits="userSpaceOnUse">
          <g transform="translate(5 6)" clip-rule="evenodd">
            <rect x="0" y="0" width="10" height="8" style="clip-rule:evenodd"/>
          </g>
        </clipPath>
      </defs>
      <g id="frame" clip-path="url(#0clip)" transform="translate(2 3)">${rect("kept")}</g>
    `);
    const artwork = expectOk(sanitizeSvgText(input));
    expect(artwork.clipPath).toBeUndefined();
    expect(artwork.clips).toHaveLength(1);
    const clip = artwork.clips![0];
    expect(clip.id).toBe("id0clip");
    expect(clip.clipRule).toBe("evenodd");
    // The single clip shape is flattened in user-space coords with the
    // clipPath and group transforms baked into the command points.
    expect(clip.commands[0]).toEqual({ op: "M", points: [{ x: 5, y: 6 }] });
    expect(clip.commands.filter((command) => command.op === "M")).toHaveLength(1);
    const group = artwork.elements[0];
    expect(group).toMatchObject({ type: "group", id: "frame", clipPath: "id0clip" });
    expect(artwork.elementCount).toBe(3);
    expect(artwork.pathPointCount).toBe(
      measureSvgElements(artwork.elements, artwork.clips).pathPointCount,
    );
    expect(canonicalJson(artwork)).not.toContain("url(");
    expect(canonicalJson(artwork)).not.toContain("clipPathUnits");
  });

  it("accepts style clip-path, root clip-path, empty clip definitions and clip-rule inheritance", () => {
    const styleRef = expectOk(
      sanitizeSvgText(
        base(`
          <defs><clipPath id="c"><rect width="50" height="50" style="clip-rule:evenodd"/></clipPath></defs>
          ${rect().replace("<rect ", '<rect style="clip-path:url(#c)" ')}
        `),
      ),
    );
    expect(styleRef.elements[0].clipPath).toBe("c");
    expect(styleRef.clips![0].clipRule).toBe("evenodd");

    const rootRef = expectOk(
      sanitizeSvgText(
        base(
          `<defs><clipPath id="root"><path d="M0 0 H 10 V 10 Z"/></clipPath></defs>${rect()}`,
          'viewBox="0 0 100 100" clip-path="url(#root)"',
        ),
      ),
    );
    expect(rootRef.clipPath).toBe("root");
    expect(rootRef.elements[0].clipPath).toBeUndefined();

    const empty = expectOk(
      sanitizeSvgText(
        base(`<defs><clipPath id="none"></clipPath></defs><g clip-path="url(#none)">${rect()}</g>`),
      ),
    );
    expect(empty.clips).toEqual([{ id: "none", clipRule: "nonzero", commands: [] }]);

    const noneOverride = expectOk(
      sanitizeSvgText(
        base(
          `<defs><clipPath id="c"><rect width="10" height="10"/></clipPath></defs><rect width="5" height="5" clip-path="url(#c)" style="clip-path:none"/>`,
        ),
      ),
    );
    expect(noneOverride.clips).toHaveLength(1);
    expect(noneOverride.elements[0].clipPath).toBeUndefined();
  });

  it("normalizes nested clip shape geometry and inherits clip-rule from clipPath and group style", () => {
    const artwork = expectOk(
      sanitizeSvgText(
        base(`
          <defs>
            <clipPath id="circle" clip-rule="evenodd">
              <g transform="scale(2)"><circle cx="5" cy="5" r="5"/></g>
            </clipPath>
          </defs>
          <circle cx="5" cy="5" r="8" clip-path="url(#circle)"/>
        `),
      ),
    );
    expect(artwork.clips![0]).toMatchObject({ id: "circle", clipRule: "evenodd" });
    expect(artwork.clips![0].commands.some((command) => command.op === "C")).toBe(true);
    expect(artwork.clips![0].commands[0]).toEqual({ op: "M", points: [{ x: 20, y: 10 }] });
  });

  it("rejects clipPath outside defs, unknown units and malformed ids", () => {
    expectReject(
      base(`<clipPath id="c"><rect width="1" height="1"/></clipPath>${rect()}`),
      "clipPathOutsideDefs",
    );
    expectReject(
      base(`<g><clipPath id="c"><rect width="1" height="1"/></clipPath></g>${rect()}`),
      "clipPathOutsideDefs",
    );
    expectReject(
      base(
        `<defs><clipPath id="c" clipPathUnits="objectBoundingBox"><rect width="1" height="1"/></clipPath></defs>${rect()}`,
      ),
      "unsupportedClipPathUnits",
    );
    expectReject(
      base(
        `<defs><clipPath id="c" clipPathUnits="weird"><rect width="1" height="1"/></clipPath></defs>${rect()}`,
      ),
      "unsupportedClipPathUnits",
    );
    expectReject(
      base(`<defs><clipPath><rect width="1" height="1"/></clipPath></defs>${rect()}`),
      "invalidAttribute",
    );
    expectReject(
      base(
        `<defs><clipPath id="dup"><rect width="1" height="1"/></clipPath><clipPath id="dup"><rect width="1" height="1"/></clipPath></defs>${rect()}`,
      ),
      "duplicateClipPathId",
    );
  });

  it("rejects unknown, external, malformed, cyclic and nested clip references", () => {
    const withDefs = (body: string, refs = `<rect width="5" height="5" clip-path="url(#a)"/>`) =>
      base(`<defs>${body}</defs>${refs}`);
    expectReject(
      withDefs("", `<rect width="5" height="5" clip-path="url(#missing)"/>`),
      "unknownClipPath",
    );
    expectReject(
      base(`<rect width="5" height="5" style="clip-path:url(#missing)"/>`),
      "unknownClipPath",
    );
    for (const value of [
      "url(https://example.test/c.svg#a)",
      "url(file:///etc/passwd)",
      "url(//example.test/a)",
    ]) {
      expectReject(
        base(
          `<defs><clipPath id="a"><rect width="1" height="1"/></clipPath></defs><rect width="5" height="5" clip-path="${value.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}"/>`,
        ),
        "externalReferenceForbidden",
      );
    }
    for (const value of [
      "url( #a )",
      "url(#a )",
      'url("#a")',
      "url()",
      "#a",
      "circle()",
      "url(#a) url(#a)",
    ]) {
      const xml = base(
        `<defs><clipPath id="a"><rect width="1" height="1"/></clipPath></defs><rect width="5" height="5" clip-path="${value.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}"/>`,
      );
      const result = expectReject(xml);
      expect(["invalidClipPath", "invalidAttribute"]).toContain(result.code);
    }
    expectReject(
      base(
        `<defs><clipPath id="a"><rect width="1" height="1"/></clipPath></defs><rect width="5" height="5" clip-path="url(#a\\evil)"/>`,
      ),
      "cssForbidden",
    );
    expectReject(
      base(
        `<defs><clipPath id="a"><rect width="1" height="1" clip-path="url(#a)"/></clipPath></defs><rect width="5" height="5" clip-path="url(#a)"/>`,
      ),
      "cyclicClipPath",
    );
    expectReject(
      base(
        `<defs>
          <clipPath id="a"><g clip-path="url(#b)"><rect width="1" height="1"/></g></clipPath>
          <clipPath id="b"><g clip-path="url(#a)"><rect width="1" height="1"/></g></clipPath>
        </defs><rect width="5" height="5" clip-path="url(#a)"/>`,
      ),
      "cyclicClipPath",
    );
    expectReject(
      base(
        `<defs>
          <clipPath id="a"><g clip-path="url(#b)"><rect width="1" height="1"/></g></clipPath>
          <clipPath id="b"><rect width="1" height="1"/></clipPath>
        </defs><rect width="5" height="5" clip-path="url(#a)"/>`,
      ),
      "clipPathReferenceForbidden",
    );
  });

  it("rejects forbidden clip children and attributes with their specific codes while mask stays rejected", () => {
    const clip = (child: string) =>
      base(
        `<defs><clipPath id="c">${child}</clipPath></defs><rect width="5" height="5" clip-path="url(#c)"/>`,
      );
    const cases: Array<[string, string]> = [
      ["<script>alert(1)</script>", "scriptForbidden"],
      ["<use href='#x'/>", "externalReferenceForbidden"],
      ["<text>Hello</text>", "textForbidden"],
      ["<linearGradient id='g'/>", "gradientForbidden"],
      ["<filter id='f'/>", "filterForbidden"],
      ["<mask id='m'/>", "maskForbidden"],
      ["<style>rect{fill:red}</style>", "styleElementForbidden"],
      ["<foobar/>", "unsupportedElement"],
      ["<clipPath id='inner'><rect width='1' height='1'/></clipPath>", "unsupportedElement"],
      ["<rect width='1' height='1' onload='x'/>", "eventAttributeForbidden"],
      ["<rect width='1' height='1' href='https://example.test/x'/>", "externalReferenceForbidden"],
      ["<rect width='1' height='1' filter='url(#f)'/>", "unsupportedAttribute"],
      ["<rect width='1' height='1' clip-rule='bogus'/>", "invalidAttribute"],
      ["<rect width='1' height='1' clip-path='url(#c)'/>", "cyclicClipPath"],
    ];
    for (const [child, code] of cases) {
      expectReject(clip(child), code);
    }
    expectReject(
      base(`<defs><mask id="m"><rect width="1" height="1"/></mask></defs>${rect()}`),
      "maskForbidden",
    );
    // An unused definition is still validated.
    expectReject(
      base(
        `<defs><clipPath id="unused"><text>no</text></clipPath><clipPath id="ok"><rect width="1" height="1"/></clipPath></defs>${rect()}`,
      ),
      "textForbidden",
    );
  });

  it("rejects multi-shape clipPath definitions instead of approximating union semantics", () => {
    const overlappingEvenOdd = base(
      `<defs><clipPath id="c"><path d="M 0 0 H 10 V 10 H 0 Z" clip-rule="evenodd"/><path d="M 5 0 H 15 V 10 H 5 Z" clip-rule="evenodd"/></clipPath></defs><rect width="5" height="5" clip-path="url(#c)"/>`,
    );
    expectReject(overlappingEvenOdd, "multipleClipShapes");
    expectReject(
      base(
        `<defs><clipPath id="c"><rect width="10" height="10"/><rect x="5" width="10" height="10"/></clipPath></defs><rect width="5" height="5" clip-path="url(#c)"/>`,
      ),
      "multipleClipShapes",
    );
    expectReject(
      base(
        `<defs><clipPath id="c"><g><rect width="1" height="1"/><circle cx="1" cy="1" r="1"/></g></clipPath></defs><rect width="5" height="5" clip-path="url(#c)"/>`,
      ),
      "multipleClipShapes",
    );
    // One geometry shape (including through a group) remains accepted.
    const single = expectOk(
      sanitizeSvgText(
        base(
          `<defs><clipPath id="c"><g transform="translate(1 1)"><rect width="4" height="4"/></g></clipPath></defs><rect width="5" height="5" clip-path="url(#c)"/>`,
        ),
      ),
    );
    expect(single.clips?.[0].commands.filter((command) => command.op === "M")).toHaveLength(1);
  });

  it("rejects url() in overridden declarations and ignored metadata/editor subtrees", () => {
    expectReject(
      base('<rect width="1" height="1" style="fill:url(http://evil);fill:#ff0000"/>'),
      "cssUrlForbidden",
    );
    expectReject(
      base('<rect width="1" height="1" style="stroke:url(#g);stroke:red"/>'),
      "cssUrlForbidden",
    );
    expectReject(
      base('<rect width="1" height="1" fill="url(http://evil)" style="fill:#ff0000"/>'),
      "cssUrlForbidden",
    );
    expectReject(
      base(
        `<defs><clipPath id="a"><rect width="1" height="1"/></clipPath></defs><rect width="1" height="1" style="clip-path:url(https://evil.test/x);clip-path:none"/>`,
      ),
      "cssUrlForbidden",
    );
    expectReject(
      base(
        `<defs><clipPath id="a"><rect width="1" height="1"/></clipPath></defs><rect width="1" height="1" style="clip-path:url( #a );clip-path:none"/>`,
      ),
      "cssUrlForbidden",
    );
    expectReject(
      base(
        '<metadata style="clip-path:url(https://evil.test/x)"><x:item xmlns:x="urn:x"/></metadata><rect width="1" height="1"/>',
      ),
      "cssUrlForbidden",
    );
    expectReject(
      `<svg xmlns="http://www.w3.org/2000/svg" xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd" viewBox="0 0 10 10"><sodipodi:namedview style="clip-path:url(http://evil)"/><rect width="1" height="1"/></svg>`,
      "cssUrlForbidden",
    );
    expectReject(
      base(
        `<defs><clipPath id="a"><rect width="1" height="1"/></clipPath></defs><metadata style="clip-path:url(#a)"><x:item xmlns:x="urn:x"/></metadata><rect width="1" height="1"/>`,
      ),
      "cssUrlForbidden",
    );

    const accepted = expectOk(
      sanitizeSvgText(
        base(
          `<defs><clipPath id="a"><rect width="4" height="4"/></clipPath></defs><rect width="5" height="5" style="fill:#ff0000;fill:#00ff00;clip-path:url(#a)"/>`,
        ),
      ),
    );
    expect(accepted.elements[0]).toMatchObject({
      clipPath: "a",
      style: { fill: "#00ff00" },
    });
  });

  it("rejects an over-limit clipPath graph and a long cyclic chain without throwing", () => {
    const overLimitCount = 12_000;
    const overLimitChain = Array.from(
      { length: overLimitCount },
      (_value, index) => `<clipPath id="c${index}" clip-path="url(#c${index + 1})"/>`,
    ).join("");
    const overLimit = sanitizeSvgText(base(`<defs>${overLimitChain}</defs>${rect()}`));
    expect(overLimit).toMatchObject({ ok: false, code: "elementLimit" });

    const chainCount = 3_000;
    const cyclicChain = Array.from(
      { length: chainCount },
      (_value, index) =>
        `<clipPath id="d${index}" clip-path="url(#d${(index + 1) % chainCount})"/>`,
    ).join("");
    const cyclic = sanitizeSvgText(base(`<defs>${cyclicChain}</defs>${rect()}`));
    expect(cyclic).toMatchObject({ ok: false, code: "cyclicClipPath" });
  });

  it("enforces element, depth and path-point budgets across clip definitions and artwork", () => {
    const manyClips = Array.from(
      { length: SVG_MAX_ELEMENTS },
      (_value, index) => `<clipPath id="c${index}"><rect width="1" height="1"/></clipPath>`,
    ).join("");
    expectReject(base(`<defs>${manyClips}</defs>${rect()}`), "elementLimit");

    let nested = '<rect width="1" height="1"/>';
    for (let index = 0; index < SVG_MAX_DEPTH + 1; index += 1) nested = `<g>${nested}</g>`;
    expectReject(base(`<defs><clipPath id="c">${nested}</clipPath></defs>${rect()}`), "depthLimit");

    const longPath = `M 0 0 ${"L 1 1 ".repeat(SVG_MAX_PATH_POINTS)}`;
    expectReject(
      base(`<defs><clipPath id="c"><path d="${longPath}"/></clipPath></defs>${rect()}`),
      "pathPointLimit",
    );
    // Source path points plus content path points share one budget.
    const half = `M 0 0 ${"L 1 1 ".repeat(SVG_MAX_PATH_POINTS / 2)}`;
    expectReject(
      base(
        `<defs><clipPath id="c"><path d="${half}"/></clipPath></defs><path d="${half}" clip-path="url(#c)"/>`,
      ),
      "pathPointLimit",
    );
  });

  it("is deterministic across whitespace and survives canonical round trips", () => {
    const input = base(`
      <defs><clipPath id="c1" clipPathUnits="userSpaceOnUse"><g transform="translate(1 2)"><rect x="0" y="0" width="5" height="5"/></g></clipPath></defs>
      <g clip-path="url(#c1)"><path d="M0 0 L10 0 L10 10 Z" fill="#ff0000"/></g>
    `);
    const first = expectOk(sanitizeSvgText(input));
    const second = expectOk(sanitizeSvgText(input.replace(/\s+/g, " ")));
    expect(canonicalJson(first)).toBe(canonicalJson(second));
    const reparsed = JSON.parse(canonicalJson(first)) as SvgArtwork;
    expect(validateSvgArtwork(reparsed)).toEqual([]);
  });
});
