import { t, type MessageKey } from "../../i18n";
import { el } from "../../ui/dom";
import { appendSanitizedCopy } from "../../ui/errorDetails";
import { icon } from "../../ui/icons";
import type { LengthUnit } from "../../model/types";
import { openDialog } from "./surface";
import {
  checkDialogTarget,
  targetProblem,
  type DialogTarget,
  type ResolvedTarget,
  type TargetProblem,
} from "./model";

export { openDialog } from "./surface";
export type { DialogOptions } from "./surface";

/**
 * The small shared prompts and title editing. Window construction lives in
 * `surface.ts`/`shell.ts`; stacking, focus, drag and Escape live in
 * `controller.ts` (ADR 0017).
 */

export type UnsavedChangesChoice = "save" | "discard" | "cancel";

/**
 * Retitles an open window in place. A dialog whose object changes identity while
 * it stays open (a new takeoff table that is saved) keeps one window and
 * repaints its own header rather than opening a second copy (ADR 0017 §5).
 */
export function setDialogTitle(modal: HTMLElement, title: string): void {
  const heading = modal.querySelector<HTMLElement>(".modal-titles h2, .dlg-titles h2");
  if (!heading) return;
  heading.textContent = title;
}

export function unsavedChangesDialog(message: string): Promise<UnsavedChangesChoice> {
  const body = el("div");
  body.append(el("p", "modal-message", message));
  return openDialog({
    title: t("dialogs.unsavedTitle"),
    body,
    actions: [
      { label: t("common.cancel"), value: "cancel", ghost: true },
      { label: t("dialogs.discardChanges"), value: "discard", danger: true },
      { label: t("common.save"), value: "save", primary: true },
    ],
  }).then((value) => (value === "save" || value === "discard" ? value : "cancel"));
}

/** The localized refusal shown when a destructive target changed or vanished. */
export async function revalidateTarget(target: DialogTarget): Promise<string | null> {
  const problem = await checkDialogTarget(target);
  if (!problem) return null;
  return targetRefusalText(problem, target);
}

function targetRefusalText(problem: TargetProblem, target: DialogTarget): string {
  return t(problem === "missing" ? "dialogs.target.missing" : "dialogs.target.changed", {
    kind: t(`dialogs.targetKind.${target.kind}` as MessageKey),
    name: target.name,
  });
}

/**
 * Synchronous form of `revalidateTarget` for an inline confirmation, which
 * deletes in the same task as the click. The target must resolve synchronously;
 * a Promise result means the caller should use `revalidateTarget` instead.
 */
export function revalidateTargetNow(target: ResolvedTarget): string | null {
  const problem = targetProblem(target.id, target.resolve());
  return problem ? targetRefusalText(problem, target) : null;
}

export interface ConfirmOptions {
  danger?: boolean;
  /**
   * The object the confirmation will act on. It is re-resolved by stable id at
   * confirm time, so a change behind the dialog cannot apply the action to a
   * different object.
   */
  target?: DialogTarget;
}

export function confirmDialog(
  title: string,
  message: string,
  confirmLabel = t("common.confirm"),
  options: ConfirmOptions = {},
): Promise<boolean> {
  const body = el("div");
  body.append(el("p", "modal-message", message));
  const target = options.target;
  return openDialog({
    title,
    body,
    actions: [
      { label: t("common.cancel"), value: "__cancel__", ghost: true },
      { label: confirmLabel, value: "confirm", primary: true, danger: options.danger },
    ],
    onValidate: target ? () => revalidateTarget(target) : undefined,
  }).then((value) => value === "confirm");
}

export function messageDialog(
  title: string,
  message: string,
  kind: "info" | "warning" = "info",
): Promise<void> {
  const body = el("div", "modal-message-row");
  const iconWrap = el("div", `modal-callout ${kind}`);
  iconWrap.innerHTML = icon(kind === "warning" ? "warning" : "info", 20);
  const text = el("div", "modal-message-text");
  for (const paragraph of message.split(/\n{2,}/)) {
    text.append(el("p", "modal-message", paragraph));
  }
  body.append(iconWrap, text);
  // Absolute paths stay on screen because they help troubleshooting, but the
  // copy action writes a sanitized version (F-042).
  appendSanitizedCopy(body, message);
  return openDialog({
    title,
    body,
    actions: [{ label: t("common.ok"), value: "ok", primary: true }],
  }).then(() => undefined);
}

export function textDialog(
  title: string,
  subtitle: string,
  initial = "",
  placeholder = "",
  multiline = false,
): Promise<string | null> {
  const body = el("div", "form-stack");
  const field = el("label", "field");
  field.append(el("span", "field-label", t("dialogs.textLabel")));
  const input = multiline ? el("textarea", "input textarea") : el("input", "input");
  if (!multiline) (input as HTMLInputElement).type = "text";
  input.value = initial;
  input.placeholder = placeholder;
  field.append(input);
  body.append(field);
  return openDialog({
    title,
    subtitle,
    body,
    actions: [
      { label: t("common.cancel"), value: "__cancel__", ghost: true },
      { label: t("common.apply"), value: "apply", primary: true },
    ],
    onValidate: () => (input.value.trim() ? null : t("dialogs.textRequired")),
  }).then((value) => (value === "apply" ? input.value.trim() : null));
}

export function depthDialog(unit: LengthUnit, initial = 1): Promise<number | null> {
  const body = el("div", "form-stack");
  body.append(el("p", "modal-message", t("dialogs.depth.message")));
  const field = el("label", "field");
  field.append(el("span", "field-label", t("dialogs.depth.label")));
  const wrap = el("div", "input-row");
  const input = el("input", "input");
  input.type = "number";
  input.min = "0.001";
  input.step = "0.01";
  input.value = String(initial);
  input.setAttribute("aria-label", t("dialogs.depth.aria"));
  wrap.append(input, el("span", "context-unit", unit));
  field.append(wrap);
  body.append(field);
  return openDialog({
    title: t("dialogs.depth.title"),
    body,
    actions: [
      { label: t("common.cancel"), value: "__cancel__", ghost: true },
      { label: t("common.apply"), value: "apply", primary: true },
    ],
    onValidate: () => {
      const value = Number(input.value);
      return Number.isFinite(value) && value > 0 ? null : t("dialogs.depth.invalid");
    },
  }).then((value) => (value === "apply" ? Number(input.value) : null));
}

export function passwordDialog(filename: string): Promise<string | null> {
  const body = el("div", "form-stack");
  body.append(el("p", "modal-message", t("dialogs.password.message", { filename })));
  const field = el("label", "field");
  field.append(el("span", "field-label", t("dialogs.password.label")));
  const input = el("input", "input");
  input.type = "password";
  input.autocomplete = "off";
  field.append(input);
  body.append(field);
  return openDialog({
    title: t("dialogs.password.title"),
    body,
    actions: [
      { label: t("common.cancel"), value: "__cancel__", ghost: true },
      { label: t("common.unlock"), value: "unlock", primary: true },
    ],
    onValidate: () => (input.value ? null : t("dialogs.password.invalid")),
  }).then((value) => (value === "unlock" ? input.value : null));
}
