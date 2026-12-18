import { canonicalJson } from "./assets";
import {
  PRESENTATION_ATTRIBUTES,
  parseStyleAttributes,
  resolveCurrentColor,
  type SvgColorContext,
} from "./svgStyle";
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
  isIgnoredEditorElement,
  isIgnorableDefs,
  parseRootAttributes,
  type SvgSanitizeError,
} from "./svgSanitizeRules";
import {
  SVG_COORDINATE_LIMIT,
  SVG_MAX_BYTES,
  SVG_MAX_DEPTH,
  SVG_MAX_ELEMENTS,
  measureSvgElements,
  type SvgArtwork,
  type SvgPrimitive,
  type SvgStyle,
} from "./svgArtwork";
import { validateSvgArtwork } from "./svgArtworkValidation";
import { buildShape, geometryAttribute } from "./svgSanitizeShapes";
import { parseSvgLength, parseSvgRootViewBox, svgLengthToPx } from "./svgUnits";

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
  inheritedColor: SvgColorContext | undefined,
): { ok: true; primitive: SvgPrimitive | null } | SvgSanitizeError {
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
  const geometry = resolved.local === "g" ? null : SHAPE_GEOMETRY[resolved.local];
  const attrError = checkAttributeNames(node.attributes, geometry, namespaces);
  if (attrError) return attrError;
  const parsedStyle = parseElementStyle(node.attributes);
  if (!parsedStyle.ok) return parsedStyle;
  if (parsedStyle.displayNone) return { ok: true, primitive: null };
  ctx.elements += 1;
  if (ctx.elements > SVG_MAX_ELEMENTS) return fail("elementLimit");
  const id = parsedStyle.id !== undefined ? normalizeSvgId(parsedStyle.id, ctx.usedIds) : undefined;
  const color = parsedStyle.color ?? inheritedColor;
  const style = styleWithTransform(
    resolveCurrentColor(parsedStyle.style, color),
    parsedStyle.matrix,
  );
  if (resolved.local === "g") {
    const children = buildChildren(node.children, namespaces, depth + 1, ctx, color);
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
  inheritedColor: SvgColorContext | undefined,
): { ok: true; primitives: SvgPrimitive[] } | SvgSanitizeError {
  const primitives: SvgPrimitive[] = [];
  for (const child of children) {
    if (child.kind === "text") {
      if (child.value.trim()) return fail("malformedXml", "text");
      continue;
    }
    const childNamespaces = namespaceMap(child.attributes, namespaces);
    if (isIgnoredEditorElement(child.name, childNamespaces)) {
      const ignored = scanIgnored(child);
      if (ignored) return ignored;
      continue;
    }
    const resolved = checkSvgNamespaces(child.name, childNamespaces);
    if (!resolved.ok) return resolved;
    const lower = resolved.local.toLowerCase();
    if (IGNORED_ELEMENTS.has(lower)) {
      const ignored = scanIgnored(child);
      if (ignored) return ignored;
      continue;
    }
    if (resolved.local === "defs" && isIgnorableDefs(child, childNamespaces)) {
      const ignored = scanIgnored(child);
      if (ignored) return ignored;
      continue;
    }
    const built = buildElement(child, childNamespaces, depth, ctx, inheritedColor);
    if (!built.ok) return built;
    if (built.primitive) primitives.push(built.primitive);
  }
  return { ok: true, primitives };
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

const ROOT_VERSIONS: ReadonlySet<string> = new Set(["1", "1.0", "1.1", "1.2"]);

function validateRootOffset(
  attributes: readonly XmlAttribute[],
  name: string,
): SvgSanitizeError | null {
  const raw = geometryAttribute(attributes, name);
  if (raw === undefined) return null;
  const parsed = parseSvgLength(raw);
  if (!parsed) return fail("invalidAttribute", name);
  const px = parsed.unit === "percent" ? parsed.value : svgLengthToPx(parsed);
  if (px === null || !Number.isFinite(px) || Math.abs(px) > SVG_COORDINATE_LIMIT) {
    return fail("invalidAttribute", name);
  }
  return null;
}

function validateRootMetadata(attributes: readonly XmlAttribute[]): SvgSanitizeError | null {
  const version = geometryAttribute(attributes, "version");
  if (version !== undefined && !ROOT_VERSIONS.has(version.trim())) {
    return fail("unsupportedAttribute", "version");
  }
  const aspect = geometryAttribute(attributes, "preserveAspectRatio");
  if (aspect !== undefined) {
    const normalized = aspect.trim().replace(/\s+/g, " ").toLowerCase();
    if (normalized !== "none" && normalized !== "xmidymid meet") {
      return fail("unsupportedAttribute", "preserveAspectRatio");
    }
  }
  const zoomAndPan = geometryAttribute(attributes, "zoomAndPan");
  if (zoomAndPan !== undefined) {
    const normalized = zoomAndPan.trim().toLowerCase();
    if (normalized !== "magnify" && normalized !== "disable") {
      return fail("invalidAttribute", "zoomAndPan");
    }
  }
  for (const offset of ["x", "y"]) {
    const error = validateRootOffset(attributes, offset);
    if (error) return error;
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
  const rootAttrError = parseRootAttributes(root.attributes, namespaces);
  if (rootAttrError) return rootAttrError;
  const metadataError = validateRootMetadata(root.attributes);
  if (metadataError) return metadataError;
  const viewBox = parseSvgRootViewBox(root.attributes);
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
  const rootStyle = resolveCurrentColor(parsedRootStyle.style, parsedRootStyle.color);
  let rootMatrix: Matrix | null = null;
  if (transformValue !== undefined) {
    const parsedTransform = parseTransformList(transformValue);
    if (!parsedTransform.ok) return parsedTransform;
    rootMatrix = parsedTransform.matrix;
  }
  const forbidden = scanForbiddenTree(root);
  if (forbidden) return forbidden;
  if (parsedRootStyle.displayNone) return fail("emptyArtwork");
  const ctx: WalkContext = { elements: 0, pathPoints: 0, usedIds: new Set() };
  const children = buildChildren(root.children, namespaces, 1, ctx, parsedRootStyle.color);
  if (!children.ok) return children;
  for (const primitive of children.primitives) {
    const mergeError = mergeRootStyle(rootStyle, rootMatrix, primitive);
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
