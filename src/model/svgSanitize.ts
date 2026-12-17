import { canonicalJson } from "./assets";
import { PRESENTATION_ATTRIBUTES, parseStyleAttributes, parseSvgNumberAttribute } from "./svgStyle";
import { isFiniteMatrix, parseTransformList, multiplyMatrix, type Matrix } from "./svgTransform";
import { parseStrictXml, type XmlAttribute, type XmlElement, type XmlNode } from "./svgXml";
import {
  SHAPE_GEOMETRY,
  IGNORED_ELEMENTS,
  fail,
  forbiddenElementCode,
  namespaceMap,
  checkSvgNamespaces,
  scanIgnored,
  scanForbiddenTree,
  normalizeSvgId,
  parseElementStyle,
  checkAttributeNames,
  styleWithTransform,
  localName,
  type SvgSanitizeError,
} from "./svgSanitizeRules";
import {
  SVG_COORDINATE_LIMIT,
  SVG_MAX_BYTES,
  SVG_MAX_DEPTH,
  SVG_MAX_ELEMENTS,
  SVG_VIEWBOX_LIMIT,
  measureSvgElements,
  type SvgArtwork,
  type SvgPrimitive,
  type SvgStyle,
  type SvgViewBox,
} from "./svgArtwork";
import { validateSvgArtwork } from "./svgArtworkValidation";
import { buildShape, geometryAttribute } from "./svgSanitizeShapes";

export type { SvgSanitizeError } from "./svgSanitizeRules";
export type SvgSanitizeResult = { ok: true; artwork: SvgArtwork } | SvgSanitizeError;

/**
 * Strict SVG allowlist sanitizer (ADR 0020): parses untrusted SVG text with
 * the strict XML parser, rejects every forbidden/unsupported/malformed or
 * over-limit construct with a specific code, and emits deterministic schema 31
 * `SvgArtwork` primitives. Never executes, fetches, stores or renders raw
 * markup.
 */

interface WalkContext {
  elements: number;
  pathPoints: number;
  usedIds: Set<string>;
}

function buildElement(
  node: XmlElement,
  namespaces: ReadonlyMap<string, string>,
  depth: number,
  ctx: WalkContext,
): { ok: true; primitive: SvgPrimitive } | SvgSanitizeError {
  if (depth > SVG_MAX_DEPTH) return fail("depthLimit");
  const resolved = checkSvgNamespaces(node.name, namespaces);
  if (!resolved.ok) return resolved;
  const lower = resolved.local.toLowerCase();
  const forbidden = forbiddenElementCode(lower);
  if (forbidden) return fail(forbidden, resolved.local.slice(0, 40));
  if (resolved.local !== lower) return fail("unsupportedElement", resolved.local.slice(0, 40));
  if (resolved.local === "svg") return fail("unsupportedElement", "svg");
  if (resolved.local !== "g" && !(resolved.local in SHAPE_GEOMETRY)) {
    return fail("unsupportedElement", resolved.local.slice(0, 40));
  }
  ctx.elements += 1;
  if (ctx.elements > SVG_MAX_ELEMENTS) return fail("elementLimit");
  const geometry = resolved.local === "g" ? null : SHAPE_GEOMETRY[resolved.local];
  const attrError = checkAttributeNames(node.attributes, geometry);
  if (attrError) return attrError;
  const parsedStyle = parseElementStyle(node.attributes);
  if (!parsedStyle.ok) return parsedStyle;
  const id = parsedStyle.id !== undefined ? normalizeSvgId(parsedStyle.id, ctx.usedIds) : undefined;
  const style = styleWithTransform(parsedStyle.style, parsedStyle.matrix);
  if (resolved.local === "g") {
    const children = buildChildren(node.children, namespaces, depth + 1, ctx);
    if (!children.ok) return children;
    return {
      ok: true,
      primitive: {
        ...(id ? { id } : {}),
        ...(style ? { style } : {}),
        type: "group",
        children: children.primitives,
      },
    };
  }
  const shape = buildShape(resolved.local, node.attributes, style, id, ctx);
  if (!shape.ok) return shape;
  for (const child of node.children) {
    if (child.kind === "element" || child.value.trim()) {
      return fail("malformedXml", "shapeChildren");
    }
  }
  return shape;
}

function buildChildren(
  children: readonly XmlNode[],
  namespaces: ReadonlyMap<string, string>,
  depth: number,
  ctx: WalkContext,
): { ok: true; primitives: SvgPrimitive[] } | SvgSanitizeError {
  const primitives: SvgPrimitive[] = [];
  for (const child of children) {
    if (child.kind === "text") {
      if (child.value.trim()) return fail("malformedXml", "text");
      continue;
    }
    const childNamespaces = namespaceMap(child.attributes, namespaces);
    const resolved = checkSvgNamespaces(child.name, childNamespaces);
    if (!resolved.ok) return resolved;
    const lower = resolved.local.toLowerCase();
    if (IGNORED_ELEMENTS.has(lower)) {
      const ignored = scanIgnored(child);
      if (ignored) return ignored;
      continue;
    }
    const built = buildElement(child, childNamespaces, depth, ctx);
    if (!built.ok) return built;
    primitives.push(built.primitive);
  }
  return { ok: true, primitives };
}

function parseNumberList(value: string, expected: number): number[] | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parts = trimmed
    .replace(/,/g, " ")
    .split(/\s+/)
    .map((part) => Number(part));
  if (parts.length !== expected || parts.some((part) => !Number.isFinite(part))) return null;
  return parts;
}

function parseViewBox(value: string): SvgViewBox | null {
  const values = parseNumberList(value, 4);
  if (!values) return null;
  const [x, y, width, height] = values;
  if (
    Math.abs(x) > SVG_COORDINATE_LIMIT ||
    Math.abs(y) > SVG_COORDINATE_LIMIT ||
    !(width > 0) ||
    !(height > 0) ||
    width > SVG_VIEWBOX_LIMIT ||
    height > SVG_VIEWBOX_LIMIT
  ) {
    return null;
  }
  return { x, y, width, height };
}

function rootViewBox(
  attributes: readonly XmlAttribute[],
): { ok: true; viewBox: SvgViewBox } | SvgSanitizeError {
  const viewBoxRaw = geometryAttribute(attributes, "viewBox");
  if (viewBoxRaw !== undefined) {
    const viewBox = parseViewBox(viewBoxRaw);
    if (!viewBox) return fail("invalidViewBox");
    for (const dimension of ["width", "height"]) {
      const raw = geometryAttribute(attributes, dimension);
      if (raw !== undefined && !/^\s*\d+(?:\.\d+)?(?:px|%)?\s*$/i.test(raw)) {
        return fail("invalidAttribute", dimension);
      }
    }
    return { ok: true, viewBox };
  }
  const widthRaw = geometryAttribute(attributes, "width");
  const heightRaw = geometryAttribute(attributes, "height");
  if (widthRaw === undefined || heightRaw === undefined) return fail("invalidViewBox");
  const width = parseSvgNumberAttribute(widthRaw, { nonNegative: true });
  const height = parseSvgNumberAttribute(heightRaw, { nonNegative: true });
  if (
    width === null ||
    height === null ||
    !(width > 0) ||
    !(height > 0) ||
    width > SVG_VIEWBOX_LIMIT ||
    height > SVG_VIEWBOX_LIMIT
  ) {
    return fail("invalidViewBox");
  }
  return { ok: true, viewBox: { x: 0, y: 0, width, height } };
}

function mergeRootStyle(
  rootStyle: SvgStyle | undefined,
  rootMatrix: Matrix | null,
  primitive: SvgPrimitive,
): SvgSanitizeError | null {
  if (!rootStyle && !rootMatrix) return null;
  const own = primitive.style ?? {};
  const merged: SvgStyle = { ...own };
  const root = rootStyle ?? {};
  if (merged.fill === undefined && root.fill !== undefined) merged.fill = root.fill;
  if (merged.stroke === undefined && root.stroke !== undefined) merged.stroke = root.stroke;
  if (merged.strokeWidth === undefined && root.strokeWidth !== undefined) {
    merged.strokeWidth = root.strokeWidth;
  }
  if (root.opacity !== undefined || merged.opacity !== undefined) {
    merged.opacity = (root.opacity ?? 1) * (merged.opacity ?? 1);
  }
  if (merged.fillOpacity === undefined && root.fillOpacity !== undefined) {
    merged.fillOpacity = root.fillOpacity;
  }
  if (merged.strokeOpacity === undefined && root.strokeOpacity !== undefined) {
    merged.strokeOpacity = root.strokeOpacity;
  }
  if (merged.fillRule === undefined && root.fillRule !== undefined) {
    merged.fillRule = root.fillRule;
  }
  if (merged.lineCap === undefined && root.lineCap !== undefined) merged.lineCap = root.lineCap;
  if (merged.lineJoin === undefined && root.lineJoin !== undefined) merged.lineJoin = root.lineJoin;
  if (merged.dashArray === undefined && root.dashArray !== undefined) {
    merged.dashArray = [...root.dashArray];
  }
  const ownMatrix = own.transform;
  if (ownMatrix || rootMatrix) {
    if (ownMatrix && !isFiniteMatrix(ownMatrix)) return fail("invalidAttribute", "transform");
    if (rootMatrix && !isFiniteMatrix(rootMatrix)) {
      return fail("invalidAttribute", "transform");
    }
    if (rootMatrix && ownMatrix) {
      const combined = multiplyMatrix(rootMatrix, ownMatrix);
      if (!isFiniteMatrix(combined)) return fail("invalidAttribute", "transform");
      merged.transform = combined;
    } else if (rootMatrix) {
      merged.transform = [...rootMatrix];
    } else {
      merged.transform = [...(ownMatrix as Matrix)];
    }
  }
  if (Object.keys(merged).length) primitive.style = merged;
  else delete primitive.style;
  return null;
}

/**
 * Rejects transform trees whose accumulated group/root/shape product
 * overflows to a non-finite matrix even though each stored matrix is finite.
 */
function validateAccumulatedTransforms(elements: readonly SvgPrimitive[]): SvgSanitizeError | null {
  const visit = (primitive: SvgPrimitive, parentMatrix: Matrix): SvgSanitizeError | null => {
    const transform = primitive.style?.transform;
    const localMatrix = transform ? ([...transform] as Matrix) : null;
    if (localMatrix && !isFiniteMatrix(localMatrix)) {
      return fail("invalidAttribute", "transform");
    }
    const matrix = localMatrix ? multiplyMatrix(parentMatrix, localMatrix) : parentMatrix;
    if (!isFiniteMatrix(matrix)) return fail("invalidAttribute", "transform");
    if (primitive.type === "group") {
      for (const child of primitive.children) {
        const error = visit(child, matrix);
        if (error) return error;
      }
    }
    return null;
  };
  for (const primitive of elements) {
    const error = visit(primitive, [1, 0, 0, 1, 0, 0]);
    if (error) return error;
  }
  return null;
}

function parseRootAttributes(attributes: readonly XmlAttribute[]): SvgSanitizeError | null {
  for (const attribute of attributes) {
    if (attribute.name === "xmlns" || attribute.name.startsWith("xmlns:")) continue;
    if (
      attribute.name === "viewBox" ||
      attribute.name === "width" ||
      attribute.name === "height" ||
      attribute.name === "version" ||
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
    if (attribute.name.includes(":"))
      return fail("namespaceForbidden", attribute.name.slice(0, 40));
    return fail("unsupportedAttribute", attribute.name.slice(0, 40));
  }
  return null;
}

function walkDocument(root: XmlElement): SvgSanitizeResult {
  const namespaces = namespaceMap(root.attributes);
  const resolved = checkSvgNamespaces(root.name, namespaces);
  if (!resolved.ok) return resolved;
  if (resolved.local !== "svg") {
    const forbidden = forbiddenElementCode(resolved.local.toLowerCase());
    if (forbidden) return fail(forbidden, resolved.local.slice(0, 40));
    return fail("noRootSvg");
  }
  const rootAttrError = parseRootAttributes(root.attributes);
  if (rootAttrError) return rootAttrError;
  const version = geometryAttribute(root.attributes, "version");
  if (version !== undefined && version.trim() !== "1.1" && version.trim() !== "1.0") {
    return fail("unsupportedAttribute", "version");
  }
  const aspect = geometryAttribute(root.attributes, "preserveAspectRatio");
  if (aspect !== undefined && aspect.trim().toLowerCase() !== "none") {
    return fail("unsupportedAttribute", "preserveAspectRatio");
  }
  const viewBox = rootViewBox(root.attributes);
  if (!viewBox.ok) return viewBox;
  const rootStyleAttrs: XmlAttribute[] = [];
  let transformValue: string | undefined;
  for (const attribute of root.attributes) {
    if (attribute.name === "style" || PRESENTATION_ATTRIBUTES.has(attribute.name)) {
      rootStyleAttrs.push(attribute);
    } else if (attribute.name === "transform") {
      transformValue = attribute.value;
    }
  }
  const parsedRootStyle = parseStyleAttributes(rootStyleAttrs);
  if (!parsedRootStyle.ok) return parsedRootStyle;
  let rootMatrix: Matrix | null = null;
  if (transformValue !== undefined) {
    const parsedTransform = parseTransformList(transformValue);
    if (!parsedTransform.ok) return parsedTransform;
    rootMatrix = parsedTransform.matrix;
  }
  const forbidden = scanForbiddenTree(root);
  if (forbidden) return forbidden;
  const ctx: WalkContext = { elements: 0, pathPoints: 0, usedIds: new Set() };
  const children = buildChildren(root.children, namespaces, 1, ctx);
  if (!children.ok) return children;
  for (const primitive of children.primitives) {
    const mergeError = mergeRootStyle(parsedRootStyle.style, rootMatrix, primitive);
    if (mergeError) return mergeError;
  }
  const transformOverflow = validateAccumulatedTransforms(children.primitives);
  if (transformOverflow) return transformOverflow;
  if (!children.primitives.length) return fail("emptyArtwork");
  const measured = measureSvgElements(children.primitives);
  const artwork: SvgArtwork = {
    version: 1,
    viewBox: viewBox.viewBox,
    elements: children.primitives,
    elementCount: measured.elementCount,
    pathPointCount: measured.pathPointCount,
    maxDepth: measured.maxDepth,
  };
  let canonicalBytes: number;
  try {
    canonicalBytes = new TextEncoder().encode(canonicalJson(artwork)).byteLength;
  } catch {
    return fail("malformedXml");
  }
  if (canonicalBytes > SVG_MAX_BYTES) return fail("canonicalTooLarge");
  const codes = validateSvgArtwork(artwork);
  if (codes.length) return fail(codes[0]);
  return { ok: true, artwork };
}

/** Sanitizes UTF-8 SVG text. Raw size is checked before parsing. */
export function sanitizeSvgText(source: string): SvgSanitizeResult {
  if (typeof source !== "string") return fail("malformedXml");
  const bytes = new TextEncoder().encode(source).byteLength;
  if (bytes > SVG_MAX_BYTES) return fail("tooLarge");
  const parsed = parseStrictXml(source);
  if (!parsed.ok) return parsed;
  return walkDocument(parsed.root);
}

/** Sanitizes raw `.svg` bytes with strict UTF-8 decoding and size guard. */
export function sanitizeSvgBytes(bytes: Uint8Array): SvgSanitizeResult {
  if (bytes.byteLength > SVG_MAX_BYTES) return fail("tooLarge");
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return fail("invalidEncoding");
  }
  return sanitizeSvgText(text);
}

/** Exposed for tests: deterministic normalized unique ID assignment. */
export function normalizeSvgArtworkId(raw: string, used: Set<string>): string | undefined {
  return normalizeSvgId(raw, used);
}
