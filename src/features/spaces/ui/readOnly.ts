import { t } from "../../../i18n";
type FormControl = HTMLButtonElement | HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
export function applySpaceControlState(
  control: FormControl,
  disabled: boolean,
  readOnly: boolean,
  reasonId?: string,
): void {
  control.disabled = disabled || readOnly;
  if (readOnly) {
    control.title = t("viewOnly.disabled");
    if (reasonId) control.setAttribute("aria-describedby", reasonId);
    return;
  }
  if (control.title === t("viewOnly.disabled")) control.removeAttribute("title");
  if (reasonId && control.getAttribute("aria-describedby") === reasonId) {
    control.removeAttribute("aria-describedby");
  }
}
export function syncSpaceFormReadOnly(
  root: HTMLElement,
  readOnly: boolean,
  reasonId?: string,
): void {
  root.classList.toggle("is-view-only", readOnly);
  for (const control of root.querySelectorAll<FormControl>("input, select, textarea, button")) {
    if (control.classList.contains("space-cancel-btn")) continue;
    applySpaceControlState(control, false, readOnly, reasonId);
  }
}
