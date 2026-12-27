import { t } from "../../../i18n";
import { el } from "../../../ui/dom";
import { helpTip } from "../../helpTip";

/**
 * Shared visibility checkbox row for the workspace key-figure cards. The help
 * tip stays active in view-only; the checkbox is gated by the center's own
 * view-only pass after every render.
 */
export function cardVisibilityRow(
  cardName: string,
  checked: boolean,
  onChange: (input: HTMLInputElement) => void,
): HTMLElement {
  const wrap = el("div", "defs-vis-row");
  const label = el("label", "defs-check-row");
  const input = el("input");
  input.type = "checkbox";
  input.checked = checked;
  input.dataset.cardVisibility = cardName;
  input.setAttribute("aria-label", t("takeoffSettings.cards.visibleAria", { card: cardName }));
  input.addEventListener("change", () => onChange(input));
  label.append(input, el("span", "", t("takeoffSettings.cards.visible")));
  wrap.append(label, helpTip(t("takeoffSettings.cards.visible"), t("takeoffDialog.help.visible")));
  return wrap;
}
