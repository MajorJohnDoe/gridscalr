import { fail, type SvgSanitizeError } from "./svgSanitizeRules";
import { geometryAttribute } from "./svgSanitizeShapes";
import { parseSvgLength, svgLengthToPx } from "./svgUnits";
import { SVG_COORDINATE_LIMIT } from "./svgArtwork";
import type { XmlAttribute } from "./svgXml";

/** Root `<svg>` version/aspect/zoom/offset metadata validation (ADR 0020). */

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

export function validateRootMetadata(attributes: readonly XmlAttribute[]): SvgSanitizeError | null {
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
