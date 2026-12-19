import { t, type MessageKey } from "../../../../i18n";
import { el } from "../../../../ui/dom";
import { icon } from "../../../../ui/icons";
import type { ManagerState, ManagerTab } from "../../model/manager";

/**
 * Top underline tab row for the workspace dialog: Bibliotek, Importera &
 * exportera, Projektpaket, Lagring, Hjälp. Optional 14 px icon and a count
 * pill on the library tab. `update` repaints active state and count without
 * replacing the buttons, so focus stays on the clicked tab.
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
  host.classList.add("mgr-tabs");
  host.setAttribute("role", "tablist");
  host.setAttribute("aria-label", t("toolChest.manager.title"));
  const buttons = new Map<ManagerTab, HTMLButtonElement>();
  const counts = new Map<ManagerTab, HTMLElement>();
  for (const tab of TABS) {
    const button = el("button", "mgr-tab") as HTMLButtonElement;
    button.type = "button";
    button.dataset.tab = tab.id;
    button.id = `mgr-tab-${tab.id}`;
    button.setAttribute("role", "tab");
    button.setAttribute("aria-controls", `mgr-panel-${tab.id}`);
    const ic = el("span", "mgr-tab-ic") as HTMLElement;
    ic.innerHTML = icon(tab.icon, 14);
    ic.setAttribute("aria-hidden", "true");
    button.append(ic, el("span", "mgr-tab-label", t(tab.labelKey)));
    if (tab.id === "library") {
      const count = el("span", "mgr-tab-count") as HTMLElement;
      button.append(count);
      counts.set(tab.id, count);
    }
    button.addEventListener("click", () => onSelect(tab.id));
    button.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      event.preventDefault();
      const list = TABS.map((entry) => buttons.get(entry.id)).filter(
        (entry): entry is HTMLButtonElement => Boolean(entry),
      );
      const current = list.indexOf(button);
      const next =
        list[(current + (event.key === "ArrowRight" ? 1 : -1) + list.length) % list.length];
      next?.focus();
    });
    buttons.set(tab.id, button);
    host.append(button);
  }
  return {
    update(state, setCount) {
      for (const tab of TABS) {
        const button = buttons.get(tab.id);
        if (!button) continue;
        const active = tab.id === state.tab;
        button.classList.toggle("is-active", active);
        button.setAttribute("aria-selected", String(active));
        button.tabIndex = active ? 0 : -1;
      }
      const count = counts.get("library");
      if (count) {
        count.textContent = t("toolChest.mgr.setCount", { count: setCount });
      }
    },
  };
}
