import { parsePathData, parsePointsList } from "./svgPath";
import { parseSvgNumberAttribute } from "./svgStyle";
import type { XmlAttribute } from "./svgXml";
import { SVG_MAX_PATH_POINTS, type SvgPrimitive, type SvgStyle } from "./svgArtwork";
import { fail, type SvgSanitizeError } from "./svgSanitizeRules";

/**
 * Strict geometry attribute parsing and primitive construction for the SVG
 * allowlist sanitizer (ADR 0020).
 */

export interface ShapeWalkState {
  pathPoints: number;
}

export function geometryAttribute(
  attributes: readonly XmlAttribute[],
  name: string,
): string | undefined {
  return attributes.find((attribute) => attribute.name === name)?.value;
}

export function numberAttribute(
  attributes: readonly XmlAttribute[],
  name: string,
  options: { nonNegative?: boolean; fallback?: number; required?: boolean },
): { ok: true; value: number } | SvgSanitizeError {
  const raw = geometryAttribute(attributes, name);
  if (raw === undefined) {
    if (options.fallback !== undefined) return { ok: true, value: options.fallback };
    if (options.required === false) return { ok: true, value: 0 };
    return fail("invalidAttribute", name);
  }
  const value = parseSvgNumberAttribute(raw, { nonNegative: options.nonNegative });
  if (value === null) return fail("invalidAttribute", name);
  return { ok: true, value };
}

export function buildShape(
  local: string,
  attributes: readonly XmlAttribute[],
  style: SvgStyle | undefined,
  id: string | undefined,
  ctx: ShapeWalkState,
): { ok: true; primitive: SvgPrimitive } | SvgSanitizeError {
  const base = { ...(id ? { id } : {}), ...(style ? { style } : {}) };
  if (local === "path") {
    const d = geometryAttribute(attributes, "d");
    if (d === undefined) return fail("invalidAttribute", "d");
    const parsed = parsePathData(d, SVG_MAX_PATH_POINTS - ctx.pathPoints);
    if (!parsed.ok) return parsed;
    ctx.pathPoints += parsed.pointCount;
    if (ctx.pathPoints > SVG_MAX_PATH_POINTS) return fail("pathPointLimit");
    return { ok: true, primitive: { ...base, type: "path", commands: parsed.commands } };
  }
  if (local === "polyline" || local === "polygon") {
    const raw = geometryAttribute(attributes, "points");
    if (raw === undefined) return fail("invalidAttribute", "points");
    const parsed = parsePointsList(raw, SVG_MAX_PATH_POINTS - ctx.pathPoints);
    if (!parsed.ok) return parsed;
    ctx.pathPoints += parsed.pointCount;
    if (ctx.pathPoints > SVG_MAX_PATH_POINTS) return fail("pathPointLimit");
    return {
      ok: true,
      primitive: { ...base, type: local as "polyline" | "polygon", points: parsed.points },
    };
  }
  if (local === "rect") {
    const x = numberAttribute(attributes, "x", { fallback: 0 });
    if (!x.ok) return x;
    const y = numberAttribute(attributes, "y", { fallback: 0 });
    if (!y.ok) return y;
    const width = numberAttribute(attributes, "width", { nonNegative: true, required: true });
    if (!width.ok) return width;
    const height = numberAttribute(attributes, "height", { nonNegative: true, required: true });
    if (!height.ok) return height;
    const rxRaw = geometryAttribute(attributes, "rx");
    const ryRaw = geometryAttribute(attributes, "ry");
    const rx = rxRaw !== undefined ? parseSvgNumberAttribute(rxRaw, { nonNegative: true }) : null;
    const ry = ryRaw !== undefined ? parseSvgNumberAttribute(ryRaw, { nonNegative: true }) : null;
    if ((rxRaw !== undefined && rx === null) || (ryRaw !== undefined && ry === null)) {
      return fail("invalidAttribute", rxRaw !== undefined && rx === null ? "rx" : "ry");
    }
    return {
      ok: true,
      primitive: {
        ...base,
        type: "rect",
        x: x.value,
        y: y.value,
        width: width.value,
        height: height.value,
        ...(rx !== null ? { rx } : {}),
        ...(ry !== null ? { ry } : {}),
      },
    };
  }
  if (local === "circle") {
    const cx = numberAttribute(attributes, "cx", { fallback: 0 });
    if (!cx.ok) return cx;
    const cy = numberAttribute(attributes, "cy", { fallback: 0 });
    if (!cy.ok) return cy;
    const r = numberAttribute(attributes, "r", { nonNegative: true, required: true });
    if (!r.ok) return r;
    return {
      ok: true,
      primitive: { ...base, type: "circle", cx: cx.value, cy: cy.value, r: r.value },
    };
  }
  if (local === "ellipse") {
    const cx = numberAttribute(attributes, "cx", { fallback: 0 });
    if (!cx.ok) return cx;
    const cy = numberAttribute(attributes, "cy", { fallback: 0 });
    if (!cy.ok) return cy;
    const rx = numberAttribute(attributes, "rx", { nonNegative: true, required: true });
    if (!rx.ok) return rx;
    const ry = numberAttribute(attributes, "ry", { nonNegative: true, required: true });
    if (!ry.ok) return ry;
    return {
      ok: true,
      primitive: {
        ...base,
        type: "ellipse",
        cx: cx.value,
        cy: cy.value,
        rx: rx.value,
        ry: ry.value,
      },
    };
  }
  const x1 = numberAttribute(attributes, "x1", { fallback: 0 });
  if (!x1.ok) return x1;
  const y1 = numberAttribute(attributes, "y1", { fallback: 0 });
  if (!y1.ok) return y1;
  const x2 = numberAttribute(attributes, "x2", { fallback: 0 });
  if (!x2.ok) return x2;
  const y2 = numberAttribute(attributes, "y2", { fallback: 0 });
  if (!y2.ok) return y2;
  return {
    ok: true,
    primitive: {
      ...base,
      type: "line",
      x1: x1.value,
      y1: y1.value,
      x2: x2.value,
      y2: y2.value,
    },
  };
}
