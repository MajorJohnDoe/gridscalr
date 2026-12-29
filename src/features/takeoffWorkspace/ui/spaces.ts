import type { PageId } from "../../../model/types";
import { clear, el } from "../../../ui/dom";
import { createSpacesController, type SpacesController } from "../controllerSpaces";
import type { TakeoffWorkspaceTarget } from "../model/navigation";
import { createSpacesCenter } from "./spacesCenter";
import { createSpacesInspector } from "./spacesInspector";
import { createSpacesRail } from "./spacesRail";

/** Utrymmen view of the takeoff workspace: tree rail, production form center, linked-measurement inspector. */

export interface SpacesViewOptions {
  navigateToItem?: (pageId: PageId, layerId: string, itemId: string) => void;
  openProperties?: (pageId: PageId, layerId: string, itemId: string) => void;
  onManageFields?: () => void;
  onStartSpaceLink?: (spaceId: string, mode: "link" | "unlink") => void;
  reasonId?: string;
}
export interface SpacesRenderState {
  active: boolean;
  target?: TakeoffWorkspaceTarget | null;
}
export interface SpacesView {
  panel: HTMLElement;
  render: (state: SpacesRenderState) => void;
  deactivate: () => void;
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
    onLinkSelected: (space) => {
      if (options.onStartSpaceLink) options.onStartSpaceLink(space.id, "link");
      else controller?.linkSelected(space);
    },
    onUnlinkSelected: (space) => {
      if (options.onStartSpaceLink) options.onStartSpaceLink(space.id, "unlink");
      else controller?.unlinkSelected(space);
    },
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
    ...(options.onManageFields ? { onManageFields: options.onManageFields } : {}),
  });
  const inspector = createSpacesInspector({
    onUnlink: (spaceId, ref) => controller?.unlinkInspector(spaceId, ref),
    onLink: (spaceId, ref) => controller?.linkInspector(spaceId, ref),
    onReveal: (link) => controller?.revealInspectorLink(link),
    onOpenProperties: (link) => controller?.openInspectorLinkProperties(link),
  });
  panel.append(rail.element, center.element, inspector.element);

  controller = createSpacesController(
    {
      renderRail: (state) => rail.render(state),
      renderForm: (state) => center.renderForm(state),
      renderConfirm: (state, focus) => center.renderConfirm(state, focus),
      renderInspector: (state) => inspector.render(state),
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
      ...(options.openProperties ? { openProperties: options.openProperties } : {}),
      ...(options.reasonId ? { reasonId: options.reasonId } : {}),
    },
  );

  return {
    panel,
    render: (state) => {
      if (!state.active) inspector.closePicker();
      controller?.render(state);
    },
    deactivate: () => inspector.closePicker(),
    dispose: () => {
      controller?.dispose();
      controller = null;
      inspector.dispose();
      clear(panel);
    },
  };
}
