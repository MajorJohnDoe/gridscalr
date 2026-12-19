/**
 * Localized raw SVG error text for canvas notices and explicit export
 * failures. Structured codes map through `platformError`; raw markup never
 * appears in a message.
 */

import { t } from "../../i18n";
import { describeCommandError } from "../../io/platformError";
import type { RawSvgRasterFailure } from "./model";

export interface RawSvgExportFailure {
  name: string;
  code: string;
  detail?: string;
}

/** Localized reason for one structured render failure. */
export function rawSvgFailureReason(failure: RawSvgRasterFailure): string {
  return (
    describeCommandError({ code: failure.code, detail: failure.detail }) ??
    t("error.svgRenderFailed")
  );
}

/**
 * Explicit export failure naming the affected item count and first file plus
 * the localized renderer reason.
 */
export function rawSvgExportFailureMessage(failures: readonly RawSvgExportFailure[]): string {
  if (!failures.length) return t("error.svgRenderFailed");
  const reasons = [
    ...new Set(
      failures.map((failure) =>
        rawSvgFailureReason({ code: failure.code, detail: failure.detail ?? "" }),
      ),
    ),
  ].join(" ");
  const first = failures[0];
  return failures.length === 1
    ? t("error.svgExportFailedOne", { name: first.name, reason: reasons })
    : t("error.svgExportFailedMany", {
        count: failures.length,
        name: first.name,
        reason: reasons,
      });
}
