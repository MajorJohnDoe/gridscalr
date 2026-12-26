import { t } from "../../../i18n";
import type { Project, Space } from "../../../model/types";
import { clear, el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import {
  applySpaceControlState,
  spaceAreas,
  spaceForm,
  type SpaceDraft,
  type SpaceDraftApplyResult,
} from "../../spaces";

/** Center pane of the Utrymmen workspace view: production form, empty state, delete confirmation. */

export interface SpacesCenterCallbacks {
  onNewSpace: () => void;
  onSave: (draft: SpaceDraft) => SpaceDraftApplyResult;
  onSaved: () => void;
  onCancel: () => void;
  onRequestDelete: (spaceId: string) => void;
  onConfirmDelete: (space: Space) => void;
  onCancelDelete: (spaceId: string) => void;
  onManageFields?: () => void;
}

export interface SpacesCenterRenderState {
  project: Project;
  draft: SpaceDraft | null;
  confirmSpaceId: string | null;
  readOnly: boolean;
  reasonId?: string;
}

export interface SpacesCenter {
  element: HTMLElement;
  heading: HTMLElement;
  renderForm: (state: SpacesCenterRenderState) => void;
  renderConfirm: (state: SpacesCenterRenderState, focus?: boolean) => void;
  focusName: () => boolean;
  announce: (text: string) => void;
}

export function createSpacesCenter(callbacks: SpacesCenterCallbacks): SpacesCenter {
  const center = el("div", "tws-center tws-spaces-center");
  center.dataset.twsMount = "spaces-center";
  const viewbar = el("div", "tws-viewbar");
  const heading = el("h2", "tws-viewbar-title", t("takeoffWorkspace.tab.spaces"));
  heading.id = "tws-heading-spaces";
  heading.dataset.twsViewHeading = "spaces";
  heading.tabIndex = -1;
  viewbar.append(heading);
  const live = el("p", "tws-space-live");
  live.setAttribute("aria-live", "polite");
  const confirmSlot = el("div", "tws-space-confirm-slot");
  confirmSlot.hidden = true;
  const host = el("div", "tws-spaces-host spaces-register-root");
  center.append(viewbar, live, confirmSlot, host);

  const renderEmpty = (project: Project, state: SpacesCenterRenderState): void => {
    clear(host);
    const zero = project.spaces.length === 0;
    const empty = el("div", "d-empty tws-space-empty");
    empty.append(
      el(
        "h3",
        "tws-space-empty-title",
        t(zero ? "takeoffWorkspace.spaces.emptyZeroTitle" : "takeoffWorkspace.spaces.emptyTitle"),
      ),
      el(
        "p",
        "tws-space-empty-hint",
        t(zero ? "takeoffWorkspace.spaces.emptyZeroHint" : "takeoffWorkspace.spaces.emptyHint"),
      ),
    );
    const create = el("button", "d-btn is-primary tws-space-empty-new") as HTMLButtonElement;
    create.type = "button";
    create.innerHTML = `${icon("plus", 14)}<span>${t("spaces.newSpace")}</span>`;
    create.setAttribute("aria-label", t("spaces.newSpace"));
    create.addEventListener("click", () => {
      if (!create.disabled) callbacks.onNewSpace();
    });
    applySpaceControlState(create, false, state.readOnly, state.reasonId);
    empty.append(create);
    host.append(empty);
  };

  const renderForm = (state: SpacesCenterRenderState): void => {
    clear(host);
    const { project, draft } = state;
    if (!draft) {
      renderEmpty(project, state);
      return;
    }
    const wrapper = el("div", "tws-space-form-wrap");
    if (draft.id === undefined) {
      wrapper.append(el("p", "tws-space-draft-note", t("takeoffWorkspace.spaces.draftNote")));
    }
    let saveApplied = false;
    const form = spaceForm({
      project,
      draft,
      readOnly: () => state.readOnly,
      ...(state.reasonId ? { reasonId: state.reasonId } : {}),
      onSave: (nextDraft) => {
        const result = callbacks.onSave(nextDraft);
        saveApplied = result.applied && !result.failure;
        return result.problems;
      },
      onSaved: () => {
        // A refused view-only/validation save never reaches the saved path.
        if (saveApplied) callbacks.onSaved();
      },
      onCancel: callbacks.onCancel,
      ...(callbacks.onManageFields ? { onManageFields: callbacks.onManageFields } : {}),
    });
    wrapper.append(form);
    if (draft.id !== undefined) {
      const existingId = draft.id;
      const deleteBtn = el(
        "button",
        "d-btn is-small is-danger tws-space-delete",
      ) as HTMLButtonElement;
      deleteBtn.type = "button";
      deleteBtn.innerHTML = `${icon("trash", 13)}<span>${t("takeoffWorkspace.spaces.deleteAction")}</span>`;
      deleteBtn.setAttribute("aria-label", t("takeoffWorkspace.spaces.deleteAction"));
      applySpaceControlState(deleteBtn, false, state.readOnly, state.reasonId);
      deleteBtn.addEventListener("click", () => {
        if (!deleteBtn.disabled) callbacks.onRequestDelete(existingId);
      });
      const actions = el("div", "tws-space-form-actions");
      actions.append(deleteBtn);
      wrapper.append(actions);
    }
    host.append(wrapper);
  };

  let confirmKey = "";
  const renderConfirm = (state: SpacesCenterRenderState, focus = false): void => {
    const { project, confirmSpaceId } = state;
    const space = confirmSpaceId
      ? project.spaces.find((entry) => entry.id === confirmSpaceId)
      : undefined;
    const childCount = space
      ? project.spaces.filter(
          (entry) => entry.id !== space.id && (entry.parentId ?? "") === space.id,
        ).length
      : 0;
    const linkCount =
      space && childCount === 0 ? (spaceAreas(project).get(space.id)?.links.length ?? 0) : 0;
    const key = space
      ? `${space.id}\u0000${space.name}\u0000${childCount}\u0000${linkCount}\u0000${state.readOnly}\u0000${state.reasonId ?? ""}`
      : "";
    if (key === confirmKey) {
      if (focus && !confirmSlot.hidden) {
        const buttons = [
          ...confirmSlot.querySelectorAll<HTMLButtonElement>("button:not([disabled])"),
        ];
        buttons[buttons.length - 1]?.focus({ preventScroll: true });
      }
      return;
    }
    confirmKey = key;
    clear(confirmSlot);
    confirmSlot.hidden = true;
    if (!space) return;
    const confirm = el("div", "inline-confirm tws-space-confirm");
    let focusTarget: HTMLButtonElement;
    if (childCount > 0) {
      confirm.append(
        el("p", "inline-confirm-text", t("spaces.deleteHasChildren")),
        el("p", "d-hint", t("spaces.childCount", { count: childCount })),
      );
      const close = el("button", "d-btn is-small is-ghost", t("common.close")) as HTMLButtonElement;
      close.type = "button";
      close.addEventListener("click", () => callbacks.onCancelDelete(space.id));
      const actions = el("div", "inline-confirm-actions");
      actions.append(close);
      confirm.append(actions);
      focusTarget = close;
    } else {
      confirm.append(
        el(
          "p",
          "inline-confirm-text",
          t("spaces.deleteConfirm", { name: space.name, count: linkCount }),
        ),
      );
      const actions = el("div", "inline-confirm-actions");
      const cancel = el(
        "button",
        "d-btn is-small is-ghost",
        t("common.cancel"),
      ) as HTMLButtonElement;
      cancel.type = "button";
      cancel.addEventListener("click", () => callbacks.onCancelDelete(space.id));
      const remove = el(
        "button",
        "d-btn is-small is-danger",
        t("common.delete"),
      ) as HTMLButtonElement;
      remove.type = "button";
      applySpaceControlState(remove, false, state.readOnly, state.reasonId);
      remove.addEventListener("click", () => callbacks.onConfirmDelete(space));
      actions.append(cancel, remove);
      confirm.append(actions);
      focusTarget = remove;
    }
    confirmSlot.hidden = false;
    confirmSlot.append(confirm);
    if (focus && !focusTarget.disabled) focusTarget.focus({ preventScroll: true });
  };

  return {
    element: center,
    heading,
    renderForm,
    renderConfirm,
    focusName: () => {
      const label = t("spaces.name");
      const input = [...host.querySelectorAll<HTMLInputElement>("input")].find(
        (node) => node.getAttribute("aria-label") === label,
      );
      if (!input || input.disabled) return false;
      input.focus({ preventScroll: true });
      return true;
    },
    announce: (text) => {
      live.textContent = text;
    },
  };
}
