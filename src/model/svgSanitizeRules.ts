import { parseTransformList, type Matrix } from "./svgTransform";
import {
  PRESENTATION_ATTRIBUTES,
  parseStyleAttributes,
  unsafeStyleAttribute,
  type SvgColorContext,
} from "./svgStyle";
import type { XmlAttribute, XmlElement } from "./svgXml";
import type { SvgStyle } from "./svgArtwork";

/**
 * Pure SVG sanitizer rules shared by the allowlist walk (ADR 0020): the
 * forbidden-element matrix, namespace resolution, ignored-subtree scanning,
 * ID normalization and attribute/style classification.
 */

export interface SvgSanitizeError {
  ok: false;
  code: string;
  detail?: string;
}

export const SVG_NAMESPACE = "http://www.w3.org/2000/svg";
export const SODIPODI_NAMESPACE = "http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd";
export const OLD_SODIPODI_NAMESPACE = "http://inkscape.sourceforge.net/DTD/sodipodi-0.dtd";

const SODIPODI_NAMESPACES: ReadonlySet<string> = new Set([
  SODIPODI_NAMESPACE,
  OLD_SODIPODI_NAMESPACE,
]);

const INKSCAPE_NAMESPACES: ReadonlySet<string> = new Set([
  "http://www.inkscape.org/namespaces/inkscape",
  "http://www.inkscape.org/namespaces/inkscape/",
]);

/** Closed harmless editor metadata namespaces (Inkscape and Sodipodi). */
export const EDITOR_NAMESPACES: ReadonlySet<string> = new Set([
  ...SODIPODI_NAMESPACES,
  ...INKSCAPE_NAMESPACES,
]);

export const SHAPE_GEOMETRY: Readonly<Record<string, ReadonlySet<string>>> = {
  rect: new Set(["x", "y", "width", "height", "rx", "ry"]),
  circle: new Set(["cx", "cy", "r"]),
  ellipse: new Set(["cx", "cy", "rx", "ry"]),
  line: new Set(["x1", "y1", "x2", "y2"]),
  polyline: new Set(["points"]),
  polygon: new Set(["points"]),
  path: new Set(["d"]),
};

export const IGNORED_ELEMENTS = new Set(["title", "desc", "metadata"]);

export function fail(code: string, detail?: string): SvgSanitizeError {
  return detail ? { ok: false, code, detail } : { ok: false, code };
}

export function forbiddenElementCode(lower: string): string | null {
  if (lower === "script") return "scriptForbidden";
  if (lower === "foreignobject") return "foreignObjectForbidden";
  if (lower === "image") return "imageForbidden";
  if (lower === "text" || lower === "tspan" || lower === "textpath" || lower === "tref") {
    return "textForbidden";
  }
  if (
    lower === "lineargradient" ||
    lower === "radialgradient" ||
    lower === "meshgradient" ||
    lower === "pattern" ||
    lower === "hatch" ||
    lower === "solidcolor"
  ) {
    return "gradientForbidden";
  }
  if (lower === "filter" || /^fe[a-z]+$/.test(lower)) return "filterForbidden";
  if (lower === "mask") return "maskForbidden";
  if (
    lower === "animate" ||
    lower === "animatetransform" ||
    lower === "animatemotion" ||
    lower === "animatecolor" ||
    lower === "set" ||
    lower === "discard" ||
    lower === "mpath"
  ) {
    return "animationForbidden";
  }
  if (lower === "style") return "styleElementForbidden";
  if (
    lower === "font" ||
    lower === "font-face" ||
    lower === "font-face-src" ||
    lower === "font-face-uri" ||
    lower === "glyph" ||
    lower === "missing-glyph" ||
    lower === "hkern" ||
    lower === "vkern"
  ) {
    return "fontForbidden";
  }
  if (lower === "use" || lower === "a" || lower === "symbol") return "externalReferenceForbidden";
  return null;
}

export function localName(name: string): { prefix: string | null; local: string } | null {
  const parts = name.split(":");
  if (parts.length === 1) return { prefix: null, local: parts[0] };
  if (parts.length === 2 && parts[0] && parts[1]) return { prefix: parts[0], local: parts[1] };
  return null;
}

export function namespaceMap(
  attributes: readonly XmlAttribute[],
  parent?: ReadonlyMap<string, string>,
): Map<string, string> {
  const map = new Map(parent ?? []);
  for (const attribute of attributes) {
    if (attribute.name === "xmlns") map.set("", attribute.value.trim());
    else if (attribute.name.startsWith("xmlns:")) {
      map.set(attribute.name.slice(6), attribute.value.trim());
    }
  }
  return map;
}

export function checkSvgNamespaces(
  name: string,
  namespaces: ReadonlyMap<string, string>,
): { ok: true; local: string } | SvgSanitizeError {
  const parts = localName(name);
  if (!parts) return fail("unsupportedElement", name.slice(0, 40));
  if (parts.prefix) {
    if (namespaces.get(parts.prefix) !== SVG_NAMESPACE) {
      return fail("namespaceForbidden", name.slice(0, 40));
    }
  } else {
    const fallback = namespaces.get("") ?? "";
    if (fallback && fallback !== SVG_NAMESPACE) {
      return fail("namespaceForbidden", name.slice(0, 40));
    }
  }
  return { ok: true, local: parts.local };
}

function isEditorAttribute(
  name: string,
  namespaces: ReadonlyMap<string, string> | undefined,
): boolean {
  const parts = localName(name);
  if (!parts?.prefix || !namespaces) return false;
  const uri = namespaces.get(parts.prefix);
  return uri !== undefined && EDITOR_NAMESPACES.has(uri);
}

function isXmlSpace(value: string): boolean {
  const normalized = value.trim();
  return normalized === "default" || normalized === "preserve";
}

/** True for the closed ignored Inkscape/Sodipodi editor metadata elements. */
export function isIgnoredEditorElement(
  name: string,
  namespaces: ReadonlyMap<string, string>,
): boolean {
  const parts = localName(name);
  if (!parts?.prefix) return false;
  const uri = namespaces.get(parts.prefix);
  if (uri === undefined) return false;
  const local = parts.local.toLowerCase();
  if (local === "namedview") return SODIPODI_NAMESPACES.has(uri);
  if (local === "perspective") return INKSCAPE_NAMESPACES.has(uri);
  return false;
}

/** Empty `<defs>` or one whose only element children are ignored editor metadata. */
export function isIgnorableDefs(
  node: XmlElement,
  namespaces: ReadonlyMap<string, string>,
): boolean {
  for (const child of node.children) {
    if (child.kind === "text") {
      if (child.value.trim()) return false;
      continue;
    }
    const childNamespaces = namespaceMap(child.attributes, namespaces);
    if (!isIgnoredEditorElement(child.name, childNamespaces)) return false;
  }
  return true;
}

export function scanIgnoredAttributes(
  attributes: readonly XmlAttribute[],
  allowLocalClipPath = false,
): SvgSanitizeError | null {
  for (const attribute of attributes) {
    if (attribute.name === "xmlns" || attribute.name.startsWith("xmlns:")) continue;
    const parts = localName(attribute.name);
    const attrLocal = (parts?.local ?? attribute.name).toLowerCase();
    if (attrLocal.startsWith("on"))
      return fail("eventAttributeForbidden", attribute.name.slice(0, 40));
    if (attrLocal === "href" || attrLocal === "src") {
      return fail("externalReferenceForbidden", attribute.name.slice(0, 40));
    }
    if (attrLocal === "style") {
      const unsafe = unsafeStyleAttribute(attribute.value, allowLocalClipPath);
      if (unsafe) return fail(unsafe, "style");
    }
  }
  return null;
}

export function scanIgnored(node: XmlElement): SvgSanitizeError | null {
  const parts = localName(node.name);
  const lower = (parts?.local ?? node.name).toLowerCase();
  const forbidden = forbiddenElementCode(lower);
  if (forbidden) return fail(forbidden, parts?.local ?? node.name);
  const attrError = scanIgnoredAttributes(node.attributes);
  if (attrError) return attrError;
  for (const child of node.children) {
    if (child.kind !== "element") continue;
    const nested = scanIgnored(child);
    if (nested) return nested;
  }
  return null;
}

export function normalizeSvgId(raw: string, used: Set<string>): string | undefined {
  let id = raw.trim();
  if (!id) return undefined;
  id = id.replace(/[^A-Za-z0-9_-]/g, "_");
  if (!/^[A-Za-z]/.test(id)) id = `id${id}`;
  id = id.slice(0, 64);
  let candidate = id;
  let suffix = 2;
  while (used.has(candidate)) {
    const tail = `-${suffix}`;
    candidate = `${id.slice(0, Math.max(1, 64 - tail.length))}${tail}`;
    suffix += 1;
  }
  used.add(candidate);
  return candidate;
}

/** Global forbidden-construct scan across the whole tree (including ignored
 * subtrees) so a script/gradient/animation nested in defs or a shape still
 * reports its specific code before the allowlist walk. Rendered allowed
 * elements may carry an exact local clip-path style; ignored metadata/editor
 * subtrees reject every style url(), including local clip-path URLs. */
export function scanForbiddenTree(
  node: XmlElement,
  namespaces: ReadonlyMap<string, string> = namespaceMap(node.attributes),
  insideIgnored = false,
): SvgSanitizeError | null {
  const parts = localName(node.name);
  const lower = (parts?.local ?? node.name).toLowerCase();
  const forbidden = forbiddenElementCode(lower);
  if (forbidden) return fail(forbidden, parts?.local ?? node.name);
  const attrError = scanIgnoredAttributes(node.attributes, !insideIgnored);
  if (attrError) return attrError;
  for (const child of node.children) {
    if (child.kind !== "element") continue;
    const childNamespaces = namespaceMap(child.attributes, namespaces);
    const childParts = localName(child.name);
    const childLower = (childParts?.local ?? child.name).toLowerCase();
    const childIgnored =
      insideIgnored ||
      IGNORED_ELEMENTS.has(childLower) ||
      isIgnoredEditorElement(child.name, childNamespaces);
    const nested = scanForbiddenTree(child, childNamespaces, childIgnored);
    if (nested) return nested;
  }
  return null;
}

export function styleWithTransform(
  style: SvgStyle | undefined,
  matrix: Matrix | null,
): SvgStyle | undefined {
  const next: SvgStyle = style ? { ...style } : {};
  if (matrix) next.transform = [...matrix] as SvgStyle["transform"];
  return Object.keys(next).length ? next : undefined;
}

export function parseElementStyle(attributes: readonly XmlAttribute[]):
  | {
      ok: true;
      style?: SvgStyle;
      color?: SvgColorContext;
      displayNone?: boolean;
      clipPath?: string;
      clipRule?: "nonzero" | "evenodd";
      matrix: Matrix | null;
      id?: string;
    }
  | SvgSanitizeError {
  const styleAttributes: XmlAttribute[] = [];
  let transformValue: string | undefined;
  let rawId: string | undefined;
  for (const attribute of attributes) {
    if (attribute.name === "xmlns" || attribute.name.startsWith("xmlns:")) continue;
    if (attribute.name === "id") {
      rawId = attribute.value;
      continue;
    }
    if (attribute.name === "transform") {
      transformValue = attribute.value;
      continue;
    }
    if (attribute.name === "style" || PRESENTATION_ATTRIBUTES.has(attribute.name)) {
      styleAttributes.push(attribute);
    }
  }
  const parsedStyle = parseStyleAttributes(styleAttributes);
  if (!parsedStyle.ok) return parsedStyle;
  let matrix: Matrix | null = null;
  if (transformValue !== undefined) {
    const parsedTransform = parseTransformList(transformValue);
    if (!parsedTransform.ok) return parsedTransform;
    matrix = parsedTransform.matrix;
  }
  return {
    ok: true,
    ...(parsedStyle.style ? { style: parsedStyle.style } : {}),
    ...(parsedStyle.color ? { color: parsedStyle.color } : {}),
    ...(parsedStyle.displayNone ? { displayNone: true } : {}),
    ...(parsedStyle.clipPath !== undefined ? { clipPath: parsedStyle.clipPath } : {}),
    ...(parsedStyle.clipRule ? { clipRule: parsedStyle.clipRule } : {}),
    matrix,
    ...(rawId !== undefined ? { id: rawId } : {}),
  };
}

export function checkAttributeNames(
  attributes: readonly XmlAttribute[],
  geometry: ReadonlySet<string> | null,
  namespaces: ReadonlyMap<string, string>,
): SvgSanitizeError | null {
  for (const attribute of attributes) {
    if (attribute.name === "xmlns" || attribute.name.startsWith("xmlns:")) continue;
    if (attribute.name === "id" || attribute.name === "transform" || attribute.name === "style")
      continue;
    if (PRESENTATION_ATTRIBUTES.has(attribute.name)) continue;
    if (geometry?.has(attribute.name)) continue;
    const parts = localName(attribute.name);
    const attrLocal = (parts?.local ?? attribute.name).toLowerCase();
    if (attrLocal.startsWith("on")) {
      return fail("eventAttributeForbidden", attribute.name.slice(0, 40));
    }
    if (attrLocal === "href" || attrLocal === "src") {
      return fail("externalReferenceForbidden", attribute.name.slice(0, 40));
    }
    if (attribute.name === "xml:space") {
      if (!isXmlSpace(attribute.value)) return fail("invalidAttribute", "xml:space");
      continue;
    }
    if (attribute.name.includes(":")) {
      if (isEditorAttribute(attribute.name, namespaces)) continue;
      return fail("namespaceForbidden", attribute.name.slice(0, 40));
    }
    return fail("unsupportedAttribute", attribute.name.slice(0, 40));
  }
  return null;
}

export function parseRootAttributes(
  attributes: readonly XmlAttribute[],
  namespaces: ReadonlyMap<string, string>,
): SvgSanitizeError | null {
  for (const attribute of attributes) {
    if (attribute.name === "xmlns" || attribute.name.startsWith("xmlns:")) continue;
    if (
      attribute.name === "viewBox" ||
      attribute.name === "width" ||
      attribute.name === "height" ||
      attribute.name === "x" ||
      attribute.name === "y" ||
      attribute.name === "version" ||
      attribute.name === "zoomAndPan" ||
      attribute.name === "preserveAspectRatio" ||
      attribute.name === "id" ||
      attribute.name === "transform" ||
      attribute.name === "style" ||
      PRESENTATION_ATTRIBUTES.has(attribute.name)
    ) {
      continue;
    }
    const parts = localName(attribute.name);
    const attrLocal = (parts?.local ?? attribute.name).toLowerCase();
    if (attrLocal.startsWith("on"))
      return fail("eventAttributeForbidden", attribute.name.slice(0, 40));
    if (attrLocal === "href" || attrLocal === "src") {
      return fail("externalReferenceForbidden", attribute.name.slice(0, 40));
    }
    if (attribute.name === "xml:space") {
      if (!isXmlSpace(attribute.value)) return fail("invalidAttribute", "xml:space");
      continue;
    }
    if (attribute.name.includes(":")) {
      if (isEditorAttribute(attribute.name, namespaces)) continue;
      return fail("namespaceForbidden", attribute.name.slice(0, 40));
    }
    return fail("unsupportedAttribute", attribute.name.slice(0, 40));
  }
  return null;
}
