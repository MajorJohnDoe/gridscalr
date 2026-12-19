import { t, type MessageKey } from "../i18n";
import { sanitizePaths } from "../model/pathText";

/**
 * Rust commands reject with `{ code, detail }`. The code picks a catalog
 * message and the detail is kept as a separate technical line.
 */
const COMMAND_ERROR_KEYS: Record<string, MessageKey> = {
  sourceOverwrite: "error.sourceOverwrite",
  sourceCopyConflict: "error.sourceCopyConflict",
  notAFile: "error.notAFile",
  createFolderFailed: "error.createFolderFailed",
  writeFailed: "error.writeFailed",
  replaceFailed: "error.replaceFailed",
  readFailed: "error.readFailed",
  fileTooLarge: "error.fileTooLarge",
  invalidPath: "error.invalidPath",
  unsafePath: "error.unsafePath",
  invalidPayload: "error.invalidPayload",
  projectConflict: "error.projectConflict",
  readBackMismatch: "error.readBackMismatch",
  backupFolderFailed: "error.backupFolderFailed",
  backupRotateFailed: "error.backupRotateFailed",
  backupReadFailed: "error.backupReadFailed",
  svgTooLarge: "error.svgTooLarge",
  svgInvalidData: "error.svgInvalidData",
  svgHashMismatch: "error.svgHashMismatch",
  svgDoctypeForbidden: "error.svgDoctypeForbidden",
  svgEntityForbidden: "error.svgEntityForbidden",
  svgScriptForbidden: "error.svgScriptForbidden",
  svgForeignObjectForbidden: "error.svgForeignObjectForbidden",
  svgExternalReference: "error.svgExternalReference",
  svgImageRejected: "error.svgImageRejected",
  svgDepthLimit: "error.svgDepthLimit",
  svgNodeLimit: "error.svgNodeLimit",
  svgComplexityLimit: "error.svgComplexityLimit",
  svgInvalidSize: "error.svgInvalidSize",
  svgInvalidColor: "error.svgInvalidColor",
  svgOutputTooLarge: "error.svgOutputTooLarge",
  svgRenderFailed: "error.svgRenderFailed",
  svgRenderTimeout: "error.svgRenderTimeout",
  rawSvgRendererUnavailable: "error.svgRendererUnavailable",
  rawSvgInvalidAsset: "error.svgAssetInvalid",
  appDataFolderFailed: "error.appDataFolderFailed",
  demoResourceFailed: "error.demoResourceFailed",
  demoFolderFailed: "error.demoFolderFailed",
  demoCopyFailed: "error.demoCopyFailed",
};

function commandErrorDetail(error: unknown): string {
  if (typeof error !== "object" || error === null) return "";
  const detail = (error as { detail?: unknown }).detail;
  return typeof detail === "string" ? detail.trim() : "";
}

/** Returns a localized message for a structured command error, or null. */
export function describeCommandError(error: unknown): string | null {
  if (typeof error !== "object" || error === null) return null;
  const code = (error as { code?: unknown }).code;
  if (typeof code !== "string") return null;
  const key = COMMAND_ERROR_KEYS[code];
  if (!key) return null;
  const headline = t(key);
  const detail = commandErrorDetail(error);
  return detail ? `${headline}\n\n${detail}` : headline;
}

/** A technical fallback for unexpected structured errors without a known code. */
export function commandErrorFallback(error: unknown): string {
  if (typeof error === "object" && error !== null) {
    const code = (error as { code?: unknown }).code;
    const detail = commandErrorDetail(error);
    if (typeof code === "string") return detail ? `${code}: ${detail}` : code;
    if (detail) return detail;
  }
  if (typeof error === "string") return error;
  return "";
}

/** One user-facing error string for command, package and ordinary failures. */
export function describeError(error: unknown): string {
  const described = describeCommandError(error);
  if (described) return described;
  const fallback = commandErrorFallback(error);
  if (fallback) return fallback;
  if (error instanceof Error) return error.message;
  return String(error);
}

/**
 * A support-facing version of a structured command error that keeps the stable
 * code but replaces absolute paths. The on-screen detail keeps the raw text
 * because it is the useful part of the troubleshooting step; only the copied
 * summary is sanitized (F-042).
 */
export function commandErrorForCopy(error: unknown): string | null {
  if (typeof error !== "object" || error === null) return null;
  const code = (error as { code?: unknown }).code;
  const detail = sanitizePaths(commandErrorDetail(error));
  if (typeof code === "string") {
    if (!code) return detail || null;
    return detail ? `${code}: ${detail}` : code;
  }
  return detail || null;
}

/** Sanitized copy text for any error the UI already rendered. */
export function errorTextForCopy(error: unknown): string {
  return sanitizePaths(describeError(error));
}
