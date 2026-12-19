import { t } from "../../../../i18n";
import { formatBytes } from "../../../../io/platform";
import type { ToolSet } from "../../../../model/types";
import { el } from "../../../../ui/dom";
import { icon } from "../../../../ui/icons";
import { toast } from "../../../../ui/toast";
import { toolSetApproxBytes, toolSetForExport } from "../../io/toolsFile";
import type { ToolChestSource } from "../../model/sourceFilter";
import { exportSetAction, importSetAction } from "./actions";
import type { ManagerContext } from "./context";
import { homeBadge, homeIcon, homeLabel } from "./dom";

/**
 * Import & export tab in the new shell. Import reuses the existing
 * `.gridscalr-tools` picker/preview flow (target home selector, checksum and
 * conflict notice in the preview) and export runs the existing per-set flow.
 */

const MAX_IMPORT_FILE_BYTES = 20 * 1024 * 1024;

function secondaryPanel(): HTMLElement {
  const panel = el("div", "mgr-secondary");
  panel.setAttribute("role", "tabpanel");
  panel.id = "mgr-panel-exchange";
  panel.setAttribute("aria-labelledby", "mgr-tab-exchange");
  return panel;
}

function intro(textKey: Parameters<typeof t>[0], iconName: string): HTMLElement {
  const row = el("div", "mgr-secondary-intro");
  const ic = el("span", "mgr-intro-ic") as HTMLElement;
  ic.innerHTML = icon(iconName, 14);
  ic.setAttribute("aria-hidden", "true");
  row.append(ic, el("span", "", t(textKey)));
  return row;
}

function card(
  title: string,
  hint: string,
  badge?: HTMLElement,
): {
  card: HTMLElement;
  body: HTMLElement;
} {
  const root = el("section", "mgr-panel-card");
  const head = el("div", "mgr-panel-card-head");
  const text = el("div", "mgr-panel-card-title");
  text.append(el("h3", "", title), el("p", "", hint));
  head.append(text);
  if (badge) head.append(badge);
  const body = el("div", "mgr-panel-card-body");
  root.append(head, body);
  return { card: root, body };
}

function simpleNote(iconName: string, text: string): HTMLElement {
  const note = el("div", "mgr-simple-note");
  const ic = el("span", "mgr-note-ic") as HTMLElement;
  ic.innerHTML = icon(iconName, 14);
  ic.setAttribute("aria-hidden", "true");
  note.append(ic, el("span", "", text));
  return note;
}

function allSets(ctx: ManagerContext): Array<{ home: ToolChestSource; set: ToolSet }> {
  return [
    ...ctx.setsFor("project").map((set) => ({ home: "project" as const, set })),
    ...ctx.setsFor("local").map((set) => ({ home: "local" as const, set })),
  ];
}

function setCell(home: ToolChestSource, set: ToolSet): HTMLElement {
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
  void home;
  return wrap;
}

export function renderExchangeTab(ctx: ManagerContext, host: HTMLElement): void {
  host.replaceChildren();
  const panel = secondaryPanel();
  panel.append(intro("toolChest.mgr.exchange.intro", "info"));
  const grid = el("div", "mgr-secondary-grid");

  const projectUsable = !ctx.isReadOnly("project");
  if (ctx.state.importHome === "project" && !projectUsable) ctx.state.importHome = "local";
  const targetHome = ctx.state.importHome;
  const importCard = card(
    t("toolChest.mgr.exchange.importHeading"),
    t("toolChest.mgr.exchange.importHint"),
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
    dropzone.classList.add("is-drop");
  });
  dropzone.addEventListener("dragleave", () => dropzone.classList.remove("is-drop"));
  dropzone.addEventListener("drop", (event) => {
    event.preventDefault();
    dropzone.classList.remove("is-drop");
    const file = event.dataTransfer?.files?.[0];
    if (!file) return;
    if (file.size > MAX_IMPORT_FILE_BYTES) {
      toast(t("toolChest.importFailed"), "warning");
      return;
    }
    void file
      .text()
      .then((text) => importSetAction(ctx, { name: file.name, path: null, text }))
      .catch(() => toast(t("toolChest.importFailed"), "warning"));
  });
  const field = el("div", "mgr-field");
  field.append(el("span", "mgr-field-label", t("toolChest.mgr.exchange.targetLabel")));
  const seg = el("div", "mgr-segmented mgr-import-home");
  seg.setAttribute("role", "group");
  seg.setAttribute("aria-label", t("toolChest.mgr.exchange.targetLabel"));
  for (const home of ["project", "local"] as const) {
    const btn = el(
      "button",
      `mgr-seg-btn${targetHome === home ? " is-active" : ""}`,
    ) as HTMLButtonElement;
    btn.type = "button";
    btn.dataset.importHome = home;
    btn.setAttribute("aria-pressed", String(targetHome === home));
    btn.disabled = home === "project" && !projectUsable;
    btn.innerHTML = icon(homeIcon(home), 14);
    btn.append(el("span", "", homeLabel(home)));
    btn.addEventListener("click", () => ctx.setImportHome(home));
    seg.append(btn);
  }
  const homeHint = el(
    "p",
    "mgr-field-help",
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
    simpleNote("shield", t("toolChest.mgr.exchange.conflictNote")),
  );

  const exportCard = card(
    t("toolChest.mgr.exchange.exportHeading"),
    t("toolChest.mgr.exchange.exportHint"),
  );
  const sets = allSets(ctx);
  if (!sets.length) {
    exportCard.body.append(el("p", "mgr-muted", t("toolChest.mgr.exchange.empty")));
  } else {
    const wrap = el("div", "table-wrap mgr-table-wrap");
    const table = el("table", "mgr-table mgr-table-simple") as HTMLTableElement;
    const thead = el("thead");
    const headRow = el("tr");
    for (const key of [
      "toolChest.mgr.exchange.colSet",
      "toolChest.mgr.exchange.colHome",
      "toolChest.mgr.exchange.colTools",
      "toolChest.mgr.exchange.colSize",
    ] as const) {
      headRow.append(el("th", "", t(key)));
    }
    headRow.append(el("th", "mgr-col-actions", ""));
    thead.append(headRow);
    const tbody = el("tbody");
    for (const entry of sets) {
      const row = el("tr");
      const setTd = el("td");
      setTd.append(setCell(entry.home, entry.set));
      const homeTd = el("td");
      homeTd.append(homeBadge(entry.home));
      const toolsTd = el("td", "mgr-num", String(entry.set.tools.length));
      const sizeTd = el(
        "td",
        "mgr-num",
        formatBytes(toolSetApproxBytes(toolSetForExport(entry.set).set)),
      );
      const actionTd = el("td", "mgr-col-actions");
      const exportBtn = el("button", "btn btn-small") as HTMLButtonElement;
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
  exportCard.body.append(simpleNote("info", t("toolChest.mgr.exchange.exportNote")));

  grid.append(importCard.card, exportCard.card);
  panel.append(grid);
  host.append(panel);
}
