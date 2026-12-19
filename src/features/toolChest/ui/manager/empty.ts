import { t, type MessageKey } from "../../../../i18n";
import type { ToolSet } from "../../../../model/types";
import { el } from "../../../../ui/dom";
import { icon } from "../../../../ui/icons";
import { exampleRows } from "../../model/manager";
import type { ToolChestSource } from "../../model/sourceFilter";
import { createGroupAction, importSetAction } from "./actions";
import type { ManagerContext } from "./context";
import { homeBadge, homeMini, modeLabel, typeLabel } from "./dom";
import { chooseToolFiles } from "./fileIntake";
import { openSaveToolDialog } from "../saveDialog";

/**
 * Empty-set teaching state, no-results state and the muted example table.
 * The empty set shows a drop zone, primary/secondary file and selection
 * actions, a limits note and an example structured exactly like the real
 * table. Empty groups accept dropped files wherever they appear.
 */

function pickFiles(
  ctx: ManagerContext,
  home: ToolChestSource,
  set: ToolSet,
  kind: "svg" | "image" | "any",
): void {
  const filter = ctx.state.groupFilter;
  const groupId =
    filter &&
    filter !== "all" &&
    filter !== "__ungrouped" &&
    (set.groups ?? []).some((group) => group.id === filter)
      ? filter
      : undefined;
  void chooseToolFiles(home, set.id, kind, groupId).then((changed) => {
    if (changed) ctx.refresh();
  });
}

function exampleTable(): HTMLElement {
  const wrap = el("div", "mgr-empty-example");
  const head = el("div", "mgr-empty-example-head");
  head.append(
    el("strong", "", t("toolChest.mgr.emptyExampleTitle")),
    el("span", "mgr-pill", t("toolChest.mgr.emptyExampleBadge")),
  );
  const tableWrap = el("div", "table-wrap mgr-example-table-wrap");
  const table = el("table", "mgr-example-table") as HTMLTableElement;
  table.setAttribute("aria-label", t("toolChest.mgr.exampleAria"));
  const thead = el("thead");
  const headRow = el("tr");
  for (const key of [
    "toolChest.mgr.col.name",
    "toolChest.mgr.col.type",
    "toolChest.mgr.col.mode",
    "toolChest.mgr.col.group",
    "toolChest.mgr.col.home",
    "toolChest.mgr.col.size",
  ] as const) {
    headRow.append(el("th", "", t(key)));
  }
  thead.append(headRow);
  const tbody = el("tbody");
  const rows = exampleRows();
  const nameKeys: Record<string, MessageKey> = {
    exit: "toolChest.mgr.example.name1",
    extinguisher: "toolChest.mgr.example.name2",
    sign: "toolChest.mgr.example.name3",
    template: "toolChest.mgr.example.name4",
  };
  const groupKeys: Record<string, MessageKey> = {
    safe: "toolChest.mgr.example.group1",
    fire: "toolChest.mgr.example.group2",
    crescent: "toolChest.mgr.example.group3",
  };
  const iconNames: Record<string, string> = {
    exit: "pen",
    extinguisher: "pen",
    sign: "image",
    template: "grid",
  };
  rows.forEach((row) => {
    const tr = el("tr");
    const nameCell = el("td");
    const nameRow = el("div", "mgr-example-name");
    const glyph = el("span", "mgr-example-thumb") as HTMLElement;
    glyph.innerHTML = icon(iconNames[row.key] ?? "grid", 14);
    glyph.setAttribute("aria-hidden", "true");
    nameRow.append(
      glyph,
      el("span", "mgr-example-tag", t("toolChest.mgr.exampleRowLabel")),
      el("span", "", t(nameKeys[row.key])),
    );
    nameCell.append(nameRow);
    const typeCell = el("td", "", typeLabel(row.type));
    const modeCell = el("td", "", modeLabel(row.mode));
    const groupCell = el("td", "", row.group ? t(groupKeys[row.group]) : "—");
    const homeCell = el("td");
    homeCell.append(homeMini(row.home));
    const sizeCell = el("td", "mgr-num", row.size || "—");
    tr.append(nameCell, typeCell, modeCell, groupCell, homeCell, sizeCell);
    tbody.append(tr);
  });
  table.append(thead, tbody);
  tableWrap.append(table);
  wrap.append(head, tableWrap, exampleNote());
  return wrap;
}

function exampleNote(): HTMLElement {
  const note = el("div", "mgr-empty-example-note");
  note.append(el("span", "mgr-muted", t("toolChest.mgr.emptyExampleNote")));
  return note;
}

export function renderEmptySet(
  ctx: ManagerContext,
  host: HTMLElement,
  home: ToolChestSource,
  set: ToolSet,
): void {
  host.replaceChildren();
  const root = el("div", "mgr-empty-state");
  const readOnly = ctx.isReadOnly(home);
  const zone = el("div", "mgr-empty-dropzone") as HTMLElement;
  zone.setAttribute("role", "button");
  zone.tabIndex = 0;
  zone.setAttribute("aria-label", t("toolChest.mgr.emptyTitle"));
  zone.dataset.dropHome = home;
  zone.dataset.dropSetId = set.id;
  zone.dataset.dropGroupId = "";
  const edIcon = el("div", "mgr-ed-icon") as HTMLElement;
  edIcon.innerHTML = icon("upload", 22);
  edIcon.setAttribute("aria-hidden", "true");
  const title = el("h3", "", t("toolChest.mgr.emptyTitle"));
  const intro = el("p", "mgr-empty-intro");
  intro.append(el("span", "", t("toolChest.mgr.emptyIntro", { name: set.name })), homeBadge(home));
  const actions = el("div", "mgr-empty-actions");
  const pickAny = el("button", "btn btn-primary") as HTMLButtonElement;
  pickAny.type = "button";
  pickAny.dataset.pick = "any";
  pickAny.innerHTML = icon("upload", 14);
  pickAny.append(el("span", "", t("toolChest.mgr.pickFiles")));
  pickAny.addEventListener("click", (event) => {
    event.stopPropagation();
    if (!readOnly) pickFiles(ctx, home, set, "any");
  });
  const pickSvg = el("button", "btn") as HTMLButtonElement;
  pickSvg.type = "button";
  pickSvg.dataset.pick = "svg";
  pickSvg.textContent = t("toolChest.mgr.pickSvg");
  pickSvg.addEventListener("click", (event) => {
    event.stopPropagation();
    if (!readOnly) pickFiles(ctx, home, set, "svg");
  });
  const pickImage = el("button", "btn") as HTMLButtonElement;
  pickImage.type = "button";
  pickImage.dataset.pick = "image";
  pickImage.textContent = t("toolChest.mgr.pickImage");
  pickImage.addEventListener("click", (event) => {
    event.stopPropagation();
    if (!readOnly) pickFiles(ctx, home, set, "image");
  });
  pickAny.disabled = readOnly;
  pickSvg.disabled = readOnly;
  pickImage.disabled = readOnly;
  actions.append(pickAny, pickSvg, pickImage);
  const limit = el("p", "mgr-limit-note", t("toolChest.mgr.emptyLimits"));
  zone.append(edIcon, title, intro, actions, limit);
  const openPicker = () => {
    if (!readOnly) pickFiles(ctx, home, set, "any");
  };
  zone.addEventListener("click", (event) => {
    if ((event.target as Element | null)?.closest("button")) return;
    openPicker();
  });
  zone.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openPicker();
    }
  });
  root.append(zone);

  const links = el("div", "mgr-empty-links");
  const saveSelection = el("button", "btn ghost btn-small") as HTMLButtonElement;
  saveSelection.type = "button";
  saveSelection.dataset.action = "empty-save-selection";
  saveSelection.innerHTML = icon("copy", 14);
  saveSelection.append(el("span", "", t("toolChest.mgr.emptySaveSelection")));
  saveSelection.disabled = readOnly;
  saveSelection.addEventListener("click", () => {
    void openSaveToolDialog().then((changed) => {
      if (changed) ctx.refresh();
    });
  });
  const addGroup = el("button", "btn ghost btn-small") as HTMLButtonElement;
  addGroup.type = "button";
  addGroup.dataset.action = "empty-add-group";
  addGroup.innerHTML = icon("plus", 14);
  addGroup.append(el("span", "", t("toolChest.mgr.emptyGroupAction")));
  addGroup.disabled = readOnly;
  addGroup.addEventListener("click", () => void createGroupAction(ctx, home, set.id));
  const importButton = el("button", "btn ghost btn-small") as HTMLButtonElement;
  importButton.type = "button";
  importButton.dataset.action = "empty-import";
  importButton.innerHTML = icon("download", 14);
  importButton.append(el("span", "", t("toolChest.mgr.emptyImport")));
  importButton.addEventListener("click", () => void importSetAction(ctx));
  links.append(saveSelection, addGroup, importButton);
  root.append(links);

  if ((set.groups ?? []).length) {
    const groups = el("div", "mgr-empty-groups");
    groups.setAttribute("role", "group");
    for (const group of set.groups ?? []) {
      const chip = el("button", "mgr-empty-group-chip") as HTMLButtonElement;
      chip.type = "button";
      chip.dataset.dropHome = home;
      chip.dataset.dropSetId = set.id;
      chip.dataset.dropGroupId = group.id;
      chip.append(
        el("span", "mgr-empty-group-name", group.name),
        el("span", "mgr-muted", t("toolChest.mgr.emptyGroupHint")),
      );
      chip.title = t("toolChest.mgr.emptyGroupHint");
      groups.append(chip);
    }
    root.append(groups);
  }
  root.append(exampleTable());
  host.append(root);
}

export function renderNoResults(ctx: ManagerContext, host: HTMLElement, set: ToolSet): void {
  const root = el("div", "mgr-no-results");
  const glyph = el("div", "mgr-nr-icon") as HTMLElement;
  glyph.innerHTML = icon("search", 22);
  glyph.setAttribute("aria-hidden", "true");
  const clear = el("button", "btn btn-small") as HTMLButtonElement;
  clear.type = "button";
  clear.dataset.action = "clear-filters";
  clear.textContent = t("toolChest.mgr.clearFilters");
  clear.addEventListener("click", () => ctx.clearToolFilters());
  root.append(
    glyph,
    el("strong", "", t("toolChest.mgr.noResultsTitle")),
    el(
      "p",
      "",
      `${t("toolChest.mgr.noResultsHint")} ${t("toolChest.toolCount", { count: set.tools.length })}`,
    ),
    clear,
  );
  host.append(root);
}
