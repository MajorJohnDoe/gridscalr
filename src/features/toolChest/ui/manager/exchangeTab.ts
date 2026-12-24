import { t } from "../../../../i18n";
import { formatBytes } from "../../../../io/platform";
import type { ToolSet } from "../../../../model/types";
import { el } from "../../../../ui/dom";
import { icon } from "../../../../ui/icons";
import { v5Empty, v5Notice } from "../../../dialogHost";
import { toolSetApproxBytes, toolSetForExport } from "../../io/toolsFile";
import type { ToolChestSource } from "../../model/sourceFilter";
import { exportSetAction, importSetAction } from "./actions";
import type { ManagerContext } from "./context";
import { homeBadge, homeIcon, homeLabel } from "./dom";
import { filesFromDataTransfer } from "./fileIntake";
import { importDroppedToolsFile } from "./fileDrop";

/**
 * Import & export tab in the V5 workspace shell: dropzone/target-home import
 * card (the existing picker/preview flow) and the per-set export table. The
 * table keeps every real set, home, count, size and export action; no source
 * file or set is changed by opening the tab.
 */

function secondaryPanel(): HTMLElement {
  const panel = el("div", "mgr-secondary mgr-exchange-tab");
  panel.setAttribute("role", "tabpanel");
  panel.id = "mgr-panel-exchange";
  panel.setAttribute("aria-labelledby", "mgr-tab-exchange");
  return panel;
}

function card(
  title: string,
  hint: string,
  iconName: string,
): {
  card: HTMLElement;
  body: HTMLElement;
} {
  const root = el("section", "mgr-panel-card d-card");
  const head = el("div", "mgr-panel-card-head d-card-head");
  const mark = el("span", "mgr-card-ic") as HTMLElement;
  mark.innerHTML = icon(iconName, 14);
  mark.setAttribute("aria-hidden", "true");
  const text = el("div", "mgr-panel-card-title d-grow");
  text.append(el("h3", "", title), el("p", "d-hint", hint));
  head.append(mark, text);
  const body = el("div", "mgr-panel-card-body d-card-pad");
  root.append(head, body);
  return { card: root, body };
}

function allSets(ctx: ManagerContext): Array<{ home: ToolChestSource; set: ToolSet }> {
  return [
    ...ctx.setsFor("project").map((set) => ({ home: "project" as const, set })),
    ...ctx.setsFor("local").map((set) => ({ home: "local" as const, set })),
  ];
}

function setCell(set: ToolSet): HTMLElement {
  const wrap = el("div", "mgr-set-cell");
  const tile = el("span", "mgr-set-icon") as HTMLElement;
  tile.style.setProperty("--set-color", set.color ?? "var(--accent)");
  tile.innerHTML = icon(set.icon, 16);
  tile.setAttribute("aria-hidden", "true");
  const text = el("span", "mgr-set-cell-text");
  text.append(
    el("strong", "", set.name),
    el("span", "mgr-muted", t("toolChest.mgr.groupCount", { count: (set.groups ?? []).length })),
  );
  wrap.append(tile, text);
  return wrap;
}

export function renderExchangeTab(ctx: ManagerContext, host: HTMLElement): void {
  host.replaceChildren();
  const panel = secondaryPanel();
  const head = el("div", "d-head-row mgr-exchange-head");
  const titles = el("div");
  titles.append(
    el("h3", "d-section-title", t("toolChest.mgr.tab.exchange")),
    el("p", "d-lead", t("toolChest.mgr.exchange.intro")),
  );
  head.append(titles);
  panel.append(head);

  const grid = el("div", "mgr-secondary-grid d-split");

  const projectUsable = !ctx.isReadOnly("project");
  if (ctx.state.importHome === "project" && !projectUsable) ctx.state.importHome = "local";
  const targetHome = ctx.state.importHome;
  const importCard = card(
    t("toolChest.mgr.exchange.importHeading"),
    t("toolChest.mgr.exchange.importHint"),
    "upload",
  );
  const dropzone = el("button", "mgr-dropzone") as HTMLButtonElement;
  dropzone.type = "button";
  dropzone.dataset.importPick = "";
  dropzone.innerHTML = icon("upload", 24);
  dropzone.append(
    el("strong", "", t("toolChest.mgr.exchange.drop")),
    el("span", "", t("toolChest.mgr.exchange.dropHint")),
  );
  dropzone.addEventListener("click", () => void importSetAction(ctx));
  dropzone.addEventListener("dragover", (event) => {
    event.preventDefault();
    event.stopPropagation();
    dropzone.classList.add("is-drop");
  });
  dropzone.addEventListener("dragleave", () => dropzone.classList.remove("is-drop"));
  dropzone.addEventListener("drop", (event) => {
    event.preventDefault();
    event.stopPropagation();
    dropzone.classList.remove("is-drop");
    const file = filesFromDataTransfer(event.dataTransfer)[0];
    if (!file) return;
    void importDroppedToolsFile(ctx, { name: file.name, file });
  });
  const field = el("div", "mgr-field d-field");
  field.append(el("span", "mgr-field-label d-label", t("toolChest.mgr.exchange.targetLabel")));
  const seg = el("div", "d-seg mgr-import-home");
  seg.setAttribute("role", "group");
  seg.setAttribute("aria-label", t("toolChest.mgr.exchange.targetLabel"));
  for (const home of ["project", "local"] as const) {
    const btn = el("button", "d-seg-btn") as HTMLButtonElement;
    btn.type = "button";
    btn.dataset.importHome = home;
    btn.classList.toggle("is-active", targetHome === home);
    btn.setAttribute("aria-pressed", String(targetHome === home));
    btn.disabled = home === "project" && !projectUsable;
    btn.innerHTML = icon(homeIcon(home), 14);
    btn.append(el("span", "", homeLabel(home)));
    btn.addEventListener("click", () => ctx.setImportHome(home));
    seg.append(btn);
  }
  const homeHint = el(
    "p",
    "mgr-field-help d-hint",
    t(
      targetHome === "project"
        ? "toolChest.mgr.exchange.targetProjectHint"
        : "toolChest.mgr.exchange.targetLocalHint",
    ),
  );
  field.append(seg, homeHint);
  importCard.body.append(
    dropzone,
    field,
    v5Notice("warn", t("toolChest.mgr.exchange.conflictNote")),
  );

  const exportCard = card(
    t("toolChest.mgr.exchange.exportHeading"),
    t("toolChest.mgr.exchange.exportHint"),
    "download",
  );
  const sets = allSets(ctx);
  if (!sets.length) {
    exportCard.body.append(v5Empty("download", t("toolChest.mgr.exchange.empty")));
  } else {
    const wrap = el("div", "d-table-wrap mgr-exchange-table-wrap");
    const table = el("table", "d-table mgr-exchange-table") as HTMLTableElement;
    const thead = el("thead");
    const headRow = el("tr");
    const columns: Array<{ key: Parameters<typeof t>[0]; className?: string }> = [
      { key: "toolChest.mgr.exchange.colSet" },
      { key: "toolChest.mgr.exchange.colHome" },
      { key: "toolChest.mgr.exchange.colTools", className: "num" },
      { key: "toolChest.mgr.exchange.colSize", className: "num" },
    ];
    for (const column of columns) {
      const th = el("th", column.className ?? "", t(column.key));
      th.scope = "col";
      headRow.append(th);
    }
    const actionHead = el("th", "actions", "");
    actionHead.scope = "col";
    headRow.append(actionHead);
    thead.append(headRow);
    const tbody = el("tbody");
    for (const entry of sets) {
      const row = el("tr");
      const setTd = el("td");
      setTd.append(setCell(entry.set));
      const homeTd = el("td");
      homeTd.append(homeBadge(entry.home));
      const toolsTd = el("td", "num", String(entry.set.tools.length));
      const sizeTd = el(
        "td",
        "num",
        formatBytes(toolSetApproxBytes(toolSetForExport(entry.set).set)),
      );
      const actionTd = el("td", "actions");
      const exportBtn = el("button", "d-btn is-small is-outline") as HTMLButtonElement;
      exportBtn.type = "button";
      exportBtn.dataset.exportSet = entry.set.id;
      exportBtn.dataset.exportHome = entry.home;
      exportBtn.innerHTML = icon("download", 14);
      exportBtn.append(el("span", "", t("toolChest.mgr.exchange.exportAction")));
      exportBtn.addEventListener("click", () => {
        void exportSetAction(entry.home, entry.set.id);
      });
      actionTd.append(exportBtn);
      row.append(setTd, homeTd, toolsTd, sizeTd, actionTd);
      tbody.append(row);
    }
    table.append(thead, tbody);
    wrap.append(table);
    exportCard.body.append(wrap);
  }
  exportCard.body.append(
    el("p", "d-hint mgr-exchange-note", t("toolChest.mgr.exchange.exportNote")),
  );

  grid.append(importCard.card, exportCard.card);
  panel.append(grid);
  host.append(panel);
}
