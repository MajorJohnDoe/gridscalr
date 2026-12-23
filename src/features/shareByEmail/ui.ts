import { t } from "../../i18n";
import { el } from "../../ui/dom";
import { toast } from "../../ui/toast";
import { openDlg, v5Notice, v5Stack } from "../dialogHost";
import { attachmentSizeMb, type AttachmentChoice, type ComposeOutcome } from "./model";

/** The 20 MB guide: continue, export to disk instead, or cancel. */
export function largeAttachmentDialog(bytes: number): Promise<AttachmentChoice | null> {
  const body = v5Stack();
  body.append(v5Notice("warn", t("shareByEmail.largeMessage", { size: attachmentSizeMb(bytes) })));
  return openDlg({
    title: t("shareByEmail.largeTitle"),
    subtitle: t("shareByEmail.largeSubtitle"),
    icon: "warning",
    iconTone: "warn",
    archetype: "prompt",
    className: "large-attachment-dialog",
    body,
    actions: [
      { label: t("common.cancel"), value: "__cancel__", ghost: true },
      { label: t("shareByEmail.exportInstead"), value: "export" },
      { label: t("shareByEmail.continue"), value: "continue", primary: true },
    ],
  }).then((value) => (value === "continue" || value === "export" ? value : null));
}

/**
 * A no-client or failed launch is never silent: the dialog names the written
 * file and offers to reveal it. Reveal failures are reported too.
 */
export async function showOutcomeDialog(
  outcome: ComposeOutcome,
  reveal: (path: string) => Promise<void>,
): Promise<void> {
  const body = v5Stack();
  if (outcome.status === "no_client") {
    body.append(el("p", "d-copy", t("shareByEmail.noClientMessage", { path: outcome.path })));
  } else {
    body.append(el("p", "d-copy", t("shareByEmail.failedMessage", { path: outcome.path })));
  }
  if (outcome.detail) body.append(el("p", "d-hint", outcome.detail));
  const choice = await openDlg({
    title:
      outcome.status === "no_client"
        ? t("shareByEmail.noClientTitle")
        : t("shareByEmail.failedTitle"),
    subtitle:
      outcome.status === "no_client"
        ? t("shareByEmail.noClientSubtitle")
        : t("shareByEmail.failedSubtitle"),
    icon: "warning",
    iconTone: "warn",
    archetype: "prompt",
    className: "email-outcome-dialog",
    body,
    actions: [
      { label: t("common.close"), value: "close", ghost: true },
      { label: t("shareByEmail.reveal"), value: "reveal", primary: true },
    ],
  });
  if (choice !== "reveal") return;
  try {
    await reveal(outcome.path);
  } catch {
    toast(t("shareByEmail.revealFailed"), "warning");
  }
}
