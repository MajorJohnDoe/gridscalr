import { t } from "../i18n";
import { copyPlainText } from "../io/clipboardText";
import { openDlg, v5Button, v5Check, v5Input, v5Stack } from "../features/dialogHost";
import { el } from "./dom";
import { icon } from "./icons";
import { toast } from "./toast";

export const ISSUE_URL =
  "https://github.com/MajorJohnDoe/gridscalr/issues/new?template=bug_report.yml";

export async function copyDiagnostics(diagnostics: () => string): Promise<boolean> {
  const copied = await copyPlainText(diagnostics());
  toast(
    copied ? t("diagnostics.copied") : t("diagnostics.copyFailed"),
    copied ? "success" : "warning",
  );
  return copied;
}

/**
 * Support path without network access: the diagnostics text and the issue
 * tracker link are selectable and copyable, so a user can attach both to a new
 * GitHub issue. Refresh regenerates the read-only diagnostics; the attach
 * checkbox decides whether copying the issue link also copies that text.
 */
export function reportProblemDialog(diagnostics: () => string): void {
  const body = v5Stack("report-problem-body");
  body.append(el("p", "d-copy", t("diagnostics.note")));

  const card = el("div", "d-card");
  const head = el("div", "d-card-head");
  const title = el("span", "d-grow", t("diagnostics.diagnosticsLabel"));
  const refresh = v5Button(t("diagnostics.update"), "is-small is-ghost", () => {
    pre.textContent = diagnostics();
    toast(t("diagnostics.updated"), "success");
  });
  refresh.insertAdjacentHTML("afterbegin", icon("refresh", 14));
  const copy = v5Button(t("diagnostics.copy"), "is-small is-outline", () => {
    void copyDiagnostics(() => pre.textContent ?? "");
  });
  copy.insertAdjacentHTML("afterbegin", icon("copy", 14));
  const actions = el("div", "d-row-actions");
  actions.append(refresh, copy);
  head.append(title, actions);
  const pre = el("pre", "d-codeblock diagnostics-text");
  pre.tabIndex = 0;
  pre.textContent = diagnostics();
  card.append(head, pre);
  body.append(card);

  const link = v5Input("text", ISSUE_URL, { ariaLabel: t("diagnostics.issueLabel") });
  link.readOnly = true;
  link.classList.add("diagnostics-link");
  const copyLink = v5Button(t("diagnostics.copyLink"), "is-outline", () => {
    const text = attach.input.checked ? `${ISSUE_URL}\n\n${pre.textContent ?? ""}` : ISSUE_URL;
    void copyPlainText(text).then((copied) => {
      toast(
        copied ? t("diagnostics.linkCopied") : t("diagnostics.linkCopyFailed"),
        copied ? "success" : "warning",
      );
    });
  });
  copyLink.insertAdjacentHTML("afterbegin", icon("external", 14));
  const linkRow = el("div", "d-input-row diagnostics-issue-row");
  linkRow.append(link, copyLink);
  const issueField = el("div", "d-field diagnostics-issue-field");
  issueField.append(el("span", "d-label", t("diagnostics.issue")), linkRow);
  body.append(issueField);

  const attach = v5Check(t("diagnostics.attach"), true, () => undefined, {
    help: t("diagnostics.attachNote"),
    className: "diagnostics-attach",
  });
  body.append(attach.element);

  void openDlg({
    title: t("diagnostics.title"),
    subtitle: t("diagnostics.subtitle"),
    icon: "activity",
    archetype: "standard",
    className: "report-problem-dialog",
    body,
    actions: [{ label: t("common.close"), value: "close" }],
  });
}
