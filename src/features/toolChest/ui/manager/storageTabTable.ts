import { t } from "../../../../i18n";
import { formatBytes } from "../../../../io/platform";
import { el } from "../../../../ui/dom";
import { icon } from "../../../../ui/icons";
import type { ResourceGcPlan } from "../../model/resources";
import { homeBadge } from "./dom";
import type { ManagerStorageSetRow } from "./storageData";

/** Per-set resource-size table and the unused-resource summary line. */

function infoIcon(): HTMLElement {
  const span = el("span", "mgr-storage-info-ic") as HTMLElement;
  span.innerHTML = icon("info", 12);
  span.setAttribute("aria-hidden", "true");
  return span;
}

function setCell(row: ManagerStorageSetRow): HTMLElement {
  const wrap = el("div", "set-cell mgr-storage-set-cell");
  const tile = el("span", "set-icon mgr-set-icon") as HTMLElement;
  tile.style.setProperty("--set-color", row.color ?? "var(--accent)");
  tile.innerHTML = icon(row.icon || "folder", 16);
  tile.setAttribute("aria-hidden", "true");
  const text = el("span", "nm mgr-storage-set-text");
  text.append(
    el("strong", "", row.name),
    el("span", "", t("toolChest.mgr.groupCount", { count: row.groupCount })),
  );
  wrap.append(tile, text);
  return wrap;
}

function sizeCell(row: ManagerStorageSetRow, maxRowBytes: number): HTMLElement {
  const cell = el("td", "mgr-num right mgr-storage-size-cell");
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
  const panel = el("section", "panel-card mgr-panel-card mgr-storage-table-card");
  const head = el("div", "panel-card-head mgr-panel-card-head");
  const title = el("div", "mgr-panel-card-title");
  title.append(
    el("h3", "", t("toolChest.storage.setsHeading")),
    el("p", "", t("toolChest.mgr.storage.setsHint")),
  );
  head.append(title);
  const body = el("div", "panel-card-body mgr-panel-card-body");

  if (!rows.length) {
    body.append(el("p", "mgr-muted", t("toolChest.mgr.storage.setsEmpty")));
  } else {
    const wrap = el("div", "table-wrap mgr-storage-table-wrap");
    const table = el(
      "table",
      "table-simple big-table mgr-table-simple mgr-storage-table",
    ) as HTMLTableElement;
    table.setAttribute("aria-label", t("toolChest.storage.setsHeading"));
    const thead = el("thead");
    const headRow = el("tr");
    const columns: Array<{ key: Parameters<typeof t>[0]; right?: boolean }> = [
      { key: "toolChest.mgr.exchange.colSet" },
      { key: "toolChest.mgr.exchange.colHome" },
      { key: "toolChest.mgr.exchange.colTools", right: true },
      { key: "toolChest.mgr.storage.colSize", right: true },
    ];
    for (const column of columns) {
      headRow.append(el("th", column.right ? "right" : "", t(column.key)));
    }
    thead.append(headRow);
    const tbody = el("tbody");
    for (const row of rows) {
      const tr = el("tr");
      const setTd = el("td");
      setTd.append(setCell(row));
      const homeTd = el("td");
      homeTd.append(homeBadge(row.home));
      const toolsTd = el("td", "mgr-num right", String(row.toolCount));
      tr.append(setTd, homeTd, toolsTd, sizeCell(row, maxRowBytes));
      tbody.append(tr);
    }
    table.append(thead, tbody);
    wrap.append(table);
    body.append(wrap);
  }

  const summary = el("div", "summary-line mgr-summary-line mgr-storage-summary");
  const status = el("span", "mgr-storage-summary-status");
  if (gc.unusedHashes.length) {
    status.append(
      infoIcon(),
      el(
        "span",
        "",
        t("toolChest.mgr.storage.unusedSummary", {
          bytes: formatBytes(gc.unusedBytes + gc.unusedThumbnailBytes),
          count: gc.unusedHashes.length,
        }),
      ),
    );
    const cleanup = el(
      "button",
      "btn btn-small mgr-storage-cleanup toolchest-storage-cleanup-btn",
      t("toolChest.storage.cleanupAction"),
    ) as HTMLButtonElement;
    cleanup.type = "button";
    cleanup.addEventListener("click", onCleanup);
    status.append(cleanup);
  } else {
    status.append(infoIcon(), el("span", "", t("toolChest.mgr.storage.unusedNone")));
  }
  summary.append(
    status,
    el("span", "mgr-storage-summary-note", t("toolChest.mgr.storage.neverDelete")),
  );
  body.append(summary);

  panel.append(head, body);
  return panel;
}
