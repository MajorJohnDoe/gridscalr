import { el } from "../../../ui/dom";
import { t } from "../../../i18n";
import type { Project, ScheduleDefinition } from "../../../model/types";
import { computeSchedule, scheduleDisplayEntries } from "../model";
import type { ScheduleDraft } from "../model";
import {
  scheduleCaption,
  scheduleEmptyRow,
  scheduleFootRow,
  scheduleGroupRowElement,
  scheduleHead,
  scheduleRowElement,
  scheduleTotalRow,
} from "./tableParts";

/**
 * The builder's live preview: a V5 `Förhandsvisning` block whose table uses the
 * same engine the panel uses. It covers the first 20 display entries of the
 * unsaved definition and its totals still cover every filtered row, so a
 * preview cannot flatter the real table.
 */

const PREVIEW_ROWS = 20;

function previewDefinition(draft: ScheduleDraft): ScheduleDefinition {
  const now = new Date().toISOString();
  return {
    id: draft.id ?? "schedule_preview",
    name: draft.name,
    source: draft.source,
    rowMode: draft.rowMode,
    columns: draft.columns,
    filters: draft.filters,
    ...(draft.groupBy ? { groupBy: draft.groupBy } : {}),
    ...(draft.sort.length ? { sort: draft.sort } : {}),
    ...(draft.totals.length ? { totals: draft.totals } : {}),
    createdAt: now,
    updatedAt: now,
  };
}

export interface BuilderPreview {
  element: HTMLElement;
  update: (draft: ScheduleDraft) => void;
}

export function createPreview(getProject: () => Project): BuilderPreview {
  const element = el(
    "section",
    "d-block d-builder-rail-card schedules-builder-section schedules-builder-preview",
  );
  const title = el("h3", "d-section-title schedules-builder-title", t("schedules.builder.preview"));
  const count = el("span", "d-tiny d-muted schedules-builder-count", "");
  const head = el("div", "d-head-row d-builder-section-head schedules-builder-section-head");
  head.append(title, count);
  const body = el("div", "d-builder-preview-body d-table-wrap schedules-preview-body");
  body.tabIndex = 0;
  body.setAttribute("role", "region");
  body.setAttribute("aria-label", t("schedules.builder.preview"));
  element.append(head, body);

  const update = (draft: ScheduleDraft) => {
    const result = computeSchedule(getProject(), previewDefinition(draft));
    const entries = scheduleDisplayEntries(result).slice(0, PREVIEW_ROWS);
    count.textContent = t("schedules.builder.previewCount", {
      shown: entries.length,
      total: result.rowCount,
    });
    body.replaceChildren();
    const table = el("table", "d-table schedules-preview-table");
    table.style.minWidth = `${Math.max(320, result.columns.length * 84)}px`;
    table.append(scheduleCaption(t("schedules.builder.previewCaption", { name: draft.name })));
    const thead = el("thead");
    thead.append(scheduleHead(result.columns));
    const tbody = el("tbody");
    if (!entries.length) {
      tbody.append(scheduleEmptyRow(result.columns.length, t("schedules.table.noRows")));
    } else {
      for (const entry of entries) {
        tbody.append(
          entry.type === "group"
            ? scheduleGroupRowElement(entry.group, result.columns.length)
            : scheduleRowElement(entry.row, result.columns),
        );
      }
    }
    table.append(thead, tbody);
    if (result.totals.length) {
      const tfoot = el("tfoot");
      tfoot.append(scheduleTotalRow(result.totals, result.columns));
      const foot = scheduleFootRow(result.totals, result.columns);
      if (foot) tfoot.append(foot);
      table.append(tfoot);
    }
    body.append(table);
    if (result.invalidFields.length) {
      const warning = el("p", "d-notice is-warn", t("schedules.invalidWarning"));
      body.append(warning);
    }
  };

  return { element, update };
}
