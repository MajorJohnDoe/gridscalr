import { t } from "../../../i18n";
import type { PageId } from "../../../model/types";
import { clear, el } from "../../../ui/dom";
import { createSpacesRegister } from "../../spaces";
import type { TakeoffWorkspaceTarget } from "../model/navigation";

export interface SpacesViewOptions {
  navigateToItem?: (pageId: PageId, layerId: string, itemId: string) => void;
  reasonId?: string;
}
export interface SpacesRenderState {
  active: boolean;
  target?: TakeoffWorkspaceTarget | null;
}
export interface SpacesView {
  panel: HTMLElement;
  render: (state: SpacesRenderState) => void;
  dispose: () => void;
}
export function createSpacesView(options: SpacesViewOptions = {}): SpacesView {
  const panel = el("section", "tws-view tws-view-spaces") as HTMLElement;
  panel.id = "tws-view-spaces";
  panel.dataset.twsView = "spaces";
  panel.setAttribute("role", "tabpanel");
  panel.setAttribute("aria-labelledby", "tws-tab-spaces");
  panel.tabIndex = 0;
  panel.hidden = true;

  const label = t("takeoffWorkspace.tab.spaces");
  const rail = el("aside", "tws-rail");
  rail.setAttribute("aria-label", t("takeoffWorkspace.railAria", { view: label }));
  rail.dataset.twsMount = "spaces-rail";
  rail.hidden = true;

  const center = el("div", "tws-center tws-spaces-center");
  center.dataset.twsMount = "spaces-center";
  const viewbar = el("div", "tws-viewbar");
  const heading = el("h2", "tws-viewbar-title", label);
  heading.id = "tws-heading-spaces";
  heading.dataset.twsViewHeading = "spaces";
  heading.tabIndex = -1;
  viewbar.append(heading);

  const host = el("div", "tws-spaces-host");
  const register = createSpacesRegister({
    reasonId: options.reasonId,
    onReveal: (measurement) => {
      options.navigateToItem?.(measurement.pageId, measurement.layerId, measurement.itemId);
    },
  });
  host.append(register.root);
  center.append(viewbar, host);

  const inspector = el("aside", "tws-inspector");
  inspector.setAttribute("aria-label", t("takeoffWorkspace.inspectorAria", { view: label }));
  inspector.dataset.twsMount = "spaces-inspector";
  inspector.hidden = true;
  panel.append(rail, center, inspector);

  let disposed = false;
  return {
    panel,
    render: (state) => {
      if (disposed || !state.active) return;
      if (state.target?.view === "spaces" && state.target.focusId) {
        register.reveal(state.target.focusId);
      }
    },
    dispose: () => {
      if (disposed) return;
      disposed = true;
      register.dispose();
      clear(panel);
    },
  };
}
