import { t } from "../../i18n";
import { rawSvgFailureReason } from "../rawSvgRaster";

/**
 * Localized specific SVG import rejection reasons (ADR 0020). Codes come from
 * the pure sanitizer/intake and are mapped here to en/sv catalog keys.
 */

type RejectionKey = Parameters<typeof t>[0];

function errorKey(code: string): RejectionKey {
  switch (code) {
    case "projectRequired":
      return "toolChest.projectRequired";
    case "viewOnly":
      return "viewOnly.disabled";
    case "noSets":
      return "toolChest.noSets";
    case "invalidArtwork":
      return "toolChest.svg.rejectedInvalidArtwork";
    case "unsupportedFile":
      return "toolChest.svg.rejectedUnsupported";
    case "tooLarge":
      return "toolChest.svg.rejectedTooLarge";
    case "readFailed":
      return "toolChest.svg.rejectedRead";
    case "invalidEncoding":
      return "toolChest.svg.rejectedEncoding";
    case "malformedXml":
      return "toolChest.svg.rejectedMalformed";
    case "doctypeForbidden":
      return "toolChest.svg.rejectedDoctype";
    case "entityForbidden":
      return "toolChest.svg.rejectedEntity";
    case "processingInstructionForbidden":
      return "toolChest.svg.rejectedProcessingInstruction";
    case "cdataForbidden":
      return "toolChest.svg.rejectedCdata";
    case "scriptForbidden":
      return "toolChest.svg.rejectedScript";
    case "eventAttributeForbidden":
      return "toolChest.svg.rejectedEventAttribute";
    case "foreignObjectForbidden":
      return "toolChest.svg.rejectedForeignObject";
    case "externalReferenceForbidden":
      return "toolChest.svg.rejectedExternalReference";
    case "imageForbidden":
      return "toolChest.svg.rejectedImage";
    case "cssUrlForbidden":
      return "toolChest.svg.rejectedCssUrl";
    case "cssImportForbidden":
      return "toolChest.svg.rejectedCssImport";
    case "cssForbidden":
      return "toolChest.svg.rejectedCss";
    case "styleElementForbidden":
      return "toolChest.svg.rejectedStyleElement";
    case "fontForbidden":
      return "toolChest.svg.rejectedFont";
    case "animationForbidden":
      return "toolChest.svg.rejectedAnimation";
    case "textForbidden":
      return "toolChest.svg.rejectedText";
    case "gradientForbidden":
      return "toolChest.svg.rejectedGradient";
    case "filterForbidden":
      return "toolChest.svg.rejectedFilter";
    case "maskForbidden":
      return "toolChest.svg.rejectedMask";
    case "clipPathOutsideDefs":
      return "toolChest.svg.rejectedClipPathOutsideDefs";
    case "duplicateClipPathId":
      return "toolChest.svg.rejectedDuplicateClip";
    case "unsupportedClipPathUnits":
      return "toolChest.svg.rejectedClipUnits";
    case "invalidClipPath":
      return "toolChest.svg.rejectedClip";
    case "unknownClipPath":
      return "toolChest.svg.rejectedUnknownClip";
    case "cyclicClipPath":
      return "toolChest.svg.rejectedCyclicClip";
    case "clipPathReferenceForbidden":
      return "toolChest.svg.rejectedNestedClip";
    case "multipleClipShapes":
      return "toolChest.svg.rejectedMultipleClipShapes";
    case "unsupportedElement":
      return "toolChest.svg.rejectedElement";
    case "unsupportedAttribute":
      return "toolChest.svg.rejectedAttribute";
    case "unsupportedStyleProperty":
      return "toolChest.svg.rejectedStyleProperty";
    case "unsupportedPathCommand":
      return "toolChest.svg.rejectedPathCommand";
    case "unsupportedTransform":
      return "toolChest.svg.rejectedTransform";
    case "invalidAttribute":
      return "toolChest.svg.rejectedInvalidAttribute";
    case "invalidPaint":
      return "toolChest.svg.rejectedPaint";
    case "invalidPath":
      return "toolChest.svg.rejectedPath";
    case "invalidPoints":
      return "toolChest.svg.rejectedPoints";
    case "invalidViewBox":
      return "toolChest.svg.rejectedViewBox";
    case "elementLimit":
      return "toolChest.svg.rejectedElements";
    case "depthLimit":
      return "toolChest.svg.rejectedDepth";
    case "pathPointLimit":
      return "toolChest.svg.rejectedPathPoints";
    case "canonicalTooLarge":
      return "toolChest.svg.rejectedCanonicalTooLarge";
    case "emptyArtwork":
      return "toolChest.svg.rejectedEmpty";
    case "noRootSvg":
      return "toolChest.svg.rejectedNoRoot";
    case "namespaceForbidden":
      return "toolChest.svg.rejectedNamespace";
    default:
      return "toolChest.svg.rejectedGeneric";
  }
}

/** Localized specific rejection reason for one sanitizer/intake code. */
export function svgRejectionMessage(code: string, detail?: string): string {
  return t(errorKey(code), { name: detail ?? "" });
}

/**
 * Localized reason for an explicit raw SVG fallback intake failure. Native
 * renderer/inspection codes map through the Phase 2 `error.svg*` catalog;
 * unsupported/oversize/read/write codes reuse the SVG intake messages.
 */
export function rawSvgRejectionMessage(code: string, detail?: string): string {
  if (code === "rawSvgInvalidData")
    return rawSvgFailureReason({ code: "svgInvalidData", detail: "" });
  if (code === "rawSvgTooLarge") return rawSvgFailureReason({ code: "svgTooLarge", detail: "" });
  if (code === "invalidRawSvgSize")
    return rawSvgFailureReason({ code: "svgInvalidSize", detail: "" });
  if (code.startsWith("svg") || code.startsWith("rawSvg")) {
    return rawSvgFailureReason({ code, detail: detail ?? "" });
  }
  return svgRejectionMessage(code, detail);
}
