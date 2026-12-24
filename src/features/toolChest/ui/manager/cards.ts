import { t } from "../../../../i18n";
import type { ToolChestTool, ToolSet } from "../../../../model/types";
import { el } from "../../../../ui/dom";
import { icon } from "../../../../ui/icons";
import type { ManagerGroupSection } from "../../model/manager";
import type { ToolChestSource } from "../../model/sourceFilter";
import { toggleFavouriteAction } from "./actions";
import type { ManagerContext } from "./context";
import { homeLabel, homeMini, modeLabel, toolTypeIcon, toolTypeLabel } from "./dom";
import { buildGroupBar, groupDropAttributes } from "./groupHeader";
import { showToolMenu } from "./menus";
import { toolPreviewElement } from "../thumbnails";

/**
 * Portfolio gallery: grouped sections with collapsible group headers, hover
 * grip and menu, inset thumbnail cards with checkbox, favourite star, hover
 * overflow, type pill, two-line name, mode and home marker.
 */

function toolCard(
  ctx: ManagerContext,
  home: ToolChestSource,
  set: ToolSet,
  tool: ToolChestTool,
  groupId: string | null,
  index: number,
): HTMLElement {
  const selected = ctx.state.selectedToolIds.has(tool.id);
  const lead = selected && ctx.state.leadToolId === tool.id && ctx.state.selectedToolIds.size > 1;
  const type = toolTypeLabel(tool);
  const mode = modeLabel(tool.mode);
  const card = el(
    "div",
    `mgr-tool-card ws-card${selected ? " is-selected" : ""}${lead ? " is-lead" : ""}`,
  ) as HTMLElement;
  card.tabIndex = 0;
  card.setAttribute("role", "group");
  card.setAttribute(
    "aria-label",
    t("toolChest.mgr.cardAria", {
      name: tool.name,
      type,
      mode,
      home: homeLabel(home),
    }),
  );
  card.draggable = true;
  card.dataset.toolId = tool.id;
  card.dataset.setId = set.id;
  card.dataset.groupId = groupId && groupId !== "__ungrouped" ? groupId : "";
  card.dataset.home = home;
  card.dataset.visibleIndex = String(index);
  card.dataset.dropHome = home;
  card.dataset.dropSetId = set.id;
  card.dataset.dropGroupId = card.dataset.groupId;
  card.dataset.dropToolId = tool.id;

  const thumb = el("div", "mgr-card-thumb ws-preview");
  const art = el("div", "mgr-thumb-art");
  art.append(toolPreviewElement(tool, home));
  thumb.append(art);

  const check = el("button", `mgr-card-check${selected ? " is-checked" : ""}`) as HTMLButtonElement;
  check.type = "button";
  check.dataset.action = "toggle-check";
  check.dataset.toolId = tool.id;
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

  const star = el(
    "button",
    `mgr-card-star d-iconbtn${tool.favorite ? " is-fav" : ""}`,
  ) as HTMLButtonElement;
  star.type = "button";
  star.dataset.action = "toggle-fav";
  star.dataset.toolId = tool.id;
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

  const more = el("button", "mgr-card-more d-iconbtn") as HTMLButtonElement;
  more.type = "button";
  more.dataset.action = "tool-menu";
  more.dataset.toolId = tool.id;
  const moreLabel = t("toolChest.mgr.moreTool", { name: tool.name });
  more.title = moreLabel;
  more.setAttribute("aria-label", moreLabel);
  more.innerHTML = icon("moreHorizontal", 14);
  more.addEventListener("click", (event) => {
    event.stopPropagation();
    showToolMenu(more, ctx, home, set.id, tool);
  });

  const typePill = el(
    "span",
    `mgr-type-pill d-pill${tool.type === "svg" ? " is-accent" : ""}`,
  ) as HTMLElement;
  typePill.innerHTML = icon(toolTypeIcon(tool), 10);
  typePill.append(el("span", "", type));
  thumb.append(check, star, more, typePill);

  const body = el("div", "mgr-card-body ws-card-body");
  body.append(el("div", "mgr-card-name", tool.name));
  const meta = el("div", "mgr-card-meta");
  meta.append(el("span", "mgr-mode", mode), homeMini(home));
  body.append(meta);
  card.append(thumb, body);

  card.addEventListener("click", (event) => {
    if ((event.target as Element | null)?.closest("button")) return;
    ctx.activateTool(tool.id, { range: event.shiftKey });
  });
  card.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    showToolMenu(card, ctx, home, set.id, tool);
  });
  card.addEventListener("keydown", (event) => {
    if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
      event.preventDefault();
      showToolMenu(card, ctx, home, set.id, tool);
    } else if (event.key === "Enter") {
      event.preventDefault();
      ctx.activateTool(tool.id);
    } else if (event.key === " ") {
      event.preventDefault();
      ctx.activateTool(tool.id, { toggle: true });
    }
  });
  return card;
}

export function renderGallery(
  ctx: ManagerContext,
  home: ToolChestSource,
  set: ToolSet,
  sections: readonly ManagerGroupSection[],
  host: HTMLElement,
): void {
  let index = 0;
  for (const section of sections) {
    const gid = section.id;
    const real = !section.isFlat && !section.isUngrouped && Boolean(gid);
    const collapsed = real && ctx.state.collapsedGroups.has(gid ?? "");
    const sectionEl = el("section", "mgr-group-section") as HTMLElement;
    const attrs = groupDropAttributes(home, set, section);
    for (const [key, value] of Object.entries(attrs)) sectionEl.dataset[key] = value;
    sectionEl.dataset.groupSection = gid ?? "";
    if (!section.isFlat) {
      const { bar } = buildGroupBar(ctx, home, set, section, false);
      bar.classList.add("mgr-group-head");
      for (const [key, value] of Object.entries(attrs)) bar.dataset[key] = value;
      sectionEl.append(bar);
    }
    if (collapsed) {
      sectionEl.append(
        el(
          "div",
          "mgr-group-collapsed-note",
          t("toolChest.mgr.groupHiddenNote", { count: section.tools.length }),
        ),
      );
    } else if (!section.tools.length && !section.isFlat) {
      const empty = el("div", "mgr-group-empty-drop") as HTMLElement;
      empty.innerHTML = icon("upload", 14);
      empty.append(el("span", "", t("toolChest.mgr.emptyGroupHint")));
      for (const [key, value] of Object.entries(attrs)) empty.dataset[key] = value;
      sectionEl.append(empty);
    } else {
      const grid = el("div", "mgr-tool-grid");
      for (const tool of section.tools) {
        grid.append(toolCard(ctx, home, set, tool, gid, index));
        index += 1;
      }
      sectionEl.append(grid);
    }
    host.append(sectionEl);
  }
  host.querySelectorAll<HTMLElement>(".mgr-tool-card").forEach((card) => {
    card.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      const cards = [...host.querySelectorAll<HTMLElement>(".mgr-tool-card")];
      const current = cards.indexOf(card);
      if (current < 0) return;
      const next = cards[current + (event.key === "ArrowRight" ? 1 : -1)];
      if (next) {
        event.preventDefault();
        next.focus({ preventScroll: true });
      }
    });
  });
}
