import { t } from "../../../i18n";
import type { Project, Space } from "../../../model/types";
import { store } from "../../../state/store";
import type { ChangeReason } from "../../../state/types";
import { clear, el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import { toast } from "../../../ui/toast";
import { v5Pill, v5Search } from "../../dialogHost";
import type { SpaceDraft, SpaceMeasurement } from "../model";
import {
  duplicateNumberSpaceIds,
  emptySpaceDraft,
  linkableSelection,
  roomTextCandidates,
  spaceAreas,
  spaceDraftFor,
} from "../model";
import { spaceForm } from "./form";
import { spaceList } from "./list";
import { applySpaceControlState, syncSpaceFormReadOnly } from "./readOnly";
import {
  createPendingRooms,
  linkSpaceSelection,
  saveSpaceDraft,
  unlinkSpaceSelection,
} from "./registerActions";

/** Shared space register/form host for the legacy window and workspace view. */
export interface SpacesRegisterOptions {
  onReveal?: (measurement: SpaceMeasurement) => void;
  revealSpaceId?: string;
  reasonId?: string;
  onProjectClosed?: () => void;
}

export interface SpacesRegister {
  root: HTMLElement;
  applyReveal: () => void;
  reveal: (spaceId: string) => void;
  dispose: () => void;
}

function projectIdentity(project: Project | null): string {
  const docs = project?.documents ?? [];
  const hashes = docs.map((document) => document.sha256 ?? "");
  return project?.id ? `${project.id}\u0000${hashes.join("+")}` : "";
}

export function createSpacesRegister(options: SpacesRegisterOptions = {}): SpacesRegister {
  const root = el("div", "d-stack spaces-register-root");
  let editing: SpaceDraft | null = null;
  let searchQuery = "";
  let revealSpaceId = options.revealSpaceId;
  let currentIdentity = projectIdentity(store.project);
  let renderedReadOnly = store.readOnly;
  let disposed = false;
  const registerHead = el("div", "d-head-row spaces-register-head");
  const heading = el("div", "spaces-register-heading");
  heading.append(
    el("h3", "d-section-title spaces-register-title", t("spaces.registerTitle")),
    el("p", "d-lead spaces-intro", t("spaces.intro")),
  );
  registerHead.append(heading);
  const searchControl = v5Search(t("spaces.searchAria"), t("spaces.searchPlaceholder"), (value) => {
    searchQuery = value;
    renderList();
  });
  const search = searchControl.input;
  search.classList.add("spaces-search");
  searchControl.element.classList.add("spaces-search-wrap");
  const addButton = el("button", "d-btn is-small is-primary spaces-add");
  addButton.type = "button";
  addButton.innerHTML = `${icon("plus", 14)}<span>${t("spaces.newSpace")}</span>`;
  addButton.addEventListener("click", () => {
    if (editing || store.readOnly) return;
    const project = store.project;
    if (!project) return;
    editing = emptySpaceDraft(project.spaces);
    render();
  });
  const fromText = el("button", "d-btn is-small is-outline spaces-room-text");
  fromText.type = "button";
  fromText.innerHTML = `${icon("plus", 14)}<span>${t("spaces.roomTextAction")}</span>`;
  fromText.addEventListener("click", () => {
    if (editing || store.readOnly) return;
    const result = createPendingRooms();
    if (!result.created) return;
    searchQuery = "";
    search.value = "";
    render();
  });
  const toolbar = el("div", "d-toolbar spaces-toolbar");
  toolbar.append(searchControl.element, addButton, fromText);
  const chips = el("div", "d-inline spaces-chips");
  chips.hidden = true;
  const listSection = el("div", "spaces-list-section");
  const listSlot = el("div");
  listSection.append(listSlot);
  const formSlot = el("div");
  formSlot.hidden = true;
  root.append(registerHead, toolbar, chips, listSection, formSlot);
  const clearSearch = () => {
    searchQuery = "";
    search.value = "";
  };
  const renderChrome = () => {
    const project = store.project;
    if (!project) return;
    const readOnly = store.readOnly;
    applySpaceControlState(addButton, editing !== null, readOnly, options.reasonId);
    const pending = roomTextCandidates(project).filter((candidate) => !candidate.existing);
    applySpaceControlState(
      fromText,
      editing !== null || pending.length === 0,
      readOnly,
      options.reasonId,
    );
    clear(chips);
    const areas = spaceAreas(project);
    const missing = project.spaces.filter(
      (space) => areas.get(space.id)?.source === "missing",
    ).length;
    if (missing > 0) chips.append(v5Pill(t("spaces.chipMissingArea", { count: missing }), "warn"));
    const selection = linkableSelection(project, store.ui.selection);
    if (selection.length) {
      chips.append(v5Pill(t("spaces.chipSelected", { count: selection.length }), "accent"));
    }
    if (pending.length) {
      chips.append(v5Pill(t("spaces.roomTextNote", { count: pending.length }), "neutral"));
    }
    chips.hidden = chips.children.length === 0;
  };
  const applyReveal = () => {
    if (!revealSpaceId || editing) return;
    const id = revealSpaceId;
    revealSpaceId = undefined;
    if (searchQuery.trim() !== "") {
      clearSearch();
      renderList();
    }
    const row = [...listSlot.querySelectorAll<HTMLElement>("[data-space-id]")].find(
      (entry) => entry.dataset.spaceId === id,
    );
    row?.scrollIntoView?.({ block: "nearest" });
    row?.querySelector<HTMLButtonElement>(".space-edit-btn")?.focus({ preventScroll: true });
  };
  function renderList() {
    const project = store.project;
    if (!project || editing) return;
    clear(listSlot);
    const selection = linkableSelection(project, store.ui.selection);
    listSlot.append(
      spaceList({
        project,
        areas: spaceAreas(project),
        duplicates: duplicateNumberSpaceIds(project.spaces),
        selectedAreaCount: selection.length,
        query: searchQuery,
        reasonId: options.reasonId,
        onEdit: (space: Space) => {
          editing = spaceDraftFor(space);
          render();
        },
        onReveal: (_space, measurement) => options.onReveal?.(measurement),
        onChanged: render,
        onLink: (space) => {
          if (linkSpaceSelection(space)) render();
        },
        onUnlink: (space) => {
          if (unlinkSpaceSelection(space)) render();
        },
      }),
    );
  }
  const syncReadOnly = () => {
    renderedReadOnly = store.readOnly;
    renderChrome();
    if (!editing) {
      render();
      return;
    }
    const form = formSlot.querySelector<HTMLElement>(".spaces-form");
    if (form) syncSpaceFormReadOnly(form, store.readOnly, options.reasonId);
  };
  function render() {
    if (disposed) return;
    const project = store.project;
    if (!project) return;
    renderedReadOnly = store.readOnly;
    renderChrome();
    search.disabled = editing !== null;
    if (editing) {
      clear(listSlot);
      listSection.hidden = true;
      formSlot.hidden = false;
      clear(formSlot);
      formSlot.append(
        spaceForm({
          project,
          draft: editing,
          readOnly: () => store.readOnly,
          reasonId: options.reasonId,
          onSave: saveSpaceDraft,
          onCancel: () => {
            editing = null;
            render();
            applyReveal();
          },
          onSaved: () => {
            const name = editing?.name.trim() ?? "";
            const created = editing?.id === undefined;
            editing = null;
            toast(
              created ? t("spaces.created", { name }) : t("spaces.updated", { name }),
              "success",
            );
            // A just-saved space must not stay hidden behind the search.
            clearSearch();
            render();
            applyReveal();
          },
        }),
      );
    } else {
      formSlot.hidden = true;
      clear(formSlot);
      listSection.hidden = false;
      renderList();
    }
  }
  const resetState = () => {
    editing = null;
    searchQuery = "";
    revealSpaceId = undefined;
    search.value = "";
  };
  const onStoreChange = (reason: ChangeReason) => {
    if (disposed) return;
    if (!store.project) {
      if (currentIdentity !== "") {
        currentIdentity = "";
        resetState();
        options.onProjectClosed?.();
      }
      return;
    }
    const identity = projectIdentity(store.project);
    if (identity !== currentIdentity) {
      currentIdentity = identity;
      resetState();
      render();
      return;
    }
    if (renderedReadOnly !== store.readOnly) {
      syncReadOnly();
      return;
    }
    if (editing) return;
    if (
      reason !== "selection" &&
      reason !== "change" &&
      reason !== "layers" &&
      reason !== "undo" &&
      reason !== "project"
    ) {
      return;
    }
    render();
  };
  const unsubscribe = store.subscribe(onStoreChange);
  render();
  return {
    root,
    applyReveal,
    reveal: (spaceId: string) => {
      if (disposed || !store.project) return;
      revealSpaceId = spaceId;
      applyReveal();
    },
    dispose: () => {
      if (disposed) return;
      disposed = true;
      unsubscribe();
      resetState();
      clear(root);
    },
  };
}
