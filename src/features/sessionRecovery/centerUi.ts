import { t } from "../../i18n";
import { formatDate, formatNumber } from "../../i18n/format";
import { showModal } from "../../ui/dialogs";
import { el } from "../../ui/dom";
import type { RecoverableEntry } from "./recovery";
import type { RecoveryKind } from "./record";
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

function instanceLabel(entry: RecoverableEntry): string {
  return t("recoveryCenter.instanceLabel", {
    instance: entry.record.instanceId.slice(0, 8),
    version: entry.record.appVersion,
  });
}

function entryRow(entry: RecoverableEntry, selected: string | null): HTMLElement {
  const row = el("label", "recovery-row");
  row.dataset.recordId = entry.record.id;
  const radio = el("input");
  radio.type = "radio";
  radio.name = "recovery-center-choice";
  radio.value = entry.record.id;
  radio.checked = entry.record.id === selected;
  const text = el("span", "recovery-row-text");
  const heading = el("span", "recovery-row-heading");
  heading.append(el("strong", "", entryTitle(entry)));
  const badge = el("span", `recovery-badge is-${entry.state}`);
  badge.textContent = t(baseVersionLabelKey(entry.state));
  heading.append(badge);
  text.append(
    heading,
    el(
      "span",
      "recovery-row-meta",
      t("recoveryCenter.entryMeta", {
        time: formatDate(entry.record.savedAt, { dateStyle: "medium", timeStyle: "short" }),
        size: formatBytes(serializedBytes(entry.record)),
      }),
    ),
  );
  row.append(radio, text);
  return row;
}

function projectSection(group: RecoveryProjectGroup, selected: string | null): HTMLElement {
  const section = el("section", "recovery-project");
  const header = el("div", "recovery-project-header");
  header.append(el("h3", "recovery-project-title", group.projectName));
  const path = el(
    "p",
    "recovery-project-path",
    group.projectPath ?? t("recoveryCenter.unsavedPath"),
  );
  if (group.projectPath) path.title = group.projectPath;
  const bytes = group.instances.reduce(
    (total, instance) =>
      total + instance.entries.reduce((sum, entry) => sum + serializedBytes(entry.record), 0),
    0,
  );
  header.append(
    path,
    el(
      "p",
      "recovery-project-size",
      t("recoveryCenter.projectStored", { size: formatBytes(bytes) }),
    ),
  );
  section.append(header);
  for (const instance of group.instances) {
    section.append(el("h4", "recovery-instance-title", instanceLabel(instance.entries[0])));
    const list = el("div", "recovery-list");
    for (const entry of instance.entries) list.append(entryRow(entry, selected));
    section.append(list);
  }
  return section;
}

function budgetBar(entries: readonly RecoverableEntry[]): HTMLElement {
  const bar = recoveryBudgetBar(entries.map((entry) => entry.record));
  const wrap = el("div", "recovery-budget");
  const track = el("div", "recovery-budget-bar");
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
  wrap.append(
    el(
      "p",
      "recovery-storage",
      t("recoveryCenter.storageUsage", {
        used: formatBytes(bar.totalBytes),
        budget: formatBytes(RECOVERY_BUDGET.totalBytes),
      }),
    ),
    track,
  );
  return wrap;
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
  const body = el("div", "form-stack recovery-center");
  body.append(el("p", "modal-message", t("recoveryCenter.intro")));
  body.append(budgetBar(entries));

  if (!entries.length) {
    const empty = el("div", "recovery-empty");
    empty.append(
      el("strong", "", t("recoveryCenter.emptyTitle")),
      el("p", "settings-note", t("recoveryCenter.emptyNote")),
    );
    body.append(empty);
    await showModal({
      title: t("recoveryCenter.title"),
      subtitle: t("recoveryCenter.subtitle"),
      body,
      wide: true,
      className: "modal-recovery-center",
      actions: options.fromPreferences
        ? []
        : [{ label: t("common.close"), value: "close", primary: true }],
    });
    return { action: "cancel", record: null };
  }

  const how = el("details", "recovery-how");
  const howBody = el("div", "recovery-how-body");
  howBody.append(
    el("p", "settings-note", t("recoveryCenter.autosaveExplanation")),
    el("p", "settings-note", t("recoveryCenter.checkpointExplanation")),
    el("p", "settings-note", t("recoveryCenter.budgetNote")),
  );
  how.append(el("summary", "", t("recoveryCenter.howItWorks")), howBody);
  body.append(how);

  const tabs = el("div", "recovery-tabs");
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
    button.setAttribute("role", "tab");
    button.dataset.kind = kind;
    tabButtons.set(kind, button);
    tabs.append(button);
  }
  body.append(tabs);

  const list = el("div", "recovery-groups");
  const warning = el("p", "recovery-warning hidden");
  const showWarning = (state: RecoverableEntry["state"]): void => {
    const needed = needsRestoreConfirmation(state);
    warning.classList.toggle("hidden", !needed);
    warning.textContent = needed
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
      const empty = el("p", "recovery-empty-tab");
      empty.textContent = t(
        tab === "autosave" ? "recoveryCenter.emptyAutosaves" : "recoveryCenter.emptyCheckpoints",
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
    }
    showWarning(selected ? (findCenterEntry(allGroups, selected)?.state ?? "current") : "current");
    syncActions();
  };

  list.addEventListener("change", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    selected = target.value;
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
  const value = await showModal({
    title: t("recoveryCenter.title"),
    subtitle: t("recoveryCenter.subtitle"),
    body,
    wide: true,
    className: "modal-recovery-center",
    actions,
    onMount: (modal) => {
      const footer = modal.querySelectorAll<HTMLButtonElement>(".modal-footer button");
      for (const button of footer) {
        if (button.textContent === t("recoveryCenter.restoreSelected")) restoreButton = button;
        if (button.textContent === t("recoveryCenter.deleteSelected")) deleteButton = button;
      }
      syncActions();
    },
  });
  const record = findCenterEntry(allGroups, selected)?.record ?? null;
  if (!record) return { action: "cancel", record: null };
  if (value === "restore" || value === "delete") return { action: value, record };
  return { action: "cancel", record: null };
}
