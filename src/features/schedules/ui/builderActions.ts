import { clear, el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import { toast } from "../../../ui/toast";
import { showPopover } from "../../../ui/popover";
import { t } from "../../../i18n";
import { store } from "../../../state/store";
import {
  createSchedule,
  normalizeScheduleName,
  uniqueScheduleName,
  updateSchedule,
} from "../model";
import type { ScheduleDraft, ScheduleMutationResult, ScheduleProblem } from "../model";
import { placementCount } from "../placement";
import { deleteScheduleWithPlacements, scheduleDeleteMessage } from "./scheduleDelete";

/**
 * The takeoff table builder's header actions. Save is the only primary action
 * and carries text only (no disk icon); Duplicate and Delete live behind an
 * overflow menu so the destructive action is never beside Save. The rules are
 * the builder's own: one store mutation per action, so each is one undo step,
 * the same duplicate naming, and a delete that revalidates its table first.
 *
 * Save and Duplicate keep the window open. The builder is a movable, non-modal
 * window (ADR 0017), so saving is not a reason to lose the drawing behind it or
 * the draft in front of it. Delete still closes, because the table is gone.
 */

export interface BuilderActionHost {
  draft: ScheduleDraft;
  /** The name field, focused when Save refuses an empty name. */
  nameInput: HTMLInputElement;
  /** Re-renders the problem summary after a refused action. */
  onProblems: (problems?: readonly ScheduleProblem[]) => void;
  /** Repaints the builder body and preview in place after a successful save. */
  onSaved: () => void;
  /** Closes the builder window after a delete removed the table. */
  close: () => void;
}

export interface BuilderActions {
  /** Header controls: the text-only Save button and the overflow menu button. */
  actions: HTMLButtonElement[];
  /** The delete confirmation strip; the dialog mounts it under its header. */
  confirm: HTMLElement;
  /** Re-applies the enabled rules after the draft gained an identity. */
  sync: () => void;
}

export function createBuilderActions(host: BuilderActionHost): BuilderActions {
  const { draft } = host;

  // Text only by maintainer decision: no floppy-disk icon on Save.
  const save = el(
    "button",
    "d-btn is-small is-primary schedules-builder-save",
    t("schedules.builder.save"),
  );
  save.type = "button";
  save.setAttribute("aria-label", t("schedules.builder.save"));
  save.title = t("schedules.builder.save");
  save.disabled = store.readOnly;

  const more = el("button", "d-iconbtn schedules-builder-more");
  more.type = "button";
  more.innerHTML = icon("moreHorizontal", 15);
  more.setAttribute("aria-label", t("schedules.builder.moreActions"));
  more.title = t("schedules.builder.moreActions");
  more.setAttribute("aria-haspopup", "menu");

  const duplicateDisabled = (): boolean => store.readOnly;
  const deleteDisabled = (): boolean => store.readOnly || !draft.id;

  /** The enabled rules depend on the draft's identity, which a save creates. */
  const sync = (): void => {
    save.disabled = store.readOnly;
    more.disabled = duplicateDisabled() && deleteDisabled();
  };
  sync();

  const confirm = el("div", "inline-confirm schedules-builder-confirm");
  confirm.hidden = true;
  const hideConfirm = () => {
    confirm.hidden = true;
    clear(confirm);
  };

  save.addEventListener("click", () => {
    if (store.readOnly) return;
    if (!normalizeScheduleName(draft.name)) {
      host.nameInput.focus();
      host.onProblems();
      return;
    }
    const creating = !draft.id;
    let result: ScheduleMutationResult | null = null;
    store.mutate((current) => {
      result = draft.id ? updateSchedule(current, draft) : createSchedule(current, draft);
    }, "change");
    const applied = result as ScheduleMutationResult | null;
    if (!applied?.schedule) {
      host.onProblems(applied?.problems);
      return;
    }
    const saved = applied.schedule;
    // Adopt the created id and the stored name, so the next Save updates this
    // table instead of creating a second one and the field shows what the
    // project actually holds (the model may have made the name unique).
    draft.id = saved.id;
    draft.name = saved.name;
    if (host.nameInput.value !== saved.name) host.nameInput.value = saved.name;
    toast(
      creating
        ? t("schedules.builder.created", { name: saved.name })
        : t("schedules.builder.saved", { name: saved.name }),
      "success",
    );
    // The window stays open: the drawing behind it is the reason the dialog is
    // non-modal, and the draft is still the thing being edited.
    host.onSaved();
  });

  const duplicate = (): void => {
    if (store.readOnly) return;
    let copyName = "";
    store.mutate((current) => {
      const result = createSchedule(current, {
        ...draft,
        id: undefined,
        name: uniqueScheduleName(
          current,
          t("schedules.builder.copyName", {
            name: draft.name || t("schedules.builder.defaultName"),
          }),
        ),
      });
      copyName = result.schedule?.name ?? "";
    }, "change");
    if (!copyName) {
      host.onProblems();
      return;
    }
    // The copy is added to the project and the editor stays on the original
    // draft, so one click makes exactly one copy and one undo removes exactly
    // that copy without leaving the open editor pointing at a table that is
    // gone.
    toast(t("schedules.builder.created", { name: copyName }), "success");
  };

  const requestDelete = (): void => {
    const id = draft.id;
    if (store.readOnly || !id) return;
    const name = draft.name;
    const project = store.project;
    const placements = project ? placementCount(project, id) : 0;
    clear(confirm);
    confirm.append(el("p", "inline-confirm-text", scheduleDeleteMessage(name, placements)));
    const actions = el("div", "inline-confirm-actions");
    const cancel = el("button", "d-btn is-small is-ghost", t("common.cancel"));
    cancel.type = "button";
    cancel.addEventListener("click", hideConfirm);
    const destroy = el("button", "d-btn is-small is-danger", t("schedules.builder.delete"));
    destroy.type = "button";
    destroy.addEventListener("click", () => {
      const outcome = deleteScheduleWithPlacements(id, name);
      if (outcome.problem) {
        hideConfirm();
        toast(outcome.problem, "warning");
        return;
      }
      if (outcome.blocked) {
        toast(t("schedules.problem.inUse"), "warning");
        return;
      }
      if (outcome.removed) {
        toast(t("schedules.builder.deleted", { name }), "success");
        host.close();
      }
    });
    actions.append(cancel, destroy);
    confirm.append(actions);
    confirm.hidden = false;
    destroy.focus();
  };

  more.addEventListener("click", () => {
    showPopover(more, [
      {
        label: t("schedules.builder.duplicate"),
        icon: "copy",
        disabled: duplicateDisabled(),
        action: duplicate,
      },
      {
        label: t("schedules.builder.delete"),
        icon: "trash",
        danger: true,
        disabled: deleteDisabled(),
        action: requestDelete,
      },
    ]);
  });

  return { actions: [save, more], confirm, sync };
}
