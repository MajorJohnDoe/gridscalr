import { t } from "../../../../i18n";
import type { ToolSet } from "../../../../model/types";
import { el } from "../../../../ui/dom";
import { icon } from "../../../../ui/icons";
import type { ManagerGroupSection } from "../../model/manager";
import type { ToolChestSource } from "../../model/sourceFilter";
import type { ManagerContext } from "./context";
import { showGroupMenu } from "./menus";

/**
 * Shared subgroup header controls for the gallery section and table group
 * row: reorder grip (real groups only), collapse arrow, name, count, drop hint
 * and the subgroup menu. The synthetic "Utan underkategori" section and the
 * flat no-subgroups list have no grip or menu.
 */

export interface GroupHeaderParts {
  bar: HTMLElement;
}

function isRealGroup(section: ManagerGroupSection): boolean {
  return !section.isFlat && !section.isUngrouped && Boolean(section.id);
}

export function buildGroupBar(
  ctx: ManagerContext,
  home: ToolChestSource,
  set: ToolSet,
  section: ManagerGroupSection,
  tableMode: boolean,
): GroupHeaderParts {
  const gid = section.id ?? "";
  const real = isRealGroup(section);
  const collapsed = real && ctx.state.collapsedGroups.has(gid);
  const name = section.isUngrouped
    ? t("toolChest.mgr.ungrouped")
    : ((set.groups ?? []).find((group) => group.id === gid)?.name ?? gid);
  const bar = el("div", `mgr-group-bar${tableMode ? " is-table" : ""}`) as HTMLElement;
  if (!real) {
    bar.append(
      el("span", "mgr-group-name", name),
      el("span", "mgr-group-count d-pill is-neutral", String(section.tools.length)),
      el("span", "mgr-group-hint", t("toolChest.mgr.groupBar.dropHint")),
    );
    return { bar };
  }
  const grip = el("span", "mgr-group-grip") as HTMLElement;
  grip.innerHTML = icon("grip", 12);
  grip.title = t("toolChest.mgr.groupGrip");
  grip.draggable = true;
  grip.dataset.dragGroup = gid;
  grip.dataset.dragSetId = set.id;
  grip.dataset.dragHome = home;
  grip.setAttribute("aria-hidden", "true");
  const collapse = el(
    "button",
    `mgr-collapse-btn d-iconbtn${collapsed ? " is-collapsed" : ""}`,
  ) as HTMLButtonElement;
  collapse.type = "button";
  collapse.dataset.collapse = gid;
  collapse.setAttribute("aria-expanded", String(!collapsed));
  const collapseLabel = t(collapsed ? "toolChest.mgr.groupExpand" : "toolChest.mgr.groupCollapse", {
    name,
  });
  collapse.title = collapseLabel;
  collapse.setAttribute("aria-label", collapseLabel);
  collapse.innerHTML = icon("chevronDown", 14);
  collapse.addEventListener("click", (event) => {
    event.stopPropagation();
    ctx.toggleGroupCollapsed(gid);
  });
  const menu = el("button", "mgr-group-menu-btn d-iconbtn") as HTMLButtonElement;
  menu.type = "button";
  menu.dataset.groupMenu = gid;
  const menuLabel = t("toolChest.mgr.groupMenuAria", { name });
  menu.title = menuLabel;
  menu.setAttribute("aria-label", menuLabel);
  menu.innerHTML = icon("moreHorizontal", 14);
  menu.disabled = ctx.isReadOnly(home);
  menu.addEventListener("click", (event) => {
    event.stopPropagation();
    showGroupMenu(menu, ctx, home, set.id, gid);
  });
  bar.append(
    grip,
    collapse,
    el("span", "mgr-group-name", name),
    el("span", "mgr-group-count d-pill is-neutral", String(section.tools.length)),
    el("span", "mgr-group-hint", t("toolChest.mgr.groupBar.dropHint")),
    menu,
  );
  return { bar };
}

export function groupDropAttributes(
  home: ToolChestSource,
  set: ToolSet,
  section: ManagerGroupSection,
): Record<string, string> {
  return {
    dropHome: home,
    dropSetId: set.id,
    dropGroupId: section.id === null || section.isUngrouped ? "" : section.id,
  };
}
