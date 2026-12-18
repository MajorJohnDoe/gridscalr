import { primitiveToPath } from "./svgGeometry";
import {
  SHAPE_GEOMETRY,
  IGNORED_ELEMENTS,
  fail,
  forbiddenElementCode,
  namespaceMap,
  checkSvgNamespaces,
  scanIgnored,
  normalizeSvgId,
  parseElementStyle,
  checkAttributeNames,
  scanIgnoredAttributes,
  isIgnoredEditorElement,
  localName,
  type SvgSanitizeError,
} from "./svgSanitizeRules";
import type { XmlAttribute } from "./svgXml";
import { parseClipPathValue, transformPathCommands, pathCommandsWithinBounds } from "./svgClip";
import { SVG_MAX_DEPTH, SVG_MAX_ELEMENTS, type SvgClipDefinition } from "./svgArtwork";
import { buildShape, geometryAttribute } from "./svgSanitizeShapes";
import { IDENTITY_MATRIX, isFiniteMatrix, multiplyMatrix, type Matrix } from "./svgTransform";
import type { XmlElement, XmlNode } from "./svgXml";

/**
 * Strict `<defs>`/`<clipPath>` sanitizer walker (ADR 0020, schema 32). Runs
 * only after the global forbidden-content scan, validates local clip grammar
 * and units, detects duplicate/cyclic/nested references, enforces budgets
 * across clip definitions and flattens clip shapes into ordered normalized
 * clip definitions with document-order IDs and retained clip-rule.
 */

export interface ClipWalkState {
  elements: number;
  pathPoints: number;
  usedIds: Set<string>;
}

const CLIP_PATH_GEOMETRY: ReadonlySet<string> = new Set(["clipPathUnits"]);

interface ClipNodeInfo {
  node: XmlElement;
  namespaces: Map<string, string>;
  rawId: string;
  matrix: Matrix;
  clipRule: "nonzero" | "evenodd";
  clipPathRef?: string;
}

type ClipRule = "nonzero" | "evenodd";

function clipRefFromAttributes(attributes: readonly XmlAttribute[]): string | undefined {
  for (const attribute of attributes) {
    if (attribute.name === "clip-path") {
      const parsed = parseClipPathValue(attribute.value);
      if (parsed.ok && parsed.id) return parsed.id;
    } else if (attribute.name === "style") {
      for (const raw of attribute.value.split(";")) {
        const declaration = raw.trim();
        const colon = declaration.indexOf(":");
        if (colon <= 0) continue;
        if (declaration.slice(0, colon).trim().toLowerCase() !== "clip-path") continue;
        const parsed = parseClipPathValue(declaration.slice(colon + 1));
        if (parsed.ok && parsed.id) return parsed.id;
      }
    }
  }
  return undefined;
}

function collectEdges(node: XmlElement, source: string, edges: Map<string, Set<string>>): void {
  const ref = clipRefFromAttributes(node.attributes);
  if (ref) {
    const set = edges.get(source) ?? new Set<string>();
    set.add(ref);
    edges.set(source, set);
  }
  for (const child of node.children) {
    if (child.kind === "element") collectEdges(child, source, edges);
  }
}

function hasClipCycle(
  nodes: ReadonlyMap<string, ClipNodeInfo>,
  edges: Map<string, Set<string>>,
): boolean {
  const state = new Map<string, "visiting" | "done">();
  const targetsOf = (id: string): string[] =>
    [...(edges.get(id) ?? [])].filter((target) => nodes.has(target));
  for (const start of nodes.keys()) {
    if (state.has(start)) continue;
    const stack: Array<{ id: string; targets: string[]; index: number }> = [
      { id: start, targets: targetsOf(start), index: 0 },
    ];
    state.set(start, "visiting");
    while (stack.length) {
      const frame = stack[stack.length - 1];
      if (frame.index >= frame.targets.length) {
        state.set(frame.id, "done");
        stack.pop();
        continue;
      }
      const target = frame.targets[frame.index];
      frame.index += 1;
      const current = state.get(target);
      if (current === "visiting") return true;
      if (current === "done") continue;
      state.set(target, "visiting");
      stack.push({ id: target, targets: targetsOf(target), index: 0 });
    }
  }
  return false;
}

export function collectSvgClips(
  root: XmlElement,
  namespaces: ReadonlyMap<string, string>,
  inheritedClipRule: ClipRule | undefined,
  ctx: ClipWalkState,
):
  | { ok: true; clips: SvgClipDefinition[]; rawToNormalized: Map<string, string> }
  | SvgSanitizeError {
  const nodes: ClipNodeInfo[] = [];
  const byRawId = new Map<string, ClipNodeInfo>();

  const gatherDefs = (
    defs: XmlElement,
    defsNamespaces: ReadonlyMap<string, string>,
  ): SvgSanitizeError | null => {
    const defsAttrError = scanIgnoredAttributes(defs.attributes, false);
    if (defsAttrError) return defsAttrError;
    for (const child of defs.children) {
      if (child.kind === "text") {
        if (child.value.trim()) return fail("unsupportedElement", "defs");
        continue;
      }
      const childNamespaces = namespaceMap(child.attributes, defsNamespaces);
      if (isIgnoredEditorElement(child.name, childNamespaces)) {
        const ignored = scanIgnored(child);
        if (ignored) return ignored;
        continue;
      }
      const parts = localName(child.name);
      const childLocal = parts?.local ?? child.name;
      if (childLocal !== "clipPath") return fail("unsupportedElement", "defs");
      const resolved = checkSvgNamespaces(child.name, childNamespaces);
      if (!resolved.ok) return resolved;
      if (resolved.local !== "clipPath") return fail("unsupportedElement", "defs");
      const attributes = child.attributes;
      const units = geometryAttribute(attributes, "clipPathUnits");
      if (units !== undefined && units.trim() !== "userSpaceOnUse") {
        return fail("unsupportedClipPathUnits", units.trim().slice(0, 32));
      }
      const rawIdAttr = geometryAttribute(attributes, "id");
      const rawId = rawIdAttr?.trim() ?? "";
      if (!rawId) return fail("invalidAttribute", "id");
      if (byRawId.has(rawId)) return fail("duplicateClipPathId", rawId.slice(0, 64));
      const attrError = checkAttributeNames(attributes, CLIP_PATH_GEOMETRY, childNamespaces);
      if (attrError) return attrError;
      const parsed = parseElementStyle(attributes);
      if (!parsed.ok) return parsed;
      const rule = parsed.clipRule ?? inheritedClipRule ?? "nonzero";
      const matrix = parsed.matrix ?? IDENTITY_MATRIX;
      if (!isFiniteMatrix(matrix)) return fail("invalidAttribute", "transform");
      if (ctx.elements + nodes.length >= SVG_MAX_ELEMENTS) return fail("elementLimit");
      const info: ClipNodeInfo = {
        node: child,
        namespaces: childNamespaces,
        rawId,
        matrix,
        clipRule: rule,
        ...(parsed.clipPath !== undefined ? { clipPathRef: parsed.clipPath } : {}),
      };
      nodes.push(info);
      byRawId.set(rawId, info);
    }
    return null;
  };

  const walkContent = (
    children: readonly XmlNode[],
    currentNamespaces: ReadonlyMap<string, string>,
  ): SvgSanitizeError | null => {
    for (const child of children) {
      if (child.kind !== "element") continue;
      const childNamespaces = namespaceMap(child.attributes, currentNamespaces);
      if (isIgnoredEditorElement(child.name, childNamespaces)) continue;
      const resolved = checkSvgNamespaces(child.name, childNamespaces);
      if (!resolved.ok) return resolved;
      const lower = resolved.local.toLowerCase();
      if (IGNORED_ELEMENTS.has(lower)) continue;
      if (resolved.local === "defs") {
        const error = gatherDefs(child, childNamespaces);
        if (error) return error;
      } else if (resolved.local === "g") {
        const error = walkContent(child.children, childNamespaces);
        if (error) return error;
      }
    }
    return null;
  };

  const gatherError = walkContent(root.children, namespaces);
  if (gatherError) return gatherError;
  if (ctx.elements + nodes.length > SVG_MAX_ELEMENTS) return fail("elementLimit");

  const edges = new Map<string, Set<string>>();
  for (const info of nodes) {
    collectEdges(info.node, info.rawId, edges);
  }
  if (hasClipCycle(byRawId, edges)) return fail("cyclicClipPath");

  const clips: SvgClipDefinition[] = [];
  const rawToNormalized = new Map<string, string>();

  for (const info of nodes) {
    ctx.elements += 1;
    if (ctx.elements > SVG_MAX_ELEMENTS) return fail("elementLimit");
    if (info.clipPathRef !== undefined) {
      if (!byRawId.has(info.clipPathRef)) {
        return fail("unknownClipPath", info.clipPathRef.slice(0, 64));
      }
      return fail("clipPathReferenceForbidden", "clip-path");
    }
    const normalizedId = normalizeSvgId(info.rawId, ctx.usedIds);
    if (!normalizedId) return fail("invalidAttribute", "id");
    rawToNormalized.set(info.rawId, normalizedId);
    const commands: ReturnType<typeof primitiveToPath> = [];
    let shapeCount = 0;
    let shapeRule: ClipRule | undefined;

    const visitChildren = (
      children: readonly XmlNode[],
      currentNamespaces: ReadonlyMap<string, string>,
      depth: number,
      parentMatrix: Matrix,
      inheritedRule: ClipRule,
    ): SvgSanitizeError | null => {
      for (const child of children) {
        if (child.kind === "text") {
          if (child.value.trim()) return fail("malformedXml", "text");
          continue;
        }
        const childNamespaces = namespaceMap(child.attributes, currentNamespaces);
        if (isIgnoredEditorElement(child.name, childNamespaces)) {
          const ignored = scanIgnored(child);
          if (ignored) return ignored;
          continue;
        }
        const resolved = checkSvgNamespaces(child.name, childNamespaces);
        if (!resolved.ok) return resolved;
        const lower = resolved.local.toLowerCase();
        const forbidden = forbiddenElementCode(lower);
        if (forbidden) return fail(forbidden, resolved.local.slice(0, 40));
        if (IGNORED_ELEMENTS.has(lower)) {
          const ignored = scanIgnored(child);
          if (ignored) return ignored;
          continue;
        }
        if (resolved.local !== "g" && !(resolved.local in SHAPE_GEOMETRY)) {
          return fail("unsupportedElement", resolved.local.slice(0, 40));
        }
        if (resolved.local !== lower) {
          return fail("unsupportedElement", resolved.local.slice(0, 40));
        }
        if (depth > SVG_MAX_DEPTH) return fail("depthLimit");
        const geometry = resolved.local === "g" ? null : SHAPE_GEOMETRY[resolved.local];
        const attrError = checkAttributeNames(child.attributes, geometry, childNamespaces);
        if (attrError) return attrError;
        const parsed = parseElementStyle(child.attributes);
        if (!parsed.ok) return parsed;
        if (parsed.clipPath !== undefined) {
          if (!byRawId.has(parsed.clipPath)) {
            return fail("unknownClipPath", parsed.clipPath.slice(0, 64));
          }
          return fail("clipPathReferenceForbidden", "clip-path");
        }
        if (parsed.displayNone) continue;
        ctx.elements += 1;
        if (ctx.elements > SVG_MAX_ELEMENTS) return fail("elementLimit");
        const rule = parsed.clipRule ?? inheritedRule;
        let nextMatrix = parentMatrix;
        if (parsed.matrix) {
          nextMatrix = multiplyMatrix(parentMatrix, parsed.matrix);
          if (!isFiniteMatrix(nextMatrix)) return fail("invalidAttribute", "transform");
        }
        if (resolved.local === "g") {
          const nested = visitChildren(
            child.children,
            childNamespaces,
            depth + 1,
            nextMatrix,
            rule,
          );
          if (nested) return nested;
          continue;
        }
        for (const nestedChild of child.children) {
          if (nestedChild.kind === "element" || nestedChild.value.trim()) {
            return fail("malformedXml", "shapeChildren");
          }
        }
        const shape = buildShape(resolved.local, child.attributes, undefined, undefined, ctx);
        if (!shape.ok) return shape;
        const transformed = transformPathCommands(primitiveToPath(shape.primitive), nextMatrix);
        if (!transformed || !pathCommandsWithinBounds(transformed)) {
          return fail("invalidAttribute", "transform");
        }
        shapeCount += 1;
        if (shapeCount > 1) return fail("multipleClipShapes", "clipPath");
        shapeRule = rule;
        for (const command of transformed) commands.push(command);
      }
      return null;
    };

    const childrenError = visitChildren(
      info.node.children,
      info.namespaces,
      1,
      info.matrix,
      info.clipRule,
    );
    if (childrenError) return childrenError;
    const clipRule = shapeRule ?? info.clipRule;
    clips.push({ id: normalizedId, clipRule, commands });
  }

  return { ok: true, clips, rawToNormalized };
}
