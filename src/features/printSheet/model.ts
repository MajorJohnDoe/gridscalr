import { t } from "../../i18n";

/** The Rust `print_sheet` handoff outcome. */
export type PrintStatus = "opened" | "no_handler" | "failed";

export interface PrintOutcome {
  status: PrintStatus;
  detail: string;
}

export interface PrintSheetRequest {
  fileName: string;
  pdfBase64: string;
}

export interface PrintOutcomeMessage {
  kind: "success" | "warning";
  message: string;
}

function isPrintStatus(value: unknown): value is PrintStatus {
  return value === "opened" || value === "no_handler" || value === "failed";
}

/** Refuses a malformed command reply rather than showing a silent success. */
export function normalizePrintOutcome(value: unknown): PrintOutcome | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as Partial<PrintOutcome>;
  if (!isPrintStatus(candidate.status)) return null;
  return {
    status: candidate.status,
    detail: typeof candidate.detail === "string" ? candidate.detail : "",
  };
}

/**
 * The app cannot control the reader's dialog, so the success copy names the one
 * setting that keeps a measured sheet physical: 100 %, never Fit to page.
 */
export function printOutcomeMessage(outcome: PrintOutcome): PrintOutcomeMessage {
  if (outcome.status === "opened") {
    return { kind: "success", message: t("print.opened") };
  }
  if (outcome.status === "no_handler") {
    return { kind: "warning", message: t("print.noHandler") };
  }
  return {
    kind: "warning",
    message: outcome.detail ? `${t("print.failed")}\n\n${outcome.detail}` : t("print.failed"),
  };
}
