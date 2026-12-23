import { t } from "../../i18n";
import { formatDate } from "../../i18n/format";
import { basename, formatBytes } from "../../io/platform";
import { el } from "../../ui/dom";
import { openDlg, v5Empty, v5Notice, v5Stack, v5TableHead } from "../dialogHost";
import type { BackupEntry } from "./backup";
import {
  canReplaceOpenProject,
  defaultBackupSelection,
  findBackup,
  originNeedsWarning,
  totalBackupBytes,
  type BackupManagerChoice,
} from "./backupManagerModel";

function row(entry: BackupEntry, selected: string | null): HTMLTableRowElement {
  const tr = el("tr", "recovery-row backup-row");
  tr.dataset.backupPath = entry.path;
  const created = el("td");
  const label = el("label", "d-check backup-select");
  const radio = el("input");
  radio.type = "radio";
  radio.name = "backup-manager-choice";
  radio.value = entry.path;
  radio.checked = entry.path === selected;
  const time = formatDate(entry.modifiedAt, { dateStyle: "medium", timeStyle: "short" });
  label.append(radio, el("span", "", time));
  created.append(label);
  tr.append(created);
  tr.append(el("td", "num", formatBytes(entry.sizeBytes)));
  const origin = el(
    "td",
    entry.projectPath ? "backup-origin" : "backup-origin d-muted",
    entry.projectPath
      ? t("saveIntegrity.managerOrigin", { path: entry.projectPath })
      : t("saveIntegrity.managerUnknownOrigin"),
  );
  if (entry.projectPath) origin.title = entry.projectPath;
  tr.append(origin);
  return tr;
}

/**
 * Lists every backup for the open project with its time, size and origin path.
 * Restore, replace and delete return the selected entry; the caller performs
 * the confirmed action so storage and the unsaved-changes guard stay outside
 * the DOM layer.
 */
export async function openBackupManager(
  entries: readonly BackupEntry[],
  options: {
    selectedPath?: string | null;
    currentProjectPath: string | null;
    retention: number;
  },
): Promise<BackupManagerChoice> {
  let selected = defaultBackupSelection(entries);
  if (options.selectedPath && findBackup(entries, options.selectedPath)) {
    selected = options.selectedPath;
  }
  const knownPath =
    options.currentProjectPath ?? entries.find((entry) => entry.projectPath)?.projectPath ?? null;
  const subtitle = knownPath
    ? t("saveIntegrity.managerSubtitleNamed", { name: basename(knownPath) })
    : t("saveIntegrity.managerSubtitle");

  if (!entries.length) {
    const body = v5Stack();
    body.append(el("p", "d-copy", t("saveIntegrity.managerIntro")));
    const empty = v5Empty("database", t("saveIntegrity.managerEmptyTitle"));
    empty.classList.add("recovery-empty");
    empty.append(
      el("span", "", t("saveIntegrity.managerEmptyNote")),
      el("span", "", t("saveIntegrity.managerRetention", { keep: options.retention })),
    );
    body.append(empty);
    await openDlg({
      title: t("saveIntegrity.managerTitle"),
      subtitle,
      icon: "database",
      archetype: "standard",
      className: "backup-manager-dialog",
      body,
      actions: [{ label: t("common.close"), value: "close" }],
    });
    return { action: "cancel", entry: null };
  }

  const body = v5Stack();
  body.append(el("p", "d-copy", t("saveIntegrity.managerIntro")));
  const summary = el("div", "d-head-row");
  summary.append(
    el(
      "span",
      "d-hint recovery-storage",
      t("saveIntegrity.managerTotal", {
        count: entries.length,
        size: formatBytes(totalBackupBytes(entries)),
      }),
    ),
    el("span", "d-hint", t("saveIntegrity.managerRetention", { keep: options.retention })),
  );
  body.append(summary);

  const warningText = el("span", "recovery-warning-text", "");
  const warning = v5Notice("warn", warningText);
  warning.classList.add("recovery-warning");
  warning.hidden = true;
  const syncWarning = (): void => {
    const entry = findBackup(entries, selected);
    const needed = originNeedsWarning(entry, options.currentProjectPath);
    warning.hidden = !needed;
    warningText.textContent = needed
      ? t("saveIntegrity.managerOriginWarning", {
          path: entry?.projectPath ?? t("saveIntegrity.managerUnknownOrigin"),
        })
      : "";
  };

  const table = el("table", "d-table backup-table");
  const thead = el("thead");
  thead.append(
    v5TableHead([
      t("saveIntegrity.managerCreatedColumn"),
      t("saveIntegrity.managerSizeColumn"),
      t("saveIntegrity.managerOriginColumn"),
    ]),
  );
  const tbody = el("tbody");
  for (const entry of entries) tbody.append(row(entry, selected));
  table.append(thead, tbody);
  const wrap = el("div", "d-table-wrap");
  wrap.append(table);
  tbody.addEventListener("change", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    selected = target.value;
    for (const tr of tbody.querySelectorAll<HTMLElement>(".recovery-row")) {
      tr.classList.toggle("is-selected", tr.dataset.backupPath === selected);
    }
    syncWarning();
  });
  for (const tr of tbody.querySelectorAll<HTMLElement>(".recovery-row")) {
    tr.classList.toggle("is-selected", tr.dataset.backupPath === selected);
  }
  syncWarning();
  body.append(wrap, warning);

  body.append(
    el("p", "d-hint", t("saveIntegrity.managerCopyNote")),
    el(
      "p",
      "d-hint",
      canReplaceOpenProject(options.currentProjectPath)
        ? t("saveIntegrity.managerReplaceNote", { path: options.currentProjectPath ?? "" })
        : t("saveIntegrity.managerReplaceUnavailable"),
    ),
  );

  const actions = [
    { label: t("common.close"), value: "close", ghost: true },
    {
      label: t("saveIntegrity.managerDelete"),
      value: "delete",
      danger: true,
    },
    {
      label: t("saveIntegrity.managerDeleteAll"),
      value: "delete-all",
      danger: true,
    },
    ...(canReplaceOpenProject(options.currentProjectPath)
      ? [{ label: t("saveIntegrity.managerReplace"), value: "replace" }]
      : []),
    { label: t("saveIntegrity.managerRestoreCopy"), value: "restore-copy", primary: true },
  ];

  const value = await openDlg({
    title: t("saveIntegrity.managerTitle"),
    subtitle,
    icon: "database",
    archetype: "standard",
    className: "backup-manager-dialog",
    body,
    actions,
  });
  if (value === "delete-all") return { action: "delete-all", entry: null };
  const entry = findBackup(entries, selected);
  if (!entry) return { action: "cancel", entry: null };
  if (value === "delete" || value === "replace" || value === "restore-copy") {
    return { action: value, entry };
  }
  return { action: "cancel", entry: null };
}
