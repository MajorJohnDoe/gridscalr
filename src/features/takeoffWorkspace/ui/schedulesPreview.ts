import { t, type MessageKey } from "../../../i18n";
import type { PageSize, Project } from "../../../model/types";
import { store } from "../../../state/store";
import { el } from "../../../ui/dom";
import {
  cachedSummary,
  createAndPlaceStandardSchedule,
  createStandardSchedule,
  scheduleEmptyState,
} from "../../schedules";

/** Built-in preview notice and table shown when no saved schedules exist. */

export interface SchedulesPreviewOptions {
  reasonId: string;
  noScheduleReasonId: string;
  readOnly: boolean;
  onSelectSchedule: (scheduleId: string) => void;
  onRefresh: () => void;
  pageSize?: (page: number) => PageSize | undefined;
}

function builtInPreviewTable(summary: ReturnType<typeof cachedSummary>): HTMLElement {
  const wrap = el("div", "schedules-table-wrap tws-sched-preview-wrap");
  wrap.tabIndex = 0;
  wrap.setAttribute("role", "region");
  wrap.setAttribute("aria-label", t("schedules.builtInCaption"));
  const table = el("table", "schedules-table schedules-built-in");
  table.append(el("caption", "schedules-visually-hidden", t("schedules.builtInCaption")));
  const head = el("thead");
  const headRow = el("tr");
  for (const key of ["group", "count", "length", "area", "unit"] as const) {
    const th = el("th", key === "group" || key === "unit" ? "" : "is-numeric");
    th.scope = "col";
    th.textContent = t(`schedules.table.${key}` as MessageKey);
    headRow.append(th);
  }
  head.append(headRow);
  const body = el("tbody");
  for (const row of summary.table.rows) {
    const tr = el("tr", "schedules-row");
    tr.append(
      el("td", "schedules-first-cell", row.label),
      el("td", "is-numeric", String(row.count)),
      el("td", "is-numeric", row.lengthText),
      el("td", "is-numeric", row.areaText),
      el("td", "", row.unit),
    );
    body.append(tr);
  }
  table.append(head, body);
  wrap.append(table);
  return wrap;
}

export function renderSchedulesPreview(
  project: Project,
  options: SchedulesPreviewOptions,
): HTMLElement {
  const summary = cachedSummary(store.revision, project);
  if (!summary.table.rows.length) {
    const empty = scheduleEmptyState({}, { withCreate: false });
    const hint = empty.querySelector<HTMLElement>(".schedules-empty-hint");
    if (hint) hint.id = options.noScheduleReasonId;
    return empty;
  }
  const wrapper = el("div", "tws-sched-preview");
  const notice = el("div", "tws-sched-preview-notice");
  const copy = el("div", "tws-sched-preview-copy");
  const hint = el("p", "tws-sched-preview-hint", t("schedules.preview.hint"));
  hint.id = options.noScheduleReasonId;
  copy.append(el("h3", "tws-sched-preview-title", t("schedules.preview.title")), hint);
  const actions = el("div", "tws-sched-preview-actions");
  const create = el(
    "button",
    "d-btn is-small is-primary tws-sched-preview-create",
  ) as HTMLButtonElement;
  create.type = "button";
  create.id = "tws-sched-preview-create";
  create.dataset.twsAction = "preview-create";
  create.textContent = t("schedules.preview.create");
  create.title = options.readOnly ? t("viewOnly.disabled") : t("schedules.preview.createHint");
  if (options.readOnly) {
    create.disabled = true;
    create.setAttribute("aria-describedby", options.reasonId);
  }
  create.addEventListener("click", () => {
    if (store.readOnly) return;
    const created = createStandardSchedule();
    if (created) options.onSelectSchedule(created.id);
  });
  const createAndPlace = el(
    "button",
    "d-btn is-small tws-sched-preview-create-place",
  ) as HTMLButtonElement;
  createAndPlace.type = "button";
  createAndPlace.id = "tws-sched-preview-create-place";
  createAndPlace.dataset.twsAction = "preview-create-place";
  createAndPlace.textContent = t("schedules.preview.createAndPlace");
  createAndPlace.title = options.readOnly
    ? t("viewOnly.disabled")
    : t("schedules.preview.createAndPlaceHint");
  if (options.readOnly) {
    createAndPlace.disabled = true;
    createAndPlace.setAttribute("aria-describedby", options.reasonId);
  }
  createAndPlace.addEventListener("click", () => {
    if (store.readOnly) return;
    void createAndPlaceStandardSchedule({
      refresh: options.onRefresh,
      pageSize: options.pageSize,
    }).then((created) => {
      if (created) options.onSelectSchedule(created.id);
    });
  });
  actions.append(create, createAndPlace);
  notice.append(copy, actions);
  wrapper.append(notice, builtInPreviewTable(summary));
  return wrapper;
}
