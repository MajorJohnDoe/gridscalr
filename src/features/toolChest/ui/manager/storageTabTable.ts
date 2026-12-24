import { t } from "../../../../i18n";
import { formatBytes } from "../../../../io/platform";
import { el } from "../../../../ui/dom";
import { icon } from "../../../../ui/icons";
import { v5Button, v5Empty, v5Notice } from "../../../dialogHost";
import type { ResourceGcPlan } from "../../model/resources";
import { homeBadge } from "./dom";
import type { ManagerStorageSetRow } from "./storageData";

/** Per-set resource-size V5 table and the unused-resource summary notice. */

function setCell(row: ManagerStorageSetRow): HTMLElement {
  const wrap = el("div", "set-cell mgr-storage-set-cell");
  const tile = el("span", "set-icon mgr-set-icon") as HTMLElement;
  tile.style.setProperty("--set-color", row.color ?? "var(--dialog-accent)");
  tile.innerHTML = icon(row.icon || "folder", 16);
  tile.setAttribute("aria-hidden", "true");
  const text = el("span", "mgr-storage-set-text");
  text.append(
    el("strong", "", row.name),
    el("span", "", t("toolChest.mgr.groupCount", { count: row.groupCount })),
  );
  wrap.append(tile, text);
  return wrap;
}

function sizeCell(row: ManagerStorageSetRow, maxRowBytes: number): HTMLElement {
  const cell = el("td", "num mgr-num mgr-storage-size-cell");
  const bar = el("span", "size-bar mgr-size-bar") as HTMLElement;
  bar.setAttribute("aria-hidden", "true");
  const fill = el("i") as HTMLElement;
  const percent = row.bytes === 0 ? 0 : Math.max(3, Math.round((row.bytes / maxRowBytes) * 100));
  fill.style.width = `${Math.min(100, percent)}%`;
  bar.append(fill);
  cell.append(bar, el("span", "mgr-storage-size-value", formatBytes(row.bytes)));
  return cell;
}

export function buildStorageTable(
  rows: readonly ManagerStorageSetRow[],
  maxRowBytes: number,
  gc: ResourceGcPlan,
  onCleanup: () => void,
): HTMLElement {
  const panel = el("section", "mgr-storage-table-card d-card");
  const head = el("div", "d-card-head mgr-storage-table-head");
  const mark = el("span", "mgr-card-ic") as HTMLElement;
  mark.innerHTML = icon("database", 14);
  mark.setAttribute("aria-hidden", "true");
  head.append(mark, el("h3", "mgr-storage-table-title", t("toolChest.storage.setsHeading")));
  const body = el("div", "d-card-pad mgr-storage-table-body");
  body.append(el("p", "d-hint mgr-storage-sets-hint", t("toolChest.mgr.storage.setsHint")));

  if (!rows.length) {
    body.append(v5Empty("layers", t("toolChest.mgr.storage.setsEmpty")));
  } else {
    const wrap = el("div", "d-table-wrap mgr-storage-table-wrap");
    const table = el("table", "d-table mgr-storage-table") as HTMLTableElement;
    table.setAttribute("aria-label", t("toolChest.storage.setsHeading"));
    const thead = el("thead");
    const headRow = el("tr");
    const columns: Array<{ key: Parameters<typeof t>[0]; num?: boolean }> = [
      { key: "toolChest.mgr.exchange.colSet" },
      { key: "toolChest.mgr.exchange.colHome" },
      { key: "toolChest.mgr.exchange.colTools", num: true },
      { key: "toolChest.mgr.storage.colSize", num: true },
    ];
    for (const column of columns) {
      const th = el("th", column.num ? "num" : "", t(column.key));
      th.scope = "col";
      headRow.append(th);
    }
    thead.append(headRow);
    const tbody = el("tbody");
    for (const row of rows) {
      const tr = el("tr");
      const setTd = el("td");
      setTd.append(setCell(row));
      const homeTd = el("td");
      homeTd.append(homeBadge(row.home));
      const toolsTd = el("td", "num", String(row.toolCount));
      tr.append(setTd, homeTd, toolsTd, sizeCell(row, maxRowBytes));
      tbody.append(tr);
    }
    table.append(thead, tbody);
    wrap.append(table);
    body.append(wrap);
  }

  const status = el("span", "mgr-storage-summary-status");
  if (gc.unusedHashes.length) {
    status.append(
      el(
        "span",
        "",
        t("toolChest.mgr.storage.unusedSummary", {
          bytes: formatBytes(gc.unusedBytes + gc.unusedThumbnailBytes),
          count: gc.unusedHashes.length,
        }),
      ),
      v5Button(
        t("toolChest.storage.cleanupAction"),
        "is-small is-danger mgr-storage-cleanup toolchest-storage-cleanup-btn",
        onCleanup,
      ),
    );
  } else {
    status.append(el("span", "", t("toolChest.mgr.storage.unusedNone")));
  }
  const summaryBody = el("div", "d-grow mgr-storage-summary-body");
  summaryBody.append(
    status,
    el("span", "d-hint mgr-storage-summary-note", t("toolChest.mgr.storage.neverDelete")),
  );
  const summary = v5Notice("info", summaryBody, "summary-line mgr-storage-summary");
  body.append(summary);

  panel.append(head, body);
  return panel;
}
