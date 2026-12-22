import { t } from "../../../i18n";
import { el } from "../../../ui/dom";
import { localizedTokenName } from "../model/tokens";

/** Inserts localized `{user}`/`{date}`/`{time}` tokens into a text template field. */
export function tokenInsertRow(target: HTMLTextAreaElement): HTMLElement {
  const row = el("div", "d-inline toolchest-token-row");
  for (const key of ["user", "date", "time"] as const) {
    const btn = el("button", "d-btn is-small is-ghost") as HTMLButtonElement;
    btn.type = "button";
    btn.textContent = `${t(`toolChest.token.insert${key[0].toUpperCase()}${key.slice(1)}` as never)} ${localizedTokenName(key)}`;
    btn.addEventListener("click", () => {
      target.value = `${target.value}${localizedTokenName(key)}`;
      target.focus();
    });
    row.append(btn);
  }
  return row;
}
