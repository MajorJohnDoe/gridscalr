import type { PageSize, ScheduleDefinition } from "../../../model/types";
import { t } from "../../../i18n";
import { store } from "../../../state/store";
import { clear, el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import { showPopover, type PopoverItem } from "../../../ui/popover";
import { toast } from "../../../ui/toast";
import {
  deleteScheduleWithPlacements,
  duplicateSchedule,
  openPlacementDialog,
  openScheduleBuilder,
  placementCount,
  scheduleDeleteMessage,
} from "../../schedules";
import { openSaveAsTemplateDialog, openTakeoffTemplateWizard } from "../../takeoffTemplates";

/** Header actions, overflow and inline delete confirmation for Mängdscheman. */
export interface SchedulesActionsHost {
  goToPage?: (page: number) => void;
  pageSize?: (page: number) => PageSize | undefined;
  exportScheduleCsv?: (scheduleId: string) => void;
  importScheduleCsv?: (scheduleId: string) => void;
}
export interface SchedulesActionsOptions extends SchedulesActionsHost {
  reasonId: string;
  noScheduleReasonId: string;
  onSelectSchedule: (scheduleId: string) => void;
  onRefresh: () => void;
  onFocusAfterDelete: () => void;
}
export interface SchedulesActionsState {
  schedule: ScheduleDefinition | undefined;
  readOnly: boolean;
}
export interface SchedulesActions {
  element: HTMLElement;
  confirm: HTMLElement;
  sync: (state: SchedulesActionsState) => void;
}

interface DisabledReason {
  text: string;
  id: string;
}

function focusIfPossible(node: HTMLElement): void {
  if (!node.isConnected) return;
  if ("disabled" in node && (node as HTMLButtonElement).disabled) return;
  node.focus({ preventScroll: true });
}

export function createSchedulesActions(options: SchedulesActionsOptions): SchedulesActions {
  let current: ScheduleDefinition | undefined;
  let readOnly = false;
  let confirmScheduleId: string | null = null;

  const element = el("div", "tws-sched-actions");
  const afterDialog = (trigger: HTMLElement): void => {
    options.onRefresh();
    focusIfPossible(trigger);
  };
  const run = (open: () => Promise<void>, trigger: HTMLElement): void => {
    void open().then(() => afterDialog(trigger));
  };
  const edit = el("button", "d-btn is-small tws-head-action tws-sched-edit") as HTMLButtonElement;
  edit.type = "button";
  edit.id = "tws-sched-edit";
  edit.textContent = t("schedules.editSchedule");
  edit.dataset.twsAction = "edit-schedule";
  edit.addEventListener("click", () => {
    if (current && !store.readOnly) run(() => openScheduleBuilder(current!.id), edit);
  });
  const wizard = el(
    "button",
    "d-btn is-small tws-head-action tws-sched-wizard",
  ) as HTMLButtonElement;
  wizard.type = "button";
  wizard.id = "tws-sched-wizard";
  wizard.textContent = t("takeoffTemplates.wizard.open");
  wizard.dataset.twsAction = "template-wizard";
  wizard.addEventListener("click", () => {
    if (!store.readOnly) run(() => openTakeoffTemplateWizard(), wizard);
  });
  const place = el(
    "button",
    "d-btn is-small is-primary tws-head-action tws-sched-place",
  ) as HTMLButtonElement;
  place.type = "button";
  place.id = "tws-sched-place";
  place.dataset.twsAction = "place";
  const placeIcon = el("span", "tws-head-action-icon");
  placeIcon.innerHTML = icon("grid", 13);
  place.append(placeIcon, el("span", "", t("schedules.placement.action")));
  place.addEventListener("click", () => {
    if (!current || store.readOnly) return;
    run(
      () =>
        openPlacementDialog(current!.id, {
          goToPage: options.goToPage,
          pageSize: options.pageSize,
          refresh: options.onRefresh,
        }),
      place,
    );
  });
  const more = el("button", "d-iconbtn tws-icon-btn tws-sched-more") as HTMLButtonElement;
  more.type = "button";
  more.id = "tws-sched-more";
  more.innerHTML = icon("moreHorizontal", 16);
  more.title = t("schedules.moreActions");
  more.setAttribute("aria-label", t("schedules.moreActions"));
  more.setAttribute("aria-haspopup", "menu");
  more.dataset.twsAction = "overflow";
  element.append(edit, wizard, place, more);

  const confirm = el("div", "inline-confirm tws-sched-confirm");
  confirm.hidden = true;
  const hideConfirm = (): void => {
    confirm.hidden = true;
    confirmScheduleId = null;
    clear(confirm);
  };
  const requestDelete = (schedule: ScheduleDefinition): void => {
    if (store.readOnly) return;
    const project = store.project;
    const placements = project ? placementCount(project, schedule.id) : 0;
    clear(confirm);
    confirmScheduleId = schedule.id;
    confirm.append(
      el("p", "inline-confirm-text", scheduleDeleteMessage(schedule.name, placements)),
    );
    const actions = el("div", "inline-confirm-actions");
    const cancel = el("button", "d-btn is-small is-ghost", t("common.cancel"));
    cancel.type = "button";
    cancel.addEventListener("click", hideConfirm);
    const destroy = el("button", "d-btn is-small is-danger", t("schedules.builder.delete"));
    destroy.type = "button";
    destroy.addEventListener("click", () => {
      const outcome = deleteScheduleWithPlacements(schedule.id, schedule.name);
      if (outcome.problem) {
        hideConfirm();
        toast(outcome.problem, "warning");
        return;
      }
      if (outcome.blocked) {
        toast(t("schedules.problem.inUse"), "warning");
        return;
      }
      if (!outcome.removed) return;
      hideConfirm();
      toast(t("schedules.builder.deleted", { name: schedule.name }), "success");
      options.onRefresh();
      options.onFocusAfterDelete();
    });
    actions.append(cancel, destroy);
    confirm.append(actions);
    confirm.hidden = false;
    destroy.focus();
  };

  more.addEventListener("click", () => {
    const schedule = current;
    const isReadOnly = store.readOnly;
    const noSchedule = t("schedules.action.noSchedule");
    const viewOnly = t("viewOnly.disabled");
    const exportReason = !schedule
      ? noSchedule
      : !options.exportScheduleCsv
        ? t("schedulesCsv.exportHint")
        : null;
    const importReason = !schedule
      ? noSchedule
      : isReadOnly
        ? viewOnly
        : schedule.rowMode !== "items"
          ? t("schedulesCsv.importReadOnly")
          : !options.importScheduleCsv
            ? t("schedulesCsv.importHint")
            : null;
    const editReason = !schedule ? noSchedule : isReadOnly ? viewOnly : null;
    const duplicate = (): void => {
      if (!schedule || store.readOnly) return;
      const live = store.project?.schedules.find((entry) => entry.id === schedule.id);
      if (!live) return;
      let copy: ScheduleDefinition | null = null;
      store.mutate((project) => {
        copy = duplicateSchedule(project, live.id);
      }, "change");
      const created = copy as ScheduleDefinition | null;
      if (!created) return;
      toast(t("schedules.builder.created", { name: created.name }), "success");
      options.onSelectSchedule(created.id);
    };
    const items: PopoverItem[] = [
      {
        label: t("schedulesCsv.export"),
        icon: "download",
        className: "tws-sched-action-export",
        disabled: Boolean(exportReason),
        title: exportReason ?? t("schedulesCsv.exportHint"),
        action: () => {
          if (schedule && options.exportScheduleCsv) options.exportScheduleCsv(schedule.id);
        },
      },
      {
        label: t("schedulesCsv.import"),
        icon: "csv",
        className: "tws-sched-action-import",
        disabled: Boolean(importReason),
        title: importReason ?? t("schedulesCsv.importHint"),
        action: () => {
          if (schedule && options.importScheduleCsv) options.importScheduleCsv(schedule.id);
        },
      },
      { separator: true },
      {
        label: t("takeoffWorkspace.schedules.duplicate"),
        icon: "copy",
        className: "tws-sched-action-duplicate",
        disabled: Boolean(editReason),
        title: editReason ?? undefined,
        action: duplicate,
      },
      {
        label: t("takeoffTemplates.saveAs.action"),
        icon: "file",
        className: "tws-sched-action-save-template",
        disabled: isReadOnly,
        title: isReadOnly ? viewOnly : undefined,
        action: () => {
          if (!store.readOnly) run(() => openSaveAsTemplateDialog(), more);
        },
      },
      {
        label: t("takeoffWorkspace.schedules.delete"),
        icon: "trash",
        danger: true,
        className: "tws-sched-action-delete",
        disabled: Boolean(editReason),
        title: editReason ?? undefined,
        action: () => {
          if (schedule && !store.readOnly) requestDelete(schedule);
        },
      },
    ];
    showPopover(more, items);
  });

  const applyReason = (
    button: HTMLButtonElement,
    reason: DisabledReason | null,
    defaultTitle: string,
  ): void => {
    button.disabled = Boolean(reason);
    button.title = reason ? reason.text : defaultTitle;
    if (reason) button.setAttribute("aria-describedby", reason.id);
    else button.removeAttribute("aria-describedby");
  };

  const sync = (state: SchedulesActionsState): void => {
    current = state.schedule;
    readOnly = state.readOnly;
    const noSchedule = { text: t("schedules.action.noSchedule"), id: options.noScheduleReasonId };
    const viewOnly = { text: t("viewOnly.disabled"), id: options.reasonId };
    const scheduleReason = !current ? noSchedule : readOnly ? viewOnly : null;
    applyReason(edit, scheduleReason, t("schedules.editSchedule"));
    applyReason(place, scheduleReason, t("schedules.placement.actionHint"));
    applyReason(wizard, readOnly ? viewOnly : null, t("takeoffTemplates.wizard.open"));
    if (!confirm.hidden && (readOnly || !current || confirmScheduleId !== current.id)) {
      hideConfirm();
    }
  };
  return { element, confirm, sync };
}
