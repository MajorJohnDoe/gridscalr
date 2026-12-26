import { t } from "../../../i18n";
import { clear, el } from "../../../ui/dom";
import { createSpacesController, type SpacesController } from "../controllerSpaces";
import type { TakeoffWorkspaceTarget } from "../model/navigation";
import { createSpacesCenter } from "./spacesCenter";
import { createSpacesRail } from "./spacesRail";

/** Utrymmen view of the takeoff workspace: tree rail, production form center, hidden inspector. */

export interface SpacesViewOptions {
  navigateToItem?: (pageId: string, layerId: string, itemId: string) => void;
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

  let controller: SpacesController | null = null;
  const rail = createSpacesRail({
    onSearch: (query) => controller?.setSearch(query),
    onNewSpace: () => controller?.newSpace(),
    onRoomText: () => controller?.roomText(),
    onClearSearch: () => controller?.clearSearch(),
    onSelectSpace: (spaceId) => controller?.selectSpace(spaceId),
    onToggleExpanded: (spaceId) => controller?.toggleExpanded(spaceId),
    onMoveSpace: (spaceId, direction) => controller?.moveSpace(spaceId, direction),
    onRevealSpace: (measurement) => controller?.revealMeasurement(measurement),
    onLinkSelected: (space) => controller?.linkSelected(space),
    onUnlinkSelected: (space) => controller?.unlinkSelected(space),
    onRequestDelete: (spaceId) => controller?.requestDelete(spaceId),
  });
  const center = createSpacesCenter({
    onNewSpace: () => controller?.newSpace(),
    onSave: (draft) => controller?.saveDraft(draft) ?? { applied: false, problems: [] },
    onSaved: () => controller?.saved(),
    onCancel: () => controller?.cancelForm(),
    onRequestDelete: (spaceId) => controller?.requestDelete(spaceId),
    onConfirmDelete: (space) => controller?.confirmDelete(space),
    onCancelDelete: (spaceId) => controller?.cancelDelete(spaceId),
  });

  const inspector = el("aside", "tws-inspector");
  inspector.setAttribute(
    "aria-label",
    t("takeoffWorkspace.inspectorAria", { view: t("takeoffWorkspace.tab.spaces") }),
  );
  inspector.dataset.twsMount = "spaces-inspector";
  inspector.hidden = true;
  panel.append(rail.element, center.element, inspector);

  controller = createSpacesController(
    {
      renderRail: (state) => rail.render(state),
      renderForm: (state) => center.renderForm(state),
      renderConfirm: (state, focus) => center.renderConfirm(state, focus),
      focusRow: (spaceId, part) => rail.focusSpace(spaceId, part),
      scrollRow: (spaceId) => rail.scrollToSpace(spaceId),
      focusSearch: () => rail.focusSearch(),
      focusName: () => {
        center.focusName();
      },
      focusHeading: () => center.heading.focus({ preventScroll: true }),
      announce: (text) => center.announce(text),
    },
    {
      ...(options.navigateToItem ? { navigateToItem: options.navigateToItem } : {}),
      ...(options.reasonId ? { reasonId: options.reasonId } : {}),
    },
  );

  return {
    panel,
    render: (state) => controller?.render(state),
    dispose: () => {
      controller?.dispose();
      controller = null;
      clear(panel);
    },
  };
}
