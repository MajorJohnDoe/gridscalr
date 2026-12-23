import { formatDate } from "../../i18n/format";
import { t } from "../../i18n";
import { basename, formatBytes } from "../../io/platform";
import { openDlg, v5Notice, v5Stack } from "../dialogHost";
import { el } from "../../ui/dom";
import type { ConflictComparisonInfo } from "./compare";
import type { ConflictAction, VersionSummary } from "./conflict";
import type { ProjectFileStamp } from "./stamp";
import type { DiffItem } from "../../compare/revisionDiff";

function versionCard(
  title: string,
  summary: VersionSummary | null,
  className: string,
): HTMLElement {
  const card = el("div", `d-card version-card ${className}`);
  const head = el("div", "d-card-head");
  head.append(el("span", "d-grow", title));
  card.append(head);
  const pad = el("div", "d-card-pad");
  if (!summary) {
    pad.append(el("p", "d-hint", t("saveIntegrity.versionUnknown")));
    card.append(pad);
    return card;
  }
  pad.append(el("div", "d-row-title", summary.name));
  pad.append(
    el(
      "p",
      "d-hint d-mt4",
      t("saveIntegrity.versionStats", {
        pages: summary.pages,
        items: summary.items,
        size: formatBytes(summary.sizeBytes),
      }),
    ),
  );
  if (summary.updatedAt) {
    pad.append(
      el("p", "d-hint", t("saveIntegrity.versionUpdated", { time: formatDate(summary.updatedAt) })),
    );
  }
  if (summary.sha256) {
    pad.append(
      el("p", "d-hint", t("saveIntegrity.versionHash", { hash: summary.sha256.slice(0, 12) })),
    );
  }
  if (summary.modifiedAt) {
    pad.append(
      el(
        "p",
        "d-hint",
        t("saveIntegrity.versionModified", {
          time: formatDate(summary.modifiedAt, { dateStyle: "medium", timeStyle: "short" }),
        }),
      ),
    );
  }
  card.append(pad);
  return card;
}

export interface ConflictDialogInfo {
  targetPath: string;
  current: ProjectFileStamp | null;
  local: VersionSummary;
  disk: VersionSummary | null;
}

/** The conflict dialog. Save as conflicted copy is the focused default. */
export function conflictDialog(info: ConflictDialogInfo): Promise<ConflictAction> {
  const body = v5Stack("conflict-body");
  body.append(
    el(
      "p",
      "d-copy",
      info.current ? t("saveIntegrity.conflictMessage") : t("saveIntegrity.conflictMissing"),
    ),
  );
  const versions = el("div", "d-split");
  versions.append(
    versionCard(t("saveIntegrity.localVersion"), info.local, "is-local"),
    versionCard(t("saveIntegrity.diskVersion"), info.disk, "is-disk"),
  );
  body.append(versions);
  return openDlg({
    title: t("saveIntegrity.conflictTitle"),
    subtitle: t("saveIntegrity.conflictSubtitle", { name: basename(info.targetPath) }),
    icon: "warning",
    iconTone: "warn",
    archetype: "standard",
    className: "conflict-dialog",
    body,
    actions: [
      { label: t("common.cancel"), value: "__cancel__", ghost: true },
      { label: t("saveIntegrity.compare"), value: "compare" },
      { label: t("saveIntegrity.reload"), value: "reload" },
      { label: t("saveIntegrity.overwrite"), value: "overwrite", danger: true },
      { label: t("saveIntegrity.conflictedCopy"), value: "conflicted-copy", primary: true },
    ],
  }).then((value) => (value as ConflictAction | null) ?? "cancel");
}

/** Side-by-side metadata comparison plus the read-only revision diff. */
export function compareDialog(info: ConflictComparisonInfo): Promise<void> {
  const body = v5Stack("compare-body");
  body.append(el("p", "d-copy", t("saveIntegrity.compareNote")));
  const versions = el("div", "d-split");
  versions.append(
    versionCard(t("saveIntegrity.localVersion"), info.local, "is-local"),
    versionCard(t("saveIntegrity.diskVersion"), info.disk, "is-disk"),
  );
  body.append(versions);
  if (info.diskError) {
    const error = el("p", "d-error", t("saveIntegrity.compareDiskInvalid"));
    error.setAttribute("role", "alert");
    body.append(error);
  } else if (info.diff) {
    body.append(diffBlock(info.diff));
  }
  return openDlg({
    title: t("saveIntegrity.compareTitle"),
    subtitle: t("saveIntegrity.compareSubtitle", {
      name: info.targetPath ? basename(info.targetPath) : info.local.name,
    }),
    icon: "compare",
    archetype: "standard",
    className: "compare-dialog",
    body,
    actions: [{ label: t("common.close"), value: "close" }],
  }).then(() => undefined);
}

const COMPARE_ITEM_LIMIT = 30;

function diffBlock(diff: ConflictComparisonInfo["diff"]): HTMLElement {
  const block = el("div", "d-card compare-diff");
  const head = el("div", "d-card-head");
  head.append(el("span", "d-grow", t("saveIntegrity.compareDifferences")));
  block.append(head);
  const pad = el("div", "d-card-pad d-stack");
  block.append(pad);
  if (!diff) return block;
  pad.append(
    el(
      "p",
      "d-copy",
      t("saveIntegrity.compareSummary", {
        added: diff.summary.added,
        removed: diff.summary.removed,
        changed: diff.summary.changed,
        unchanged: diff.summary.unchanged,
      }),
    ),
  );
  for (const warning of diff.warnings) pad.append(v5Notice("warn", warning));
  if (!diff.summary.added && !diff.summary.removed && !diff.summary.changed) {
    pad.append(el("p", "d-hint", t("compare.noDiff")));
    return block;
  }
  const pages = el("div", "d-hair");
  for (const page of diff.pages) {
    if (!page.added && !page.removed && !page.changed) continue;
    const row = el("div", "d-hair-row");
    row.append(
      el(
        "span",
        "d-hair-label",
        t("saveIntegrity.comparePageRow", {
          page: page.page,
          added: page.added,
          removed: page.removed,
          changed: page.changed,
        }),
      ),
    );
    pages.append(row);
  }
  pad.append(pages);
  const items = diff.items.filter((item) => item.status !== "unchanged");
  const shown = items.slice(0, COMPARE_ITEM_LIMIT);
  const list = el("div", "d-list");
  for (const item of shown) list.append(diffItemRow(item));
  pad.append(list);
  if (items.length > shown.length) {
    pad.append(
      el("p", "d-hint", t("saveIntegrity.compareMore", { count: items.length - shown.length })),
    );
  }
  return block;
}

function diffItemRow(item: DiffItem): HTMLElement {
  const row = el("div", "d-list-row diff-item-row");
  const text = el("span", "d-grow");
  const status =
    item.status === "added"
      ? t("compare.added")
      : item.status === "removed"
        ? t("compare.removed")
        : t("compare.changed");
  text.append(
    el(
      "strong",
      "",
      t("saveIntegrity.compareItem", {
        status,
        page: item.page,
        kind: item.kindLabel,
        layer: item.layerName,
        label: item.label,
      }),
    ),
  );
  for (const change of item.changes.slice(0, 5)) {
    text.append(
      el(
        "small",
        "",
        t("saveIntegrity.compareChange", {
          field: change.label,
          before: change.before,
          after: change.after,
        }),
      ),
    );
  }
  row.append(text);
  return row;
}
