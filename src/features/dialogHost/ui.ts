import { t, type MessageKey } from "../../i18n";
import { el } from "../../ui/dom";
import { appendSanitizedCopy } from "../../ui/errorDetails";
import type { LengthUnit } from "../../model/types";
import { openDlg } from "./surface";
import { v5Field, v5Input, v5Stack, v5Textarea } from "./v5Controls";
import { v5Notice } from "./v5Choices";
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

function copyParagraphs(message: string): HTMLElement {
  const wrap = v5Stack();
  for (const paragraph of message.split(/\n{2,}/)) {
    wrap.append(el("p", "d-copy", paragraph));
  }
  return wrap;
}

export function unsavedChangesDialog(
  message: string,
  subtitle = "",
): Promise<UnsavedChangesChoice> {
  const body = v5Stack();
  body.append(copyParagraphs(message), v5Notice("warn", t("dialogs.unsavedRecoveryNote")));
  return openDlg({
    title: t("dialogs.unsavedTitle"),
    subtitle: subtitle || undefined,
    icon: "save",
    iconTone: "warn",
    archetype: "prompt",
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
  /** Localized header subtitle naming the object and its home/parent. */
  subtitle?: string;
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
  const body = v5Stack();
  body.append(copyParagraphs(message));
  const target = options.target;
  return openDlg({
    title,
    subtitle: options.subtitle,
    icon: options.danger ? "warning" : "info",
    iconTone: options.danger ? "danger" : undefined,
    archetype: "prompt",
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
  const body = v5Stack();
  const paragraphs = copyParagraphs(message);
  if (kind === "warning") body.append(v5Notice("warn", paragraphs));
  else body.append(paragraphs);
  // Absolute paths stay on screen because they help troubleshooting, but the
  // copy action writes a sanitized version (F-042).
  appendSanitizedCopy(body, message);
  return openDlg({
    title,
    icon: kind === "warning" ? "warning" : "info",
    iconTone: kind === "warning" ? "warn" : undefined,
    archetype: "prompt",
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
  const body = v5Stack();
  const input = multiline
    ? v5Textarea(initial, {
        ariaLabel: t("dialogs.textLabel"),
        placeholder: placeholder || undefined,
      })
    : v5Input("text", initial, {
        ariaLabel: t("dialogs.textLabel"),
        placeholder: placeholder || undefined,
      });
  body.append(v5Field(t("dialogs.textLabel"), input, { className: "dialogs-text-field" }));
  return openDlg({
    title,
    subtitle,
    archetype: "form",
    body,
    actions: [
      { label: t("common.cancel"), value: "__cancel__", ghost: true },
      { label: t("common.apply"), value: "apply", primary: true },
    ],
    onValidate: () => (input.value.trim() ? null : t("dialogs.textRequired")),
  }).then((value) => (value === "apply" ? input.value.trim() : null));
}

export function depthDialog(unit: LengthUnit, initial = 1): Promise<number | null> {
  const body = v5Stack();
  body.append(el("p", "d-copy", t("dialogs.depth.message")));
  const field = el("label", "d-field");
  field.append(el("span", "d-label", t("dialogs.depth.label")));
  const wrap = el("div", "d-input-row");
  const input = v5Input("number", String(initial), {
    min: "0.001",
    step: "0.01",
    ariaLabel: t("dialogs.depth.aria"),
  });
  wrap.append(input, el("span", "d-copy d-input-unit", unit));
  field.append(wrap);
  body.append(field);
  return openDlg({
    title: t("dialogs.depth.title"),
    subtitle: t("dialogs.depth.subtitle"),
    archetype: "form",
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
  const body = v5Stack();
  body.append(el("p", "d-copy", t("dialogs.password.message", { filename })));
  const input = el("input", "d-input");
  input.type = "password";
  input.autocomplete = "off";
  body.append(v5Field(t("dialogs.password.label"), input));
  return openDlg({
    title: t("dialogs.password.title"),
    subtitle: t("dialogs.password.subtitle", { filename }),
    archetype: "form",
    body,
    actions: [
      { label: t("common.cancel"), value: "__cancel__", ghost: true },
      { label: t("common.unlock"), value: "unlock", primary: true },
    ],
    onValidate: () => (input.value ? null : t("dialogs.password.invalid")),
  }).then((value) => (value === "unlock" ? input.value : null));
}
