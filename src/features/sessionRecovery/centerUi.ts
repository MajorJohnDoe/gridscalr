import { t } from "../../i18n";
import { formatDate, formatNumber } from "../../i18n/format";
import { el } from "../../ui/dom";
import { nextDlgNavIndex, openDlg, v5Empty, v5Notice, v5Stack, v5TableHead } from "../dialogHost";
import type { RecoverableEntry } from "./recovery";
import type { RecoveryKind, RecoveryRecord } from "./record";
import { RECOVERY_BUDGET, recoveryBudgetBar, serializedBytes } from "./budget";
import {
  baseVersionLabelKey,
  defaultCenterTab,
  entriesForKind,
  findCenterEntry,
  groupRecoveryEntries,
  needsRestoreConfirmation,
  type RecoveryCenterChoice,
  type RecoveryProjectGroup,
} from "./centerModel";

function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return t("recoveryCenter.sizeBytes", { size: formatNumber(bytes, 0) });
  }
  if (bytes < 1024 * 1024) {
    return t("recoveryCenter.sizeKilobytes", { size: formatNumber(bytes / 1024, 1) });
  }
  return t("recoveryCenter.sizeMegabytes", { size: formatNumber(bytes / (1024 * 1024), 1) });
}

function entryTitle(entry: RecoverableEntry): string {
  if (entry.record.kind === "checkpoint") {
    return entry.record.label || t("sessionRecovery.checkpointFallback");
  }
  return t("recoveryCenter.autosaveLabel");
}

/** Header subtitle for delete/older-restore confirmations in the recovery center. */
export function recoveryConfirmSubtitle(record: RecoveryRecord): string {
  return t("dialogs.confirmSubtitle", {
    name: record.projectName,
    context: t(
      record.kind === "checkpoint"
        ? "recoveryCenter.checkpointLabel"
        : "recoveryCenter.autosaveLabel",
    ),
  });
}

function instanceLabel(entry: RecoverableEntry): string {
  return t("recoveryCenter.instanceLabel", {
    instance: entry.record.instanceId.slice(0, 8),
    version: entry.record.appVersion,
  });
}

function statePill(entry: RecoverableEntry): HTMLElement {
  const kind =
    entry.state === "current"
      ? "is-success"
      : entry.state === "older" || entry.state === "unknown"
        ? "is-warn"
        : "is-neutral";
  return el("span", `d-pill ${kind}`, t(baseVersionLabelKey(entry.state)));
}

function entryRow(entry: RecoverableEntry, selected: string | null): HTMLTableRowElement {
  const tr = el("tr", "recovery-row");
  tr.dataset.recordId = entry.record.id;
  if (entry.record.id === selected) tr.classList.add("is-selected");
  const record = el("td");
  const label = el("label", "d-check recovery-select");
  const radio = el("input");
  radio.type = "radio";
  radio.name = "recovery-center-choice";
  radio.value = entry.record.id;
  radio.checked = entry.record.id === selected;
  label.append(radio, el("span", "d-strong", entryTitle(entry)));
  record.append(label);
  const kind = entry.record.kind === "checkpoint" ? "checkpoint" : "autosave";
  const typeCell = el("td");
  typeCell.append(
    el(
      "span",
      `d-pill${kind === "autosave" ? " is-accent" : ""}`,
      t(kind === "autosave" ? "recoveryCenter.autosaveLabel" : "recoveryCenter.checkpointLabel"),
    ),
  );
  const stateCell = el("td");
  stateCell.append(statePill(entry));
  tr.append(
    record,
    typeCell,
    el("td", "", formatDate(entry.record.savedAt, { dateStyle: "medium", timeStyle: "short" })),
    el("td", "num", formatBytes(serializedBytes(entry.record))),
    stateCell,
  );
  return tr;
}

function projectSection(group: RecoveryProjectGroup, selected: string | null): HTMLElement {
  const section = el("section", "d-card recovery-project");
  const header = el("div", "d-card-head recovery-project-header");
  const path = el(
    "span",
    "d-hint recovery-project-path",
    group.projectPath ?? t("recoveryCenter.unsavedPath"),
  );
  if (group.projectPath) path.title = group.projectPath;
  const bytes = group.instances.reduce(
    (total, instance) =>
      total + instance.entries.reduce((sum, entry) => sum + serializedBytes(entry.record), 0),
    0,
  );
  header.append(
    el("h3", "d-grow recovery-project-title", group.projectName),
    el(
      "span",
      "d-pill recovery-project-size",
      t("recoveryCenter.projectStored", { size: formatBytes(bytes) }),
    ),
  );
  const pad = el("div", "d-card-pad");
  pad.append(path);
  for (const instance of group.instances) {
    pad.append(
      el("h4", "d-section-title recovery-instance-title", instanceLabel(instance.entries[0])),
    );
    const table = el("table", "d-table recovery-list");
    const thead = el("thead");
    thead.append(
      v5TableHead([
        t("recoveryCenter.recordColumn"),
        t("recoveryCenter.typeColumn"),
        t("recoveryCenter.savedColumn"),
        t("recoveryCenter.sizeColumn"),
        t("recoveryCenter.stateColumn"),
      ]),
    );
    const tbody = el("tbody");
    for (const entry of instance.entries) tbody.append(entryRow(entry, selected));
    table.append(thead, tbody);
    const wrap = el("div", "d-table-wrap");
    wrap.append(table);
    pad.append(wrap);
  }
  section.append(header, pad);
  return section;
}

function budgetBar(entries: readonly RecoverableEntry[]): HTMLElement {
  const bar = recoveryBudgetBar(entries.map((entry) => entry.record));
  const wrap = el("div", "d-card recovery-budget");
  const pad = el("div", "d-card-pad d-stack");
  const track = el("div", "d-progress recovery-budget-bar");
  track.setAttribute("role", "progressbar");
  track.setAttribute("aria-label", t("recoveryCenter.budgetBarLabel"));
  track.setAttribute("aria-valuemin", "0");
  track.setAttribute("aria-valuemax", "100");
  track.setAttribute("aria-valuenow", String(Math.round(bar.usedPercent)));
  const autosave = el("span", "recovery-budget-autosave");
  autosave.style.width = `${bar.autosavePercent}%`;
  autosave.title = `${t("recoveryCenter.autosaveLabel")}: ${formatBytes(bar.autosaveBytes)}`;
  const checkpoint = el("span", "recovery-budget-checkpoint");
  checkpoint.style.width = `${bar.checkpointPercent}%`;
  checkpoint.title = `${t("recoveryCenter.checkpointLabel")}: ${formatBytes(bar.checkpointBytes)}`;
  track.append(autosave, checkpoint);
  pad.append(
    el(
      "p",
      "d-hint recovery-storage",
      t("recoveryCenter.storageUsage", {
        used: formatBytes(bar.totalBytes),
        budget: formatBytes(RECOVERY_BUDGET.totalBytes),
      }),
    ),
    track,
  );
  wrap.append(pad);
  return wrap;
}

function howItWorks(): HTMLElement {
  const how = el("details", "d-card recovery-how");
  how.append(el("summary", "d-card-head", t("recoveryCenter.howItWorks")));
  const howBody = el("div", "d-card-pad d-stack");
  howBody.append(
    el("p", "d-hint", t("recoveryCenter.autosaveExplanation")),
    el("p", "d-hint", t("recoveryCenter.checkpointExplanation")),
    el("p", "d-hint", t("recoveryCenter.budgetNote")),
  );
  how.append(howBody);
  return how;
}

/**
 * Lists every autosave record and structural checkpoint per project and app
 * instance. Restore and delete return the selected record; the caller performs
 * the confirmed action so storage stays outside the DOM layer. Nothing is
 * selected on a fresh open, so the actions stay inert until the user picks a
 * record. Opened from Preferences it shows no second footer Close button: the
 * Preferences window behind it owns that affordance.
 */
export async function openRecoveryCenter(
  entries: readonly RecoverableEntry[],
  options: { selectedId?: string | null; fromPreferences?: boolean } = {},
): Promise<RecoveryCenterChoice> {
  const allGroups = groupRecoveryEntries(entries);
  let tab: RecoveryKind = defaultCenterTab(entries, options.selectedId ?? null);
  let selected: string | null =
    options.selectedId && findCenterEntry(allGroups, options.selectedId)
      ? options.selectedId
      : null;
  const body = v5Stack("recovery-center");
  body.append(el("p", "d-copy", t("recoveryCenter.intro")));
  body.append(budgetBar(entries));

  if (!entries.length) {
    const empty = v5Empty("refresh", t("recoveryCenter.emptyTitle"), t("recoveryCenter.emptyNote"));
    empty.classList.add("recovery-empty");
    body.append(empty);
    await openDlg({
      title: t("recoveryCenter.title"),
      subtitle: t("recoveryCenter.subtitle"),
      icon: "refresh",
      archetype: "standard",
      className: "recovery-center-dialog recovery-center",
      body,
      actions: options.fromPreferences ? [] : [{ label: t("common.close"), value: "close" }],
    });
    return { action: "cancel", record: null };
  }

  body.append(howItWorks());

  const tabs = el("div", "d-seg recovery-tabs");
  tabs.setAttribute("role", "tablist");
  tabs.setAttribute("aria-label", t("recoveryCenter.title"));
  const tabButtons = new Map<RecoveryKind, HTMLButtonElement>();
  for (const kind of ["autosave", "checkpoint"] as const) {
    const button = el(
      "button",
      "recovery-tab",
      t(kind === "autosave" ? "recoveryCenter.tabAutosaves" : "recoveryCenter.tabCheckpoints"),
    );
    button.type = "button";
    button.id = `recovery-tab-${kind}`;
    button.setAttribute("role", "tab");
    button.setAttribute("aria-controls", "recovery-center-list");
    button.dataset.kind = kind;
    tabButtons.set(kind, button);
    tabs.append(button);
  }
  tabs.addEventListener("keydown", (event) => {
    const kinds = ["autosave", "checkpoint"] as const;
    const nextIndex = nextDlgNavIndex(kinds.indexOf(tab), kinds.length, event.key, "horizontal");
    if (nextIndex === null) return;
    event.preventDefault();
    tab = kinds[nextIndex];
    selected = null;
    renderList();
    tabButtons.get(tab)?.focus();
  });
  body.append(tabs);

  const list = el("div", "recovery-groups d-stack");
  list.id = "recovery-center-list";
  list.setAttribute("role", "tabpanel");
  list.tabIndex = 0;
  const warningText = el("span", "recovery-warning-text", "");
  const warning = v5Notice("warn", warningText);
  warning.classList.add("recovery-warning");
  warning.hidden = true;
  const showWarning = (state: RecoverableEntry["state"]): void => {
    const needed = needsRestoreConfirmation(state);
    warning.hidden = !needed;
    warningText.textContent = needed
      ? t("recoveryCenter.olderWarning", { state: t(baseVersionLabelKey(state)) })
      : "";
  };

  let restoreButton: HTMLButtonElement | null = null;
  let deleteButton: HTMLButtonElement | null = null;
  const syncActions = () => {
    const enabled = selected !== null;
    for (const button of [restoreButton, deleteButton]) {
      if (!button) continue;
      button.disabled = !enabled;
      button.title = enabled ? "" : t("recoveryCenter.selectRecordFirst");
    }
  };

  const renderList = () => {
    list.replaceChildren();
    const visible = entriesForKind(entries, tab);
    if (!visible.length) {
      const empty = el(
        "p",
        "d-empty-inline recovery-empty-tab",
        t(tab === "autosave" ? "recoveryCenter.emptyAutosaves" : "recoveryCenter.emptyCheckpoints"),
      );
      list.append(empty);
    } else {
      for (const group of groupRecoveryEntries(visible)) {
        list.append(projectSection(group, selected));
      }
    }
    for (const [kind, button] of tabButtons) {
      const active = kind === tab;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-selected", String(active));
      button.tabIndex = active ? 0 : -1;
      if (active) list.setAttribute("aria-labelledby", button.id);
    }
    showWarning(selected ? (findCenterEntry(allGroups, selected)?.state ?? "current") : "current");
    syncActions();
  };

  list.addEventListener("change", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    selected = target.value;
    for (const row of list.querySelectorAll<HTMLElement>(".recovery-row")) {
      row.classList.toggle("is-selected", row.dataset.recordId === selected);
    }
    showWarning(findCenterEntry(allGroups, selected)?.state ?? "current");
    syncActions();
  });
  for (const [kind, button] of tabButtons) {
    button.addEventListener("click", () => {
      tab = kind;
      selected = null;
      renderList();
    });
  }
  renderList();
  body.append(list, warning);

  const actions = [
    ...(options.fromPreferences ? [] : [{ label: t("common.close"), value: "close", ghost: true }]),
    { label: t("recoveryCenter.deleteSelected"), value: "delete", danger: true },
    { label: t("recoveryCenter.restoreSelected"), value: "restore", primary: true },
  ];
  const value = await openDlg({
    title: t("recoveryCenter.title"),
    subtitle: t("recoveryCenter.subtitle"),
    icon: "refresh",
    archetype: "standard",
    className: "recovery-center-dialog recovery-center",
    body,
    actions,
    onMount: (modal) => {
      restoreButton = modal.querySelector<HTMLButtonElement>(
        '.dlg-foot button[data-action="restore"]',
      );
      deleteButton = modal.querySelector<HTMLButtonElement>(
        '.dlg-foot button[data-action="delete"]',
      );
      syncActions();
    },
  });
  const record = findCenterEntry(allGroups, selected)?.record ?? null;
  if (!record) return { action: "cancel", record: null };
  if (value === "restore" || value === "delete") return { action: value, record };
  return { action: "cancel", record: null };
}
