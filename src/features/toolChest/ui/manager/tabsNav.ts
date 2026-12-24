import { t, type MessageKey } from "../../../../i18n";
import { el } from "../../../../ui/dom";
import { icon } from "../../../../ui/icons";
import { nextDlgNavIndex } from "../../../dialogHost";
import type { ManagerState, ManagerTab } from "../../model/manager";

/**
 * V5 top underline tabs for the workspace dialog: Bibliotek, Importera &
 * exportera, Projektpaket, Lagring, Hjälp. Optional 14 px icon and a count
 * pill on the library tab. `update` repaints active state and count without
 * replacing the buttons, so focus stays on the clicked tab. Arrow keys and
 * Home/End move roving focus and activate the target through `nextDlgNavIndex`.
 */

const TABS: ReadonlyArray<{
  id: ManagerTab;
  labelKey: MessageKey;
  icon: string;
}> = [
  { id: "library", labelKey: "toolChest.mgr.tab.library", icon: "library" },
  { id: "exchange", labelKey: "toolChest.mgr.tab.exchange", icon: "external" },
  { id: "package", labelKey: "toolChest.mgr.tab.package", icon: "package" },
  { id: "storage", labelKey: "toolChest.mgr.tab.storage", icon: "storage" },
  { id: "help", labelKey: "toolChest.mgr.tab.help", icon: "help" },
];

export interface TabsNavHandle {
  update: (state: ManagerState, setCount: number) => void;
}

export function createTabsNav(
  host: HTMLElement,
  onSelect: (tab: ManagerTab) => void,
): TabsNavHandle {
  host.replaceChildren();
  host.classList.add("dlg-tabs");
  host.setAttribute("role", "tablist");
  host.setAttribute("aria-label", t("toolChest.manager.title"));
  const buttons: HTMLButtonElement[] = [];
  let count: HTMLElement | null = null;
  for (const tab of TABS) {
    const button = el("button", "dlg-tab") as HTMLButtonElement;
    button.type = "button";
    button.dataset.tab = tab.id;
    button.id = `mgr-tab-${tab.id}`;
    button.setAttribute("role", "tab");
    button.setAttribute("aria-selected", "false");
    button.setAttribute("aria-controls", `mgr-panel-${tab.id}`);
    button.tabIndex = -1;
    button.insertAdjacentHTML("beforeend", icon(tab.icon, 14));
    button.append(el("span", "dlg-tab-label", t(tab.labelKey)));
    if (tab.id === "library") {
      const pill = el("span", "dlg-count") as HTMLElement;
      button.append(pill);
      count = pill;
    }
    button.addEventListener("click", () => onSelect(tab.id));
    button.addEventListener("keydown", (event) => {
      const current = buttons.indexOf(button);
      const next = nextDlgNavIndex(current, buttons.length, event.key, "horizontal");
      if (next === null) return;
      event.preventDefault();
      onSelect(TABS[next].id);
      buttons[next]?.focus();
    });
    buttons.push(button);
    host.append(button);
  }
  return {
    update(state, setCount) {
      for (const [index, tab] of TABS.entries()) {
        const button = buttons[index];
        if (!button) continue;
        const active = tab.id === state.tab;
        button.classList.toggle("is-active", active);
        button.setAttribute("aria-selected", String(active));
        button.tabIndex = active ? 0 : -1;
      }
      if (count) {
        count.textContent = t("toolChest.mgr.setCount", { count: setCount });
      }
    },
  };
}
