import { el, option } from "../../../ui/dom";
import { setDialogTitle, showModal } from "../../../ui/dialogs";
import { segmentedControl } from "../../../ui/settingsControls";
import { t } from "../../../i18n";
import { store } from "../../../state/store";
import {
  emptyScheduleDraft,
  findSchedule,
  scheduleDraftFor,
  scheduleDraftProblems,
} from "../model";
import type { ScheduleDraft, ScheduleProblem } from "../model";
import type { Project, ScheduleRowMode, ScheduleSource } from "../../../model/types";
import { createPreview } from "./builderPreview";
import { createBuilderActions } from "./builderActions";
import { columnsSection } from "./builderColumns";
import { filtersSection } from "./builderFilters";
import { rulesSection } from "./builderRules";
import type { BuilderContext } from "./builderContext";
import { scheduleProblemText } from "./messages";

/**
 * The takeoff table builder. It edits one draft, previews it with the real engine and
 * writes it back in one store mutation, so a save is one undo step. Existing
 * schedules can be edited, duplicated and deleted; a delete that a placement
 * still references is refused with an explicit message.
 *
 * The window is a movable, non-modal dialog (ADR 0017), so a save repaints the
 * builder in place instead of closing it: the drawing behind the window is what
 * the user saves to inspect, and the draft stays editable.
 *
 * The body is a split layout: the controls scroll on the left and the live
 * preview is a sticky rail on the right, visible while any control changes.
 * Validation problems render in a strip under the header (mounted outside the
 * scrolling body, like the delete confirmation) with an action that focuses
 * the offending section, and the title area carries a saved/unsaved pill so
 * the draft state is visible while the window stays open after a save.
 */

function field(labelText: string, control: HTMLElement): HTMLLabelElement {
  const wrap = el("label", "field");
  wrap.append(el("span", "field-label", labelText), control);
  return wrap;
}

export function openScheduleBuilder(scheduleId?: string): Promise<void> {
  const project = store.project;
  if (!project) return Promise.resolve();
  const openedWith = project;
  const existing = findSchedule(openedWith, scheduleId);
  const draft: ScheduleDraft = existing
    ? scheduleDraftFor(existing)
    : emptyScheduleDraft(openedWith);

  // The window outlives a save and can stay open while the project changes
  // behind it, so every read goes through the live project and only falls back
  // to the snapshot when the project is closed.
  const liveProject = (): Project => store.project ?? openedWith;

  const body = el("div", "form-stack schedules-builder");
  const split = el("div", "schedules-builder-split");
  const controls = el("div", "schedules-builder-controls");
  const rail = el("aside", "schedules-builder-rail");
  const top = el("div", "schedules-builder-top");
  const sections = el("div", "schedules-builder-sections");
  const problems = el("div", "schedules-builder-problems");
  problems.setAttribute("role", "status");

  // Saved/unsaved pill by the title. The snapshot is the draft as loaded or as
  // last saved; any later edit (through refresh/rebuild, which every section
  // calls after mutating the draft) makes the pill show the unsaved state.
  let savedSnapshot: string | null = existing ? JSON.stringify(draft) : null;
  const saveState = el("span", "schedules-builder-save-state");
  saveState.setAttribute("role", "status");
  saveState.setAttribute("aria-live", "polite");
  function updateSaveState(): void {
    const saved = savedSnapshot !== null && JSON.stringify(draft) === savedSnapshot;
    saveState.dataset.state = saved ? "saved" : "unsaved";
    saveState.classList.toggle("is-saved", saved);
    saveState.classList.toggle("is-unsaved", !saved);
    saveState.textContent = saved
      ? t("schedules.builder.saveStateSaved")
      : t("schedules.builder.saveStateUnsaved");
  }

  const name = el("input", "input schedules-builder-name");
  name.type = "text";
  name.value = draft.name;
  name.setAttribute("aria-label", t("schedules.builder.name"));
  name.addEventListener("input", () => {
    draft.name = name.value;
    updateProblems();
    preview.update(draft);
    updateSaveState();
  });

  const source = el("select", "select schedules-builder-source");
  source.setAttribute("aria-label", t("schedules.builder.source"));
  source.append(
    option(
      "measurements",
      t("schedules.builder.source.measurements"),
      draft.source === "measurements",
    ),
    option("spaces", t("schedules.builder.source.spaces"), draft.source === "spaces"),
  );
  source.addEventListener("change", () => {
    const nextSource = source.value as ScheduleSource;
    const defaults = emptyScheduleDraft(liveProject(), nextSource);
    // A source change invalidates every reference; start from its own columns
    // rather than carrying a filter or group that cannot resolve.
    draft.source = nextSource;
    draft.columns = defaults.columns;
    draft.filters = {};
    delete draft.groupBy;
    draft.sort = [];
    draft.totals = [];
    ctx.editingColumn = null;
    rebuild();
  });

  const rowModeNote = el(
    "p",
    "settings-note schedules-builder-rowmode-note",
    draft.rowMode === "grouped"
      ? t("schedules.builder.rowModeNoteGrouped")
      : t("schedules.builder.rowModeNoteItems"),
  );
  const rowMode = segmentedControl<ScheduleRowMode>(
    t("schedules.builder.rowMode"),
    [
      { value: "items", label: t("schedules.builder.rowMode.items") },
      { value: "grouped", label: t("schedules.builder.rowMode.grouped") },
    ],
    draft.rowMode,
    (value) => {
      draft.rowMode = value;
      rowModeNote.textContent =
        value === "grouped"
          ? t("schedules.builder.rowModeNoteGrouped")
          : t("schedules.builder.rowModeNoteItems");
      rebuild();
    },
  );
  const rowModeField = el("div", "field");
  rowModeField.append(el("span", "field-label", t("schedules.builder.rowMode")), rowMode.element);

  top.append(
    field(t("schedules.builder.name"), name),
    field(t("schedules.builder.source"), source),
    rowModeField,
  );
  controls.append(top, rowModeNote, sections);
  split.append(controls, rail);
  body.append(split);

  const preview = createPreview(liveProject);
  rail.append(preview.element);

  /** The builder section a problem belongs to, for the strip's focus action. */
  function problemSection(problem: ScheduleProblem): string | null {
    switch (problem.code) {
      case "missingName":
        return "name";
      case "noColumns":
      case "invalidField":
        return "columns";
      case "invalidFilter":
      case "inapplicableFilter":
      case "invalidCustomValue":
        return "filters";
      case "inUse":
      case "unknownSchedule":
        return null;
    }
  }

  function focusProblem(problem: ScheduleProblem): void {
    const sectionName = problemSection(problem);
    if (!sectionName) return;
    if (sectionName === "name") {
      name.focus();
      name.select?.();
      return;
    }
    const section = sections.querySelector<HTMLElement>(`[data-section="${sectionName}"]`);
    if (!section) return;
    let target: HTMLElement = section;
    if (sectionName === "columns" && problem.ref) {
      target = section.querySelector<HTMLElement>(`[data-field="${problem.ref}"]`) ?? section;
    }
    target.scrollIntoView?.({ block: "start" });
    const focusable = target.querySelector<HTMLElement>(
      "button:not(:disabled), input:not(:disabled), select:not(:disabled)",
    );
    focusable?.focus({ preventScroll: true });
  }

  function updateProblems(extra: readonly ScheduleProblem[] = []): void {
    const list = scheduleDraftProblems(liveProject(), draft);
    // A refused write reports its own problem, for example a table that an undo
    // removed while the window stayed open. The draft check already names the
    // control-level problems, so a repeated code is shown once.
    for (const problem of extra) {
      const duplicate = list.some(
        (entry) =>
          entry.code === problem.code &&
          entry.ref === problem.ref &&
          entry.fieldId === problem.fieldId,
      );
      if (!duplicate) list.push(problem);
    }
    problems.replaceChildren();
    for (const problem of list) {
      const fieldLabel = problem.ref
        ? draft.columns.find((column) => column.field === problem.ref)?.label
        : undefined;
      const row = el("div", "schedules-builder-problem-row");
      row.append(el("p", "form-warning", scheduleProblemText(problem, { field: fieldLabel })));
      if (problemSection(problem)) {
        const show = el(
          "button",
          "btn btn-small btn-ghost schedules-builder-problem-show",
          t("schedules.builder.problemSection"),
        );
        show.type = "button";
        show.addEventListener("click", () => focusProblem(problem));
        row.append(show);
      }
      problems.append(row);
    }
  }

  function rebuild(): void {
    ctx.project = liveProject();
    sections.replaceChildren(columnsSection(ctx), rulesSection(ctx), filtersSection(ctx));
    updateProblems();
    preview.update(draft);
    updateSaveState();
  }

  function refresh(): void {
    ctx.project = liveProject();
    updateProblems();
    preview.update(draft);
    updateSaveState();
  }

  const ctx: BuilderContext = {
    project: liveProject(),
    draft,
    editingColumn: null,
    rebuild,
    refresh,
  };

  let closeModal: (() => void) | null = null;
  let modalElement: HTMLElement | null = null;
  let scrollBody: HTMLElement | null = null;

  // Save is the only primary header action (Duplicate/Delete are behind the
  // overflow menu), so saving never needs a scroll. The confirmation strip and
  // the problem strip are mounted under the header, outside that body, for
  // the same reason.
  const builderActions = createBuilderActions({
    draft,
    nameInput: name,
    onProblems: (list) => updateProblems(list),
    onSaved: () => {
      // Repaint in place and keep the reader where they were: a save must not
      // move the window, the scroll position or the focus.
      savedSnapshot = JSON.stringify(draft);
      const scrollTop = scrollBody?.scrollTop ?? 0;
      rebuild();
      builderActions.sync();
      if (modalElement) setDialogTitle(modalElement, t("schedules.builder.titleEdit"));
      if (scrollBody) scrollBody.scrollTop = scrollTop;
    },
    close: () => closeModal?.(),
  });

  updateSaveState();
  rebuild();

  return showModal({
    title: existing ? t("schedules.builder.titleEdit") : t("schedules.builder.titleNew"),
    subtitle: t("schedules.builder.subtitle"),
    body,
    extraWide: true,
    actions: [{ label: t("common.close"), value: "close", ghost: true }],
    headerActions: builderActions.actions,
    onMount: (modal, close) => {
      closeModal = close;
      modalElement = modal;
      scrollBody = modal.querySelector<HTMLElement>(".modal-body");
      modal.querySelector(".modal-titles")?.append(saveState);
      // Problems strip first, then the delete confirmation, both between the
      // header and the scrolling body.
      modal.insertBefore(problems, scrollBody);
      modal.insertBefore(builderActions.confirm, scrollBody);
    },
  }).then(() => undefined);
}
