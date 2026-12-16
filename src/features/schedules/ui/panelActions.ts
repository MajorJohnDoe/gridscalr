import { store } from "../../../state/store";
import { el, option } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import { showPopover, type PopoverItem } from "../../../ui/popover";
import { t } from "../../../i18n";
import type { ScheduleDefinition } from "../../../model/types";
import { openSaveAsTemplateDialog, openTakeoffTemplateWizard } from "../../takeoffTemplates";
import { openScheduleBuilder } from "./builder";
import { openPlacementDialog } from "./placement";
import type { SummaryPanelHost } from "./panel";
import { explainDisabled } from "./panelNotice";

/**
 * The Takeoff tab head row (#504): the table picker, a visible "+ Ny" button
 * for a new takeoff table, a place-on-drawing icon button and one overflow
 * menu for the remaining table actions. The menu keeps the exact handlers
 * and disabled reasons the scattered text buttons had; only their reach
 * changed. Nothing here writes the project.
 */

export interface ScheduleActionsOptions {
  host: SummaryPanelHost;
  schedule: ScheduleDefinition | undefined;
  selectedId: string | null;
  schedules: readonly ScheduleDefinition[];
  onSelectSchedule: (value: string) => void;
  /** Repaints the shell after a panel-level change. */
  refresh: () => void;
}

export function scheduleActionsHead(options: ScheduleActionsOptions): HTMLElement {
  const { host, schedule, refresh } = options;
  const hasSchedule = Boolean(schedule);
  const noScheduleReason = t("schedules.action.noSchedule");
  const readOnlyReason = t("schedules.action.readOnly");

  const head = el("div", "schedules-head");
  const picker = el("select", "select schedules-schedule-select");
  picker.setAttribute("aria-label", t("schedules.pickerAria"));
  picker.dataset.summaryFocus = "picker";
  picker.append(option("", t("schedules.builtInTable"), !options.selectedId));
  for (const entry of options.schedules) {
    picker.append(option(entry.id, entry.name, entry.id === options.selectedId));
  }
  picker.value = schedule?.id ?? "";
  picker.addEventListener("change", () => options.onSelectSchedule(picker.value));

  const add = el("button", "btn btn-small schedules-new-schedule", t("schedules.newScheduleShort"));
  add.type = "button";
  add.dataset.summaryFocus = "new";
  // The accessible name carries the visible "+ Ny" plus the full name (WCAG
  // label-in-name); the tooltip shows the full name alone.
  add.title = t("schedules.builder.titleNew");
  add.setAttribute("aria-label", t("schedules.newScheduleAria"));
  if (store.readOnly) explainDisabled(add, readOnlyReason);
  add.addEventListener("click", () => void openScheduleBuilder().then(() => refresh()));

  const place = el("button", "btn btn-small schedules-place");
  place.type = "button";
  place.dataset.summaryFocus = "place";
  place.title = t("schedules.placement.actionHint");
  place.setAttribute("aria-label", t("schedules.placement.action"));
  place.innerHTML = icon("grid", 13);
  const placeReason =
    !hasSchedule || store.readOnly ? (hasSchedule ? readOnlyReason : noScheduleReason) : null;
  if (placeReason) explainDisabled(place, placeReason);
  const openPlacement = () => {
    if (schedule) void openPlacementDialog(schedule.id, host).then(() => refresh());
  };
  place.addEventListener("click", openPlacement);

  const more = el("button", "btn btn-small schedules-more");
  more.type = "button";
  more.dataset.summaryFocus = "more";
  more.setAttribute("aria-label", t("schedules.moreActions"));
  more.setAttribute("aria-haspopup", "menu");
  more.title = t("schedules.moreActions");
  more.innerHTML = icon("moreHorizontal", 14);
  more.addEventListener("click", () => {
    const editReason =
      !hasSchedule || store.readOnly ? (hasSchedule ? readOnlyReason : noScheduleReason) : null;
    const exportReason = !hasSchedule
      ? noScheduleReason
      : !host.exportScheduleCsv
        ? t("schedulesCsv.exportHint")
        : null;
    const importReason = !hasSchedule
      ? noScheduleReason
      : store.readOnly
        ? readOnlyReason
        : schedule && schedule.rowMode !== "items"
          ? t("schedulesCsv.importReadOnly")
          : !host.importScheduleCsv
            ? t("schedulesCsv.importHint")
            : null;
    const items: PopoverItem[] = [
      {
        label: t("schedules.editSchedule"),
        icon: "pen",
        className: "schedules-edit",
        disabled: Boolean(editReason),
        title: editReason ?? undefined,
        action: () => {
          if (schedule) void openScheduleBuilder(schedule.id).then(() => refresh());
        },
      },
      {
        label: t("schedules.placement.action"),
        icon: "grid",
        disabled: Boolean(placeReason),
        title: placeReason ?? undefined,
        action: openPlacement,
      },
      { separator: true },
      {
        label: t("schedulesCsv.export"),
        icon: "download",
        disabled: Boolean(exportReason),
        title: exportReason ?? t("schedulesCsv.exportHint"),
        action: () => {
          if (schedule) host.exportScheduleCsv?.(schedule.id);
        },
      },
      {
        label: t("schedulesCsv.import"),
        icon: "csv",
        disabled: Boolean(importReason),
        title: importReason ?? t("schedulesCsv.importHint"),
        action: () => {
          if (schedule) host.importScheduleCsv?.(schedule.id);
        },
      },
      { separator: true },
      {
        label: t("menu.view.takeoffSettings"),
        icon: "settings",
        className: "schedules-settings",
        disabled: store.readOnly,
        title: store.readOnly ? t("viewOnly.disabled") : t("takeoffSettings.openTitle"),
        action: () =>
          void Promise.resolve(host.openTakeoffSettings?.("objects")).then(() => refresh()),
      },
    ];
    showPopover(more, items);
  });

  head.append(picker, add, place, more);

  // The template wizard gets its own row above the picker: squeezing it into
  // the head row would crush the table picker at dock widths.
  const wizard = el("button", "btn btn-small schedules-new-job", t("takeoffTemplates.wizard.open"));
  wizard.type = "button";
  wizard.dataset.summaryFocus = "new-job";
  if (store.readOnly) explainDisabled(wizard, readOnlyReason);
  wizard.addEventListener("click", () => void openTakeoffTemplateWizard().then(() => refresh()));

  // The unified takeoff workspace gets its own obvious entry beside the
  // wizard row; it opens read-only in a view-only session, so it is never
  // disabled for that reason.
  const workspace = el(
    "button",
    "btn btn-small schedules-takeoff-workspace",
    t("takeoffDialog.open"),
  );
  workspace.type = "button";
  workspace.dataset.summaryFocus = "takeoff-dialog";
  workspace.addEventListener("click", () => {
    void Promise.resolve(host.openTakeoffDialog?.()).then(() => refresh());
  });

  const saveTemplate = el(
    "button",
    "btn btn-small schedules-save-template",
    t("takeoffTemplates.saveAs.action"),
  );
  saveTemplate.type = "button";
  saveTemplate.dataset.summaryFocus = "save-template";
  if (store.readOnly) explainDisabled(saveTemplate, readOnlyReason);
  saveTemplate.addEventListener(
    "click",
    () => void openSaveAsTemplateDialog().then(() => refresh()),
  );

  const wrap = el("div", "schedules-head-wrap");
  wrap.append(wizard, saveTemplate, workspace, head);
  return wrap;
}
