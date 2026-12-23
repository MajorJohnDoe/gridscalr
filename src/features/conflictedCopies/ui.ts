import { t } from "../../i18n";
import { formatDate } from "../../i18n/format";
import { formatBytes } from "../../io/platform";
import { confirmDialog } from "../../ui/dialogs";
import { el } from "../../ui/dom";
import { openDlg, v5Empty, v5Stack, v5TableHead } from "../dialogHost";
import { totalConflictedCopyBytes, type ConflictedCopyEntry } from "./model";

export type ConflictedCopyAction = "open" | "compare" | "delete" | "cancel";

export interface ConflictedCopyChoice {
  action: ConflictedCopyAction;
  entry: ConflictedCopyEntry | null;
}

function row(entry: ConflictedCopyEntry, selected: string | null): HTMLTableRowElement {
  const tr = el("tr", "recovery-row conflicted-copy-row");
  tr.dataset.conflictedCopyPath = entry.path;
  tr.title = entry.path;
  const file = el("td");
  const label = el("label", "d-check conflicted-copy-select");
  const radio = el("input");
  radio.type = "radio";
  radio.name = "conflicted-copy-choice";
  radio.value = entry.path;
  radio.checked = entry.path === selected;
  label.append(radio, el("span", "d-strong", entry.fileName));
  file.append(label);
  tr.append(
    file,
    el(
      "td",
      "recovery-row-meta",
      formatDate(entry.modifiedAt, { dateStyle: "medium", timeStyle: "short" }),
    ),
    el("td", "num", formatBytes(entry.sizeBytes)),
  );
  return tr;
}

/**
 * Lists the copies found in the project's folder with their time and size.
 * Every action is returned to the controller, which owns the confirmation,
 * the only-copy guard and the deletion; this dialog never touches the disk.
 */
export async function showConflictedCopies(
  entries: readonly ConflictedCopyEntry[],
  options: {
    selectedPath?: string | null;
    projectFileName: string;
  },
): Promise<ConflictedCopyChoice> {
  let selected = entries[0]?.path ?? null;
  if (options.selectedPath && entries.some((entry) => entry.path === options.selectedPath)) {
    selected = options.selectedPath;
  }
  const subtitle = t("conflictedCopies.subtitle", { name: options.projectFileName });

  if (!entries.length) {
    const body = v5Stack();
    body.append(el("p", "d-copy", t("conflictedCopies.intro")));
    const empty = v5Empty(
      "copy",
      t("conflictedCopies.emptyTitle"),
      t("conflictedCopies.emptyNote"),
    );
    empty.classList.add("recovery-empty");
    body.append(empty);
    await openDlg({
      title: t("conflictedCopies.title"),
      subtitle,
      icon: "copy",
      archetype: "standard",
      className: "conflicted-copies-dialog",
      body,
      actions: [{ label: t("common.close"), value: "close" }],
    });
    return { action: "cancel", entry: null };
  }

  const body = v5Stack("conflicted-copies");
  body.append(
    el("p", "d-copy", t("conflictedCopies.intro")),
    el(
      "p",
      "d-hint recovery-storage",
      t("conflictedCopies.total", {
        count: entries.length,
        size: formatBytes(totalConflictedCopyBytes(entries)),
      }),
    ),
  );
  const table = el("table", "d-table conflicted-copy-table");
  const thead = el("thead");
  thead.append(
    v5TableHead([
      t("conflictedCopies.fileColumn"),
      t("conflictedCopies.modifiedColumn"),
      t("conflictedCopies.sizeColumn"),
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
      tr.classList.toggle("is-selected", tr.dataset.conflictedCopyPath === selected);
    }
  });
  for (const tr of tbody.querySelectorAll<HTMLElement>(".recovery-row")) {
    tr.classList.toggle("is-selected", tr.dataset.conflictedCopyPath === selected);
  }
  body.append(
    wrap,
    el("p", "d-hint", t("conflictedCopies.openNote")),
    el("p", "d-hint", t("conflictedCopies.compareNote")),
    el("p", "d-hint", t("conflictedCopies.deleteNote")),
  );

  const value = await openDlg({
    title: t("conflictedCopies.title"),
    subtitle,
    icon: "copy",
    archetype: "standard",
    className: "conflicted-copies-dialog",
    body,
    actions: [
      { label: t("common.close"), value: "close", ghost: true },
      { label: t("conflictedCopies.delete"), value: "delete", danger: true },
      { label: t("conflictedCopies.compare"), value: "compare" },
      { label: t("conflictedCopies.open"), value: "open", primary: true },
    ],
  });
  const entry = entries.find((item) => item.path === selected) ?? null;
  if (!entry) return { action: "cancel", entry: null };
  if (value === "open" || value === "compare" || value === "delete") {
    return { action: value, entry };
  }
  return { action: "cancel", entry: null };
}

/** A permanent single-file delete, named before it happens. */
export function confirmDeleteCopy(
  entry: ConflictedCopyEntry,
  exists?: () => Promise<boolean>,
): Promise<boolean> {
  const slash = Math.max(entry.path.lastIndexOf("/"), entry.path.lastIndexOf("\\"));
  const folder = slash > 0 ? entry.path.slice(0, slash) : "";
  return confirmDialog(
    t("conflictedCopies.deleteTitle"),
    t("conflictedCopies.deleteNoteConfirm", { name: entry.fileName }),
    t("conflictedCopies.deleteConfirm"),
    {
      danger: true,
      subtitle: folder
        ? t("dialogs.confirmSubtitle", { name: entry.fileName, context: folder })
        : t("dialogs.confirmTarget", { name: entry.fileName }),
      target: exists
        ? {
            kind: "conflictedCopy",
            id: entry.path,
            name: entry.fileName,
            resolve: async () => ((await exists()) ? entry.path : null),
          }
        : undefined,
    },
  );
}
