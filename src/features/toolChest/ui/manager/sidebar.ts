import { t } from "../../../../i18n";
import type { ToolSet } from "../../../../model/types";
import { el } from "../../../../ui/dom";
import { icon } from "../../../../ui/icons";
import { treeChildItems } from "../../model/manager";
import type { ToolChestSource } from "../../model/sourceFilter";
import { createSetAction, importSetAction } from "./actions";
import type { ManagerContext } from "./context";
import { homeIcon, homeLabel } from "./dom";
import {
  initializeLocalLibrary,
  loadLocalToolSetsWithReport,
  localLibrarySnapshotView,
  TOOL_CHEST_LIBRARY_LIMIT,
} from "../../io/localLibrary";
import { showGroupMenu, showSetMenu } from "./menus";

/**
 * Library sidebar filter tree: both homes always visible with their helper
 * text, set counts and add-set `+`; a set row has a hover grip, 28 px icon
 * tile, name/meta and a 24 × 24 disclosure arrow on the right (down when
 * expanded, right when collapsed, none without subgroups). Expanded children
 * are tied to the parent with a connector rail; the active child uses the
 * accent wash/border/rail. No favourite star and no plus-instead-of-chevron.
 */

function setRow(ctx: ManagerContext, home: ToolChestSource, set: ToolSet): HTMLElement {
  const state = ctx.state;
  const active = state.selectedHome === home && state.selectedSetId === set.id;
  const filtering = active && state.groupFilter !== "all";
  const groups = set.groups ?? [];
  const expanded = groups.length > 0 && state.expandedSets.has(set.id);
  const node = el("div", "mgr-set-node");

  const rowClasses = ["mgr-set-row", "ws-set"];
  if (active) rowClasses.push(filtering ? "is-parent" : "is-active");
  if (expanded) rowClasses.push("is-expanded");
  const row = el("div", rowClasses.join(" ")) as HTMLElement;
  row.dataset.setId = set.id;
  row.dataset.dropHome = home;
  row.dataset.dropSetId = set.id;

  const grip = el("span", "mgr-set-grip") as HTMLElement;
  grip.innerHTML = icon("grip", 12);
  grip.title = t("toolChest.mgr.setDragGrip");
  grip.draggable = true;
  grip.dataset.dragSet = set.id;
  grip.dataset.dragHome = home;
  grip.setAttribute("aria-hidden", "true");

  const select = el("button", "mgr-set-select") as HTMLButtonElement;
  select.type = "button";
  select.dataset.selectSet = set.id;
  select.dataset.selectSetHome = home;
  select.setAttribute("aria-pressed", String(active));
  const tile = el("span", "mgr-set-icon ws-set-icon") as HTMLElement;
  tile.style.setProperty("--set-color", set.color ?? "var(--accent)");
  tile.innerHTML = icon(set.icon, 16);
  tile.setAttribute("aria-hidden", "true");
  const text = el("span", "mgr-set-text grow");
  const metaParts = [t("toolChest.toolCount", { count: set.tools.length })];
  if (groups.length) {
    metaParts.push(t("toolChest.mgr.groupCount", { count: groups.length }));
  }
  const meta = metaParts.join(" · ");
  const metaRow = el("span", "mgr-set-meta-row");
  if (set.copiedFrom) {
    const dot = el("span", "mgr-copy-dot") as HTMLElement;
    dot.title = t("toolChest.mgr.copyDot");
    metaRow.append(dot);
  }
  metaRow.append(el("small", "mgr-set-meta", meta));
  text.append(el("strong", "mgr-set-name", set.name), metaRow);
  select.append(tile, text);
  select.title = `${set.name} – ${meta}`;

  let toggle: HTMLElement;
  if (groups.length) {
    const button = el("button", "mgr-set-toggle d-iconbtn sm") as HTMLButtonElement;
    button.type = "button";
    button.dataset.toggleSet = set.id;
    button.dataset.home = home;
    button.setAttribute("aria-expanded", String(expanded));
    const label = t(expanded ? "toolChest.mgr.collapseSet" : "toolChest.mgr.expandSet", {
      name: set.name,
    });
    button.title = label;
    button.setAttribute("aria-label", label);
    button.innerHTML = icon(expanded ? "chevronDown" : "chevronRight", 14);
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      ctx.toggleSetExpanded(set.id, !expanded);
    });
    toggle = button;
  } else {
    toggle = el("span", "mgr-set-toggle-spacer");
    toggle.setAttribute("aria-hidden", "true");
  }

  row.append(grip, select, toggle);
  row.addEventListener("click", (event) => {
    if ((event.target as Element | null)?.closest(".mgr-set-toggle")) return;
    ctx.selectSet(home, set.id);
  });
  row.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    showSetMenu(row, ctx, home, set);
  });
  select.addEventListener("keydown", (event) => {
    if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
      event.preventDefault();
      showSetMenu(select, ctx, home, set);
    }
  });
  node.append(row);

  if (expanded) {
    const children = el("div", "mgr-tree-children");
    children.setAttribute("role", "group");
    children.setAttribute("aria-label", t("toolChest.mgr.groupTreeLabel", { name: set.name }));
    const items = treeChildItems(set);
    items.forEach((item, index) => {
      const childActive = active && state.groupFilter === item.groupId;
      const child = el(
        "button",
        `mgr-tree-group-row ws-child${childActive ? " is-active" : ""}${
          index === items.length - 1 ? " is-last" : ""
        }`,
      ) as HTMLButtonElement;
      child.type = "button";
      child.dataset.setId = set.id;
      child.dataset.treeGroup = item.groupId;
      child.dataset.home = home;
      child.dataset.dropHome = home;
      child.dataset.dropSetId = set.id;
      child.dataset.dropGroupId = item.groupId === "__ungrouped" ? "" : item.groupId;
      child.setAttribute("aria-pressed", String(childActive));
      const name = item.isUngrouped
        ? t("toolChest.mgr.ungrouped")
        : ((set.groups ?? []).find((group) => group.id === item.groupId)?.name ?? item.groupId);
      child.title = t("toolChest.mgr.showGroup", { name, count: item.count });
      child.append(
        el("span", "mgr-tree-group-name", name),
        el("span", "mgr-tree-group-count count", String(item.count)),
      );
      child.addEventListener("click", () => ctx.selectGroup(set.id, item.groupId, home));
      if (!item.isUngrouped) {
        child.addEventListener("contextmenu", (event) => {
          event.preventDefault();
          showGroupMenu(child, ctx, home, set.id, item.groupId);
        });
      }
      children.append(child);
    });
    node.append(children);
  }
  return node;
}

export function renderSidebar(ctx: ManagerContext, host: HTMLElement): void {
  host.replaceChildren();
  const scroll = el("div", "mgr-side-scroll ws-tree");
  for (const home of ["project", "local"] as const) {
    const sets = ctx.setsFor(home);
    const homeGroup = el("div", "mgr-home-group");
    homeGroup.dataset.home = home;
    const head = el("div", `mgr-home-head ${home === "project" ? "is-project" : "is-local"}`);
    const hIcon = el("span", "mgr-home-ic") as HTMLElement;
    hIcon.innerHTML = icon(homeIcon(home), 15);
    hIcon.setAttribute("aria-hidden", "true");
    const hText = el("div", "mgr-home-text");
    hText.append(el("strong", "", homeLabel(home)));
    const noteRow = el("span", "mgr-home-meta");
    noteRow.append(
      el(
        "span",
        "",
        t(home === "project" ? "toolChest.mgr.home.projectNote" : "toolChest.mgr.home.localNote"),
      ),
      el("span", "mgr-home-sep", " · "),
      el("span", "", t("toolChest.mgr.setCountShort", { count: sets.length })),
    );
    hText.append(noteRow);
    const add = el("button", "mgr-home-add d-iconbtn sm") as HTMLButtonElement;
    add.type = "button";
    add.dataset.newSetHome = home;
    add.innerHTML = icon("plus", 14);
    const addLabel = t("toolChest.mgr.newSetIn", { home: homeLabel(home) });
    add.title = addLabel;
    add.setAttribute("aria-label", addLabel);
    const readOnly = ctx.isReadOnly(home);
    add.disabled = readOnly;
    if (readOnly) add.title = t("viewOnly.disabled");
    add.addEventListener("click", () => {
      if (add.disabled) return;
      void createSetAction(ctx, home);
    });
    head.append(hIcon, hText, add);
    homeGroup.append(head);

    const list = el("div", "mgr-set-list");
    if (!sets.length) {
      list.append(
        el("p", "mgr-set-empty-side", t("toolChest.mgr.emptyHome", { home: homeLabel(home) })),
      );
    } else {
      for (const set of sets) list.append(setRow(ctx, home, set));
    }
    homeGroup.append(list);
    scroll.append(homeGroup);
  }
  host.append(scroll);

  const foot = el("div", "mgr-side-foot");
  const newSet = el("button", "d-btn is-small mgr-side-new-set") as HTMLButtonElement;
  newSet.type = "button";
  newSet.innerHTML = icon("plus", 14);
  newSet.append(el("span", "", t("toolChest.mgr.newSetLabel")));
  newSet.addEventListener("click", () => void createSetAction(ctx));
  const importLink = el("button", "d-link small mgr-link-btn mgr-side-import") as HTMLButtonElement;
  importLink.type = "button";
  importLink.textContent = t("toolChest.mgr.importTools");
  importLink.addEventListener("click", () => void importSetAction(ctx));
  foot.append(newSet, importLink);
  host.append(foot);
}

/** Renders the tree and the local-library truncation warning when needed. */
export function renderSidebarWithWarning(ctx: ManagerContext, host: HTMLElement): void {
  if (!localLibrarySnapshotView().initialized) {
    void initializeLocalLibrary().then(() => {
      if (host.isConnected) renderSidebarWithWarning(ctx, host);
    });
  }
  renderSidebar(ctx, host);
  const report = loadLocalToolSetsWithReport();
  if (report.dropped > 0) {
    const warning = el(
      "p",
      "mgr-local-warning",
      t("toolChest.localTruncated", {
        count: report.dropped,
        limit: TOOL_CHEST_LIBRARY_LIMIT,
      }),
    );
    warning.setAttribute("role", "status");
    host.prepend(warning);
  }
}
