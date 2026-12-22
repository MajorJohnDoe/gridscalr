import { t } from "../../../i18n";
import { pageDisplayName, pageNumber } from "../../../model/pages";
import type { PageId, PageSize, ScheduleDefinition } from "../../../model/types";
import { findItem } from "../../../model/layers";
import { store } from "../../../state/store";
import { el, option } from "../../../ui/dom";
import { toast } from "../../../ui/toast";
import { TEXT_FONT_STACK } from "../../../model/text";
import type { MeasureText } from "../layout";
import { estimateTextWidth } from "../layout";
import { createSchedule, findSchedule, standardScheduleDraft } from "../model";
import {
  createPlacement,
  resolvePlacementWidthMm,
  updatePlacement,
  type PlacementResult,
} from "../placement";
import { setSummarySelectedScheduleId } from "./state";
import { openDlg, v5Check, v5Field, v5Notice, v5Stack } from "../../dialogHost";
import { placementNumberInput as numberInput } from "./placementInputs";

/**
 * Placement dialogs: **Place on drawing…** from the Takeoff tab and the
 * takeoff table list, **Change row range…** from the inspector or the context
 * menu, and the standard-table actions of the empty Takeoff tab. Placement
 * options are collected before anything is written, so create-and-place is one
 * store mutation and cancelling writes nothing.
 */

const MM_PER_POINT = 25.4 / 72;

export interface PlacementHost {
  goToPage?: (page: number) => void;
  refresh?: () => void;
  pageSize?: (page: number) => PageSize | undefined;
}

/** The placement dialog's answers, collected before anything is stored. */
export interface PlacementOptions {
  pageId: PageId;
  /** Box width in page points. */
  width: number;
  rowStart: number;
  rowLimit: number | null;
  showHeader: boolean;
  showTotals: boolean;
  pageSize?: PageSize;
}

/** Canvas-backed text metrics for the inspector's overflow warning. */
let cachedMeasure: MeasureText | null = null;
export function placementMeasure(): MeasureText {
  if (cachedMeasure) return cachedMeasure;
  if (typeof document === "undefined") return estimateTextWidth;
  const context = document.createElement("canvas").getContext("2d");
  if (!context) return estimateTextWidth;
  cachedMeasure = (text, size, bold) => {
    context.font = `${bold ? 700 : 400} ${Math.max(1, size)}px ${TEXT_FONT_STACK}`;
    return context.measureText(text).width;
  };
  return cachedMeasure;
}

/**
 * Collects the placement answers for a named table without writing anything.
 * The schedule does not need to exist yet, so create-and-place can reuse it.
 */
function placementOptions(
  scheduleName: string,
  host: PlacementHost,
): Promise<PlacementOptions | null> {
  const project = store.project;
  if (!project || store.readOnly) return Promise.resolve(null);
  if (!project.pages.length) {
    toast(t("schedules.placement.noPages"), "warning");
    return Promise.resolve(null);
  }

  const currentPageId =
    project.pages[Math.min(project.pages.length - 1, Math.max(0, store.ui.page - 1))]?.id ??
    project.pages[0].id;
  const body = v5Stack("schedules-placement");
  body.append(el("p", "d-lead", t("schedules.placement.intro", { name: scheduleName })));
  const pageSelect = el("select", "d-select schedules-placement-page");
  pageSelect.setAttribute("aria-label", t("schedules.placement.page"));
  for (const page of project.pages) {
    pageSelect.append(
      option(
        page.id,
        pageDisplayName(project, page.id) ||
          t("schedules.pageOnly", { page: pageNumber(project, page.id) }),
        page.id === currentPageId,
      ),
    );
  }
  pageSelect.value = currentPageId;

  const pageWidthMm = (() => {
    const size = host.pageSize?.(pageNumber(project, currentPageId));
    return Math.round((size?.width ?? 842) * MM_PER_POINT);
  })();
  const widthInput = numberInput(
    String(resolvePlacementWidthMm(project)),
    30,
    Math.max(30, pageWidthMm - 20),
    t("schedules.placement.width"),
    "schedules-placement-width",
  );
  const widthField = v5Field(t("schedules.placement.width"), widthInput, {
    hint: t("schedules.placement.widthHint"),
  });

  const allRows = v5Check(t("schedules.placement.allRows"), true, () => undefined, {
    className: "schedules-placement-all-rows",
  });
  const startInput = numberInput(
    "1",
    1,
    100000,
    t("schedules.placement.rowStart"),
    "schedules-placement-row-start",
  );
  const limitInput = numberInput(
    "20",
    1,
    10000,
    t("schedules.placement.rowLimit"),
    "schedules-placement-row-limit",
  );
  startInput.disabled = true;
  limitInput.disabled = true;
  allRows.input.addEventListener("change", () => {
    startInput.disabled = allRows.input.checked;
    limitInput.disabled = allRows.input.checked;
  });
  const rangeRow = el("div", "d-grid-2 schedules-placement-range");
  rangeRow.append(
    v5Field(t("schedules.placement.rowStart"), startInput),
    v5Field(t("schedules.placement.rowLimit"), limitInput),
  );

  const header = v5Check(t("schedules.placement.showHeader"), true, () => undefined, {
    className: "schedules-placement-header",
  });
  const totals = v5Check(t("schedules.placement.showTotals"), false, () => undefined, {
    className: "schedules-placement-totals",
  });
  const checks = el("div", "d-card d-card-pad schedules-placement-options");
  const checksStack = el("div", "d-stack");
  checksStack.append(allRows.element, rangeRow, header.element, totals.element);
  checks.append(checksStack);
  body.append(
    v5Field(t("schedules.placement.page"), pageSelect),
    widthField,
    checks,
    el("p", "d-hint schedules-placement-hint", t("schedules.placement.hint")),
  );

  return openDlg({
    title: t("schedules.placement.title"),
    subtitle: scheduleName,
    icon: "schedule",
    archetype: "form",
    className: "schedules-placement-window",
    body,
    actions: [
      { label: t("common.cancel"), value: "__cancel__", ghost: true },
      { label: t("schedules.placement.place"), value: "save", primary: true },
    ],
    onValidate: () => {
      const width = Number(widthInput.value);
      if (!Number.isFinite(width) || width < 30) return t("schedules.placement.invalidWidth");
      if (!allRows.input.checked) {
        const start = Number(startInput.value);
        const limit = Number(limitInput.value);
        if (!Number.isInteger(start) || start < 1) return t("schedules.placement.invalidRange");
        if (!Number.isInteger(limit) || limit < 1) return t("schedules.placement.invalidRange");
      }
      return null;
    },
  }).then((value) => {
    if (value !== "save") return null;
    const pageId = pageSelect.value as PageId;
    if (!project.pages.some((page) => page.id === pageId)) return null;
    return {
      pageId,
      width: Math.max(30, Number(widthInput.value)) / MM_PER_POINT,
      rowStart: allRows.input.checked ? 0 : Number(startInput.value) - 1,
      rowLimit: allRows.input.checked ? null : Number(limitInput.value),
      showHeader: header.input.checked,
      showTotals: totals.input.checked,
      pageSize: host.pageSize?.(pageNumber(project, pageId)),
    };
  });
}

function finishPlacement(
  result: PlacementResult,
  options: PlacementOptions,
  host: PlacementHost,
  message: string,
): void {
  const project = store.project;
  if (project) host.goToPage?.(pageNumber(project, options.pageId));
  store.setSelection({ layerId: result.layerId, itemId: result.item.id });
  toast(message, "success");
  host.refresh?.();
}

export function openPlacementDialog(scheduleId: string, host: PlacementHost = {}): Promise<void> {
  const project = store.project;
  if (!project || store.readOnly) return Promise.resolve();
  const schedule = findSchedule(project, scheduleId);
  if (!schedule) return Promise.resolve();
  return placementOptions(schedule.name, host).then((options) => {
    if (!options) return;
    const current = store.project;
    if (!current || store.readOnly) return;
    let created: PlacementResult | null = null;
    store.mutate((entry) => {
      created = createPlacement(entry, {
        scheduleId,
        ...options,
        layerName: t("schedules.placement.layerName"),
      });
    }, "change");
    const result = created as PlacementResult | null;
    if (!result) {
      toast(t("schedules.placement.failed"), "warning");
      return;
    }
    finishPlacement(
      result,
      options,
      host,
      t("schedules.placement.placed", { name: schedule.name }),
    );
  });
}

/**
 * Creates the standard takeoff table and selects it. One store mutation, so one
 * undo step removes it; the panel reports it and repaints.
 */
export function createStandardSchedule(): ScheduleDefinition | null {
  const project = store.project;
  if (!project || store.readOnly) return null;
  let created: ScheduleDefinition | null = null;
  store.mutate((current) => {
    created = createSchedule(current, standardScheduleDraft(current)).schedule;
  }, "change");
  const schedule = created as ScheduleDefinition | null;
  if (schedule) setSummarySelectedScheduleId(schedule.id);
  return schedule;
}

/**
 * Creates the standard takeoff table and places it in one store mutation. The
 * placement answers are collected first, so cancelling the dialog writes
 * nothing and one undo removes both the table and its placement.
 */
export function createAndPlaceStandardSchedule(
  host: PlacementHost = {},
): Promise<ScheduleDefinition | null> {
  const project = store.project;
  if (!project || store.readOnly) return Promise.resolve(null);
  const requestedName = standardScheduleDraft(project).name;
  return placementOptions(requestedName, host).then((options) => {
    if (!options) return null;
    const current = store.project;
    if (!current || store.readOnly) return null;
    let created: { schedule: ScheduleDefinition; placement: PlacementResult } | null = null;
    store.mutate((entry) => {
      const schedule = createSchedule(entry, standardScheduleDraft(entry)).schedule;
      if (!schedule) return;
      const placement = createPlacement(entry, {
        scheduleId: schedule.id,
        ...options,
        layerName: t("schedules.placement.layerName"),
      });
      // A valid schedule id and page make placement fail only on a bug, so the
      // table and its placement are always written by this one mutation.
      if (placement) created = { schedule, placement };
    }, "change");
    const done = created as { schedule: ScheduleDefinition; placement: PlacementResult } | null;
    if (!done) {
      toast(t("schedules.placement.failed"), "warning");
      return null;
    }
    setSummarySelectedScheduleId(done.schedule.id);
    finishPlacement(done.placement, options, host, t("schedules.standard.created"));
    return done.schedule;
  });
}

export function openRowRangeDialog(itemId: string, host: PlacementHost = {}): Promise<void> {
  const project = store.project;
  if (!project || store.readOnly) return Promise.resolve();
  const found = findItem(project, itemId);
  if (!found || found.item.kind !== "schedule") return Promise.resolve();
  const schedule = findSchedule(project, found.item.scheduleId);
  const item = found.item;
  const body = v5Stack("schedules-placement schedules-placement-range");
  if (schedule)
    body.append(el("p", "d-lead", t("schedules.placement.intro", { name: schedule.name })));
  else body.append(v5Notice("warn", t("schedules.placement.missing")));
  const allRows = v5Check(
    t("schedules.placement.allRows"),
    item.rowLimit === undefined,
    () => undefined,
    {
      className: "schedules-placement-all-rows",
    },
  );
  const startInput = numberInput(
    String((item.rowStart ?? 0) + 1),
    1,
    100000,
    t("schedules.placement.rowStart"),
    "schedules-placement-row-start",
  );
  const limitInput = numberInput(
    item.rowLimit ? String(item.rowLimit) : "20",
    1,
    10000,
    t("schedules.placement.rowLimit"),
    "schedules-placement-row-limit",
  );
  startInput.disabled = allRows.input.checked;
  limitInput.disabled = allRows.input.checked;
  allRows.input.addEventListener("change", () => {
    startInput.disabled = allRows.input.checked;
    limitInput.disabled = allRows.input.checked;
  });
  const rangeRow = el("div", "d-grid-2 schedules-placement-range");
  rangeRow.append(
    v5Field(t("schedules.placement.rowStart"), startInput),
    v5Field(t("schedules.placement.rowLimit"), limitInput),
  );
  const header = v5Check(
    t("schedules.placement.showHeader"),
    item.showHeader !== false,
    () => undefined,
    { className: "schedules-placement-header" },
  );
  const totals = v5Check(
    t("schedules.placement.showTotals"),
    item.showTotals === true,
    () => undefined,
    { className: "schedules-placement-totals" },
  );
  const card = el("div", "d-card d-card-pad d-stack schedules-placement-options");
  card.append(allRows.element, rangeRow, header.element, totals.element);
  body.append(card);

  return openDlg({
    title: t("schedules.placement.rangeTitle"),
    subtitle: schedule?.name,
    icon: "schedule",
    archetype: "form",
    className: "schedules-placement-window",
    body,
    actions: [
      { label: t("common.cancel"), value: "__cancel__", ghost: true },
      { label: t("common.save"), value: "save", primary: true },
    ],
    onValidate: () => {
      if (allRows.input.checked) return null;
      const start = Number(startInput.value);
      const limit = Number(limitInput.value);
      if (!Number.isInteger(start) || start < 1) return t("schedules.placement.invalidRange");
      if (!Number.isInteger(limit) || limit < 1) return t("schedules.placement.invalidRange");
      return null;
    },
  }).then((value) => {
    if (value !== "save") return;
    let changed = false;
    store.mutate((project) => {
      changed = updatePlacement(project, itemId, {
        rowStart: allRows.input.checked ? 0 : Number(startInput.value) - 1,
        rowLimit: allRows.input.checked ? null : Number(limitInput.value),
        showHeader: header.input.checked,
        showTotals: totals.input.checked,
      });
    }, "change");
    if (!changed) {
      toast(t("schedules.placement.failed"), "warning");
      return;
    }
    host.refresh?.();
  });
}
