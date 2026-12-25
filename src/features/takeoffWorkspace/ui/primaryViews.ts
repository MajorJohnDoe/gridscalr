import { t } from "../../../i18n";
import { el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import type { TakeoffPrimaryView } from "../model/navigation";
import { TAB_ICONS, TAB_LABEL_KEYS } from "./tabs";

/**
 * Primary view mount points: rail, center and inspector slots for the later
 * L3a/L3b hosts, with a neutral heading and placeholder until then.
 */
export function buildPrimaryPanel(view: TakeoffPrimaryView): HTMLElement {
  const panel = el("section", "tws-view") as HTMLElement;
  panel.id = `tws-view-${view}`;
  panel.dataset.twsView = view;
  panel.setAttribute("role", "tabpanel");
  panel.setAttribute("aria-labelledby", `tws-tab-${view}`);
  panel.tabIndex = 0;
  panel.hidden = true;

  const label = t(TAB_LABEL_KEYS[view]);
  const rail = el("aside", "tws-rail");
  rail.setAttribute("aria-label", t("takeoffWorkspace.railAria", { view: label }));
  rail.dataset.twsMount = `${view}-rail`;

  const center = el("div", "tws-center");
  center.dataset.twsMount = `${view}-center`;
  const viewbar = el("div", "tws-viewbar");
  const heading = el("h2", "tws-viewbar-title", label);
  heading.id = `tws-heading-${view}`;
  heading.dataset.twsViewHeading = view;
  heading.tabIndex = -1;
  viewbar.append(heading);
  const placeholder = el("div", "tws-view-placeholder");
  const empty = el("div", "d-empty");
  const emptyIcon = el("span", "d-empty-icon");
  emptyIcon.innerHTML = icon(TAB_ICONS[view], 18);
  empty.append(emptyIcon, el("span", "", t("takeoffWorkspace.view.placeholder")));
  placeholder.append(empty);
  center.append(viewbar, placeholder);

  const inspector = el("aside", "tws-inspector");
  inspector.setAttribute("aria-label", t("takeoffWorkspace.inspectorAria", { view: label }));
  inspector.dataset.twsMount = `${view}-inspector`;

  panel.append(rail, center, inspector);
  return panel;
}
