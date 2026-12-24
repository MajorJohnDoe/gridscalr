import { t } from "../../../../i18n";
import type { ToolSet } from "../../../../model/types";
import { el } from "../../../../ui/dom";
import { icon } from "../../../../ui/icons";
import { orderedGroups } from "../../model/groups";
import type { ToolChestSource } from "../../model/sourceFilter";
import {
  assignToolsGroupAction,
  deleteToolsAction,
  exportPreviewAction,
  moveToolsBeforeAction,
  toggleFavouriteAction,
  transferToolsAction,
} from "./actions";
import type { ManagerContext } from "./context";

/**
 * Selection action bar shown when two or more tools are selected: bulk move,
 * copy, subgroup change, favourite, export preview, delete and clear. Every
 * bulk mutation is one controller write (one project undo step).
 */

export function renderBulkBar(
  ctx: ManagerContext,
  host: HTMLElement,
  home: ToolChestSource,
  set: ToolSet,
): void {
  host.replaceChildren();
  host.className = "mgr-bulk-host";
  const tools = set.tools.filter((tool) => ctx.state.selectedToolIds.has(tool.id));
  if (tools.length < 2) return;
  const readOnly = ctx.isReadOnly(home);
  const bar = el("div", "mgr-bulk-bar is-open");
  const count = el("div", "mgr-bulk-count d-pill is-accent");
  const strong = el("strong", "", String(tools.length));
  count.append(strong, el("span", "", t("toolChest.mgr.bulk.selected", { count: tools.length })));

  const button = (
    label: string,
    iconName: string,
    run: () => void,
    className = "d-btn is-small",
    disabled = false,
  ): HTMLButtonElement => {
    const btn = el("button", className) as HTMLButtonElement;
    btn.type = "button";
    btn.innerHTML = icon(iconName, 14);
    btn.append(el("span", "", label));
    btn.disabled = disabled;
    btn.addEventListener("click", run);
    return btn;
  };

  const move = button(
    t("toolChest.mgr.toolMenu.move"),
    "move",
    () => void transferToolsAction(ctx, "move", tools),
    "d-btn is-small",
    readOnly,
  );
  const canMoveBefore = set.tools.some((entry) => !ctx.state.selectedToolIds.has(entry.id));
  const moveBefore = button(
    t("toolChest.mgr.toolMenu.moveBefore"),
    "list",
    () => void moveToolsBeforeAction(ctx, home, set.id, tools),
    "d-btn is-small",
    readOnly || !canMoveBefore,
  );
  const copy = button(
    t("toolChest.mgr.toolMenu.copy"),
    "copy",
    () => void transferToolsAction(ctx, "copy", tools),
  );
  move.dataset.bulk = "move";
  moveBefore.dataset.bulk = "before";
  copy.dataset.bulk = "copy";

  const groups = orderedGroups(set.groups);
  const someGrouped = tools.some((tool) => Boolean(tool.groupId));
  const select = el("select", "d-select mgr-bulk-group") as HTMLSelectElement;
  select.dataset.bulk = "group-select";
  select.setAttribute("aria-label", t("toolChest.mgr.bulk.groupLabel"));
  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = t("toolChest.mgr.bulk.groupPlaceholder");
  select.append(placeholder);
  for (const group of groups) {
    const option = document.createElement("option");
    option.value = group.id;
    option.textContent = group.name;
    select.append(option);
  }
  if (someGrouped) {
    const ungrouped = document.createElement("option");
    ungrouped.value = "__none";
    ungrouped.textContent = t("toolChest.mgr.ungrouped");
    select.append(ungrouped);
  }
  select.disabled = readOnly || (!groups.length && !someGrouped);
  select.addEventListener("change", () => {
    if (!select.value) return;
    const target = select.value === "__none" ? null : select.value;
    assignToolsGroupAction(
      ctx,
      home,
      set.id,
      tools.map((tool) => tool.id),
      target,
    );
  });

  const allFavourite = tools.every((tool) => tool.favorite);
  const fav = button(
    allFavourite ? t("toolChest.mgr.insp.unmarkFavourite") : t("toolChest.mgr.insp.markFavourite"),
    allFavourite ? "starFilled" : "star",
    () => toggleFavouriteAction(ctx, home, set.id, tools),
    "d-btn is-small",
    readOnly,
  );
  fav.dataset.bulk = "fav";
  const exportPreview = button(
    t("toolChest.mgr.bulk.export"),
    "download",
    () => void exportPreviewAction(ctx, home, set.id, tools),
  );
  exportPreview.dataset.bulk = "export";
  const del = button(
    t("toolChest.mgr.bulk.delete"),
    "trash",
    () => void deleteToolsAction(ctx, home, set.id, tools),
    "d-btn is-small is-danger",
    readOnly,
  );
  del.dataset.bulk = "delete";

  const spacer = el("span", "mgr-bulk-spacer");
  const clear = el("button", "d-iconbtn sm mgr-icon-btn mgr-bulk-close") as HTMLButtonElement;
  clear.type = "button";
  clear.dataset.bulk = "clear";
  clear.title = t("toolChest.mgr.bulk.clear");
  clear.setAttribute("aria-label", t("toolChest.mgr.bulk.clear"));
  clear.innerHTML = icon("close", 14);
  clear.addEventListener("click", () => ctx.clearToolSelection());

  bar.append(count, move, moveBefore, copy, select, fav, exportPreview, del, spacer, clear);
  host.append(bar);
}
