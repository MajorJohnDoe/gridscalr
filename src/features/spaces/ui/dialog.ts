import { t } from "../../../i18n";
import type { PageId, Space } from "../../../model/types";
import { store } from "../../../state/store";
import { clear, el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import { toast } from "../../../ui/toast";
import { openDlg, v5Pill, v5Search } from "../../dialogHost";
import type { SpaceDraft, SpaceMeasurement, SpaceProblem, SpaceProblemCode } from "../model";
import {
  createRoomsFromText,
  createSpace,
  duplicateNumberSpaceIds,
  emptySpaceDraft,
  linkMeasurements,
  linkProblem,
  linkableSelection,
  roomTextCandidates,
  spaceAreas,
  spaceDraftFor,
  spaceMeasurements,
  unlinkMeasurement,
  updateSpace,
  validateSpaceDraft,
} from "../model";
import { spaceForm } from "./form";
import { spaceList } from "./list";
import { spaceProblemText } from "./messages";

/**
 * The space register dialog. It owns the edit state and every mutation, so one
 * click is one undo step. It reads the current drawing selection to offer the
 * link action, and asks the host to reveal a linked measurement after closing.
 *
 * The toolbar (search, new space, create rooms from the room text) and the
 * summary chips are built once and only updated, so typing in the search
 * keeps focus and caret while the list below rebuilds. Status that used to
 * repeat as prose on every row is summarised once in the chips.
 */

export interface SpacesDialogOptions {
  /** Reveals one measurement on the drawing after the dialog has closed. */
  revealItem?: (pageId: PageId, layerId: string, itemId: string) => void;
  /** Deep link: lands on this space, clearing any search that would hide it. */
  revealSpaceId?: string;
}

export function openSpacesDialog(options: SpacesDialogOptions = {}): Promise<void> {
  if (!store.project) return Promise.resolve();
  const body = el("div", "d-stack spaces-dialog");
  let editing: SpaceDraft | null = null;
  let close: (() => void) | null = null;
  let unsubscribe: (() => void) | null = null;
  let searchQuery = "";
  let revealSpaceId = options.revealSpaceId;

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
    if (editing) return;
    const project = store.project;
    if (!project) return;
    editing = emptySpaceDraft(project.spaces);
    render();
  });

  const fromText = el("button", "d-btn is-small is-outline spaces-room-text");
  fromText.type = "button";
  fromText.innerHTML = `${icon("plus", 14)}<span>${t("spaces.roomTextAction")}</span>`;
  fromText.addEventListener("click", () => {
    if (editing) return;
    const project = store.project;
    if (!project) return;
    const pending = roomTextCandidates(project).filter((candidate) => !candidate.existing);
    if (!pending.length) {
      toast(t("spaces.roomTextNone"), "info");
      return;
    }
    let created = 0;
    let skipped = 0;
    store.mutate((current) => {
      const result = createRoomsFromText(
        current,
        pending.map((candidate) => candidate.room),
      );
      created = result.created.length;
      skipped = result.skipped.length;
    }, "change");
    if (!created) {
      toast(t("spaces.roomTextNone"), "info");
      return;
    }
    toast(t("spaces.roomTextCreated", { count: created }), "success");
    if (skipped) toast(t("spaces.roomTextSkipped", { count: skipped }), "info");
    // The new rooms must not stay hidden behind an active search.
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
  body.append(registerHead, toolbar, chips, listSection, formSlot);

  const clearSearch = () => {
    searchQuery = "";
    search.value = "";
  };

  /** Updates the toolbar buttons and the summary chips without rebuilding them. */
  const renderChrome = () => {
    const project = store.project;
    if (!project) return;
    addButton.disabled = store.readOnly || editing !== null;
    const pending = roomTextCandidates(project).filter((candidate) => !candidate.existing);
    fromText.disabled = store.readOnly || editing !== null || pending.length === 0;

    clear(chips);
    const areas = spaceAreas(project);
    const missing = project.spaces.filter(
      (space) => areas.get(space.id)?.source === "missing",
    ).length;
    if (missing > 0) {
      chips.append(v5Pill(t("spaces.chipMissingArea", { count: missing }), "warn"));
    }
    const selection = linkableSelection(project, store.ui.selection);
    if (selection.length) {
      chips.append(v5Pill(t("spaces.chipSelected", { count: selection.length }), "accent"));
    }
    if (pending.length) {
      chips.append(v5Pill(t("spaces.roomTextNote", { count: pending.length }), "neutral"));
    }
    chips.hidden = chips.children.length === 0;
  };

  /** Lands a deep link on its row, clearing a search that would hide the row. */
  const applyReveal = () => {
    if (!revealSpaceId) return;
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
        onEdit: (space: Space) => {
          editing = spaceDraftFor(space);
          render();
        },
        onReveal: (_space: Space, measurement: SpaceMeasurement) => {
          options.revealItem?.(measurement.pageId, measurement.layerId, measurement.itemId);
          close?.();
        },
        onChanged: render,
        onLink: link,
        onUnlink: unlink,
      }),
    );
  }

  const link = (space: Space) => {
    const current = store.project;
    if (!current) return;
    const refs = linkableSelection(current, store.ui.selection);
    if (!refs.length) {
      toast(t("spaces.linkNone"), "info");
      return;
    }
    const problems: SpaceProblemCode[] = [];
    const ready = refs.filter((ref) => {
      const problem = linkProblem(current, space.id, ref);
      if (problem && !problems.includes(problem)) problems.push(problem);
      return !problem;
    });
    // A refused selection must not add an empty undo step.
    if (!ready.length) {
      for (const code of problems) toast(spaceProblemText(code), "warning");
      return;
    }
    let linked = 0;
    store.mutate((project) => {
      linked = linkMeasurements(project, space.id, ready).linked;
    }, "change");
    toast(t("spaces.linkDone", { count: linked }), "success");
    for (const code of problems) toast(spaceProblemText(code), "warning");
    render();
  };

  const unlink = (space: Space) => {
    const current = store.project;
    if (!current) return;
    const linkedIds = new Set(
      (spaceMeasurements(current).get(space.id) ?? []).map((entry) => entry.itemId),
    );
    const refs = linkableSelection(current, store.ui.selection).filter((ref) =>
      linkedIds.has(ref.itemId),
    );
    if (!refs.length) {
      toast(t("spaces.unlinkNone"), "info");
      return;
    }
    let unlinked = 0;
    store.mutate((project) => {
      for (const ref of refs) if (unlinkMeasurement(project, ref)) unlinked += 1;
    }, "change");
    if (!unlinked) {
      toast(t("spaces.unlinkNone"), "info");
      return;
    }
    toast(t("spaces.unlinkDone", { count: unlinked }), "success");
    render();
  };

  const onSave = (draft: SpaceDraft): SpaceProblem[] => {
    const current = store.project;
    if (!current) return [{ code: "spaceNotFound" }];
    // A rejected save must not create an undo step or mark the project dirty.
    const problems = validateSpaceDraft(current, draft);
    if (problems.length) return problems;
    let applied: SpaceProblem[] = [];
    store.mutate((project) => {
      applied = draft.id
        ? updateSpace(project, draft).problems
        : createSpace(project, draft).problems;
    }, "change");
    return applied;
  };

  function render() {
    const project = store.project;
    if (!project) return;
    renderChrome();
    search.disabled = editing !== null;
    if (editing) {
      listSection.hidden = true;
      formSlot.hidden = false;
      clear(formSlot);
      formSlot.append(
        spaceForm({
          project,
          draft: editing,
          onSave,
          onCancel: () => {
            editing = null;
            render();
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
          },
        }),
      );
    } else {
      formSlot.hidden = true;
      listSection.hidden = false;
      renderList();
    }
  }

  render();
  return openDlg({
    title: t("spaces.dialogTitle"),
    subtitle: t("spaces.dialogSubtitle"),
    icon: "shapes",
    archetype: "standard",
    className: "spaces-window",
    body,
    actions: [{ label: t("common.close"), value: "close" }],
    onMount: (_modal, closeModal) => {
      close = closeModal;
      // The window is non-modal, so a drawing selection can change while it is
      // open. Rebuild the register for that and for project edits, but leave an
      // in-progress space form alone.
      unsubscribe = store.subscribe((reason) => {
        if (!store.project) {
          close?.();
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
      });
      requestAnimationFrame(() => applyReveal());
    },
    onClose: () => {
      unsubscribe?.();
      unsubscribe = null;
    },
  }).then(() => undefined);
}
