import { t, type MessageKey } from "../../../i18n";
import type { Project, ScheduleDefinition } from "../../../model/types";
import type { ScheduleViewState } from "../../../model/scheduleView";
import type { ResolvedScheduleView, ScheduleResult } from "../../schedules";
import { clear, el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import { takeoffWorkspaceRowUnderlag } from "../model/underlag";
import {
  underlagBasicsRows,
  underlagExcludedGroupCount,
  underlagExcludedReason,
  underlagExcludedSamples,
  underlagExcludedTotalText,
  underlagFootnote,
  underlagIncludedValue,
  underlagSourceLabel,
  underlagSourceTone,
  underlagSubtitle,
  underlagTitle,
} from "./underlagCopy";
import { underlagNoticeLines, underlagSpaceAreaSummary } from "./underlagNotices";
import { renderUnderlagActions, type UnderlagActionHandlers } from "./underlagActions";
import { disposeSpaceLinkPicker, renderSpaceLinkPicker } from "./spaceLinkPicker";
import type { TakeoffRowUnderlag, TakeoffRowUnderlagExcludedGroup } from "../model/underlag";

/**
 * Radens underlag inspector for the selected Mängdscheman row: derived
 * identity/source, notices, basics kv, included entries, separated row vs
 * schedule-scope exclusions, space area summary and truthful footnote. All
 * values come from `takeoffWorkspaceRowUnderlag`; no mutations or recompute.
 */

export interface SchedulesInspectorState {
  project: Project | null | undefined;
  schedule: ScheduleDefinition | null | undefined;
  view?: ResolvedScheduleView | Partial<ScheduleViewState> | null;
  result?: ScheduleResult | null;
  rowId: string | null;
  readOnly?: boolean;
  reasonId?: string;
  onReveal?: UnderlagActionHandlers["onReveal"];
  onOpenProperties?: UnderlagActionHandlers["onOpenProperties"];
  onOpenSpace?: UnderlagActionHandlers["onOpenSpace"];
  onRowSpaceLink?: (rowId: string, targetSpaceId: string | null) => void;
}

function appendEmpty(container: HTMLElement, text: string): void {
  container.append(el("p", "insp-empty tws-underlag-empty", text));
}

function appendNotices(container: HTMLElement, underlag: TakeoffRowUnderlag): void {
  for (const line of underlagNoticeLines(underlag)) {
    const warning = line.severity === "warning";
    const notice = el("div", `d-notice tws-underlag-notice${warning ? " is-warn" : ""}`);
    notice.dataset.noticeCode = line.code;
    notice.dataset.severity = line.severity;
    const mark = el("span", "tws-underlag-notice-icon");
    mark.setAttribute("aria-hidden", "true");
    mark.innerHTML = icon(warning ? "warning" : "info", 14);
    notice.append(mark, el("span", "tws-underlag-notice-text", line.text));
    container.append(notice);
  }
}

function appendBasics(container: HTMLElement, underlag: TakeoffRowUnderlag): void {
  const rows = underlagBasicsRows(underlag);
  if (!rows.length) return;
  const card = el("div", "insp-card tws-underlag-basics");
  const list = el("dl", "kv");
  for (const row of rows) {
    list.append(el("dt", "", row.label), el("dd", row.invalid ? "is-invalid" : "", row.value));
  }
  card.append(list);
  container.append(card);
}

function appendIncluded(container: HTMLElement, underlag: TakeoffRowUnderlag): void {
  const section = el("div", "insp-section tws-underlag-included");
  const title = el("div", "insp-section-title");
  title.append(
    el("span", "", t("takeoffWorkspace.inspector.included")),
    el("span", "count", String(underlag.included.length)),
  );
  section.append(title);
  if (!underlag.included.length) {
    section.append(el("p", "tws-underlag-none", t("takeoffWorkspace.inspector.includedEmpty")));
    container.append(section);
    return;
  }
  const list = el("ul", "tws-underlag-entries");
  for (const entry of underlag.included) {
    const classes = ["tws-underlag-entry"];
    if (entry.kind === "manualArea") classes.push("is-manual");
    if (entry.subtract) classes.push("is-subtract");
    const item = el("li", classes.join(" "));
    item.dataset.kind = entry.kind;
    item.dataset.entityId = entry.entityId;
    item.dataset.subtract = String(entry.subtract);
    item.append(el("span", "tws-underlag-entry-label", entry.label));
    const value = underlagIncludedValue(entry);
    if (value) item.append(el("span", "tws-underlag-entry-value", value));
    list.append(item);
  }
  section.append(list);
  container.append(section);
}

function excludedScope(
  scope: TakeoffRowUnderlagExcludedGroup["scope"],
  groups: readonly TakeoffRowUnderlagExcludedGroup[],
  source: TakeoffRowUnderlag["source"],
  titleKey: MessageKey,
  hintKey: MessageKey,
  emptyKey: MessageKey,
): HTMLElement {
  const wrap = el("div", "tws-underlag-scope");
  wrap.dataset.scope = scope;
  const head = el("div", "tws-underlag-scope-head");
  head.append(el("span", "tws-underlag-scope-title", t(titleKey)));
  const total = underlagExcludedTotalText(groups, scope, source);
  if (total) head.append(el("span", "tws-underlag-scope-count", total));
  wrap.append(head, el("p", "tws-underlag-scope-hint", t(hintKey)));
  if (!groups.length) {
    wrap.append(el("p", "tws-underlag-none", t(emptyKey)));
    return wrap;
  }
  const list = el("ul", "tws-underlag-excluded-list");
  for (const group of groups) {
    const item = el("li", "tws-underlag-excluded-group");
    item.dataset.reason = group.reason;
    item.dataset.scope = scope;
    const groupHead = el("div", "tws-underlag-group-head");
    const chip = el("span", "tws-underlag-chip");
    const dot = el("span", "tws-underlag-chip-dot");
    dot.setAttribute("aria-hidden", "true");
    chip.append(dot, el("span", "", underlagExcludedReason(group.reason, scope)));
    groupHead.append(
      chip,
      el("span", "tws-underlag-group-count", underlagExcludedGroupCount(group, scope, source)),
    );
    item.append(groupHead);
    const samples = underlagExcludedSamples(group);
    if (samples) item.append(el("p", "tws-underlag-group-samples", samples));
    list.append(item);
  }
  wrap.append(list);
  return wrap;
}

function appendExcluded(container: HTMLElement, underlag: TakeoffRowUnderlag): void {
  const section = el("div", "insp-section tws-underlag-excluded");
  section.append(el("div", "insp-section-title", t("takeoffWorkspace.inspector.excluded")));
  section.append(
    excludedScope(
      "row",
      underlag.excluded.row,
      underlag.source,
      "takeoffWorkspace.inspector.excluded.rowTitle",
      "takeoffWorkspace.inspector.excluded.rowHint",
      "takeoffWorkspace.inspector.excluded.rowEmpty",
    ),
  );
  section.append(
    excludedScope(
      "schedule",
      underlag.excluded.schedule,
      underlag.source,
      "takeoffWorkspace.inspector.excluded.scheduleTitle",
      "takeoffWorkspace.inspector.excluded.scheduleHint",
      "takeoffWorkspace.inspector.excluded.scheduleEmpty",
    ),
  );
  container.append(section);
}

function appendSpaceArea(container: HTMLElement, underlag: TakeoffRowUnderlag): void {
  const area = underlag.spaceArea;
  if (!area) return;
  const summary = underlagSpaceAreaSummary(area);
  const section = el("div", "insp-section tws-underlag-space-area");
  section.append(el("div", "insp-section-title", t("takeoffWorkspace.inspector.spaceArea.title")));
  const card = el("div", "insp-card tws-underlag-space-card");
  const head = el("div", "tws-underlag-space-head");
  const pillClass = summary.pillClass
    ? `d-pill tws-underlag-space-source ${summary.pillClass}`
    : "d-pill tws-underlag-space-source";
  head.append(
    el("strong", "tws-underlag-space-value", summary.areaText),
    el("span", pillClass, summary.sourceLabel),
  );
  card.append(head);
  for (const warning of summary.warnings) {
    card.append(el("p", "tws-underlag-space-warning", warning));
  }
  if (summary.lines.length) {
    const lines = el("ul", "tws-underlag-space-lines");
    for (const line of summary.lines) {
      lines.append(el("li", "tws-underlag-space-line", line));
    }
    card.append(lines);
  }
  section.append(card);
  container.append(section);
}

export function renderSchedulesInspector(
  container: HTMLElement,
  state: SchedulesInspectorState,
): void {
  disposeSpaceLinkPicker(container);
  clear(container);
  container.append(
    el("div", "insp-overline tws-underlag-overline", t("takeoffWorkspace.help.rowTrace")),
  );
  if (!state.project || !state.schedule) {
    appendEmpty(container, t("takeoffWorkspace.inspector.emptyNoSchedule"));
    return;
  }
  if (typeof state.rowId !== "string" || !state.rowId.trim()) {
    appendEmpty(container, t("takeoffWorkspace.inspector.emptyNoRow"));
    return;
  }
  const underlag = takeoffWorkspaceRowUnderlag({
    project: state.project,
    schedule: state.schedule,
    view: state.view ?? undefined,
    result: state.result ?? undefined,
    rowId: state.rowId,
  });
  if (!underlag) {
    appendEmpty(container, t("takeoffWorkspace.inspector.emptyNoRow"));
    return;
  }
  const titleRow = el("div", "insp-title-row tws-underlag-title-row");
  titleRow.append(
    el("h3", "", underlagTitle(underlag)),
    el(
      "span",
      `d-pill tws-underlag-source ${underlagSourceTone(underlag.source)}`,
      underlagSourceLabel(underlag.source),
    ),
  );
  container.append(titleRow);
  const subtitle = underlagSubtitle(underlag);
  if (subtitle) container.append(el("p", "insp-sub tws-underlag-sub", subtitle));
  appendNotices(container, underlag);
  appendBasics(container, underlag);
  appendIncluded(container, underlag);
  appendExcluded(container, underlag);
  appendSpaceArea(container, underlag);
  renderUnderlagActions(container, underlag, {
    onReveal: (target) => {
      disposeSpaceLinkPicker(container);
      state.onReveal?.(target);
    },
    onOpenProperties: (target) => {
      disposeSpaceLinkPicker(container);
      state.onOpenProperties?.(target);
    },
    onOpenSpace: (target) => {
      disposeSpaceLinkPicker(container);
      state.onOpenSpace?.(target);
    },
  });
  renderSpaceLinkPicker(container, {
    project: state.project,
    source: underlag.source,
    link: underlag.link,
    rowId: underlag.rowId,
    readOnly: state.readOnly,
    reasonId: state.reasonId,
    onChoose: state.onRowSpaceLink,
  });
  container.append(
    el("p", "insp-footnote tws-underlag-footnote", underlagFootnote(underlag.source)),
  );
}
