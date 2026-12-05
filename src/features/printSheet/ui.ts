import { t } from "../../i18n";
import { messageDialog } from "../../ui/dialogs";
import { toast } from "../../ui/toast";
import { printOutcomeMessage, type PrintOutcome } from "./model";

/**
 * A successful handoff is a toast; a missing reader or a failed launch is a
 * warning dialog, so a failed print is never silent.
 */
export function showPrintOutcome(outcome: PrintOutcome): void {
  const copy = printOutcomeMessage(outcome);
  if (copy.kind === "success") {
    toast(copy.message, "success");
    return;
  }
  void messageDialog(t("print.failedTitle"), copy.message, "warning");
}
