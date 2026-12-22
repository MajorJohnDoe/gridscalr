import {
  deletePlacementsForSchedule,
  deleteSchedule,
  duplicateSchedule,
  openPlacementDialog,
  openScheduleBuilder,
  placementCount,
} from "../../schedules";
import { openSaveAsTemplateDialog } from "../../takeoffTemplates";
import type { ScheduleDefinition } from "../../../model/types";
import { store } from "../../../state/store";
import { clear, el } from "../../../ui/dom";
import { toast } from "../../../ui/toast";
import { revalidateTargetNow } from "../../../ui/dialogs";
import { t } from "../../../i18n";

/**
 * Tables tab: the saved takeoff tables, their duplicate and delete actions and
 * the builder entry point. It reuses the schedules feature's definition rules
 * and builder, so a table is still created, edited and deleted by one engine.
 */

export function tablesSection(onReturn: () => void): HTMLElement {
  const root = el("section", "settings-section d-settings-section takeoff-tables");
  root.append(el("h3", "d-section-title", t("takeoffSettings.tables.title")));
  root.append(el("p", "settings-note d-settings-desc", t("takeoffSettings.tables.intro")));

  const confirm = el("div", "inline-confirm");
  confirm.hidden = true;
  const hideConfirm = () => {
    confirm.hidden = true;
    clear(confirm);
  };

  const list = el("ul", "takeoff-table-list d-card");
  const empty = el("p", "takeoff-table-empty", t("takeoffSettings.tables.empty"));

  const render = () => {
    const project = store.project;
    if (!project) return;
    hideConfirm();
    clear(list);
    for (const schedule of project.schedules) list.append(tableRow(schedule));
    empty.hidden = project.schedules.length > 0;
  };

  const requestDelete = (schedule: ScheduleDefinition) => {
    const project = store.project;
    if (!project || store.readOnly) return;
    const placements = placementCount(project, schedule.id);
    const remove = el("button", "d-btn is-small is-danger", t("schedules.builder.delete"));
    remove.type = "button";
    remove.addEventListener("click", () => {
      const problem = revalidateTargetNow({
        kind: "schedule",
        id: schedule.id,
        name: schedule.name,
        resolve: () =>
          store.project?.schedules.some((entry) => entry.id === schedule.id) ? schedule.id : null,
      });
      if (problem) {
        hideConfirm();
        toast(problem, "warning");
        return;
      }
      let removed = false;
      let blocked = false;
      store.mutate((current) => {
        if (placementCount(current, schedule.id) > 0) {
          deletePlacementsForSchedule(current, schedule.id);
        }
        const result = deleteSchedule(current, schedule.id);
        removed = result.removed;
        blocked = result.problems.some((problem) => problem.code === "inUse");
      }, "change");
      if (blocked) {
        toast(t("schedules.problem.inUse"), "warning");
        return;
      }
      if (removed) {
        toast(t("schedules.builder.deleted", { name: schedule.name }), "success");
        render();
      }
    });
    clear(confirm);
    confirm.hidden = false;
    confirm.append(
      el(
        "p",
        "inline-confirm-text",
        placements > 0
          ? t("schedules.builder.deleteMessageWithPlacements", {
              name: schedule.name,
              count: placements,
            })
          : t("schedules.builder.deleteMessage", { name: schedule.name }),
      ),
    );
    const actions = el("div", "inline-confirm-actions");
    const cancel = el("button", "d-btn is-small is-ghost", t("common.cancel"));
    cancel.type = "button";
    cancel.addEventListener("click", hideConfirm);
    actions.append(cancel, remove);
    confirm.append(actions);
    remove.focus();
  };

  const tableRow = (schedule: ScheduleDefinition): HTMLLIElement => {
    const item = el("li", "takeoff-table-row d-row");
    item.dataset.scheduleId = schedule.id;
    const text = el("span", "takeoff-table-text d-row-text");
    text.append(el("span", "takeoff-table-name d-row-title", schedule.name));
    text.append(
      el(
        "span",
        "takeoff-table-meta d-row-help",
        schedule.source === "spaces"
          ? t("schedules.builder.source.spaces")
          : t("schedules.builder.source.measurements"),
      ),
    );
    item.append(text);

    const actions = el("div", "takeoff-table-actions d-row-actions");
    // One-click place: the existing placement dialog, prefilled with the
    // stored table width; confirming is the existing create+place, one undo.
    const place = el("button", "d-btn is-small is-primary", t("schedules.placement.action"));
    place.type = "button";
    place.disabled = store.readOnly;
    place.title = t("schedules.placement.actionHint");
    place.addEventListener("click", () => {
      void openPlacementDialog(schedule.id).then(onReturn);
    });
    actions.append(place);
    const edit = el("button", "d-btn is-small", t("schedules.editSchedule"));
    edit.type = "button";
    edit.disabled = store.readOnly;
    edit.addEventListener("click", () => {
      void openScheduleBuilder(schedule.id).then(onReturn);
    });
    const duplicate = el("button", "d-btn is-small is-ghost", t("schedules.builder.duplicate"));
    duplicate.type = "button";
    duplicate.disabled = store.readOnly;
    duplicate.addEventListener("click", () => {
      let copyName = "";
      store.mutate((current) => {
        copyName = duplicateSchedule(current, schedule.id)?.name ?? "";
      }, "change");
      if (copyName) {
        toast(t("schedules.builder.created", { name: copyName }), "success");
        render();
      }
    });
    const remove = el("button", "d-btn is-small is-danger", t("schedules.builder.delete"));
    remove.type = "button";
    remove.disabled = store.readOnly;
    remove.addEventListener("click", () => requestDelete(schedule));
    actions.append(edit, duplicate, remove);
    item.append(actions);
    return item;
  };

  const create = el("button", "d-btn is-primary is-small", t("schedules.newSchedule"));
  create.type = "button";
  create.disabled = store.readOnly;
  create.addEventListener("click", () => {
    void openScheduleBuilder().then(onReturn);
  });

  const saveAsTemplate = el(
    "button",
    "d-btn is-small is-outline",
    t("takeoffTemplates.saveAs.action"),
  );
  saveAsTemplate.type = "button";
  saveAsTemplate.dataset.action = "save-as-template";
  saveAsTemplate.disabled = store.readOnly;
  saveAsTemplate.addEventListener("click", () => {
    void openSaveAsTemplateDialog().then(onReturn);
  });

  const actions = el("div", "takeoff-table-actions-row");
  actions.append(create, saveAsTemplate);

  render();
  root.append(list, empty, confirm, actions);
  return root;
}
