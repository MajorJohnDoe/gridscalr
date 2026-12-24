import { t } from "../../../../i18n";
import { columnHeaders, tableFooter } from "./tableParts";
import { formatBytes } from "../../../../io/platform";
import type { ToolChestTool, ToolSet } from "../../../../model/types";
import { el } from "../../../../ui/dom";
import { icon } from "../../../../ui/icons";
import { orderedGroups } from "../../model/groups";
import { toolSizeBytes, type ManagerGroupSection } from "../../model/manager";
import type { ToolChestSource } from "../../model/sourceFilter";
import { assignToolsGroupAction, toggleFavouriteAction } from "./actions";
import type { ManagerContext } from "./context";
import { dateLabel, homeBadge, homeLabel, modeLabel, toolTypeIcon, toolTypeLabel } from "./dom";
import { buildGroupBar, groupDropAttributes } from "./groupHeader";
import { showToolMenu } from "./menus";
import { toolPreviewElement } from "../thumbnails";

/**
 * Compact table view for power users: selection, name/thumbnail, type, mode,
 * inline subgroup select, saved-in home badge, size, changed and actions.
 * Group headers are collapsible rows, the header sticks and the bordered
 * wrapper scrolls horizontally on narrow widths.
 */

function subgroupSelect(
  ctx: ManagerContext,
  home: ToolChestSource,
  setId: string,
  set: ToolSet,
  tool: ToolChestTool,
): HTMLSelectElement {
  const select = el("select", "mgr-table-group-select") as HTMLSelectElement;
  select.dataset.action = "group-select";
  select.dataset.toolId = tool.id;
  select.setAttribute("aria-label", t("toolChest.mgr.groupSelectLabel", { name: tool.name }));
  const groups = orderedGroups(set.groups);
  const current = groups.some((group) => group.id === tool.groupId) ? (tool.groupId ?? "") : "";
  const none = document.createElement("option");
  none.value = "";
  none.textContent = t("toolChest.mgr.ungroupedShort");
  select.append(none);
  for (const group of groups) {
    const option = document.createElement("option");
    option.value = group.id;
    option.textContent = group.name;
    select.append(option);
  }
  select.value = current;
  select.disabled = groups.length === 0 || ctx.isReadOnly(home);
  select.addEventListener("click", (event) => event.stopPropagation());
  select.addEventListener("change", () => {
    assignToolsGroupAction(ctx, home, setId, [tool.id], select.value || null);
  });
  return select;
}

function toolRow(
  ctx: ManagerContext,
  home: ToolChestSource,
  set: ToolSet,
  tool: ToolChestTool,
  groupId: string | null,
  index: number,
): HTMLTableRowElement {
  const selected = ctx.state.selectedToolIds.has(tool.id);
  const lead = selected && ctx.state.leadToolId === tool.id && ctx.state.selectedToolIds.size > 1;
  const row = el(
    "tr",
    `mgr-tool-row${selected ? " is-selected" : ""}${lead ? " is-lead" : ""}`,
  ) as HTMLTableRowElement;
  row.tabIndex = 0;
  row.draggable = true;
  row.dataset.toolId = tool.id;
  row.dataset.setId = set.id;
  row.dataset.groupId = groupId && groupId !== "__ungrouped" ? groupId : "";
  row.dataset.home = home;
  row.dataset.visibleIndex = String(index);
  row.dataset.dropHome = home;
  row.dataset.dropSetId = set.id;
  row.dataset.dropGroupId = row.dataset.groupId;
  row.dataset.dropToolId = tool.id;
  row.setAttribute(
    "aria-label",
    t("toolChest.mgr.cardAria", {
      name: tool.name,
      type: toolTypeLabel(tool),
      mode: modeLabel(tool.mode),
      home: homeLabel(home),
    }),
  );

  const checkCell = el("td");
  const check = el(
    "button",
    `mgr-table-check${selected ? " is-checked" : ""}`,
  ) as HTMLButtonElement;
  check.type = "button";
  check.setAttribute("role", "checkbox");
  check.setAttribute("aria-checked", String(selected));
  const checkLabel = t("toolChest.mgr.selectTool", { name: tool.name });
  check.title = checkLabel;
  check.setAttribute("aria-label", checkLabel);
  check.innerHTML = icon("check", 12);
  check.addEventListener("click", (event) => {
    event.stopPropagation();
    ctx.activateTool(tool.id, { toggle: true, range: event.shiftKey });
  });
  checkCell.append(check);

  const nameCell = el("td");
  const nameWrap = el("div", "mgr-table-name cell-main");
  const thumb = el("span", "mgr-table-thumb d-thumb");
  thumb.append(toolPreviewElement(tool, home));
  nameWrap.append(thumb, el("span", "mgr-table-tool-name", tool.name));
  nameCell.append(nameWrap);

  const typeCell = el("td");
  const typeWrap = el("span", `mgr-table-type d-pill${tool.type === "svg" ? " is-accent" : ""}`);
  typeWrap.innerHTML = icon(toolTypeIcon(tool), 12);
  typeWrap.append(el("span", "", toolTypeLabel(tool)));
  typeCell.append(typeWrap);

  const modeCell = el("td", "", modeLabel(tool.mode));
  const groupCell = el("td");
  groupCell.append(subgroupSelect(ctx, home, set.id, set, tool));
  const homeCell = el("td", "mgr-table-home");
  homeCell.append(homeBadge(home));
  const sizeCell = el("td", "mgr-num num", formatBytes(toolSizeBytes(tool)));
  const changedCell = el("td", "mgr-num", dateLabel(tool.updatedAt));

  const actionsCell = el("td", "mgr-col-actions actions");
  const actions = el("div", "mgr-table-actions d-row-actions");
  const star = el(
    "button",
    `mgr-table-star d-iconbtn${tool.favorite ? " is-fav" : ""}`,
  ) as HTMLButtonElement;
  star.type = "button";
  star.setAttribute("aria-pressed", String(tool.favorite));
  const favAction = t(
    tool.favorite
      ? "toolChest.mgr.toolMenu.favouriteRemove"
      : "toolChest.mgr.toolMenu.favouriteAdd",
  );
  star.title = t("toolChest.mgr.favouriteToggleNamed", { action: favAction, name: tool.name });
  star.setAttribute("aria-label", star.title);
  star.disabled = ctx.isReadOnly(home);
  star.innerHTML = icon(tool.favorite ? "starFilled" : "star", 14);
  star.addEventListener("click", (event) => {
    event.stopPropagation();
    toggleFavouriteAction(ctx, home, set.id, [tool]);
  });
  const more = el("button", "mgr-table-more d-iconbtn") as HTMLButtonElement;
  more.type = "button";
  const moreLabel = t("toolChest.mgr.moreTool", { name: tool.name });
  more.title = moreLabel;
  more.setAttribute("aria-label", moreLabel);
  more.innerHTML = icon("moreHorizontal", 14);
  more.addEventListener("click", (event) => {
    event.stopPropagation();
    showToolMenu(more, ctx, home, set.id, tool);
  });
  actions.append(star, more);
  actionsCell.append(actions);

  row.append(
    checkCell,
    nameCell,
    typeCell,
    modeCell,
    groupCell,
    homeCell,
    sizeCell,
    changedCell,
    actionsCell,
  );
  row.addEventListener("click", (event) => {
    if ((event.target as Element | null)?.closest("button, select")) return;
    ctx.activateTool(tool.id, { range: event.shiftKey });
  });
  row.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    showToolMenu(row, ctx, home, set.id, tool);
  });
  row.addEventListener("keydown", (event) => {
    if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
      event.preventDefault();
      showToolMenu(row, ctx, home, set.id, tool);
    } else if (event.key === "Enter") {
      event.preventDefault();
      ctx.activateTool(tool.id);
    } else if (event.key === " ") {
      event.preventDefault();
      ctx.activateTool(tool.id, { toggle: true });
    }
  });
  return row;
}

function groupRow(
  ctx: ManagerContext,
  home: ToolChestSource,
  set: ToolSet,
  section: ManagerGroupSection,
): HTMLTableRowElement {
  const row = el("tr", "mgr-group-row") as HTMLTableRowElement;
  const attrs = groupDropAttributes(home, set, section);
  for (const [key, value] of Object.entries(attrs)) row.dataset[key] = value;
  row.dataset.groupHead = section.id ?? "";
  const cell = el("td") as HTMLTableCellElement;
  cell.colSpan = 9;
  const { bar } = buildGroupBar(ctx, home, set, section, true);
  for (const [key, value] of Object.entries(attrs)) bar.dataset[key] = value;
  cell.append(bar);
  row.append(cell);
  return row;
}

export function renderTable(
  ctx: ManagerContext,
  home: ToolChestSource,
  set: ToolSet,
  sections: readonly ManagerGroupSection[],
  host: HTMLElement,
): void {
  const allVisible = sections.flatMap((section) => section.tools);
  const allSelected =
    allVisible.length > 0 && allVisible.every((tool) => ctx.state.selectedToolIds.has(tool.id));
  const wrap = el("div", "table-wrap mgr-table-wrap d-table-wrap");
  const table = el("table", "mgr-tool-table d-table") as HTMLTableElement;
  table.setAttribute("aria-label", set.name);
  table.append(columnHeaders(allSelected, ctx));
  const tbody = el("tbody") as HTMLTableSectionElement;
  let index = 0;
  for (const section of sections) {
    const gid = section.id;
    const real = !section.isFlat && !section.isUngrouped && Boolean(gid);
    const collapsed = real && ctx.state.collapsedGroups.has(gid ?? "");
    if (!section.isFlat) tbody.append(groupRow(ctx, home, set, section));
    if (collapsed) {
      const row = el("tr", "mgr-empty-group-row") as HTMLTableRowElement;
      const cell = el(
        "td",
        "",
        t("toolChest.mgr.groupHiddenNote", { count: section.tools.length }),
      ) as HTMLTableCellElement;
      cell.colSpan = 9;
      row.append(cell);
      tbody.append(row);
      continue;
    }
    if (!section.tools.length) {
      if (section.isFlat) continue;
      const row = el("tr", "mgr-empty-group-row") as HTMLTableRowElement;
      const attrs = groupDropAttributes(home, set, section);
      for (const [key, value] of Object.entries(attrs)) row.dataset[key] = value;
      const cell = el("td", "", t("toolChest.mgr.emptyGroupHint")) as HTMLTableCellElement;
      cell.colSpan = 9;
      row.append(cell);
      tbody.append(row);
      continue;
    }
    for (const tool of section.tools) {
      tbody.append(toolRow(ctx, home, set, tool, gid, index));
      index += 1;
    }
  }
  table.append(tbody);
  wrap.append(table);
  host.append(wrap, tableFooter(allVisible.length, set.tools.length));
}
